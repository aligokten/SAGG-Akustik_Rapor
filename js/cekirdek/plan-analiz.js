/**
 * plan-analiz.js — Mimari plandan mahalleri, ölçüleri ve komşulukları bulur.
 *
 * Yöntem, çizimi ince bir ızgaraya basmaktır (hücre ≈ 2–5 cm):
 *
 *   1. Duvar, kapı ve pencere katmanlarındaki çizgiler ızgaraya "engel"
 *      olarak işlenir. Kapı boşlukları, karşılıklı duran iki duvar ucu
 *      (kasa) arasında kendiliğinden kapatılır; böylece kapısı açık çizilmiş
 *      iki oda tek mahal gibi görünmez.
 *   2. Izgaranın kenarından başlayan taşırma "dışarısı"nı bulur; engellerle
 *      çevrili kalan her bölge bir adaydır. Duvarın iki yüzü arasındaki ince
 *      şeritler ve küçük artıklar elenir, geri kalanlar mahaldir.
 *   3. Her mahalin alanı, çevresi ve iç ölçüleri hücrelerden; ortak duvar ve
 *      cephe uzunlukları, mahal sınırından duvarın içine doğru atılan
 *      ışınlardan bulunur (ışın başka bir mahale varırsa ortak duvar,
 *      dışarıya varırsa cephedir).
 *
 * Vektörel yüz bulma yerine ızgara seçildi, çünkü gerçek çizimler kusurludur:
 * tam birleşmeyen köşeler, üst üste binen çizgiler, kesilmemiş duvar
 * birleşimleri ızgarada sorun çıkarmaz.
 *
 * Bütün uzunluklar metredir. Saf JavaScript'tir, DOM'a dokunmaz.
 */

export const ROLLER = {
  duvar: 'Duvar',
  sagg: 'SAGG (blok ve katmana göre otomatik)',
  pencere: 'Doğrama (pencere, kasa, kanat)',
  kapi: 'Kapı açılış yayı',
  diger: 'Diğer (göster)',
  gizle: 'Gizle',
};

/** Engel sayılan roller. */
const ENGEL_ROLLERI = new Set(['duvar', 'pencere', 'kapi']);

export const BIRIMLER = { 0.001: 'Milimetre', 0.01: 'Santimetre', 1: 'Metre', 0.0254: 'İnç' };

const sade = (s) => String(s || '').toLocaleLowerCase('tr')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');

// Rev02 s. 3–4, 14–15. P_CEPHE, korkuluk, çatı ve detay plan açıklığı değildir.
const sgKatman = (ad) => sade(ad).trim().split('|').pop();
export function saggBlokRolu(ad) {
  const a = sgKatman(ad);
  const m = /^sg([23])_(?:d_([a-z0-9_]+)|v_([a-z0-9_]+)_\d+)$/.exec(a);
  if (!m) return null;
  const tip = m[2] || m[3];
  if (m[1] === '2') {
    if (/^(kapi|cift|asim|surme|cep|katlanir)$/.test(tip)) return 'kapi';
    if (/^(sabit|pencere3?|p_surme|p_kose)$/.test(tip)) return 'pencere';
  } else {
    // SG3 K/P blokları gerçek en × yükseklik görünüşleridir.
    if (/^[kp]0[1-6]$/.test(tip)) return 'gorunus';
  }
  return null;
}

/** Katman adından rol tahmini. Kullanıcı sonradan değiştirebilir. */
export function rolTahmini(ad) {
  const sg = sgKatman(ad);
  if (/^sg-(kesit|kontur|tasiyici)$/.test(sg)) return 'duvar';
  if (sg === 'sg-dograma') return 'sagg';
  if (/^sg-(donati|olcu|tarama)$/.test(sg)) return 'gizle';
  if (sg === 'sg-gorunus') return 'diger';
  const a = sade(ad);
  if (/olcu|dim|aks|grid|defpoints|antet|pafta|viewport|tarama|hatch|mobilya|tefris|furn|kot/.test(a)) return 'gizle';
  if (/pencere|window|glaz|glass|dograma|joinery|(^|[^a-z])cam([^a-z]|$)/.test(a)) return 'pencere';
  if (/kapi|door|openn?ing|acilis/.test(a)) return 'kapi';
  // Kolon/perde (bearing) çizgileri de mahali sınırlar. Sıva (plaster) katmanı
  // engel sayılmaz: mimari planda yazılı alanlar duvardan duvara ölçülür.
  if (/siva|plaster/.test(a)) return 'diger';
  if (/duvar|wall|perde|beton|kolon|column|tasiyici|bearing|struct|yigma|tugla|bims/.test(a)) return 'duvar';
  return 'diger';
}

/**
 * Çizim biriminin metre karşılığı.
 *
 * $INSUNITS güvenilirse o kullanılır. Yoksa yazı yüksekliğine bakılır: plan
 * üzerindeki mahal yazıları gerçek ölçüde kabaca 10–40 cm'dir, dolayısıyla
 * yükseklik ~0,2 ise çizim metre, ~20 ise santimetre, ~200 ise milimetredir.
 * Yazı da yoksa çizimin genişliğinden tahmin edilir.
 */
export function olcekTahmini(cizim) {
  const kod = { 1: 0.0254, 4: 0.001, 5: 0.01, 6: 1 }[cizim.birimKodu];
  if (kod) return kod;
  const h = (cizim.yazilar || []).map((y) => y.h).filter((x) => x > 0).sort((a, b) => a - b);
  if (h.length >= 3) {
    const orta = h[Math.floor(h.length / 2)];
    return orta < 2 ? 1 : orta < 60 ? 0.01 : 0.001;
  }
  // Başlık ve yeterli yazı yoksa yalnız belirgin Rev02 çiziminde cm.
  const sg = new Set(Object.keys(cizim.katmanlar || {}).map(sgKatman)
    .filter((k) => /^sg-(kesit|kontur|tasiyici|dograma)$/.test(k)));
  if (sg.size >= 2 || Object.values(cizim.yolBloklari || {})
    .some((d) => Object.values(d).some(saggBlokRolu))) return 0.01;
  const s = cizim.sinir;
  const d = s ? Math.max(s[2] - s[0], s[3] - s[1]) : 0;
  return d > 20000 ? 0.001 : d > 300 ? 0.01 : 1;
}

