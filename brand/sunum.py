"""brand/logo içindeki dosyalardan sunum sayfası (sunum.html) ve animasyonlu yazı logosu üretir."""
import os, re
K = os.path.dirname(os.path.abspath(__file__)); L = os.path.join(K, "logo")
oku = lambda p: open(os.path.join(L, p)).read()

# Animasyonlu yazı logosu: yay soldan sağa fırçayla çekiliyormuş gibi açılır
y = oku("svg/musved-yazi-koyu.svg")
vb = re.search(r'viewBox="([^"]+)"', y).group(1).split()
x0, y0, w, h = map(float, vb)
yay = re.findall(r'<path d="([^"]+)" fill="#6965db"/>', y)[0]
anim = y.replace(f'<path d="{yay}" fill="#6965db"/>',
  f'<defs><clipPath id="c"><rect x="{x0}" y="{y0}" height="{h}" width="0">'
  f'<animate attributeName="width" from="0" to="{w}" dur="1.4s" begin="0.2s" fill="freeze" '
  f'calcMode="spline" keyTimes="0;1" keySplines="0.65 0 0.35 1"/></rect></clipPath></defs>'
  f'<path d="{yay}" fill="#6965db" clip-path="url(#c)"/>')
open(os.path.join(L, "svg/musved-yazi-animasyon.svg"), "w").write(anim)

def g(p, h, ek=""):
    return f'<div class="lg" style="height:{h}px{ek}">{oku(p)}</div>'

