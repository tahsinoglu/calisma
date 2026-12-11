import { useMemo, useState } from "react";
import { useTaskMutations, useTasks, type Task } from "../../lib/notesTasks";
import { useMember } from "../../lib/workspace";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { LinkIcon, PlusIcon } from "../../ui/icons";
import { useBoard } from "../boards/boardContext";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";

/** Tahta panelindeki Görevler sekmesi */
export function BoardTasksPanel() {
  const { boardId, projectId, selectedElementId, describeElement, focusElement } = useBoard();
  const [linkSel, setLinkSel] = useState(true);
  const tasks = useTasks();
  const mut = useTaskMutations();
  const me = useMember();
  const [quick, setQuick] = useState("");
  const [open, setOpen] = useState<Task | "new" | "newLinked" | null>(null);
  const [showDone, setShowDone] = useState(false);

  const [showOther, setShowOther] = useState(true);
  const { active, done, other } = useMemo(() => {
    const all = tasks.data ?? [];
    const list = all.filter((t) => t.board_id === boardId);
    // Aynı projenin tahtaya bağlı olmayan (ya da başka tahtadaki) açık görevleri
    const other = projectId
      ? all.filter((t) => t.project_id === projectId && t.board_id !== boardId && t.status !== "done")
      : [];
    return { active: list.filter((t) => t.status !== "done"), done: list.filter((t) => t.status === "done"), other };
  }, [tasks.data, boardId, projectId]);

  const locate = (t: Task) => {
    if (t.element_id && !focusElement(t.element_id)) toast("Bağlı öğe tahtada bulunamadı (silinmiş olabilir)", "warning");
  };

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick("");
    try {
      await mut.create.mutateAsync({
        title,
        board_id: boardId,
        element_id: linkSel && selectedElementId ? selectedElementId : null,
        assignee_id: me.user_id,
      });
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

  return (
    <div className="et-panel">
      <form className="et-quick-add" onSubmit={addQuick}>
        <input
          className="et-input"
          placeholder={selectedElementId && linkSel ? "Seçili öğe için görev…" : "Yeni görev yazıp Enter'a basın"}
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <button type="button" className="et-icon-btn" title="Ayrıntılı görev" aria-label="Ayrıntılı görev" onClick={() => setOpen("new")}>
          {PlusIcon}
        </button>
      </form>
      {selectedElementId && (
        <label className="et-link-toggle">
          <input type="checkbox" checked={linkSel} onChange={(e) => setLinkSel(e.target.checked)} />
          <span className="et-btn__icon">{LinkIcon}</span>
          Seçili öğeye bağla: <b>{describeElement(selectedElementId) ?? "öğe"}</b>
        </label>
      )}

      {tasks.isLoading && <p className="et-muted et-panel__empty">Yükleniyor…</p>}
      {!tasks.isLoading && active.length === 0 && done.length === 0 && other.length === 0 && (
        <p className="et-muted et-panel__empty">Bu tahtada görev yok.</p>
      )}
      <div className="et-panel__list et-panel__list--tight">
        {active.map((t) => (
          <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} onLocate={() => locate(t)} />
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
                <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} onLocate={() => locate(t)} />
              ))}
            </div>
          )}
        </>
      )}

      {other.length > 0 && (
        <>
          <button className="et-link-btn" onClick={() => setShowOther((s) => !s)}>
            {showOther ? "▾" : "▸"} Projenin diğer görevleri ({other.length})
          </button>
          {showOther && (
            <div className="et-panel__list et-panel__list--tight">
              {other.map((t) => (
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
