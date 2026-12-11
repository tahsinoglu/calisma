import { useRef, useState } from "react";
import { Dialog } from "../../ui/Dialog";
import { toast } from "../../ui/toast";
import { checkIcon, sparklesIcon } from "../../ui/icons";
import { errorText, type ClaudeRequest, type Project } from "../../lib/supabase";
import { useTreeMutations } from "../../lib/queries";
import { CLAUDE_STATUS_LABEL, claudePrompt, useClaudeRequests, useSendToClaude, useSetClaudeStatus } from "../../lib/claude";
import { formatDateTime } from "../../lib/dates";
import { buildZip, type ExportInput, type PackageOptions } from "./claudeExport";

const OPTS_KEY = "et.claudeOpts";

/** "Claude'a gönder" penceresi: neyin gideceği seçilir, paket gelen kutusuna yüklenir */
export function SendToClaudeDialog({
  project,
  boardId,
  boardName,
  makeInput,
  onClose,
}: {
  project: Project;
  boardId: string;
  boardName: string;
  makeInput: () => ExportInput | null;
  onClose: () => void;
}) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(OPTS_KEY) || "{}") as Partial<PackageOptions>;
    } catch {
      return {};
    }
  })();
  const [target, setTarget] = useState(project.claude_target ?? project.name);
  const [notes, setNotes] = useState(saved.notes ?? true);
  const [tasks, setTasks] = useState<PackageOptions["tasks"]>(saved.tasks ?? "open");
  const [skipDone, setSkipDone] = useState(saved.skipDone ?? true);
  const [message, setMessage] = useState("");
  const send = useSendToClaude(boardId);
  const tree = useTreeMutations();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<ClaudeRequest | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = target.trim();
    const base = makeInput();
    if (!t || !base || busy) return;
    setBusy(true);
    const opts: PackageOptions = { notes, tasks, skipDone, ids: true, message };
    localStorage.setItem(OPTS_KEY, JSON.stringify({ notes, tasks, skipDone }));
    try {
      if (t !== project.claude_target) await tree.setProjectClaudeTarget.mutateAsync({ id: project.id, target: t });
      const { zip, images } = await buildZip({ ...base, opts });
      const r = await send.mutateAsync({
        projectId: project.id,
        boardName,
        target: t,
        message: message.trim(),
        options: { notes, tasks, skipDone, images },
        zip,
      });
      setSent(r);
      setBusy(false);
    } catch (err) {
      toast(
        err instanceof Error && err.message === "Tahta boş" ? "Tahta boş, gönderilecek bir şey yok" : "Gönderilemedi: " + errorText(err),
        "error",
      );
      setBusy(false);
    }
  };

  if (sent) return <SentDialog req={sent} onClose={onClose} />;

  return (
    <Dialog title="Claude'a gönder" onClose={onClose} width={440}>
      <form className="et-form et-claude-send" onSubmit={submit}>
        <label className="et-field">
          <span className="et-field__label">Claude bağlantısı</span>
          <input
            className="et-input"
            value={target}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => setTarget(e.target.value)}
          />
          <span className="et-muted et-claude-send__help">
            Paketler bu adla işaretlenir. Gönderince çıkan hazır metni kendi Claude oturumuna (Claude Code: web,
            masaüstü ya da terminal) yapıştırman yeterli; kurulum gerekmez.
          </span>
        </label>

        <fieldset className="et-claude-send__opts">
          <legend className="et-field__label">Pakete neler girsin?</legend>
          <label className="et-check-row is-fixed">
            <input type="checkbox" checked disabled /> Tahta görüntüsü ve görseller
          </label>
          <label className="et-check-row">
            <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} /> Notlar
          </label>
          <label className="et-check-row">
            <input type="checkbox" checked={tasks !== "none"} onChange={(e) => setTasks(e.target.checked ? "open" : "none")} />{" "}
            Görevler
          </label>
          {tasks !== "none" && (
            <label className="et-check-row is-sub">
              <input type="checkbox" checked={tasks === "open"} onChange={(e) => setTasks(e.target.checked ? "open" : "all")} />{" "}
              Yalnızca bitmemiş görevler
            </label>
          )}
          <label className="et-check-row">
            <input type="checkbox" checked={skipDone} onChange={(e) => setSkipDone(e.target.checked)} /> "Tamamlandı" işaretli
            görselleri gönderme
          </label>
        </fieldset>

        <label className="et-field">
          <span className="et-field__label">Claude'a not (isteğe bağlı)</span>
          <textarea
            className="et-input et-textarea"
            rows={3}
            maxLength={4000}
            placeholder="Ör. önce 1. ve 3. görseldekileri yap"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>

        <div className="et-dialog__actions">
          <button type="button" className="et-btn" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="et-btn et-btn--primary" disabled={busy || !target.trim()}>
            <span className="et-btn__icon">{sparklesIcon}</span>
            {busy ? "Hazırlanıyor…" : "Gönder"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("✓ Kopyalandı. Claude oturumuna yapıştır.");
  } catch {
    toast("Kopyalanamadı; metni seçip elle kopyala", "error");
  }
}

