import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { addFocusTime, useMyDay, useTaskMutations, useTasks, type Task } from "../../lib/notesTasks";
import { useBoards, useProjects } from "../../lib/queries";
import { celebrate } from "../../ui/celebrate";
import { CloseIcon, checkIcon } from "../../ui/icons";

/**
 * Odak modu: bir görevde tam ekran, sayaçlı çalışma (Pomodoro süreleri ya da serbest).
 * Küçültülünce sağ altta yüzen bir kapsül olarak sürer. Durum bu cihazda saklanır,
 * sayfa yenilense de kaldığı yerden devam eder.
 */
interface FocusState {
  taskId: string;
  /** Çalışıyorsa başlama anı (ms); duraklatıldıysa null */
  runningSince: number | null;
  /** Önceki çalışma bölümlerinin toplamı (sn) */
  elapsed: number;
  /** Hedef süre (dk); 0 = serbest */
  goal: number;
  minimized: boolean;
}

const KEY = "et.focus";
const GOALS = [15, 25, 50, 0];

interface FocusApi {
  start: (taskId: string) => void;
  activeTaskId: string | null;
}
const Ctx = createContext<FocusApi>({ start: () => {}, activeTaskId: null });
export const useFocus = () => useContext(Ctx);

const load = (): FocusState | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};

const fmt = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(r).padStart(2, "0");
};