/** Yeni yüklenen çizim için başlangıç ayarı. */
export function varsayilanAyar(cizim) {
  const roller = {};
  for (const [ad, k] of Object.entries(cizim.katmanlar || {})) {
    if (!k.yol) continue;
    const rol = rolTahmini(ad);
    const bloklar = cizim.yolBloklari?.[ad];
    // SG2 kapı açılış yayları SG-DONATI üzerindedir. Serbest tefriş engel olmaz.
    const yay = sgKatman(ad) === 'sg-donati' && bloklar
      && Object.values(bloklar).some((b) => saggBlokRolu(b) === 'kapi');
    const otomatik = bloklar && ((rol !== 'gizle' && sgKatman(ad) !== 'sg-gorunus') || yay);
    roller[ad] = k.kapali ? 'gizle' : otomatik ? 'sagg' : rol;
  }
  return { olcek: olcekTahmini(cizim), roller, kapiKapat: true, ekCizgiler: [] };
}

/** Mahal adından yönetmelikteki konut mekân türü tahmini (bulunamazsa null). */
export function mekanTahmini(ad) {
  const a = sade(ad);
  if (!a) return null;
  if (/kazan|teknik|jenerator|hidrofor|makine|trafo/.test(a)) return 'konut-teknik-merkezler';
  if (/mutfak|banyo|wc|tuvalet|dus|lavabo|camasir|kiler/.test(a)) return 'konut-mutfaklar-banyo';
  if (/hol|koridor|antre|merdiven|sahanlik|asansor|giris|lobi/.test(a)) return 'konut-sirkulasyon-alanlari';
  if (/yatak|ebeveyn|cocuk|misafir|genc/.test(a)) return 'konut-yatak-odalari';
  if (/salon|oturma|yasam|yemek|oda|calisma/.test(a)) return 'konut-yasam-alanlari';
  return null;
}

/* ── Analiz ────────────────────────────────────────────────────────── */

const ENGEL = -1;
const DIS = -2;
const KAPI = -3;

const VARSAYILAN = {
  duvarEnCok: 0.7,     // ışınların duvar içinde gideceği en uzun yol (m)
  kapiEnAz: 0.55,      // kendiliğinden kapatılan boşluk aralığı (m)
  kapiEnCok: 2.1,
  enKucukAlan: 1.0,    // bundan küçük bölge mahal sayılmaz (m²)
  enKucukGenislik: 0.42,   // 2·alan/çevre bunun altındaysa duvar içi şerittir
  hucreSayisi: 8e6,
  bosluk: 0.08,        // bundan dar açıklıklar sızdırmaz sayılır (m)
};

/**
 * @param {Object} cizim dxfOku çıktısı
 * @param {Object} ayar { olcek, roller, kapiKapat, ekCizgiler:[[x1,y1,x2,y2]] (m) }
 */
