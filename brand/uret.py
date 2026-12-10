"""musved logo seti ve kullanım kılavuzu üreticisi (C2 · Fırça yayı).

    pip install fonttools brotli cairosvg pillow
    python3 brand/uret.py            # logo dosyaları + kılavuz HTML
    node brand/kilavuz/pdf.cjs        # kılavuz PDF (Playwright)

Çıktı:
    brand/logo/svg/       ana vektör dosyaları (fonttan bağımsız)
    brand/logo/png/       şeffaf zeminli PNG'ler
    brand/logo/favicon/   favicon.ico, favicon.svg, PWA ikonları
    brand/kilavuz/        musved-logo-kilavuzu.html / .pdf

Yapı kuralları (kılavuzdaki "Yapı ve hizalama" sayfasıyla aynı):
    * Yay, u'nun iki sapının tam ortasına ortalanır.
    * Yayın uçları sapların orta çizgilerine oturur (kiriş = sap ortaları arası).
    * Yay uçları u'nun tepesinden x-yüksekliğinin %23'ü kadar yukarıdadır.
    * İkonda aynı kurallar geçerlidir; U ve yay birlikte tuvalin ortasındadır.
"""
import io
import os

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

INK, MOR, BEYAZ, KENAR = "#1c1c1e", "#5b5bd5", "#ffffff", "#e4e4e7"
KOK = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(KOK, "kilavuz", "fonts")
LOGO = os.path.join(KOK, "logo")


# ------------------------------------------------------------------ geometri
def hilal(cx, taban, kiris, sehim, kalinlik):
    """Ay biçimli yay: iki çember yayı; uçlar sivri, ortası `kalinlik` kadar dolgun."""
    y = kiris / 2
    r_dis = (y * y + sehim * sehim) / (2 * sehim)
    s_ic = sehim - kalinlik
    r_ic = (y * y + s_ic * s_ic) / (2 * s_ic)
    return (f"M{cx - y:.1f} {taban:.1f}A{r_dis:.1f} {r_dis:.1f} 0 0 1 {cx + y:.1f} {taban:.1f}"
            f"A{r_ic:.1f} {r_ic:.1f} 0 0 0 {cx - y:.1f} {taban:.1f}Z")


class Yazi:
    """'musved' kelimesinin vektörü ve u harfinin ölçüleri (font birimi, SVG ekseni: yukarı negatif)."""

    def __init__(self, agirlik, metin="musved"):
        f = TTFont(os.path.join(FONT, f"outfit-latin-{agirlik}-normal.woff2"))
        gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
        self.xh = f["OS/2"].sxHeight
        x, d = 0.0, []
        tum = BoundsPen(gs)
        self.saplar = None
        for ch in metin:
            ad = cmap[ord(ch)]
            pen = SVGPathPen(gs)
            gs[ad].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
            d.append(pen.getCommands())
            gs[ad].draw(TransformPen(tum, (1, 0, 0, 1, x, 0)))
            if ch == "u" and self.saplar is None:
                rp = RecordingPen()
                gs[ad].draw(rp)
                ust = sorted({p[0] for _, a in rp.value for p in a if p[1] >= self.xh - 1})
                # [sol sap dış, sol sap iç, sağ sap iç, sağ sap dış]
                self.saplar = [x + v for v in ust]
            x += hmtx[ad][0]
        self.d = " ".join(d)
        x0, y0, x1, y1 = tum.bounds
        self.sol, self.sag, self.ust, self.alt = x0, x1, -y1, -y0
        s = self.saplar
        self.u_orta = (s[0] + s[3]) / 2
        self.sap_ortalari = ((s[0] + s[1]) / 2, (s[2] + s[3]) / 2)

    def path(self, renk, tx=0, ty=0):
        return f'<path transform="translate({tx:.1f} {ty:.1f})" d="{self.d}" fill="{renk}"/>'


def yazi_yay_olcu(y):
    a = -y.ust  # d'nin tepesi
    return dict(cx=y.u_orta, taban=-1.23 * y.xh,
                kiris=y.sap_ortalari[1] - y.sap_ortalari[0],
                sehim=0.105 * a, kalinlik=0.058 * a)


