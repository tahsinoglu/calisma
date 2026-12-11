// musved — admin-notify: yeni kayıt olunca (ve paneldeki "Deneme e-postası" ile) yöneticiye e-posta.
// Yetki: x-cron-secret başlığı (PUSH_CRON_SECRET, push-tick ile aynı sır).
// Resend anahtarı ve alıcı adresi koda yazılmaz: admin_settings tablosunda, panelden girilir.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("PUSH_CRON_SECRET")!;
const SITE = "https://musved.vercel.app";

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (d: string | Date) =>
  new Date(d).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" });

async function setStatus(status: string) {
  await db.from("admin_settings").update({ last_mail_status: status, last_mail_at: new Date().toISOString() }).eq("id", 1);
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== CRON_SECRET) return new Response("yetkisiz", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { data: s } = await db.from("admin_settings").select("*").eq("id", 1).single();
  if (!s?.resend_key) {
    await setStatus("Resend anahtarı girilmemiş");
    return new Response("anahtar yok", { status: 200 });
  }

  // Alıcı: ayarlardaki adres, yoksa ilk yöneticinin e-postası
  let to: string | null = s.notify_email;
  if (!to) {
    const { data: a } = await db.from("app_admins").select("user_id").order("created_at").limit(1).single();
    if (a) to = (await db.from("profiles").select("email").eq("user_id", a.user_id).single()).data?.email ?? null;
  }
  if (!to) {
    await setStatus("Alıcı adresi yok");
    return new Response("alıcı yok", { status: 200 });
  }

  let subject: string;
  let html: string;
  if (body.type === "signup" && body.user_id) {
    const { data: u } = await db.auth.admin.getUserById(body.user_id);
    const { count } = await db.from("profiles").select("*", { count: "exact", head: true });
    const email = u?.user?.email ?? "?";
    subject = `musved: yeni kayıt — ${email}`;
    html = `<div style="font-family:system-ui,sans-serif;font-size:15px;color:#1b1b1f">
      <p style="font-size:18px;margin:0 0 12px"><b>Yeni bir kullanıcı kaydoldu 🎉</b></p>
      <p style="margin:0 0 4px">E-posta: <b>${esc(email)}</b></p>
      <p style="margin:0 0 4px">Zaman: ${esc(fmt(u?.user?.created_at ?? new Date()))}</p>
      <p style="margin:0 0 16px">Toplam kullanıcı: <b>${count ?? "?"}</b></p>
      <a href="${SITE}/yonetim/kullanici/${esc(body.user_id)}" style="display:inline-block;background:#6965db;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Panelde aç</a>
    </div>`;
  } else {
    subject = "musved: deneme e-postası";
    html = `<div style="font-family:system-ui,sans-serif;font-size:15px">Bildirimler çalışıyor ✅<br>Yeni biri kaydolunca bu adrese e-posta gelecek.</div>`;
  }

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${s.resend_key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: s.mail_from || "musved <onboarding@resend.dev>", to: [to], subject, html }),
  });
  const txt = await r.text();
  let status = r.ok ? "Gönderildi" : `Hata ${r.status}`;
  if (!r.ok) {
    try {
      status += ": " + (JSON.parse(txt).message ?? txt).slice(0, 200);
    } catch {
      status += ": " + txt.slice(0, 200);
    }
  }
  await setStatus(status);
  return new Response(status, { status: 200 });
});
