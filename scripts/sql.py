#!/usr/bin/env python3
"""Bir SQL dosyasını (veya -c ile metni) Supabase Management API üzerinden çalıştırır.
Kullanım: SUPABASE_REF=<ref> python3 scripts/sql.py dosya.sql | -c "select 1"
Erişim token'ı Authorization başlığıyla gönderilir (SUPABASE_ACCESS_TOKEN ortam değişkeni)."""
import json, os, sys, urllib.request
ref = os.environ.get("SUPABASE_REF", "cdyvutzblzepvwkjcwhg")
q = sys.argv[2] if sys.argv[1] == "-c" else open(sys.argv[1], encoding="utf-8").read()
req = urllib.request.Request(
    f"https://api.supabase.com/v1/projects/{ref}/database/query",
    data=json.dumps({"query": q}).encode(), method="POST",
    headers={"Content-Type": "application/json",
             "Authorization": "Bearer " + os.environ.get("SUPABASE_ACCESS_TOKEN", "proxyinjected")})
try:
    with urllib.request.urlopen(req) as r:
        print(r.read().decode())
except urllib.error.HTTPError as e:
    print("HATA", e.code, e.read().decode()); sys.exit(1)
