import { useMemo, useRef, useState } from "react";
import { useMember } from "../../lib/workspace";
import { useMyDayMutations, useTaskMutations, type TaskInput } from "../../lib/notesTasks";
import { useMembers, useProjects } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { fromLocalInput } from "../../lib/dates";
import { parseQuickAdd, type ParseKind } from "../../lib/quickParse";
import { toast } from "../../ui/toast";
import { CloseIcon, DotsHorizontalIcon, PlusIcon, folderIcon, sunIcon, usersIcon } from "../../ui/icons";

export const LAST_PROJECT_KEY = "et.lastTaskProject";
export const COMPOSER_INPUT_ID = "et-composer-input";

/** Ekleme kutusuna odaklan (boş ekran ve ilk kullanım kartından) */
export function focusComposer() {
  const el = document.getElementById(COMPOSER_INPUT_ID) as HTMLInputElement | null;
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
  el?.focus();
}

type Mode = "today" | "mine" | "all";

/**
 * Üstteki ekleme kutusu. Görünen tek etiket Proje; Kişi / Tarih / Bugün "…" arkasında.
 * Yazarak da seçilir: "yarın afiş #Kampanya @Ali".
 */
export function Composer({ mode }: { mode: Mode }) {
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
  const [more, setMore] = useState(false);
  const [ignore, setIgnore] = useState<Set<ParseKind>>(new Set());
  const input = useRef<HTMLInputElement>(null);

  const active = useMemo(() => (projects.data ?? []).filter((p) => !p.archived_at), [projects.data]);
  const people = members.data ?? [];

  const parsed = useMemo(
    () =>
      parseQuickAdd(title, {
        projects: active,
        projectNames: (p) => [p.name],
        people,
        personNames: (m) => {
          const n = (m.display_name || "").trim();
          return [n, n.split(/\s+/)[0], m.email.split("@")[0]].filter(Boolean);
        },
        ignore,
      }),
    [title, active, people, ignore],
  );

  const who = parsed.person?.user_id ?? assignee ?? (mode === "all" ? "" : me.user_id);
  const dueValue = parsed.due ?? due;
  const today = parsed.today || (toToday ?? mode === "today");
  const project = parsed.project ?? active.find((p) => p.id === projectId);
  const person = people.find((m) => m.user_id === who);
  const personName = person ? (person.user_id === me.user_id ? "Ben" : person.display_name || person.email) : "Kimse";

  // Varsayılandan farklı olanlar "…" kapalıyken de görünsün
  const showPerson = more || assignee !== null || !!parsed.person;
  const showDue = more || !!dueValue;
  const showToday = more || toToday !== null || !!parsed.today;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload: TaskInput & { title: string } = {
      title: parsed.title,
      project_id: project ? project.id : null,
      assignee_id: who || null,
      due_at: dueValue ? fromLocalInput(dueValue + "T18:00") : null,
    };
    setTitle("");
    setIgnore(new Set());
    setDue("");
    try {
      const created = await mut.create.mutateAsync(payload);
      if (today) dayMut.add.mutate(created.id);
    } catch (err) {
      toast(errorText(err), "error");
    }
    input.current?.focus();
  };

  const hints: { kind: ParseKind; text: string }[] = [];
  if (parsed.project) hints.push({ kind: "project", text: "📁 " + parsed.project.name });
  if (parsed.person) hints.push({ kind: "person", text: "👤 " + personName });
  if (parsed.dueLabel) hints.push({ kind: "date", text: "📅 " + parsed.dueLabel });

  return (
    <form className="et-composer" onSubmit={submit}>
      <div className="et-composer__row">
        <span className="et-quick-add__plus">{PlusIcon}</span>
        <input
          id={COMPOSER_INPUT_ID}
          ref={input}
          className="et-composer__input"
          placeholder={mode === "today" ? "Bugün ne yapacaksın?" : "Yeni görev yaz, Enter"}
          value={title}
          enterKeyHint="done"
          onChange={(e) => {
            setTitle(e.target.value);
            if (!e.target.value) setIgnore(new Set());
          }}
        />
        {title.trim() && (
          <button type="submit" className="et-btn et-btn--primary et-btn--sm et-composer__send">
            Ekle
          </button>
        )}
      </div>
      {hints.length > 0 && (
        <div className="et-composer__hints" aria-live="polite">
          <span className="et-muted">Anlaşılan:</span>
          {hints.map((h) => (
            <span key={h.kind} className="et-hint">
              {h.text}
              <button
                type="button"
                aria-label="Bunu yok say"
                title="Yok say (yazı olarak kalsın)"
                onClick={() => setIgnore(new Set(ignore).add(h.kind))}
              >
                {CloseIcon}
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="et-composer__props">
        <label className={"et-prop" + (project ? " is-set" : "")}>
          <span className="et-prop__icon">{folderIcon}</span>
          <span>{project?.name ?? "Projesiz"}</span>
          <select
            aria-label="Proje"
            value={project ? project.id : ""}
            onChange={(e) => {
              setProjectId(e.target.value);
              localStorage.setItem(LAST_PROJECT_KEY, e.target.value);
              setIgnore(new Set(ignore).add("project"));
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
        {showPerson && (
          <label className={"et-prop" + (person ? " is-set" : "")}>
            <span className="et-prop__icon">{usersIcon}</span>
            <span>{personName}</span>
            <select
              aria-label="Atanan kişi"
              value={who}
              onChange={(e) => {
                setAssignee(e.target.value);
                setIgnore(new Set(ignore).add("person"));
              }}
            >
              <option value="">Kimse</option>
              {people.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {(m.display_name || m.email) + (m.user_id === me.user_id ? " (ben)" : "")}
                </option>
              ))}
            </select>
          </label>
        )}
        {showDue && (
          <label className={"et-prop" + (dueValue ? " is-set" : "")}>
            <span>📅</span>
            <span>
              {dueValue
                ? new Date(dueValue + "T12:00").toLocaleDateString("tr-TR", { day: "numeric", month: "short" })
                : "Tarih"}
            </span>
            <input
              type="date"
              aria-label="Son tarih"
              value={dueValue}
              onChange={(e) => {
                setDue(e.target.value);
                setIgnore(new Set(ignore).add("date"));
              }}
            />
          </label>
        )}
        {showToday && (
          <button
            type="button"
            className={"et-prop" + (today ? " is-set is-sun" : "")}
            aria-pressed={today}
            onClick={() => setToToday(!today)}
          >
            <span className="et-prop__icon">{sunIcon}</span>
            <span>Bugün</span>
          </button>
        )}
        {!more && (!showPerson || !showDue || !showToday) && (
          <button
            type="button"
            className="et-prop et-prop--more"
            aria-label="Diğer seçenekler: kişi, tarih, Bugün"
            title="Kişi, tarih, Bugün"
            onClick={() => setMore(true)}
          >
            <span className="et-prop__icon">{DotsHorizontalIcon}</span>
          </button>
        )}
      </div>
      {more && (
        <p className="et-composer__tip et-muted">
          İpucu: yazarken de seçebilirsin — <b>yarın</b>, <b>cuma</b>, <b>#proje</b>, <b>@kişi</b>
        </p>
      )}
    </form>
  );
}
