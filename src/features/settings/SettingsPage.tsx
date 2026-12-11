import { NotificationsCard } from "./NotificationsCard";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "../../app/PageHeader";
import { useAuth } from "../../lib/auth";
import { qk } from "../../lib/queries";
import { errorText, supabase } from "../../lib/supabase";
import { useMember, useWorkspace } from "../../lib/workspace";
import { WorkspaceAvatar } from "../../ui/EntityIcon";
import { checkIcon } from "../../ui/icons";
import { WorkspaceCard } from "../workspace/WorkspaceCard";
import { useUpdateSettings, useUserSettings } from "../../lib/settings";
import { toast } from "../../ui/toast";
import { PasswordCard } from "./PasswordCard";
import { useTheme, type ThemePref } from "../../lib/theme";
import { Segmented } from "../../ui/Segmented";

export function SettingsPage() {
  const me = useMember();
  const { refreshProfile } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState(me.display_name);
  const settings = useUserSettings();
  const updateSettings = useUpdateSettings();
  const { pref, setPref } = useTheme();

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || v === me.display_name) return;
    const { error } = await supabase.from("profiles").update({ display_name: v }).eq("user_id", me.user_id);
    if (error) return toast(errorText(error), "error");
    await refreshProfile();
    qc.invalidateQueries({ queryKey: qk.members });
    toast("Adınız kaydedildi");
  };

  return (
    <div className="et-page">
      <PageHeader title="Hesap" />
      <div className="et-page__body et-settings">
        <TeamSwitchCard />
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
          <h2 className="et-card__title">Görünüm</h2>
          <Segmented<ThemePref>
            label="Tema"
            value={pref}
            onChange={setPref}
            options={[
              { value: "light", label: "Açık" },
              { value: "dark", label: "Koyu" },
              { value: "system", label: "Sistem" },
            ]}
          />
          <p className="et-muted">“Sistem” seçilirse cihazın açık/koyu ayarını izler. Seçim bu cihazda saklanır.</p>
        </section>

        <PasswordCard />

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

        <WorkspaceCard />

        <section className="et-card et-card--plain">
          <button className="et-btn et-btn--block et-btn--danger-text" onClick={() => supabase.auth.signOut()}>
            Çıkış yap
          </button>
          <p className="et-muted et-center">Çıkış yapana kadar bu cihazda oturumun açık kalır.</p>
        </section>
      </div>

    </div>
  );
}

/** Ekipler arasında tek dokunuşla geçiş (telefonda alt çubuktaki "Hesap" sekmesinin başı) */
function TeamSwitchCard() {
  const { list, current, select } = useWorkspace();
  return (
    <section className="et-card">
      <h2 className="et-card__title">Ekip</h2>
      <div className="et-team-list" role="radiogroup" aria-label="Çalıştığın ekip">
        {list.map((w) => {
          const on = w.id === current.id;
          return (
            <button
              key={w.id}
              role="radio"
              aria-checked={on}
              className={"et-team-row" + (on ? " is-on" : "")}
              onClick={() => {
                if (on) return;
                select(w.id);
                toast(`Ekip değişti: ${w.name}`);
              }}
            >
              <WorkspaceAvatar ws={w} className="et-team-row__avatar" />
              <span className="et-team-row__name">{w.name}</span>
              <span className="et-team-row__role">{w.role === "admin" ? "Yönetici" : "Üye"}</span>
              {on && <span className="et-team-row__check">{checkIcon}</span>}
            </button>
          );
        })}
      </div>
      {list.length === 1 && (
        <p className="et-muted et-team-hint">Başka bir ekibe katılmak için o ekibin yöneticisinden davet iste.</p>
      )}
    </section>
  );
}
