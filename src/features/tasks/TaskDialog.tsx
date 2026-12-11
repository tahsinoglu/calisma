import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMember } from "../../lib/workspace";
import { fromLocalInput, toLocalInput, formatDateTime } from "../../lib/dates";
import { STATUS_LABEL, useTaskMutations, type Task, type TaskInput, type TaskStatus } from "../../lib/notesTasks";
import { useBoards, useMembers, useProjects } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { isModKey } from "../../lib/platform";
import { ConfirmDialog, Dialog } from "../../ui/Dialog";
import { toast } from "../../ui/toast";
import { LinkIcon, TrashIcon } from "../../ui/icons";

/**
 * Görev oluşturma/düzenleme. `task` yoksa yeni görev.
 * `selectedElementId` verilirse "seçili öğeye bağla" seçeneği çıkar.
 */
export function TaskDialog({
  task,
  defaults,
  selectedElementId,
  describeElement,
  onClose,
}: {
  task?: Task;
  defaults?: TaskInput;
  selectedElementId?: string | null;
  describeElement?: (id: string) => string | null;
  onClose: () => void;
}) {
  const me = useMember();
  const navigate = useNavigate();
  const members = useMembers();
  const boards = useBoards();
  const projects = useProjects();
  const mut = useTaskMutations();
  const base: TaskInput = task ?? { status: "todo", assignee_id: me.user_id, ...defaults };
  const [title, setTitle] = useState(base.title ?? "");
  const [description, setDescription] = useState(base.description ?? "");
  const [assignee, setAssignee] = useState(base.assignee_id ?? "");
  const [due, setDue] = useState(toLocalInput(base.due_at));
  const [remind, setRemind] = useState(toLocalInput(base.remind_at));
  const [status, setStatus] = useState<TaskStatus>(base.status ?? "todo");
  const [boardId, setBoardId] = useState(base.board_id ?? "");
  const [projectId, setProjectId] = useState(
    base.project_id ?? boards.data?.find((b) => b.id === base.board_id)?.project_id ?? "",
  );
  const [elementId, setElementId] = useState<string | null>(base.element_id ?? null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) return;
    const remindIso = fromLocalInput(remind);
    if (remindIso && new Date(remindIso).getTime() < Date.now() - 60_000 && remindIso !== task?.remind_at) {
      if (!window.confirm("Hatırlatma zamanı geçmişte. Yine de kaydedilsin mi?")) return;
    }
    const patch: TaskInput = {
      title: title.trim(),
      description,
      assignee_id: assignee || null,
      due_at: fromLocalInput(due),
      remind_at: remindIso,
      status,
      board_id: boardId || null,
      project_id: (boardId ? boards.data?.find((b) => b.id === boardId)?.project_id : projectId) || null,
      // tahta değişirse öğe bağlantısı geçersiz olur
      element_id: boardId && boardId === base.board_id ? elementId : null,
    };
    setBusy(true);
    try {
      if (task) await mut.update.mutateAsync({ id: task.id, ...patch });
      else await mut.create.mutateAsync({ ...patch, title: patch.title! });
      onClose();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  // Hızlı hatırlatma seçenekleri
  const quick = (label: string, d: Date) => (
    <button type="button" className="et-btn et-btn--xs" onClick={() => setRemind(toLocalInput(d.toISOString()))}>
      {label}
    </button>
  );
  const inMinutes = (m: number) => new Date(Date.now() + m * 60_000);
  const tomorrowAt = (h: number) => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(h, 0, 0, 0);
    return d;
  };

  const activeBoards = (boards.data ?? []).filter((b) => !b.archived_at || b.id === boardId);
  const canLinkSelected =
    !!selectedElementId && !!boardId && boardId === base.board_id && selectedElementId !== elementId;

  return (
    <Dialog title={task ? "Görev" : "Yeni görev"} onClose={onClose} width={520}>
      <form
        className="et-form"
        onSubmit={save}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && isModKey(e)) save();
        }}
      >
        <input
          className="et-input et-input--title"
          placeholder="Görev başlığı"
          value={title}
          autoFocus
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="et-input et-textarea"
          placeholder="Açıklama (isteğe bağlı)"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="et-segmented" role="radiogroup" aria-label="Durum">
          {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              className={status === s ? "is-active" : ""}
              onClick={() => setStatus(s)}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>

        <div className="et-form__grid">
          <label className="et-field">
            <span className="et-field__label">Atanan kişi</span>
            <select className="et-input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">— Kimse —</option>
              {(members.data ?? []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {(m.display_name || m.email) + (m.user_id === me.user_id ? " (ben)" : "")}
                </option>
              ))}
            </select>
          </label>
          <label className="et-field">
            <span className="et-field__label">Proje</span>
            <select
              className="et-input"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                // tahta başka projedeyse bağlantıyı kaldır
                if (boards.data?.find((b) => b.id === boardId)?.project_id !== e.target.value) setBoardId("");
              }}
            >
              <option value="">— Projesiz (ekip geneli) —</option>
              {(projects.data ?? [])
                .filter((p) => !p.archived_at || p.id === projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="et-field">
            <span className="et-field__label">Tahta</span>
            <select
              className="et-input"
              value={boardId}
              disabled={!projectId}
              onChange={(e) => setBoardId(e.target.value)}
            >
              <option value="">{projectId ? "— Tahtasız —" : "Önce proje seçin"}</option>
              {activeBoards
                .filter((b) => b.project_id === projectId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="et-field">
            <span className="et-field__label">Son tarih</span>
            <input className="et-input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="et-field">
            <span className="et-field__label">Hatırlatma</span>
            <input className="et-input" type="datetime-local" value={remind} onChange={(e) => setRemind(e.target.value)} />
          </label>
        </div>
        <div className="et-quick">
          <span className="et-muted">Hatırlat:</span>
          {quick("1 saat sonra", inMinutes(60))}
          {quick("Bu akşam 18:00", (() => { const d = new Date(); d.setHours(18, 0, 0, 0); return d; })())}
          {quick("Yarın 09:00", tomorrowAt(9))}
          {remind && (
            <button type="button" className="et-btn et-btn--xs et-btn--ghost" onClick={() => setRemind("")}>
              Kaldır
            </button>
          )}
        </div>

        {boardId && (
          <div className="et-form__link">
            {elementId ? (
              <>
                <span className="et-chip">
                  <span className="et-chip__icon">{LinkIcon}</span>
                  {describeElement?.(elementId) ?? "Bağlı öğe"}
                </span>
                <button type="button" className="et-btn et-btn--xs et-btn--ghost" onClick={() => setElementId(null)}>
                  Bağlantıyı kaldır
                </button>
              </>
            ) : null}
            {canLinkSelected && (
              <button type="button" className="et-btn et-btn--xs" onClick={() => setElementId(selectedElementId!)}>
                <span className="et-btn__icon">{LinkIcon}</span>
                Seçili öğeye bağla
              </button>
            )}
            {task?.board_id && (
              <button
                type="button"
                className="et-btn et-btn--xs et-btn--ghost"
                onClick={() => {
                  onClose();
                  navigate(`/t/${task.board_id}${task.element_id ? `?el=${task.element_id}` : ""}`);
                }}
              >
                Tahtada göster →
              </button>
            )}
          </div>
        )}

        {task && (
          <p className="et-muted et-form__meta">
            {members.data?.find((m) => m.user_id === task.created_by)?.display_name ?? "—"} oluşturdu ·{" "}
            {formatDateTime(task.created_at)}
            {task.reminded_at && ` · hatırlatma gönderildi (${formatDateTime(task.reminded_at)})`}
          </p>
        )}

        <div className="et-dialog__actions">
          {task && (
            <button type="button" className="et-btn et-btn--ghost et-btn--danger-text" onClick={() => setConfirm(true)}>
              <span className="et-btn__icon">{TrashIcon}</span>
              Sil
            </button>
          )}
          <span style={{ flex: 1 }} />
          <button type="button" className="et-btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="et-btn et-btn--primary" disabled={busy || !title.trim()}>
            {task ? "Kaydet" : "Oluştur"}
          </button>
        </div>
      </form>
      {confirm && task && (
        <ConfirmDialog
          title="Görev silinsin mi?"
          message={<><b>{task.title}</b> kalıcı olarak silinecek.</>}
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            mut.remove.mutate(task.id);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}
