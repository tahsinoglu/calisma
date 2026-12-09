"""musved logo üreticisi (C2 · Fırça yayı).

Çalıştırma:  python3 brand/uret.py <outfit-700.woff2>
Çıktı:       brand/logo/ altında SVG, PNG ve favicon dosyaları.
Gerekenler:  pip install fonttools brotli cairosvg pillow
Yazı, Outfit Bold glifleri vektöre çevrilerek gömülür; SVG'ler fonta bağımlı değildir.
"""
import io
import os
import sys

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

INK = "#1b1b1f"
MOR = "#6965db"
BEYAZ = "#ffffff"

KOK = os.path.dirname(os.path.abspath(__file__))
CIKTI = os.path.join(KOK, "logo")


# ---------------------------------------------------------------- yazı
def yazi_yollari(font_yolu, metin="musved", izleme=-0.02):
    """Metni tek bir SVG yoluna çevirir. Birim: em=1000, taban çizgisi y=0, yukarı negatif."""
    f = TTFont(font_yolu)
    upm = f["head"].unitsPerEm
    k = 1000 / upm
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    hmtx = f["hmtx"]
    x = 0.0
    parcalar = []
    u_kutu = None
    for i, ch in enumerate(metin):
        ad = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[ad].draw(TransformPen(pen, (k, 0, 0, -k, x, 0)))
        parcalar.append(pen.getCommands())
        if ch == "u" and u_kutu is None:
            bp = BoundsPen(gs)
            gs[ad].draw(bp)
            x0, y0, x1, y1 = bp.bounds
            u_kutu = (x + x0 * k, -y1 * k, x + x1 * k, -y0 * k)
        x += hmtx[ad][0] * k + izleme * 1000
    x -= izleme * 1000
    xh = f["OS/2"].sxHeight * k
    return " ".join(parcalar), x, xh, u_kutu


# ---------------------------------------------------------------- yay
def firca_yayi(cx, taban, genislik, yukseklik, kalinlik, egim=0.0):
    """Ortası dolgun, uçları sivri tek darbe. taban: uçların y'si."""
    yg = genislik / 2
    x0, x1 = cx - yg, cx + yg
    y0, y1 = taban + egim, taban - egim
    dis = taban - 2 * yukseklik
    ic = taban - 2 * (yukseklik - kalinlik)
    return (f"M{x0:.1f} {y0:.1f}"
            f"Q{cx:.1f} {dis:.1f} {x1:.1f} {y1:.1f}"
            f"Q{cx:.1f} {ic:.1f} {x0:.1f} {y0:.1f}Z")


# ---------------------------------------------------------------- ikon
def ikon_govdesi(boyut=512):
    """İkon için simetrik U ve üstündeki yay (512'lik tuval)."""
    s = boyut / 512
    u = (f"M{164*s:.1f} {214*s:.1f}V{292*s:.1f}"
         f"a{92*s:.1f} {92*s:.1f} 0 0 0 {184*s:.1f} 0V{214*s:.1f}")
    yay = firca_yayi(256 * s, 166 * s, 196 * s, 40 * s, 30 * s)
    return u, 64 * s, yay


def ikon_svg(zemin, u_renk, yay_renk, koseli=True, kenar=None, olcek=1.0):
    u, kal, yay = ikon_govdesi()
    rx = 112 if koseli else 0
    kenar_svg = (f'<rect x="4" y="4" width="504" height="504" rx="108" fill="none" '
                 f'stroke="{kenar}" stroke-width="8"/>') if kenar else ""
    g_ac = g_kapa = ""
    if olcek != 1.0:
        g_ac = f'<g transform="translate(256 256) scale({olcek}) translate(-256 -256)">'
        g_kapa = "</g>"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<rect width="512" height="512" rx="{rx}" fill="{zemin}"/>{kenar_svg}'
            f'{g_ac}<path d="{u}" fill="none" stroke="{u_renk}" stroke-width="{kal}" '
            f'stroke-linecap="round"/><path d="{yay}" fill="{yay_renk}"/>{g_kapa}</svg>')


