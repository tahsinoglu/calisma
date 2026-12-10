"""musved logo kullanım kılavuzu (HTML, A4 yatay sayfalar). uret.py çağırır."""
import os

from uret import (BEYAZ, GRADYAN, INK, KENAR, MOR, IKON, KUCUK, hilal, ikon, ikon_ici,
                  yazi_yay_olcu, yazi_logo)

KOK = os.path.dirname(os.path.abspath(__file__))
GRI, ACIK_GRI, KIRMIZI = "#6b6b73", "#f4f4f6", "#e5484d"
SURUM = "Sürüm 1.0 · Aralık 2026"


def boy(s, h=None, w=None, stil=""):
    """Inline SVG'ye CSS boyutu verir."""
    css = (f"height:{h};" if h else "") + (f"width:{w};" if w else "") + stil
    return s.replace("<svg ", f'<svg style="display:block;{css}" ', 1)


# ------------------------------------------------------------------ çizimler
def yapi_cizimi(y):
    """u + yay yakın plan: hizalama çizgileri ve ölçüler."""
    o = yazi_yay_olcu(y)
    s0, s1, s2, s3 = y.saplar
    so1, so2 = y.sap_ortalari
    x0, x1 = s0 - 1000, s3 + 600
    ust, alt = y.ust - 170, 150
    w, h = x1 - x0, alt - ust
    c = [f'<rect x="{x0}" y="{ust}" width="{w}" height="{h}" fill="#fff"/>']
    # yatay kılavuz çizgileri, etiketler solda
    for yy, ad in ((0, "taban çizgisi"), (-y.xh, "x-yüksekliği"), (o["taban"], "yay ucu")):
        c.append(f'<line x1="{x0 + 20}" x2="{x1}" y1="{yy}" y2="{yy}" stroke="#c9c9d1" '
                 f'stroke-width="5" stroke-dasharray="22 16"/>')
        c.append(f'<text x="{x0 + 20}" y="{yy - 22}" font-size="58" fill="{GRI}">{ad}</text>')
    # harfler: komşular soluk, u koyu
    c.append(f'<clipPath id="kom"><rect x="{s0 - 430}" y="{ust}" width="{s3 - s0 + 860}" height="{h}"/></clipPath>')
    c.append(f'<g clip-path="url(#kom)" opacity=".13">{y.path(INK)}</g>')
    c.append(f'<clipPath id="uk"><rect x="{s0 - 5}" y="{ust}" width="{s3 - s0 + 10}" height="{h}"/></clipPath>')
    c.append(f'<g clip-path="url(#uk)">{y.path(INK)}</g>')
    c.append(f'<path d="{hilal(**o)}" fill="{MOR}"/>')
    # sap ortaları (kesikli) ve merkez (düz)
    for xx in (so1, so2):
        c.append(f'<line x1="{xx}" x2="{xx}" y1="{o["taban"] - 50}" y2="40" stroke="{MOR}" '
                 f'stroke-width="6" stroke-dasharray="14 12"/>')
        c.append(f'<circle cx="{xx}" cy="{o["taban"]}" r="15" fill="{INK}"/>')
    c.append(f'<line x1="{o["cx"]}" x2="{o["cx"]}" y1="{y.ust - 60}" y2="90" stroke="{MOR}" stroke-width="6"/>')
    c.append(f'<text x="{o["cx"]}" y="{y.ust - 85}" text-anchor="middle" font-size="58" fill="{MOR}">merkez</text>')
    # ölçü: yay ucu – u tepesi
    mx = s3 + 190
    c.append(f'<path d="M{mx - 28} {o["taban"]}H{mx + 28}M{mx} {o["taban"]}V{-y.xh}'
             f'M{mx - 28} {-y.xh}H{mx + 28}" stroke="{INK}" stroke-width="6" fill="none"/>')
    c.append(f'<text x="{mx + 48}" y="{(o["taban"] - y.xh) / 2 + 20}" font-size="58" '
             f'font-weight="600" fill="{INK}">0,23 x</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {ust} {w} {h}" '
            f'font-family="Outfit">{"".join(c)}</svg>')


