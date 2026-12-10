import { useState } from "react";
import { Logo } from "../../ui/Logo";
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
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) return setError("Şifre en az 8 karakter olmalı.");
    if (pw !== pw2) return setError("Şifreler aynı değil.");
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
    <div className="et-auth">
      <div className="et-auth__card">
        <h1 className="et-auth__title">
          <Logo className="et-auth__wordmark" />
        </h1>
        <h2 className="et-auth__heading">Şifreni belirle</h2>
        <p className="et-auth__text">
          <b>{profile?.email}</b> doğrulandı. Bundan sonra e-posta ve bu şifreyle gireceksin; çıkış yapana kadar
          oturumun açık kalır.
        </p>
        <form onSubmit={save}>
          {/* Parola yöneticisi (iCloud Anahtar Zinciri vb.) hangi hesaba kaydedeceğini bilsin */}
          <input type="email" autoComplete="username" value={profile?.email ?? ""} readOnly hidden />
          {askName && (
            <label className="et-field">
              <span className="et-field__label">Adın</span>
              <input
                className="et-input"
                autoComplete="name"
                placeholder="Ad Soyad"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </label>
          )}
          <label className="et-field">
            <span className="et-field__label">Yeni şifre</span>
            <input
              className="et-input"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoFocus={!askName}
              required
            />
          </label>
          <label className="et-field">
            <span className="et-field__label">Yeni şifre (tekrar)</span>
            <input
              className="et-input"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              required
            />
          </label>
          <label className="et-auth__show">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Şifreyi göster
          </label>
          {error && <p className="et-auth__error">{error}</p>}
          <button className="et-btn et-btn--primary et-btn--block" disabled={busy}>
            {busy ? "Kaydediliyor…" : "Kaydet ve devam et"}
          </button>
          <button type="button" className="et-btn et-btn--ghost et-btn--block" onClick={() => setMustSetPassword(false)}>
            Şimdilik geç
          </button>
        </form>
      </div>
    </div>
  );
}
