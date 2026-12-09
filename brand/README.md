# musved · logo (C2 · Fırça yayı)

Sunum: `sunum.pdf` / `sunum.png` / `sunum.html`

| Klasör | İçerik |
|---|---|
| `logo/svg/` | Ana dosyalar (vektör, fonttan bağımsız). Web ve baskı için bunları kullanın. |
| `logo/png/` | Hazır PNG'ler (şeffaf zemin, yüksek çözünürlük). |
| `logo/favicon/` | `favicon.ico`, `favicon.svg` (küçük boy çizimi), PWA ikonları, `apple-touch-icon.png`, `maskable`. |

Adlandırma: `yazi` = sadece yazı, `yatay` / `dikey` = ikon + yazı, `ikon` = uygulama ikonu.
`koyu` açık zemin içindir, `acik` koyu zemin içindir, `mor` mor zemin içindir.
`siyah` / `beyaz` tek renk sürümlerdir. `musved-yazi-animasyon.svg` yayı fırçayla çizer.

Renkler: mürekkep `#1B1B1F`, yay moru `#6965DB`, kâğıt `#FFFFFF`. Yazı: Outfit Bold.

Yeniden üretmek: `python3 brand/uret.py <outfit-latin-700-normal.woff2> && python3 brand/sunum.py`
(`pip install fonttools brotli cairosvg pillow`, font: `npm pack @fontsource/outfit`).
