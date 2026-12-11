import { useEffect, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useTaskMutations, useTasks, type Task } from "../../lib/notesTasks";
import { useMembers } from "../../lib/queries";
import { useMember } from "../../lib/workspace";
import { errorText } from "../../lib/supabase";
import { formatDate, isOverdue } from "../../lib/dates";
import { toast } from "../../ui/toast";
import { PlusIcon, checkIcon } from "../../ui/icons";
import { celebrateFrom } from "../../ui/celebrate";
import { useBoard } from "../boards/boardContext";
import { TaskDialog } from "./TaskDialog";

/** Tuvaldeki bir öğenin ekran kutusu (sahne birimi) */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface CanvasView {
  scrollX: number;
  scrollY: number;
  zoom: number;
  boxes: Map<string, Box>;
  /** Tek seçili öğe (sürükleme/düzenleme yokken) */
  selectedId: string | null;
  /** Seçili öğe görsel mi (görev listesi düğmesi yalnız görsellerde) */
  selectedIsImage: boolean;
  /** "Tamamlandı" işaretli görseller */
  doneIds: string[];
}

const GAP = 14; // öğe ile kart arası (sahne birimi)
const MIN_ZOOM = 0.35; // bunun altında kartlar gizlenir

/**
 * Tuvaldeki öğelere bağlı görevler: öğenin sağında küçük yapılacaklar kartı.
 * Kart tuvalle birlikte kayar ve büyür; tek dokunuşla bitti, Enter ile yeni görev.
 * Seçili öğenin görevi yoksa sağında "Görev ekle" düğmesi çıkar.
 */