export function planAnalizi(cizim, ayar = {}) {
  const A = { ...VARSAYILAN, ...ayar };
  const olcek = Number(A.olcek) || 1;
  const roller = A.roller || {};

  /* 1 — Engel parçalarını topla (metre) */
  const parcalar = [];        // x1,y1,x2,y2 düz dizi
  const kapiParcalari = [];   // kapı katmanı ayrı tutulur (bkz. 3b)
  const duvarSayisi = { n: 0 };
  const pencereYollari = [];
  const coklu = new Set(cizim.cokluAileler || []);
  const duvarlar = [];
  for (const [katman, liste] of Object.entries(cizim.yollar || {})) {
    const secim = roller[katman];
    if (secim !== 'sagg' && !ENGEL_ROLLERI.has(secim)) continue;
    const temel = secim === 'sagg' ? rolTahmini(katman) : secim;
    const bloklar = secim === 'sagg' && cizim.yolBloklari?.[katman];
    for (const [i, yol] of liste.entries()) {
      // Bloksuz SG-DOGRAMA sızdırmazlık sağlar, cam alanı üretmez.
      const blok = bloklar?.[i];
      if (blok && coklu.has(blok)) continue;
      const rol = blok ? saggBlokRolu(blok) : temel;
      if (temel === 'gizle' && rol !== 'kapi') continue;
      if (rol !== 'sagg' && !ENGEL_ROLLERI.has(rol)) continue;
      if (rol === 'duvar') duvarlar.push(yol);
      if (rol === 'pencere') pencereYollari.push(yol);
      const hedef = rol === 'kapi' ? kapiParcalari : parcalar;
      for (let i = 0; i + 3 < yol.length; i += 2) {
        hedef.push(yol[i] * olcek, yol[i + 1] * olcek, yol[i + 2] * olcek, yol[i + 3] * olcek);
        if (rol === 'duvar') duvarSayisi.n += 1;
      }
    }
  }
  const duvarParcaSonu = parcalar.length;   // kapı kapatma yalnız çizimden gelenlere bakar
  for (const c of A.ekCizgiler || []) parcalar.push(c[0], c[1], c[2], c[3]);

  const bos = {
    hazir: false, mahaller: [], komsuluklar: [], hucre: 0,
    mahalBul: () => 0, sinir: null, duvarVar: duvarSayisi.n > 0,
  };
  if (parcalar.length + kapiParcalari.length === 0) return bos;

  if (A.kapiKapat !== false) kapiBosluklariniKapat(parcalar, duvarParcaSonu, duvarlar, olcek, A);

  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const dizi of [parcalar, kapiParcalari]) {
    for (let i = 0; i < dizi.length; i += 2) {
      const x = dizi[i], y = dizi[i + 1];
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  const gen = maxx - minx, yuk = maxy - miny;
  if (!(gen > 0) && !(yuk > 0)) return bos;

  /* 2 — Izgara */
  const c = Math.max(0.02, Math.sqrt(Math.max(gen, 0.1) * Math.max(yuk, 0.1) / A.hucreSayisi));
  const pay = 12;
  const x0 = minx - pay * c, y0 = miny - pay * c;
  const W = Math.ceil(gen / c) + 2 * pay + 1;
  const H = Math.ceil(yuk / c) + 2 * pay + 1;
  const et = new Int32Array(W * H);

  // Önce kapılar, sonra duvarlar: aynı hücrede duvar kapıyı ezer.
  for (const [dizi, deger] of [[kapiParcalari, KAPI], [parcalar, ENGEL]]) {
    for (let i = 0; i < dizi.length; i += 4) {
      cizgiBas(et, W, H, deger,
        Math.floor((dizi[i] - x0) / c), Math.floor((dizi[i + 1] - y0) / c),
        Math.floor((dizi[i + 2] - x0) / c), Math.floor((dizi[i + 3] - y0) / c));
    }
  }

  /* 3 — Dışarısı ve bileşenler
   *
   * Gerçek çizimlerde doğrama ile duvar ucu arasında, tam birleşmeyen
   * köşelerde birkaç santimetrelik açıklıklar olur; tek hücrelik bir açıklık
   * bile mahali dışarıya "sızdırır". Bu yüzden taşırma, engellere `r` hücreden
   * yakın olmayan hücrelerde yapılır (2r hücreden dar açıklık geçilemez),
   * sonra etiketler engellere kadar geri büyütülür. Kapı boşlukları (≥ 55 cm)
   * bundan etkilenmez.
   *
   * 4-komşuluk kullanılır; 8-bağlı engel çizgisi 4-komşu taşırmayı sızdırmaz.
   */
  const r = Math.max(1, Math.round(A.bosluk / 2 / c));
  const yakin = engeleYakin(et, W, H, r);

  const yigin = [];
  const tasir = (bas, deger, kisitli) => {
    et[bas] = deger;
    yigin.push(bas);
    while (yigin.length) {
      const i = yigin.pop();
      const x = i % W, y = (i - x) / W;
      for (let d = 0; d < 4; d += 1) {
        const nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const k = ny * W + nx;
        if (et[k] === 0 && !(kisitli && yakin[k])) { et[k] = deger; yigin.push(k); }
      }
    }
  };
  tasir(0, DIS, true);
  let bilesenSayisi = 0;
  for (let i = 0; i < et.length; i += 1) {
    if (et[i] === 0 && !yakin[i]) { bilesenSayisi += 1; tasir(i, bilesenSayisi, true); }
  }

  // Etiketleri engellere kadar geri büyüt (r + 1 adım, katman katman).
  let sinirHucreleri = [];
  for (let i = 0; i < et.length; i += 1) if (yakin[i] && et[i] === 0) sinirHucreleri.push(i);
  for (let adim = 0; adim <= r + 1 && sinirHucreleri.length; adim += 1) {
    const atama = [];
    const kalan = [];
    for (const i of sinirHucreleri) {
      const x = i % W;
      let deger = 0;
      if (x > 0 && et[i - 1] !== 0 && et[i - 1] !== ENGEL && et[i - 1] !== KAPI) deger = et[i - 1];
      else if (x < W - 1 && et[i + 1] !== 0 && et[i + 1] !== ENGEL && et[i + 1] !== KAPI) deger = et[i + 1];
      else if (i >= W && et[i - W] !== 0 && et[i - W] !== ENGEL && et[i - W] !== KAPI) deger = et[i - W];
      else if (i < et.length - W && et[i + W] !== 0 && et[i + W] !== ENGEL && et[i + W] !== KAPI) deger = et[i + W];
      if (deger) atama.push(i, deger); else kalan.push(i);
    }
    for (let k = 0; k < atama.length; k += 2) et[atama[k]] = atama[k + 1];
    sinirHucreleri = kalan;
  }
  // Hiçbir etikete ulaşamayan cepler (ince duvar içleri vb.) kendi bileşenleri olur.
  for (const i of sinirHucreleri) {
    if (et[i] === 0) { bilesenSayisi += 1; tasir(i, bilesenSayisi, false); }
  }

  // Bileşen ölçüleri (büyütmeden sonra)
  const bilesenler = [null];
  for (let b = 1; b <= bilesenSayisi; b += 1) {
    bilesenler.push({ n: 0, cevre: 0, kapi: 0, sx: 0, sy: 0, x0: W, y0: H, x1: -1, y1: -1 });
  }
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const e = et[y * W + x];
      if (e <= 0) continue;
      const ist = bilesenler[e];
      ist.n += 1; ist.sx += x; ist.sy += y;
      if (x < ist.x0) ist.x0 = x; if (x > ist.x1) ist.x1 = x;
      if (y < ist.y0) ist.y0 = y; if (y > ist.y1) ist.y1 = y;
      for (let d = 0; d < 4; d += 1) {
        const nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const k = et[ny * W + nx];
        if (k === e) continue;
        ist.cevre += 1;
        if (k === KAPI) ist.kapi += 1;
      }
    }
  }

  /* 4 — Mahal olanları seç ve sırala (yukarıdan aşağı, soldan sağa) */
  const adaylar = [];
  for (let b = 1; b < bilesenler.length; b += 1) {
    const s = bilesenler[b];
    const alan = s.n * c * c;
    const cevre = s.cevre * c;
    if (alan < A.enKucukAlan || 2 * alan / Math.max(cevre, c) < A.enKucukGenislik) continue;
    adaylar.push({ b, s, alan, cevre, cx: x0 + (s.sx / s.n + 0.5) * c, cy: y0 + (s.sy / s.n + 0.5) * c });
  }
  adaylar.sort((p, q) => (Math.round(q.cy) - Math.round(p.cy)) || (p.cx - q.cx));

  const odaNo = new Int32Array(bilesenler.length);
  const mahaller = adaylar.map((a, i) => {
    odaNo[a.b] = i + 1;
    return {
      no: i + 1,
      alan: 0, cevre: 0, en: 0, boy: 0,     // 5. adımda, kapı bölgeleri katıldıktan sonra ölçülür
      merkez: [a.cx, a.cy],
      ic: [a.cx, a.cy],
      otomatikAd: '',
      yaziliAlan: null,     // planda yazılı alan (varsa; karşılaştırma için)
      ad: '',
      cepheUzunlugu: 0,
      cepheYonleri: 0,
      cepheOrta: null,
      pencereler: [],
      halkalar: [],
    };
  });
  const N = mahaller.length;

  const mahalHucre = (ix, iy) => {
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return 0;
    const e = et[iy * W + ix];
    return e > 0 ? odaNo[e] : 0;
  };
  const mahalBul = (x, y) => mahalHucre(Math.floor((x - x0) / c), Math.floor((y - y0) / c));
  const disMi = (x, y) => {
    const ix = Math.floor((x - x0) / c), iy = Math.floor((y - y0) / c);
    return ix < 0 || iy < 0 || ix >= W || iy >= H || et[iy * W + ix] === DIS;
  };

  /* 3b — Kapı kanadı bölgeleri
   *
   * Açık çizilmiş bir kapının kanadı ile yayı, mahalden çeyrek daire
   * biçiminde küçük bir parça koparır. Bu parça ayrı bir bölge olarak kalırsa
   * mahalin alanı eksik çıkar ve kapının bulunduğu duvarın o kısmı ortak
   * duvar sayılmaz. Kapı çizgisine değen küçük artık bölgeler, çizginin
   * öbür yanındaki mahale katılır; ardından iki yanı aynı mahal olan kapı
   * hücreleri de o mahale verilir.
   */
  if (kapiParcalari.length) {
    const oylar = new Map();
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        if (et[y * W + x] !== KAPI) continue;
        let artik = 0, oda = 0;
        for (let ay = -1; ay <= 1; ay += 1) {
          for (let ax = -1; ax <= 1; ax += 1) {
            const e = et[(y + ay) * W + x + ax];
            if (e <= 0) continue;
            if (odaNo[e]) oda = e;
            else if (bilesenler[e].kapi > 0 && bilesenler[e].n * c * c < 2) artik = e;
          }
        }
        if (!artik || !oda) continue;
        let m = oylar.get(artik);
        if (!m) { m = new Map(); oylar.set(artik, m); }
        m.set(oda, (m.get(oda) || 0) + 1);
      }
    }
    for (const [artik, m] of oylar) {
      let enIyi = 0, enCok = 0;
      for (const [oda, n] of m) if (n > enCok) { enCok = n; enIyi = oda; }
      odaNo[artik] = odaNo[enIyi];
    }
    for (let tur = 0; tur < 2; tur += 1) {
      for (let y = 1; y < H - 1; y += 1) {
        for (let x = 1; x < W - 1; x += 1) {
          const i = y * W + x;
          if (et[i] !== KAPI) continue;
          let oda = 0, bilesen = 0, karisik = false;
          for (let d = 0; d < 4; d += 1) {
            const e = et[i + DX[d] + DY[d] * W];
            const o = e > 0 ? odaNo[e] : 0;
            if (!o) continue;
            if (oda && o !== oda) karisik = true;
            oda = o; bilesen = e;
          }
          if (oda && !karisik) et[i] = bilesen;
        }
      }
    }
  }

  /* 5 — Ölçüler, sınır kenarları, ışınlar (komşuluk + cephe), iç nokta */
  const K = Math.ceil(A.duvarEnCok / c) + 2;
  const kenarlar = mahaller.map(() => new Map());
  const cift = new Map();
  const cephe = mahaller.map(() => [0, 0, 0, 0].map(() => ({ n: 0, sx: 0, sy: 0 })));
  const enYakin = mahaller.map(() => ({ d: Infinity, x: 0, y: 0 }));
  const olcu = mahaller.map(() => ({ n: 0, cevre: 0, sx: 0, sy: 0, x0: W, y0: H, x1: -1, y1: -1 }));
  const V = W + 1;

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const e = et[y * W + x];
      if (e <= 0) continue;
      const m = odaNo[e];
      if (!m) continue;

      const mh = mahaller[m - 1];
      const q = olcu[m - 1];
      q.n += 1; q.sx += x; q.sy += y;
      if (x < q.x0) q.x0 = x; if (x > q.x1) q.x1 = x;
      if (y < q.y0) q.y0 = y; if (y > q.y1) q.y1 = y;
      const wx = x0 + (x + 0.5) * c, wy = y0 + (y + 0.5) * c;
      const uz = (wx - mh.merkez[0]) ** 2 + (wy - mh.merkez[1]) ** 2;
      if (uz < enYakin[m - 1].d) enYakin[m - 1] = { d: uz, x: wx, y: wy };

      for (let d = 0; d < 4; d += 1) {
        const nx = x + DX[d], ny = y + DY[d];
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) {
          const k = et[ny * W + nx];
          if (k > 0 && odaNo[k] === m) continue;
        }
        q.cevre += 1;

        // Sınır kenarı (mahal solda kalacak yönde): çokgen için
        const [ax, ay, bx, by] = KENAR[d];
        kenarEkle(kenarlar[m - 1], (y + ay) * V + (x + ax), (y + by) * V + (x + bx));

        // Işın: duvarın içinden geçip neye varıyor?
        for (let k = 1; k <= K; k += 1) {
          const rx = x + DX[d] * k, ry = y + DY[d] * k;
          if (rx < 0 || ry < 0 || rx >= W || ry >= H) break;
          const r = et[ry * W + rx];
          if (r === ENGEL || r === KAPI) continue;
          if (r === DIS) {
            const s = cephe[m - 1][d];
            s.n += 1; s.sx += x0 + (x + 0.5 + DX[d] * k / 2) * c; s.sy += y0 + (y + 0.5 + DY[d] * k / 2) * c;
            break;
          }
          const o = odaNo[r];
          if (!o) continue;              // duvar içi şerit ya da artık: devam
          if (o !== m) {
            const anahtar = m < o ? m * (N + 1) + o : o * (N + 1) + m;
            let p = cift.get(anahtar);
            if (!p) { p = { a: Math.min(m, o), b: Math.max(m, o), n: 0, sx: 0, sy: 0, dusey: 0 }; cift.set(anahtar, p); }
            p.n += 1; if (d < 2) p.dusey += 1;
            p.sx += x0 + (x + 0.5 + DX[d] * k / 2) * c; p.sy += y0 + (y + 0.5 + DY[d] * k / 2) * c;
          }
          break;
        }
      }
    }
  }

  A.hataAyiklamaIzgara?.({ et, W, H, x0, y0, c, odaNo });
  const komsuluklar = [];
  for (const p of cift.values()) {
    const uzunluk = p.n * c / 2;          // her duvar iki taraftan da sayıldı
    if (uzunluk < 0.3) continue;
    komsuluklar.push({
      a: p.a, b: p.b, uzunluk: yuvarla(uzunluk),
      orta: [p.sx / p.n, p.sy / p.n],
      dusey: p.dusey * 2 > p.n,           // duvar düşey mi (ışınlar yatay gitti)
    });
  }
  komsuluklar.sort((p, q) => (p.a - q.a) || (p.b - q.b));

  mahaller.forEach((m, i) => {
    // Engel çizgisi bir hücre kalınlığındadır; mahal her kenarda ortalama
    // yarım hücre kaybeder. Alan ve ölçüler buna göre düzeltilir.
    const q = olcu[i];
    m.cevre = yuvarla(q.cevre * c);
    m.alan = yuvarla(q.n * c * c + q.cevre * c * c / 2);
    m.en = yuvarla((q.x1 - q.x0 + 2) * c);
    m.boy = yuvarla((q.y1 - q.y0 + 2) * c);
    m.merkez = [x0 + (q.sx / q.n + 0.5) * c, y0 + (q.sy / q.n + 0.5) * c];
    m.ic = m.merkez;
    if (mahalBul(m.merkez[0], m.merkez[1]) !== m.no) m.ic = [enYakin[i].x, enYakin[i].y];
    let toplam = 0, yon = 0, enCok = null;
    for (const s of cephe[i]) {
      const u = s.n * c;
      if (u < 0.3) continue;
      toplam += u;
      if (u >= 1.0) yon += 1;          // küçük girinti/çıkıntı köşe sayılmaz
      if (!enCok || s.n > enCok.n) enCok = s;
    }
    m.cepheUzunlugu = yuvarla(toplam);
    m.cepheYonleri = yon;
    m.cepheOrta = enCok ? [enCok.sx / enCok.n, enCok.sy / enCok.n] : null;
    m.halkalar = halkalariKur(kenarlar[i], V).map((h) => h.map((v, j) => (j % 2 === 0 ? x0 + v * c : y0 + v * c)));
  });

  /* 6 — Pencereler
   *
   * Doğrama etiketleri ("P1:60/190", "K6:180/220": tip : genişlik / yükseklik,
   * cm) varsa pencereye en yakın etiketten yükseklik ve tip adı alınır.
   */
  const gorunen = (cizim.yazilar || []).filter((y) => {
    const rol = roller[y.k] ?? (cizim.katmanlar?.[y.k]?.kapali ? 'gizle' : rolTahmini(y.k));
    if (rol === 'gizle' || (rol === 'sagg' && sgKatman(y.k) === 'sg-donati') || y.alan === 'KOD') return false;
    if (!y.blokAdi) return true;
    return !coklu.has(y.blokAdi) && saggBlokRolu(y.blokAdi) === 'pencere'
      && dogramaEtiketi(y.m);
  });
  const etiketler = [];
  for (const y of gorunen) {
    const e = dogramaEtiketi(y.m);
    if (e && !/^(?:G?K)\d*$/.test(e.kod)) etiketler.push({ ...e, x: y.x * olcek + y.m.length * y.h * olcek * 0.3, y: y.y * olcek + y.h * olcek * 0.5 });
  }
  for (const p of pencereKumeleri(pencereYollari, olcek)) {
    if (p.uzun < 0.3 || p.uzun > 8 || p.kisa > 1.2) continue;
    const yan = [1, -1].map((isaret) => {
      for (let t = p.kisa / 2 + c; t <= p.kisa / 2 + A.duvarEnCok + c; t += c) {
        const px = p.x - Math.sin(p.aci) * t * isaret, py = p.y + Math.cos(p.aci) * t * isaret;
        const m = mahalBul(px, py);
        if (m) return m;
        if (disMi(px, py)) return DIS;
      }
      return 0;
    });
    const mahal = yan[0] > 0 && yan[1] === DIS ? yan[0] : yan[1] > 0 && yan[0] === DIS ? yan[1] : 0;
    if (!mahal) continue;
    const kayit = { en: yuvarla(p.uzun), x: p.x, y: p.y };
    let enYakinEtiket = null, enAz = 1.6;
    for (const e of etiketler) {
      const u = Math.hypot(e.x - p.x, e.y - p.y);
      if (u < enAz) { enAz = u; enYakinEtiket = e; }
    }
    if (enYakinEtiket) {
      kayit.kod = enYakinEtiket.kod;
      kayit.boy = enYakinEtiket.boy;
      // Etiketteki genişlik ölçülenle tutarlıysa (kasa payı kadar fark) o esas alınır.
      if (Math.abs(enYakinEtiket.en - p.uzun) <= 0.3 * enYakinEtiket.en + 0.1) kayit.en = enYakinEtiket.en;
    }
    mahaller[mahal - 1].pencereler.push(kayit);
  }

  /* 7 — Mahal adları
   *
   * Önce "BANYO ALAN :4,84" gibi alan bildiren yazı aranır (ad ondan alınır,
   * yazılı alan da saklanır); yoksa mahalin içindeki en büyük yazı(lar).
   * Doğrama etiketleri, kotlar ve ölçü rakamları ad sayılmaz.
   */
  // Plan mahalleri "… ALAN :x" biçiminde adlandırıyorsa yalnızca o yazılar ad
  // olur; aksi hâlde tefriş yazıları ("BULAŞIK MAKİNASI") mahal adı sanılırdı.
  const alanKatmanlari = new Set(gorunen.filter((y) => alanYazisi(y.m)).map((y) => y.k));
  const alanliPlan = gorunen.filter((y) => alanYazisi(y.m)).length >= 3;
  const yaziGruplari = mahaller.map(() => []);
  const ayriAlan = mahaller.map(() => null);     // "A:46.55" gibi ayrı yazılmış alan
  for (const y of gorunen) {
    const h = y.h * olcek;
    const m = mahalBul(y.x * olcek + h * 0.3, y.y * olcek + h * 0.5) || mahalBul(y.x * olcek, y.y * olcek);
    const yalnizAlan = /^\s*(?:A(?:LAN)?\s*[:=]\s*(\d+(?:[.,]\d+)?)\s*(?:m[²2])?|(\d+(?:[.,]\d+)?)\s*m[²2])\s*$/i.exec(y.m);
    if (yalnizAlan) { if (m) ayriAlan[m - 1] = Number((yalnizAlan[1] || yalnizAlan[2]).replace(',', '.')); continue; }
    if (!/[a-zçğıöşü]{2,}/i.test(y.m) || /^\s*[\d.,]+\s*m/i.test(y.m) || dogramaEtiketi(y.m)) continue;
    // Alan yazılı planlarda, alan bildirmeyen ad ancak aynı katmandaysa kabul edilir.
    if (y.alan !== 'AD' && alanliPlan && !alanYazisi(y.m) && !alanKatmanlari.has(y.k)) continue;
    if (m) yaziGruplari[m - 1].push({ h, nitelik: y.alan === 'AD', m: y.m, y: y.y * olcek });
  }
  mahaller.forEach((m, i) => {
    const grup = yaziGruplari[i];
    const adlar = grup.filter((t) => t.nitelik);
    const g = adlar.length ? adlar : grup;
    if (!g.length) return;
    // Birden çok alan yazısı: açıklıkla birleşmiş mahaller (ör. giyinme odası
    // yatak odasına kapısız açılıyorsa). Adlar birleştirilir, alanlar toplanır.
    const alanli = g.map((t) => alanYazisi(t.m)).filter(Boolean);
    if (alanli.length) {
      m.otomatikAd = alanli.map((a) => a.ad).join(' + ').slice(0, 60);
      m.yaziliAlan = yuvarla(alanli.reduce((t, a) => t + a.alan, 0));
      return;
    }
    const enBuyuk = Math.max(...g.map((t) => t.h));
    m.otomatikAd = g.filter((t) => t.h >= enBuyuk * 0.95).sort((p, q) => q.y - p.y).slice(0, 3)
      .map((t) => t.m).join(' ').slice(0, 60);
    m.yaziliAlan = ayriAlan[i];
  });
  for (const m of mahaller) m.ad = m.otomatikAd || `Mahal ${m.no}`;

  return {
    hazir: true, hucre: c, mahaller, komsuluklar, mahalBul, duvarVar: duvarSayisi.n > 0,
    sinir: [minx, miny, maxx, maxy],
  };
}

