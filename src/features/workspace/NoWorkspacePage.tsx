import { useState } from "react";
import { errorText, supabase } from "../../lib/supabase";
import { Logo } from "../../ui/Logo";

/** Hiçbir ekipte olmayan kişi (ör. tüm ekiplerden ayrılmış): yeni ekip kur. */
export function NoWorkspacePage({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("Ekibim");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { error: err } = await supabase.rpc("create_workspace", { p_name: name.trim() });
    setBusy(false);
    if (err) return setError(errorText(err));
    onCreated();
  };

  return (
    <div className="et-auth">
      <div className="et-auth__card">
        <h1 className="et-auth__title">
          <Logo className="et-auth__wordmark" />
        </h1>
        <form onSubmit={create}>
          <p className="et-auth__text">
            Şu an hiçbir ekipte değilsiniz. Yeni bir ekip kurun ya da bir ekip yöneticisinden sizi davet etmesini
            isteyin.
          </p>
          <input
            className="et-input"
            autoFocus
            maxLength={60}
            placeholder="Ekip adı"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {error && <p className="et-auth__error">{error}</p>}
          <button className="et-btn et-btn--primary et-btn--block" disabled={busy || !name.trim()}>
            {busy ? "Oluşturuluyor…" : "Ekip oluştur"}
          </button>
          <button type="button" className="et-btn et-btn--ghost et-btn--block" onClick={() => supabase.auth.signOut()}>
            Çıkış yap
          </button>
        </form>
      </div>
    </div>
  );
}
