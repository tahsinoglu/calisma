import { Link } from "react-router-dom";
import { useEffect } from "react";
import { Logo } from "../../ui/Logo";
import "./landing.css";

/** Giriş yapmamış ziyaretçiye gösterilen tanıtım sayfası. */
export function LandingPage() {
  useEffect(() => {
    document.title = "musved · Ekipler için görsel çalışma alanı";
    return () => {
      document.title = "musved";
    };
  }, []);

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav__inner">
          <Link to="/" className="lp-nav__brand" aria-label="musved ana sayfa">
            <Logo />
          </Link>
          <nav className="lp-nav__links" aria-label="Sayfa bölümleri">
            <a href="#ozellikler">Özellikler</a>
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#sss">Sık sorulanlar</a>
          </nav>
          <div className="lp-nav__actions">
            <Link to="/giris" className="lp-btn lp-btn--ghost">
              Giriş yap
            </Link>
            <Link to="/kaydol" className="lp-btn lp-btn--primary">
              Ücretsiz başla
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* ── Giriş ── */}
        <section className="lp-hero">
          <div className="lp-wrap lp-hero__inner">
            <p className="lp-eyebrow">Ekipler için görsel çalışma alanı</p>
            <h1 className="lp-hero__title">
              Fikirleri birlikte çizin,
              <br />
              <span className="lp-hl">işleri birlikte bitirin.</span>
            </h1>
            <p className="lp-hero__sub">
              musved; sonsuz bir tuvali, notları ve görevleri tek yerde toplar. Ekran görüntüsünü yapıştırın, altına
              notunuzu yazın, ekibinize görev atayın. Herkes aynı tahtada, aynı anda.
            </p>
            <div className="lp-hero__cta">
              <Link to="/kaydol" className="lp-btn lp-btn--primary lp-btn--lg">
                Ücretsiz başla
              </Link>
              <a href="#nasil" className="lp-btn lp-btn--ghost lp-btn--lg">
                Nasıl çalışır?
              </a>
            </div>
            <p className="lp-hero__note">E-posta ve şifreyle kaydolun; çıkış yapana kadar oturumunuz açık kalır.</p>
          </div>
          <div className="lp-wrap">
            <BoardMock />
          </div>
        </section>

        {/* ── Özellikler ── */}
        <section className="lp-section" id="ozellikler">
          <div className="lp-wrap">
            <p className="lp-eyebrow">Özellikler</p>
            <h2 className="lp-h2">Dağınık mesajlar yerine tek bir tahta</h2>
            <p className="lp-lead">
              Geri bildirim, plan ve yapılacaklar aynı yerde durur. Kimin ne söylediği, neyin bittiği bir bakışta görünür.
            </p>
            <div className="lp-features">
              {FEATURES.map((f) => (
                <article key={f.title} className="lp-feature">
                  <span className="lp-feature__icon" style={{ background: f.tint }} aria-hidden>
                    {f.emoji}
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── İki öne çıkan ── */}
        <section className="lp-section lp-section--alt">
          <div className="lp-wrap lp-split">
            <div className="lp-split__text">
              <p className="lp-eyebrow">Geri bildirim</p>
              <h2 className="lp-h2">Ekran görüntüsü yapıştır, altına yaz</h2>
              <p className="lp-lead">
                Bir görseli tuvale yapıştırdığınızda altında hemen bir not kutusu açılır. Notlar görsele bağlı kalır;
                taşıdığınızda birlikte gider.
              </p>
              <ul className="lp-checks">
                <li>Görselleri numaralı, notlarıyla birlikte dışa aktarın</li>
                <li>Herhangi bir öğeye not ya da görev bağlayın</li>
                <li>Tahtalar Excel sekmeleri gibi altta, projeler solda</li>
              </ul>
            </div>
            <div className="lp-split__visual" aria-hidden>
              <div className="lp-shot">
                <div className="lp-shot__img">
                  <span />
                  <span />
                  <span className="is-short" />
                  <b />
                </div>
                <p className="lp-hand">Buton biraz daha koyu olsun, metin ortalansın.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-wrap lp-split lp-split--rev">
            <div className="lp-split__text">
              <p className="lp-eyebrow">Görevler</p>
              <h2 className="lp-h2">Hatırlatmalar cebinizde</h2>
              <p className="lp-lead">
                Ekran görüntüsünün hemen yanına yapılacaklar listesi açın, tek dokunuşla işaretleyin. Görevi ekipten
                birine atayın, tarih koyun; atandığında ve hatırlatma saatinde telefonunuza bildirim gelir.
              </p>
              <ul className="lp-checks">
                <li>Görevler tahtada, öğenin yanında</li>
                <li>Görevlerim ve tüm görevler tek listede</li>
                <li>iPhone, Android ve bilgisayarda bildirim</li>
                <li>Ana ekrana ekleyin, uygulama gibi açılsın</li>
              </ul>
            </div>
            <div className="lp-split__visual" aria-hidden>
              <div className="lp-phone">
                <div className="lp-phone__notch" />
                <div className="lp-phone__time">09:41</div>
                <div className="lp-notif">
                  <div className="lp-notif__app">
                    <span className="lp-notif__icon">m</span> musved <em>şimdi</em>
                  </div>
                  <b>Yeni görev: Ana sayfa görselleri</b>
                  <span>Ayşe sana atadı · son tarih 12.12 17:00</span>
                </div>
                <div className="lp-notif lp-notif--2">
                  <div className="lp-notif__app">
                    <span className="lp-notif__icon">m</span> musved <em>08:30</em>
                  </div>
                  <b>Bugün 3 görevin var</b>
                  <span>Logo taslakları · Menü metinleri · Fiyat tablosu</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Nasıl çalışır ── */}
        <section className="lp-section lp-section--alt" id="nasil">
          <div className="lp-wrap">
            <p className="lp-eyebrow">Nasıl çalışır</p>
            <h2 className="lp-h2">Üç adımda başlayın</h2>
            <ol className="lp-steps">
              <li>
                <span className="lp-steps__n">1</span>
                <h3>Kaydolun</h3>
                <p>E-postanıza gelen kodla adresinizi doğrulayın, şifrenizi belirleyin; ekibiniz hazır.</p>
              </li>
              <li>
                <span className="lp-steps__n">2</span>
                <h3>Ekibinizi davet edin</h3>
                <p>Ayarlar → Ekip'ten e-posta ile davet edin. Davet edilen kişi doğrudan ekibinize katılır.</p>
              </li>
              <li>
                <span className="lp-steps__n">3</span>
                <h3>Birlikte çalışın</h3>
                <p>Proje açın, tahtaya çizin, yapıştırın, not ve görev ekleyin. Değişiklikler herkeste anında görünür.</p>
              </li>
            </ol>
          </div>
        </section>

        {/* ── SSS ── */}
        <section className="lp-section" id="sss">
          <div className="lp-wrap lp-faq">
            <div>
              <p className="lp-eyebrow">Sık sorulanlar</p>
              <h2 className="lp-h2">Aklınıza takılanlar</h2>
            </div>
            <div className="lp-faq__list">
              {FAQ.map((q) => (
                <details key={q.q} className="lp-faq__item">
                  <summary>{q.q}</summary>
                  <p>{q.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── Son çağrı ── */}
        <section className="lp-final">
          <div className="lp-wrap lp-final__inner">
            <h2>Ekibinizin tahtası bir dakikada hazır.</h2>
            <p>Kaydolun, ekibinizi davet edin, ilk projenizi açın.</p>
            <Link to="/kaydol" className="lp-btn lp-btn--light lp-btn--lg">
              Ücretsiz başla
            </Link>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer__inner">
          <Logo />
          <p>
            Açık kaynak <a href="https://github.com/excalidraw/excalidraw" target="_blank" rel="noreferrer">Excalidraw</a>{" "}
            üzerine kuruludur.
          </p>
          <Link to="/giris">Giriş yap</Link>
        </div>
      </footer>
    </div>
  );
}

const FEATURES = [
  { emoji: "✏️", tint: "#e3e2fe", title: "Sonsuz tuval", text: "Çizin, şekil ekleyin, ok bağlayın, yapışkan not bırakın. El çizimi görünümüyle fikirler rahatça akar." },
  { emoji: "👥", tint: "#d3f9d8", title: "Birlikte, aynı anda", text: "Ekipteki herkes aynı tahtada çalışır. Kimin nerede olduğunu imlecinden, adıyla görürsünüz." },
  { emoji: "🖼️", tint: "#fff3bf", title: "Görselin altına not", text: "Ekran görüntüsü yapıştırınca altında yazmaya hazır not kutusu açılır. Geri bildirim kaybolmaz." },
  { emoji: "✅", tint: "#ffe3e3", title: "Görevler ve hatırlatmalar", text: "Öğelerden görev oluşturun, kişiye atayın, tarih koyun. Zamanı gelince bildirim gelir." },
  { emoji: "🗂️", tint: "#d0ebff", title: "Projeler ve sekmeler", text: "Projeler solda, tahtalar altta sekme olarak. Ekipler arasında tek tıkla geçin." },
  { emoji: "🤖", tint: "#f3d9fa", title: "Yapay zekâ için dışa aktar", text: "Tahtayı görselleri ve notlarıyla tek zip olarak indirin; Claude gibi asistanlara olduğu gibi verin." },
];

const FAQ = [
  { q: "musved ücretli mi?", a: "Şu an ücretsiz. Kaydolup ekibinizi kurabilir, istediğiniz kadar proje ve tahta açabilirsiniz." },
  { q: "Ekibime kaç kişi ekleyebilirim?", a: "Bir ekipte en fazla 50 kişi olabilir. Bir kişi birden fazla ekipte yer alabilir ve ekipler arasında sol üstten geçebilir." },
  { q: "Verilerimi kimler görebilir?", a: "Bir projeyi yalnızca paylaştığınız kişiler ve ekip yöneticileri görür. Tahtalar, notlar, görevler ve görseller de aynı kurala uyar." },
  { q: "Telefonda ve tablette çalışır mı?", a: "Evet. Tarayıcıdan açabilir ya da ana ekrana ekleyip uygulama gibi kullanabilirsiniz. iPhone'da bildirimler için ana ekrana eklemek gerekir." },
  { q: "Şifremi unutursam?", a: "Giriş ekranında “Şifremi unuttum”a dokunun; e-postanıza gelen kodla yeni şifrenizi belirleyin." },
];

/** Giriş bölümündeki tahta görseli (HTML/CSS ile çizilmiş canlı bir örnek) */
function BoardMock() {
  return (
    <div className="lp-board" aria-hidden>
      <div className="lp-board__bar">
        <span className="lp-dot" />
        <span className="lp-dot" />
        <span className="lp-dot" />
        <div className="lp-board__tools">
          {Array.from({ length: 9 }).map((_, i) => (
            <i key={i} className={i === 2 ? "is-on" : ""} />
          ))}
        </div>
        <div className="lp-board__avatars">
          <span style={{ background: "#e03131" }}>A</span>
          <span style={{ background: "#1971c2" }}>M</span>
          <span style={{ background: "#2f9e44" }}>E</span>
        </div>
      </div>
      <div className="lp-board__canvas">
        <div className="lp-b-frame">
          <span className="lp-b-frame__label">Ana sayfa</span>
          <div className="lp-b-shot">
            <span />
            <span />
            <span className="is-short" />
            <b />
          </div>
          <p className="lp-hand lp-b-note">Başlık daha büyük olmalı</p>
        </div>
        <div className="lp-sticky lp-sticky--y">
          Kampanya metni
          <br />
          perşembeye
        </div>
        <div className="lp-sticky lp-sticky--p">Renk paleti?</div>
        <svg className="lp-b-arrow" viewBox="0 0 160 80" fill="none">
          <path d="M5 60 C 50 10, 110 10, 150 40" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M138 30 L151 41 L135 46" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="lp-b-shape">Yayın</div>
        <div className="lp-b-task">
          <span className="lp-b-task__check" /> Görselleri yükle <em>Ayşe · Cuma</em>
        </div>
        <div className="lp-cursor lp-cursor--1" style={{ "--c": "#e03131" } as React.CSSProperties}>
          <svg viewBox="0 0 16 20">
            <path d="M1 1 L1 16 L5 12 L8 19 L11 18 L8 11 L14 11 Z" fill="currentColor" stroke="#fff" strokeWidth="1.2" />
          </svg>
          <span>Ayşe</span>
        </div>
        <div className="lp-cursor lp-cursor--2" style={{ "--c": "#1971c2" } as React.CSSProperties}>
          <svg viewBox="0 0 16 20">
            <path d="M1 1 L1 16 L5 12 L8 19 L11 18 L8 11 L14 11 Z" fill="currentColor" stroke="#fff" strokeWidth="1.2" />
          </svg>
          <span>Mert</span>
        </div>
      </div>
    </div>
  );
}
