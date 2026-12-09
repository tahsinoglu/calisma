import { getSceneVersion } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorText, supabase } from "../../lib/supabase";
import { toast } from "../../ui/toast";

export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export interface StoredScene {
  elements: OrderedExcalidrawElement[];
  appState?: Partial<Pick<AppState, "viewBackgroundColor" | "gridModeEnabled" | "gridSize" | "gridStep">>;
}

export interface LoadedBoard {
  id: string;
  name: string;
  workspace_id: string;
  scene: StoredScene;
  version: number;
}

const SAVE_DELAY = 1200;
const POLL_MS = 20_000;

/** Tahtayı veritabanından okur. */
export async function loadBoard(boardId: string): Promise<LoadedBoard | null> {
  const { data, error } = await supabase
    .from("boards")
    .select("id, name, workspace_id, scene, version")
    .eq("id", boardId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return data as LoadedBoard;
}

/** Kalıcı sahne: silinmiş öğeler ve geçici durumlar atılır. */
function toStoredScene(elements: readonly OrderedExcalidrawElement[], appState: AppState): StoredScene {
  return {
    elements: elements.filter((el) => !el.isDeleted),
    appState: {
      viewBackgroundColor: appState.viewBackgroundColor,
      gridModeEnabled: appState.gridModeEnabled,
      gridSize: appState.gridSize,
      gridStep: appState.gridStep,
    },
  };
}

/**
 * Otomatik kaydetme (debounce), sekme gizlenince hemen kaydetme,
 * ve başkası kaydettiğinde (bizde kaydedilmemiş değişiklik yoksa) son hâli çekme.
 */
export function useBoardSync({
  boardId,
  api,
  initialVersion,
  onRemoteScene,
  beforeSave,
  onSaved,
  isCollaborating,
}: {
  boardId: string;
  api: ExcalidrawImperativeAPI | null;
  initialVersion: number;
  /** Uzakta daha yeni sürüm bulunduğunda çağrılır. */
  onRemoteScene: (board: LoadedBoard) => void;
  /** Kaydetmeden önce yapılacak iş (ör. görselleri Storage'a yüklemek). */
  beforeSave?: (elements: readonly OrderedExcalidrawElement[], files: BinaryFiles) => Promise<void>;
  /** Kayıt başarılı olunca (yeni sürüm numarasıyla); canlı çizimde diğerlerine duyurmak için */
  onSaved?: (version: number) => void;
  /** Tahtada şu an başka biri var mı (canlı bağlantı)? */
  isCollaborating?: () => boolean;
}) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const versionRef = useRef(initialVersion);
  const lastSavedSceneVersion = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  const dirty = useRef(false);
  const onRemoteRef = useRef(onRemoteScene);
  onRemoteRef.current = onRemoteScene;
  const beforeSaveRef = useRef(beforeSave);
  beforeSaveRef.current = beforeSave;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const collabRef = useRef(isCollaborating);
  collabRef.current = isCollaborating;
  // Son görülen sahne: Excalidraw kapanmış olsa bile (tahta değişirken) kaydedebilmek için
  const latest = useRef<{
    elements: readonly OrderedExcalidrawElement[];
    appState: AppState;
    files: BinaryFiles;
  } | null>(null);

  const save = useCallback(async () => {
    if (!latest.current) return;
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) {
      // önceki kayıt bitsin, sonra tekrar dene
      await saving.current;
      if (!dirty.current) return;
    }
    const { elements, appState, files } = latest.current;
    const sceneVersion = getSceneVersion(elements);
    dirty.current = false;
    // Kayıt sürerken gelen onChange'ler bu sürümü "kaydedilmiş" saysın (çift kaydı önler)
    lastSavedSceneVersion.current = sceneVersion;
    setStatus("saving");
    const run = (async () => {
      try {
        await beforeSaveRef.current?.(elements, files);
        const scene = toStoredScene(elements, appState);
        const { data, error } = await supabase.rpc("save_board", {
          p_board_id: boardId,
          p_scene: scene,
          p_base_version: versionRef.current,
        });
        if (error) throw error;
        const res = data as { version: number; conflict: boolean; other_name?: string; other_at?: string };
        versionRef.current = res.version;
        onSavedRef.current?.(res.version);
        // Canlı çizimde değişiklikler zaten anında birleşiyor; uyarı gereksiz
        if (res.conflict && !collabRef.current?.()) {
          const when = res.other_at
            ? new Date(res.other_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
            : "";
          toast(
            `Dikkat: ${res.other_name ?? "Başka biri"} bu tahtayı ${when} saatinde değiştirmişti. ` +
              "Sizin sürümünüz kaydedildi ve onun değişikliklerinin üzerine yazıldı.",
            "warning",
            9000,
          );
        }
        setStatus(dirty.current ? "dirty" : "saved");
      } catch (err) {
        dirty.current = true;
        lastSavedSceneVersion.current = -1;
        setStatus("error");
        toast("Kaydedilemedi: " + errorText(err), "error");
      }
    })();
    saving.current = run;
    await run;
    saving.current = null;
  }, [boardId]);

  /** Excalidraw onChange'den çağrılır. */
  const onChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
      latest.current = { elements, appState, files };
      const v = getSceneVersion(elements);
      if (lastSavedSceneVersion.current === null) {
        // ilk yükleme: başlangıç sürümünü kaydedilmiş say
        lastSavedSceneVersion.current = v;
        return;
      }
      if (v === lastSavedSceneVersion.current) return;
      dirty.current = true;
      setStatus("dirty");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(save, SAVE_DELAY);
    },
    [save],
  );

  /** Uzak sahne uygulandığında, kendi değişikliğimiz gibi kaydedilmesin. */
  const markClean = useCallback((elements: readonly OrderedExcalidrawElement[], version: number) => {
    lastSavedSceneVersion.current = getSceneVersion(elements);
    versionRef.current = version;
    dirty.current = false;
    setStatus("saved");
  }, []);

  /**
   * Canlı çizim: başkasından gelen değişiklik uygulanmak üzere. Bizim kaydedilmemiş
   * değişikliğimiz yoksa bunu "kaydedilmiş" sayarız (kaydı değişikliği yapan kişi yapar).
   */
  const acceptRemoteVersion = useCallback((sceneVersion: number) => {
    if (!dirty.current && !saving.current) lastSavedSceneVersion.current = sceneVersion;
  }, []);

  /** Canlı çizim: başka biri kaydetti; bir sonraki kaydımız bu sürümün üzerine yapılır */
  const setKnownVersion = useCallback((version: number) => {
    if (version > versionRef.current) versionRef.current = version;
  }, []);

  // Başkasının değişikliklerini al: sekmeye dönünce ve belirli aralıklarla
  // (canlı bağlantıda başkaları varken gerek yok, değişiklikler zaten anında geliyor)
  useEffect(() => {
    if (!api) return;
    let stopped = false;
    const check = async () => {
      if (document.hidden || dirty.current || saving.current || collabRef.current?.()) return;
      const { data } = await supabase.from("boards").select("version").eq("id", boardId).maybeSingle();
      if (stopped || !data || data.version <= versionRef.current) return;
      if (dirty.current || saving.current) return;
      const board = await loadBoard(boardId);
      if (stopped || !board || dirty.current) return;
      onRemoteRef.current(board);
    };
    const onVisible = () => {
      if (document.hidden) {
        if (dirty.current) save();
      } else {
        check();
      }
    };
    const interval = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, [api, boardId, save]);

  // Sayfadan çıkarken kaydedilmemiş değişiklik varsa uyar ve kaydet
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) {
        save();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      // tahta değişirken bekleyen kaydı hemen yap
      if (dirty.current) save();
    };
  }, [save]);

  return { status, onChange, save, markClean, acceptRemoteVersion, setKnownVersion };
}