def ikon_yapi_cizimi():
    k = IKON
    cx = (k["sol"] + k["sag"]) / 2
    ust = k["yay_taban"] - k["yay_sehim"]
    alt = k["kavis"] + k["r"] + k["kal"] / 2
    c = [f'<rect width="512" height="512" rx="112" fill="{MOR}"/>', ikon_ici(BEYAZ, BEYAZ)]
    cz = 'stroke-width="2" stroke-dasharray="6 6" fill="none"'
    for xx in (k["sol"], k["sag"]):
        c.append(f'<line x1="{xx}" x2="{xx}" y1="{k["yay_taban"] - 20}" y2="{alt + 20}" stroke="#ffffffaa" {cz}/>')
    c.append(f'<line x1="{cx}" x2="{cx}" y1="20" y2="492" stroke="#ffffffaa" stroke-width="2"/>')
    c.append(f'<line x1="20" x2="492" y1="256" y2="256" stroke="#ffffff55" stroke-width="2"/>')
    for yy in (ust, alt):
        c.append(f'<line x1="40" x2="472" y1="{yy}" y2="{yy}" stroke="#ffffff66" {cz}/>')
    c.append(f'<rect x="{k["sol"] - k["kal"] / 2}" y="{ust}" width="{k["sag"] - k["sol"] + k["kal"]}" '
             f'height="{alt - ust}" stroke="#ffffff88" {cz}/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{"".join(c)}</svg>'


def koruma_cizimi(s, y):
    """Yazı logosu çevresinde x-yüksekliği kadar koruma alanı."""
    x = y.xh
    w, h = y.sag - y.sol, y.alt - y.ust
    vb = (y.sol - x - 40, y.ust - x - 40, w + 2 * x + 80, h + 2 * x + 80)
    ic = s["musved-yazi-renkli"].split(">", 1)[1].rsplit("</svg>", 1)[0]
    kare = lambda px, py: (f'<rect x="{px}" y="{py}" width="{x}" height="{x}" fill="{MOR}" opacity=".14"/>'
                           f'<text x="{px + x / 2}" y="{py + x / 2 + 40}" text-anchor="middle" '
                           f'font-size="120" fill="{MOR}" font-family="Outfit">x</text>')
    c = [f'<rect x="{y.sol - x}" y="{y.ust - x}" width="{w + 2 * x}" height="{h + 2 * x}" '
         f'fill="none" stroke="{MOR}" stroke-width="8" stroke-dasharray="30 20"/>',
         f'<rect x="{y.sol}" y="{y.ust}" width="{w}" height="{h}" fill="none" stroke="#c9c9d1" stroke-width="6"/>',
         kare(y.sol - x, y.ust - x), kare(y.sag, y.alt), ic]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(f"{v:.0f}" for v in vb)}">'
            f'{"".join(c)}</svg>')


def x_isareti():
    return (f'<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="11" fill="{KIRMIZI}"/>'
            f'<path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>')


def tik_isareti():
    return (f'<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="11" fill="#30a46c"/>'
            f'<path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" '
            f'stroke-linecap="round" stroke-linejoin="round"/></svg>')


def yanlis_ornekler(s, y):
    yr = s["musved-yazi-renkli"]
    yay_kayik = dict(yazi_yay_olcu(y))
    yay_kayik["cx"] += 0.95 * y.xh
    vb = f"{y.sol:.0f} {y.ust:.0f} {y.sag - y.sol:.0f} {y.alt - y.ust:.0f}"
    kayik = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{y.path(INK)}'
             f'<path d="{hilal(**yay_kayik)}" fill="{MOR}"/></svg>')
    yaysiz = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{y.path(INK)}</svg>'
    renk = yr.replace(f'fill="{MOR}"', 'fill="#f76b15"')
    return [
        ("Esnetmeyin, oranları bozmayın.", boy(yr, "34px", stil="transform:scaleX(1.4)"), "#fff"),
        ("Döndürmeyin, eğmeyin.", boy(yr, "44px", stil="transform:rotate(-10deg)"), "#fff"),
        ("Yayın rengini değiştirmeyin.", boy(renk, "44px"), "#fff"),
        ("Yayı kaydırmayın, yerini değiştirmeyin.", boy(kayik, "44px"), "#fff"),
        ("Gölge, parlama, çerçeve eklemeyin.", boy(yr, "44px", stil="filter:drop-shadow(4px 6px 3px rgba(0,0,0,.45))"), "#fff"),
        ("Düşük kontrastlı zeminde kullanmayın.", boy(yr, "44px"), MOR),
        ("Logoyu başka bir fontla yeniden yazmayın.",
         '<div style="font:700 50px Georgia,serif;color:#1c1c1e;letter-spacing:-.02em">müsved</div>', "#fff"),
        ("Yayı çıkarıp yalnız yazıyı kullanmayın.", boy(yaysiz, "44px"), "#fff"),
    ]