/** Gönderimden sonra: Claude oturumuna yapıştırılacak hazır metin */
function SentDialog({ req, onClose }: { req: ClaudeRequest; onClose: () => void }) {
  const text = claudePrompt(req);
  return (
    <Dialog title="✓ Claude'a gönderildi" onClose={onClose} width={520}>
      <p className="et-muted et-claude-sent__lead">
        Şimdi <b>{req.target}</b> projesinin Claude oturumunu aç ve bu metni yapıştır. Claude paketi indirir, işi yapar,
        bitince burada "Tamamlandı" görünür.
      </p>
      <textarea className="et-input et-textarea et-claude-sent__text" readOnly rows={9} value={text} onFocus={(e) => e.target.select()} />
      <div className="et-dialog__actions">
        <button type="button" className="et-btn" onClick={onClose}>
          Kapat
        </button>
        <button type="button" className="et-btn et-btn--primary" onClick={() => copyText(text)}>
          Metni kopyala
        </button>
      </div>
    </Dialog>
  );
}

/** Tahtanın sağ üstünde son gönderimin durumu; dokununca geçmiş ve iptal/tamamlandı */
export function ClaudeStatusPill({ boardId }: { boardId: string }) {
  const reqs = useClaudeRequests(boardId);
  const setStatus = useSetClaudeStatus(boardId);
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<ClaudeRequest | null>(null);
  const last = reqs.data?.find((r) => r.status !== "cancelled");
  if (!last) return null;
  const label = last.status === "done" ? "Tamamlandı" : last.status === "working" ? "Claude çalışıyor" : "Claude'da";
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={"et-claude-pill is-" + last.status}
        title={CLAUDE_STATUS_LABEL[last.status]}
        onClick={() => setOpen(last)}
      >
        <span className="et-claude-pill__dot">{last.status === "done" ? checkIcon : sparklesIcon}</span>
        <span className="et-claude-pill__label">{label}</span>
      </button>
      {open && (
        <Dialog title="Claude'a gönderilenler" onClose={() => setOpen(null)} width={460}>
          <div className="et-claude-list">
            {(reqs.data ?? []).map((r) => (
              <div key={r.id} className={"et-claude-item is-" + r.status}>
                <div className="et-claude-item__head">
                  <span className="et-claude-item__status">{CLAUDE_STATUS_LABEL[r.status]}</span>
                  <span className="et-muted">{formatDateTime(r.created_at)}</span>
                </div>
                <div className="et-muted et-claude-item__meta">→ {r.target}</div>
                {r.message && <p className="et-claude-item__msg">"{r.message}"</p>}
                {r.result && <p className="et-claude-item__result">{r.result}</p>}
                {(r.status === "sent" || r.status === "working") && (
                  <div className="et-claude-item__actions">
                    <button className="et-btn et-btn--sm et-btn--primary" onClick={() => copyText(claudePrompt(r))}>
                      Claude metnini kopyala
                    </button>
                    <button className="et-btn et-btn--sm" onClick={() => setStatus.mutate({ id: r.id, status: "cancelled" })}>
                      İptal et
                    </button>
                    <button className="et-btn et-btn--sm" onClick={() => setStatus.mutate({ id: r.id, status: "done" })}>
                      Tamamlandı say
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="et-dialog__actions">
            <button className="et-btn" onClick={() => setOpen(null)}>
              Kapat
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
