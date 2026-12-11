import { useMemo, useState, type ReactNode } from "react";
import { Logo } from "../../ui/Logo";
import { lastBoardKey, runAction, useBoardActions } from "./boardActions";
import { NavLink, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { WorkspaceSwitcher } from "../workspace/WorkspaceSwitcher";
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
  paletteIcon,
  folderPlusIcon,
  logoutIcon,
  moveIcon,
  pencilIcon,
  searchIcon,
  settingsIcon,
  sidebarLeftIcon,
  tasksIcon,
  unarchiveIcon,
  usersIcon,
  sunIcon,
} from "../../ui/icons";
import { ProjectShareDialog } from "../workspace/ProjectShareDialog";
import { ProjectIcon } from "../../ui/EntityIcon";
import { IconPicker } from "../../ui/IconPicker";

type DialogState =
  | { kind: "newProject" }
  | { kind: "renameProject"; project: Project }
  | { kind: "deleteProject"; project: Project; boardCount: number }
  | { kind: "share"; project: Project }
  | { kind: "icon"; project: Project }
  | null;

export function Sidebar({
  onCollapse,
  onSearch,
  mobile = false,
}: {
  onCollapse: () => void;
  onSearch: () => void;
  /** Telefonda ana sayfa olarak tam ekran */
  mobile?: boolean;
}) {
  const { profile: member } = useAuth();
  const { boardId } = useParams();
  const navigate = useNavigate();
  const projects = useProjects();
  const boards = useBoards();
  const mut = useTreeMutations();
  const boardActions = useBoardActions();

  const [dialog, setDialog] = useState<DialogState>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const [showArchive, setShowArchive] = useState(false);

  const activeBoard = boards.data?.find((b) => b.id === boardId);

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

  const run = runAction;
  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? "";

  /** Projeyi aç: projede son açılan tahtaya git; tahta yoksa ilkini oluştur */
  const openProject = (p: Project) => {
    if (boards.isLoading) return; // tahtalar gelmeden "tahta yok" sanıp yenisini açma
    const list = boardsByProject.get(p.id) ?? [];
    if (!list.length) return boardActions.addBoard(p.id);
    const last = localStorage.getItem(lastBoardKey(p.id));
    const target = list.find((b) => b.id === last) ?? list[0];
    navigate(`/t/${target.id}`);
  };

  const createProject = async (name: string) => {
    try {
      const p = await mut.createProject.mutateAsync(name);
      const b = await mut.createBoard.mutateAsync({ projectId: p.id, name: "Tahta 1" });
      navigate(`/t/${b.id}`);
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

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
          { label: "Yeni tahta", icon: PlusIcon, onSelect: () => boardActions.addBoard(p.id) },
          { label: "Paylaş…", icon: usersIcon, onSelect: () => setDialog({ kind: "share", project: p }) },
          { label: "Simge ve renk…", icon: paletteIcon, onSelect: () => setDialog({ kind: "icon", project: p }) },
          { label: "Yeniden adlandır", icon: pencilIcon, onSelect: () => setDialog({ kind: "renameProject", project: p }) },
          {
            label: "Arşivle",
            icon: archiveIcon,
            onSelect: () => {
              if (activeBoard?.project_id === p.id) navigate("/");
              run(mut.archiveProject.mutateAsync({ id: p.id, archived: true }), "Proje arşivlendi");
            },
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

  const openMenu = (e: React.MouseEvent<HTMLElement>, items: MenuItem[]) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ anchor: e.currentTarget, items });
  };

  const loading = projects.isLoading || boards.isLoading;

  return (
    <nav className={"et-sidebar" + (mobile ? " et-sidebar--mobile" : "")} aria-label="Projeler">
      <div className="et-sidebar__header">
        <Logo className="et-sidebar__logo" />
        {mobile ? (
          <button
            className="et-icon-btn"
            title="Yeni proje"
            aria-label="Yeni proje"
            onClick={() => setDialog({ kind: "newProject" })}
          >
            {folderPlusIcon}
          </button>
        ) : (
          <button className="et-icon-btn" title="Kenar çubuğunu gizle" aria-label="Kenar çubuğunu gizle" onClick={onCollapse}>
            {sidebarLeftIcon}
          </button>
        )}
      </div>
      {mobile && <h1 className="et-sidebar__large">Projeler</h1>}

      <WorkspaceSwitcher />

      <button className="et-sidebar__search" onClick={onSearch}>
        <span className="et-sidebar__search-icon">{searchIcon}</span>
        <span>Ara</span>
        {!mobile && <kbd>{shortcutLabel("K")}</kbd>}
      </button>

      {!mobile && (
        <div className="et-sidebar__nav">
          <NavLink to="/bugun" className="et-sidebar__link">
            <span className="et-row__icon">{sunIcon}</span>
            <span>Bugün</span>
          </NavLink>
          <NavLink to="/gorevler" className="et-sidebar__link">
            <span className="et-row__icon">{tasksIcon}</span>
            <span>Görevler</span>
          </NavLink>
        </div>
      )}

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
          const count = boardsByProject.get(p.id)?.length ?? 0;
          const isActive = activeBoard?.project_id === p.id;
          return (
            <div
              key={p.id}
              role="link"
              tabIndex={0}
              className={"et-row et-row--project" + (isActive ? " is-active" : "")}
              onClick={() => openProject(p)}
              onKeyDown={(e) => e.key === "Enter" && openProject(p)}
              onContextMenu={(e) => openMenu(e, projectMenu(p))}
            >
              <span className="et-row__icon"><ProjectIcon project={p} /></span>
              <span className="et-row__name" title={p.name}>
                {p.name}
              </span>
              {count > 1 && <span className="et-row__count">{count}</span>}
              <span className="et-row__actions">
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
                    <span className="et-row__icon"><ProjectIcon project={p} /></span>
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
                    onMenu={(e) => openMenu(e, boardActions.boardMenu(b))}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {!mobile && <div className="et-sidebar__footer">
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
      </div>}

      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}

      {dialog?.kind === "newProject" && (
        <PromptDialog
          title="Yeni proje"
          label="Proje adı"
          confirmLabel="Oluştur"
          onClose={() => setDialog(null)}
          onSubmit={createProject}
        />
      )}
      {dialog?.kind === "icon" && (
        <IconPicker
          title={`${dialog.project.name}: simge ve renk`}
          initialIcon={dialog.project.icon}
          initialColor={dialog.project.color}
          onClose={() => setDialog(null)}
          onSave={(v) => {
            run(mut.setProjectIcon.mutateAsync({ id: dialog.project.id, ...v }));
            setDialog(null);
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
      {dialog?.kind === "share" && <ProjectShareDialog project={dialog.project} onClose={() => setDialog(null)} />}
      {boardActions.dialogs}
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
