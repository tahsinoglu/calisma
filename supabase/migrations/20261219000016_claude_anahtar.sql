-- Claude'a gönder: her pakete özel erişim anahtarı.
-- Paketi alan Claude oturumu yalnız bu anahtarla, yalnız bu paketi indirebilir ve "tamamlandı" işaretleyebilir
-- (Edge Function claude-inbox). Anahtarı yalnız projeye erişebilenler görür (mevcut RLS).
alter table public.claude_requests
  add column if not exists access_key text not null default encode(extensions.gen_random_bytes(24), 'hex');
