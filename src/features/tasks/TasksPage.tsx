import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../app/PageHeader";
import { useMember } from "../../lib/workspace";
import {
  STATUS_LABEL,
  useMyDay,
  useMyDayMutations,
  useTaskMutations,
  useTasks,
  type Task,
  type TaskInput,
  type TaskStatus,
} from "../../lib/notesTasks";
import { useMembers, useProjects } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { fromLocalInput } from "../../lib/dates";
import { toast } from "../../ui/toast";
import { Segmented } from "../../ui/Segmented";
import { PlusIcon, chevronDownIcon, folderIcon, playIcon, sunIcon, usersIcon } from "../../ui/icons";
import { useFocus } from "../focus/Focus";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";

type View = "today" | "mine" | "all";
type GroupBy = "project" | "date";
type DateFilter = "all" | "overdue" | "today" | "week" | "none";
const DATE_LABEL: Record<DateFilter, string> = {
  all: "Tüm tarihler",
  overdue: "Gecikmiş",
  today: "Bugün",
  week: "Bu hafta",
  none: "Tarihsiz",
};
const GROUP_KEY = "et.taskGroup";
const LAST_PROJECT_KEY = "et.lastTaskProject";
const VIEW_PARAM: Record<string, View> = { bugun: "today", tum: "all" };

