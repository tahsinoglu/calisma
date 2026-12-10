import { useEffect, useState } from "react";
import { disablePush, enablePush, getPushState, isIOS, pushErrorText, refreshPushSubscription, type PushState } from "../../lib/push";
import { useUpdateSettings, useUserSettings, type UserSettings } from "../../lib/settings";
import { errorText, supabase } from "../../lib/supabase";
import { toast } from "../../ui/toast";

const SHARE_ICON = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);

/** iPhone/iPad'de bildirim için önce ana ekrana ekleme rehberi */
function IosGuide() {
  return (
    <div className="et-guide">
      <p>
        iPhone ve iPad'de bildirimler yalnızca <b>ana ekrana eklenmiş</b> uygulamada çalışır (iOS 16.4 ve sonrası).
      </p>
      <ol className="et-guide__steps">
        <li>
          Bu sayfayı <b>Safari</b>'de açın (başka tarayıcıda “Ana Ekrana Ekle” bulunmayabilir).
        </li>
        <li>
          Alttaki (iPad'de üstteki) <b>Paylaş</b> düğmesine dokunun <span className="et-guide__icon">{SHARE_ICON}</span>
        </li>
        <li>
          Listeyi kaydırıp <b>Ana Ekrana Ekle</b>'yi seçin, sağ üstten <b>Ekle</b>'ye dokunun.
        </li>
        <li>
          Ana ekrandaki <b>musved</b> simgesiyle uygulamayı açın ve e-posta ile şifrenizle giriş yapın.
        </li>
        <li>
          <b>Ayarlar → Bildirimler</b>'e gelip <b>Bildirimleri aç</b>'a dokunun ve izin verin.
        </li>
      </ol>
    </div>
  );
}

export function NotificationsCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const settings = useUserSettings();
  const update = useUpdateSettings();

  useEffect(() => {
    getPushState().then(setState);
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (state === "on") {
        setState(await disablePush());
        toast("Bu cihazda bildirimler kapatıldı");
      } else {
        const next = await enablePush();
        setState(next);
        if (next === "on") toast("Bildirimler açıldı");
        else if (next === "denied") toast("Bildirim izni verilmedi", "warning");
      }
    } catch (err) {
      toast("Bildirimler açılamadı. " + pushErrorText(err), "error", 12000);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    // Sunucudaki kayıt silinmiş olabilir (ör. tarayıcı verisi temizlendi): önce yeniden kaydet
    try {
      await refreshPushSubscription();
    } catch (err) {
      return toast(pushErrorText(err), "error", 12000);
    }
    const { error } = await supabase.rpc("send_test_notification");
    if (error) toast(errorText(error), "error");
    else toast("Deneme bildirimi gönderildi, birkaç saniye içinde gelmeli");
  };

  const pref = (key: keyof UserSettings, label: string, hint: string) => (
    <label className="et-switch-row">
      <span className="et-list__main">
        <span>{label}</span>
        <span className="et-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        className="et-switch"
        checked={settings.data?.[key] ?? true}
        onChange={(e) => update.mutate({ [key]: e.target.checked }, { onError: (err) => toast(errorText(err), "error") })}
      />
    </label>
  );

  return (
    <section className="et-card" id="bildirimler">
      <h2 className="et-card__title">Bildirimler</h2>

      {state === "ios-install" && <IosGuide />}
      {state === "unsupported" && (
        <p className="et-muted">
          Bu tarayıcı bildirimleri desteklemiyor.{" "}
          {isIOS() ? "iPhone/iPad'de iOS 16.4 veya sonrası gerekir." : "Chrome, Edge, Firefox veya Safari'nin güncel sürümünü deneyin."}
        </p>
      )}
      {state === "denied" && (
        <p className="et-muted">
          Bildirim izni bu cihazda engellenmiş. {isIOS() ? "iPhone Ayarlar → Bildirimler → musved" : "Tarayıcının site ayarlarından"}{" "}
          izni açıp sayfayı yenileyin.
        </p>
      )}
      {(state === "on" || state === "off") && (
        <div className="et-switch-row">
          <span className="et-list__main">
            <span>Bu cihazda bildirimler</span>
            <span className="et-muted">
              {state === "on" ? "Açık. Her cihazı ayrı ayrı açmanız gerekir." : "Kapalı. Açmak için düğmeye dokunun."}
            </span>
          </span>
          <span className="et-row-actions">
            {state === "on" && (
              <button className="et-btn et-btn--sm" onClick={test}>
                Deneme gönder
              </button>
            )}
            <button className={"et-btn et-btn--sm" + (state === "on" ? "" : " et-btn--primary")} disabled={busy} onClick={toggle}>
              {state === "on" ? "Kapat" : "Bildirimleri aç"}
            </button>
          </span>
        </div>
      )}

      <div className="et-card__sub">Ne zaman bildirim gelsin</div>
      {pref("notify_assign", "Bana görev atanınca", "Başkası size bir görev atadığında.")}
      {pref("notify_remind", "Hatırlatma zamanı gelince", "Görevde seçtiğiniz hatırlatma saatinde.")}
      {pref("notify_morning", "Sabah özeti (08:30)", "Bugün son tarihi olan ve gecikmiş görevleriniz.")}
    </section>
  );
}