# ------------------------------------------------------------------ sayfa
CSS = """
@font-face{font-family:Outfit;font-weight:400;src:url(fonts/outfit-latin-400-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Outfit;font-weight:400;src:url(fonts/outfit-latin-ext-400-normal.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+A720-A7FF}
@font-face{font-family:Outfit;font-weight:600;src:url(fonts/outfit-latin-600-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+2000-206F}
@font-face{font-family:Outfit;font-weight:600;src:url(fonts/outfit-latin-ext-600-normal.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02FF}
@font-face{font-family:Outfit;font-weight:700;src:url(fonts/outfit-latin-700-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+2000-206F}
@font-face{font-family:Outfit;font-weight:700;src:url(fonts/outfit-latin-ext-700-normal.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02FF}
@page{size:297mm 210mm;margin:0}
*{box-sizing:border-box}
html{background:#e9e9ee}
body{margin:0;font-family:Outfit,system-ui,sans-serif;color:#1c1c1e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sayfa{width:297mm;height:210mm;margin:24px auto;background:#fff;position:relative;overflow:hidden;padding:18mm 20mm 16mm;display:flex;flex-direction:column}
@media print{html{background:none}.sayfa{margin:0;break-after:page}}
.ust{display:flex;align-items:baseline;gap:14px;margin-bottom:9mm}
.no{font-size:13px;font-weight:600;color:#5b5bd5;letter-spacing:.04em}
h1{font-size:34px;font-weight:700;letter-spacing:-.02em;margin:0;line-height:1.1}
h3{font-size:14px;font-weight:600;margin:0 0 6px}
p,li{font-size:13px;line-height:1.55;color:#4a4a52;margin:0}
ul{margin:0;padding-left:18px;display:grid;gap:6px}
.alt{position:absolute;left:20mm;right:20mm;bottom:9mm;display:flex;justify-content:space-between;font-size:10px;color:#9a9aa3}
.izgara{display:grid;gap:5mm;flex:1;min-height:0}
.kart{border-radius:10px;background:#f4f4f6;display:flex;align-items:center;justify-content:center;position:relative}
.etiket{font-size:11px;color:#6b6b73;margin-top:6px}
.kod{font-family:ui-monospace,Menlo,monospace;font-size:11.5px;color:#1c1c1e}
table{border-collapse:collapse;width:100%}td,th{font-size:12px;text-align:left;padding:7px 10px 7px 0;border-bottom:1px solid #ececf0;vertical-align:top}th{font-weight:600;color:#6b6b73;font-size:11px}
"""


def sayfa(no, baslik, ic, ek_sinif="", stil=""):
    return (f'<section class="sayfa {ek_sinif}" style="{stil}">'
            + (f'<div class="ust"><span class="no">{no:02d}</span><h1>{baslik}</h1></div>' if baslik else "")
            + ic + f'<div class="alt"><span>musved · Logo kullanım kılavuzu</span><span>{no:02d}</span></div></section>')


