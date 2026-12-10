import { useState } from "react";
import { useAuth } from "../../lib/auth";
import { errorText, supabase } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { translate } from "../auth/LoginPage";

/** Şifre belirleme / değiştirme. Kodla kaydolmuş eski hesaplar da buradan şifre koyabilir. */
export function PasswordCard() {
  const { profile } = useAuth();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return toast("Şifre en az 8 karakter olmalı.", "error");
    if (pw !== pw2) return toast("Şifreler aynı değil.", "error");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast(translate(errorText(error)), "error");
    setPw("");
    setPw2("");
    toast("Şifren kaydedildi. Artık e-posta ve şifreyle girebilirsin.");
  };

  return (
    <section className="et-card">
      <h2 className="et-card__title">Şifre</h2>
      <form className="et-pw-form" onSubmit={save}>
        <input type="email" autoComplete="username" value={profile?.email ?? ""} readOnly hidden />
        <label className="et-field">
          <span className="et-field__label">Yeni şifre</span>
          <input
            className="et-input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </label>
        <label className="et-field">
          <span className="et-field__label">Yeni şifre (tekrar)</span>
          <input
            className="et-input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
          />
        </label>
        <button className="et-btn" disabled={busy || !pw || !pw2}>
          {busy ? "Kaydediliyor…" : "Şifreyi kaydet"}
        </button>
      </form>
      <p className="et-muted">En az 8 karakter. Şifreni unutursan giriş ekranındaki “Şifremi unuttum” ile yenileyebilirsin.</p>
    </section>
  );
}
