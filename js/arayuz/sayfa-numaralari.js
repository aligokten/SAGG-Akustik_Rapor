/**
 * sayfa-numaralari.js — Raporu A4 kâğıtlara dizer; sayfa numaralarını ve
 * içindekileri doldurur.
 *
 * Bir bölümün kaç kâğıda basılacağı ekrandan okunamaz: yazdırma biçemleri
 * düzeni gerçekten değiştirir (tablo yazı boyu 10,5 px'e iner, `.tablo-sar`
 * kaydırması kapanır ve hücreler satır atlar, kenar çubuğu kalkar, şekil
 * yükseklikleri kısılır). Ekranda ölçülen yükseklikle sayfa numarası vermek,
 * doğru görünen ama yanlış bir içindekiler üretirdi.
 *
 * Bu yüzden ölçüm, YAZDIRMA KURALLARININ KENDİSİYLE yapılır: biçem
 * sayfasındaki `@media print` blokları geçici olarak `all` medyasına
 * çevrilir, rapor A4'ün yazılabilir genişliğine kısılır, yükseklikler
 * okunur, sonra her şey geri alınır. Kuralların ikinci bir kopyası
 * tutulmadığı için biçem değiştiğinde ölçüm kendiliğinden uyar.
 */

/** A4 (210×297 mm), 10 mm kenar boşluğu, 96 dpi. */
export const A4_YAZILABILIR_GENISLIK = (210 - 20) / 25.4 * 96;   // ≈ 718,1 px
export const A4_YAZILABILIR_YUKSEKLIK = (297 - 20) / 25.4 * 96;  // ≈ 1047,1 px

/**
 * Sayfa numarasına ayrılan alt şerit (px).
 *
 * İçerik bu şeride hiç girmez; numara ile altbilgi metni birbirinin üstüne
 * binmesin diye. Şeridi ayırmamak, numarayı "…Katmanlı Model v3" satırının
 * üzerine bastırıyordu.
 */
const NUMARA_SERIDI = 26;

/**
 * Doğrulama QR'ı varken alt şerit büyür: QR ~13 mm (≈49 px) ve iki satır
 * metin taşır. Şerit sayfalamaya girdiği için içerik buna göre sayfalanır.
 */
const QR_SERIDI = 56;

/** Ölçüm turunda geçerli şerit yüksekliği (QR şablonu varsa büyük). */
let serit = NUMARA_SERIDI;

/**
 * `@media print` bloklarını geçici olarak açar ve `geri()` döndürür.
 *
 * Başka bir kaynaktan gelen (cross-origin) biçem sayfasında `cssRules`
 * okunamaz; o durumda sessizce atlanır — ölçüm yine de yapılır, yalnızca
 * daha az doğru olur.
 */
function yazdirmaKurallariniAc() {
  const degisenler = [];
  for (const sayfa of Array.from(document.styleSheets)) {
    let kurallar;
    try { kurallar = sayfa.cssRules; } catch { continue; }
    if (!kurallar) continue;
    for (const kural of Array.from(kurallar)) {
      if (kural.type !== CSSRule.MEDIA_RULE) continue;
      const metin = kural.media.mediaText;
      if (!/\bprint\b/.test(metin) || /\ball\b/.test(metin)) continue;
      degisenler.push([kural.media, metin]);
      kural.media.mediaText = 'all';
    }
  }
  return () => { for (const [medya, metin] of degisenler) medya.mediaText = metin; };
}

/**
 * Bir bölümün içeriğini "atom"lara ayırır.
 *
 * Atom, sayfaya sığan en dış bloktur; sayfadan uzun bir kap varsa onun
 * çocuklarına inilir. Tablo da bir atomdur, ama satırları ayrıca tutulur:
 * gerektiğinde satır arasından bölünebilir. Her atomun bölüm başına göre
 * KONUMU kaydedilir — yükseklikleri toplamak yerine konum kullanmak
 * zorunludur: `getBoundingClientRect()` kenar boşluklarını (margin) içermez
 * ve daralan boşluklarla birlikte toplam, gerçek yükseklikten yüzlerce
 * piksel sapar.
 */
