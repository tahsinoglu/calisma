import { Link, useLocation } from "react-router-dom";
import { Logo } from "../../ui/Logo";
import { useState } from "react";
import { errorText, supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";

type Mode = "login" | "signup" | "forgot" | "otp";

/**
 * Giriş: e-posta + şifre (oturum çıkış yapılana kadar açık kalır).
 * Kayıt ve "Şifremi unuttum": önce e-postaya giden 6 haneli kodla adres doğrulanır, sonra şifre
 * belirlenir. Böylece kimse başkasının e-postasına önceden şifre koyamaz.
 * "Kodla giriş": şifresiz, yalnız e-posta koduyla (eski yöntem, yedek olarak).
 */
export function LoginPage() {
  const location = useLocation();
  const { setMustSetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>(location.pathname.startsWith("/kaydol") ? "signup" : "login");
  const [step, setStep] = useState<"form" | "code">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addr = email.trim().toLowerCase();

  const go = (m: Mode) => {
    setMode(m);
    setStep("form");
    setCode("");
    setError(null);
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: addr, password });
    setBusy(false);
    if (err) setError(translate(err.message));
  };

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!addr) return;
    setBusy(true);
    try {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: addr,
        options: {
          // Şifremi unuttum: yalnız var olan hesap
          shouldCreateUser: mode !== "forgot",
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });
      if (otpErr) throw otpErr;
      setStep("code");
    } catch (err) {
      setError(translate(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    // Doğrulama oturumu açmadan önce işaretle: Gate şifre ekranını göstersin
    if (mode !== "otp") setMustSetPassword(true);
    const { error: vErr } = await supabase.auth.verifyOtp({ email: addr, token: code.trim(), type: "email" });
    setBusy(false);
    if (vErr) {
      if (mode !== "otp") setMustSetPassword(false);
      setError(translate(vErr.message));
    }
  };

  const titles: Record<Mode, string> = {
    login: "Giriş yap",
    signup: "Hesap oluştur",
    forgot: "Şifreni sıfırla",
    otp: "Kodla giriş",
  };

  return (
    <div className="et-auth">
      <div className="et-auth__card">
        <h1 className="et-auth__title">
          <Link to="/" className="et-auth__home" aria-label="Ana sayfa">
            <Logo className="et-auth__wordmark" />
          </Link>
        </h1>
        <h2 className="et-auth__heading">{titles[mode]}</h2>

        {step === "code" ? (
          <form onSubmit={verify}>
            <p className="et-auth__text">
              <b>{addr}</b> adresine 6 haneli bir kod gönderdik. Kodu buraya yazın.
            </p>
            <input
              className="et-input et-input--code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="••••••"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            {error && <p className="et-auth__error">{error}</p>}
            <button className="et-btn et-btn--primary et-btn--block" disabled={busy || code.length < 6}>
              {busy ? "Kontrol ediliyor…" : mode === "otp" ? "Giriş yap" : "Doğrula ve devam et"}
            </button>
            <button type="button" className="et-btn et-btn--ghost et-btn--block" onClick={() => go(mode)}>
              Farklı e-posta kullan
            </button>
          </form>
        ) : mode === "login" ? (
          <form onSubmit={login}>
            <label className="et-field">
              <span className="et-field__label">E-posta</span>
              <input
                className="et-input"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoFocus
                placeholder="ornek@eposta.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="et-field">
              <span className="et-field__label">Şifre</span>
              <input
                className="et-input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            {error && <p className="et-auth__error">{error}</p>}
            <button className="et-btn et-btn--primary et-btn--block" disabled={busy}>
              {busy ? "Giriş yapılıyor…" : "Giriş yap"}
            </button>
            <div className="et-auth__links">
              <button type="button" className="et-link" onClick={() => go("forgot")}>
                Şifremi unuttum
              </button>
              <button type="button" className="et-link" onClick={() => go("otp")}>
                E-posta koduyla gir
              </button>
            </div>
            <p className="et-auth__switch">
              Hesabın yok mu?{" "}
              <button type="button" className="et-link et-link--strong" onClick={() => go("signup")}>
                Kaydol
              </button>
            </p>
          </form>
        ) : (
          <form onSubmit={sendCode}>
            <p className="et-auth__text">
              {mode === "signup"
                ? "E-posta adresini doğrulamak için bir kod göndereceğiz. Ardından şifreni belirleyeceksin."
                : mode === "forgot"
                  ? "E-postana bir kod göndereceğiz. Kodu yazınca yeni şifreni belirleyebilirsin."
                  : "E-postana bir giriş kodu göndereceğiz."}
            </p>
            <label className="et-field">
              <span className="et-field__label">E-posta</span>
              <input
                className="et-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                placeholder="ornek@eposta.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            {error && <p className="et-auth__error">{error}</p>}
            <button className="et-btn et-btn--primary et-btn--block" disabled={busy}>
              {busy ? "Gönderiliyor…" : "Kod gönder"}
            </button>
            <p className="et-auth__switch">
              {mode === "signup" ? "Zaten hesabın var mı? " : ""}
              <button type="button" className="et-link et-link--strong" onClick={() => go("login")}>
                {mode === "signup" ? "Giriş yap" : "← Şifreyle girişe dön"}
              </button>
            </p>
          </form>
        )}
        <Link to="/" className="et-auth__back">
          ← Ana sayfaya dön
        </Link>
      </div>
    </div>
  );
}

export function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg))
    return "E-posta ya da şifre hatalı. Daha önce kodla giriş yaptıysan önce “Şifremi unuttum” ile bir şifre belirle.";
  if (/email not confirmed/i.test(msg)) return "E-posta adresi henüz doğrulanmamış. “Kaydol” ile kod isteyin.";
  if (/signups not allowed|user not found/i.test(msg)) return "Bu e-postayla kayıtlı hesap bulunamadı.";
  if (/rate limit|too many/i.test(msg)) return "Çok sık deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.";
  if (/email.*invalid|invalid.*email/i.test(msg)) return "E-posta adresi geçersiz.";
  if (/expired|invalid|otp/i.test(msg)) return "Kod hatalı veya süresi dolmuş.";
  if (/sending|smtp|mail/i.test(msg)) return "E-posta gönderilemedi. Biraz sonra tekrar deneyin.";
  if (/security purposes/i.test(msg)) return "Yeni kod istemeden önce biraz bekleyin.";
  if (/should be different/i.test(msg)) return "Yeni şifre eskisinden farklı olmalı.";
  if (/password.*(at least|short|characters)/i.test(msg)) return "Şifre en az 8 karakter olmalı.";
  if (/weak|pwned/i.test(msg)) return "Bu şifre çok zayıf, başka bir şifre seçin.";
  return msg;
}
