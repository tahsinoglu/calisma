import { Logo } from "../../ui/Logo";
import { useState } from "react";
import { errorText, supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";

/**
 * E-posta ile giriş: önce davetli mi diye bakılır, sonra e-postaya 6 haneli kod + bağlantı gider.
 * iPhone/iPad ana ekran uygulamasında bağlantı Safari'de açılacağı için kod kutusu her zaman gösterilir.
 */
export function LoginPage() {
  const { session, member } = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Giriş yapmış ama ekipte olmayan kullanıcı
  if (session && !member) {
    return (
      <div className="et-auth">
        <div className="et-auth__card">
          <h1 className="et-auth__title">Davetiniz yok</h1>
          <p className="et-auth__text">
            <b>{session.user.email}</b> adresi ekibe eklenmemiş. Ekip yöneticisinden sizi davet etmesini
            isteyin, sonra tekrar giriş yapın.
          </p>
          <button className="et-btn" onClick={() => supabase.auth.signOut()}>
            Çıkış yap
          </button>
        </div>
      </div>
    );
  }

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const addr = email.trim().toLowerCase();
    if (!addr) return;
    setBusy(true);
    try {
      const { data: allowed, error: rpcErr } = await supabase.rpc("can_sign_in", { p_email: addr });
      if (rpcErr) throw rpcErr;
      if (!allowed) {
        setError("Bu e-posta ekibe davet edilmemiş. Yöneticiden davet isteyin.");
        return;
      }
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
          <Logo className="et-auth__wordmark" />
        </h1>
        {step === "email" ? (
          <form onSubmit={sendCode}>
            <p className="et-auth__text">E-posta adresinizi yazın, size bir giriş kodu gönderelim.</p>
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
              {busy ? "Gönderiliyor…" : "Giriş kodu gönder"}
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
