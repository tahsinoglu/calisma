# musved

_(Eski çalışma adı: Ekip Tahtası. Kod içindeki `et-` CSS/anahtar önekleri o dönemden kalmadır.)_

Excalidraw tuvali + not/görev paneli + bildirimli hatırlatmalar. Küçük ekipler için, Türkçe arayüz.
Herkes e-postasıyla kaydolabilir; her kişinin kendi ekibi olur, ekiplere davetle katılınır.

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
- Vercel projesi: `musved` (bağlantı bilgisi `.vercel/project.json`; gizli bilgi içermez).
- Adres: https://musved.vercel.app (eski adres https://ekip-tahtasi.vercel.app de aynı projeye bağlı, çalışmaya devam eder).
- Yayınlamak için: `VERCEL_TOKEN=<token> pnpm yayinla` (derler, `dist/` klasörünü üretime yükler).
- Tek sayfa uygulama yönlendirmesi ve önbellek başlıkları: `public/vercel.json`.
- Projenin Settings → Deployment Protection → "Vercel Authentication" ayarı **kapalı** olmalı, yoksa ekip üyeleri Vercel girişi ister.

### 3. Supabase
- Proje: `musved` (ref `cdyvutzblzepvwkjcwhg`, bölge `ap-south-1`), ücretsiz plan.
- Yönetim erişimi: Supabase hesabındaki **Access Tokens** sayfasından üretilen token (yalnızca bu proje; Project, Database, Application services için okuma/yazma). Token koda yazılmaz.
- Veritabanı şeması `supabase/migrations/` altında, sırayla uygulanır:
  `SUPABASE_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> python3 scripts/sql.py supabase/migrations/<dosya>.sql`
  - `..._temel.sql`: üyeler, davetler, projeler, tahtalar, görseller, notlar, görevler, ayarlar; RLS kuralları
  - `..._storage.sql`: özel `board-files` Storage alanı (yalnızca üyeler)
  - `..._tahta_islemleri.sql`: tahta kopyalama
  - `..._kaydetme.sql`: kaydetme + çakışma uyarısı
  - `..._yonetici_daveti.sql`: yalnızca davetliler girebilir; yönetici de davetle eklenir
  - `..._bildirimler.sql`: web push abonelikleri, bildirim kuyruğu, görev atama tetikleyicisi, hatırlatma/sabah özeti, pg_cron işleri
  - `..._acik_kayit.sql`: **açık kayıt ve çoklu ekip** (aşağıya bakın). Eski `members`/`invites` tabloları
    `profiles`, `workspaces`, `workspace_members`, `workspace_invites` tablolarına taşındı; eski ekip "Ekibimiz" adını aldı.
  - `..._ekip_hesap_silme.sql`: hesap silinince boş kalan ekip silinir, yöneticisiz kalan ekipte en eski üye yönetici olur
  - `..._bildirim_dongusu.sql`: hata düzeltmesi — kuyruk tetikleyicisi boş insert'lerde de push-tick'i çağırıp sonsuz
    döngü yaratıyordu (veritabanını yavaşlattı). Artık yalnızca gerçekten yeni bildirim eklenince tetiklenir.
  - `..._canli_cizim.sql`: canlı çizim kanalları için Realtime yetkisi (`board:<tahta-id>` kanalına yalnızca o tahtanın ekibi)
  - `..._proje_uyeleri.sql`: **proje düzeyinde erişim** (bkz. 12). `project_members` tablosu, `can_access_project`,
    `can_access_board`; projeler, tahtalar, notlar, görevler, görseller ve canlı kanallar bu kurala bağlandı.
  - `..._proje_gorevleri_bugun.sql`: görevlere `project_id` (tahtadan doldurulur) ve `focus_seconds`;
    kişisel **Bugün** listesi (`my_day`, yalnızca sahibi görür); `add_focus_time()` (bkz. 13).
- **Kayıt ve giriş:** e-posta + şifre. Kayıtta ve "Şifremi unuttum"da önce e-postaya giden 6 haneli kodla adres
  doğrulanır, sonra şifre belirlenir (kimse başkasının e-postasına önceden şifre koyamaz). "E-posta koduyla gir"
  yedek olarak durur. Oturum çıkış yapılana kadar açık kalır (`sessions_timebox = 0`, `sessions_inactivity_timeout = 0`).
  En kısa şifre 8 karakter (`password_min_length = 8`).
