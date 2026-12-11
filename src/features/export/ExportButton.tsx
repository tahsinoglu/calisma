import { useRef, useState } from "react";
import { Menu } from "../../ui/Menu";
import { ExportIcon, copyIcon, sparklesIcon } from "../../ui/icons";
import { useProjects } from "../../lib/queries";
import { SendToClaudeDialog } from "./ClaudeSend";
import { toast } from "../../ui/toast";
import { errorText } from "../../lib/supabase";
import { useMembers } from "../../lib/queries";
import { useNotes, useTasks } from "../../lib/notesTasks";
import { useBoard } from "../boards/boardContext";
import { copyMarkdown, exportZip, type ExportInput } from "./claudeExport";

/** Tahtanın sağ üstündeki "Paylaş" düğmesi: Claude'a gönder, zip indir, Markdown kopyala */
export function ExportButton({ boardName, projectName }: { boardName: string; projectName: string | null }) {
  const { api, boardId, projectId } = useBoard();
  const projects = useProjects();
  const project = projects.data?.find((p) => p.id === projectId) ?? null;
  const [sending, setSending] = useState(false);
  const notes = useNotes();
  const tasks = useTasks();
  const members = useMembers();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const input = (): ExportInput | null =>
    api
      ? {
          api,
          boardId,
          boardName,
          projectName,
          notes: notes.data ?? [],
          tasks: tasks.data ?? [],
          members: members.data ?? [],
        }
      : null;

  const downloadZip = async () => {
    const i = input();
    if (!i || busy) return;
    setBusy(true);
    try {
      const r = await exportZip(i);
      const parts = [r.images ? `${r.images} görsel` : null, r.frames ? `${r.frames} çerçeve` : null].filter(Boolean);
      toast(`${r.fileName} indirildi${parts.length ? ` (${parts.join(", ")})` : ""}`);
    } catch (err) {
      toast(
        err instanceof Error && err.message === "Tahta boş" ? "Tahta boş, dışa aktarılacak bir şey yok" : "Dışa aktarılamadı: " + errorText(err),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    const i = input();
    if (!i) return;
    try {
      await copyMarkdown(i);
      toast("Markdown panoya kopyalandı");
    } catch (err) {
      toast("Kopyalanamadı: " + errorText(err), "error");
    }
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="sidebar-trigger__label-element et-export-trigger"
        title="Paylaş: Claude'a gönder ya da tahtayı, notları ve görevleri tek dosyada indir"
        aria-label="Paylaş"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="sidebar-trigger">
          <div>{ExportIcon}</div>
          <div className="sidebar-trigger__label et-export-trigger__label">{busy ? "Hazırlanıyor…" : "Paylaş"}</div>
        </div>
      </button>
      {open && ref.current && (
        <Menu
          anchor={ref.current}
          onClose={() => setOpen(false)}
          items={[
            ...(project
              ? [{ label: "Claude'a gönder…", icon: sparklesIcon, onSelect: () => setSending(true) }]
              : []),
            { label: "Zip olarak indir (PNG + notlar.md)", icon: ExportIcon, onSelect: downloadZip },
            { label: "Markdown'ı panoya kopyala", icon: copyIcon, onSelect: copy },
          ]}
        />
      )}
      {sending && project && (
        <SendToClaudeDialog
          project={project}
          boardId={boardId}
          boardName={boardName}
          makeInput={input}
          onClose={() => setSending(false)}
        />
      )}
    </>
  );
}
