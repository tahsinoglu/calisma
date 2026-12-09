import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useBoards } from "../../lib/queries";
import type { Board } from "../../lib/supabase";
import { Menu, type MenuItem } from "../../ui/Menu";
import { PlusIcon, chevronDownIcon } from "../../ui/icons";
import { useBoardActions } from "./boardActions";
import type { SaveStatus } from "./useBoardSync";

/**
 * Tahtanın altındaki sekmeler (Excel sayfaları gibi): projenin tahtaları.
 * Tıkla → geç, çift tıkla → yeniden adlandır, sağ tık / ▾ → diğer işlemler, + → yeni tahta.
 */
export function BoardTabs({
  projectId,
  boardId,
  status,
}: {
  projectId: string | undefined;
  boardId: string;
  status: SaveStatus;
}) {
  const boards = useBoards();
  const navigate = useNavigate();
  const actions = useBoardActions();
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const list = (boards.data ?? []).filter((b) => b.project_id === projectId && !b.archived_at);

  // etkin sekmeyi görünür tut
  useEffect(() => {
    scroller.current?.querySelector(".is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [boardId, list.length]);

  const openMenu = (e: React.MouseEvent<HTMLElement>, b: Board) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ anchor: e.currentTarget, items: actions.boardMenu(b) });
  };

  return (
    <div className="et-tabs" data-prevent-outside-click>
      <div className="et-tabs__list" ref={scroller} role="tablist" aria-label="Projedeki tahtalar">
        {list.map((b) => {
          const active = b.id === boardId;
          return (
            <div
              key={b.id}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              className={"et-tab-item" + (active ? " is-active" : "")}
              title={editing ? undefined : "Çift tıklayarak yeniden adlandırın"}
              onClick={() => !active && navigate(`/t/${b.id}`)}
              onDoubleClick={() => setEditing(b.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !editing) navigate(`/t/${b.id}`);
                if (e.key === "F2") setEditing(b.id);
              }}
              onContextMenu={(e) => openMenu(e, b)}
            >
              {editing === b.id ? (
                <TabNameInput
                  initial={b.name}
                  onDone={(name) => {
                    setEditing(null);
                    if (name && name !== b.name) actions.rename(b.id, name);
                  }}
                />
              ) : (
                <span className="et-tab-item__name">{b.name}</span>
              )}
              {active && editing !== b.id && (
                <button
                  className="et-tab-item__more"
                  aria-label={`${b.name} seçenekleri`}
                  title="Seçenekler"
                  onClick={(e) => openMenu(e, b)}
                >
                  {chevronDownIcon}
                </button>
              )}
            </div>
          );
        })}
        <button
          className="et-tabs__add"
          title="Yeni tahta"
          aria-label="Yeni tahta"
          disabled={!projectId}
          onClick={() => projectId && actions.addBoard(projectId)}
        >
          {PlusIcon}
        </button>
      </div>
      <SaveIndicator status={status} />
      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}
      {actions.dialogs}
    </div>
  );
}

function TabNameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [v, setV] = useState(initial);
  const done = useRef(false);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <input
      className="et-tab-item__input"
      autoFocus
      value={v}
      size={Math.max(4, v.length + 1)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setV(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(v.trim() || null);
        if (e.key === "Escape") finish(null);
      }}
      onBlur={() => finish(v.trim() || null)}
    />
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const text: Record<SaveStatus, string> = {
    idle: "",
    dirty: "Kaydedilmedi",
    saving: "Kaydediliyor…",
    saved: "Kaydedildi",
    error: "Kaydedilemedi",
  };
  return <span className={"et-save is-" + status}>{text[status]}</span>;
}
