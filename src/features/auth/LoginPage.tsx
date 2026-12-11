import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { errorText, supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { AuthShell, AuthSteps, CodeInput, PasswordInput } from "./AuthShell";

type Mode = "login" | "signup" | "forgot" | "otp";
const LAST_EMAIL = "et.lastEmail";
const RESEND_WAIT = 60;

/**
 * Giriş: e-posta + şifre (oturum çıkış yapılana kadar açık kalır).
 * Kayıt ve "Şifremi unuttum": önce e-postaya giden 6 haneli kodla adres doğrulanır, sonra şifre
 * belirlenir (SetPasswordPage). Böylece kimse başkasının e-postasına önceden şifre koyamaz.
 * "Kodla giriş": şifresiz, yalnız e-posta koduyla (yedek yöntem).
 */
export function LoginPage() {
  const location = useLocation();
  const { setMustSetPassword } = useAuth();
  const remembered = localStorage.getItem(LAST_EMAIL) ?? "";
  const [mode, setMode] = useState<Mode>(location.pathname.startsWith("/kaydol") ? "signup" : "login");
  const [step, setStep] = useState<"form" | "code">("form");
  const [email, setEmail] = useState(remembered);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badLogin, setBadLogin] = useState(false);
  const [wait, setWait] = useState(0);
  const addr = email.trim().toLowerCase();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const go = (m: Mode) => {
    setMode(m);
    setStep("form");
    setCode("");
    setError(null);
    setBadLogin(false);
  };

  const remember = () => {
    try {
      localStorage.setItem(LAST_EMAIL, addr);
    } catch {
      /* gizli sekme */
    }
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBadLogin(false);
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: addr, password });
    setBusy(false);
    if (err) {
      setError(translate(err.message));
      setBadLogin(/invalid login credentials/i.test(err.message));
    } else remember();
  };

  const requestCode = async (m: Mode = mode) => {
    setError(null);
    if (!addr) return;
    setBusy(true);
    try {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: addr,
        options: {
          // Şifremi unuttum: yalnız var olan hesap
          shouldCreateUser: m !== "forgot",
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });
      if (otpErr) throw otpErr;
      setStep("code");
      setCode("");
      setWait(RESEND_WAIT);
    } catch (err) {
      setError(translate(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (e: React.FormEvent) => {
    e.preventDefault();
    void requestCode();
  };

  const verify = async (token: string) => {
    if (busy || token.length < 6) return;
    setError(null);
    setBusy(true);
    // Doğrulama oturumu açmadan önce işaretle: Gate şifre ekranını göstersin
    if (mode !== "otp") setMustSetPassword(true);
    const { error: vErr } = await supabase.auth.verifyOtp({ email: addr, token: token.trim(), type: "email" });
    setBusy(false);
    if (vErr) {
      if (mode !== "otp") setMustSetPassword(false);
      setError(translate(vErr.message));
      setCode("");
    } else remember();
  };

  const isTab = mode === "login" || mode === "signup";

  return (
    <AuthShell>
      {isTab && step === "form" && (
        <div className="au-seg" role="tablist">
          <span className={"au-seg__pill" + (mode === "signup" ? " is-right" : "")} aria-hidden />
          <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => go("login")}>
            Giriş yap
          </button>
          <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => go("signup")}>
            Kaydol
          </button>
        </div>
      )}

      {step === "code" ? (
        <form
          className="au-form au-anim"
          key="code"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
        >
          {mode !== "otp" && <AuthSteps active={2} />}
          <div className="au-mail-icon" aria-hidden>
            ✉️
          </div>
          <h1 className="au-title">E-postanı kontrol et</h1>
          <p className="au-sub">
            <b>{addr}</b> adresine 6 haneli bir kod gönderdik.
          </p>
          <CodeInput value={code} onChange={setCode} onComplete={(v) => void verify(v)} disabled={busy} />
          {error && <p className="au-error">{error}</p>}
          <button className="au-btn" disabled={busy || code.length < 6}>
            {busy ? "Kontrol ediliyor…" : mode === "otp" ? "Giriş yap" : "Doğrula ve devam et"}
          </button>
          <p className="au-hint">Gelmedi mi? Spam / Gereksiz klasörüne de bak.</p>
          <div className="au-row">
            <button type="button" className="au-link" onClick={() => go(mode)}>
              ← E-postayı değiştir
            </button>
            <button type="button" className="au-link" disabled={wait > 0 || busy} onClick={() => void requestCode()}>
              {wait > 0 ? `Tekrar gönder (${wait})` : "Kodu tekrar gönder"}
            </button>
          </div>
        </form>
      ) : mode === "login" ? (
        <form className="au-form au-anim" key="login" onSubmit={login}>
          <h1 className="au-title">{remembered ? "Tekrar hoş geldin 👋" : "Hoş geldin 👋"}</h1>
          <p className="au-sub">E-posta ve şifrenle gir. Çıkış yapana kadar oturumun açık kalır.</p>
          <label className="au-field">
            <span>E-posta</span>
            <input
              className="au-input"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus={!remembered}
              placeholder="ornek@eposta.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="au-field">
            <span className="au-field__row">
              Şifre
              <button type="button" className="au-link au-link--small" onClick={() => go("forgot")}>
                Şifremi unuttum
              </button>
            </span>
            <PasswordInput
              autoComplete="current-password"
              autoFocus={!!remembered}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <div className="au-error">
              {error}
              {badLogin && (
                <button type="button" className="au-link au-link--strong" onClick={() => go("otp")}>
                  Şifresiz, e-posta koduyla gir →
                </button>
              )}
            </div>
          )}
          <button className="au-btn" disabled={busy}>
            {busy ? "Giriş yapılıyor…" : "Giriş yap"}
          </button>
          <div className="au-or">
            <span>ya da</span>
          </div>
          <button type="button" className="au-btn au-btn--soft" onClick={() => go("otp")}>
            ✉️ E-postama kod gönder
          </button>
          <p className="au-foot">
            Hesabın yok mu?{" "}
            <button type="button" className="au-link au-link--strong" onClick={() => go("signup")}>
              Ücretsiz kaydol
            </button>
          </p>
        </form>
      ) : (
        <form className="au-form au-anim" key={mode} onSubmit={sendCode}>
          {mode !== "otp" && <AuthSteps active={1} />}
          <h1 className="au-title">
            {mode === "signup" ? "Hesabını oluştur" : mode === "forgot" ? "Şifreni sıfırla" : "Kodla giriş"}
          </h1>
          <p className="au-sub">
            {mode === "signup"
              ? "Ücretsiz, 1 dakika sürer. E-postana gelen kodu yazıp şifreni belirleyeceksin."
              : mode === "forgot"
                ? "E-postana bir kod göndereceğiz. Kodu yazınca yeni şifreni belirleyebilirsin."
                : "Şifre gerekmez: e-postana gelen 6 haneli kodla gir."}
          </p>
          <label className="au-field">
            <span>E-posta</span>
            <input
              className="au-input"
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
          {error && <p className="au-error">{error}</p>}
          <button className="au-btn" disabled={busy}>
            {busy ? "Gönderiliyor…" : mode === "signup" ? "Devam et" : "Kod gönder"}
          </button>
          {mode === "signup" ? (
            <>
              <ul className="au-perks">
                <li>Kredi kartı gerekmez</li>
                <li>Telefon, tablet ve bilgisayarda çalışır</li>
                <li>Ekibini sonra davet edebilirsin</li>
              </ul>
              <p className="au-foot">
                Zaten hesabın var mı?{" "}
                <button type="button" className="au-link au-link--strong" onClick={() => go("login")}>
                  Giriş yap
                </button>
              </p>
            </>
          ) : (
            <p className="au-foot">
              <button type="button" className="au-link au-link--strong" onClick={() => go("login")}>
                ← Şifreyle girişe dön
              </button>
            </p>
          )}
        </form>
      )}
    </AuthShell>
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
