// musved — claude-inbox: "Claude'a gönder" paketini herhangi bir Claude oturumuna açar.
// Yetki: pakete özel erişim anahtarı (x-inbox-key başlığı). Anahtar yalnız o paketi açar,
// paket tamamlanınca/iptal edilince ya da 14 gün sonra geçersizdir.
//   GET  /claude-inbox?id=<paket>            → zip dosyası (durum "çalışılıyor" olur)
//   POST /claude-inbox  {id, summary, tasks?} → durum "tamamlandı", özet yazılır, görevler "bitti"
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_AGE = 14 * 24 * 3600 * 1000;

const txt = (s: string, status = 200) =>
  new Response(s + "\n", { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const id = String(body.id ?? url.searchParams.get("id") ?? "");
  const key = req.headers.get("x-inbox-key") ?? "";
  if (!UUID.test(id) || !key) return txt("Eksik ya da geçersiz paket kimliği / anahtar", 400);

  const { data: r } = await db.from("claude_requests").select("*").eq("id", id).maybeSingle();
  if (!r || !same(r.access_key, key)) return txt("Paket bulunamadı ya da anahtar yanlış", 404);
  if (r.status === "cancelled") return txt("Bu paket musved'de iptal edilmiş", 410);
  if (r.status === "done") return txt("Bu paket zaten tamamlanmış", 410);
  if (Date.now() - new Date(r.created_at).getTime() > MAX_AGE) return txt("Paketin süresi dolmuş (14 gün)", 410);

  if (req.method === "GET") {
    const { data: file, error } = await db.storage.from("claude-inbox").download(r.package_path);
    if (error || !file) return txt("Paket dosyası okunamadı", 500);
    if (r.status === "sent") await db.from("claude_requests").update({ status: "working" }).eq("id", id);
    return new Response(file, {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="musved-${id.slice(0, 8)}.zip"` },
    });
  }

  if (req.method === "POST") {
    const summary = String(body.summary ?? "").trim().slice(0, 4000);
    if (!summary) return txt('"summary" (yapılanların kısa özeti) gerekli', 400);
    const tasks = (Array.isArray(body.tasks) ? body.tasks : []).map(String).filter((t: string) => UUID.test(t)).slice(0, 200);
    await db.from("claude_requests").update({ status: "done", result: summary }).eq("id", id);
    let n = 0;
    if (tasks.length) {
      const { data } = await db
        .from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() })
        .in("id", tasks)
        .eq("project_id", r.project_id)
        .neq("status", "done")
        .select("id");
      n = data?.length ?? 0;
    }
    return txt(`Tamamlandı: ${r.board_name}` + (n ? ` · ${n} görev bitti` : ""));
  }
  return txt("Yalnız GET ve POST", 405);
});
