import { NotificationsCard } from "./NotificationsCard";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "../../app/PageHeader";
import { useAuth, useMember } from "../../lib/auth";
import { qk, useInvites, useMembers } from "../../lib/queries";
import { errorText, supabase, type Member } from "../../lib/supabase";
import { ConfirmDialog } from "../../ui/Dialog";
import { useUpdateSettings, useUserSettings } from "../../lib/settings";
import { toast } from "../../ui/toast";
import { TrashIcon, copyIcon, mailIcon } from "../../ui/icons";

export function SettingsPage() {
  const me = useMember();
  const { refreshMember } = useAuth();
  const qc = useQueryClient();
  const members = useMembers();
  const invites = useInvites();
  const [name, setName] = useState(me.display_name);
  const [inviteEmail, setInviteEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const isAdmin = me.role === "admin";
  const settings = useUserSettings();
  const updateSettings = useUpdateSettings();
  const appUrl = window.location.origin;

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || v === me.display_name) return;
    const { error } = await supabase.from("members").update({ display_name: v }).eq("user_id", me.user_id);
    if (error) return toast(errorText(error), "error");
    await refreshMember();
    qc.invalidateQueries({ queryKey: qk.members });
    toast("Adınız kaydedildi");
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    if (!email) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("invite_member", { p_email: email });
      if (error) throw error;
      if (data === "already_member") {
        toast("Bu kişi zaten ekipte");
        return;
      }
      // Davet edilen kişiye giriş e-postası gönder (sizin oturumunuzu etkilemez)
      const { error: mailErr } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: appUrl + "/" },
      });
      if (mailErr) {
        toast(
          `Davet kaydedildi ama e-posta gönderilemedi (${mailErr.message}). Bağlantıyı kendiniz iletin: ${appUrl}`,
          "warning",
          10000,
        );
      } else {
        toast(`${email} davet edildi, giriş e-postası gönderildi`);
      }
      setInviteEmail("");
      qc.invalidateQueries({ queryKey: qk.invites });
      qc.invalidateQueries({ queryKey: qk.members });
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const cancelInvite = async (email: string) => {
    const { error } = await supabase.from("invites").delete().eq("email", email);
    if (error) return toast(errorText(error), "error");
    qc.invalidateQueries({ queryKey: qk.invites });
  };

  const removeMember = async (m: Member) => {
    const { error } = await supabase.from("members").delete().eq("user_id", m.user_id);
    if (error) return toast(errorText(error), "error");
    qc.invalidateQueries({ queryKey: qk.members });
    toast(`${m.display_name || m.email} ekipten çıkarıldı`);
  };

  return (
    <div className="et-page">
      <PageHeader title="Ayarlar" />
      <div className="et-page__body et-settings">
        <section className="et-card">
          <h2 className="et-card__title">Profil</h2>
          <form className="et-inline-form" onSubmit={saveName}>
            <label className="et-field">
              <span className="et-field__label">Görünen ad</span>
              <input className="et-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="et-btn" disabled={!name.trim() || name.trim() === me.display_name}>
              Kaydet
            </button>
          </form>
          <p className="et-muted">{me.email}</p>
        </section>

        <section className="et-card">
          <h2 className="et-card__title">Tahta</h2>
          <label className="et-switch-row">
            <span className="et-list__main">
              <span>Görselin altına otomatik not kutusu</span>
              <span className="et-muted">
                Ekran görüntüsü yapıştırınca altında yazmaya hazır bir metin kutusu açılır. Boş bırakılırsa silinir.
              </span>
            </span>
            <input
              type="checkbox"
              className="et-switch"
              checked={settings.data?.auto_note ?? true}
              onChange={(e) =>
                updateSettings.mutate(
                  { auto_note: e.target.checked },
                  { onError: (err) => toast(errorText(err), "error") },
                )
              }
            />
          </label>
        </section>

        <NotificationsCard />

        <section className="et-card">
          <h2 className="et-card__title">Ekip</h2>
          <ul className="et-list">
            {(members.data ?? []).map((m) => (
              <li key={m.user_id} className="et-list__item">
                <span className="et-avatar" aria-hidden>
                  {(m.display_name || m.email).slice(0, 1).toUpperCase()}
                </span>
                <span className="et-list__main">
                  <span>{m.display_name || m.email}</span>
                  <span className="et-muted">{m.email}</span>
                </span>
                {m.role === "admin" && <span className="et-badge">Yönetici</span>}
                {isAdmin && m.user_id !== me.user_id && (
                  <button className="et-icon-btn et-icon-btn--sm" title="Ekipten çıkar" aria-label="Ekipten çıkar" onClick={() => setRemoving(m)}>
                    {TrashIcon}
                  </button>
                )}
              </li>
            ))}
            {(invites.data ?? []).map((i) => (
              <li key={i.email} className="et-list__item is-pending">
                <span className="et-avatar" aria-hidden>
                  {mailIcon}
                </span>
                <span className="et-list__main">
                  <span>{i.email}</span>
                  <span className="et-muted">Davet edildi, henüz giriş yapmadı</span>
                </span>
                {isAdmin && (
                  <button className="et-icon-btn et-icon-btn--sm" title="Daveti iptal et" aria-label="Daveti iptal et" onClick={() => cancelInvite(i.email)}>
                    {TrashIcon}
                  </button>
                )}
              </li>
            ))}
          </ul>

          {isAdmin ? (
            <form className="et-inline-form" onSubmit={invite}>
              <label className="et-field">
                <span className="et-field__label">E-posta ile davet et</span>
                <input
                  className="et-input"
                  type="email"
                  inputMode="email"
                  placeholder="arkadas@eposta.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </label>
              <button className="et-btn et-btn--primary" disabled={busy || !inviteEmail.trim()}>
                Davet et
              </button>
            </form>
          ) : (
            <p className="et-muted">Yeni üye eklemek için yöneticiye yazın.</p>
          )}
          <p className="et-muted et-copy-row">
            Uygulama adresi: <code>{appUrl}</code>
            <button
              className="et-icon-btn et-icon-btn--sm"
              title="Kopyala"
              aria-label="Adresi kopyala"
              onClick={() => navigator.clipboard.writeText(appUrl).then(() => toast("Adres kopyalandı"))}
            >
              {copyIcon}
            </button>
          </p>
        </section>
      </div>

      {removing && (
        <ConfirmDialog
          title="Ekipten çıkarılsın mı?"
          message={
            <>
              <b>{removing.display_name || removing.email}</b> artık tahtaları, notları ve görevleri göremeyecek.
              Kendisine atanmış görevler atanmamış olarak kalır.
            </>
          }
          confirmLabel="Çıkar"
          onConfirm={() => removeMember(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