def ikon_kucuk_svg(zemin, u_renk, yay_renk):
    """16–32 px için: daha kalın U, daha kalın ve kısa yay (optik düzeltme)."""
    u = "M160 224V290a96 96 0 0 0 192 0V224"
    yay = firca_yayi(256, 170, 220, 50, 42)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<rect width="512" height="512" rx="112" fill="{zemin}"/>'
            f'<path d="{u}" fill="none" stroke="{u_renk}" stroke-width="76" stroke-linecap="round"/>'
            f'<path d="{yay}" fill="{yay_renk}"/></svg>')


# ---------------------------------------------------------------- yazı logosu
def yazi_logo(font, yazi_renk, yay_renk, zemin=None, yayli=True, pay=60):
    d, gen, xh, (ux0, uy0, ux1, uy1) = font
    ust = -xh - 230 if yayli else -xh - 40
    alt = 40
    yay = ""
    if yayli:
        ucx = (ux0 + ux1) / 2 - 18  # u'nun sayacına ortala (sağ sap düşülür)
        yay = f'<path d="{firca_yayi(ucx, -xh - 50, 330, 70, 52)}" fill="{yay_renk}"/>'
    x0, y0 = -pay, ust - pay
    w, h = gen + 2 * pay, (alt - ust) + 2 * pay
    zem = f'<rect x="{x0}" y="{y0}" width="{w:.0f}" height="{h:.0f}" fill="{zemin}"/>' if zemin else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0:.0f} {w:.0f} {h:.0f}">'
            f'{zem}<path d="{d}" fill="{yazi_renk}"/>{yay}</svg>'), (w, h)


def yatay_logo(font, yazi_renk, ikon_zemin, u_renk, yay_renk, zemin=None):
    d, gen, xh, (ux0, uy0, ux1, uy1) = font
    u, kal, yay = ikon_govdesi()
    ik = 900  # ikon boyu (yazı birimiyle)
    s = ik / 512
    bosluk = 220
    ty = -xh / 2 - ik / 2  # ikonu x-yüksekliğinin ortasına hizala
    w = ik + bosluk + gen
    pay = 60
    zem = (f'<rect x="{-pay}" y="{ty - pay:.0f}" width="{w + 2*pay:.0f}" height="{ik + 2*pay}" '
           f'fill="{zemin}"/>') if zemin else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pay} {ty - pay:.0f} {w + 2*pay:.0f} {ik + 2*pay}">'
            f'{zem}<g transform="translate(0 {ty:.1f}) scale({s})">'
            f'<rect width="512" height="512" rx="112" fill="{ikon_zemin}"/>'
            f'<path d="{u}" fill="none" stroke="{u_renk}" stroke-width="{kal}" stroke-linecap="round"/>'
            f'<path d="{yay}" fill="{yay_renk}"/></g>'
            f'<path transform="translate({ik + bosluk} 0)" d="{d}" fill="{yazi_renk}"/></svg>')


def dikey_logo(font, yazi_renk, ikon_zemin, u_renk, yay_renk, zemin=None):
    d, gen, xh, _ = font
    u, kal, yay = ikon_govdesi()
    ik = 1000
    s = ik / 512
    bosluk = 160
    w = max(gen, ik)
    pay = 80
    ix = (w - ik) / 2
    tx = (w - gen) / 2
    ty = ik + bosluk + 760  # taban çizgisi (yazı yüksekliği ~ 760)
    h = ty + 30
    zem = f'<rect x="{-pay}" y="{-pay}" width="{w + 2*pay:.0f}" height="{h + 2*pay:.0f}" fill="{zemin}"/>' if zemin else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pay} {-pay} {w + 2*pay:.0f} {h + 2*pay:.0f}">'
            f'{zem}<g transform="translate({ix:.1f} 0) scale({s})">'
            f'<rect width="512" height="512" rx="112" fill="{ikon_zemin}"/>'
            f'<path d="{u}" fill="none" stroke="{u_renk}" stroke-width="{kal}" stroke-linecap="round"/>'
            f'<path d="{yay}" fill="{yay_renk}"/></g>'
            f'<path transform="translate({tx:.1f} {ty:.1f})" d="{d}" fill="{yazi_renk}"/></svg>')


# ---------------------------------------------------------------- yazma
def yaz(ad, svg):
    with open(os.path.join(CIKTI, ad), "w") as f:
        f.write(svg)


def png(svg, ad, genislik=None, yukseklik=None):
    cairosvg.svg2png(bytestring=svg.encode(), write_to=os.path.join(CIKTI, ad),
                     output_width=genislik, output_height=yukseklik)