export function CanvasTasks({
  view,
  boardId,
  onIds,
}: {
  view: CanvasView;
  boardId: string;
  /** Konumu izlenecek öğeler değişince (görev bağlı ya da kartı açık) */
  onIds: (ids: Set<string>) => void;
}) {
  const tasks = useTasks();
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Task | null>(null);
  const { selectedElementId, describeElement, api } = useBoard();

  const byElement = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks.data ?? []) {
      if (t.board_id !== boardId || !t.element_id) continue;
      const list = m.get(t.element_id) ?? [];
      list.push(t);
      m.set(t.element_id, list);
    }
    // açıklar üstte, bitenler altta
    // kart bir yapılacaklar listesi: ekleme kutusu altta olduğu için eskiden yeniye
    for (const list of m.values())
      list.sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.created_at.localeCompare(b.created_at));
    return m;
  }, [tasks.data, boardId]);

  const { zoom, scrollX, scrollY, boxes, selectedId, selectedIsImage, doneIds } = view;
  const scale = Math.min(1.4, Math.max(0.6, zoom));
  const ids = useMemo(() => new Set<string>([...byElement.keys(), ...opened]), [byElement, opened]);
  const idsKey = [...ids].sort().join(",");
  useEffect(() => {
    onIds(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, onIds]);
  const close = (id: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const cards = zoom < MIN_ZOOM ? [] : [...ids].filter((id) => boxes.has(id));
  const sel = selectedId && boxes.get(selectedId);
  const showAdd = sel && selectedIsImage && !ids.has(selectedId!);

  // Görselin sağ üstündeki "tamamlandı" işareti: seçiliyken boş daire, işaretliyse hep yeşil tik
  const doneSet = new Set(doneIds);
  const checkIds = new Set(doneIds);
  if (selectedIsImage && selectedId) checkIds.add(selectedId);
  const toggleDone = (id: string) => {
    if (!api) return;
    const done = !doneSet.has(id);
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((el) =>
        el.id === id
          ? newElementWith(el, {
              customData: { ...el.customData, done: done || undefined },
              opacity: done ? 45 : 100,
            })
          : el,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    if (done) toast("✓ Tamamlandı olarak işaretlendi");
  };

  return (
    <>
      {[...checkIds].map((id) => {
        const b = boxes.get(id);
        if (!b) return null;
        const isDone = doneSet.has(id);
        const size = 26;
        return (
          <button
            key={"done-" + id}
            className={"et-done-check" + (isDone ? " is-done" : "")}
            style={{
              left: (b.x + b.w + scrollX) * zoom - size - 8,
              top: (b.y + scrollY) * zoom + 8,
            }}
            title={isDone ? "Tamamlandı (geri almak için dokun)" : "Tamamlandı olarak işaretle"}
            aria-label={isDone ? "Tamamlandı işaretini kaldır" : "Tamamlandı olarak işaretle"}
            aria-pressed={isDone}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (!isDone) celebrateFrom(e);
              toggleDone(id);
            }}
          >
            {checkIcon}
          </button>
        );
      })}
      {cards.map((id) => {
        const b = boxes.get(id)!;
        return (
          <TaskCard
            key={id}
            elementId={id}
            boardId={boardId}
            tasks={byElement.get(id) ?? []}
            autoFocus={opened.has(id) && !byElement.has(id)}
            style={{
              left: (b.x + b.w + scrollX) * zoom + GAP * zoom,
              top: (b.y + scrollY) * zoom,
              transform: `scale(${scale})`,
            }}
            onOpen={setDialog}
            onEmptyBlur={() => close(id)}
          />
        );
      })}
      {showAdd && sel && (
        <button
          className="et-note-chip et-task-chip"
          style={{ left: (sel.x + sel.w + scrollX) * zoom + 10, top: (sel.y + scrollY) * zoom }}
          onClick={() => setOpened((prev) => new Set(prev).add(selectedId!))}
        >
          {PlusIcon} Görev listesi
        </button>
      )}
      {dialog && (
        <TaskDialog
          task={dialog}
          defaults={{ board_id: boardId, element_id: dialog.element_id }}
          selectedElementId={selectedElementId}
          describeElement={describeElement}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function TaskCard({
  elementId,
  boardId,
  tasks,
  autoFocus,
  style,
  onOpen,
  onEmptyBlur,
}: {
  elementId: string;
  boardId: string;
  tasks: Task[];
  autoFocus: boolean;
  style: React.CSSProperties;
  onOpen: (t: Task) => void;
  onEmptyBlur: () => void;
}) {
  const mut = useTaskMutations();
  const members = useMembers();
  const me = useMember();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const done = tasks.filter((t) => t.status === "done").length;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    setText("");
    try {
      await mut.create.mutateAsync({ title, board_id: boardId, element_id: elementId, assignee_id: me.user_id });
    } catch (err) {
      toast(errorText(err), "error");
    }
    input.current?.focus();
  };

  return (
    <div
      className="et-ctasks"
      style={style}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {tasks.length > 0 && (
        <div className="et-ctasks__head">
          <span>Görevler</span>
          <span className="et-ctasks__count">
            {done}/{tasks.length}
          </span>
        </div>
      )}
      {tasks.map((t) => {
        const isDone = t.status === "done";
        const who = members.data?.find((m) => m.user_id === t.assignee_id);
        return (
          <div key={t.id} className={"et-ctasks__row" + (isDone ? " is-done" : "")}>
            <button
              className={"et-check" + (isDone ? " is-checked" : "")}
              role="checkbox"
              aria-checked={isDone}
              aria-label={isDone ? "Yapılacak olarak işaretle" : "Bitti olarak işaretle"}
              onClick={(e) => {
                if (!isDone) celebrateFrom(e);
                mut.update.mutate({ id: t.id, status: isDone ? "todo" : "done" });
              }}
            >
              {isDone && checkIcon}
            </button>
            <button className="et-ctasks__title" onClick={() => onOpen(t)} title="Ayrıntılar">
              {t.title}
              {t.due_at && (
                <span className={"et-ctasks__due" + (isOverdue(t.due_at, isDone) ? " is-overdue" : "")}>
                  {formatDate(t.due_at)}
                </span>
              )}
            </button>
            {who && (
              <span className="et-avatar et-avatar--xs" title={who.display_name || who.email}>
                {(who.display_name || who.email).slice(0, 1).toLocaleUpperCase("tr")}
              </span>
            )}
          </div>
        );
      })}
      <form className="et-ctasks__add" onSubmit={add}>
        <span className="et-ctasks__plus">{PlusIcon}</span>
        <input
          ref={input}
          value={text}
          autoFocus={autoFocus}
          placeholder={tasks.length ? "Görev ekle" : "Yapılacak bir şey yaz, Enter"}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            if (!tasks.length && !text.trim()) onEmptyBlur();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") (e.target as HTMLInputElement).blur();
          }}
        />
      </form>
    </div>
  );
}
