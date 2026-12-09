# Excalidraw kaynak koduna yapılan değişiklikler

Excalidraw kaynak kodu `excalidraw/packages/` altında tutulur. Kaynak:

- Depo: https://github.com/excalidraw/excalidraw (git uzak deposu adı: `upstream`)
- Commit: `f50332d53b64180fa3907308a477120cf9559632` (`master`, 8 Aralık 2026)
- Paket sürümü (package.json): `0.18.0`
- Alınan klasörler: `packages/{common,element,excalidraw,fractional-indexing,history,laser-pointer,math,sloppy}`
  (`excalidraw-app`, `examples`, `packages/utils` ve test klasörleri alınmadı.)
- Lisans: `excalidraw/LICENSE` (MIT, orijinali korunmuştur). Her alt paketteki LICENSE dosyaları da korunmuştur.

Kodda yaptığımız her değişiklik `// MUSVED:` yorumuyla işaretlidir (uygulamanın eski çalışma adı
döneminde `EKIP-TAHTASI` idi; hepsi `MUSVED` olarak değiştirildi). Hepsini bulmak için:

```bash
grep -rn "MUSVED" excalidraw/
```

## Değişiklik listesi

| # | Dosya | Ne değişti | Neden |
|---|---|---|---|
| 1 | `packages/excalidraw/fonts/ExcalidrawFontFace.ts` (`createUrls`) | Yazı tiplerinin `esm.sh` CDN'inden indirilmesi yedeği kaldırıldı; varlık yolu yoksa kendi alan adımız kullanılıyor. | Uygulama yalnızca kendi sunucumuz ve Supabase ile konuşmalı. |
| 2 | `packages/excalidraw/types.ts` (`ExcalidrawProps`) + `packages/excalidraw/index.tsx` | Yeni prop: `onImagesInserted(imageElements)`. `index.tsx` bu prop'u `App`'e iletir; `types.ts`'e `ExcalidrawImageElement` tipi import edildi. | Yapıştırılan görsellerin altına otomatik not kutusu açmak için görsellerin tuvale yerleştiği anı bilmemiz gerekiyor; dışa açık API'de böyle bir olay yok. |
| 3 | `packages/excalidraw/components/App.tsx` (`insertImages`) | Görseller yerleştirilip `actionFinalize` çalıştıktan sonra `this.props.onImagesInserted?.(positioned)` çağrılıyor. | 2 numaralı prop'un tetiklendiği yer. Yapıştırma, sürükle-bırak ve görsel aracı aynı fonksiyondan geçer. |
| 4 | `packages/excalidraw/types.ts` (`ExcalidrawImperativeAPI`) + `components/App.tsx` (`createExcalidrawAPI`) | API'ye `startTextEditing(opts)` eklendi (iç `this.text.startTextEditing`'i çağırır). | Oluşturduğumuz not kutusunu imleç içinde, yazmaya hazır açmak için. Dışa açık API'de metin düzenlemeyi başlatan bir yol yok. |
| 5 | `packages/element/src/stickyNote.ts` (`MONTHS`) | Not kağıdının altındaki oluşturma tarihi Türkçe ay kısaltmalarıyla yazılıyor ("9 Dec" yerine "9 Ara"). | Paket dil ayarı almıyor, ay adları sabit İngilizce; arayüz Türkçe. |
| 6 | `packages/excalidraw/locales/tr-TR.json` | Türkçe dosyada eksik/boş kalan 89 metin çevrildi (not kağıdı, yazı tipi listesi, renk seçici, dosya bırakma, Mermaid, seçim kutusu tercihi vb.). JSON'a yorum yazılamadığı için `MUSVED` işareti yok. | Arayüzde İngilizce kalan yazılar Türkçe olsun. Güncellemede: yeni sürümün `tr-TR.json`'u bizimkinden eksikse anahtarlar korunmalı (eksikleri bulmak için `en.json` ile karşılaştırın). |

## Güncelleme nasıl yapılır (gerekirse)

1. `git fetch upstream`
2. Yukarıdaki commit ile yeni commit arasındaki farkı `packages/` için çıkarın:
   `git diff f50332d..upstream/master -- packages/ > yama.diff`
3. Yamayı `excalidraw/` altına uygulayın (`git apply --directory=excalidraw yama.diff`), çakışmaları elle çözün.
4. Bu tablodaki değişikliklerin hâlâ yerinde olduğunu `grep MUSVED` ile kontrol edin.
5. Bu dosyadaki commit kimliğini güncelleyin.
