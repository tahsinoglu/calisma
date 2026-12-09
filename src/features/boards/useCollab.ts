// Aşama 3: birlikte anlık çizim.
// Her tahtanın Supabase Realtime kanalı "board:<id>" (özel kanal; yalnızca ekip üyeleri, bkz.
// migration ..._canli_cizim.sql). Üç tür mesaj:
//   elements : değişen öğeler (silinenler dahil). Alan, Excalidraw'ın reconcileElements'i ile
//              birleştirir; aynı öğede sürümü yüksek olan kazanır.
//   pointer  : imleç konumu ve seçili öğeler (imleçleri ve seçim çerçevelerini çizmek için)
//   saved    : biri veritabanına kaydetti (sürüm numarası + yeni görseller indirilebilir)
//   hello    : yeni gelen kişi; içerideki bir kişi tüm sahneyi gönderir
// Kimlerin tahtada olduğu Presence ile izlenir.
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { CaptureUpdateAction, reconcileElements, restoreElements } from "@excalidraw/excalidraw";
import type { Collaborator, ExcalidrawImperativeAPI, SocketId } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import { getSceneVersion } from "@excalidraw/element";
import { supabase } from "../../lib/supabase";

const ELEMENTS_THROTTLE = 60; // ms
const POINTER_THROTTLE = 50; // ms
const MAX_CHUNK = 180_000; // bayt; Realtime mesaj sınırının altında kalsın

// Kişi başı sabit renk (kullanıcı kimliğinden)
const PALETTE = ["#e03131", "#2f9e44", "#1971c2", "#f08c00", "#9c36b5", "#0c8599", "#e8590c", "#5c940d", "#c2255c", "#3b5bdb"];
export function colorFor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  const stroke = PALETTE[h % PALETTE.length];
  return { background: stroke, stroke };
}

interface PresenceMeta {
  userId: string;
  name: string;
}

type Me = { userId: string; name: string };

