# musved · marka

- **Kılavuz:** `kilavuz/musved-logo-kilavuzu.pdf` (10 sayfa, A4 yatay)
- **Logo dosyaları:** `logo/svg/` (ana), `logo/png/`, `logo/favicon/`

Yeniden üretmek (ölçü değişikliği yalnız `uret.py`'den yapılır):

```bash
pip install fonttools brotli cairosvg pillow
python3 brand/uret.py
node brand/kilavuz/pdf.cjs
```

Font: Outfit (SIL OFL 1.1), `kilavuz/fonts/` içinde.
