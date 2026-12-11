import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../ui/Logo";
import "./auth.css";

/** Giriş, kayıt ve şifre ekranlarının ortak çerçevesi: geniş ekranda solda tanıtım paneli, sağda form. */
export function AuthShell({ children, home = true }: { children: ReactNode; home?: boolean }) {
  return (
    <div className="au">
      <aside className="au-brand" aria-hidden>
        <div className="au-brand__glow" />
        <Logo className="au-brand__logo" />
        <div className="au-brand__board">
          <div className="au-shot">
            <span className="au-shot__bar" />
            <span className="au-shot__line" />
            <span className="au-shot__line au-shot__line--short" />
          </div>
          <div className="au-sticky">Buton rengi daha koyu olsun</div>
          <div className="au-task">
            <span className="au-task__check">✓</span> Giriş ekranını sadeleştir
          </div>
          <svg className="au-scribble" viewBox="0 0 120 60" fill="none">
            <path d="M6 44C30 8 60 6 82 26c10 9 20 14 32 4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M104 22l10 8-12 4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="au-brand__title">
          Fikirleri birlikte çiz,
          <br />
          işleri birlikte bitir.
        </h2>
        <ul className="au-brand__list">
          <li>
            <span>🖼️</span> Ekran görüntüsünü yapıştır, altına notunu yaz
          </li>
          <li>
            <span>✅</span> Tahtadan tek dokunuşla görev çıkar
          </li>
          <li>
            <span>🔔</span> Hatırlatmalar telefonuna gelsin
          </li>
        </ul>
      </aside>

      <main className="au-main">
        <div className="au-main__bg" aria-hidden />
        <header className="au-top">
          <Link to="/" className="au-top__logo" aria-label="Ana sayfa">
            <Logo />
          </Link>
        </header>
        <div className="au-panel">{children}</div>
        {home && (
          <Link to="/" className="au-back">
            ← Ana sayfaya dön
          </Link>
        )}
      </main>
    </div>
  );
}

/** Kayıt adımları: E-posta → Kod → Şifre */
export function AuthSteps({ active }: { active: 1 | 2 | 3 }) {
  const items = ["E-posta", "Kod", "Şifre"];
  return (
    <ol className="au-steps" aria-label={`Adım ${active} / 3`}>
      {items.map((t, i) => (
        <li key={t} className={i + 1 < active ? "is-done" : i + 1 === active ? "is-active" : ""}>
          <span className="au-steps__dot">{i + 1 < active ? "✓" : i + 1}</span>
          <span className="au-steps__label">{t}</span>
        </li>
      ))}
    </ol>
  );
}

/** 6 haneli kod kutuları. Tek bir gerçek input üstte (iOS "koddan doldur" ve yapıştırma çalışır). */
export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className={"au-code" + (focused ? " is-focused" : "")} onClick={() => ref.current?.focus()}>
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={"au-code__box" + (value[i] ? " is-filled" : "") + (i === Math.min(value.length, 5) ? " is-current" : "")}
        >
          {value[i] ?? ""}
        </span>
      ))}
      <input
        ref={ref}
        className="au-code__input"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="6 haneli kod"
        maxLength={6}
        value={value}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
          onChange(v);
          if (v.length === 6) onComplete?.(v);
        }}
      />
    </div>
  );
}

/** Şifre alanı + göster/gizle düğmesi */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="au-pw">
      <input {...props} className="au-input" type={show ? "text" : "password"} />
      <button
        type="button"
        className="au-pw__eye"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}
        tabIndex={-1}
      >
        {show ? (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 8.5 4.5 9.5 7a13 13 0 01-3 4.1M6.5 6.6C4.4 8 3 10.2 2.5 12c1 2.5 4.5 7 9.5 7 1.6 0 3-.4 4.3-1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7s-8.5-4.5-9.5-7z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