- Auth ayarları (Management API `PATCH /v1/projects/<ref>/config/auth`):
  `site_url = https://musved.vercel.app`, `uri_allow_list = https://musved.vercel.app/**, https://ekip-tahtasi.vercel.app/**, http://localhost:5173/**, http://localhost:4173/**`, `mailer_otp_length = 6`,
  e-posta konusu `musved giriş kodu: {{ .Token }}`, gönderen adı `musved`.
- E-posta şablonu (kod + bağlantı): `supabase/email-giris-sablonu.html`. Ücretsiz planda şablon değiştirmek ve
  ekip dışına e-posta göndermek için **özel SMTP gerekir** (bkz. aşağıdaki SMTP bölümü).
- Ön yüz ortam değişkenleri (`.env`, git'e girmez; örnek `.env.example`):
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API Keys → publishable; herkese açık anahtardır).

### 3a. Açık kayıt ve ekipler
- Kayıt olan kişiye otomatik profil (`profiles`) açılır. Bekleyen daveti varsa o ekip(ler)e katılır;
  yoksa kendi ekibi (`<ad> ekibi`) kurulur ve yöneticisi olur (`handle_new_user` tetikleyicisi).
- Bir kişi birden çok ekipte olabilir; kenar çubuğunun üstündeki ekip adından ekipler arasında geçilir,
  yeni ekip kurulur (`create_workspace`, kişi başı en fazla 20 ekip).
- Projeler, tahtalar, notlar ve görevler `workspace_id` taşır; tahta/not ekip kimliğini üst kayıttan alır
  (tetikleyiciler), ekipler arası taşıma engellenir. RLS kuralları: `is_ws_member(ws)` / `is_ws_admin(ws)`.
- Davet: Ayarlar → Ekip. Kişi zaten kayıtlıysa hemen eklenir ve bildirim alır; değilse davet bekler ve giriş
  kodu e-postası gider (`invite_to_workspace`, ekip başına en fazla 50 kişi).
- Yönetici: ekip adını değiştirir, üye çıkarır, yönetici atar, ekibi siler. Ekipte en az bir yönetici kalmalıdır.
  Herkes ekipten ayrılabilir.
- Görseller: Storage'daki dosyayı yalnızca, o dosyayı kullanan bir tahtanın ekibindeki kişiler okuyabilir
  (`can_read_board_file`).
- Bildirim bağlantıları `?w=<ekip>` taşır; uygulama ilgili ekibe kendiliğinden geçer.
- Proje erişimi için 12. bölüme bakın (yöneticiler tüm projeleri, üyeler yalnızca paylaşılanları görür).
- **Not:** Giriş e-postaları kişisel Gmail SMTP'si üzerinden gider (saatte en fazla 30 e-posta, Gmail'in günlük
  sınırı ~500). Kullanıcı sayısı artarsa Resend/Postmark gibi bir e-posta servisine geçilmeli.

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

### 8. Projeler ve tahtalar
- Sol kenar çubuğunda yalnızca projeler var. Projeye tıklayınca o projede en son açılan tahtaya gidilir.
- Yeni proje yalnızca ad sorar; ilk tahtası ("Tahta 1") kendiliğinden oluşur.
- Projenin tahtaları ekranın altında sekme olarak durur (Excel sayfaları gibi): **+** yeni tahta, **çift tıklama** (veya F2)
  yeniden adlandırma, **sağ tık / ▾** kopyala, başka projeye taşı, arşivle, sil.
- Yapıştırılan görseller hafif yuvarlak köşeyle gelir (görsel boyutuna göre 4–12 birim). Excalidraw'ın **Kenarlar**
  seçeneğiyle daha yuvarlak ya da keskin yapılabilir.
- Görsel seçiliyken altında notu yoksa **Altına not ekle** düğmesi çıkar (not kutusunu sonradan eklemek için).
- Yeni yazılar ilk açılışta **S** boyutunda başlar.