export function FocusProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FocusState | null>(load);
  const [, tick] = useState(0);
  const [doneTask, setDoneTask] = useState<Task | null>(null);
  const tasks = useTasks();
  const myDay = useMyDay();
  const projects = useProjects();
  const boards = useBoards();
  const mut = useTaskMutations();
  const navigate = useNavigate();

  const save = useCallback((s: FocusState | null) => {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
    setState(s);
  }, []);

  const elapsedOf = (s: FocusState) => s.elapsed + (s.runningSince ? (Date.now() - s.runningSince) / 1000 : 0);

  // Sayaç: saniyede bir yeniden çiz
  useEffect(() => {
    if (!state?.runningSince) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [state?.runningSince]);

  const task = state ? tasks.data?.find((t) => t.id === state.taskId) : undefined;
  const elapsed = state ? elapsedOf(state) : 0;
  const remaining = state?.goal ? state.goal * 60 - elapsed : null;
  const timeText = remaining !== null ? fmt(Math.abs(remaining)) : fmt(elapsed);
  const over = remaining !== null && remaining <= 0;

  // Sekme başlığında süre
  useEffect(() => {
    if (!state || !task) return;
    const prev = document.title;
    document.title = `${over ? "⏰ " : state.runningSince ? "● " : "❚❚ "}${timeText} · ${task.title}`;
    return () => {
      document.title = prev;
    };
  }, [state, task, timeText, over]);

  // Hedef süre dolunca bir kez uyar
  const [warned, setWarned] = useState(false);
  useEffect(() => {
    if (!over || warned) return;
    setWarned(true);
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      /* yok */
    }
    if (document.hidden && "serviceWorker" in navigator && Notification.permission === "granted") {
      navigator.serviceWorker.ready
        .then((r) => r.showNotification("Süre doldu", { body: task?.title ?? "Odak süresi bitti", tag: "odak" }))
        .catch(() => {});
    }
  }, [over, warned, task?.title]);

  // Görev silindiyse odağı kapat
  useEffect(() => {
    if (state && tasks.data && !task && !doneTask) save(null);
  }, [state, tasks.data, task, doneTask, save]);

  const start = useCallback(
    (taskId: string) => {
      // Önceki odağın süresini kaydet
      if (state && state.taskId !== taskId) addFocusTime(state.taskId, elapsedOf(state)).catch(() => {});
      if (state?.taskId === taskId) return save({ ...state, minimized: false });
      setWarned(false);
      setDoneTask(null);
      save({ taskId, runningSince: Date.now(), elapsed: 0, goal: state?.goal ?? 25, minimized: false });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, save],
  );

  const pauseResume = () =>
    state &&
    save(
      state.runningSince
        ? { ...state, elapsed: elapsedOf(state), runningSince: null }
        : { ...state, runningSince: Date.now() },
    );

  const stop = () => {
    if (state) addFocusTime(state.taskId, elapsedOf(state)).catch(() => {});
    setDoneTask(null);
    save(null);
  };

  const complete = () => {
    if (!state || !task) return;
    addFocusTime(state.taskId, elapsedOf(state)).catch(() => {});
    mut.update.mutate({ id: task.id, status: "done" });
    celebrate(undefined, undefined, true);
    setDoneTask(task);
    save({ ...state, elapsed: elapsedOf(state), runningSince: null, minimized: false });
  };

  // Sıradaki: Bugün listesindeki ilk açık görev
  const next = useMemo(() => {
    const byId = new Map((tasks.data ?? []).map((t) => [t.id, t]));
    return (myDay.data ?? [])
      .map((i) => byId.get(i.task_id))
      .find((t) => t && t.status !== "done" && t.id !== state?.taskId && t.id !== doneTask?.id);
  }, [tasks.data, myDay.data, state?.taskId, doneTask]);

  const shown = doneTask ?? task;
  const where = shown
    ? [
        projects.data?.find((p) => p.id === shown.project_id)?.name,
        boards.data?.find((b) => b.id === shown.board_id)?.name,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const api = useMemo(() => ({ start, activeTaskId: state?.taskId ?? null }), [start, state?.taskId]);

  let ui: ReactNode = null;
  if (state && shown && state.minimized && !doneTask) {
    ui = (
      <div className={"et-focus-pill" + (over ? " is-over" : "")} role="status">
        <button className="et-focus-pill__main" onClick={() => save({ ...state, minimized: false })} title="Odak modunu aç">
          <span className={"et-focus-pill__dot" + (state.runningSince ? " is-running" : "")} />
          <span className="et-focus-pill__title">{shown.title}</span>
          <span className="et-focus-pill__time">{timeText}</span>
        </button>
        <button className="et-focus-pill__btn" onClick={pauseResume} aria-label={state.runningSince ? "Duraklat" : "Devam et"}>
          {state.runningSince ? "❚❚" : "▶"}
        </button>
        <button className="et-focus-pill__btn is-done" onClick={complete} aria-label="Bitti">
          {checkIcon}
        </button>
      </div>
    );
  } else if (state && shown) {
    const pct = remaining !== null ? Math.min(1, elapsed / (state.goal * 60)) : (elapsed % 60) / 60;
    const R = 120;
    const C = 2 * Math.PI * R;
    ui = (
      <div className="et-focus" role="dialog" aria-modal="true" aria-label="Odak modu">
        <div className="et-focus__top">
          <span className="et-focus__label">Odak</span>
          <span style={{ flex: 1 }} />
          {!doneTask && (
            <button className="et-focus__ghost" onClick={() => save({ ...state, minimized: true })}>
              Küçült
            </button>
          )}
          <button className="et-focus__close" onClick={stop} aria-label="Odağı bitir">
            {CloseIcon}
          </button>
        </div>

        {doneTask ? (
          <div className="et-focus__center">
            <div className="et-focus__party">🎉</div>
            <h1 className="et-focus__title">Harika, bitti!</h1>
            <p className="et-focus__where">
              “{doneTask.title}” · {fmt(state.elapsed)} odaklandın
            </p>
            <div className="et-focus__actions">
              {next ? (
                <button className="et-focus__primary" onClick={() => start(next.id)}>
                  Sıradaki: {next.title} →
                </button>
              ) : (
                <p className="et-focus__where">Bugün listende başka açık görev yok. 🌿</p>
              )}
              <button className="et-focus__ghost" onClick={stop}>
                Kapat
              </button>
            </div>
          </div>
        ) : (
          <div className="et-focus__center">
            {where && <p className="et-focus__where">{where}</p>}
            <h1 className="et-focus__title">{shown.title}</h1>
            <div className={"et-focus__ring" + (over ? " is-over" : "")}>
              <svg viewBox="0 0 280 280" aria-hidden>
                <circle cx="140" cy="140" r={R} className="et-focus__track" />
                <circle
                  cx="140"
                  cy="140"
                  r={R}
                  className="et-focus__progress"
                  strokeDasharray={C}
                  strokeDashoffset={C * (1 - pct)}
                />
              </svg>
              <div className="et-focus__time">
                {over && "+"}
                {timeText}
                <span>{over ? "süre doldu" : remaining !== null ? "kaldı" : "geçti"}</span>
              </div>
            </div>
            <div className="et-seg et-focus__goals" role="radiogroup" aria-label="Süre">
              {GOALS.map((g) => (
                <button
                  key={g}
                  role="radio"
                  aria-checked={state.goal === g}
                  className={"et-seg__item" + (state.goal === g ? " is-active" : "")}
                  onClick={() => {
                    setWarned(false);
                    save({ ...state, goal: g });
                  }}
                >
                  {g ? `${g} dk` : "Serbest"}
                </button>
              ))}
            </div>
            <div className="et-focus__actions">
              <button className="et-focus__ghost et-focus__ghost--lg" onClick={pauseResume}>
                {state.runningSince ? "Duraklat" : "Devam et"}
              </button>
              <button className="et-focus__primary" onClick={complete}>
                <span className="et-focus__check">{checkIcon}</span> Bitti
              </button>
            </div>
            {shown.board_id && (
              <button
                className="et-focus__link"
                onClick={() => {
                  save({ ...state, minimized: true });
                  navigate(`/t/${shown.board_id}${shown.element_id ? `?el=${shown.element_id}` : ""}`);
                }}
              >
                Tahtada aç →
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <Ctx.Provider value={api}>
      {children}
      {ui && createPortal(ui, document.body)}
    </Ctx.Provider>
  );
}