def main():
    font = yazi_yollari(sys.argv[1])
    os.makedirs(os.path.join(CIKTI, "svg"), exist_ok=True)
    os.makedirs(os.path.join(CIKTI, "png"), exist_ok=True)
    os.makedirs(os.path.join(CIKTI, "favicon"), exist_ok=True)

    # 1) Yazı logosu
    yazilar = {
        "musved-yazi-koyu": (INK, MOR, None),          # açık zemin için
        "musved-yazi-acik": (BEYAZ, MOR, None),        # koyu zemin için
        "musved-yazi-mor-zemin": (BEYAZ, BEYAZ, None), # mor zemin için
        "musved-yazi-siyah": (INK, INK, None),         # tek renk
        "musved-yazi-beyaz": (BEYAZ, BEYAZ, None),     # tek renk ters
    }
    for ad, (yr, ar, z) in yazilar.items():
        svg, (w, h) = yazi_logo(font, yr, ar, z)
        yaz(f"svg/{ad}.svg", svg)
        png(svg, f"png/{ad}-2000.png", genislik=2000)

    # 2) Yatay ve dikey kilit (ikon + yazı)
    kilitler = {
        "musved-yatay-koyu": (INK, INK, BEYAZ, MOR),
        "musved-yatay-acik": (BEYAZ, BEYAZ, INK, MOR),
        "musved-yatay-mor": (BEYAZ, BEYAZ, INK, MOR),  # mor zemin için
    }
    for ad, (yr, iz, ur, ar) in kilitler.items():
        svg = yatay_logo(font, yr, iz, ur, ar)
        yaz(f"svg/{ad}.svg", svg)
        png(svg, f"png/{ad}-2400.png", genislik=2400)
        svg = dikey_logo(font, yr, iz, ur, ar)
        dad = ad.replace("yatay", "dikey")
        yaz(f"svg/{dad}.svg", svg)
        png(svg, f"png/{dad}-1600.png", genislik=1600)

    # 3) Uygulama ikonu
    ikonlar = {
        "musved-ikon-koyu": ikon_svg(INK, BEYAZ, MOR),
        "musved-ikon-acik": ikon_svg(BEYAZ, INK, MOR, kenar="#e4e4e7"),
        "musved-ikon-mor": ikon_svg(MOR, BEYAZ, BEYAZ),
    }
    for ad, svg in ikonlar.items():
        yaz(f"svg/{ad}.svg", svg)
        for b in (1024, 512, 192):
            png(svg, f"png/{ad}-{b}.png", b, b)

    # 4) Favicon ve PWA seti (koyu ikon esas)
    fav = os.path.join(CIKTI, "favicon")
    kucuk = ikon_kucuk_svg(INK, BEYAZ, MOR)
    yaz("favicon/favicon.svg", kucuk)
    cairosvg.svg2png(bytestring=kucuk.encode(), write_to=os.path.join(fav, "favicon-32.png"),
                     output_width=32, output_height=32)
    katmanlar = []
    for b in (16, 32, 48):
        buf = io.BytesIO()
        cairosvg.svg2png(bytestring=kucuk.encode(), write_to=buf, output_width=b, output_height=b)
        katmanlar.append(Image.open(io.BytesIO(buf.getvalue())).convert("RGBA"))
    katmanlar[-1].save(os.path.join(fav, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)],
                       append_images=katmanlar[:-1])
    ana = ikonlar["musved-ikon-koyu"]
    yaz("favicon/icon.svg", ana)
    for ad, b in (("icon-192.png", 192), ("icon-512.png", 512)):
        cairosvg.svg2png(bytestring=ana.encode(), write_to=os.path.join(fav, ad),
                         output_width=b, output_height=b)
    tam = ikon_svg(INK, BEYAZ, MOR, koseli=False)
    cairosvg.svg2png(bytestring=tam.encode(), write_to=os.path.join(fav, "apple-touch-icon.png"),
                     output_width=180, output_height=180)
    maske = ikon_svg(INK, BEYAZ, MOR, koseli=False, olcek=0.8)
    yaz("favicon/maskable.svg", maske)
    cairosvg.svg2png(bytestring=maske.encode(), write_to=os.path.join(fav, "maskable-512.png"),
                     output_width=512, output_height=512)
    print("tamam:", CIKTI)


if __name__ == "__main__":
    main()