export function useCollab({
  boardId,
  api,
  me,
  beforeApplyRemote,
  onPeerSaved,
}: {
  boardId: string;
  api: ExcalidrawImperativeAPI | null;
  me: Me;
  /** Uzaktan gelen değişiklik uygulanmadan hemen önce; argüman: birleşmiş sahnenin sürümü */
  beforeApplyRemote: (sceneVersion: number) => void;
  /** Başka biri kaydetti */
  onPeerSaved: (version: number) => void;
}) {
  const [peerCount, setPeerCount] = useState(0);
  const peerCountRef = useRef(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribed = useRef(false);
  const tabKey = useRef(Math.random().toString(36).slice(2, 10));
  // Her öğenin gönderdiğimiz ya da aldığımız son sürümü (yankıyı ve gereksiz gönderimi önler)
  const known = useRef(new Map<string, number>());
  const collaborators = useRef(new Map<SocketId, Collaborator>());
  const flushTimer = useRef<number | null>(null);
  const lastPointerAt = useRef(0);
  const pendingPointer = useRef<number | null>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const cb = useRef({ beforeApplyRemote, onPeerSaved });
  cb.current = { beforeApplyRemote, onPeerSaved };
  const meRef = useRef(me);
  meRef.current = me;

  const pushCollaborators = useCallback(() => {
    const a = apiRef.current;
    if (!a || a.isDestroyed) return;
    const map = new Map(collaborators.current);
    if (map.size > 0) {
      // Kendimizi de listede gösterelim ("Siz")
      map.set(tabKey.current as SocketId, {
        id: meRef.current.userId,
        socketId: tabKey.current as SocketId,
        username: meRef.current.name,
        color: colorFor(meRef.current.userId),
        isCurrentUser: true,
      });
    }
    a.updateScene({ collaborators: map, captureUpdate: CaptureUpdateAction.NEVER });
  }, []);

  /** Öğeleri parça parça gönder (büyük sahnelerde mesaj sınırını aşmamak için) */
  const sendElements = useCallback((elements: readonly OrderedExcalidrawElement[]) => {
    const ch = channelRef.current;
    if (!ch || !subscribed.current || !elements.length) return;
    let batch: OrderedExcalidrawElement[] = [];
    let size = 0;
    const flush = () => {
      if (!batch.length) return;
      ch.send({ type: "broadcast", event: "elements", payload: { from: tabKey.current, elements: batch } });
      batch = [];
      size = 0;
    };
    for (const el of elements) {
      const s = JSON.stringify(el).length;
      if (size + s > MAX_CHUNK) flush();
      batch.push(el);
      size += s;
    }
    flush();
  }, []);

  /** Değişen öğeleri bul ve gönder */
  const flushElements = useCallback(() => {
    flushTimer.current = null;
    const a = apiRef.current;
    if (!a || a.isDestroyed) return;
    const changed: OrderedExcalidrawElement[] = [];
    for (const el of a.getSceneElementsIncludingDeleted()) {
      const v = known.current.get(el.id);
      if (v === undefined || el.version > v) {
        changed.push(el);
        known.current.set(el.id, el.version);
      }
    }
    // Tahtada başka kimse yoksa göndermeye gerek yok (gelen olursa "hello" ile tüm sahneyi alır)
    if (peerCountRef.current > 0) sendElements(changed);
  }, [sendElements]);

  /** Excalidraw onChange'den çağrılır */
  const onChange = useCallback(() => {
    if (flushTimer.current === null) flushTimer.current = window.setTimeout(flushElements, ELEMENTS_THROTTLE);
  }, [flushElements]);

  /** Uzaktan gelen öğeleri sahneyle birleştir */
  const applyRemote = useCallback((raw: readonly OrderedExcalidrawElement[]) => {
    const a = apiRef.current;
    if (!a || a.isDestroyed || !raw.length) return;
    const local = a.getSceneElementsIncludingDeleted();
    const remote = restoreElements(raw, local) as unknown as RemoteExcalidrawElement[];
    const merged = reconcileElements(local, remote, a.getAppState());
    for (const el of merged) {
      const v = known.current.get(el.id);
      if (v === undefined || el.version > v) known.current.set(el.id, el.version);
    }
    cb.current.beforeApplyRemote(getSceneVersion(merged));
    a.updateScene({ elements: merged, captureUpdate: CaptureUpdateAction.NEVER });
  }, []);

  // Kanal
  useEffect(() => {
    if (!api) return;
    // Başlangıçta sahnedeki her şey "bilinen" olsun; yalnızca bundan sonraki değişiklikler gönderilir
    known.current = new Map(api.getSceneElementsIncludingDeleted().map((e) => [e.id, e.version]));
    collaborators.current = new Map();
    let disposed = false;

    const channel = supabase.channel(`board:${boardId}`, {
      config: { private: true, broadcast: { self: false }, presence: { key: tabKey.current } },
    });
    channelRef.current = channel;

    const othersInPresence = () => {
      const state = channel.presenceState<PresenceMeta>();
      return Object.entries(state)
        .filter(([key]) => key !== tabKey.current)
        .map(([key, metas]) => ({ key, meta: metas[0] }))
        .filter((p) => p.meta);
    };

    channel
      .on("presence", { event: "sync" }, () => {
        const others = othersInPresence();
        peerCountRef.current = others.length;
        setPeerCount(others.length);
        const next = new Map<SocketId, Collaborator>();
        for (const { key, meta } of others) {
          const prev = collaborators.current.get(key as SocketId);
          next.set(key as SocketId, {
            ...prev,
            id: meta.userId,
            socketId: key as SocketId,
            username: meta.name,
            color: colorFor(meta.userId),
          });
        }
        collaborators.current = next;
        pushCollaborators();
      })
      .on("broadcast", { event: "elements" }, ({ payload }) => {
        applyRemote(payload.elements ?? []);
      })
      .on("broadcast", { event: "pointer" }, ({ payload }) => {
        const key = payload.from as SocketId;
        const prev = collaborators.current.get(key);
        if (!prev) return; // presence henüz gelmedi
        collaborators.current.set(key, {
          ...prev,
          pointer: payload.pointer,
          button: payload.button,
          selectedElementIds: payload.selectedElementIds ?? {},
        });
        pushCollaborators();
      })
      .on("broadcast", { event: "saved" }, ({ payload }) => {
        cb.current.onPeerSaved(payload.version);
      })
      .on("broadcast", { event: "hello" }, ({ payload }) => {
        // İçerideki kişilerden anahtarı en küçük olan tüm sahneyi gönderir
        const keys = [tabKey.current, ...othersInPresence().map((p) => p.key)].filter((k) => k !== payload.from).sort();
        if (keys[0] !== tabKey.current) return;
        const a = apiRef.current;
        if (a && !a.isDestroyed) sendElements(a.getSceneElementsIncludingDeleted());
      })
      .subscribe(async (status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          subscribed.current = true;
          await channel.track({ userId: meRef.current.userId, name: meRef.current.name } satisfies PresenceMeta);
          channel.send({ type: "broadcast", event: "hello", payload: { from: tabKey.current } });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          subscribed.current = false;
        }
      });

    return () => {
      disposed = true;
      subscribed.current = false;
      if (flushTimer.current) window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
      if (pendingPointer.current) window.clearTimeout(pendingPointer.current);
      channelRef.current = null;
      peerCountRef.current = 0;
      setPeerCount(0);
      supabase.removeChannel(channel);
    };
  }, [api, boardId, applyRemote, pushCollaborators, sendElements]);

  /** Excalidraw onPointerUpdate */
  const onPointerUpdate = useCallback(
    (p: { pointer: { x: number; y: number; tool: "pointer" | "laser" }; button: "down" | "up" }) => {
      const ch = channelRef.current;
      if (!ch || !subscribed.current || peerCountRef.current === 0) return;
      const send = () => {
        pendingPointer.current = null;
        lastPointerAt.current = Date.now();
        const a = apiRef.current;
        ch.send({
          type: "broadcast",
          event: "pointer",
          payload: {
            from: tabKey.current,
            pointer: p.pointer,
            button: p.button,
            selectedElementIds: a && !a.isDestroyed ? a.getAppState().selectedElementIds : {},
          },
        });
      };
      const wait = POINTER_THROTTLE - (Date.now() - lastPointerAt.current);
      if (wait <= 0) send();
      else {
        if (pendingPointer.current) window.clearTimeout(pendingPointer.current);
        pendingPointer.current = window.setTimeout(send, wait);
      }
    },
    [],
  );

  /** Biz kaydettik: diğerlerine sürümü bildir */
  const announceSaved = useCallback((version: number) => {
    const ch = channelRef.current;
    if (!ch || !subscribed.current || peerCountRef.current === 0) return;
    ch.send({ type: "broadcast", event: "saved", payload: { from: tabKey.current, version } });
  }, []);

  return { peerCount, peerCountRef, onChange, onPointerUpdate, announceSaved };
}
