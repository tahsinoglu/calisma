import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { qk, useInvites, useMembers, useProjects } from "../../lib/queries";
import { inviteByEmail } from "../../lib/invite";
import { errorText, supabase, type Member } from "../../lib/supabase";
import { useMember, useWorkspace } from "../../lib/workspace";
import { ConfirmDialog, PromptDialog } from "../../ui/Dialog";
import { Menu, type MenuItem } from "../../ui/Menu";
import { toast } from "../../ui/toast";
import { DotsHorizontalIcon, TrashIcon, copyIcon, logoutIcon, mailIcon, paletteIcon, pencilIcon, usersIcon } from "../../ui/icons";
import { WorkspaceAvatar } from "../../ui/EntityIcon";
import { IconPicker } from "../../ui/IconPicker";

type Confirm =
  | { kind: "remove"; member: Member }
  | { kind: "leave" }
  | { kind: "delete" }
  | null;

/** Ayarlar → seçili ekip: ad, üyeler, davet, ayrılma, silme. */
export function WorkspaceCard() {
  const me = useMember();
  const { current, list, refresh, select } = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const members = useMembers();
  const invites = useInvites();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteProjects, setInviteProjects] = useState<Set<string>>(new Set());
  const projects = useProjects();
  const activeProjects = (projects.data ?? []).filter((p) => !p.archived_at);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [renaming, setRenaming] = useState(false);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const isAdmin = me.role === "admin";
  const appUrl = window.location.origin;

  // /ayarlar#ekip ile gelindiyse karta kaydır
  useEffect(() => {
    if (window.location.hash === "#ekip") document.getElementById("ekip")?.scrollIntoView({ block: "start" });
  }, []);

  const reloadMembers = () => {
    qc.invalidateQueries({ queryKey: qk.members });
    qc.invalidateQueries({ queryKey: qk.invites });
  };

  const rename = async (name: string) => {
    const { error } = await supabase.from("workspaces").update({ name }).eq("id", current.id);
    if (error) return toast(errorText(error), "error");
    await refresh();
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setBusy(true);
    try {
      await inviteByEmail(current.id, inviteEmail, [...inviteProjects]);
      setInviteEmail("");
      setInviteProjects(new Set());
      reloadMembers();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const cancelInvite = async (email: string) => {
    const { error } = await supabase
      .from("workspace_invites")
      .delete()
      .eq("workspace_id", current.id)
      .eq("email", email);
    if (error) return toast(errorText(error), "error");
    reloadMembers();
  };

  const setRole = async (m: Member, role: "admin" | "member") => {
    const { error } = await supabase
      .from("workspace_members")
      .update({ role })
      .eq("workspace_id", current.id)
      .eq("user_id", m.user_id);
    if (error) return toast(errorText(error), "error");
    reloadMembers();
    if (m.user_id === me.user_id) refresh();
  };

  const removeMember = async (m: Member) => {
    const { error } = await supabase
      .from("workspace_members")
      .delete()
      .eq("workspace_id", current.id)
      .eq("user_id", m.user_id);
    if (error) return toast(errorText(error), "error");
    reloadMembers();
    toast(`${m.display_name || m.email} ekipten çıkarıldı`);
  };

  const goElsewhere = async () => {
    const other = list.find((w) => w.id !== current.id);
    if (other) select(other.id);
    await refresh();
    navigate("/");
  };

  const leave = async () => {
    const { error } = await supabase
      .from("workspace_members")
      .delete()
      .eq("workspace_id", current.id)
      .eq("user_id", me.user_id);
    if (error) return toast(errorText(error), "error");
    toast(`"${current.name}" ekibinden ayrıldınız`);
    goElsewhere();
  };

  const deleteWorkspace = async () => {
    const { error } = await supabase.from("workspaces").delete().eq("id", current.id);
    if (error) return toast(errorText(error), "error");
    toast(`"${current.name}" ekibi silindi`);
    goElsewhere();
  };

  const memberMenu = (m: Member): MenuItem[] => [
    m.role === "admin"
      ? { label: "Yöneticilikten çıkar", icon: usersIcon, onSelect: () => setRole(m, "member") }
      : { label: "Yönetici yap", icon: usersIcon, onSelect: () => setRole(m, "admin") },
    ...(m.user_id !== me.user_id
      ? [{ label: "Ekipten çıkar…", icon: TrashIcon, danger: true, onSelect: () => setConfirm({ kind: "remove", member: m }) }]
      : []),
  ];

  return (
    <section className="et-card" id="ekip">
      <h2 className="et-card__title et-card__title--row">
        <span className="et-ws-title">
          <WorkspaceAvatar ws={current} />
          Ekip: {current.name}
        </span>
        {isAdmin && (
          <button className="et-icon-btn et-icon-btn--sm" title="Ekip simgesi ve rengi" aria-label="Ekip simgesi ve rengi" onClick={() => setPicking(true)}>
            {paletteIcon}
          </button>
        )}
        {isAdmin && (
          <button className="et-icon-btn et-icon-btn--sm" title="Ekibin adını değiştir" aria-label="Ekibin adını değiştir" onClick={() => setRenaming(true)}>
            {pencilIcon}
          </button>
        )}
      </h2>
      <p className="et-muted">
        Yöneticiler tüm projeleri görür; diğer üyeler yalnızca kendileriyle paylaşılan projeleri görür.
        {list.length > 1 && " Diğer ekiplerinize sol üstteki ekip adından geçebilirsiniz."}
      </p>

      <ul className="et-list">
        {(members.data ?? []).map((m) => (
          <li key={m.user_id} className="et-list__item">
            <span className="et-avatar" aria-hidden>
              {(m.display_name || m.email).slice(0, 1).toLocaleUpperCase("tr")}
            </span>
            <span className="et-list__main">
              <span>
                {m.display_name || m.email}
                {m.user_id === me.user_id && <span className="et-muted"> (siz)</span>}
              </span>
              <span className="et-muted">{m.email}</span>
            </span>
            {m.role === "admin" && <span className="et-badge">Yönetici</span>}
            {isAdmin && (
              <button
                className="et-icon-btn et-icon-btn--sm"
                title="Seçenekler"
                aria-label={`${m.display_name || m.email} seçenekleri`}
                onClick={(e) => setMenu({ anchor: e.currentTarget, items: memberMenu(m) })}
              >
                {DotsHorizontalIcon}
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
      ) : null}
      {isAdmin && activeProjects.length > 0 ? (
        <div className="et-invite-projects">
          <span className="et-field__label">Hangi projeleri görsün?</span>
          <div className="et-chips">
            {activeProjects.map((p) => {
              const on = inviteProjects.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={"et-select-pill" + (on ? " is-on" : "")}
                  aria-pressed={on}
                  onClick={() =>
                    setInviteProjects((prev) => {
                      const next = new Set(prev);
                      if (on) next.delete(p.id);
                      else next.add(p.id);
                      return next;
                    })
                  }
                >
                  {on ? "✓ " : ""}
                  {p.name}
                </button>
              );
            })}
          </div>
          <span className="et-muted">
            Hiçbiri seçilmezse kişi ekibe katılır ama hiçbir projeyi görmez; sonra projenin menüsünden “Paylaş…” ile
            ekleyebilirsiniz.
          </span>
        </div>
      ) : (
        <p className="et-muted">Bir projeye kişi eklemek için kenar çubuğunda projenin menüsünden “Paylaş…”ı seçin.</p>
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

      <div className="et-row-actions et-ws-danger">
        {/* Tek kişilik ekipten ayrılmak ekibi silmek demek: o durumda yalnızca "Ekibi sil" görünür */}
        {(members.data?.length ?? 0) > 1 && (
          <button className="et-btn et-btn--ghost" onClick={() => setConfirm({ kind: "leave" })}>
            <span className="et-btn__icon">{logoutIcon}</span> Ekipten ayrıl
          </button>
        )}
        {isAdmin && (
          <button className="et-btn et-btn--ghost et-btn--danger-text" onClick={() => setConfirm({ kind: "delete" })}>
            <span className="et-btn__icon">{TrashIcon}</span> Ekibi sil
          </button>
        )}
      </div>

      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}
      {picking && (
        <IconPicker
          title="Ekip simgesi ve rengi"
          initialIcon={current.icon}
          initialColor={current.color}
          letter={current.name.slice(0, 1).toLocaleUpperCase("tr")}
          onClose={() => setPicking(false)}
          onSave={async (v) => {
            setPicking(false);
            const { error } = await supabase.from("workspaces").update(v).eq("id", current.id);
            if (error) return toast(errorText(error), "error");
            await refresh();
          }}
        />
      )}
      {renaming && (
        <PromptDialog
          title="Ekibin adı"
          initial={current.name}
          onClose={() => setRenaming(false)}
          onSubmit={rename}
        />
      )}
      {confirm?.kind === "remove" && (
        <ConfirmDialog
          title="Ekipten çıkarılsın mı?"
          message={
            <>
              <b>{confirm.member.display_name || confirm.member.email}</b> artık bu ekibin tahtalarını, notlarını ve
              görevlerini göremeyecek. Kendisine atanmış görevler atanmamış olarak kalır.
            </>
          }
          confirmLabel="Çıkar"
          onConfirm={() => removeMember(confirm.member)}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "leave" && (
        <ConfirmDialog
          title="Ekipten ayrılınsın mı?"
          message={
            <>
              <b>{current.name}</b> ekibinin tahtalarını, notlarını ve görevlerini artık göremeyeceksiniz. Geri dönmek
              için bir yöneticinin sizi yeniden davet etmesi gerekir.
            </>
          }
          confirmLabel="Ayrıl"
          onConfirm={leave}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "delete" && (
        <ConfirmDialog
          title="Ekip silinsin mi?"
          message={
            <>
              <b>{current.name}</b> ekibi ve içindeki <b>tüm projeler, tahtalar, notlar ve görevler</b> herkes için
              kalıcı olarak silinecek. Bu işlem geri alınamaz.
            </>
          }
          confirmLabel="Ekibi sil"
          onConfirm={deleteWorkspace}
          onClose={() => setConfirm(null)}
        />
      )}
    </section>
  );
}