html = f"""<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>musved · logo</title>
<style>
body{{margin:0;background:#f4f4f6;font-family:Inter,system-ui,sans-serif;color:#1b1b1f}}
main{{max-width:1120px;margin:0 auto;padding:56px 40px}}
h1{{font-size:36px;margin:0 0 8px;letter-spacing:-.02em}} h2{{font-size:18px;margin:44px 0 14px}}
p.l{{color:#55555c;margin:0;max-width:720px;line-height:1.5}}
.grid{{display:grid;gap:16px}} .c3{{grid-template-columns:repeat(3,1fr)}} .c2{{grid-template-columns:1fr 1fr}}
.k{{background:#fff;border-radius:16px;padding:28px;display:flex;flex-direction:column;gap:14px}}
.k.d{{background:#1b1b1f}} .k.m{{background:#6965db}}
.k .v{{display:flex;align-items:center;justify-content:center;min-height:150px;gap:18px}}
.k b{{font-size:14px}} .k span{{font-size:13px;color:#55555c;line-height:1.45}}
.lg svg{{height:100%;width:auto;display:block}}
.n{{display:inline-flex;width:22px;height:22px;border-radius:50%;background:#6965db;color:#fff;font-size:12px;align-items:center;justify-content:center;margin-right:6px}}
.sw{{display:flex;gap:12px}} .sw div{{flex:1;border-radius:12px;height:90px;padding:12px;font-size:12px;display:flex;align-items:flex-end}}
.alt{{height:5px;border-radius:5px;background:#6965db;width:60px}}
</style></head><body><main>
<h1>musved · logo — son hâl</h1>
<p class="l">C2 Fırça yayı esas alındı. Yay, "ü"nün noktalarının yerini alıyor: kelime <i>musved</i> yazılıyor ama <i>müsved</i> okunuyor.
Yazı Outfit Bold'dan vektöre çevrildi; dosyalar fonta bağımlı değil.</p>

<h2>Öneriler — C2 üzerinden neler yapılabilir</h2>
<div class="grid c3">
<div class="k"><div class="v">{g("svg/musved-yazi-koyu.svg",70)}</div>
<b><span class="n">1</span>Yayın inceltilmesi</b><span>Yay u'nun iç boşluğuna ortalandı, ortası biraz daha dolgun yapıldı. Küçük boyda kaybolmuyor, büyükte kaba durmuyor.</span></div>
<div class="k"><div class="v" style="gap:22px;align-items:flex-end">{g("svg/musved-ikon-koyu.svg",88)}{g("favicon/favicon.svg",32)}<div class="lg" style="height:16px">{oku("favicon/favicon.svg")}</div></div>
<b><span class="n">2</span>Küçük boy için ayrı çizim</b><span>16–32 px'te U ve yay kalınlaşıyor, yay kısalıyor. Tarayıcı sekmesinde de "ü" okunuyor.</span></div>
<div class="k"><div class="v">{g("svg/musved-yazi-animasyon.svg",70)}</div>
<b><span class="n">3</span>Fırça animasyonu</b><span>Açılış ve yükleme ekranında yay soldan sağa tek darbede çekiliyor (1,4 sn). Ayrı SVG olarak verildi.</span></div>
<div class="k"><div class="v" style="flex-direction:column;gap:10px;align-items:flex-start;padding-left:20px">
<div style="font-weight:700;font-size:22px">Bu haftaki tahtalar</div><div class="alt"></div>
<div style="display:flex;gap:18px;font-size:14px;margin-top:8px"><span style="color:#1b1b1f;font-weight:600">Notlar<div class="alt" style="width:100%;height:3px;margin-top:4px"></div></span><span>Görevler</span><span>Tahta</span></div></div>
<b><span class="n">4</span>Yay bir tasarım öğesi olsun</b><span>Aynı fırça yayı arayüzde seçili sekme işareti, başlık vurgusu, boş ekran çizimlerinde kullanılabilir. Marka logodan arayüze taşınır.</span></div>
<div class="k"><div class="v"><div class="sw" style="width:100%">
<div style="background:#1b1b1f;color:#fff">Mürekkep<br>#1B1B1F</div><div style="background:#6965db;color:#fff">Yay moru<br>#6965DB</div><div style="background:#fff;color:#1b1b1f;border:1px solid #e4e4e7">Kâğıt<br>#FFFFFF</div></div></div>
<b><span class="n">5</span>Tek vurgu rengi</b><span>Mor yalnızca yayda ve vurgu noktalarında. Uygulamanın mevcut moruyla (#6965DB) aynı, ek renk yok.</span></div>
<div class="k"><div class="v" style="gap:24px">{g("svg/musved-yazi-siyah.svg",44)}</div>
<b><span class="n">6</span>Tek renk sürüm</b><span>Baskı, damga, kaşe ve fakslı belgeler için yay da yazıyla aynı renkte. Siyah ve beyaz sürümleri var.</span></div>
</div>

<h2>Son hâl · yazı logosu</h2>
<div class="grid c3">
<div class="k"><div class="v">{g("svg/musved-yazi-koyu.svg",64)}</div></div>
<div class="k d"><div class="v">{g("svg/musved-yazi-acik.svg",64)}</div></div>
<div class="k m"><div class="v">{g("svg/musved-yazi-mor-zemin.svg",64)}</div></div>
</div>
<h2>Son hâl · yerleşimler</h2>
<div class="grid c2">
<div class="k"><div class="v" style="min-height:200px">{g("svg/musved-yatay-koyu.svg",80)}</div></div>
<div class="k"><div class="v" style="min-height:200px">{g("svg/musved-dikey-koyu.svg",170)}</div></div>
<div class="k d"><div class="v" style="min-height:200px">{g("svg/musved-yatay-acik.svg",80)}</div></div>
<div class="k m"><div class="v" style="min-height:200px">{g("svg/musved-yatay-mor.svg",80)}</div></div>
</div>
<h2>Son hâl · uygulama ikonu</h2>
<div class="k"><div class="v" style="justify-content:flex-start;align-items:flex-end;gap:28px">
{g("svg/musved-ikon-koyu.svg",112)}{g("svg/musved-ikon-acik.svg",112)}{g("svg/musved-ikon-mor.svg",112)}
{g("svg/musved-ikon-koyu.svg",48)}{g("favicon/favicon.svg",24)}<div class="lg" style="height:16px">{oku("favicon/favicon.svg")}</div></div>
<span>Koyu · Açık · Renkli · Küçük boy · Sekme (24 ve 16 px, ayrı çizim)</span></div>
</main></body></html>"""
open(os.path.join(K, "sunum.html"), "w").write(html)
print("ok")
