#!/usr/bin/env python3
"""musved "Claude'a gönder" gelen kutusu (Claude oturumu için).

  python3 scripts/claude_inbox.py list [--target AD] [--all]
      Bekleyen (gönderildi / çalışılıyor) paketleri listeler.
  python3 scripts/claude_inbox.py get <id> [--dir KLASOR]
      Paketi indirir ve açar (varsayılan: /tmp/musved-gelen/<id>), durumu "çalışılıyor" yapar.
  python3 scripts/claude_inbox.py done <id> --summary "yapılanlar" [--tasks id1,id2]
      Durumu "tamamlandı" yapar, özeti yazar; verilen görevleri "bitti" işaretler.

Erişim: Supabase Management API (SUPABASE_ACCESS_TOKEN; bulut oturumunda vekil sunucu ekler).
Paket dosyası için servis anahtarı her çalıştırmada API'den okunur; hiçbir yere yazılmaz/yazdırılmaz.
"""
import io, json, os, re, sys, tempfile, urllib.request, zipfile

REF = os.environ.get("SUPABASE_REF", "cdyvutzblzepvwkjcwhg")
TOKEN = os.environ.get("SUPABASE_ACCESS_TOKEN", "proxyinjected")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


def http(url, data=None, headers=None, method=None, raw=False):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            b = r.read()
            return b if raw else (json.loads(b) if b else None)
    except urllib.error.HTTPError as e:
        sys.exit(f"HATA {e.code}: {e.read()[:300].decode(errors='replace')}")


def sql(q):
    return http(
        f"https://api.supabase.com/v1/projects/{REF}/database/query",
        json.dumps({"query": q}).encode(),
        {"Content-Type": "application/json", "Authorization": "Bearer " + TOKEN},
        "POST",
    )


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def uuid(s):
    if not UUID.match(s or ""):
        sys.exit(f"Geçersiz kimlik: {s}")
    return s


def arg(name, default=None):
    if name in sys.argv:
        i = sys.argv.index(name)
        return sys.argv[i + 1] if i + 1 < len(sys.argv) else default
    return default


def find(prefix):
    """Tam kimlik ya da ilk 8 karakter"""
    if not re.match(r"^[0-9a-f-]{8,36}$", prefix):
        sys.exit("Kimlik ya da ilk 8 karakteri gerekli")
    rows = sql(f"select * from public.claude_requests where id::text like {lit(prefix + '%')} limit 2")
    if not rows:
        sys.exit("Bulunamadı")
    if len(rows) > 1:
        sys.exit("Birden fazla eşleşme, daha uzun kimlik yazın")
    return rows[0]


cmd = sys.argv[1] if len(sys.argv) > 1 else "list"

if cmd == "list":
    where = [] if "--all" in sys.argv else ["r.status in ('sent','working')"]
    t = arg("--target")
    if t:
        where.append(f"lower(r.target) = lower({lit(t)})")
    rows = sql(
        "select r.id, r.status, r.target, r.board_name, r.message, r.options, r.created_at, r.result,"
        " p.name as project, coalesce(pr.display_name, '') as who"
        " from public.claude_requests r join public.projects p on p.id = r.project_id"
        " left join public.profiles pr on pr.user_id = r.created_by"
        + (" where " + " and ".join(where) if where else "")
        + " order by r.created_at limit 50"
    )
    if not rows:
        print("Gelen kutusu boş.")
    for r in rows:
        print(f"{r['id'][:8]}  [{r['status']}]  {r['project']} / {r['board_name']}  → {r['target']}  ({r['created_at'][:16]}, {r['who']})")
        if r["message"]:
            print("    not:", r["message"].replace("\n", " ")[:200])
        if r.get("result") and "--all" in sys.argv:
            print("    sonuç:", r["result"].replace("\n", " ")[:200])

elif cmd == "get":
    r = find(sys.argv[2])
    if not r["package_path"]:
        sys.exit("Paket dosyası yok")
    keys = http(f"https://api.supabase.com/v1/projects/{REF}/api-keys?reveal=true", headers={"Authorization": "Bearer " + TOKEN})
    svc = next(k["api_key"] for k in keys if k.get("name") == "service_role")
    data = http(
        f"https://{REF}.supabase.co/storage/v1/object/claude-inbox/{r['package_path']}",
        headers={"apikey": svc, "Authorization": "Bearer " + svc},
        raw=True,
    )
    # Varsayılan geçici klasör: başka bir depoda çalışırken depoya dosya düşmesin
    out = arg("--dir", os.path.join(tempfile.gettempdir(), "musved-gelen", r["id"][:8]))
    os.makedirs(out, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for n in z.namelist():  # yalnızca klasörün içine yaz
            p = os.path.normpath(os.path.join(out, n))
            if not p.startswith(os.path.normpath(out) + os.sep):
                sys.exit(f"Şüpheli dosya yolu: {n}")
        z.extractall(out)
    if r["status"] == "sent":
        sql(f"update public.claude_requests set status = 'working' where id = {lit(uuid(r['id']))}")
    print(f"{r['board_name']} paketi açıldı: {out}/notlar.md")
    print(json.dumps({"id": r["id"], "message": r["message"], "options": r["options"]}, ensure_ascii=False))

elif cmd == "done":
    r = find(sys.argv[2])
    summary = arg("--summary", "")
    if not summary:
        sys.exit('--summary "yapılanlar" gerekli')
    sql(f"update public.claude_requests set status = 'done', result = {lit(summary)} where id = {lit(uuid(r['id']))}")
    tasks = [uuid(t.strip()) for t in (arg("--tasks", "") or "").split(",") if t.strip()]
    if tasks:
        ids = ",".join(lit(t) for t in tasks)
        sql(
            f"update public.tasks set status = 'done', completed_at = coalesce(completed_at, now())"
            f" where id in ({ids}) and project_id = {lit(r['project_id'])}"
        )
    print(f"Tamamlandı: {r['board_name']}" + (f" · {len(tasks)} görev bitti" if tasks else ""))

else:
    sys.exit(__doc__)