/**
 * Doğrama etiketi: "P1:60/190", "K6 : 180/220", "GK1:150/220" → tip, genişlik
 * ve yükseklik (m). Ölçüler santimetre yazılır.
 */
export function dogramaEtiketi(metin) {
  const m = /^\s*([A-ZÇĞİÖŞÜ]{1,3}\d{0,2})(?:\s*[:=]\s*|\s+)(\d{2,3})\s*[\/xX×]\s*(\d{2,3})\s*$/.exec(String(metin || ''));
  if (m && !/[:=]/.test(metin) && !/^[KP]\d{2}$/.test(m[1])) return null;
  return m ? { kod: m[1], en: Number(m[2]) / 100, boy: Number(m[3]) / 100 } : null;
}

/** "BANYO ALAN :4,84" → { ad: 'BANYO', alan: 4.84 } (yoksa null). */
export function alanYazisi(metin) {
  const m = /^\s*(.*?[a-zçğıöşü]{2,}.*?)\s+(?:ALAN\s*[:=]?|A\s*[:=])\s*(\d+(?:[.,]\d+)?)\s*(?:m[²2])?\s*$/i.exec(String(metin || ''))
    || /^\s*(.*?[a-zçğıöşü]{2,}.*?)\s+(\d+(?:[.,]\d+)?)\s*m[²2]\s*$/i.exec(String(metin || ''));
  return m ? { ad: m[1].trim(), alan: Number(m[2].replace(',', '.')) } : null;
}

