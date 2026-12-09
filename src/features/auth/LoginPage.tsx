import { Link } from "react-router-dom";
import { Logo } from "../../ui/Logo";
import { useState } from "react";
import { errorText, supabase } from "../../lib/supabase";

/**
 * E-posta ile giriş ve kayıt: e-postaya 6 haneli kod + bağlantı gider. Hesabı olmayan kişi için
 * hesap otomatik açılır (kendi ekibiyle; davet edilmişse davet eden ekibe katılır).
 * iPhone/iPad ana ekran uygulamasında bağlantı Safari'de açılacağı için kod kutusu her zaman gösterilir.
 */
export function LoginPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const addr = email.trim().toLowerCase();
    if (!addr) return;
    setBusy(true);
    try {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: addr,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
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
    const { error: vErr } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    setBusy(false);
    if (vErr) setError(translate(vErr.message));
  };

  return (
    <div className="et-auth">
      <div className="et-auth__card">
        <h1 className="et-auth__title">
          <Link to="/" className="et-auth__home" aria-label="Ana sayfa">
            <Logo className="et-auth__wordmark" />
          </Link>
        </h1>
        {step === "email" ? (
          <form onSubmit={sendCode}>
            <p className="et-auth__text">
              E-posta adresinizi yazın, size bir giriş kodu gönderelim. Hesabınız yoksa otomatik açılır, şifre
              gerekmez.
            </p>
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
            {error && <p className="et-auth__error">{error}</p>}
            <button className="et-btn et-btn--primary et-btn--block" disabled={busy}>
              {busy ? "Gönderiliyor…" : "Giriş yap / Kaydol"}
            </button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <p className="et-auth__text">
              <b>{email}</b> adresine bir e-posta gönderdik. İçindeki kodu yazın ya da bu cihazda
              e-postadaki <b>Giriş yap</b> bağlantısına dokunun.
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
              {busy ? "Kontrol ediliyor…" : "Giriş yap"}
            </button>
            <button
              type="button"
              className="et-btn et-btn--ghost et-btn--block"
              onClick={() => {
                setStep("email");
                setCode("");
                setError(null);
              }}
            >
              Farklı e-posta kullan
            </button>
          </form>
        )}
        <Link to="/" className="et-auth__back">
          ← Ana sayfaya dön
        </Link>
      </div>
    </div>
  );
}

function translate(msg: string): string {
  if (/rate limit|too many/i.test(msg))
    return "Çok sık deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.";
  if (/email.*invalid|invalid.*email/i.test(msg)) return "E-posta adresi geçersiz.";
  if (/expired|invalid|otp/i.test(msg)) return "Kod hatalı veya süresi dolmuş.";
  if (/sending|smtp|mail/i.test(msg)) return "E-posta gönderilemedi. Biraz sonra tekrar deneyin.";
  if (/security purposes/i.test(msg)) return "Yeni kod istemeden önce biraz bekleyin.";
  return msg;
}
