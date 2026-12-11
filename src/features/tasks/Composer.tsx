import { useMemo, useRef, useState } from "react";
import { useMember } from "../../lib/workspace";
import { useMyDayMutations, useTaskMutations, type TaskInput } from "../../lib/notesTasks";
import { useMembers, useProjects } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { fromLocalInput } from "../../lib/dates";
import { parseQuickAdd, type ParseKind } from "../../lib/quickParse";
import { toast } from "../../ui/toast";
import { ProjectIcon } from "../../ui/EntityIcon";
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

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isOnScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.height > 0;
};

/**
 * Eklenen görevin "kutusu": yazı kutusundan kalkar, listedeki yeni satırın yerine düşer.
 * Satır görünmüyorsa aşağı doğru düşüp kaybolur.
 */
function startGhost(from: HTMLInputElement | null, text: string) {
  if (!from || reduceMotion()) return null;
  const r = from.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = "et-ghost";
  el.textContent = text;
  el.style.left = `${r.left - 8}px`;
  el.style.top = `${r.top - 4}px`;
  el.style.maxWidth = `${Math.max(r.width, 160)}px`;
  document.body.appendChild(el);
  const lift = el.animate(
    [
      { transform: "translateY(0) scale(1)", opacity: 0.6 },
      { transform: "translateY(-4px) scale(1.03)", opacity: 1 },
    ],
    { duration: 160, easing: "ease-out", fill: "forwards" },
  );
  const done = () => el.remove();
  setTimeout(done, 2500); // güvenlik
  return {
    land(row: HTMLElement | null) {
      lift.cancel();
      const target = row && isOnScreen(row) ? row.getBoundingClientRect() : null;
      const dy = target ? target.top - r.top + 4 + (target.height - r.height) / 2 : 90;
      const dxx = target ? target.left - r.left + 8 + 34 : 0;
      el.animate(
        [
          { transform: "translate(0, -4px) scale(1.03)", opacity: 1 },
          { transform: `translate(${dxx * 0.5}px, ${dy * 0.35}px) scale(1)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dxx}px, ${dy}px) scale(0.96)`, opacity: target ? 0.15 : 0 },
        ],
        { duration: target ? 420 : 360, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" },
      ).onfinish = done;
    },
    cancel: done,
  };
}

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
    const ghost = startGhost(input.current, payload.title);
    setTitle("");
    setIgnore(new Set());
    setDue("");
    try {
      const created = await mut.create.mutateAsync(payload);
      if (today) dayMut.add.mutate(created.id);
      // satır çizilsin, kutu oraya "düşsün"
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const row = document.querySelector<HTMLElement>(`[data-task-id="${created.id}"]`);
          ghost?.land(row);
          if (!row || !isOnScreen(row)) {
            const where = project ? ` · ${project.icon ? project.icon + " " : ""}${project.name}` : "";
            toast(`Eklendi: ${payload.title}${where}`);
          }
        }),
      );
    } catch (err) {
      ghost?.cancel();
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
          <span className="et-prop__icon">{project ? <ProjectIcon project={project} /> : folderIcon}</span>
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
