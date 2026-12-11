import { useEffect, useRef, useState } from "react";
import { formatDate, formatDateTime, isOverdue } from "../../lib/dates";
import { STATUS_LABEL, consumeNewTask, useMyDay, useMyDayMutations, useTaskMutations, type Task } from "../../lib/notesTasks";
import { useMembers, useBoards, useProjects } from "../../lib/queries";
import { Link } from "react-router-dom";
import { boardIcon, checkIcon, folderIcon, historyIcon, locateIcon, playIcon, sunIcon } from "../../ui/icons";
import { celebrate, celebrateFrom } from "../../ui/celebrate";
import { useFocus } from "../focus/Focus";
import { toast } from "../../ui/toast";
import { useMember } from "../../lib/workspace";
import { ProjectIcon } from "../../ui/EntityIcon";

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
  const myId = useMember().user_id;
  const assignee = members.data?.find((m) => m.user_id === task.assignee_id);
  const board = showBoard ? boards.data?.find((b) => b.id === task.board_id) : null;
  const project = showProject && !board ? projects.data?.find((p) => p.id === task.project_id) : null;
  const done = task.status === "done";
  const overdue = isOverdue(task.due_at, done);
  const inToday = !!myDay.data?.some((i) => i.task_id === task.id);
  const focusing = focus.activeTaskId === task.id;

  // ── Telefonda kaydırma: sağa = bitti, sola = Bugün'e ekle/çıkar ──
  const swipe = useRef<{ x: number; y: number; locked: boolean; fired: boolean } | null>(null);
  const swallowClick = useRef(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState<"" | "fly" | "back">("");
  const [flash, setFlash] = useState<"" | "done" | "sun">("");
  // yeni eklenen görev listeye "düşerek" gelir
  const [fresh, setFresh] = useState(() => consumeNewTask(task.id));
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(false), 2000);
    return () => clearTimeout(t);
  }, [fresh]);
  const THRESHOLD = 72;
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch" || anim) return;
    swipe.current = { x: e.clientX, y: e.clientY, locked: false, fired: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!s) return;
    const ddx = e.clientX - s.x;
    const ddy = e.clientY - s.y;
    if (!s.locked) {
      if (Math.abs(ddy) > 10 && Math.abs(ddy) > Math.abs(ddx)) {
        swipe.current = null; // dikey kaydırma: sayfaya bırak
        return;
      }
      if (Math.abs(ddx) < 12) return;
      s.locked = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    // eşiği geçince hafif direnç
    const lim = (v: number) => (Math.abs(v) <= THRESHOLD ? v : Math.sign(v) * (THRESHOLD + (Math.abs(v) - THRESHOLD) * 0.35));
    const next = lim(done && ddx < 0 ? 0 : ddx);
    if (!s.fired && Math.abs(next) >= THRESHOLD) {
      s.fired = true;
      navigator.vibrate?.(10);
    } else if (s.fired && Math.abs(next) < THRESHOLD) s.fired = false;
    setDx(next);
  };
  const settle = () => {
    setAnim("back");
    setDx(0);
    setTimeout(() => setAnim(""), 360);
  };
  const endSwipe = (e: React.PointerEvent, cancelled = false) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.locked) return;
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 400);
    const final = dx;
    if (cancelled || Math.abs(final) < THRESHOLD) return settle();
    // Eşik geçildi: satır kenara uçar, iş yapılır, satır yeni haliyle geri gelir ve parlar
    const dir = final > 0 ? 1 : -1;
    const width = rowRef.current?.offsetWidth ?? 320;
    const { clientX, clientY } = e;
    setAnim("fly");
    setDx(dir * (width + 24));
    navigator.vibrate?.(18);
    setTimeout(() => {
      if (dir > 0) {
        if (!done) celebrate(clientX, clientY);
        mut.update.mutate({ id: task.id, status: done ? "todo" : "done" });
        setFlash("done");
      } else {
        if (inToday) dayMut.remove.mutate(task.id);
        else dayMut.add.mutate(task.id);
        toast(inToday ? "Bugün listesinden çıkarıldı" : "☀ Bugün listesine eklendi");
        setFlash("sun");
      }
      settle();
      setTimeout(() => setFlash(""), 1100);
    }, 200);
  };
  const rowStyle: React.CSSProperties | undefined =
    dx || anim
      ? {
          transform: `translateX(${dx}px)`,
          transition:
            anim === "fly"
              ? "transform 200ms cubic-bezier(0.4, 0, 1, 1)"
              : anim === "back"
                ? "transform 340ms cubic-bezier(0.32, 0.72, 0, 1)"
                : "none",
        }
      : undefined;
  const progress = Math.min(Math.abs(dx) / THRESHOLD, 1);

  const row = (
    <div
      ref={rowRef}
      data-task-id={task.id}
      className={
        "et-task" +
        (done ? " is-done" : "") +
        (focusing ? " is-focusing" : "") +
        (fresh ? " is-new" : "") +
        (flash ? " is-flash-" + flash : "")
      }
      style={rowStyle}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endSwipe(e)}
      onPointerCancel={(e) => endSwipe(e, true)}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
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
          <span className="et-task__board-icon"><ProjectIcon project={project} /></span>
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
        <span
          className={"et-avatar et-avatar--sm" + (assignee.user_id === myId ? " is-me" : "")}
          title={assignee.display_name || assignee.email}
        >
          {(assignee.display_name || assignee.email).slice(0, 1).toUpperCase()}
        </span>
      )}
    </div>
  );

  return (
    <div className={"et-swipe" + (dx > 0 ? " is-right" : dx < 0 ? " is-left" : "")}>
      {dx !== 0 && (
        <div
          className={"et-swipe__bg" + (Math.abs(dx) >= THRESHOLD ? " is-armed" : "")}
          style={{ "--p": progress } as React.CSSProperties}
          aria-hidden
        >
          <span className="et-swipe__done">
            {checkIcon} {done ? "Geri al" : "Bitti"}
          </span>
          <span className="et-swipe__sun">
            {inToday ? "Bugünden çıkar" : "Bugüne ekle"} {sunIcon}
          </span>
        </div>
      )}
      {row}
    </div>
  );
}
