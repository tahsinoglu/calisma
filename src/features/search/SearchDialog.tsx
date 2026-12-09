import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useNotes, useTasks } from "../../lib/notesTasks";
import { useBoards, useProjects } from "../../lib/queries";
import { boardIcon, notesIcon, searchIcon, tasksIcon } from "../../ui/icons";

interface Result {
  key: string;
  kind: "Tahta" | "Not" | "Görev";
  icon: ReactNode;
  title: string;
  sub: string;
  score: number;
  go: () => void;
}

/** Türkçe karakterleri sadeleştirerek karşılaştır (ı/i, ş/s ...) */
const fold = (s: string) =>
  s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

function score(text: string, q: string): number {
  const t = fold(text);
  if (!q) return 1;
  if (t.startsWith(q)) return 3;
  if (t.includes(" " + q)) return 2;
  if (t.includes(q)) return 1;
  // tüm kelimeler geçiyor mu
  const words = q.split(/\s+/).filter(Boolean);
  return words.length > 1 && words.every((w) => t.includes(w)) ? 0.5 : 0;
}

/** ⌘K / Ctrl+K: tahta, not ve görev araması */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const projects = useProjects();
  const boards = useBoards();
  const notes = useNotes();
  const tasks = useTasks();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo<Result[]>(() => {
    const query = fold(q.trim());
    const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? "";
    const boardById = new Map((boards.data ?? []).map((b) => [b.id, b]));
    const out: Result[] = [];
    const go = (path: string) => () => {
      onClose();
      navigate(path);
    };

    for (const b of boards.data ?? []) {
      const s = Math.max(score(b.name, query), score(projectName(b.project_id) + " " + b.name, query) * 0.8);
      if (s > 0)
        out.push({
          key: "b" + b.id,
          kind: "Tahta",
          icon: boardIcon,
          title: b.name,
          sub: projectName(b.project_id) + (b.archived_at ? " · arşivde" : ""),
          score: s + (b.archived_at ? 0 : 0.5) + 0.3,
          go: go(`/t/${b.id}`),
        });
    }
    if (query) {
      for (const n of notes.data ?? []) {
        const s = Math.max(score(n.title, query) * 1.1, score(n.body, query) * 0.7);
        const b = boardById.get(n.board_id);
        if (s > 0 && b)
          out.push({
            key: "n" + n.id,
            kind: "Not",
            icon: notesIcon,
            title: n.title || n.body.split("\n")[0].slice(0, 80) || "(başlıksız not)",
            sub: `${projectName(b.project_id)} › ${b.name}`,
            score: s,
            go: go(`/t/${b.id}?panel=notlar${n.element_id ? `&el=${n.element_id}` : ""}`),
          });
      }
      for (const t of tasks.data ?? []) {
        const s = Math.max(score(t.title, query) * 1.1, score(t.description, query) * 0.7);
        if (s > 0) {
          const b = t.board_id ? boardById.get(t.board_id) : null;
          out.push({
            key: "t" + t.id,
            kind: "Görev",
            icon: tasksIcon,
            title: t.title + (t.status === "done" ? " ✓" : ""),
            sub: b ? `${projectName(b.project_id)} › ${b.name}` : "Tahtasız görev",
            score: s - (t.status === "done" ? 0.3 : 0),
            go: go(`/gorevler?v=tum&g=${t.id}`),
          });
        }
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, query ? 40 : 12);
  }, [q, projects.data, boards.data, notes.data, tasks.data, navigate, onClose]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[active]?.go();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return createPortal(
    <div className="et-dialog__backdrop et-search__backdrop" data-prevent-outside-click onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="et-search" role="dialog" aria-label="Ara" onKeyDown={onKeyDown}>
        <div className="et-search__input-row">
          <span className="et-search__icon">{searchIcon}</span>
          <input
            className="et-search__input"
            autoFocus
            placeholder="Tahta, not veya görev ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-activedescendant={results[active]?.key}
          />
          <kbd>esc</kbd>
        </div>
        <div className="et-search__list" ref={listRef} role="listbox">
          {!q && results.length > 0 && <div className="et-search__section">Tahtalar</div>}
          {results.map((r, i) => (
            <button
              key={r.key}
              id={r.key}
              role="option"
              aria-selected={i === active}
              className={"et-search__item" + (i === active ? " is-active" : "")}
              onMouseMove={() => setActive(i)}
              onClick={r.go}
            >
              <span className="et-search__item-icon">{r.icon}</span>
              <span className="et-search__item-main">
                <span className="et-search__item-title">{r.title}</span>
                <span className="et-search__item-sub">{r.sub}</span>
              </span>
              <span className="et-search__kind">{r.kind}</span>
            </button>
          ))}
          {q && results.length === 0 && <div className="et-search__empty">Sonuç yok</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
