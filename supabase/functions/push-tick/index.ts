// musved — push-tick: her dakika (pg_cron) ve kuyruğa bildirim düşünce çağrılır.
// 1) Hatırlatma ve sabah özetlerini kuyruğa ekler (enqueue_due_notifications)
// 2) Kuyruktaki bildirimleri sahiplenir ve kişinin tüm cihazlarına web push gönderir
// Yetki: x-cron-secret başlığı (PUSH_CRON_SECRET). Gizli anahtarlar Supabase "Edge Function secrets"ta.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("PUSH_CRON_SECRET")!;

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "https://musved.vercel.app",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

interface QueueRow {
  id: number;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  url: string;
  tag: string | null;
}
interface Sub {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return new Response("yetkisiz", { status: 401 });
  }

  const enq = await db.rpc("enqueue_due_notifications");
  if (enq.error) console.error("enqueue", enq.error);

  const claimed = await db.rpc("claim_notifications", { p_limit: 200 });
  if (claimed.error) {
    console.error("claim", claimed.error);
    return Response.json({ ok: false }, { status: 500 });
  }
  const rows = (claimed.data ?? []) as QueueRow[];
  if (!rows.length) return Response.json({ ok: true, sent: 0 });

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const subsRes = await db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", userIds);
  const subs = (subsRes.data ?? []) as Sub[];

  let sent = 0;
  const dead: string[] = [];
  const used: string[] = [];
  await Promise.all(
    rows.flatMap((r) =>
      subs
        .filter((s) => s.user_id === r.user_id)
        .map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: r.tag ?? `n-${r.id}` }),
              { TTL: r.kind === "morning" ? 60 * 60 * 4 : 60 * 60 * 24, urgency: "normal" },
            );
            sent++;
            used.push(s.id);
          } catch (err) {
            const code = (err as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) dead.push(s.id);
            else console.error("push", code, (err as Error).message);
          }
        }),
    ),
  );
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
  if (used.length)
    await db.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("id", [...new Set(used)]);

  return Response.json({ ok: true, notifications: rows.length, sent, removed: dead.length });
});
