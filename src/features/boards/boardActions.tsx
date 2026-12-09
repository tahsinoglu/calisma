import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useBoards, useProjects, useTreeMutations } from "../../lib/queries";
import { errorText, type Board } from "../../lib/supabase";
import { ConfirmDialog, PromptDialog } from "../../ui/Dialog";
import type { MenuItem } from "../../ui/Menu";
import { toast } from "../../ui/toast";
import { DuplicateIcon, TrashIcon, archiveIcon, folderIcon, moveIcon, pencilIcon, unarchiveIcon } from "../../ui/icons";

/** Projede son açılan tahta (proje tıklanınca oraya gidilir) */
export const lastBoardKey = (projectId: string) => `et.lastBoard.p.${projectId}`;

export async function runAction(p: Promise<unknown>, okText?: string) {
  try {
    await p;
    if (okText) toast(okText);
  } catch (err) {
    toast(errorText(err), "error");
  }
}

/** "Tahta 1", "Tahta 2"… — projede kullanılmayan ilk ad */
export function nextBoardName(existing: Board[]): string {
  const names = new Set(existing.map((b) => b.name.trim().toLocaleLowerCase("tr")));
  for (let i = existing.length + 1; ; i++) {
    const n = `Tahta ${i}`;
    if (!names.has(n.toLocaleLowerCase("tr"))) return n;
  }
}

type BoardDialog = { kind: "rename"; board: Board } | { kind: "delete"; board: Board } | null;

/**
 * Tahta işlemleri (alt sekmeler ve arşiv listesi ortak kullanır):
 * menü öğeleri + onay/ad pencereleri.
 */
export function useBoardActions() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const projects = useProjects();
  const boards = useBoards();
  const mut = useTreeMutations();
  const [dialog, setDialog] = useState<BoardDialog>(null);

  /** Etkin tahta gizlenince/silinince aynı projedeki komşu tahtaya geç */
  const leave = (b: Board) => {
    if (b.id !== boardId) return;
    const siblings = (boards.data ?? []).filter((x) => x.project_id === b.project_id && !x.archived_at && x.id !== b.id);
    const idx = (boards.data ?? []).filter((x) => x.project_id === b.project_id && !x.archived_at).findIndex((x) => x.id === b.id);
    const next = siblings[Math.min(Math.max(idx - 1, 0), siblings.length - 1)];
    navigate(next ? `/t/${next.id}` : "/", { replace: true });
  };

  const addBoard = async (projectId: string) => {
    const list = (boards.data ?? []).filter((b) => b.project_id === projectId && !b.archived_at);
    try {
      const b = await mut.createBoard.mutateAsync({ projectId, name: nextBoardName(list) });
      navigate(`/t/${b.id}`);
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

  const boardMenu = (b: Board): MenuItem[] => {
    const targets = (projects.data ?? []).filter((p) => !p.archived_at && p.id !== b.project_id);
    const items: MenuItem[] = b.archived_at
      ? [
          {
            label: "Arşivden çıkar",
            icon: unarchiveIcon,
            onSelect: () => runAction(mut.archiveBoard.mutateAsync({ id: b.id, archived: false })),
          },
        ]
      : [
          { label: "Yeniden adlandır", icon: pencilIcon, onSelect: () => setDialog({ kind: "rename", board: b }) },
          {
            label: "Kopyala",
            icon: DuplicateIcon,
            onSelect: () =>
              runAction(mut.duplicateBoard.mutateAsync(b.id).then((id) => navigate(`/t/${id}`)), "Tahta kopyalandı"),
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
                runAction(mut.moveBoard.mutateAsync({ id: b.id, projectId: p.id }), `“${p.name}” projesine taşındı`),
            })),
          },
          {
            label: "Arşivle",
            icon: archiveIcon,
            onSelect: () => {
              leave(b);
              runAction(mut.archiveBoard.mutateAsync({ id: b.id, archived: true }), "Tahta arşivlendi");
            },
          },
        ];
    items.push({ label: "Sil…", icon: TrashIcon, danger: true, onSelect: () => setDialog({ kind: "delete", board: b }) });
    return items;
  };

  const rename = (id: string, name: string) => runAction(mut.renameBoard.mutateAsync({ id, name }));

  const dialogs: ReactNode = (
    <>
      {dialog?.kind === "rename" && (
        <PromptDialog
          title="Tahtayı yeniden adlandır"
          initial={dialog.board.name}
          onClose={() => setDialog(null)}
          onSubmit={(name) => rename(dialog.board.id, name)}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title="Tahta silinsin mi?"
          message={
            <>
              <b>{dialog.board.name}</b> tahtası ve notları kalıcı olarak silinecek. Bu işlem geri alınamaz. Sadece
              gizlemek istiyorsanız arşivleyin.
            </>
          }
          onClose={() => setDialog(null)}
          onConfirm={() => {
            leave(dialog.board);
            runAction(mut.deleteBoard.mutateAsync(dialog.board.id), "Tahta silindi");
          }}
        />
      )}
    </>
  );

  return { boardMenu, addBoard, rename, dialogs };
}