function atomlar(kap, bolumUst, liste = []) {
  for (const c of Array.from(kap.children)) {
    const r = c.getBoundingClientRect();
    if (r.height <= 0) continue;
    const bicem = getComputedStyle(c);
    if (bicem.position === 'absolute') continue;
    const tablo = c.matches('table') ? c : c.matches('.tablo-sar') ? c.querySelector('table') : null;
    if (!tablo && r.height > A4_YAZILABILIR_YUKSEKLIK - serit
        && c.children.length > 0 && bicem.display === 'block') {
      atomlar(c, bolumUst, liste);
      continue;
    }
    const atom = {
      el: c, ust: r.top - bolumUst, h: r.height,
      sonrakiyle: bicem.breakAfter === 'avoid' || c.matches('.rapor-altbilgi'),
      altbilgi: c.matches('.rapor-altbilgi'),
    };
    if (tablo) {
      atom.basH = tablo.tHead?.getBoundingClientRect().height || 0;
      atom.satirlar = Array.from(tablo.tBodies).flatMap((t) => Array.from(t.rows)).map((el) => {
        const q = el.getBoundingClientRect();
        return { el, ust: q.top - bolumUst, h: q.height };
      });
    }
    liste.push(atom);
  }
  return liste;
}

/**
 * Atomları kâğıtlara dizer. DOM'a dokunmaz; testlerle sınanır.
 *
 * Kural: hiçbir atom alt şeride (QR ve sayfa numarası) giremez. Sığmayan
 * blok sonraki kâğıdın başına itilir; bu itme sonraki bütün blokları kaydırır.
 *   - `sonrakiyle` (başlık) ardından gelenle birlikte taşınır.
 *   - Altbilgi hiçbir zaman kâğıda tek başına düşmez: kendinden önceki
 *     bölümü ya da tablonun son satırlarını yanında götürür.
 *   - Tablo, `bol` açıksa ya da bir kâğıda sığmıyorsa satır arasından
 *     bölünür; sütun başlığı yeni kâğıtta yinelenir (`basH`).
 *
 * @param {Array<{ust:number,h:number,sonrakiyle?:boolean,altbilgi?:boolean,
 *   basH?:number,satirlar?:Array<{ust:number,h:number}>}>} liste
 * @returns {{kagit:number, bolunen:number,
 *   kaydirmalar:Array<{atom:number, satir:number|null, miktar:number, sayfa:number}>}}
 */