/** İki mahal arasındaki ortak duvar kaydı (yoksa null). */
export function komsulukBul(analiz, a, b) {
  const [k, b2] = a < b ? [a, b] : [b, a];
  return analiz.komsuluklar.find((x) => x.a === k && x.b === b2) || null;
}

/* ── Alt yordamlar ─────────────────────────────────────────────────── */

const DX = [1, -1, 0, 0];
const DY = [0, 0, 1, -1];
/** Yön başına sınır kenarı (hücre köşeleri; mahal solda): +x, −x, +y, −y */
const KENAR = [[1, 0, 1, 1], [0, 1, 0, 0], [1, 1, 0, 1], [0, 0, 1, 0]];

const yuvarla = (x) => Math.round(x * 100) / 100;

function cizgiBas(et, W, H, deger, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let hata = dx + dy;
  for (;;) {
    if (x0 >= 0 && y0 >= 0 && x0 < W && y0 < H) et[y0 * W + x0] = deger;
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * hata;
    if (e2 >= dy) { hata += dy; x0 += sx; }
    if (e2 <= dx) { hata += dx; y0 += sy; }
  }
}

/**
 * Engel (ya da kapı) hücrelerine Chebyshev uzaklığı ≤ r olan hücreleri
 * işaretler (ayrılabilir genişletme: önce yatay, sonra düşey).
 */
