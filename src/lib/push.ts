// Web push: bu cihazı bildirimlere abone etme / aboneliği kaldırma.
import { supabase } from "./supabase";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // iPadOS 13+ kendini Mac olarak tanıtır
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Ana ekrandan (uygulama olarak) mı açıldı */
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const pushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID_PUBLIC_KEY;

export type PushState =
  | "unsupported" // tarayıcı desteklemiyor
  | "ios-install" // iPhone/iPad: önce ana ekrana eklenmeli
  | "denied" // kullanıcı engellemiş
  | "off"
  | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Etkin service worker kaydı: yoksa kaydeder ve etkinleşmesini bekler (en çok 15 sn). */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js");
  const timeout = new Promise<never>((_, rej) =>
    setTimeout(() => rej(new Error("no active service worker")), 15000),
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

/** Bildirim hatasını anlaşılır Türkçe metne çevirir (tarayıcıya göre ipucuyla). */
export function pushErrorText(err: unknown): string {
  const e = err as { name?: string; message?: string };
  const msg = `${e?.name ?? ""} ${e?.message ?? String(err)}`;
  const brave = !!(navigator as Navigator & { brave?: unknown }).brave;
  if (/no active service worker/i.test(msg))
    return "Uygulama arka planda henüz hazır değil. Sayfayı yenileyip tekrar deneyin.";
  if (/NotAllowedError|permission/i.test(msg))
    return "Bildirim izni verilmedi. Tarayıcının site ayarlarından musved için bildirimlere izin verin.";
  if (/AbortError|push service|Registration failed/i.test(msg)) {
    if (brave)
      return "Brave'de bildirimler kapalı: Ayarlar → Gizlilik ve güvenlik → “Push mesajlaşma için Google hizmetlerini kullan”ı açıp tarayıcıyı yeniden başlatın.";
    return "Tarayıcının bildirim servisine ulaşılamadı. Gizli/özel pencerede bildirim çalışmaz; normal pencerede deneyin. Sürerse tarayıcıyı güncelleyin.";
  }
  return e?.message || String(err);
}

export async function getPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Kullanıcı dokunuşuyla çağrılmalı (iOS izin penceresi ancak öyle açılır) */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await activeRegistration();
  const key = urlBase64ToUint8Array(VAPID_PUBLIC_KEY!);
  let sub = await reg.pushManager.getSubscription();
  // Başka bir anahtarla yapılmış eski abonelik varsa yenile
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch (err) {
      // "Farklı anahtarlı abonelik zaten var" gibi durumlarda bir kez temizleyip yeniden dene
      if ((err as { name?: string }).name !== "InvalidStateError") throw err;
      await (await reg.pushManager.getSubscription())?.unsubscribe().catch(() => {});
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
  }
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw error;
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
  return "off";
}

/** Bu cihaz aboneyse, kaydın sunucuda da durduğundan emin ol (ör. başka hesapla girilmişse) */
export async function refreshPushSubscription() {
  if (!pushSupported() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw error;
}