def uret(y7, y6, s):
    S = []

    # 01 Kapak
    S.append(f"""<section class="sayfa" style="background:{INK};justify-content:space-between">
<div style="display:flex;justify-content:space-between;color:#9a9aa3;font-size:12px"><span>Logo kullanım kılavuzu</span><span>{SURUM}</span></div>
<div style="display:flex;justify-content:center">{boy(s["musved-yazi-renkli-koyu-zemin"], "92px")}</div>
<div style="display:flex;justify-content:space-between;align-items:flex-end">
<p style="color:#c9c9d1;max-width:340px">Ekip için tahta, notlar ve görevler. Bu kılavuz logonun doğru ve tutarlı kullanımı içindir.</p>
{boy(s["musved-ikon-mor"], "56px")}</div></section>""")

    # 02 Logo
    S.append(sayfa(2, "Logo", f"""
<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:12mm;flex:1">
<div class="kart" style="background:#fff;border:1px solid #ececf0">{boy(s["musved-yazi-renkli"], "86px")}</div>
<div style="display:flex;flex-direction:column;justify-content:center;gap:14px">
<h3>Fikir</h3>
<p>Logo tek bir fikre dayanır: <b>yay</b>. Yay, "ü"nün iki noktasının yerini alır. Kelime <i>musved</i> diye yazılır, <i>müsved</i> diye okunur.</p>
<p>Yay fırçayla tek darbede çekilmiş gibidir: ortası dolgun, uçları sivri. Taslağın, müsveddenin hızını ve rahatlığını taşır. Yazının geometrik sakinliğiyle dengelenir.</p>
<p>Yazı Outfit Bold'dan çizilmiştir ve vektöre çevrilmiştir. Logo hiçbir zaman klavyeyle yeniden yazılmaz, her zaman dosyadan kullanılır.</p>
</div></div>"""))

    # 03 Yapı ve hizalama
    S.append(sayfa(3, "Yapı ve hizalama", f"""
<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:12mm;flex:1;min-height:0;align-items:center">
<div class="kart" style="background:#fff;border:1px solid #ececf0;padding:6mm">{boy(yapi_cizimi(y7), w="100%", stil="max-height:118mm")}</div>
<div style="display:flex;flex-direction:column;justify-content:center;gap:16px">
<div><h3>1 · Ortalama</h3><p>Yay, u'nun iki sapının tam ortasına ortalanır. Harfin kutusuna değil sapların ortasına bakılır: Outfit'in u'su asimetriktir, sağ sapı tabana iner.</p></div>
<div><h3>2 · Genişlik</h3><p>Yayın iki ucu, sapların orta çizgilerinin tam üstüne oturur. Yay ne harften taşar ne de iç boşluğa sıkışır.</p></div>
<div><h3>3 · Mesafe</h3><p>Yay uçları u'nun tepesinden <b>0,23 x</b> yukarıdadır (x = x-yüksekliği). Yay harfe yapışmaz, ondan kopmaz.</p></div>
<div><h3>4 · Kalınlık</h3><p>Yayın en kalın yeri yazı yüksekliğinin %6'sıdır. Sap kalınlığının yaklaşık üçte biri: yazıyı ezmeden fark edilir.</p></div>
</div></div>"""))

    # 04 İkon
    kucuk_karsilastirma = "".join(
        f'<div style="text-align:center"><div style="display:flex;gap:10px;align-items:flex-end;justify-content:center">'
        f'{boy(s["musved-ikon-mor"], f"{b}px")}{boy(s["musved-ikon-kucuk"], f"{b}px")}</div>'
        f'<div class="etiket">{b} px</div></div>' for b in (32, 24, 16))
    S.append(sayfa(4, "Uygulama ikonu", f"""
<div style="display:grid;grid-template-columns:1fr 1.3fr;gap:12mm;flex:1;min-height:0">
<div style="display:flex;align-items:center;justify-content:center">{boy(ikon_yapi_cizimi(), "118mm")}</div>
<div style="display:flex;flex-direction:column;justify-content:center;gap:16px">
<div><h3>Yapı</h3><p>Yazı logosundaki kurallar ikonda da geçerlidir: yay U'nun ortasına ortalanır, uçları sapların orta çizgisine oturur. U ve yay birlikte tuvalin tam ortasındadır.</p></div>
<div><h3>Köşe ve çizgi</h3><p>Köşe yarıçapı kenarın %22'sidir (512 tuvalde 112). U'nun çizgi kalınlığı kenarın %10,5'i, uçları yuvarlaktır.</p></div>
<div style="display:flex;gap:14px;align-items:flex-end;margin-top:4px">
{boy(s["musved-ikon-mor"], "64px")}{boy(s["musved-ikon-koyu"], "64px")}{boy(s["musved-ikon-acik"], "64px")}</div>
<p class="etiket" style="margin-top:0">Mor (varsayılan: tarayıcı, uygulama, açılış ekranı) · Koyu · Açık</p>
<div><h3>Küçük boy</h3><p>32 px ve altında küçük boy çizimi kullanılır: U ve yay kalınlaşır, yapı aynı kalır. Sekme simgesi (favicon) budur.</p></div>
<div style="display:flex;gap:28px;align-items:flex-end">{kucuk_karsilastirma}</div>
<p class="etiket" style="margin-top:0">Her çiftte solda standart, sağda küçük boy çizimi.</p>
</div></div>"""))

    # 04b Mor ikon ve gradyan denemesi
    def ana_ekran(z):
        hucre = "".join(f'<div style="width:46px;height:46px;border-radius:11px;background:rgba(255,255,255,.22)"></div>' for _ in range(3))
        return (f'<div style="width:220px;height:300px;border-radius:30px;background:{z};padding:26px 22px;'
                f'display:grid;grid-template-columns:repeat(3,1fr);gap:16px 12px;align-content:start;justify-items:center">'
                f'{hucre}<div style="text-align:center">{boy(s["musved-ikon-mor"], "46px")}'
                f'<div style="font-size:9px;color:#fff;margin-top:4px">musved</div></div>{hucre}</div>')
    S.append(sayfa(5, "Mor ikon ve gradyan", f"""
<div style="display:grid;grid-template-columns:1fr 1fr 1.15fr;gap:10mm;flex:1;min-height:0;align-items:center">
<div style="text-align:center">{boy(s["musved-ikon-mor"], "58mm", stil="margin:0 auto")}<h3 style="margin-top:14px">Ana ikon · Mor</h3>
<p>Tarayıcı sekmesi, ana ekran, uygulama ve açılış ekranında her yerde bu kullanılır. U ve yay beyazdır.</p></div>
<div style="text-align:center">{boy(s["musved-ikon-gradyan"], "58mm", stil="margin:0 auto")}<h3 style="margin-top:14px">Gradyan · deneme</h3>
<p>Sol üstte açık mor, sağ altta derin mor. Sunum, sosyal medya ve tanıtım görsellerinde; 64 px altında düz mor tercih edilir.</p></div>
<div style="display:flex;flex-direction:column;gap:14px;align-items:center">
<div style="display:flex;gap:14px">{ana_ekran("linear-gradient(160deg,#ffd6a5,#f7a7c6 50%,#a6b8ff)")}{ana_ekran("linear-gradient(160deg,#1d1d2b,#2b2140)")}</div>
<p class="etiket">Açık ve koyu duvar kâğıdında ana ekran görünümü.</p>
<div style="display:flex;gap:6px;font-size:11px">{"".join(f'<span class="kod" style="padding:4px 8px;border-radius:6px;background:{c};color:#fff">{c}</span>' for c in GRADYAN)}</div>
</div></div>"""))

    # 05 Sürümler
    S.append(sayfa(6, "Logo sürümleri", f"""
<div class="izgara" style="grid-template-columns:1.25fr 1fr;grid-template-rows:1fr 1fr">
<div class="kart" style="flex-direction:column;gap:10px">{boy(s["musved-yazi-renkli"], "58px")}</div>
<div class="kart">{boy(s["musved-dikey-renkli"], "104px")}</div>
<div class="kart">{boy(s["musved-yatay-renkli"], "60px")}</div>
<div class="kart">{boy(s["musved-ikon-mor"], "86px")}</div>
</div>
<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:5mm;margin-top:5mm">
<div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm">
<p><b>Yazı logosu · ana logo.</b> İlk tercih. Web sitesi başlığı, belge, sunum kapağı.</p>
<p><b>Yatay.</b> Uygulama üst çubuğu, e-posta imzası, dar ve uzun alanlar.</p></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm">
<p><b>Dikey.</b> Kare ya da dikey alanlar: açılış ekranı, afiş, sosyal medya kapağı.</p>
<p><b>İkon.</b> Uygulama ikonu, sekme simgesi, profil resmi. Marka zaten belliyse tek başına.</p></div>
</div>
<p style="margin-top:4mm">Yatay ve dikey yerleşimlerde yazı Outfit SemiBold'dur ve yay yoktur: yay ikonda bulunduğu için iki kez tekrarlanmaz.</p>"""))

    # 06 Koruma alanı ve minimum boyut
    S.append(sayfa(7, "Koruma alanı ve minimum boyut", f"""
<div style="display:grid;grid-template-columns:1.35fr 1fr;gap:12mm;flex:1;min-height:0">
<div style="display:flex;flex-direction:column;gap:12px;justify-content:center">
<div class="kart" style="background:#fff;border:1px solid #ececf0;padding:8mm">{boy(koruma_cizimi(s, y7), w="100%")}</div>
<p>Logonun çevresinde her yönde en az <b>x</b> kadar boşluk bırakılır (x = u'nun yüksekliği). Bu alana yazı, görsel ya da sayfa kenarı girmez. İkon için koruma alanı ikon genişliğinin dörtte biridir.</p>
</div>
<div style="display:flex;flex-direction:column;justify-content:center;gap:18px">
<h3>En küçük kullanım</h3>
<div style="display:flex;align-items:flex-end;gap:14px">{boy(s["musved-yazi-renkli"], w="80px")}<span class="etiket">Yazı logosu · 80 px / 20 mm genişlik</span></div>
<div style="display:flex;align-items:flex-end;gap:14px">{boy(s["musved-yatay-renkli"], w="110px")}<span class="etiket">Yatay · 110 px / 28 mm genişlik</span></div>
<div style="display:flex;align-items:flex-end;gap:14px">{boy(s["musved-dikey-renkli"], w="64px")}<span class="etiket">Dikey · 64 px / 16 mm genişlik</span></div>
<div style="display:flex;align-items:flex-end;gap:14px">{boy(s["musved-ikon-kucuk"], "16px")}<span class="etiket">İkon · 16 px / 5 mm (32 px altında küçük boy çizimi)</span></div>
<p>Bu boyutların altında yay okunmaz hâle gelir. Daha küçük alanlarda yalnız ikon kullanılır.</p>
</div></div>"""))

    # 07 Renkler ve yazı karakteri
    def renk(ad, hexd, rgb, cmyk, zemin, yazi, kenar=False):
        k = f"border:1px solid {KENAR};" if kenar else ""
        return (f'<div style="display:flex;flex-direction:column;border-radius:10px;overflow:hidden;{k}">'
                f'<div style="background:{zemin};height:44mm;padding:14px;color:{yazi};display:flex;align-items:flex-end;font-weight:600;font-size:16px">{ad}</div>'
                f'<div style="padding:12px 14px;display:grid;gap:3px;background:#fff">'
                f'<span class="kod">HEX {hexd}</span><span class="kod">RGB {rgb}</span><span class="kod">CMYK {cmyk}</span></div></div>')
    S.append(sayfa(8, "Renkler ve yazı karakteri", f"""
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5mm">
{renk("Mürekkep", "#1C1C1E", "28 28 30", "7 7 0 88", INK, "#fff")}
{renk("Yay moru", "#5B5BD5", "91 91 213", "57 57 0 16", MOR, "#fff")}
{renk("Kâğıt", "#FFFFFF", "255 255 255", "0 0 0 0", "#fff", INK, True)}
{renk("Zemin grisi", "#F4F4F6", "244 244 246", "1 1 0 4", ACIK_GRI, INK)}
</div>
<p style="margin-top:4mm">Mor yalnızca yayda ve küçük vurgularda kullanılır, metin rengi olarak kullanılmaz. Logonun ağırlığını mürekkep taşır. Baskıda CMYK değerleri yaklaşıktır; kritik işlerde prova alın.</p>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12mm;margin-top:8mm;align-items:end">
<div><div style="font-size:64px;font-weight:700;letter-spacing:-.02em;line-height:1">Aa Çç Ğğ Şş</div>
<p style="margin-top:8px"><b>Outfit</b> · Bold (logo), SemiBold (yerleşimler), Regular (metin). SIL Open Font License ile ücretsizdir.</p></div>
<p>Logo yazısı fonttan çizilip vektöre çevrilmiştir; dosyaları kullanmak için font kurmak gerekmez. Outfit, marka başlıklarında ve sunumlarda logoyla uyumlu yazı karakteri olarak kullanılabilir.</p>
</div>"""))

    # 08 Zemin kullanımı
    def zemin(z, logo, ad, kenar=False):
        k = f"border:1px solid {KENAR};" if kenar else ""
        return (f'<div><div class="kart" style="background:{z};height:44mm;{k}">{logo}</div>'
                f'<div style="display:flex;gap:8px;align-items:center;margin-top:8px">{tik_isareti()}<span class="etiket" style="margin:0">{ad}</span></div></div>')
    S.append(sayfa(9, "Zemin kullanımı", f"""
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6mm">
{zemin("#fff", boy(s["musved-yazi-renkli"], "40px"), "Beyaz zeminde renkli logo (varsayılan)", True)}
{zemin(ACIK_GRI, boy(s["musved-yazi-renkli"], "40px"), "Açık gri zeminde renkli logo")}
{zemin(INK, boy(s["musved-yazi-renkli-koyu-zemin"], "40px"), "Koyu zeminde beyaz yazı, mor yay")}
{zemin(MOR, boy(s["musved-yazi-beyaz"], "40px"), "Mor zeminde tamamen beyaz")}
{zemin("#fff", boy(s["musved-yazi-siyah"], "40px"), "Tek renk baskı: siyah", True)}
{zemin("linear-gradient(135deg,#2b2b48,#5a3c6e 55%,#2c4a5e)", boy(s["musved-yazi-beyaz"], "40px"), "Fotoğraf ya da karışık zeminde beyaz")}
</div>
<p style="margin-top:6mm">Mor yay yalnızca beyaz, açık gri ve mürekkep zeminlerde kullanılır. İkon ise her zeminde mor kutusuyla kullanılabilir. Diğer tüm renkli ya da karışık zeminlerde logo tek renk (beyaz ya da siyah) kullanılır.</p>"""))

    # 09 Yanlış kullanım
    kartlar = "".join(
        f'<div><div class="kart" style="background:{z};height:42mm;{"border:1px solid " + KENAR if z == "#fff" else ""};overflow:hidden">{g}</div>'
        f'<div style="display:flex;gap:8px;align-items:center;margin-top:7px">{x_isareti()}<span class="etiket" style="margin:0">{m}</span></div></div>'
        for m, g, z in yanlis_ornekler(s, y7))
    S.append(sayfa(10, "Yanlış kullanımlar", f'<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6mm 5mm">{kartlar}</div>'))

    # 10 Dosyalar
    satirlar = [
        ("svg/musved-yazi-renkli.svg", "Ana logo. Açık zeminler."),
        ("svg/musved-yazi-renkli-koyu-zemin.svg", "Koyu zeminler (beyaz yazı, mor yay)."),
        ("svg/musved-yazi-beyaz.svg<br>svg/musved-yazi-siyah.svg", "Tek renk: mor, renkli ve fotoğraflı zeminler, baskı."),
        ("svg/musved-yatay-*.svg", "İkon + yazı yan yana. Açık ve koyu zemin."),
        ("svg/musved-dikey-*.svg", "İkon + yazı alt alta. Açık ve koyu zemin."),
        ("svg/musved-ikon-mor.svg", "Ana ikon: mor zemin, beyaz U ve yay. Sekme, uygulama, açılış ekranı."),
        ("svg/musved-ikon-gradyan.svg", "Deneme: gradyan zeminli ikon (sunum, sosyal medya)."),
        ("svg/musved-ikon-koyu.svg<br>svg/musved-ikon-acik.svg", "Yardımcı ikonlar: koyu ve açık zemin."),
        ("svg/musved-ikon-kucuk.svg", "32 px ve altı için ikon."),
        ("png/*.png", "Aynı dosyaların şeffaf zeminli PNG'leri (2000 px, ikon 1024 px)."),
        ("favicon/", "favicon.ico, favicon.svg, icon-192/512, apple-touch-icon, maskable."),
    ]
    tablo = "".join(f'<tr><td class="kod">{a}</td><td>{b}</td></tr>' for a, b in satirlar)
    S.append(sayfa(11, "Dosyalar", f"""
<div style="display:grid;grid-template-columns:1.7fr 1fr;gap:12mm">
<table><col style="width:58%"><tr><th>Dosya (brand/logo/)</th><th>Ne zaman</th></tr>{tablo}</table>
<div style="display:flex;flex-direction:column;gap:14px">
<p><b>Önce SVG.</b> Web, sunum ve baskıda SVG kullanın; her boyutta keskindir. PNG yalnız SVG kabul etmeyen yerler içindir.</p>
<p><b>Kırpmayın, yeniden çizmeyin.</b> Dosyalarda koruma alanı yoktur; boşluğu yerleştirirken siz bırakın (sayfa 07).</p>
<p><b>Yeniden üretmek.</b> Tüm dosyalar ve bu kılavuz <span class="kod">brand/uret.py</span> ile üretilir. Ölçü değişikliği oradan yapılır, dosyalar elle düzenlenmez.</p>
<div style="margin-top:8mm">{boy(s["musved-yatay-renkli"], "40px")}</div>
</div></div>"""))

    html = (f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>musved · Logo kullanım kılavuzu</title>'
            f'<style>{CSS}</style></head><body>{"".join(S)}</body></html>')
    open(os.path.join(KOK, "kilavuz", "musved-logo-kilavuzu.html"), "w").write(html)
