import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { qk, useInvites, useMembers, useProjectMembers } from "../../lib/queries";
import { errorText, supabase, type Member, type Project } from "../../lib/supabase";
import { useMember, useWsId } from "../../lib/workspace";
import { inviteByEmail } from "../../lib/invite";
import { Dialog } from "../../ui/Dialog";
import { toast } from "../../ui/toast";
import { mailIcon } from "../../ui/icons";

/** Projeyi paylaş: ekipten kişileri projeye ekle/çıkar, e-postayla yeni kişi davet et. */
export function ProjectShareDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const me = useMember();
  const ws = useWsId();
  const qc = useQueryClient();
  const members = useMembers();
  const invites = useInvites();
  const access = useProjectMembers(project.id);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = () => {
    qc.invalidateQueries({ queryKey: qk.projectMembers });
    qc.invalidateQueries({ queryKey: qk.members });
    qc.invalidateQueries({ queryKey: qk.invites });
  };

  const toggle = async (m: Member, on: boolean) => {
    const q = on
      ? supabase.from("project_members").insert({ project_id: project.id, user_id: m.user_id })
      : supabase.from("project_members").delete().eq("project_id", project.id).eq("user_id", m.user_id);
    const { error } = await q;
    if (error) return toast(errorText(error), "error");
    reload();
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      await inviteByEmail(ws, email, [project.id]);
      setEmail("");
      reload();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const pending = (invites.data ?? []).filter((i) => i.project_ids?.includes(project.id));

  return (
    <Dialog title={`“${project.name}” kimlerle paylaşılsın?`} onClose={onClose} width={460}>
      <p className="et-muted et-share__hint">
        Bu projenin tahtalarını, notlarını ve görevlerini yalnızca seçili kişiler görür. Ekip yöneticileri tüm
        projeleri görür.
      </p>
      <ul className="et-list et-share__list">
        {(members.data ?? []).map((m) => {
          const admin = m.role === "admin";
          const on = admin || !!access.data?.has(m.user_id);
          return (
            <li key={m.user_id} className="et-list__item">
              <span className="et-avatar" aria-hidden>
                {(m.display_name || m.email).slice(0, 1).toLocaleUpperCase("tr")}
              </span>
              <span className="et-list__main">
                <span>
                  {m.display_name || m.email}
                  {m.user_id === me.user_id && <span className="et-muted"> (siz)</span>}
                </span>
                <span className="et-muted">{admin ? "Yönetici · tüm projeleri görür" : m.email}</span>
              </span>
              <input
                type="checkbox"
                className="et-switch"
                aria-label={`${m.display_name || m.email} bu projeyi görsün`}
                checked={on}
                disabled={admin || access.isLoading}
                onChange={(e) => toggle(m, e.target.checked)}
              />
            </li>
          );
        })}
        {pending.map((i) => (
          <li key={i.email} className="et-list__item is-pending">
            <span className="et-avatar" aria-hidden>
              {mailIcon}
            </span>
            <span className="et-list__main">
              <span>{i.email}</span>
              <span className="et-muted">Davet edildi, ilk girişte projeyi görecek</span>
            </span>
          </li>
        ))}
      </ul>
      <form className="et-inline-form" onSubmit={invite}>
        <label className="et-field">
          <span className="et-field__label">Ekip dışından kişi davet et</span>
          <input
            className="et-input"
            type="email"
            inputMode="email"
            placeholder="arkadas@eposta.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button className="et-btn et-btn--primary" disabled={busy || !email.trim()}>
          Davet et
        </button>
      </form>
      <p className="et-muted et-share__hint">Davet edilen kişi ekibe katılır ama yalnızca bu projeyi görür.</p>
      <div className="et-dialog__actions">
        <button className="et-btn" onClick={onClose}>
          Tamam
        </button>
      </div>
    </Dialog>
  );
}
