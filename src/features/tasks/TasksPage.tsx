import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "../../app/PageHeader";
import { useMember } from "../../lib/workspace";
import { STATUS_LABEL, useTaskMutations, useTasks, type Task, type TaskStatus } from "../../lib/notesTasks";
import { useMembers, useProjects } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { Segmented } from "../../ui/Segmented";
import { EmptyState } from "../../ui/EmptyState";
import { PlusIcon, chevronDownIcon, filterIcon, folderIcon, tasksIcon } from "../../ui/icons";
import { Composer, LAST_PROJECT_KEY, focusComposer } from "./Composer";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";
import { ProjectIcon } from "../../ui/EntityIcon";

type View = "mine" | "all";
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
const FILTER_PARAM: Record<string, DateFilter> = { geciken: "overdue", hafta: "week", bugun: "today" };

/** /gorevler — Görevlerim ve Tüm görevler (Bugün ayrı sayfada: /bugun) */
export function TasksPage() {
  const [params] = useSearchParams();
  // eski adres: /gorevler?v=bugun
  if (params.get("v") === "bugun") return <Navigate to="/bugun" replace />;
  return <TasksList />;
}

function TasksList() {
  const me = useMember();
  const tasks = useTasks();
  const members = useMembers();
  const projects = useProjects();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("v") === "tum" ? "all" : "mine";
  const [groupBy, setGroupByState] = useState<GroupBy>(
    () => (localStorage.getItem(GROUP_KEY) as GroupBy) || "project",
  );
  const setGroupBy = (g: GroupBy) => {
    localStorage.setItem(GROUP_KEY, g);
    setGroupByState(g);
  };
  const [person, setPerson] = useState<string>("");
  const [status, setStatus] = useState<TaskStatus | "open" | "">("open");
  const [date, setDate] = useState<DateFilter>(() => FILTER_PARAM[params.get("f") ?? ""] ?? "all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [open, setOpen] = useState<Task | null>(null);
  const openId = params.get("g");
  const openFromUrl = openId ? tasks.data?.find((t) => t.id === openId) : undefined;

  // ana ekrandaki kartlardan gelen filtre (?f=geciken)
  const f = params.get("f");
  useEffect(() => {
    if (f && FILTER_PARAM[f]) setDate(FILTER_PARAM[f]);
  }, [f]);

  const activeProjects = useMemo(() => (projects.data ?? []).filter((p) => !p.archived_at), [projects.data]);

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
    // tarihli gruplarda en yakın tarih üstte
    for (const k of ["Gecikmiş", "Bugün", "Yakında"] as const) g[k]?.sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""));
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

  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === "all") next.set("v", "tum");
    else next.delete("v");
    setParams(next, { replace: true });
  };

  const rows = (list: Task[], showProject = false) =>
    list.map((t) => <TaskRow key={t.id} task={t} showBoard showProject={showProject} onOpen={() => setOpen(t)} />);

  // Varsayılandan farklı filtre sayısı (düğmede rozet)
  const filterCount =
    Number(groupBy !== "project") + Number(view === "all" && !!person) + Number(status !== "open") + Number(date !== "all");
  const resetFilters = () => {
    setGroupBy("project");
    setPerson("");
    setStatus("open");
    setDate("all");
    if (f) {
      const next = new URLSearchParams(params);
      next.delete("f");
      setParams(next, { replace: true });
    }
  };

  const noTasksAtAll = !tasks.isLoading && (tasks.data ?? []).length === 0;
  const nothingShown = filtered.length === 0;

  return (
    <div className="et-page">
      <PageHeader title="Görevler" />
      <div className="et-page__body et-tasks-page">
        <div className="et-toolbar">
          <Segmented<View>
            label="Görünüm"
            value={view}
            onChange={setView}
            options={[
              { value: "mine", label: "Bana atanan" },
              { value: "all", label: "Tümü" },
            ]}
          />
          <FilterButton open={filterOpen} setOpen={setFilterOpen} count={filterCount}>
            <div className="et-filter__field">
              <span className="et-filter__label">Gruplama</span>
              <Segmented<GroupBy>
                label="Gruplama"
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: "project", label: "Projeye göre" },
                  { value: "date", label: "Tarihe göre" },
                ]}
              />
            </div>
            {view === "all" && (
              <label className="et-filter__field">
                <span className="et-filter__label">Kişi</span>
                <select className="et-input et-input--sm" value={person} onChange={(e) => setPerson(e.target.value)}>
                  <option value="">Herkes</option>
                  <option value="none">Atanmamış</option>
                  {(members.data ?? []).map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.display_name || m.email}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="et-filter__field">
              <span className="et-filter__label">Durum</span>
              <select
                className="et-input et-input--sm"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus | "open" | "")}
              >
                <option value="open">Açık olanlar</option>
                <option value="">Tüm durumlar</option>
                {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="et-filter__field">
              <span className="et-filter__label">Tarih</span>
              <select className="et-input et-input--sm" value={date} onChange={(e) => setDate(e.target.value as DateFilter)}>
                {(Object.keys(DATE_LABEL) as DateFilter[]).map((k) => (
                  <option key={k} value={k}>
                    {DATE_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            {filterCount > 0 && (
              <button className="et-btn et-btn--sm" onClick={resetFilters}>
                Filtreleri sıfırla
              </button>
            )}
          </FilterButton>
        </div>

        {filterCount > 0 && !filterOpen && (
          <p className="et-filter__active">
            {[
              groupBy === "date" && "Tarihe göre",
              view === "all" && person && (person === "none" ? "Atanmamış" : members.data?.find((m) => m.user_id === person)?.display_name),
              status !== "open" && (status ? STATUS_LABEL[status] : "Tüm durumlar"),
              date !== "all" && DATE_LABEL[date],
            ]
              .filter(Boolean)
              .join(" · ")}
            <button className="et-link" onClick={resetFilters}>
              Sıfırla
            </button>
          </p>
        )}

        <Composer mode={view} />

        {tasks.isLoading && <p className="et-muted">Yükleniyor…</p>}

        {noTasksAtAll && (
          <EmptyState
            icon={tasksIcon}
            title="Henüz görev yok"
            text={
              <>
                Yukarıya yaz, Enter'a bas. Örnek: <b>yarın afiş taslağı #Kampanya</b>
              </>
            }
            action={
              <button className="et-btn et-btn--primary et-btn--lg" onClick={focusComposer}>
                <span className="et-btn__icon">{PlusIcon}</span>
                İlk görevi yaz
              </button>
            }
          />
        )}

        {!tasks.isLoading && !noTasksAtAll && nothingShown && (groupBy === "date" || filterCount > 0) && (
          <EmptyState
            icon={filterIcon}
            tone="blue"
            title={view === "mine" && filterCount === 0 ? "Sana atanmış açık görev yok" : "Bu filtreye uyan görev yok"}
            action={
              filterCount > 0 ? (
                <button className="et-btn" onClick={resetFilters}>
                  Filtreleri sıfırla
                </button>
              ) : undefined
            }
          />
        )}

        {!tasks.isLoading && !noTasksAtAll && groupBy === "date" &&
          dateGroups.map(([name, list]) => (
            <section key={name} className="et-task-group">
              <h2 className={"et-task-group__title" + (name === "Gecikmiş" ? " is-overdue" : "")}>
                {name} <span className="et-muted">{list.length}</span>
              </h2>
              <div className="et-card et-card--list">{rows(list, true)}</div>
            </section>
          ))}

        {!tasks.isLoading && !noTasksAtAll && groupBy === "project" &&
          projectGroups
            // filtre varken boş grupları gösterme; yoksa boş projeler de (hızlı ekleme için) görünsün
            .filter((g) => g.tasks.length || (g.id && filterCount === 0))
            .map((g) => (
              <ProjectGroup key={g.id || "none"} id={g.id} name={g.name} tasks={g.tasks} view={view} onOpen={setOpen}>
                {rows(g.tasks)}
              </ProjectGroup>
            ))}
      </div>
      {(open || openFromUrl) && (
        <TaskDialog
          task={open ?? openFromUrl}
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

/** "Filtre" düğmesi + açılır panel (gruplama, kişi, durum, tarih) */
function FilterButton({
  open,
  setOpen,
  count,
  children,
}: {
  open: boolean;
  setOpen: (o: boolean) => void;
  count: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);
  return (
    <div className="et-filter" ref={ref}>
      <button
        className={"et-btn et-btn--sm et-filter__btn" + (count ? " is-active" : "")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="et-btn__icon">{filterIcon}</span>
        Filtre
        {count > 0 && <span className="et-filter__count">{count}</span>}
      </button>
      {open && (
        <div className="et-filter__panel" role="dialog" aria-label="Filtreler">
          {children}
        </div>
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
  const project = useProjects().data?.find((p) => p.id === id);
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
        <span className="et-task-group__icon">{id ? <ProjectIcon project={project} /> : folderIcon}</span>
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