export function sayfala(liste, { sayfa, altSerit, bol = false }) {
  const kaydirmalar = [];
  const dolum = sayfa - altSerit;
  let k = 0;
  let bolunen = 0;
  let sonIten = -1;      // itme yapılan son atom; altbilgi bunun gerisine gidemez

  const kagitNo = (y) => Math.floor((y + 0.5) / sayfa);
  const it = (atom, satir, y, basH = 0) => {
    const no = kagitNo(y) + 1;
    const miktar = no * sayfa - y;
    kaydirmalar.push({ atom, satir, miktar, sayfa: no });
    k += miktar + basH;
    sonIten = atom;
  };
  const bolunur = (a) => (a.satirlar?.length || 0) >= 2
    && (a.h > dolum || (bol && a.satirlar.length >= 5));
  /** Atomun kâğıtta kalabilmesi için sığması gereken en küçük parçasının altı. */
  const enAz = (a) => (bolunur(a) ? a.satirlar[1].ust + a.satirlar[1].h : a.ust + a.h);

  for (let i = 0; i < liste.length; i += 1) {
    const a = liste[i];
    let j = i;
    while (liste[j].sonrakiyle && liste[j + 1]) j += 1;
    let taban = enAz(liste[j]);
    if (taban - a.ust > dolum) taban = enAz(a);

    const ust = a.ust + k;
    const sinir = kagitNo(ust) * sayfa + dolum;
    const basta = ust - kagitNo(ust) * sayfa < 1;
    if (taban + k > sinir + 0.5 && !basta) {
      if (a.altbilgi) altbilgiyiIt(i, taban);
      else it(i, null, ust);
    }

    if (!bolunur(a)) continue;
    let bolundu = false;
    for (let r = 0; r < a.satirlar.length; r += 1) {
      const s = a.satirlar[r];
      const y = s.ust + k;
      if (r === 0 || s.h > dolum || y + s.h <= kagitNo(y) * sayfa + dolum + 0.5) continue;
      // Son satır tek başına kalmasın.
      const q = r === a.satirlar.length - 1 && r > 2 ? r - 1 : r;
      it(i, q, a.satirlar[q].ust + k, a.basH || 0);
      bolundu = true;
    }
    if (bolundu) bolunen += 1;
  }

  /** Altbilgiyi, önündeki içerikten anlamlı bir parçayla birlikte iter. */
  function altbilgiyiIt(i, taban) {
    let j = i;
    while (j - 1 > sonIten && taban - liste[j - 1].ust <= dolum * 0.5) {
      j -= 1;
      if (liste[j].sonrakiyle) break;      // bölüm başlığına ulaşıldı
    }
    const onceki = liste[i - 1];
    if (j === i && onceki?.satirlar?.length >= 6) {
      const r = onceki.satirlar.length - 3;
      const y = onceki.satirlar[r].ust + k;
      if (kagitNo(y) === kagitNo(liste[i].ust + k)) {
        it(i - 1, r, y, onceki.basH || 0);
        bolunen += 1;
        return;
      }
    }
    it(j, null, liste[j].ust + k);
  }

  const son = liste.length ? Math.max(...liste.slice(-3).map((a) => a.ust + a.h)) + k : 0;
  return { kagit: Math.max(1, Math.floor((son - 1) / sayfa) + 1), bolunen, kaydirmalar };
}

/**
 * Dizgi seçenekleri arasından en az kâğıt tutanı, eşitlikte en rahat okunanı
 * seçer. Tabloyu bölmek, dizgiyi bir buçuk kademe sıkmaya denk sayılır.
 */
export function enIyiDizgi(secenekler) {
  const bedel = (x) => x.sik + (x.bolunen ? 1.5 : 0);
  return secenekler.reduce((en, x) => (!en || x.kagit < en.kagit
    || (x.kagit === en.kagit && bedel(x) < bedel(en)) ? x : en), null);
}

/** Sıkılık kademeleri: css/stil.css → `.rapor.sik-1` … `.sik-3` (yalnızca baskı). */
const SIKLIK = [0, 1, 2, 3];

function sikligiAyarla(bolum, n) {
  for (const x of SIKLIK) bolum.classList.toggle(`sik-${x}`, x > 0 && x === n);
}

/**
 * Kapak sayfaları sabit ölçülü, tek kâğıtlık tasarımlardır; ölçülmezler.
 * (Alt kenar boşlukları sıfır olduğu için yükseklikleri öteki sayfalardan
 * farklıdır ve genel ölçüm onları iki kâğıt sayardı.)
 */
const TEK_KAGIT = new Set(['kapak', 'arkaKapak']);

/**
 * Her bölüm için en uygun dizgiyi bulur ve uygular.
 *
 * Bütün bölümler aynı anda aynı kademeye alınır; böylece bölüm sayısından
 * bağımsız olarak kademe başına tek bir düzen hesabı yapılır.
 */
function dizgileriBul(bolumler) {
  const secenekler = new Map(bolumler.map((b) => [b, []]));
  const olculecek = bolumler.filter((bolum) => !TEK_KAGIT.has(bolum.dataset.bolumId));
  for (const sik of SIKLIK) {
    for (const b of olculecek) sikligiAyarla(b, sik);
    for (const b of olculecek) {
      const liste = atomlar(b, b.getBoundingClientRect().top);
      for (const bol of [false, true]) {
        const d = sayfala(liste, { sayfa: A4_YAZILABILIR_YUKSEKLIK, altSerit: serit, bol });
        secenekler.get(b).push({ ...d, sik, liste });
      }
    }
  }
  const sonuc = new Map();
  for (const b of bolumler) {
    const en = enIyiDizgi(secenekler.get(b)) || { kagit: 1, kaydirmalar: [], sik: 0, liste: [] };
    sikligiAyarla(b, en.sik);
    sonuc.set(b, en);
  }
  return sonuc;
}