function engeleYakin(et, W, H, r) {
  const yatay = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) {
    let son = -1e9;
    for (let x = 0; x < W; x += 1) {
      if (et[y * W + x] < 0) son = x;
      if (x - son <= r) yatay[y * W + x] = 1;
    }
    son = 1e9;
    for (let x = W - 1; x >= 0; x -= 1) {
      if (et[y * W + x] < 0) son = x;
      if (son - x <= r) yatay[y * W + x] = 1;
    }
  }
  const sonuc = new Uint8Array(W * H);
  for (let x = 0; x < W; x += 1) {
    let son = -1e9;
    for (let y = 0; y < H; y += 1) {
      if (yatay[y * W + x]) son = y;
      if (y - son <= r) sonuc[y * W + x] = 1;
    }
    son = 1e9;
    for (let y = H - 1; y >= 0; y -= 1) {
      if (yatay[y * W + x]) son = y;
      if (son - y <= r) sonuc[y * W + x] = 1;
    }
  }
  return sonuc;
}

function kenarEkle(harita, bas, son) {
  const l = harita.get(bas);
  if (l) l.push(son); else harita.set(bas, [son]);
}

/** Sınır kenarlarını kapalı halkalara zincirler; doğrusal ara köşeler atılır. */
function halkalariKur(harita, V) {
  const halkalar = [];
  for (const [bas, liste] of harita) {
    while (liste.length) {
      const h = [];
      let v = bas, oncekiYon = null;
      for (;;) {
        const l = harita.get(v);
        if (!l || !l.length) break;
        const w = l.pop();
        const yon = w - v;
        if (yon !== oncekiYon) h.push(v % V, Math.floor(v / V));
        oncekiYon = yon;
        v = w;
        if (v === bas) break;
      }
      // Zincir bir kenarın ortasından başladıysa ilk köşe doğrusaldır; atılır.
      if (h.length >= 8) {
        const n = h.length;
        if ((h[2] - h[0]) * (h[n - 1] - h[1]) === (h[3] - h[1]) * (h[n - 2] - h[0])) h.splice(0, 2);
      }
      if (h.length >= 6) halkalar.push(h);
    }
  }
  return halkalar;
}

