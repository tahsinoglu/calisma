"""musved · C2 Fırça yayı — PDF'teki C2 ölçülerinden birebir çizim.

python3 brand/c2.py <outfit-files-klasoru> onizleme   -> brand/c2-onizleme.html (tek sayfa)
python3 brand/c2.py <outfit-files-klasoru> dosyalar   -> brand/logo/*.svg
Outfit: `npm pack @fontsource/outfit`, files/outfit-latin-{600,700}-normal.woff2
"""
import os
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

INK, MOR, BEYAZ, KENAR = "#1c1c1e", "#5b5bd5", "#ffffff", "#e4e4e7"
KOK = os.path.dirname(os.path.abspath(__file__))


def hilal(cx, taban, kiris, sehim, kalinlik):
    """Ay biçimli yay: iki çember yayı, uçlar sivri, ortası `kalinlik` kadar dolgun."""
    y = kiris / 2
    r_dis = (y * y + sehim * sehim) / (2 * sehim)
    s_ic = sehim - kalinlik
    r_ic = (y * y + s_ic * s_ic) / (2 * s_ic)
    return (f"M{cx - y:.1f} {taban:.1f}A{r_dis:.1f} {r_dis:.1f} 0 0 1 {cx + y:.1f} {taban:.1f}"
            f"A{r_ic:.1f} {r_ic:.1f} 0 0 0 {cx - y:.1f} {taban:.1f}Z")


class Yazi:
    def __init__(self, yol, metin="musved"):
        f = TTFont(yol)
        gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
        x, d, self.u = 0.0, [], None
        bp_all = BoundsPen(gs)
        for ch in metin:
            ad = cmap[ord(ch)]
            pen = SVGPathPen(gs)
            gs[ad].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
            d.append(pen.getCommands())
            gs[ad].draw(TransformPen(bp_all, (1, 0, 0, 1, x, 0)))
            if ch == "u" and self.u is None:
                bp = BoundsPen(gs)
                gs[ad].draw(bp)
                self.u = (x + bp.bounds[0], x + bp.bounds[2])
            x += hmtx[ad][0]
        self.d = " ".join(d)
        x0, y0, x1, y1 = bp_all.bounds
        self.sol, self.sag, self.ust, self.alt = x0, x1, -y1, -y0  # SVG ekseninde
        self.xh = f["OS/2"].sxHeight

    def path(self, renk, tx=0, ty=0):
        return f'<path transform="translate({tx:.1f} {ty:.1f})" d="{self.d}" fill="{renk}"/>'


# ------------------------------------------------------------- C2 ölçüleri (PDF'ten)
def yazi_yayi(y):
    """Yazı logosunda u'nun üstündeki yay. Birim: font birimi (x-yüksekliği = y.xh)."""
    a = -y.ust  # yükselen (d'nin tepesi)
    cx = (y.u[0] + y.u[1]) / 2 + 0.02 * a
    # Uçlar u'nun tepesinden x-yüksekliğinin %23'ü kadar yukarıda
    return hilal(cx, -1.23 * y.xh, 0.47 * a, 0.115 * a, 0.06 * a)


def ikon_ici(u_renk, yay_renk):
    """512'lik ikon tuvalinde U ve yay."""
    return (f'<path d="M161.5 231.5V304.7a93.8 93.8 0 0 0 187.6 0V231.5" fill="none" '
            f'stroke="{u_renk}" stroke-width="54" stroke-linecap="round"/>'
            f'<path d="{hilal(255.3, 183.5, 162, 51, 30)}" fill="{yay_renk}"/>')


def ikon(zemin, u_renk, yay_renk, kenar=False, rx=112):
    k = (f'<rect x="3" y="3" width="506" height="506" rx="{rx - 3}" fill="none" '
         f'stroke="{KENAR}" stroke-width="6"/>') if kenar else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<rect width="512" height="512" rx="{rx}" fill="{zemin}"/>{k}{ikon_ici(u_renk, yay_renk)}</svg>')


def yazi_logo(y, yazi_renk, yay_renk, pay=None):
    pay = 0.25 * y.xh if pay is None else pay
    ust = y.ust
    x0, y0 = y.sol - pay, ust - pay
    w, h = (y.sag - y.sol) + 2 * pay, (y.alt - ust) + 2 * pay
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {w:.0f} {h:.0f}">'
            f'{y.path(yazi_renk)}<path d="{yazi_yayi(y)}" fill="{yay_renk}"/></svg>')


def ikon_grup(x, y, boy, zemin, u_renk, yay_renk):
    s = boy / 512
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s:.4f})">'
            f'<rect width="512" height="512" rx="112" fill="{zemin}"/>{ikon_ici(u_renk, yay_renk)}</g>')


def yatay(y, yazi_renk, zemin, u_renk, yay_renk):
    """PDF: ikon = 3,29 × x-yüksekliği, boşluk = ikonun %30'u, ikon yazının (üst uç–taban) ortasında."""
    boy = 3.29 * y.xh
    bos = 0.30 * boy
    orta = (y.ust + 0) / 2
    iy = orta - boy / 2
    tx = boy + bos - y.sol
    w = tx + y.sag
    pay = 0.12 * boy
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pay:.0f} {iy - pay:.0f} {w + 2*pay:.0f} {boy + 2*pay:.0f}">'
            f'{ikon_grup(0, iy, boy, zemin, u_renk, yay_renk)}{y.path(yazi_renk, tx)}</svg>')


