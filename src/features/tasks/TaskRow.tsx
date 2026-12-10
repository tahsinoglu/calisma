import { formatDate, formatDateTime, isOverdue } from "../../lib/dates";
import { STATUS_LABEL, useMyDay, useMyDayMutations, useTaskMutations, type Task } from "../../lib/notesTasks";
import { useMembers, useBoards, useProjects } from "../../lib/queries";
import { Link } from "react-router-dom";
import { boardIcon, checkIcon, folderIcon, historyIcon, locateIcon, playIcon, sunIcon } from "../../ui/icons";
import { celebrateFrom } from "../../ui/celebrate";
import { useFocus } from "../focus/Focus";

/** Tek satır görev: tek tıkla bitti, başlık, kişi, son tarih. Tıklayınca ayrıntı. */
export function TaskRow({
  task,
  onOpen,
  showBoard = false,
  showProject = false,
  onLocate,
}: {
  task: Task;
  onOpen: () => void;
  showBoard?: boolean;
  /** Tahtası yoksa proje etiketi */
  showProject?: boolean;
  /** Bağlı öğeyi tuvalde göster (tahta panelinde) */
  onLocate?: () => void;
}) {
  const members = useMembers();
  const boards = useBoards();
  const projects = useProjects();
  const mut = useTaskMutations();
  const myDay = useMyDay();
  const dayMut = useMyDayMutations();
  const focus = useFocus();
  const assignee = members.data?.find((m) => m.user_id === task.assignee_id);
  const board = showBoard ? boards.data?.find((b) => b.id === task.board_id) : null;
  const project = showProject && !board ? projects.data?.find((p) => p.id === task.project_id) : null;
  const done = task.status === "done";
  const overdue = isOverdue(task.due_at, done);
  const inToday = !!myDay.data?.some((i) => i.task_id === task.id);
  const focusing = focus.activeTaskId === task.id;

  return (
    <div className={"et-task" + (done ? " is-done" : "") + (focusing ? " is-focusing" : "")}>
      <button
        className={"et-check" + (done ? " is-checked" : "")}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? "Yapılacak olarak işaretle" : "Bitti olarak işaretle"}
        onClick={(e) => {
          if (!done) celebrateFrom(e);
          mut.update.mutate({ id: task.id, status: done ? "todo" : "done" });
        }}
      >
        {done && checkIcon}
      </button>
      <button className="et-task__main" onClick={onOpen}>
        <span className="et-task__title">{task.title}</span>
        <span className="et-task__meta">
          {task.status === "doing" && <span className="et-pill is-doing">{STATUS_LABEL.doing}</span>}
          {task.due_at && (
            <span className={"et-task__due" + (overdue ? " is-overdue" : "")} title={formatDateTime(task.due_at)}>
              {formatDate(task.due_at)}
            </span>
          )}
          {task.remind_at && !task.reminded_at && !done && (
            <span className="et-task__remind" title={"Hatırlatma: " + formatDateTime(task.remind_at)}>
              {historyIcon}
            </span>
          )}
          {task.focus_seconds >= 60 && (
            <span className="et-task__focus" title="Odakta geçen süre">
              {Math.round(task.focus_seconds / 60)} dk
            </span>
          )}
        </span>
      </button>
      {board && (
        <Link
          className="et-task__board"
          to={`/t/${board.id}${task.element_id ? `?el=${task.element_id}` : ""}`}
          title={task.element_id ? "Tahtada bağlı öğeyi göster" : "Tahtayı aç"}
        >
          <span className="et-task__board-icon">{boardIcon}</span>
          {board.name}
        </Link>
      )}
      {project && (
        <span className="et-task__board" title="Proje">
          <span className="et-task__board-icon">{folderIcon}</span>
          {project.name}
        </span>
      )}
      {onLocate && task.element_id && (
        <button className="et-icon-btn et-icon-btn--sm" title="Tuvalde göster" aria-label="Tuvalde göster" onClick={onLocate}>
          {locateIcon}
        </button>
      )}
      {!done && (
        <span className="et-task__tools">
          <button
            className={"et-icon-btn et-icon-btn--sm" + (inToday ? " is-on" : "")}
            title={inToday ? "Bugünden çıkar" : "Bugüne ekle"}
            aria-label={inToday ? "Bugünden çıkar" : "Bugüne ekle"}
            aria-pressed={inToday}
            onClick={() => (inToday ? dayMut.remove.mutate(task.id) : dayMut.add.mutate(task.id))}
          >
            {sunIcon}
          </button>
          <button
            className="et-icon-btn et-icon-btn--sm"
            title="Odaklan"
            aria-label="Bu göreve odaklan"
            onClick={() => focus.start(task.id)}
          >
            {playIcon}
          </button>
        </span>
      )}
      {assignee && (
        <span className="et-avatar et-avatar--sm" title={assignee.display_name || assignee.email}>
          {(assignee.display_name || assignee.email).slice(0, 1).toUpperCase()}
        </span>
      )}
    </div>
  );
}
