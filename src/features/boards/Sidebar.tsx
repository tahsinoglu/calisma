import { useMemo, useState, type ReactNode } from "react";
import { NavLink, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { useBoards, useProjects, useTreeMutations } from "../../lib/queries";
import { errorText, supabase, type Board, type Project } from "../../lib/supabase";
import { shortcutLabel } from "../../lib/platform";
import { ConfirmDialog, PromptDialog } from "../../ui/Dialog";
import { Menu, type MenuItem } from "../../ui/Menu";
import { toast } from "../../ui/toast";
import {
  DotsHorizontalIcon,
  DuplicateIcon,
  PlusIcon,
  TrashIcon,
  archiveIcon,
  boardIcon,
  chevronDownIcon,
  folderIcon,
  folderPlusIcon,
  logoutIcon,
  moveIcon,
  pencilIcon,
  searchIcon,
  settingsIcon,
  sidebarLeftIcon,
  tasksIcon,
  unarchiveIcon,
} from "../../ui/icons";

type DialogState =
  | { kind: "newProject" }
  | { kind: "newBoard"; projectId: string }
  | { kind: "renameProject"; project: Project }
  | { kind: "renameBoard"; board: Board }
  | { kind: "deleteProject"; project: Project; boardCount: number }
  | { kind: "deleteBoard"; board: Board }
  | null;

const EXPANDED_KEY = "et.expandedProjects";

export function Sidebar({ onCollapse, onSearch }: { onCollapse: () => void; onSearch: () => void }) {
  const { member } = useAuth();
  const { boardId } = useParams();
  const navigate = useNavigate();
  const projects = useProjects();
  const boards = useBoards();
  const mut = useTreeMutations();

  const [dialog, setDialog] = useState<DialogState>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(EXPANDED_KEY) || "{}");
    } catch {
      return {};
    }
  });

  const activeBoard = boards.data?.find((b) => b.id === boardId);

  const isExpanded = (id: string) => expanded[id] ?? true;
  const toggle = (id: string) => {
    const next = { ...expanded, [id]: !isExpanded(id) };
    setExpanded(next);
    localStorage.setItem(EXPANDED_KEY, JSON.stringify(next));
  };

  const { active, archivedProjects, archivedBoards, boardsByProject } = useMemo(() => {
    const ps = projects.data ?? [];
    const bs = boards.data ?? [];
    const byProject = new Map<string, Board[]>();
    for (const b of bs) {
      if (b.archived_at) continue;
      const list = byProject.get(b.project_id) ?? [];
      list.push(b);
      byProject.set(b.project_id, list);
    }
    return {
      active: ps.filter((p) => !p.archived_at),
      archivedProjects: ps.filter((p) => p.archived_at),
      archivedBoards: bs.filter(
        (b) => b.archived_at && !ps.find((p) => p.id === b.project_id)?.archived_at,
      ),
      boardsByProject: byProject,
    };
  }, [projects.data, boards.data]);

  const run = async (p: Promise<unknown>, okText?: string) => {
    try {
      await p;
      if (okText) toast(okText);
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? "";

  const projectMenu = (p: Project): MenuItem[] =>
    p.archived_at
      ? [
          {
            label: "Arşivden çıkar",
            icon: unarchiveIcon,
            onSelect: () => run(mut.archiveProject.mutateAsync({ id: p.id, archived: false })),
          },
          {
            label: "Sil…",
            icon: TrashIcon,
            danger: true,
            onSelect: () =>
              setDialog({
                kind: "deleteProject",
                project: p,
                boardCount: boards.data?.filter((b) => b.project_id === p.id).length ?? 0,
              }),
          },
        ]
      : [
          { label: "Yeni tahta", icon: PlusIcon, onSelect: () => setDialog({ kind: "newBoard", projectId: p.id }) },
          { label: "Yeniden adlandır", icon: pencilIcon, onSelect: () => setDialog({ kind: "renameProject", project: p }) },
          {
            label: "Arşivle",
            icon: archiveIcon,
            onSelect: () => run(mut.archiveProject.mutateAsync({ id: p.id, archived: true }), "Proje arşivlendi"),
          },
          {
            label: "Sil…",
            icon: TrashIcon,
            danger: true,
            onSelect: () =>
              setDialog({
                kind: "deleteProject",
                project: p,
                boardCount: boards.data?.filter((b) => b.project_id === p.id).length ?? 0,
              }),
          },
        ];

  const boardMenu = (b: Board): MenuItem[] => {
    const targets = active.filter((p) => p.id !== b.project_id);
    const items: MenuItem[] = b.archived_at
      ? [
          {
            label: "Arşivden çıkar",
            icon: unarchiveIcon,
            onSelect: () => run(mut.archiveBoard.mutateAsync({ id: b.id, archived: false })),
          },
        ]
      : [
          { label: "Yeniden adlandır", icon: pencilIcon, onSelect: () => setDialog({ kind: "renameBoard", board: b }) },
          {
            label: "Kopyala",
            icon: DuplicateIcon,
            onSelect: () =>
              run(
                mut.duplicateBoard.mutateAsync(b.id).then((id) => navigate(`/t/${id}`)),
                "Tahta kopyalandı",
              ),
          },
          {
            label: "Başka projeye taşı",
            icon: moveIcon,
            disabled: targets.length === 0,
            onSelect: () => {},
            children: targets.map((p) => ({
              label: p.name,
              icon: folderIcon,
              onSelect: () =>
                run(mut.moveBoard.mutateAsync({ id: b.id, projectId: p.id }), `“${p.name}” projesine taşındı`),
            })),
          },
          {
            label: "Arşivle",
            icon: archiveIcon,
            onSelect: () => run(mut.archiveBoard.mutateAsync({ id: b.id, archived: true }), "Tahta arşivlendi"),
          },
        ];
    items.push({
      label: "Sil…",
      icon: TrashIcon,
      danger: true,
      onSelect: () => setDialog({ kind: "deleteBoard", board: b }),
    });
    return items;
  };

  const openMenu = (e: React.MouseEvent<HTMLElement>, items: MenuItem[]) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ anchor: e.currentTarget, items });
  };

  const loading = projects.isLoading || boards.isLoading;

  return (
    <nav className="et-sidebar" aria-label="Projeler ve tahtalar">
      <div className="et-sidebar__header">
        <span className="et-sidebar__title">Ekip Tahtası</span>
        <button className="et-icon-btn" title="Kenar çubuğunu gizle" aria-label="Kenar çubuğunu gizle" onClick={onCollapse}>
          {sidebarLeftIcon}
        </button>
      </div>

      <button className="et-sidebar__search" onClick={onSearch}>
        <span className="et-sidebar__search-icon">{searchIcon}</span>
        <span>Ara</span>
        <kbd>{shortcutLabel("K")}</kbd>
      </button>

      <div className="et-sidebar__nav">
        <NavLink to="/gorevler" className="et-sidebar__link">
          <span className="et-row__icon">{tasksIcon}</span>
          <span>Görevler</span>
        </NavLink>
      </div>

      <div className="et-sidebar__section">
        <span>Projeler</span>
        <button
          className="et-icon-btn et-icon-btn--sm"
          title="Yeni proje"
          aria-label="Yeni proje"
          onClick={() => setDialog({ kind: "newProject" })}
        >
          {folderPlusIcon}
        </button>
      </div>

      <div className="et-sidebar__tree">
        {loading && <div className="et-sidebar__empty">Yükleniyor…</div>}
        {!loading && active.length === 0 && (
          <div className="et-sidebar__empty">
            Henüz proje yok.
            <button className="et-btn et-btn--primary et-btn--sm" onClick={() => setDialog({ kind: "newProject" })}>
              İlk projeyi oluştur
            </button>
          </div>
        )}
        {active.map((p) => {
          const list = boardsByProject.get(p.id) ?? [];
          const open = isExpanded(p.id);
          return (
            <div key={p.id} className="et-tree__group">
              <div
                className="et-row et-row--project"
                onClick={() => toggle(p.id)}
                onContextMenu={(e) => openMenu(e, projectMenu(p))}
              >
                <span className={"et-row__chevron" + (open ? "" : " is-closed")}>{chevronDownIcon}</span>
                <span className="et-row__name" title={p.name}>
                  {p.name}
                </span>
                <span className="et-row__actions">
                  <button
                    className="et-icon-btn et-icon-btn--sm"
                    title="Yeni tahta"
                    aria-label={`${p.name} içine yeni tahta`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDialog({ kind: "newBoard", projectId: p.id });
                    }}
                  >
                    {PlusIcon}
                  </button>
                  <button
                    className="et-icon-btn et-icon-btn--sm"
                    title="Diğer"
                    aria-label={`${p.name} seçenekleri`}
                    onClick={(e) => openMenu(e, projectMenu(p))}
                  >
                    {DotsHorizontalIcon}
                  </button>
                </span>
              </div>
              {open && (
                <div className="et-tree__children">
                  {list.length === 0 && (
                    <button
                      className="et-row et-row--placeholder"
                      onClick={() => setDialog({ kind: "newBoard", projectId: p.id })}
                    >
                      <span className="et-row__icon">{PlusIcon}</span>
                      <span>Tahta ekle</span>
                    </button>
                  )}
                  {list.map((b) => (
                    <BoardRow
                      key={b.id}
                      board={b}
                      active={b.id === boardId}
                      onMenu={(e) => openMenu(e, boardMenu(b))}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {(archivedProjects.length > 0 || archivedBoards.length > 0) && (
          <div className="et-tree__archive">
            <button className="et-row et-row--section" onClick={() => setShowArchive((s) => !s)}>
              <span className={"et-row__chevron" + (showArchive ? "" : " is-closed")}>{chevronDownIcon}</span>
              <span className="et-row__icon">{archiveIcon}</span>
              <span>Arşiv</span>
              <span className="et-row__count">{archivedProjects.length + archivedBoards.length}</span>
            </button>
            {showArchive && (
              <div className="et-tree__children">
                {archivedProjects.map((p) => (
                  <div key={p.id} className="et-row is-archived" onContextMenu={(e) => openMenu(e, projectMenu(p))}>
                    <span className="et-row__icon">{folderIcon}</span>
                    <span className="et-row__name">{p.name}</span>
                    <span className="et-row__actions">
                      <button className="et-icon-btn et-icon-btn--sm" aria-label="Seçenekler" onClick={(e) => openMenu(e, projectMenu(p))}>
                        {DotsHorizontalIcon}
                      </button>
                    </span>
                  </div>
                ))}
                {archivedBoards.map((b) => (
                  <BoardRow
                    key={b.id}
                    board={b}
                    active={b.id === boardId}
                    subtitle={projectName(b.project_id)}
                    onMenu={(e) => openMenu(e, boardMenu(b))}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="et-sidebar__footer">
        <NavLink to="/ayarlar" className="et-sidebar__link">
          <span className="et-row__icon">{settingsIcon}</span>
          <span className="et-row__name">{member?.display_name || member?.email}</span>
        </NavLink>
        <button
          className="et-icon-btn et-icon-btn--sm"
          title="Çıkış yap"
          aria-label="Çıkış yap"
          onClick={() => supabase.auth.signOut()}
        >
          {logoutIcon}
        </button>
      </div>

      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}

      {dialog?.kind === "newProject" && (
        <PromptDialog
          title="Yeni proje"
          label="Proje adı"
          confirmLabel="Oluştur"
          onClose={() => setDialog(null)}
          onSubmit={(name) => run(mut.createProject.mutateAsync(name))}
        />
      )}
      {dialog?.kind === "newBoard" && (
        <PromptDialog
          title="Yeni tahta"
          label={`“${projectName(dialog.projectId)}” projesinde tahta adı`}
          confirmLabel="Oluştur"
          onClose={() => setDialog(null)}
          onSubmit={(name) => {
            const projectId = dialog.projectId;
            if (!isExpanded(projectId)) toggle(projectId);
            run(mut.createBoard.mutateAsync({ projectId, name }).then((b) => navigate(`/t/${b.id}`)));
          }}
        />
      )}
      {dialog?.kind === "renameProject" && (
        <PromptDialog
          title="Projeyi yeniden adlandır"
          initial={dialog.project.name}
          onClose={() => setDialog(null)}
          onSubmit={(name) => run(mut.renameProject.mutateAsync({ id: dialog.project.id, name }))}
        />
      )}
      {dialog?.kind === "renameBoard" && (
        <PromptDialog
          title="Tahtayı yeniden adlandır"
          initial={dialog.board.name}
          onClose={() => setDialog(null)}
          onSubmit={(name) => run(mut.renameBoard.mutateAsync({ id: dialog.board.id, name }))}
        />
      )}
      {dialog?.kind === "deleteProject" && (
        <ConfirmDialog
          title="Proje silinsin mi?"
          message={
            <>
              <b>{dialog.project.name}</b> projesi
              {dialog.boardCount > 0 && (
                <>
                  {" "}
                  ve içindeki <b>{dialog.boardCount} tahta</b> (notlarıyla birlikte)
                </>
              )}{" "}
              kalıcı olarak silinecek. Bu işlem geri alınamaz. Sadece gizlemek istiyorsanız arşivleyin.
            </>
          }
          onClose={() => setDialog(null)}
          onConfirm={() => {
            const deletingActive = activeBoard?.project_id === dialog.project.id;
            run(mut.deleteProject.mutateAsync(dialog.project.id), "Proje silindi");
            if (deletingActive) navigate("/");
          }}
        />
      )}
      {dialog?.kind === "deleteBoard" && (
        <ConfirmDialog
          title="Tahta silinsin mi?"
          message={
            <>
              <b>{dialog.board.name}</b> tahtası ve notları kalıcı olarak silinecek. Bu işlem geri alınamaz.
              Sadece gizlemek istiyorsanız arşivleyin.
            </>
          }
          onClose={() => setDialog(null)}
          onConfirm={() => {
            run(mut.deleteBoard.mutateAsync(dialog.board.id), "Tahta silindi");
            if (dialog.board.id === boardId) navigate("/");
          }}
        />
      )}
    </nav>
  );
}

function BoardRow({
  board,
  active,
  subtitle,
  onMenu,
}: {
  board: Board;
  active: boolean;
  subtitle?: ReactNode;
  onMenu: (e: React.MouseEvent<HTMLElement>) => void;
}) {
  return (
    <NavLink
      to={`/t/${board.id}`}
      className={"et-row et-row--board" + (active ? " is-active" : "") + (board.archived_at ? " is-archived" : "")}
      onContextMenu={onMenu}
    >
      <span className="et-row__icon">{boardIcon}</span>
      <span className="et-row__name" title={board.name}>
        {board.name}
        {subtitle && <span className="et-row__sub"> · {subtitle}</span>}
      </span>
      <span className="et-row__actions">
        <button className="et-icon-btn et-icon-btn--sm" title="Diğer" aria-label={`${board.name} seçenekleri`} onClick={onMenu}>
          {DotsHorizontalIcon}
        </button>
      </span>
    </NavLink>
  );
}