/**
 * Kapı boşluklarını kapatır: birbirine bakan, hizalı iki kısa duvar ucu
 * (kasa) arasına, boşluğun iki yüzünü kapatan çizgiler ekler.
 */
function kapiBosluklariniKapat(parcalar, son, duvarYollari, olcek, A) {
  const uclar = [];
  for (const yol of duvarYollari) {
    for (let i = 0; i + 3 < yol.length; i += 2) {
      const x1 = yol[i] * olcek, y1 = yol[i + 1] * olcek, x2 = yol[i + 2] * olcek, y2 = yol[i + 3] * olcek;
      const u = Math.hypot(x2 - x1, y2 - y1);
      if (u < 0.05 || u > A.duvarEnCok) continue;
      uclar.push({ x1, y1, x2, y2, u, ux: (x2 - x1) / u, uy: (y2 - y1) / u, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 });
    }
  }
  if (uclar.length > 60000) return;      // taranmış duvar gibi aşırı yoğun çizimde atla
  const kutu = A.kapiEnCok + 0.5;
  const izgara = new Map();
  const anahtar = (x, y) => `${Math.floor(x / kutu)}:${Math.floor(y / kutu)}`;
  uclar.forEach((s, i) => {
    const k = anahtar(s.mx, s.my);
    const l = izgara.get(k);
    if (l) l.push(i); else izgara.set(k, [i]);
  });
  uclar.forEach((s, i) => {
    const gx = Math.floor(s.mx / kutu), gy = Math.floor(s.my / kutu);
    for (let ax = -1; ax <= 1; ax += 1) {
      for (let ay = -1; ay <= 1; ay += 1) {
        for (const j of izgara.get(`${gx + ax}:${gy + ay}`) || []) {
          if (j <= i) continue;
          const t = uclar[j];
          const nokta = s.ux * t.ux + s.uy * t.uy;
          if (Math.abs(s.ux * t.uy - s.uy * t.ux) > 0.02) continue;         // paralel değil
          const dx = t.mx - s.mx, dy = t.my - s.my;
          const dik = Math.abs(s.ux * dy - s.uy * dx);
          if (dik < A.kapiEnAz || dik > A.kapiEnCok) continue;
          // Aynı duvarın iki kasası TAM karşılıklıdır: aynı kalınlıkta ve aynı
          // hizada. Gevşek eşleştirme, koridorun iki yanındaki ilgisiz duvar
          // uçlarını birleştirip mahalleri bölen eğik çizgiler üretiyordu.
          if (Math.abs(s.ux * dx + s.uy * dy) > 0.025) continue;             // hizalı değil
          if (Math.abs(s.u - t.u) > 0.025) continue;                         // kalınlık farklı
          const [rx, ry, qx, qy] = nokta >= 0 ? [t.x1, t.y1, t.x2, t.y2] : [t.x2, t.y2, t.x1, t.y1];
          parcalar.push(s.x1, s.y1, rx, ry, s.x2, s.y2, qx, qy);
          A.hataAyiklama?.push([s.x1, s.y1, rx, ry], [s.x2, s.y2, qx, qy]);
        }
      }
    }
  });
  duvarUclariniUzat(parcalar, uclar, duvarYollari, olcek, A);
}

/**
 * Kapısız geçitleri kapatır: serbest biten bir duvarın ucu (ör. giyinme
 * odasını yatak odasından ayıran, karşı duvara varmadan biten bölme),
 * ekseni boyunca karşısındaki duvara kadar uzatılır.
 *
 * "Duvar ucu": iki ucundan da kendisine dik, aynı yöne giden ve kendisinden
 * belirgin uzun (≥ 0,8 m ve ≥ 3 kat) iki duvar yüzüne bağlanan kısa parça.
 * Kolonlar bu ölçüte uymaz (yüzleri kısadır); T birleşimlerde karşı yüz
 * duvar kalınlığı kadar yakındır ve aralık dışında kalır.
 */
