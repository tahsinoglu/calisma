import { formatDate, formatDateTime, isOverdue } from "../../lib/dates";
import { STATUS_LABEL, useTaskMutations, type Task } from "../../lib/notesTasks";
import { useMembers, useBoards } from "../../lib/queries";
import { Link } from "react-router-dom";
import { boardIcon, checkIcon, historyIcon, locateIcon } from "../../ui/icons";

/** Tek satır görev: tek tıkla bitti, başlık, kişi, son tarih. Tıklayınca ayrıntı. */
export function TaskRow({
  task,
  onOpen,
  showBoard = false,
  onLocate,
}: {
  task: Task;
  onOpen: () => void;
  showBoard?: boolean;
  /** Bağlı öğeyi tuvalde göster (tahta panelinde) */
  onLocate?: () => void;
}) {
  const members = useMembers();
  const boards = useBoards();
  const mut = useTaskMutations();
  const assignee = members.data?.find((m) => m.user_id === task.assignee_id);
  const board = showBoard ? boards.data?.find((b) => b.id === task.board_id) : null;
  const done = task.status === "done";
  const overdue = isOverdue(task.due_at, done);

  return (
    <div className={"et-task" + (done ? " is-done" : "")}>
      <button
        className={"et-check" + (done ? " is-checked" : "")}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? "Yapılacak olarak işaretle" : "Bitti olarak işaretle"}
        onClick={() => mut.update.mutate({ id: task.id, status: done ? "todo" : "done" })}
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
      {onLocate && task.element_id && (
        <button className="et-icon-btn et-icon-btn--sm" title="Tuvalde göster" aria-label="Tuvalde göster" onClick={onLocate}>
          {locateIcon}
        </button>
      )}
      {assignee && (
        <span className="et-avatar et-avatar--sm" title={assignee.display_name || assignee.email}>
          {(assignee.display_name || assignee.email).slice(0, 1).toUpperCase()}
        </span>
      )}
    </div>
  );
}