### 9. Bildirimler (web push)
Akış: görev atanınca veritabanı tetikleyicisi `notification_queue` tablosuna yazar ve `push-tick` Edge Function'ını
hemen çağırır. `pg_cron` her dakika da `push-tick`'i çağırır; fonksiyon hatırlatma zamanı gelen görevleri ve
(08:30–10:00 arası, günde bir kez) sabah özetini kuyruğa ekler, kuyruktakileri kişinin tüm cihazlarına gönderir.

Kurulum (bir kez yapıldı):
1. VAPID anahtar çifti üretildi (P-256). Açık anahtar `.env` → `VITE_VAPID_PUBLIC_KEY` (istemciye gider);
   gizli anahtar `.env` → `VAPID_PRIVATE_KEY` (yalnızca yerel kayıt, git'e girmez). Üretmek için:
   `node -e 'const c=require("crypto");const k=c.generateKeyPairSync("ec",{namedCurve:"prime256v1"}).privateKey.export({format:"jwk"});const b=s=>Buffer.from(s,"base64url");console.log(Buffer.concat([Buffer.from([4]),b(k.x),b(k.y)]).toString("base64url"),k.d)'`
2. Rastgele bir cron sırrı üretildi → `.env` → `PUSH_CRON_SECRET`.
3. Edge Function gizli ayarları (Management API `POST /v1/projects/<ref>/secrets` ya da panel → Edge Functions → Secrets):
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=https://musved.vercel.app`, `PUSH_CRON_SECRET`.
4. Aynı cron sırrı veritabanı kasasına: `select vault.create_secret('<PUSH_CRON_SECRET>', 'push_cron_secret');`
5. Migration `..._bildirimler.sql` uygulandı (pg_net, pg_cron, tablolar, `musved-push-tick` her dakika).
6. Fonksiyon yayını: `supabase/functions/push-tick/index.ts`, JWT doğrulaması kapalı (kendi sırrıyla korunur):
   `curl -X POST "https://api.supabase.com/v1/projects/<ref>/functions/deploy?slug=push-tick" -H "Authorization: Bearer <token>" --form-string 'metadata={"entrypoint_path":"index.ts","name":"push-tick","verify_jwt":false}' -F "file=@supabase/functions/push-tick/index.ts"`

Kullanım: **Ayarlar → Bildirimler → Bildirimleri aç** (her cihazda ayrı). iPhone/iPad'de önce Safari → Paylaş →
**Ana Ekrana Ekle** gerekir (iOS 16.4+); Ayarlar sayfası bunu adım adım gösterir. Bildirime dokununca ilgili görev açılır.

### 10. Birlikte anlık çizim (Aşama 3)
- Supabase Realtime, özel kanal `board:<tahta-id>` (`src/features/boards/useCollab.ts`). Yetki: `realtime.messages`
  üzerindeki RLS kuralları + `can_use_board_channel()` (migration `..._canli_cizim.sql`).
- Mesajlar: `elements` (değişen öğeler, silinenler dahil; 60 ms'de bir toplanır, 180 KB'lık parçalara bölünür),
  `pointer` (imleç + seçim, 50 ms), `saved` (biri kaydetti → sürüm numarası ve yeni görseller), `hello` (yeni gelen;
  içerideki anahtarı en küçük kişi tüm sahneyi yollar). Kimlerin tahtada olduğu Presence ile izlenir.
- Birleştirme Excalidraw'ın `reconcileElements`'i ile yapılır (sürümü yüksek olan kazanır). Uzaktan gelenler
  `CaptureUpdateAction.NEVER` ile uygulanır, yani kişinin geri al geçmişine girmez.
- Kaydetme: değişikliği yapan kişi kaydeder; uzaktan gelen değişiklik "kaydedilmiş" sayılır. Tahtada başkası varken
  20 saniyelik veritabanı yoklaması ve "başkası değiştirdi" uyarısı kapalıdır.
- Yapıştırılan görsel hemen Storage'a yüklenir; `saved` mesajıyla diğerleri indirir.
- Test/hata ayıklama: tarayıcıda `localStorage.setItem("et.debug", "1")` → Excalidraw API'si `window.__api`.

### 11. Tanıtım sayfası ve diğer
- Giriş yapmamış ziyaretçi `/` adresinde tanıtım sayfasını (`src/features/landing/`) görür; giriş `/giris`.
  Başka bir adres (ör. tahta bağlantısı) doğrudan giriş ekranını açar.
- Seçim kutusu varsayılan olarak "değince" seçer (`boxSelectionMode: "overlap"`); Menü → Tercihler'den
  değiştirilebilir, cihazda hatırlanır (`et.boxSelectionMode`).
- Excalidraw Türkçe dil dosyasındaki eksik çeviriler tamamlandı (bkz. `EXCALIDRAW_DEGISIKLIKLER.md`, 6).

### 12. Proje erişimi, tema, tuvaldeki görevler, telefon
- **Proje erişimi:** ekip yöneticileri tüm projeleri görür; diğer üyeler yalnızca `project_members`'ta olduğu
  projeleri. Projeyi kuran otomatik üye olur. Kenar çubuğunda proje menüsü → **Paylaş…**: ekipten kişileri
  aç/kapat, ekip dışından e-postayla davet et (davetli ekibe katılır ama yalnızca o projeyi görür).
  Ayarlar → Ekip'te davet ederken "Hangi projeleri görsün?" seçilir (`invite_to_workspace(ws, email, projects[])`).
  Tahtaya bağlı olmayan genel görevler ekipte herkese açıktır. Bir görevi projede olmayan birine atamak onu
  projeye ekler. Geçişte mevcut üyeler mevcut projelerde bırakıldı (görünüm değişmedi).
- **Tema:** varsayılan açık. Ayarlar → Görünüm: Açık / Koyu / Sistem (cihazda `et.theme`). `index.html`'deki
  küçük betik temayı sayfa çizilmeden uygular (`<html data-theme>`), renkler `src/styles/global.css` başında.
- **Tuvaldeki görevler** (`src/features/tasks/CanvasTasks.tsx`): bir öğe (ör. ekran görüntüsü) seçilince sağında
  (yalnız görseller) "Görev listesi" düğmesi çıkar; açılan kartta Enter ile görev eklenir, daire ile işaretlenir, başlığa dokununca
  ayrıntı (kişi, tarih, hatırlatma) açılır. Kart tuvalle kayar/büyür; görevler `element_id` ile öğeye bağlıdır.
  Yan paneldeki hızlı ekleme, seçili öğeye otomatik bağlanır; bağlı görevlerde "Tuvalde göster" düğmesi var.
  Kartlar dışa aktarılan resimde görünmez (tuval öğesi değil, üstte duran bir katman).
- **Telefon:** ana ekran tam ekran proje listesi (iOS tarzı büyük başlık), altta sekme çubuğu
  (Tahtalar · Görevler · Ayarlar), tahtada sol üstte geri düğmesi. Çıkış: Ayarlar'ın en altı.
- **İkon:** her yerde mor zemin + beyaz logo (`brand/site.py`, `brand/uret.py`); kılavuzda gradyan ikon denemesi
  (sayfa 05). Yeniden üretmek: `python3 brand/uret.py && node brand/kilavuz/pdf.cjs && python3 brand/site.py`.

### 13. Bugün, odak modu, proje bazlı görevler
- **Proje bazlı görevler:** Görevler sayfasında üstteki kutuya yaz, altındaki etiketlerle Proje / Kişi / Tarih /
  Bugün seç (son seçilen proje hatırlanır, `et.lastTaskProject`). Liste varsayılan olarak projelere göre gruplanır;
  her grubun altında "+ Yeni görev" satırı o projeye ekler. Görev ayrıntısında Proje seçilir, Tahta o projenin
  tahtalarıyla sınırlıdır. Görünümler: Bugün · Görevlerim · Tümü.
- **Bugün listesi:** görev satırındaki ☀ düğmesi görevi kişisel günlük listene ekler (kenar çubuğunda "Bugün").
  Üstte tarih, "x/y bitti" çubuğu; altında tarihi bugün ya da geçmiş görevlerin önerileri ve bitenler.
- **Odak modu** (`src/features/focus/Focus.tsx`): ▷ düğmesi ya da "Odaklan" tam ekran sayaç açar
  (15/25/50 dk ya da serbest). "Bitti" görevi kapatır, süreyi göreve ekler, kutlar ve sıradakini önerir.
  Küçültünce sağ altta küçük bir hap olarak sürer; sayfa yenilense de kaldığı yerden devam eder (`et.focus`).
- **Kutlama:** görev bitince konfeti (+ telefonda titreşim); "hareketi azalt" açıksa yalnızca küçük bir halka.
- **Bildirim düzeltmesi** (`src/lib/push.ts`): servis çalışanı hazır olmadan abone olma yarışı giderildi, eski
  anahtarlı abonelik yenilenir, hatalar Türkçe ve nedeniyle gösterilir (Brave, gizli pencere vb.),
  "Deneme gönder" önce aboneliği tazeler.

### 14. Kolay kullanım: ana ekran, ilk kullanım, kaydırma, gün akışı
- **Bugün ekranı** (`/bugun`, `src/features/today/`): üstte 4 büyük kart (Bugün · Bana atanan · Geciken ·
  Projeler, sayılarla). Telefonda uygulama bununla açılır; alt çubuk **Bugün · Görevler · Tahtalar · Ayarlar**
  (`/tahtalar` telefonda proje listesi, masaüstünde büyük proje kartları). Masaüstünde `/` yine son tahtayı
  açar; hiç tahta yoksa Bugün'e gider. Eski `/gorevler?v=bugun` adresi `/bugun`'a yönlenir.
- **Görevler sadeleşti:** "Bana atanan / Tümü" + tek **Filtre** düğmesi (gruplama, kişi, durum, tarih).
  Başlıktaki "Yeni görev" kalktı. Ekleme kutusunda yalnızca Proje görünür; Kişi, Tarih, Bugün "…" arkasında.
  **Yazarak seçme** (`src/lib/quickParse.ts`): `bugün`, `yarın`, `öbür gün`, gün adları (`cuma`, `pazartesiye`),
  `haftaya cuma`, `#proje`, `@kişi`. Türkçe harf farkları önemsenmez; anlaşılanlar kutunun altında görünür,
  ✕ ile yok sayılır (ör. "Pazar araştırması").
- **İlk kullanım:** "Başlarken" kartı 3 adım (proje, görev, tahtaya görsel) — biten işaretlenir, hepsi bitince
  ya da ✕ ile kaybolur (ekip başına, `et.onboardHidden.<ekip>`). **Örnek proje ekle:** karşılama notlu bir tahta
  ve öğretici görevler (`sampleProject.ts`). Boş ekranlarda büyük ikon + tek düğme (`src/ui/EmptyState.tsx`).
- **Telefonda kaydırma:** görevi sağa kaydır = bitti (kutlama), sola = Bugün'e ekle/çıkar. Satırlar daha büyük;
  tahta/proje etiketi başlığın altında.
- **Gün akışı:** Bugün listesi günlüktür. Önceki günden kalan açık işler için "Dünden X iş kaldı" kartı
  (Bugüne al / Gerek yok). 18:00'den sonra **Günün özeti**: bugün ve bu hafta biten iş sayısı, odak süresi
  (odak süresinin günlük dökümü bu cihazda tutulur: `et.focusLog`; görev başına toplam veritabanında).
- Bu turda veritabanı değişikliği yok.

### 15. Animasyonlar, simgeler, tahtada hızlı görev
- **Veritabanı:** `supabase/migrations/20261216000013_simgeler.sql` (uygulandı): `projects.icon/color`,
  `workspaces.icon/color`. Simge 1–16 karakter (emoji), renk `#rrggbb`. Projeyi her üye, ekibi yalnız yönetici değiştirir.
- **Simge seçici** (`src/ui/IconPicker.tsx`, `src/ui/EntityIcon.tsx`): kenar çubuğunda proje menüsü →
  "Simge ve renk…"; ekip menüsü → "Ekip simgesi ve rengi…". Simge görev satırlarında, Görevler gruplarında,
  Tahtalar kartlarında görünür.
- **Animasyonlar:** kaydırınca satır kenara uçar, renk ve etiket belirginleşir, toast çıkar. Görev eklenince yazılan
  metin küçük bir kutu olarak listedeki yerine düşer (`Composer.tsx` → `startGhost`). Sekmeli düğmelerde kayan
  seçim (`Segmented.tsx`). Hareket azaltma ayarı açık cihazlarda animasyonlar kapalı.
- Bugün ekranında yeni dolgulu simgeler; büyük "Odaklan" düğmesi yerine listenin altında sade bir bağlantı.
- Tahtadaki "Claude için" düğmesinin adı **Dışa aktar** oldu (işlev aynı).
- **Tahtada hızlı görev** (`src/features/tasks/BoardQuickAdd.tsx`): bilgisayarda sağ altta "Görev ekle" (kısayol
  **G**, yazı yazarken çalışmaz), telefonda mor "+ Görev" düğmesi. Görev bu tahtaya ve **bana atanır**; "Bugün"
  ile bugün listesine de girer; bir görsel seçiliyse ona bağlanabilir. Yan panel açıkken gizlenir.
- Tahtadan (yan panel, tuval kartı, hızlı kutu) eklenen görevler artık varsayılan olarak bana atanır, böylece
  Görevler → "Bana atanan"da aynı projenin altında görünür. Yan panelde "Projenin diğer görevleri" de listelenir.
- Tuvaldeki "Görev listesi" düğmesi yalnız **görseller** seçilince çıkar (metin ve şekillerde çıkmaz).
- Telefonda tahtadaki "+ Görev" düğmesi sade beyaz, geri al satırının hizasında. Ana ekran uygulamasında
  (iOS 26) durum çubuğunun altı bulanık görünmesin diye üstte zemin renginde ince şerit var (`.et-statusbar-fill`).
- Telefonda pencereler (Yeni proje vb.) ekranın üstünde açılır ve klavye açılınca görünür alana sığar
  (`visualViewport` → `--vvh`). Pencerelerdeki yazı kutularında tarayıcının otomatik doldurması kapalı.

### 16. "Düzelecekler" turu
- **Tahtada hızlı görev (telefon):** "+ Görev"e dokununca klavye hemen açılır. Soldaki "+" ve sağdaki "Ekle" görevi
  ekler; klavyenin üstündeki "Bitti" (✓) da yazılanı ekleyip kutuyu kapatır. Düğme sağ altta tek başına; tuvalde
  bir şey seçiliyken (özellik düğmeleri çıkınca) gizlenir. Geri al / yinele sol alta alındı (CSS: `.mobile-shape-actions`).
- **Tahta paneli:** Görevler sekmesi önde ve varsayılan; sağ üst düğme görev simgesiyle açılır.
- **Hesap sekmesi:** telefonda alt çubuğun son sekmesi ekip simgesiyle "Hesap". Başta ekip listesi (tek dokunuşla
  geçiş), altında profil, görünüm, bildirimler ve ekip ayarları.
- **Beyaz renk:** simge seçicide beyaz zemin; açık renklerde yazı koyu ve ince kenarlık (`isLightColor`).
- **Hizalama çizgileri:** tahtada öğeleri sürüklerken diğer öğelere hizalanır, çizgi çıkar (Excalidraw
  `objectsSnapModeEnabled`, varsayılan açık, Tercihler'den kapatılabilir, `et.snap`). Destekleyen telefonda kısa titreşim.
- **Görsel "tamamlandı":** görsel seçilince sağ üst köşesinde daire çıkar; dokununca yeşil tik olur ve görsel soluklaşır
  (öğenin `customData.done`, opaklık %45). Tekrar dokununca geri alınır, herkes görür, geri al ile de geri alınır.

### 17. Claude'a gönder (gelen kutusu)
- **Veritabanı:** `supabase/migrations/20261217000014_claude_gelen_kutusu.sql` (uygulandı): `projects.claude_target`,
  `claude_requests` tablosu (durum: sent → working → done / cancelled), özel `claude-inbox` dosya alanı
  (yol `<proje_id>/<istek_id>.zip`, yalnız projeye erişenler).
- **Uygulama:** tahtada **Paylaş → Claude'a gönder…**. Pencerede Claude bağlantısının adı (projeye kaydedilir),
  pakete girecekler (notlar, görevler / yalnız bitmemişler, "tamamlandı" görselleri atla) ve Claude'a not.
  Gönderince tahtanın sağ üstünde rozet: "Claude'da" → "Claude çalışıyor" → yeşil "Tamamlandı". Rozete dokununca
  geçmiş, Claude'un özeti, "İptal et" / "Tamamlandı say".
- **Claude oturumu tarafı** (`scripts/claude_inbox.py`, Management API ile, servis anahtarı çalışırken okunur, yazılmaz):
  - `python3 scripts/claude_inbox.py list --target "<bağlantı adı>"` — bekleyenler
  - `python3 scripts/claude_inbox.py get <id>` — paketi `gelen/<id>/` içine açar (git dışı), durumu "çalışıyor" yapar
  - `python3 scripts/claude_inbox.py done <id> --summary "..." --tasks <görev-id>,...` — tamamlandı + görevler bitti
- Oturuma "**<bağlantı adı> gelen kutusuna bak**" demek yeterli; istenirse zamanlanmış görevle düzenli baktırılabilir.

### 18. Not boyutu ve görev sırası
- Görsel yapıştırınca altına açılan notun yazı boyutu görselin genişliğine göre ayarlanır (genişlik / 24,
  en az seçili yazı boyutu, en çok 160) — büyük ekran görüntülerinde de okunur (`autoNote.ts`).
- Görev listelerinde en son eklenen en üstte (Görevler, Bugün listesi, tahta paneli). Tarih gruplarında
  (Gecikmiş/Bugün/Yakında) en yakın tarih üstte; görselin yanındaki görev kartı eskiden yeniye kalır.

### 19. Yeni giriş ekranı ve gizli yönetici paneli
- Giriş/kayıt ekranı (`src/features/auth/AuthShell.tsx`, `auth.css`): geniş ekranda solda tanıtım paneli;
  "Giriş yap / Kaydol" sekmesi, kayıtta 3 adım (E-posta → Kod → Şifre), 6 kutulu kod alanı (6. hanede
  kendiliğinden doğrular), 60 sn sonra "Kodu tekrar gönder", şifreyi göster/gizle, son kullanılan e-posta
  hatırlanır (`et.lastEmail`). Şifre ekranında tek şifre alanı + güç çubuğu.
- Yönetici paneli: `/yonetim` (sitede bağlantısı yok; yönetici olmayan "404" görür). Sekmeler: Genel bakış
  (sayılar + 30 günlük grafikler), Kullanıcılar (arama, sıralama, Excel/CSV), kullanıcı ayrıntısı (ekipler →
  projeler → tahtalar, son görevler/notlar, cihazlar), Hareketler, Ayarlar.
- Veritabanı: `supabase/migrations/20261218000015_yonetim.sql` — `app_admins`, `admin_settings`, `admin_*`
  fonksiyonları (yalnız yönetici çağırabilir). Yönetici eklemek (kimlik koda yazılmaz):
  `python3 scripts/sql.py -c "insert into public.app_admins(user_id) values ('<auth kullanıcı id>')"`
- Yeni kayıt e-postası: `profiles` tablosuna kayıt düşünce `kick_admin_notify` → Edge Function
  `admin-notify` (push-tick ile aynı `PUSH_CRON_SECRET` sırrıyla korunur) → Resend. Resend anahtarı ve alıcı
  panelin Ayarlar sekmesinden girilir (`admin_settings`, istemciye geri dönmez). Yayın:
  `curl -X POST "https://api.supabase.com/v1/projects/<ref>/functions/deploy?slug=admin-notify" -H "Authorization: Bearer <token>" --form-string 'metadata={"entrypoint_path":"index.ts","name":"admin-notify","verify_jwt":false}' -F "file=@supabase/functions/admin-notify/index.ts"`
- **Claude'a gönder → herhangi bir Claude oturumu (herkes için):** Gönderince pencerede hazır bir metin çıkar
  ("Metni kopyala"); kullanıcı onu kendi Claude Code oturumuna yapıştırır. Metin yalnız `curl` kullanır: Edge
  Function `claude-inbox` pakete özel `access_key` ile (`x-inbox-key` başlığı) zip'i verir ve `POST` ile
  "tamamlandı" + özet + görevleri işaretler (`supabase/migrations/20261219000016_claude_anahtar.sql`,
  `supabase/functions/claude-inbox/index.ts`, JWT doğrulaması kapalı, yayın komutu admin-notify ile aynı). Anahtar
  yalnız o paketi açar; paket bitince/iptal edilince ya da 14 gün sonra geçersiz. Bulut oturumunda ağ kısıtlıysa
  `cdyvutzblzepvwkjcwhg.supabase.co` izinli olmalı. `scripts/claude_inbox.py` (proje sahibi için, yönetim token'ıyla)
  çalışmaya devam eder.