/** /gorevler — Bugün, Görevlerim, Tüm görevler */
export function TasksPage() {
  const me = useMember();
  const tasks = useTasks();
  const members = useMembers();
  const projects = useProjects();
  const myDay = useMyDay();
  const focus = useFocus();
  const [params, setParams] = useSearchParams();
  const view: View = VIEW_PARAM[params.get("v") ?? ""] ?? "mine";
  const [groupBy, setGroupByState] = useState<GroupBy>(
    () => (localStorage.getItem(GROUP_KEY) as GroupBy) || "project",
  );
  const setGroupBy = (g: GroupBy) => {
    localStorage.setItem(GROUP_KEY, g);
    setGroupByState(g);
  };
  const [person, setPerson] = useState<string>("");
  const [status, setStatus] = useState<TaskStatus | "open" | "">("open");
  const [date, setDate] = useState<DateFilter>("all");
  const [open, setOpen] = useState<Task | "new" | null>(null);
  const openId = params.get("g");
  const openFromUrl = openId ? tasks.data?.find((t) => t.id === openId) : undefined;

  const activeProjects = useMemo(() => (projects.data ?? []).filter((p) => !p.archived_at), [projects.data]);
  const byId = useMemo(() => new Map((tasks.data ?? []).map((t) => [t.id, t])), [tasks.data]);

  const filtered = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endToday = startToday + 86_400_000;
    const endWeek = startToday + 7 * 86_400_000;
    return (tasks.data ?? []).filter((t) => {
      if (view === "mine" && t.assignee_id !== me.user_id) return false;
      if (view === "all" && person && (person === "none" ? t.assignee_id : t.assignee_id !== person)) return false;
      if (status === "open" && t.status === "done") return false;
      if (status && status !== "open" && t.status !== status) return false;
      const due = t.due_at ? new Date(t.due_at).getTime() : null;
      if (date === "none" && due !== null) return false;
      if (date === "overdue" && !(due !== null && due < now.getTime() && t.status !== "done")) return false;
      if (date === "today" && !(due !== null && due >= startToday && due < endToday)) return false;
      if (date === "week" && !(due !== null && due < endWeek)) return false;
      return true;
    });
  }, [tasks.data, view, me.user_id, person, status, date]);

  // Tarihe göre: Gecikmiş, Bugün, Yakında, Tarihsiz, Bitti
  const dateGroups = useMemo(() => {
    const now = Date.now();
    const d = new Date();
    const endToday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const g: Record<string, Task[]> = { Gecikmiş: [], Bugün: [], Yakında: [], Tarihsiz: [], Bitti: [] };
    for (const t of filtered) {
      if (t.status === "done") g.Bitti.push(t);
      else if (!t.due_at) g.Tarihsiz.push(t);
      else {
        const due = new Date(t.due_at).getTime();
        if (due < now) g.Gecikmiş.push(t);
        else if (due < endToday) g.Bugün.push(t);
        else g.Yakında.push(t);
      }
    }
    g.Bitti.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
    return Object.entries(g).filter(([, list]) => list.length);
  }, [filtered]);

  // Projeye göre: her aktif proje (boş olsa da, hızlı ekleme için) + projesiz
  const projectGroups = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of filtered) {
      const k = t.project_id ?? "";
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    const sortOpenFirst = (l: Task[]) =>
      [...l].sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
    const list = activeProjects.map((p) => ({ id: p.id, name: p.name, tasks: sortOpenFirst(m.get(p.id) ?? []) }));
    // arşivlenmiş projelerdeki görevler de görünsün
    for (const [k, l] of m) {
      if (k && !activeProjects.some((p) => p.id === k)) {
        const name = projects.data?.find((p) => p.id === k)?.name ?? "Proje";
        list.push({ id: k, name: name + " (arşiv)", tasks: sortOpenFirst(l) });
      }
    }
    list.push({ id: "", name: "Projesiz", tasks: sortOpenFirst(m.get("") ?? []) });
    return list;
  }, [filtered, activeProjects, projects.data]);

  // Bugün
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

  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === "all") next.set("v", "tum");
    else if (v === "today") next.set("v", "bugun");
    else next.delete("v");
    setParams(next, { replace: true });
  };

  const rows = (list: Task[], showProject = false) =>
    list.map((t) => <TaskRow key={t.id} task={t} showBoard showProject={showProject} onOpen={() => setOpen(t)} />);

  const dateLong = new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="et-page">
      <PageHeader
        title="Görevler"
        actions={
          <button className="et-btn et-btn--primary et-btn--sm" onClick={() => setOpen("new")}>
            <span className="et-btn__icon">{PlusIcon}</span>
            Yeni görev
          </button>
        }
      />
      <div className="et-page__body et-tasks-page">
        <div className="et-toolbar">
          <Segmented<View>
            label="Görünüm"
            value={view}
            onChange={setView}
            options={[
              { value: "today", label: "Bugün" },
              { value: "mine", label: "Görevlerim" },
              { value: "all", label: "Tümü" },
            ]}
          />
          {view !== "today" && (
            <div className="et-filters">
              <Segmented<GroupBy>
                label="Gruplama"
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: "project", label: "Projeye göre" },
                  { value: "date", label: "Tarihe göre" },
                ]}
              />
              {view === "all" && (
                <select className="et-input et-input--sm" value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Kişi">
                  <option value="">Herkes</option>
                  <option value="none">Atanmamış</option>
                  {(members.data ?? []).map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.display_name || m.email}
                    </option>
                  ))}
                </select>
              )}
              <select
                className="et-input et-input--sm"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus | "open" | "")}
                aria-label="Durum"
              >
                <option value="open">Açık olanlar</option>
                <option value="">Tüm durumlar</option>
                {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <select className="et-input et-input--sm" value={date} onChange={(e) => setDate(e.target.value as DateFilter)} aria-label="Tarih">
                {(Object.keys(DATE_LABEL) as DateFilter[]).map((k) => (
                  <option key={k} value={k}>
                    {DATE_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <Composer view={view} />

        {tasks.isLoading && <p className="et-muted">Yükleniyor…</p>}

        {view === "today" && !tasks.isLoading && (
          <>
            <section className="et-today">
              <div>
                <p className="et-today__date">{dateLong}</p>
                <p className="et-today__progress">
                  {today.total
                    ? `${today.doneList.length}/${today.total} bitti`
                    : "Bugün neye odaklanacaksın? Görevlerdeki ☀ ile listene ekle."}
                </p>
                {today.total > 0 && (
                  <div className="et-today__bar">
                    <span style={{ width: `${(today.doneList.length / today.total) * 100}%` }} />
                  </div>
                )}
              </div>
              {today.openList.length > 0 && (
                <button className="et-focus__primary et-today__go" onClick={() => focus.start(today.openList[0].id)}>
                  <span className="et-focus__check">{playIcon}</span> Odaklan
                </button>
              )}
            </section>
            {today.openList.length > 0 && (
              <section className="et-task-group">
                <div className="et-card et-card--list">{rows(today.openList, true)}</div>
              </section>
            )}
            {today.total > 0 && today.openList.length === 0 && (
              <div className="et-empty et-empty--inline">
                <p>🎉 Bugünün listesi bitti. Harika iş!</p>
              </div>
            )}
            {today.suggestions.length > 0 && (
              <section className="et-task-group">
                <h2 className="et-task-group__title">
                  Önerilen <span className="et-muted">tarihi bugün ya da geçmiş</span>
                </h2>
                <div className="et-card et-card--list">{rows(today.suggestions, true)}</div>
              </section>
            )}
            {today.doneList.length > 0 && (
              <section className="et-task-group">
                <h2 className="et-task-group__title">
                  Bitenler <span className="et-muted">{today.doneList.length}</span>
                </h2>
                <div className="et-card et-card--list">{rows(today.doneList, true)}</div>
              </section>
            )}
          </>
        )}

        {view !== "today" && !tasks.isLoading && groupBy === "date" && (
          <>
            {dateGroups.length === 0 && (
              <div className="et-empty et-empty--inline">
                <p>{view === "mine" ? "Size atanmış açık görev yok." : "Bu filtrelere uyan görev yok."}</p>
              </div>
            )}
            {dateGroups.map(([name, list]) => (
              <section key={name} className="et-task-group">
                <h2 className={"et-task-group__title" + (name === "Gecikmiş" ? " is-overdue" : "")}>
                  {name} <span className="et-muted">{list.length}</span>
                </h2>
                <div className="et-card et-card--list">{rows(list, true)}</div>
              </section>
            ))}
          </>
        )}

        {view !== "today" && !tasks.isLoading && groupBy === "project" &&
          projectGroups
            .filter((g) => g.tasks.length || g.id)
            .map((g) => (
              <ProjectGroup key={g.id || "none"} id={g.id} name={g.name} tasks={g.tasks} view={view} onOpen={setOpen}>
                {rows(g.tasks)}
              </ProjectGroup>
            ))}
      </div>
      {(open || openFromUrl) && (
        <TaskDialog
          task={typeof open === "object" && open ? open : openFromUrl}
          defaults={{
            assignee_id: view !== "all" ? me.user_id : null,
            project_id: localStorage.getItem(LAST_PROJECT_KEY) || null,
          }}
          onClose={() => {
            setOpen(null);
            if (openId) {
              const next = new URLSearchParams(params);
              next.delete("g");
              setParams(next, { replace: true });
            }
          }}
        />
      )}
    </div>
  );
}

/** Notion tarzı proje bölümü: başlık (katlanabilir), görevler, altta "+ Yeni görev" satırı */
function ProjectGroup({
  id,
  name,
  tasks,
  view,
  children,
}: {
  id: string;
  name: string;
  tasks: Task[];
  view: View;
  onOpen: (t: Task) => void;
  children: React.ReactNode;
}) {
  const collapseKey = `et.taskGroupClosed.${id || "none"}`;
  const [closed, setClosed] = useState(() => localStorage.getItem(collapseKey) === "1");
  const openCount = tasks.filter((t) => t.status !== "done").length;
  return (
    <section className="et-task-group">
      <button
        className="et-task-group__title et-task-group__toggle"
        aria-expanded={!closed}
        onClick={() => {
          localStorage.setItem(collapseKey, closed ? "0" : "1");
          setClosed(!closed);
        }}
      >
        <span className={"et-row__chevron" + (closed ? " is-closed" : "")}>{chevronDownIcon}</span>
        <span className="et-task-group__icon">{folderIcon}</span>
        {name} <span className="et-muted">{openCount}</span>
      </button>
      {!closed && (
        <div className="et-card et-card--list">
          {children}
          <InlineAdd projectId={id || null} view={view} />
        </div>
      )}
    </section>
  );
}

function InlineAdd({ projectId, view }: { projectId: string | null; view: View }) {
  const me = useMember();
  const mut = useTaskMutations();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = text.trim();
    if (!title) return setEditing(false);
    setText("");
    try {
      await mut.create.mutateAsync({ title, project_id: projectId, assignee_id: view !== "all" ? me.user_id : null });
    } catch (err) {
      toast(errorText(err), "error");
    }
  };
  if (!editing)
    return (
      <button className="et-inline-add" onClick={() => setEditing(true)}>
        <span className="et-inline-add__plus">{PlusIcon}</span> Yeni görev
      </button>
    );
  return (
    <form className="et-inline-add is-editing" onSubmit={submit}>
      <span className="et-inline-add__plus">{PlusIcon}</span>
      <input
        autoFocus
        value={text}
        placeholder="Görev adı, Enter"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !text.trim() && setEditing(false)}
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
      />
    </form>
  );
}

/** Üstteki ekleme kutusu: başlık + Notion tarzı özellik etiketleri (proje, kişi, tarih, bugün) */
function Composer({ view }: { view: View }) {
  const me = useMember();
  const members = useMembers();
  const projects = useProjects();
  const mut = useTaskMutations();
  const dayMut = useMyDayMutations();
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(() => localStorage.getItem(LAST_PROJECT_KEY) ?? "");
  const [assignee, setAssignee] = useState<string | null>(null); // null = görünüme göre
  const [due, setDue] = useState("");
  const [toToday, setToToday] = useState<boolean | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const who = assignee ?? (view === "all" ? "" : me.user_id);
  const today = toToday ?? view === "today";
  const active = (projects.data ?? []).filter((p) => !p.archived_at);
  const project = active.find((p) => p.id === projectId);
  const person = members.data?.find((m) => m.user_id === who);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    setTitle("");
    const payload: TaskInput & { title: string } = {
      title: t,
      project_id: project ? project.id : null,
      assignee_id: who || null,
      due_at: due ? fromLocalInput(due + "T18:00") : null,
    };
    try {
      const created = await mut.create.mutateAsync(payload);
      if (today) dayMut.add.mutate(created.id);
    } catch (err) {
      toast(errorText(err), "error");
    }
    input.current?.focus();
  };

  return (
    <form className="et-composer" onSubmit={submit}>
      <div className="et-composer__row">
        <span className="et-quick-add__plus">{PlusIcon}</span>
        <input
          ref={input}
          className="et-composer__input"
          placeholder={view === "today" ? "Bugün ne yapacaksın?" : "Yeni görev yaz, Enter"}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="et-composer__props">
        <label className={"et-prop" + (project ? " is-set" : "")}>
          <span className="et-prop__icon">{folderIcon}</span>
          <span>{project?.name ?? "Projesiz"}</span>
          <select
            aria-label="Proje"
            value={project ? projectId : ""}
            onChange={(e) => {
              setProjectId(e.target.value);
              localStorage.setItem(LAST_PROJECT_KEY, e.target.value);
            }}
          >
            <option value="">Projesiz</option>
            {active.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={"et-prop" + (person ? " is-set" : "")}>
          <span className="et-prop__icon">{usersIcon}</span>
          <span>{person ? (person.user_id === me.user_id ? "Ben" : person.display_name || person.email) : "Kimse"}</span>
          <select aria-label="Atanan kişi" value={who} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Kimse</option>
            {(members.data ?? []).map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {(m.display_name || m.email) + (m.user_id === me.user_id ? " (ben)" : "")}
              </option>
            ))}
          </select>
        </label>
        <label className={"et-prop" + (due ? " is-set" : "")}>
          <span>📅</span>
          <span>
            {due ? new Date(due + "T12:00").toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : "Tarih"}
          </span>
          <input type="date" aria-label="Son tarih" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <button
          type="button"
          className={"et-prop" + (today ? " is-set is-sun" : "")}
          aria-pressed={today}
          onClick={() => setToToday(!today)}
        >
          <span className="et-prop__icon">{sunIcon}</span>
          <span>Bugün</span>
        </button>
      </div>
    </form>
  );
}
