# Ekip Tahtası

Excalidraw tuvali + not/görev paneli + bildirimli hatırlatmalar. Küçük ekipler için, Türkçe arayüz.

- Ön yüz: Vite + React + TypeScript, Excalidraw kaynak kopyası (`excalidraw/`, bkz. `EXCALIDRAW_DEGISIKLIKLER.md`)
- Arka uç: Supabase (giriş, Postgres, Storage, Edge Function, cron)
- Yayın: Vercel (ücretsiz Hobby planı)

## Geliştirme

Gerekenler: Node 22, pnpm 11.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # dist/ klasörüne üretim derlemesi
pnpm typecheck
```

## Kurulum kaydı

Bu bölüm, uygulamayı baştan kurmak gerekirse neyin nasıl yapıldığını adım adım listeler.

### 1. Excalidraw kaynağı
- `excalidraw/excalidraw` deposundan belirli bir commit'in `packages/` klasörü kopyalandı (ayrıntı: `EXCALIDRAW_DEGISIKLIKLER.md`).
- `git remote add upstream https://github.com/excalidraw/excalidraw.git`
- Paketler pnpm workspace üyesi (`pnpm-workspace.yaml`); Vite, `excalidraw-source` koşuluyla doğrudan TypeScript kaynağını derler.
- Yazı tipleri derlemeye dahil edilir ve kendi alan adımızdan sunulur (`window.EXCALIDRAW_ASSET_PATH = "/"`).

### 2. Yayın (Vercel)
- Vercel projesi: `ekip-tahtasi` (bağlantı bilgisi `.vercel/project.json`; gizli bilgi içermez).
- Adres: https://ekip-tahtasi.vercel.app
- Yayınlamak için: `VERCEL_TOKEN=<token> pnpm yayinla` (derler, `dist/` klasörünü üretime yükler).
- Tek sayfa uygulama yönlendirmesi ve önbellek başlıkları: `public/vercel.json`.
- Projenin Settings → Deployment Protection → "Vercel Authentication" ayarı **kapalı** olmalı, yoksa ekip üyeleri Vercel girişi ister.
