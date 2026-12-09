import { useMemo, useState } from "react";
import { useTaskMutations, useTasks, type Task } from "../../lib/notesTasks";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { LinkIcon, PlusIcon } from "../../ui/icons";
import { useBoard } from "../boards/boardContext";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";

/** Tahta panelindeki Görevler sekmesi */
export function BoardTasksPanel() {
  const { boardId, selectedElementId, describeElement } = useBoard();
  const tasks = useTasks();
  const mut = useTaskMutations();
  const [quick, setQuick] = useState("");
  const [open, setOpen] = useState<Task | "new" | "newLinked" | null>(null);
  const [showDone, setShowDone] = useState(false);

  const { active, done } = useMemo(() => {
    const list = (tasks.data ?? []).filter((t) => t.board_id === boardId);
    return { active: list.filter((t) => t.status !== "done"), done: list.filter((t) => t.status === "done") };
  }, [tasks.data, boardId]);

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick("");
    try {
      await mut.create.mutateAsync({ title, board_id: boardId });
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

  return (
    <div className="et-panel">
      <form className="et-quick-add" onSubmit={addQuick}>
        <input
          className="et-input"
          placeholder="Yeni görev yazıp Enter'a basın"
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <button type="button" className="et-icon-btn" title="Ayrıntılı görev" aria-label="Ayrıntılı görev" onClick={() => setOpen("new")}>
          {PlusIcon}
        </button>
      </form>
      {selectedElementId && (
        <div className="et-panel__actions">
          <button className="et-btn et-btn--sm et-btn--accent" onClick={() => setOpen("newLinked")}>
            <span className="et-btn__icon">{LinkIcon}</span>
            Bu öğe için görev
          </button>
        </div>
      )}

      {tasks.isLoading && <p className="et-muted et-panel__empty">Yükleniyor…</p>}
      {!tasks.isLoading && active.length === 0 && done.length === 0 && (
        <p className="et-muted et-panel__empty">Bu tahtada görev yok.</p>
      )}
      <div className="et-panel__list et-panel__list--tight">
        {active.map((t) => (
          <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} />
        ))}
      </div>
      {done.length > 0 && (
        <>
          <button className="et-link-btn" onClick={() => setShowDone((s) => !s)}>
            {showDone ? "Bitenleri gizle" : `Bitenleri göster (${done.length})`}
          </button>
          {showDone && (
            <div className="et-panel__list et-panel__list--tight">
              {done.map((t) => (
                <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} />
              ))}
            </div>
          )}
        </>
      )}

      {open && (
        <TaskDialog
          task={typeof open === "object" ? open : undefined}
          defaults={{
            board_id: boardId,
            element_id: open === "newLinked" ? selectedElementId : null,
          }}
          selectedElementId={selectedElementId}
          describeElement={describeElement}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