def yazi_yayi(y):
    return hilal(**yazi_yay_olcu(y))


# İkon (512 tuval). U'nun sap ortaları 162.2 / 349.8; yay kirişi bu aralık kadar.
IKON = dict(sol=162.2, sag=349.8, ust=211.5, kavis=284.7, r=93.8, kal=54,
            yay_taban=163.5, yay_sehim=57, yay_kal=32)
# 32 px ve altı için optik düzeltme: daha kalın U ve yay, aynı yapı kuralı.
KUCUK = dict(sol=166, sag=346, ust=218, kavis=286, r=90, kal=76,
             yay_taban=164, yay_sehim=66, yay_kal=48)


def ikon_ici(u_renk, yay_renk, k=IKON):
    u = (f'<path d="M{k["sol"]} {k["ust"]}V{k["kavis"]}a{k["r"]} {k["r"]} 0 0 0 '
         f'{k["sag"] - k["sol"]:.1f} 0V{k["ust"]}" fill="none" stroke="{u_renk}" '
         f'stroke-width="{k["kal"]}" stroke-linecap="round"/>')
    yay = hilal((k["sol"] + k["sag"]) / 2, k["yay_taban"], k["sag"] - k["sol"],
                k["yay_sehim"], k["yay_kal"])
    return u + f'<path d="{yay}" fill="{yay_renk}"/>'


# Gradyan zemin: sol üstte açık mor, sağ altta derin mor (deneme sürümü)
GRADYAN = ("#7c7cf0", MOR, "#4636b8")


def zemin_dolgu(zemin, kimlik="g"):
    """Düz renk ya da GRADYAN için (defs, fill) döndürür."""
    if isinstance(zemin, tuple):
        a, b, c = zemin
        defs = (f'<defs><linearGradient id="{kimlik}" x1="0" y1="0" x2="1" y2="1">'
                f'<stop offset="0" stop-color="{a}"/><stop offset=".5" stop-color="{b}"/>'
                f'<stop offset="1" stop-color="{c}"/></linearGradient></defs>')
        return defs, f"url(#{kimlik})"
    return "", zemin


def ikon(zemin, u_renk, yay_renk, kenar=False, rx=112, k=IKON, olcek=1.0):
    defs, dolgu = zemin_dolgu(zemin)
    ken = (f'<rect x="4" y="4" width="504" height="504" rx="{rx - 4}" fill="none" '
           f'stroke="{KENAR}" stroke-width="8"/>') if kenar else ""
    ic = ikon_ici(u_renk, yay_renk, k)
    if olcek != 1.0:
        ic = f'<g transform="translate(256 256) scale({olcek}) translate(-256 -256)">{ic}</g>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'{defs}<rect width="512" height="512" rx="{rx}" fill="{dolgu}"/>{ken}{ic}</svg>')


def ikon_grup(x, y, boy, zemin, u_renk, yay_renk):
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({boy / 512:.4f})">'
            f'<rect width="512" height="512" rx="112" fill="{zemin}"/>{ikon_ici(u_renk, yay_renk)}</g>')


# ------------------------------------------------------------------ yerleşimler
def svg(vb, ic):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" '
            f'viewBox="{" ".join(f"{v:.0f}" for v in vb)}">{ic}</svg>')


def yazi_logo(y, yazi_renk, yay_renk):
    return svg((y.sol, y.ust, y.sag - y.sol, y.alt - y.ust),
               y.path(yazi_renk) + f'<path d="{yazi_yayi(y)}" fill="{yay_renk}"/>')


def yatay(y, yazi_renk, zemin, u_renk, yay_renk):
    """İkon = yazı yüksekliğinin (d'nin tepesi–taban) 2,15 katı; boşluk = ikonun %30'u; dikeyde ortalı."""
    boy = 2.15 * -y.ust
    iy = y.ust / 2 - boy / 2
    tx = boy * 1.30 - y.sol
    return svg((0, iy, tx + y.sag, boy),
               ikon_grup(0, iy, boy, zemin, u_renk, yay_renk) + y.path(yazi_renk, tx))


