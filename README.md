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

### 3. Supabase
- Proje: `ekip-tahtasi` (ref `cdyvutzblzepvwkjcwhg`, bölge `ap-south-1`), ücretsiz plan.
- Yönetim erişimi: Supabase hesabındaki **Access Tokens** sayfasından üretilen token (yalnızca bu proje; Project, Database, Application services için okuma/yazma). Token koda yazılmaz.
- Veritabanı şeması `supabase/migrations/` altında, sırayla uygulanır:
  `SUPABASE_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> python3 scripts/sql.py supabase/migrations/<dosya>.sql`
  - `..._temel.sql`: üyeler, davetler, projeler, tahtalar, görseller, notlar, görevler, ayarlar; RLS kuralları
  - `..._storage.sql`: özel `board-files` Storage alanı (yalnızca üyeler)
  - `..._tahta_islemleri.sql`: tahta kopyalama
  - `..._kaydetme.sql`: kaydetme + çakışma uyarısı
  - `..._yonetici_daveti.sql`: yalnızca davetliler girebilir; yönetici de davetle eklenir
- **İlk yönetici:** `insert into public.invites (email, role) values ('<eposta>', 'admin');` — sonra bu e-postayla giriş yapılır.
- Auth ayarları (Management API `PATCH /v1/projects/<ref>/config/auth`):
  `site_url = https://ekip-tahtasi.vercel.app`, `uri_allow_list = https://ekip-tahtasi.vercel.app/**, http://localhost:5173/**, http://localhost:4173/**`, `mailer_otp_length = 6`.
- E-posta şablonu (kod + bağlantı): `supabase/email-giris-sablonu.html`. Ücretsiz planda şablon değiştirmek ve
  ekip dışına e-posta göndermek için **özel SMTP gerekir** (bkz. aşağıdaki SMTP bölümü).
- Ön yüz ortam değişkenleri (`.env`, git'e girmez; örnek `.env.example`):
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API Keys → publishable; herkese açık anahtardır).

### 4. Görseller (Storage)
- Yapıştırılan görseller sahne JSON'una gömülmez. Kaydetme sırasında `board-files` Storage alanına
  `<dosya-kimliği>.<uzantı>` adıyla yüklenir, `board_files` tablosuna tahta ↔ dosya kaydı düşülür.
- Dosya kimliği içeriğin SHA-1 özetidir: aynı görsel bir kez yüklenir, kopyalanan tahtalar aynı dosyayı paylaşır.
- Tarayıcı, indirilen görselleri `Cache Storage`'da (`et-board-files-v1`) saklar.
- Tahta silinince Storage'daki dosyalar silinmez (başka tahta da kullanıyor olabilir). Ücretsiz plan 1 GB'tır;
  gerekirse ileride kullanılmayan dosyaları temizleyen bir iş eklenebilir.

### 5. Kısayollar
| Kısayol | İş |
|---|---|
| ⌘K / Ctrl+K | Arama (tahta, not, görev). Excalidraw'ın "bağlantı ekle" kısayolunun yerine geçer; o işlem sağ tık menüsünde duruyor. |
| ⌘. / Ctrl+. | Sol kenar çubuğunu aç/kapat |
| ⌘Enter / Ctrl+Enter | Not veya görev formunu kaydet |
| Excalidraw'ın tüm kısayolları | Aynen çalışır (T metin, Space+sürükle, ⌘Z ...) |

Not/görev formlarında yazarken tuşlar Excalidraw'a iletilmez (ör. "r" yazınca dikdörtgen aracı seçilmez).

### 6. Claude için dışa aktar
Tahtanın sağ üstündeki **Claude için** düğmesi:
- **Zip olarak indir** → `<tahta>-claude.zip`:
  - `tahta.png` — tahtanın tamamı (en uzun kenar ~4000 px, en fazla 2x).
  - `cerceveler/cerceve-01-<ad>.png` — her çerçeve ayrı.
  - `gorseller/gorsel-01.png` … — yapıştırılan görsellerin orijinalleri (tahtadaki okuma sırasıyla).
  - `notlar.md` — her görsel için: altındaki not kutusu (görselle aynı gruptaki yazı), panelde o görsele
    bağlı notlar ve görevler; sonra çerçeveler, diğer öğelere bağlı notlar, genel notlar, görevler ve
    tuvaldeki diğer yazılar.
- **Markdown'ı panoya kopyala** → aynı `notlar.md` metni (dosya adları olmadan).

Zip, tarayıcıda `fflate` ile oluşturulur; sunucuya bir şey gönderilmez.

### 7. Ana ekrana eklenebilir uygulama (PWA)
- `public/manifest.webmanifest`, `public/icons/` (ikonun kaynağı `icon.svg` / `maskable.svg`),
  `index.html` içindeki Apple meta etiketleri.
- `public/sw.js`: uygulama kabuğunu ve JS/CSS/yazı tiplerini önbelleğe alır; sayfa açılışlarında önce ağa gider.
  Supabase isteklerine dokunmaz. Yalnızca yayın derlemesinde kaydedilir.
- iPhone/iPad: Safari → Paylaş → **Ana Ekrana Ekle**. Ana ekrandan açılan uygulamada e-postadaki bağlantı
  Safari'de açılacağı için girişte **6 haneli kodu** kullanın.
- Excalidraw şekil kütüphanesi ("Kütüphanelere göz at") bu cihazın tarayıcısında saklanır.