/** Kapak sayfaları numaralanmaz. */
export const NUMARASIZ = new Set(['kapak', 'arkaKapak']);

/** Önceki turdan kalan dolgu ve numaraları siler (ölçüm bunlarsız yapılmalı). */
function izleriSil(kok) {
  for (const el of kok.querySelectorAll('.sayfa-dolgu, .sayfa-satir, .sayfa-no, .sayfa-qr-yer')) el.remove();
  for (const el of kok.querySelectorAll('.tablo-bolundu')) el.classList.remove('tablo-bolundu');
}

/**
 * İtmelerin olacağı yere, tam o yükseklikte dolgu koyar.
 *
 * Bir blok aşağı itildiğinde kâğıdın altında kalan boşluğun DOM'da KARŞILIĞI
 * YOKTUR ve oraya mutlak konumla ulaşılamaz. Dolgu bu boşluğu gerçekten var
 * eder: blok ineceği yere doğal olarak iner, DOM konumu ile basılı konum
 * birebir örtüşür ve numaralar sayfa yüksekliğinin katlarına konabilir.
 *
 * Dolgu, komşu blokların birbirine geçen kenar boşluklarını ayırdığı için
 * sonraki blok birkaç piksel sapar; yükseklik ölçülerek düzeltilir.
 * `sira`. itme bütün bölümlerde birlikte işlenir (tek düzen hesabı).
 */
function dolgulariKoy(dizgiler) {
  const enCok = Math.max(0, ...Array.from(dizgiler.values(), (d) => d.kaydirmalar.length));
  for (let sira = 0; sira < enCok; sira += 1) {
    const konan = [];
    for (const [bolum, d] of dizgiler) {
      const k = d.kaydirmalar[sira];
      if (!k) continue;
      const atom = d.liste[k.atom];
      let boy, hedef;
      if (k.satir === null) {
        boy = document.createElement('div');
        boy.className = 'sayfa-dolgu';
        hedef = atom.el;
        hedef.parentElement.insertBefore(boy, hedef);
      } else {
        const satir = atom.satirlar[k.satir].el;
        const dolgu = document.createElement('tr');
        dolgu.className = 'sayfa-satir';
        boy = document.createElement('td');
        boy.colSpan = 99;
        dolgu.appendChild(boy);
        satir.parentElement.insertBefore(dolgu, satir);
        hedef = satir;
        for (const b of Array.from(satir.closest('table').tHead?.rows || [])) {
          const kopya = b.cloneNode(true);
          kopya.classList.add('sayfa-satir');
          satir.parentElement.insertBefore(kopya, satir);
          if (hedef === satir) hedef = kopya;
        }
        atom.el.classList.add('tablo-bolundu');
      }
      boy.style.height = `${k.miktar}px`;
      konan.push({ bolum, boy, hedef, k });
    }
    const sapmalar = konan.map(({ bolum, hedef, k }) => k.sayfa * A4_YAZILABILIR_YUKSEKLIK
      - (hedef.getBoundingClientRect().top - bolum.getBoundingClientRect().top));
    konan.forEach(({ boy, k }, i) => {
      boy.style.height = `${Math.max(0, k.miktar + sapmalar[i])}px`;
    });
  }
}

/** Sayfa numaralarını (ve QR'ı) kâğıtların alt şeridine yerleştirir. */
function numaralariYerlestir(bolum, ilkSayfa, kagit, qrSablonu = null) {
  if (NUMARASIZ.has(bolum.dataset.bolumId)) return;

  for (let i = 1; i <= kagit; i += 1) {
    const el = document.createElement('div');
    el.className = 'sayfa-no';
    el.textContent = String(ilkSayfa + i - 1);
    el.style.top = `${Math.round(i * A4_YAZILABILIR_YUKSEKLIK - serit + (serit - 12) / 2)}px`;
    bolum.appendChild(el);

    // Doğrulama QR'ı: aynı kâğıdın alt bilgisinin sol köşesine.
    if (qrSablonu) {
      const qr = document.createElement('div');
      qr.className = 'sayfa-qr-yer';
      qr.style.top = `${Math.round(i * A4_YAZILABILIR_YUKSEKLIK - serit + 3)}px`;
      qr.appendChild(qrSablonu.content.cloneNode(true));
      bolum.appendChild(qr);
    }
  }
}

