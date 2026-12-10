import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../app/PageHeader";
import { useMember } from "../../lib/workspace";
import { STATUS_LABEL, useTaskMutations, useTasks, type Task, type TaskStatus } from "../../lib/notesTasks";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { useMembers } from "../../lib/queries";
import { PlusIcon } from "../../ui/icons";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";

type DateFilter = "all" | "overdue" | "today" | "week" | "none";
const DATE_LABEL: Record<DateFilter, string> = {
  all: "Tüm tarihler",
  overdue: "Gecikmiş",
  today: "Bugün",
  week: "Bu hafta",
  none: "Tarihsiz",
};

/** /gorevler — "Görevlerim" ve "Tüm görevler" */
export function TasksPage() {
  const me = useMember();
  const tasks = useTasks();
  const members = useMembers();
  const [params, setParams] = useSearchParams();
  const view = params.get("v") === "tum" ? "all" : "mine";
  const [person, setPerson] = useState<string>("");
  const [status, setStatus] = useState<TaskStatus | "open" | "">("open");
  const [date, setDate] = useState<DateFilter>("all");
  const [open, setOpen] = useState<Task | "new" | null>(null);
  const [quick, setQuick] = useState("");
  const mut = useTaskMutations();
  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick("");
    try {
      await mut.create.mutateAsync({ title, assignee_id: view === "mine" ? me.user_id : null });
    } catch (err) {
      toast(errorText(err), "error");
    }
  };
  const openId = params.get("g");
  const openFromUrl = openId ? tasks.data?.find((t) => t.id === openId) : undefined;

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

  // Gruplar: Gecikmiş, Bugün, Yakında, Tarihsiz, Bitti
  const groups = useMemo(() => {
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

  const setView = (v: "mine" | "all") => {
    const next = new URLSearchParams(params);
    if (v === "all") next.set("v", "tum");
    else next.delete("v");
    setParams(next, { replace: true });
  };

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
          <div className="et-segmented">
            <button className={view === "mine" ? "is-active" : ""} onClick={() => setView("mine")}>
              Görevlerim
            </button>
            <button className={view === "all" ? "is-active" : ""} onClick={() => setView("all")}>
              Tüm görevler
            </button>
          </div>
          <div className="et-filters">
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
        </div>

        <form className="et-quick-add et-quick-add--page" onSubmit={addQuick}>
          <span className="et-quick-add__plus">{PlusIcon}</span>
          <input
            className="et-input"
            placeholder={view === "mine" ? "Kendine görev ekle, Enter" : "Görev ekle, Enter"}
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
          />
        </form>
        {tasks.isLoading && <p className="et-muted">Yükleniyor…</p>}
        {!tasks.isLoading && groups.length === 0 && (
          <div className="et-empty et-empty--inline">
            <p>{view === "mine" ? "Size atanmış açık görev yok." : "Bu filtrelere uyan görev yok."}</p>
          </div>
        )}
        {groups.map(([name, list]) => (
          <section key={name} className="et-task-group">
            <h2 className={"et-task-group__title" + (name === "Gecikmiş" ? " is-overdue" : "")}>
              {name} <span className="et-muted">{list.length}</span>
            </h2>
            <div className="et-card et-card--list">
              {list.map((t) => (
                <TaskRow key={t.id} task={t} showBoard onOpen={() => setOpen(t)} />
              ))}
            </div>
          </section>
        ))}
      </div>
      {(open || openFromUrl) && (
        <TaskDialog
          task={typeof open === "object" && open ? open : openFromUrl}
          defaults={{ assignee_id: view === "mine" ? me.user_id : null }}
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
