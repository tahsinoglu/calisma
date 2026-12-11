import { isLightColor } from "../../ui/EntityIcon";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../app/PageHeader";
import { useBoards, useProjects, useTreeMutations } from "../../lib/queries";
import { useTasks } from "../../lib/notesTasks";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { PromptDialog } from "../../ui/Dialog";
import { EmptyState } from "../../ui/EmptyState";
import { PlusIcon, boardIcon, checkIcon, folderIcon, folderPlusIcon } from "../../ui/icons";
import { lastBoardKey, useBoardActions } from "../boards/boardActions";

/** /tahtalar (masaüstü) — projeler büyük kartlar halinde; telefonda bu adreste proje listesi açılır */
export function ProjectsPage() {
  const navigate = useNavigate();
  const projects = useProjects();
  const boards = useBoards();
  const tasks = useTasks();
  const mut = useTreeMutations();
  const boardActions = useBoardActions();
  const [creating, setCreating] = useState(false);

  const cards = useMemo(() => {
    const live = (boards.data ?? []).filter((b) => !b.archived_at);
    return (projects.data ?? [])
      .filter((p) => !p.archived_at)
      .map((p) => ({
        project: p,
        boards: live.filter((b) => b.project_id === p.id),
        open: (tasks.data ?? []).filter((t) => t.project_id === p.id && t.status !== "done").length,
      }));
  }, [projects.data, boards.data, tasks.data]);

  const openProject = (c: (typeof cards)[number]) => {
    if (boards.isLoading) return; // tahtalar gelmeden "tahta yok" sanıp yenisini açma
    if (!c.boards.length) return boardActions.addBoard(c.project.id);
    const last = localStorage.getItem(lastBoardKey(c.project.id));
    navigate(`/t/${(c.boards.find((b) => b.id === last) ?? c.boards[0]).id}`);
  };

  return (
    <div className="et-page">
      <PageHeader
        title="Projeler"
        actions={
          cards.length > 0 && (
            <button className="et-btn et-btn--primary et-btn--sm" onClick={() => setCreating(true)}>
              <span className="et-btn__icon">{PlusIcon}</span>
              Yeni proje
            </button>
          )
        }
      />
      <div className="et-page__body et-tasks-page">
        {!projects.isLoading && cards.length === 0 && (
          <EmptyState
            icon={folderIcon}
            tone="blue"
            title="Henüz proje yok"
            text="Her projenin tahtaları ve görevleri olur. İlk projeni oluştur, tahtası kendiliğinden açılır."
            action={
              <button className="et-btn et-btn--primary et-btn--lg" onClick={() => setCreating(true)}>
                <span className="et-btn__icon">{folderPlusIcon}</span>
                İlk projeyi oluştur
              </button>
            }
          />
        )}
        <div className="et-project-grid">
          {!boards.isLoading && cards.map((c) => (
            <button key={c.project.id} className="et-project-card" onClick={() => openProject(c)}>
              <span className={"et-project-card__icon" + (isLightColor(c.project.color) ? " is-light" : "")} style={c.project.color ? { background: c.project.color } : undefined}>
                {c.project.icon || folderIcon}
              </span>
              <span className="et-project-card__name">{c.project.name}</span>
              <span className="et-project-card__meta">
                <span>
                  {boardIcon} {c.boards.length} tahta
                </span>
                <span>
                  {checkIcon} {c.open} açık görev
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {creating && (
        <PromptDialog
          title="Yeni proje"
          label="Proje adı"
          confirmLabel="Oluştur"
          onClose={() => setCreating(false)}
          onSubmit={async (name) => {
            setCreating(false);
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
      {boardActions.dialogs}
    </div>
  );
}
