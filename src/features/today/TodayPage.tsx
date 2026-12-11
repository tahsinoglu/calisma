import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "../../app/PageHeader";
import { useMember, useWsId } from "../../lib/workspace";
import {
  focusSecondsOn,
  todayStr,
  useMyDay,
  useMyDayBulk,
  useMyDayMutations,
  useMyDayPast,
  useTasks,
  type Task,
} from "../../lib/notesTasks";
import { qk, useBoards, useProjects, useTreeMutations } from "../../lib/queries";
import { errorText, supabase } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { PromptDialog } from "../../ui/Dialog";
import { EmptyState } from "../../ui/EmptyState";
import { celebrate } from "../../ui/celebrate";
import {
  CloseIcon,
  PlusIcon,
  checkIcon,
  folderIcon,
  photoIcon,
  playIcon,
  sparklesIcon,
  sunIcon,
} from "../../ui/icons";
import { useFocus } from "../focus/Focus";
import { Composer, focusComposer } from "../tasks/Composer";
import { TaskDialog } from "../tasks/TaskDialog";
import { TaskRow } from "../tasks/TaskRow";
import { lastBoardKey } from "../boards/boardActions";
import { SAMPLE_PROJECT_NAME, createSampleProject } from "./sampleProject";

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtMinutes = (sec: number) => {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa ${m % 60 ? (m % 60) + " dk" : ""}`.trim();
};

/** /bugun — ana ekran: büyük kartlar, ilk kullanım, dünden kalanlar, bugün listesi, gün özeti */
export function TodayPage() {
  const me = useMember();
  const tasks = useTasks();
  const myDay = useMyDay();
  const dayMut = useMyDayMutations();
  const focus = useFocus();
  const [open, setOpen] = useState<Task | null>(null);

  const byId = useMemo(() => new Map((tasks.data ?? []).map((t) => [t.id, t])), [tasks.data]);
  const today = useMemo(() => {
    const list = (myDay.data ?? []).map((i) => byId.get(i.task_id)).filter((t): t is Task => !!t);
    const openList = list.filter((t) => t.status !== "done");
    const doneList = list.filter((t) => t.status === "done");
    const inDay = new Set(list.map((t) => t.id));
    const endToday = new Date();
    endToday.setHours(23, 59, 59, 999);
    const suggestions = (tasks.data ?? []).filter(
      (t) =>
        t.assignee_id === me.user_id &&
        t.status !== "done" &&
        !inDay.has(t.id) &&
        t.due_at &&
        new Date(t.due_at).getTime() <= endToday.getTime(),
    );
    return { openList, doneList, suggestions, total: list.length };
  }, [myDay.data, byId, tasks.data, me.user_id]);

  const rows = (list: Task[]) =>
    list.map((t) => <TaskRow key={t.id} task={t} showBoard showProject onOpen={() => setOpen(t)} />);
  const dateLong = new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
  const loading = tasks.isLoading || myDay.isLoading;

  return (
    <div className="et-page">
      <PageHeader title="Bugün" />
      <div className="et-page__body et-tasks-page et-home">
        <p className="et-home__date">{dateLong}</p>
        <HomeTiles todayOpen={today.openList.length} />
        <Onboarding />
        <CarryCard />
        <DaySummary />

        <section className="et-today" id="bugun-liste">
          <div>
            <h2 className="et-today__title">Bugünün listesi</h2>
            {today.total > 0 && (
              <>
                <p className="et-today__progress">
                  {today.doneList.length}/{today.total} bitti
                </p>
                <div className="et-today__bar">
                  <span style={{ width: `${(today.doneList.length / today.total) * 100}%` }} />
                </div>
              </>
            )}
          </div>
        </section>

        <Composer mode="today" />

        {loading && <p className="et-muted">Yükleniyor…</p>}

        {!loading && today.total === 0 && (
          <EmptyState
            icon={sunIcon}
            tone="sun"
            title="Bugün listen boş"
            text={
              today.suggestions.length
                ? `Tarihi bugün ya da geçmiş ${today.suggestions.length} görevin var.`
                : "Yukarıya yaz ya da Görevler'de bir görevin ☀ düğmesine bas."
            }
            action={
              today.suggestions.length ? (
                <button
                  className="et-btn et-btn--primary et-btn--lg"
                  onClick={() => today.suggestions.forEach((t) => dayMut.add.mutate(t.id))}
                >
                  <span className="et-btn__icon">{sunIcon}</span>
                  Hepsini bugüne ekle
                </button>
              ) : (
                <button className="et-btn et-btn--primary et-btn--lg" onClick={focusComposer}>
                  <span className="et-btn__icon">{PlusIcon}</span>
                  Bir şey ekle
                </button>
              )
            }
          />
        )}

        {today.openList.length > 0 && (
          <section className="et-task-group">
            <div className="et-card et-card--list">{rows(today.openList)}</div>
            <button className="et-focus-link" onClick={() => focus.start(today.openList[0].id)}>
              <span className="et-focus-link__icon">{playIcon}</span>
              <span>
                Odaklan <span className="et-muted">· sıradaki: {today.openList[0].title}</span>
              </span>
            </button>
          </section>
        )}
        {today.total > 0 && today.openList.length === 0 && (
          <EmptyState icon={checkIcon} tone="green" title="Bugünün listesi bitti" text="Harika iş! 🎉" />
        )}
        {today.suggestions.length > 0 && today.total > 0 && (
          <section className="et-task-group">
            <h2 className="et-task-group__title">
              Önerilen <span className="et-muted">tarihi bugün ya da geçmiş</span>
            </h2>
            <div className="et-card et-card--list">{rows(today.suggestions)}</div>
          </section>
        )}
        {today.doneList.length > 0 && (
          <section className="et-task-group">
            <h2 className="et-task-group__title">
              Bitenler <span className="et-muted">{today.doneList.length}</span>
            </h2>
            <div className="et-card et-card--list">{rows(today.doneList)}</div>
          </section>
        )}
      </div>
      {open && <TaskDialog task={open} defaults={{ assignee_id: me.user_id }} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ───────────── Büyük kartlar (Apple Anımsatıcılar tarzı) ─────────────
// Dolgulu, yumuşak köşeli simgeler (degrade zemin üstünde beyaz)
const svg = (children: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
    {children}
  </svg>
);
const tileIcons = {
  sun: svg(
    <>
      <circle cx="12" cy="12" r="4.6" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <rect key={a} x="11" y="1.6" width="2" height="3.6" rx="1" transform={`rotate(${a} 12 12)`} />
      ))}
    </>,
  ),
  user: svg(
    <>
      <circle cx="12" cy="8" r="4.2" />
      <path d="M4 20.2c0-3.9 3.6-6.4 8-6.4s8 2.5 8 6.4c0 .6-.4.8-1 .8H5c-.6 0-1-.2-1-.8z" />
    </>,
  ),
  clock: svg(
    <path
      fillRule="evenodd"
      d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 4.2a1 1 0 0 0-1 1V12c0 .3.1.5.3.7l3 3a1 1 0 0 0 1.4-1.4L13 11.6V7.7a1 1 0 0 0-1-1z"
    />,
  ),
  folder: svg(
    <path d="M3 6.8A2.8 2.8 0 0 1 5.8 4h3.3c.7 0 1.4.3 1.9.8L12.4 6h5.8A2.8 2.8 0 0 1 21 8.8v8.4a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 17.2V6.8z" />,
  ),
};
function HomeTiles({ todayOpen }: { todayOpen: number }) {
  const me = useMember();
  const tasks = useTasks();
  const projects = useProjects();
  const { mine, overdue } = useMemo(() => {
    const now = Date.now();
    const list = (tasks.data ?? []).filter((t) => t.assignee_id === me.user_id && t.status !== "done");
    return { mine: list.length, overdue: list.filter((t) => t.due_at && new Date(t.due_at).getTime() < now).length };
  }, [tasks.data, me.user_id]);
  const projectCount = (projects.data ?? []).filter((p) => !p.archived_at).length;
  const tile = (to: string, icon: React.ReactNode, tone: string, label: string, count: number, onClick?: () => void) => (
    <Link
      to={to}
      className={"et-tile is-" + tone}
      onClick={
        onClick &&
        ((e) => {
          e.preventDefault();
          onClick();
        })
      }
    >
      <span className="et-tile__icon">{icon}</span>
      <span className="et-tile__count">{count}</span>
      <span className="et-tile__label">{label}</span>
    </Link>
  );
  return (
    <nav className="et-tiles" aria-label="Özet">
      {tile("/bugun", tileIcons.sun, "sun", "Bugün", todayOpen, () =>
        document.getElementById("bugun-liste")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      )}
      {tile("/gorevler", tileIcons.user, "primary", "Bana atanan", mine)}
      {tile("/gorevler?f=geciken", tileIcons.clock, "red", "Geciken", overdue)}
      {tile("/tahtalar", tileIcons.folder, "blue", "Projeler", projectCount)}
    </nav>
  );
}

// ───────────── İlk kullanım: 3 adım ─────────────
const onboardKey = (ws: string) => `et.onboardHidden.${ws}`;

function Onboarding() {
  const ws = useWsId();
  const me = useMember();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const projects = useProjects();
  const boards = useBoards();
  const tasks = useTasks();
  const mut = useTreeMutations();
  const [hidden, setHidden] = useState(() => localStorage.getItem(onboardKey(ws)) === "1");
  const [newProject, setNewProject] = useState(false);
  const [busy, setBusy] = useState(false);

  const boardIds = useMemo(() => (boards.data ?? []).map((b) => b.id), [boards.data]);
  const images = useQuery({
    queryKey: ["boardFilesAny", ws, boardIds.length],
    enabled: !hidden && boardIds.length > 0,
    queryFn: async () => {
      const { count } = await supabase
        .from("board_files")
        .select("file_id", { count: "exact", head: true })
        .in("board_id", boardIds.slice(0, 100));
      return count ?? 0;
    },
  });

  const activeProjects = (projects.data ?? []).filter((p) => !p.archived_at);
  const steps = [
    { done: activeProjects.length > 0, label: "Bir proje oluştur", icon: folderIcon },
    { done: (tasks.data ?? []).length > 0, label: "İlk görevini ekle", icon: checkIcon },
    { done: (images.data ?? 0) > 0, label: "Tahtaya bir görsel yapıştır", icon: photoIcon },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const loading = projects.isLoading || tasks.isLoading || boards.isLoading || (boardIds.length > 0 && images.isLoading);
  if (hidden || loading || doneCount === steps.length) return null;
  const hasSample = activeProjects.some((p) => p.name === SAMPLE_PROJECT_NAME);

  const openFirstBoard = () => {
    const live = (boards.data ?? []).filter((b) => !b.archived_at);
    const p = activeProjects[0];
    const last = p && localStorage.getItem(lastBoardKey(p.id));
    const b = live.find((x) => x.id === last) ?? live[0];
    if (b) {
      navigate(`/t/${b.id}`);
      toast("Bir ekran görüntüsü kopyala, tahtaya tıkla ve Ctrl/Cmd + V ile yapıştır.");
    } else setNewProject(true);
  };

  const actions = [() => setNewProject(true), focusComposer, openFirstBoard];
  const actionLabels = ["Oluştur", "Ekle", "Tahtayı aç"];

  const addSample = async () => {
    setBusy(true);
    try {
      const r = await createSampleProject(ws, me.user_id);
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.projects }),
        qc.invalidateQueries({ queryKey: qk.boards }),
        qc.invalidateQueries({ queryKey: ["tasks"] }),
        qc.invalidateQueries({ queryKey: ["myDay"] }),
      ]);
      toast("Örnek proje eklendi. Görevlerle oynayabilir, tahtasını açabilirsin.");
      localStorage.setItem(lastBoardKey(r.projectId), r.boardId);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="et-onboard" aria-label="Başlarken">
      <div className="et-onboard__head">
        <div>
          <h2>Başlarken</h2>
          <p className="et-muted">
            {doneCount}/{steps.length} adım · birkaç dakikada hazırsın
          </p>
        </div>
        <button
          className="et-icon-btn et-icon-btn--sm"
          aria-label="Başlarken kartını gizle"
          title="Gizle"
          onClick={() => {
            localStorage.setItem(onboardKey(ws), "1");
            setHidden(true);
          }}
        >
          {CloseIcon}
        </button>
      </div>
      <ol className="et-onboard__steps">
        {steps.map((s, i) => (
          <li key={s.label} className={s.done ? "is-done" : ""}>
            <span className="et-onboard__mark">{s.done ? checkIcon : s.icon}</span>
            <span className="et-onboard__label">{s.label}</span>
            {!s.done && (
              <button className="et-btn et-btn--sm et-btn--primary" onClick={actions[i]} disabled={busy}>
                {actionLabels[i]}
              </button>
            )}
          </li>
        ))}
      </ol>
      {!hasSample && (
        <button className="et-onboard__sample" onClick={addSample} disabled={busy}>
          <span className="et-onboard__sample-icon">{sparklesIcon}</span>
          <span>
            <b>{busy ? "Ekleniyor…" : "Örnek proje ekle"}</b>
            <span className="et-muted">Hazır görevler ve bir tahta; kurcalayarak öğren.</span>
          </span>
        </button>
      )}
      {newProject && (
        <PromptDialog
          title="Yeni proje"
          label="Proje adı"
          confirmLabel="Oluştur"
          onClose={() => setNewProject(false)}
          onSubmit={async (name) => {
            setNewProject(false);
            try {
              const p = await mut.createProject.mutateAsync(name);
              const b = await mut.createBoard.mutateAsync({ projectId: p.id, name: "Tahta 1" });
              navigate(`/t/${b.id}`);
            } catch (err) {
              toast(errorText(err), "error");
            }
          }}
        />
      )}
    </section>
  );
}

// ───────────── Dünden kalanlar ─────────────
function CarryCard() {
  const tasks = useTasks();
  const past = useMyDayPast();
  const myDay = useMyDay();
  const bulk = useMyDayBulk();
  const { items, fromYesterday } = useMemo(() => {
    const byId = new Map((tasks.data ?? []).map((t) => [t.id, t]));
    const inToday = new Set((myDay.data ?? []).map((i) => i.task_id));
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = ymd(y);
    const list = (past.data ?? [])
      .filter((i) => !inToday.has(i.task_id))
      .map((i) => ({ item: i, task: byId.get(i.task_id) }))
      .filter((x): x is { item: typeof x.item; task: Task } => !!x.task && x.task.status !== "done");
    return { items: list, fromYesterday: list.every((x) => x.item.day === yesterday) };
  }, [tasks.data, past.data, myDay.data]);
  // bitmiş ya da silinmiş görevlerin eski kayıtlarını sessizce temizle
  const stale = useMemo(() => {
    const byId = new Map((tasks.data ?? []).map((t) => [t.id, t]));
    return (past.data ?? []).filter((i) => byId.get(i.task_id)?.status === "done").map((i) => i.task_id);
  }, [tasks.data, past.data]);
  const clear = bulk.clear.mutate;
  const staleKey = stale.join(",");
  useEffect(() => {
    if (staleKey) clear(staleKey.split(","));
  }, [staleKey, clear]);

  if (!items.length) return null;
  const ids = items.map((x) => x.task.id);
  const n = items.length;
  return (
    <section className="et-daycard is-carry">
      <span className="et-daycard__icon">{sunIcon}</span>
      <div className="et-daycard__body">
        <h2>
          {fromYesterday ? "Dünden" : "Önceki günlerden"} {n} iş kaldı
        </h2>
        <p className="et-muted">
          {items
            .slice(0, 3)
            .map((x) => x.task.title)
            .join(" · ")}
          {n > 3 ? ` +${n - 3}` : ""}
        </p>
        <div className="et-daycard__actions">
          <button className="et-btn et-btn--primary et-btn--sm" onClick={() => bulk.carry.mutate(ids)}>
            Bugüne al
          </button>
          <button className="et-btn et-btn--sm" onClick={() => bulk.clear.mutate(ids)}>
            Gerek yok
          </button>
        </div>
      </div>
    </section>
  );
}

// ───────────── Gün ve hafta özeti (akşam) ─────────────
const summaryKey = () => `et.daySummaryHidden.${todayStr()}`;

function DaySummary() {
  const me = useMember();
  const tasks = useTasks();
  const myDay = useMyDay();
  const [hidden, setHidden] = useState(() => localStorage.getItem(summaryKey()) === "1");
  const stats = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monday = new Date(startToday);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weekDays: string[] = [];
    for (let d = new Date(monday); d <= startToday; d.setDate(d.getDate() + 1)) weekDays.push(ymd(d));
    const inDay = new Set((myDay.data ?? []).map((i) => i.task_id));
    const mineDone = (tasks.data ?? []).filter(
      (t) => t.status === "done" && t.completed_at && (t.assignee_id === me.user_id || inDay.has(t.id)),
    );
    const at = (t: Task) => new Date(t.completed_at!).getTime();
    return {
      doneToday: mineDone.filter((t) => at(t) >= startToday.getTime()).length,
      doneWeek: mineDone.filter((t) => at(t) >= monday.getTime()).length,
      focusToday: focusSecondsOn([todayStr()]),
      focusWeek: focusSecondsOn(weekDays),
    };
  }, [tasks.data, myDay.data, me.user_id]);

  const evening = new Date().getHours() >= 18;
  if (hidden || !evening || (stats.doneToday === 0 && stats.focusToday < 60 && stats.doneWeek === 0)) return null;
  return (
    <section className="et-daycard is-summary">
      <span className="et-daycard__icon">{checkIcon}</span>
      <div className="et-daycard__body">
        <h2>Günün özeti</h2>
        <div className="et-stats">
          <div>
            <b>{stats.doneToday}</b>
            <span>bugün biten</span>
          </div>
          <div>
            <b>{fmtMinutes(stats.focusToday)}</b>
            <span>bugün odak</span>
          </div>
          <div>
            <b>{stats.doneWeek}</b>
            <span>bu hafta biten</span>
          </div>
          <div>
            <b>{fmtMinutes(stats.focusWeek)}</b>
            <span>bu hafta odak</span>
          </div>
        </div>
        {stats.doneToday > 0 && (
          <button className="et-link" onClick={(e) => celebrate(e.clientX, e.clientY, true)}>
            Kutla 🎉
          </button>
        )}
      </div>
      <button
        className="et-icon-btn et-icon-btn--sm et-daycard__close"
        aria-label="Özeti kapat"
        onClick={() => {
          localStorage.setItem(summaryKey(), "1");
          setHidden(true);
        }}
      >
        {CloseIcon}
      </button>
    </section>
  );
}
