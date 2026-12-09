import { useEffect, useState } from "react";
import { Logo } from "../ui/Logo";

/**
 * Açılış ekranı. 8 saniyeden uzun sürerse (bağlantı takıldıysa) yeniden deneme ve
 * oturumu sıfırlama seçenekleri gösterir; kullanıcı hiçbir zaman boş ekranda kalmaz.
 */
export function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  const resetSession = async () => {
    // Bu cihazdaki oturumu ve uygulama önbelleğini temizle (veriler sunucuda durur)
    for (const k of Object.keys(localStorage)) if (k.startsWith("sb-")) localStorage.removeItem(k);
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
      const keys = (await caches?.keys()) ?? [];
      await Promise.all(keys.filter((k) => k !== "et-board-files-v1").map((k) => caches.delete(k)));
    } catch {
      /* isteğe bağlı */
    }
    location.replace("/");
  };

  return (
    <div className="et-splash">
      <Logo className="et-splash__logo" />
      {slow ? (
        <div className="et-splash__slow">
          <p>Açılış beklenenden uzun sürüyor.</p>
          <div className="et-row-actions">
            <button className="et-btn et-btn--primary" onClick={() => location.reload()}>
              Yeniden dene
            </button>
            <button className="et-btn" onClick={resetSession}>
              Oturumu sıfırla
            </button>
          </div>
          <p className="et-muted">
            Oturumu sıfırlarsanız bu cihazda yeniden giriş kodu ile girmeniz gerekir. Verileriniz silinmez.
          </p>
        </div>
      ) : (
        <p className="et-muted">Yükleniyor…</p>
      )}
    </div>
  );
}