/**
 * Bir ölçüm turu: bölümleri ölçer, içindekiler satırlarını doldurur.
 *
 * Ölçüm senkron yapılır ve düzen değişikliği aynı karede geri alınır; bu
 * yüzden kullanıcı bir titreme görmez.
 *
 * @param {Element} kok Raporun kapsayıcısı (#icerik)
 * @returns {Map<string,number>|null} Bölüm kimliği → başlangıç sayfası
 */
function olc(kok) {
  const bolumler = Array.from(kok.querySelectorAll('.rapor[data-bolum-id]'));
  const hedefler = Array.from(kok.querySelectorAll('.ic-sayfa[data-bolum-ref]'));
  if (!bolumler.length || !hedefler.length) return null;

  const kapsayici = bolumler[0].parentElement;
  const eskiGenislik = kapsayici.style.width;
  const eskiMaks = kapsayici.style.maxWidth;

  const geri = yazdirmaKurallariniAc();
  kapsayici.style.width = `${A4_YAZILABILIR_GENISLIK}px`;
  kapsayici.style.maxWidth = `${A4_YAZILABILIR_GENISLIK}px`;

  const qrSablonu = kok.querySelector('template.dogrulama-altbilgi');
  serit = qrSablonu ? QR_SERIDI : NUMARA_SERIDI;

  const sayfalar = new Map();
  try {
    // Ölçüm önceki turun dolgularından arınmış düzende yapılmalı.
    izleriSil(kok);
    const dizgiler = dizgileriBul(bolumler);
    dolgulariKoy(dizgiler);
    let imlec = 1;
    for (const b of bolumler) {
      sayfalar.set(b.dataset.bolumId, imlec);
      const { kagit } = dizgiler.get(b);
      numaralariYerlestir(b, imlec, kagit, qrSablonu);
      imlec += kagit;
    }
  } finally {
    kapsayici.style.width = eskiGenislik;
    kapsayici.style.maxWidth = eskiMaks;
    geri();
  }

  for (const h of hedefler) {
    const n = sayfalar.get(h.dataset.bolumRef);
    h.textContent = n == null ? '—' : String(n);
  }
  return sayfalar;
}

/**
 * İçindekilerin sayfa numaralarını doldurur; resimler yüklendikçe tazeler.
 *
 * Çizimden hemen sonra yapılan ölçümde kat planı ve kesit görselleri henüz
 * çözülmemiş olur: `<img>` yüksekliği 0 okunur ve o bölümler bir kâğıt
 * eksik sayılır — ölçülen bir örnekte bu, sonraki bütün numaraları bir
 * kaydırıyordu. Bu yüzden ilk tur hemen (numaralar boş kalmasın diye),
 * ikinci tur bekleyen görseller yüklendikten sonra yapılır.
 *
 * @param {Element} kok Raporun kapsayıcısı (#icerik)
 */
export function icindekileriDoldur(kok = document) {
  const sonuc = olc(kok);

  const bekleyen = Array.from(kok.querySelectorAll('.rapor img'))
    .filter((i) => !i.complete || i.naturalHeight === 0);
  if (bekleyen.length) {
    let kalan = bekleyen.length;
    const bitti = () => {
      kalan -= 1;
      if (kalan > 0) return;
      // Rapor bu arada yeniden çizilmiş olabilir; ölçüm kabı yeniden sorgular.
      try { olc(kok); } catch { /* ölçüm başarısızsa numaralar olduğu gibi kalır */ }
    };
    for (const i of bekleyen) {
      i.addEventListener('load', bitti, { once: true });
      i.addEventListener('error', bitti, { once: true });
    }
  }
  return sonuc;
}