def dikey(y, yazi_renk, zemin, u_renk, yay_renk):
    """İkon = yazı yüksekliğinin 3 katı; boşluk = ikonun %25'i; yatayda ortalı."""
    yuk = -y.ust
    boy = 3.0 * yuk
    gen = y.sag - y.sol
    w = max(gen, boy)
    ty = boy * 1.25 + yuk
    return svg((0, 0, w, ty + y.alt),
               ikon_grup((w - boy) / 2, 0, boy, zemin, u_renk, yay_renk)
               + y.path(yazi_renk, (w - gen) / 2 - y.sol, ty))


def dosyalar():
    y7, y6 = Yazi(700), Yazi(600)
    return y7, y6, {
        "musved-yazi-renkli": yazi_logo(y7, INK, MOR),
        "musved-yazi-renkli-koyu-zemin": yazi_logo(y7, BEYAZ, MOR),
        "musved-yazi-beyaz": yazi_logo(y7, BEYAZ, BEYAZ),
        "musved-yazi-siyah": yazi_logo(y7, INK, INK),
        "musved-yatay-renkli": yatay(y6, INK, MOR, BEYAZ, BEYAZ),
        "musved-yatay-koyu-zemin": yatay(y6, BEYAZ, MOR, BEYAZ, BEYAZ),
        "musved-dikey-renkli": dikey(y6, INK, MOR, BEYAZ, BEYAZ),
        "musved-dikey-koyu-zemin": dikey(y6, BEYAZ, MOR, BEYAZ, BEYAZ),
        "musved-ikon-mor": ikon(MOR, BEYAZ, BEYAZ),
        "musved-ikon-gradyan": ikon(GRADYAN, BEYAZ, BEYAZ),
        "musved-ikon-koyu": ikon(INK, BEYAZ, MOR),
        "musved-ikon-acik": ikon(BEYAZ, INK, MOR, kenar=True),
        "musved-ikon-kucuk": ikon(MOR, BEYAZ, BEYAZ, k=KUCUK),
    }


def png_yaz(s, yol, w=None, h=None):
    cairosvg.svg2png(bytestring=s.encode(), write_to=yol, output_width=w, output_height=h)


def yaz_hepsi(s):
    for k in ("svg", "png", "favicon"):
        os.makedirs(os.path.join(LOGO, k), exist_ok=True)
    for ad, icerik in s.items():
        open(os.path.join(LOGO, "svg", ad + ".svg"), "w").write(icerik)
        if ad == "musved-ikon-kucuk":
            continue
        if ad.startswith("musved-ikon"):
            png_yaz(icerik, os.path.join(LOGO, "png", f"{ad}-1024.png"), 1024, 1024)
        else:
            png_yaz(icerik, os.path.join(LOGO, "png", f"{ad}-2000.png"), 2000)

    fav = os.path.join(LOGO, "favicon")
    kucuk = s["musved-ikon-kucuk"]
    open(os.path.join(fav, "favicon.svg"), "w").write(kucuk)
    katman = []
    for b in (16, 32, 48):
        buf = io.BytesIO()
        cairosvg.svg2png(bytestring=kucuk.encode(), write_to=buf, output_width=b, output_height=b)
        katman.append(Image.open(io.BytesIO(buf.getvalue())).convert("RGBA"))
    katman[2].save(os.path.join(fav, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)],
                   append_images=katman[:2])
    ana = s["musved-ikon-mor"]
    open(os.path.join(fav, "icon.svg"), "w").write(ana)
    png_yaz(ana, os.path.join(fav, "icon-192.png"), 192, 192)
    png_yaz(ana, os.path.join(fav, "icon-512.png"), 512, 512)
    png_yaz(ikon(MOR, BEYAZ, BEYAZ, rx=0), os.path.join(fav, "apple-touch-icon.png"), 180, 180)
    maske = ikon(MOR, BEYAZ, BEYAZ, rx=0, olcek=0.8)
    open(os.path.join(fav, "maskable.svg"), "w").write(maske)
    png_yaz(maske, os.path.join(fav, "maskable-512.png"), 512, 512)


if __name__ == "__main__":
    import sys
    sys.path.insert(0, KOK)
    import kilavuz

    y7, y6, s = dosyalar()
    yaz_hepsi(s)
    kilavuz.uret(y7, y6, s)
    print("tamam")