function duvarUclariniUzat(parcalar, uclar, duvarYollari, olcek, A) {
  const duvarlar = [];
  for (const yol of duvarYollari) {
    for (let i = 0; i + 3 < yol.length; i += 2) {
      const x1 = yol[i] * olcek, y1 = yol[i + 1] * olcek, x2 = yol[i + 2] * olcek, y2 = yol[i + 3] * olcek;
      const u = Math.hypot(x2 - x1, y2 - y1);
      if (u > 0.005) duvarlar.push({ x1, y1, x2, y2, u });
    }
  }
  if (duvarlar.length > 200000) return;

  const ucAnahtari = (x, y) => `${Math.round(x * 200)}:${Math.round(y * 200)}`;
  const ucHaritasi = new Map();
  const ucEkle = (x, y, i) => {
    const k = ucAnahtari(x, y);
    const l = ucHaritasi.get(k);
    if (l) l.push(i); else ucHaritasi.set(k, [i]);
  };
  const kutu = 2.5;
  const izgara = new Map();
  duvarlar.forEach((d, i) => {
    ucEkle(d.x1, d.y1, i); ucEkle(d.x2, d.y2, i);
    const gx0 = Math.floor(Math.min(d.x1, d.x2) / kutu), gx1 = Math.floor(Math.max(d.x1, d.x2) / kutu);
    const gy0 = Math.floor(Math.min(d.y1, d.y2) / kutu), gy1 = Math.floor(Math.max(d.y1, d.y2) / kutu);
    if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > 2000) return;
    for (let gx = gx0; gx <= gx1; gx += 1) {
      for (let gy = gy0; gy <= gy1; gy += 1) {
        const k = `${gx}:${gy}`;
        const l = izgara.get(k);
        if (l) l.push(i); else izgara.set(k, [i]);
      }
    }
  });

  /** Uçtaki (px,py) noktasından çıkan, s'ye dik ve yeterince uzun yüzün yönü. */
  const yuzYonu = (s, px, py) => {
    for (const i of ucHaritasi.get(ucAnahtari(px, py)) || []) {
      const d = duvarlar[i];
      if (d.u < Math.max(0.8, 3 * s.u)) continue;
      const bastan = Math.hypot(d.x1 - px, d.y1 - py) < Math.hypot(d.x2 - px, d.y2 - py);
      const vx = (bastan ? d.x2 - d.x1 : d.x1 - d.x2) / d.u, vy = (bastan ? d.y2 - d.y1 : d.y1 - d.y2) / d.u;
      if (Math.abs(vx * s.ux + vy * s.uy) < 0.05) return [vx, vy];
    }
    return null;
  };

  for (const s of uclar) {
    const a = yuzYonu(s, s.x1, s.y1), b = yuzYonu(s, s.x2, s.y2);
    if (!a || !b || a[0] * b[0] + a[1] * b[1] < 0.99) continue;
    const ox = -a[0], oy = -a[1];                 // duvarın gövdesinden dışarı
    // Işın: uç ortasından dışarı; ilk kesiştiği duvar parçası
    let enYakin = Infinity;
    const gorulen = new Set();
    for (let t = 0; t <= A.kapiEnCok + kutu; t += kutu / 2) {
      const k = `${Math.floor((s.mx + ox * t) / kutu)}:${Math.floor((s.my + oy * t) / kutu)}`;
      for (const i of izgara.get(k) || []) {
        if (gorulen.has(i)) continue;
        gorulen.add(i);
        const d = duvarlar[i];
        const ex = d.x2 - d.x1, ey = d.y2 - d.y1;
        const payda = ox * ey - oy * ex;
        if (Math.abs(payda) < 1e-9) continue;
        const wx = d.x1 - s.mx, wy = d.y1 - s.my;
        const t1 = (wx * ey - wy * ex) / payda;       // ışın boyunca uzaklık
        const t2 = (wx * oy - wy * ox) / payda;       // parça üzerindeki konum (0…1)
        if (t1 > 0.01 && t2 >= -0.001 && t2 <= 1.001 && t1 < enYakin) enYakin = t1;
      }
    }
    if (enYakin < A.kapiEnAz || enYakin > A.kapiEnCok) continue;
    parcalar.push(s.x1, s.y1, s.x1 + ox * enYakin, s.y1 + oy * enYakin, s.x2, s.y2, s.x2 + ox * enYakin, s.y2 + oy * enYakin);
    A.hataAyiklama?.push([s.x1, s.y1, s.x1 + ox * enYakin, s.y1 + oy * enYakin], [s.x2, s.y2, s.x2 + ox * enYakin, s.y2 + oy * enYakin]);
  }
}

/**
 * Pencere katmanındaki yolları yakınlığa göre kümeler ve her kümenin ana
 * eksenini (duvar boyunca uzunluk) bulur.
 */
function pencereKumeleri(yollar, olcek) {
  const n = yollar.length;
  if (!n || n > 40000) return [];
  const kutular = yollar.map((yol) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < yol.length; i += 2) {
      const x = yol[i] * olcek, y = yol[i + 1] * olcek;
      if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y;
    }
    return [a - 0.05, b - 0.05, c + 0.05, d + 0.05];
  });
  const ust = Array.from({ length: n }, (_, i) => i);
  const bul = (i) => { while (ust[i] !== i) { ust[i] = ust[ust[i]]; i = ust[i]; } return i; };
  const izgara = new Map();
  kutular.forEach((k, i) => {
    for (let gx = Math.floor(k[0]); gx <= Math.floor(k[2]); gx += 1) {
      for (let gy = Math.floor(k[1]); gy <= Math.floor(k[3]); gy += 1) {
        const a = `${gx}:${gy}`;
        const l = izgara.get(a);
        if (l) {
          for (const j of l) {
            const q = kutular[j];
            if (k[0] <= q[2] && q[0] <= k[2] && k[1] <= q[3] && q[1] <= k[3]) ust[bul(i)] = bul(j);
          }
          l.push(i);
        } else izgara.set(a, [i]);
      }
    }
  });
  const kumeler = new Map();
  yollar.forEach((yol, i) => {
    const k = bul(i);
    let l = kumeler.get(k);
    if (!l) { l = []; kumeler.set(k, l); }
    for (let j = 0; j < yol.length; j += 2) l.push(yol[j] * olcek, yol[j + 1] * olcek);
  });
  const sonuc = [];
  for (const p of kumeler.values()) {
    const adet = p.length / 2;
    let mx = 0, my = 0;
    for (let i = 0; i < p.length; i += 2) { mx += p[i]; my += p[i + 1]; }
    mx /= adet; my /= adet;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - mx, dy = p[i + 1] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    const aci = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const cs = Math.cos(aci), sn = Math.sin(aci);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - mx, dy = p[i + 1] - my;
      const u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const uo = (u0 + u1) / 2, vo = (v0 + v1) / 2;
    sonuc.push({ uzun: u1 - u0, kisa: v1 - v0, aci, x: mx + uo * cs - vo * sn, y: my + uo * sn + vo * cs });
  }
  return sonuc;
}