def dikey(y, yazi_renk, zemin, u_renk, yay_renk):
    """PDF: ikon = 3,0 × yazı yüksekliği (üst uç–taban), boşluk = ikonun %25'i, ikisi ortalı."""
    yuk = -y.ust
    boy = 3.0 * yuk
    bos = 0.25 * boy
    gen = y.sag - y.sol
    w = max(gen, boy)
    ty = boy + bos + yuk
    pay = 0.12 * boy
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pay:.0f} {-pay:.0f} {w + 2*pay:.0f} {ty + y.alt + 2*pay:.0f}">'
            f'{ikon_grup((w - boy) / 2, 0, boy, zemin, u_renk, yay_renk)}'
            f'{y.path(yazi_renk, (w - gen) / 2 - y.sol, ty)}</svg>')


def setler(klasor):
    y7 = Yazi(os.path.join(klasor, "outfit-latin-700-normal.woff2"))
    y6 = Yazi(os.path.join(klasor, "outfit-latin-600-normal.woff2"))
    return {
        "musved-yazi-koyu": yazi_logo(y7, INK, MOR),
        "musved-yazi-acik": yazi_logo(y7, BEYAZ, MOR),
        "musved-yazi-mor": yazi_logo(y7, BEYAZ, BEYAZ),
        "musved-yazi-siyah": yazi_logo(y7, INK, INK),
        "musved-yatay-koyu": yatay(y6, INK, INK, BEYAZ, MOR),
        "musved-yatay-acik": yatay(y6, BEYAZ, BEYAZ, INK, MOR),
        "musved-dikey-koyu": dikey(y6, INK, INK, BEYAZ, MOR),
        "musved-dikey-acik": dikey(y6, BEYAZ, BEYAZ, INK, MOR),
        "musved-ikon-koyu": ikon(INK, BEYAZ, MOR),
        "musved-ikon-acik": ikon(BEYAZ, INK, MOR, kenar=True),
        "musved-ikon-mor": ikon(MOR, BEYAZ, BEYAZ),
    }


def onizleme(s):
    def kutu(ad, h, cls=""):
        return f'<div class="k {cls}"><div class="lg" style="height:{h}px">{s[ad]}</div></div>'
    return f"""<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>musved · C2</title>
<style>body{{margin:0;background:#f4f4f6;font-family:Inter,system-ui,sans-serif;color:#1b1b1f}}
main{{max-width:1040px;margin:0 auto;padding:48px 40px 56px}}h1{{font-size:30px;margin:0 0 6px;letter-spacing:-.02em}}
p{{margin:0;color:#55555c}}h2{{font-size:15px;margin:36px 0 12px}}
.g{{display:grid;gap:16px}}.g3{{grid-template-columns:repeat(3,1fr)}}.g2{{grid-template-columns:1fr 1fr}}
.k{{background:#fff;border-radius:16px;min-height:170px;display:flex;align-items:center;justify-content:center}}
.k.d{{background:#1c1c1e}}.k.m{{background:#5b5bd5}}.k.b{{min-height:300px}}
.lg svg{{height:100%;width:auto;display:block}}
.ik{{display:flex;gap:28px;align-items:flex-end;padding:28px}}.ik span{{display:block;text-align:center;font-size:12px;color:#55555c;margin-top:8px}}</style></head>
<body><main><h1>musved · C2 Fırça yayı</h1><p>Sizin C2 tasarımınız, PDF'teki ölçülerle vektöre çizildi.</p>
<h2>Yazı logosu</h2>{"".join([])}
<div class="k b"><div class="lg" style="height:150px">{s["musved-yazi-koyu"]}</div></div>
<div class="g g3" style="margin-top:16px">{kutu("musved-yazi-koyu",62)}{kutu("musved-yazi-acik",62,"d")}{kutu("musved-yazi-mor",62,"m")}</div>
<h2>Yerleşimler</h2><div class="g g2">{kutu("musved-yatay-koyu",64)}{kutu("musved-dikey-koyu",120)}</div>
<h2>Uygulama ikonu</h2><div class="k" style="justify-content:flex-start"><div class="ik">
<div><div class="lg" style="height:96px">{s["musved-ikon-koyu"]}</div><span>Koyu</span></div>
<div><div class="lg" style="height:96px">{s["musved-ikon-acik"]}</div><span>Açık</span></div>
<div><div class="lg" style="height:96px">{s["musved-ikon-mor"]}</div><span>Renkli</span></div>
<div><div class="lg" style="height:44px">{s["musved-ikon-koyu"]}</div><span>Küçük</span></div>
<div><div class="lg" style="height:20px;margin:0 auto">{s["musved-ikon-koyu"]}</div><span>Sekme</span></div></div></div>
</main></body></html>"""


if __name__ == "__main__":
    s = setler(sys.argv[1])
    if sys.argv[2] == "onizleme":
        open(os.path.join(KOK, "c2-onizleme.html"), "w").write(onizleme(s))
    else:
        os.makedirs(os.path.join(KOK, "logo"), exist_ok=True)
        for ad, svg in s.items():
            open(os.path.join(KOK, "logo", ad + ".svg"), "w").write(svg)
    print("ok")
