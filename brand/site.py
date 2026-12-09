"""Sitedeki logo ve PWA dosyalarını marka kaynağından üretir.

    python3 brand/site.py

Yazar:
    public/favicon.ico
    public/icons/        favicon.svg, icon-192/512, maskable-192/512, monochrome-512,
                         badge-96, apple-touch-icon, splash/*.png (iOS açılış ekranları)
    src/ui/Logo.tsx      yazı logosu bileşeni (vektör, yazı rengi currentColor)
    index.html içindeki iOS açılış ekranı bağlantıları (işaretli blok)
"""
import io
import os
import re

import cairosvg
from PIL import Image

import uret
from uret import BEYAZ, INK, KUCUK, MOR, ikon, ikon_ici, yazi_yayi

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(KOK, "public")
IKON = os.path.join(PUB, "icons")
ACIK_ZEMIN, KOYU_ZEMIN = "#ffffff", "#121212"  # index.html theme-color ile aynı

# iOS açılış ekranları: (css genişlik, css yükseklik, piksel oranı)
EKRANLAR = [
    (440, 956, 3), (402, 874, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3),
    (390, 844, 3), (375, 812, 3), (414, 896, 2), (375, 667, 2),
    (820, 1180, 2), (834, 1194, 2), (1024, 1366, 2),
]


def png(svg, w, h=None):
    return cairosvg.svg2png(bytestring=svg.encode(), output_width=w, output_height=h or w)


def kaydet(ad, veri):
    yol = os.path.join(IKON, ad)
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    with open(yol, "wb") as f:
        f.write(veri)


def tek_renk(renk="#ffffff", olcek=1.0):
    """Zeminsiz, tek renk U + yay (Android tema ikonu ve bildirim rozeti)."""
    # Tek renkte yay U'ya karışmasın diye biraz daha yukarıda
    ic = ikon_ici(renk, renk, dict(KUCUK, yay_taban=KUCUK["yay_taban"] - 18))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<g transform="translate(256 256) scale({olcek}) translate(-256 -256)">{ic}</g></svg>')


def acilis(y, w, h, koyu):
    zemin = KOYU_ZEMIN if koyu else ACIK_ZEMIN
    yazi = BEYAZ if koyu else INK
    ik = min(w, h) * 0.26
    ix, iy = (w - ik) / 2, (h - ik) / 2 - h * 0.03
    s = ik / 512
    # Alttaki yazı logosu: genişlik ekranın %22'si
    gen = min(w, h) * 0.22
    lw, lh = y.sag - y.sol, y.alt - y.ust
    ls = gen / lw
    lx, ly = (w - gen) / 2, h - h * 0.07 - lh * ls
    ust_kenar = 'stroke="#ffffff" stroke-opacity=".14" stroke-width="5"' if koyu else 'stroke="none"'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'
            f'<rect width="{w}" height="{h}" fill="{zemin}"/>'
            f'<g transform="translate({ix:.1f} {iy:.1f}) scale({s:.4f})">'
            f'<rect width="512" height="512" rx="112" fill="{INK}" {ust_kenar}/>{ikon_ici(BEYAZ, MOR)}</g>'
            f'<g transform="translate({lx:.1f} {ly:.1f}) scale({ls:.5f}) translate({-y.sol:.1f} {-y.ust:.1f})">'
            f'{y.path(yazi)}<path d="{yazi_yayi(y)}" fill="{MOR}"/></g></svg>')


def logo_tsx(y):
    vb = f"{y.sol:.0f} {y.ust:.0f} {y.sag - y.sol:.0f} {y.alt - y.ust:.0f}"
    yuk = (y.alt - y.ust) / 1000
    return f'''// Bu dosya brand/site.py ile üretilir; elle düzenlemeyin.
/** musved yazı logosu (C2 · Fırça yayı). Yazı rengi `color`, yay rengi `--logo-yay`. Boyut `font-size` ile ayarlanır. */
export function Logo({{ className = "" }}: {{ className?: string }}) {{
  return (
    <svg
      className={{"et-logo " + className}}
      viewBox="{vb}"
      style={{{{ height: "{yuk:.3f}em", width: "auto" }}}}
      role="img"
      aria-label="musved"
    >
      <path fill="currentColor" d="{y.d}" />
      <path fill="var(--logo-yay, {MOR})" d="{yazi_yayi(y)}" />
    </svg>
  );
}}
'''


def index_html():
    yol = os.path.join(KOK, "index.html")
    html = open(yol).read()
    satirlar = []
    for w, h, d in EKRANLAR:
        for koyu in (False, True):
            renk = "dark" if koyu else "light"
            satirlar.append(
                f'    <link rel="apple-touch-startup-image" href="/icons/splash/{renk}-{w * d}x{h * d}.png" '
                f'media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {d}) '
                f'and (orientation: portrait) and (prefers-color-scheme: {renk})" />')
    blok = ("    <!-- ios-acilis:basla (brand/site.py üretir) -->\n" + "\n".join(satirlar)
            + "\n    <!-- ios-acilis:bitir -->")
    if "ios-acilis:basla" in html:
        html = re.sub(r"    <!-- ios-acilis:basla.*?ios-acilis:bitir -->", blok, html, flags=re.S)
    else:
        html = html.replace('    <meta name="apple-mobile-web-app-capable"', blok + '\n    <meta name="apple-mobile-web-app-capable"')
    open(yol, "w").write(html)


def main():
    y7 = uret.Yazi(700)

    # Sekme simgesi: 32 px altı için küçük boy çizim
    kucuk = ikon(INK, BEYAZ, MOR, k=KUCUK)
    kaydet("favicon.svg", kucuk.encode())
    katman = [Image.open(io.BytesIO(png(kucuk, b))).convert("RGBA") for b in (16, 32, 48)]
    katman[2].save(os.path.join(PUB, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)],
                   append_images=katman[:2])

    # Uygulama ikonları
    ana = ikon(INK, BEYAZ, MOR)
    for b in (192, 512):
        kaydet(f"icon-{b}.png", png(ana, b))
    maske = ikon(INK, BEYAZ, MOR, rx=0, olcek=0.8)  # içerik %80 güvenli alanda
    for b in (192, 512):
        kaydet(f"maskable-{b}.png", png(maske, b))
    kaydet("apple-touch-icon.png", png(ikon(INK, BEYAZ, MOR, rx=0), 180))
    kaydet("monochrome-512.png", png(tek_renk(olcek=0.8), 512))
    kaydet("badge-96.png", png(tek_renk(olcek=1.15), 96))

    # iOS açılış ekranları
    for w, h, d in EKRANLAR:
        for koyu in (False, True):
            ad = f"splash/{'dark' if koyu else 'light'}-{w * d}x{h * d}.png"
            kaydet(ad, png(acilis(y7, w * d, h * d, koyu), w * d, h * d))

    open(os.path.join(KOK, "src", "ui", "Logo.tsx"), "w").write(logo_tsx(y7))
    index_html()
    print("tamam")


if __name__ == "__main__":
    main()
