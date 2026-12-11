import { useState } from "react";
import { AuthShell, AuthSteps, PasswordInput } from "./AuthShell";
import { useAuth } from "../../lib/auth";
import { errorText, supabase } from "../../lib/supabase";
import { translate } from "./LoginPage";

/** Kayıttan ya da "Şifremi unuttum"dan sonra: ad ve şifre belirleme. */
export function SetPasswordPage() {
  const { profile, refreshProfile, setMustSetPassword } = useAuth();
  const emailPrefix = profile?.email.split("@")[0] ?? "";
  // Kayıtta ad, e-postanın baş kısmıdır; gerçek adı soralım
  const askName = !profile?.display_name || profile.display_name === emailPrefix;
  const [name, setName] = useState(askName ? "" : profile?.display_name ?? "");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) return setError("Şifre en az 8 karakter olmalı.");
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: pw });
      if (err) throw err;
      if (askName && name.trim() && profile) {
        await supabase.from("profiles").update({ display_name: name.trim() }).eq("user_id", profile.user_id);
        await refreshProfile();
      }
      setMustSetPassword(false);
    } catch (err) {
      setError(translate(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell home={false}>
      <form className="au-form au-anim" onSubmit={save}>
        <AuthSteps active={3} />
        <h1 className="au-title">{askName ? "Son adım 🎉" : "Yeni şifreni belirle"}</h1>
        <p className="au-sub">
          <b>{profile?.email}</b> doğrulandı. Bundan sonra e-posta ve bu şifreyle gireceksin; çıkış yapana kadar
          oturumun açık kalır.
        </p>
        {/* Parola yöneticisi (iCloud Anahtar Zinciri vb.) hangi hesaba kaydedeceğini bilsin */}
        <input type="email" autoComplete="username" value={profile?.email ?? ""} readOnly hidden />
        {askName && (
          <label className="au-field">
            <span>Adın</span>
            <input
              className="au-input"
              autoComplete="name"
              placeholder="Ad Soyad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>
        )}
        <label className="au-field">
          <span>Şifre</span>
          <PasswordInput
            autoComplete="new-password"
            minLength={8}
            placeholder="En az 8 karakter"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus={!askName}
            required
          />
        </label>
        <div className="au-meter" aria-hidden>
          <span style={{ width: `${Math.min(100, (pw.length / 12) * 100)}%` }} className={pw.length >= 8 ? "is-ok" : ""} />
        </div>
        {error && <p className="au-error">{error}</p>}
        <button className="au-btn" disabled={busy}>
          {busy ? "Kaydediliyor…" : askName ? "Başla" : "Kaydet ve devam et"}
        </button>
        <p className="au-foot">
          <button type="button" className="au-link" onClick={() => setMustSetPassword(false)}>
            Şimdilik geç
          </button>
        </p>
      </form>
    </AuthShell>
  );
}
