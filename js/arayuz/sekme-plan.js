/**
 * sekme-plan.js — Mimari plan: DXF'i açar, mahalleri gösterir, ID / DD / DOS
 * etiketlerini koydurur.
 *
 * Akış: DXF yüklenir → katman rolleri (duvar, kapı, pencere) adlardan tahmin
 * edilir → mahaller, ölçüler, ortak duvarlar ve cepheler bulunur → kullanıcı
 * plan üzerinde mahallere tıklayıp etiketi seçer → hesap kaydı ölçüleriyle
 * açılır (bkz. cekirdek/plan-analiz.js, cekirdek/plan-etiket.js).
 *
 * Plan bir <canvas>'a çizilir: on binlerce çizgilik bir çizimde DOM tabanlı
 * (SVG) görüntüleme, her yeniden çizimde megabaytlarca işaretleme üretirdi.
 * Görünüm durumu (yakınlaştırma, seçim) bu modülde tutulur; uygulamanın
 * genel yeniden çizimi tuvali yeniden kurar, görünüm korunur.
 */

import { kacis, sayi } from './ortak.js';
import { dxfOku, dxfMetniCoz } from '../cekirdek/dxf-oku.js';
import {
  planAnalizi, varsayilanAyar, komsulukBul, rolTahmini, saggBlokRolu, ROLLER, BIRIMLER,
} from '../cekirdek/plan-analiz.js';
import {
  ETIKET_TURLERI, planAyari, adlariUygula, mahalAdiVer, etiketEkle, etiketSil,
  etiketKonumu, etiketMahalleri, yetimEtiketleriAyikla,
} from '../cekirdek/plan-etiket.js';
import { yeniGorsel } from '../durum.js';

const G = {
  cizim: null, surum: 0,
  analiz: null, analizAnahtari: '',
  katmanYollari: null, katmanAnahtari: '',
  gorunum: null, gorunumAnahtari: '',
  secim: [], arac: 'sec', ilkNokta: null,
  gozlemci: null,
};

const ETIKET_RENKLERI = { ID: '#e8590c', DD: '#1971c2', DOS: '#2f9e44' };
const MAHAL_RENKLERI = ['rgba(77,171,247,.16)', 'rgba(105,219,124,.16)', 'rgba(255,212,59,.18)',
  'rgba(218,119,242,.14)', 'rgba(255,146,43,.14)', 'rgba(56,217,169,.16)'];
// Arkadan öne çizim sırası. Türü belirsiz doğrama için nötr çizgi.
const ROL_CIZGISI = {
  diger: { renk: '#b9bec7', kalinlik: 0.7 },
  sagg: { renk: '#596c7b', kalinlik: 1 },
  kapi: { renk: '#8d6e63', kalinlik: 0.9 },
  pencere: { renk: '#1c7ed6', kalinlik: 1.1 },
  duvar: { renk: '#111418', kalinlik: 1.4 },
};

/* ── Çizim ve analiz durumu ────────────────────────────────────────── */

/** Açık projenin plan çizimini ayarlar (proje değişince ya da DXF yüklenince). */
export function cizimAyarla(cizim) {
  G.cizim = cizim || null;
  G.surum += 1;
  G.analiz = null; G.analizAnahtari = '';
  G.katmanYollari = null; G.gorunum = null;
  G.secim = []; G.ilkNokta = null; G.arac = 'sec';
}

export function cizimAl() {
  return G.cizim;
}

/** DXF baytlarını okur ve projeye plan ayarını yazar. Çizimi döndürür. */
export function dosyaYukle(durum, baytlar, dosyaAdi) {
  const cizim = dxfOku(dxfMetniCoz(baytlar));
  const onceki = durum.plan || {};
  cizimAyarla(cizim);
  durum.plan = {
    dosyaAdi,
    ...varsayilanAyar(cizim),
    H: onceki.H || 2.6,
    pencereBoy: onceki.pencereBoy || 1.4,
    adlar: [],
    etiketler: [],
  };
  return cizim;
}

function analizAl(durum) {
  const p = durum.plan;
  if (!G.cizim || !p) return null;
  const anahtar = `${G.surum}|${p.olcek}|${p.kapiKapat}|${JSON.stringify(p.roller)}|${JSON.stringify(p.ekCizgiler || [])}`;
  if (anahtar !== G.analizAnahtari) {
    G.analiz = planAnalizi(G.cizim, p);
    G.analizAnahtari = anahtar;
    G.secim = [];
  }
  adlariUygula(G.analiz, p);
  return G.analiz;
}

/* ── Sekme içeriği ─────────────────────────────────────────────────── */

export function ciz(durum) {
  if (durum.plan) yetimEtiketleriAyikla(durum);

  if (!G.cizim) {
    return `
    <section class="kart">
      <div class="kart-baslik"><h2>Mimari plan</h2></div>
      ${durum.plan ? `<div class="uyari-kutu">Bu projenin plan çizimi (${kacis(durum.plan.dosyaAdi || 'DXF')}) bu cihazda
        bulunamadı. Etiketler ve hesap kayıtları duruyor; planı görmek için DXF dosyasını yeniden yükleyin.</div>` : ''}
      <div class="bos-durum">
        <p><b>Mimari projenin DXF dosyasını yükleyin.</b><br>
        Program duvarları, mahalleri ve ölçüleri çizimden kendisi bulur; siz yalnızca hangi mahaller
        arasında ayırıcı eleman (ID), hangi mahalde cephe (DD) ve döşeme (DOS) hesabı yapılacağını
        plan üzerinde işaretlersiniz.</p>
        <label class="dugme" for="plan-dosya">DXF dosyası seç…</label>
        <input type="file" id="plan-dosya" accept=".dxf" hidden>
        <p class="soluk" style="margin-top:14px;font-size:12.5px">AutoCAD'de: <b>Farklı Kaydet → AutoCAD DXF</b>.
        Çizim programın içinde açılır; internete gönderilmez ve üzerinde değişiklik yapılmaz.</p>
      </div>
    </section>`;
  }

  const analiz = analizAl(durum);
  const p = durum.plan;
  const { H, pencereBoy } = planAyari(durum);
  const duvarYok = !analiz.duvarVar;

  return `
  <div class="plan">
    <div class="plan-ana kart">
      <div class="plan-arac yazdirma-gizle">
        <div class="plan-dugmeler">
          <button type="button" class="dugme acik kucuk" data-eylem="plan-uzak" title="Uzaklaştır">−</button>
          <button type="button" class="dugme acik kucuk" data-eylem="plan-yakin" title="Yakınlaştır">+</button>
          <button type="button" class="dugme acik kucuk" data-eylem="plan-sigdir">Sığdır</button>
          <button type="button" class="dugme acik kucuk${G.arac === 'cizgi' ? ' secili' : ''}" data-eylem="plan-arac"
            data-arac="${G.arac === 'cizgi' ? 'sec' : 'cizgi'}"
            title="Program bir açıklığı kapatamadıysa iki noktaya tıklayarak mahali bölen bir çizgi ekleyin">Kapatma çizgisi çiz</button>
          ${(p.ekCizgiler || []).length ? `<button type="button" class="dugme acik kucuk" data-eylem="plan-ek-sil"
            title="Son eklenen kapatma çizgisini kaldırır">Son çizgiyi sil (${p.ekCizgiler.length})</button>` : ''}
        </div>
        <button type="button" class="dugme kucuk" data-eylem="plan-rapora-ekle"
          title="Ekranda görünen planı, etiketleriyle birlikte raporun kat planı görsellerine ekler">Görünümü rapora ekle</button>
      </div>
      <div class="plan-tuval-kap"><canvas id="plan-tuval"></canvas></div>
      <div class="plan-durum soluk" id="plan-durum">${durumSatiri(analiz)}</div>
    </div>

    <aside class="plan-yan">
      ${duvarYok ? `<div class="uyari-kutu"><b>Duvar katmanı bulunamadı.</b> Aşağıdaki <b>Katmanlar</b> listesinde
        duvarların çizildiği katman(lar)ın rolünü <b>Duvar</b> yapın.</div>` : ''}

      <section class="kart plan-kart">
        <div class="plan-kart-baslik">Seçim</div>
        <div id="plan-secim">${secimHtml(durum, analiz)}</div>
      </section>

      <section class="kart plan-kart">
        <div class="plan-kart-baslik">Etiketler <span class="soluk">(${(p.etiketler || []).length})</span></div>
        ${etiketListesi(durum, analiz)}
      </section>

      <section class="kart plan-kart">
        <div class="plan-kart-baslik">Çizim</div>
        <div class="plan-dosya-adi" title="${kacis(p.dosyaAdi || '')}">${kacis(p.dosyaAdi || 'plan.dxf')}</div>
        <div class="plan-alanlar">
          <label>Çizim birimi
            <select data-plan-alan="olcek">
              ${Object.entries(BIRIMLER).map(([k, ad]) =>
                `<option value="${k}"${Number(k) === Number(p.olcek) ? ' selected' : ''}>${ad}</option>`).join('')}
            </select></label>
          <label>Net kat yüksekliği (m)
            <input type="text" inputmode="decimal" data-plan-alan="H" value="${H}"></label>
          <label>Pencere yüksekliği (m)
            <input type="text" inputmode="decimal" data-plan-alan="pencereBoy" value="${pencereBoy}"></label>
        </div>
        <label class="plan-onay"><input type="checkbox" data-plan-alan="kapiKapat" ${p.kapiKapat !== false ? 'checked' : ''}>
          Kapı boşluklarını kendiliğinden kapat</label>
        <div class="plan-dugmeler" style="margin-top:10px">
          <label class="dugme acik kucuk" for="plan-dosya">Başka DXF yükle…</label>
          <input type="file" id="plan-dosya" accept=".dxf" hidden>
          <button type="button" class="dugme tehlike kucuk" data-eylem="plan-kaldir">Planı kaldır</button>
        </div>
      </section>

      <details class="kart plan-kart"${duvarYok ? ' open' : ''}>
        <summary class="plan-kart-baslik">Katmanlar <span class="soluk">(${Object.keys(p.roller || {}).length})</span></summary>
        <p class="soluk plan-not"><b>SAGG</b> aynı katmandaki kapı ve pencereleri blok adına göre ayırır.
          Kapılar kahverengi, pencereler mavi çizilir. Katman rolünü elle değiştirebilirsiniz.</p>
        ${katmanListesi(p)}
      </details>

      <details class="kart plan-kart">
        <summary class="plan-kart-baslik">Mahaller <span class="soluk">(${analiz.mahaller.length})</span></summary>
        ${mahalTablosu(analiz, H)}
      </details>
    </aside>
  </div>`;
}

function durumSatiri(analiz) {
  if (!analiz.hazir) return 'Mahal tespiti için duvar katmanı gerekli.';
  const arac = G.arac === 'cizgi'
    ? (G.ilkNokta ? ' · Kapatma çizgisi: ikinci noktaya tıklayın' : ' · Kapatma çizgisi: ilk noktaya tıklayın')
    : ' · Mahale tıklayarak seçin; sürükleyerek kaydırın, tekerlekle yakınlaştırın';
  return `${analiz.mahaller.length} mahal · ${analiz.komsuluklar.length} ortak duvar · ızgara ${sayi(analiz.hucre * 100, 1)} cm${arac}`;
}

function secimHtml(durum, analiz) {
  const { H } = planAyari(durum);
  const secili = G.secim.map((no) => analiz.mahaller[no - 1]).filter(Boolean);
  if (!secili.length) {
    return `<p class="soluk plan-not">Plan üzerinde bir mahale tıklayın.<br>
      <b>DD</b> ve <b>DOS</b> için bir mahal, <b>ID</b> için iki mahal (önce kaynak, sonra alıcı) seçin.</p>`;
  }

  if (secili.length === 1) {
    const m = secili[0];
    const komsular = analiz.komsuluklar.filter((k) => k.a === m.no || k.b === m.no)
      .map((k) => ({ m: analiz.mahaller[(k.a === m.no ? k.b : k.a) - 1], u: k.uzunluk }));
    return `
      <label class="plan-ad">Mahal adı
        <input data-plan-ad="${m.no}" value="${kacis(m.ad)}" maxlength="60"></label>
      <dl class="plan-olcu">
        <div><dt>Alan</dt><dd>${sayi(m.alan, 2)} m²${m.yaziliAlan
          ? ` <span class="soluk" title="Planda yazılı alan">(planda ${sayi(m.yaziliAlan, 2)})</span>` : ''}</dd></div>
        <div><dt>İç ölçü</dt><dd>${sayi(m.en, 2)} × ${sayi(m.boy, 2)} m</dd></div>
        <div><dt>Hacim</dt><dd>${sayi(m.alan * H, 1)} m³</dd></div>
        <div><dt>Cephe</dt><dd>${m.cepheUzunlugu > 0 ? `${sayi(m.cepheUzunlugu, 2)} m${m.cepheYonleri >= 2 ? ' (köşe)' : ''}` : 'yok'}</dd></div>
        <div><dt>Doğrama</dt><dd>${m.pencereler.length ? m.pencereler.map((x) => (x.kod
          ? `${kacis(x.kod)} ${Math.round(x.en * 100)}/${Math.round((x.boy || 0) * 100)}` : `${sayi(x.en, 2)} m`)).join(' · ') : '—'}</dd></div>
      </dl>
      <div class="plan-dugmeler">
        <button type="button" class="dugme kucuk plan-dd" data-eylem="plan-etiket" data-tur="DD"
          ${m.cepheUzunlugu > 0 ? '' : 'title="Bu mahalin dış cephesi bulunamadı; kayıt yine de açılır"'}>+ DD (cephe)</button>
        <button type="button" class="dugme kucuk plan-dos" data-eylem="plan-etiket" data-tur="DOS">+ DOS (döşeme)</button>
      </div>
      ${komsular.length ? `<div class="plan-not soluk" style="margin-top:10px">ID için komşu mahal seçin:</div>
        <div class="plan-komsular">${komsular.map((k) => `
          <button type="button" class="dugme acik kucuk" data-eylem="plan-mahal-ekle" data-no="${k.m.no}"
            title="Ortak duvar ${sayi(k.u, 2)} m">${kacis(k.m.ad)} · ${sayi(k.u, 2)} m</button>`).join('')}</div>` : ''}`;
  }

  const [kaynak, alici] = secili;
  const k = komsulukBul(analiz, kaynak.no, alici.no);
  return `
    <div class="plan-cift">
      <div><span class="soluk">Kaynak</span><b>${kacis(kaynak.ad)}</b></div>
      <button type="button" class="dugme acik kucuk" data-eylem="plan-secim-cevir" title="Kaynak ile alıcıyı değiştir">⇄</button>
      <div><span class="soluk">Alıcı</span><b>${kacis(alici.ad)}</b></div>
    </div>
    <dl class="plan-olcu">
      <div><dt>Ortak duvar</dt><dd>${k ? `${sayi(k.uzunluk, 2)} m` : 'bulunamadı'}</dd></div>
      <div><dt>Ayırıcı alan (S)</dt><dd>${k ? `${sayi(k.uzunluk * H, 2)} m²` : '—'}</dd></div>
      <div><dt>Alıcı hacmi (V)</dt><dd>${sayi(alici.alan * H, 1)} m³</dd></div>
    </dl>
    ${k ? '' : '<div class="uyari-kutu">Bu iki mahal arasında ortak duvar bulunamadı. Kayıt açılır, ayırıcı alanı elle girersiniz.</div>'}
    <div class="plan-dugmeler">
      <button type="button" class="dugme kucuk plan-id" data-eylem="plan-etiket" data-tur="ID">+ ID (ayırıcı eleman)</button>
    </div>`;
}

function etiketListesi(durum, analiz) {
  const liste = durum.plan.etiketler || [];
  if (!liste.length) return '<p class="soluk plan-not">Henüz etiket yok.</p>';
  return `<div class="plan-etiketler">${liste.map((e) => {
    const [a, b] = etiketMahalleri(analiz, e);
    const metin = e.tur === 'ID' ? `${a?.ad || '?'} → ${b?.ad || '?'}` : (a?.ad || '?');
    return `
    <div class="plan-etiket">
      <span class="plan-rozet" style="background:${ETIKET_RENKLERI[e.tur]}">${kacis(e.ad)}</span>
      <span class="plan-etiket-metin" title="${kacis(metin)}">${kacis(metin)}</span>
      <button type="button" class="dugme acik kucuk" data-eylem="plan-etiket-git" data-id="${kacis(e.id)}"
        title="Hesap kaydına git">Hesap</button>
      <button type="button" class="ikon-dugme" data-eylem="plan-etiket-sil" data-id="${kacis(e.id)}"
        title="Etiketi ve hesap kaydını sil">×</button>
    </div>`;
  }).join('')}</div>`;
}

function katmanListesi(p) {
  const sira = { duvar: 0, sagg: 1, pencere: 2, kapi: 3, diger: 4, gizle: 5 };
  const adlar = Object.keys(p.roller || {}).sort((a, b) =>
    (sira[p.roller[a]] - sira[p.roller[b]]) || (G.cizim.katmanlar[b]?.yol || 0) - (G.cizim.katmanlar[a]?.yol || 0));
  return `<div class="plan-katmanlar">${adlar.map((ad) => `
    <label class="plan-katman">
      <span title="${kacis(ad)} · ${G.cizim.katmanlar[ad]?.yol || 0} çizgi">${kacis(ad)}</span>
      <select data-plan-rol="${kacis(ad)}">
        ${Object.entries(ROLLER).map(([k, etiket]) =>
          `<option value="${k}"${p.roller[ad] === k ? ' selected' : ''}>${etiket}</option>`).join('')}
      </select>
    </label>`).join('')}</div>`;
}

function mahalTablosu(analiz, H) {
  if (!analiz.mahaller.length) return '<p class="soluk plan-not">Mahal bulunamadı.</p>';
  return `<div class="tablo-sar"><table class="plan-mahaller">
    <thead><tr><th>Mahal</th><th class="sayi">Alan (m²)</th><th class="sayi">Hacim (m³)</th><th class="sayi">Cephe (m)</th></tr></thead>
    <tbody>${analiz.mahaller.map((m) => `
      <tr data-eylem="plan-mahal-sec" data-no="${m.no}" style="cursor:pointer">
        <td>${kacis(m.ad)}</td><td class="sayi">${sayi(m.alan, 2)}</td>
        <td class="sayi">${sayi(m.alan * H, 1)}</td>
        <td class="sayi">${m.cepheUzunlugu > 0 ? sayi(m.cepheUzunlugu, 2) : '—'}</td>
      </tr>`).join('')}</tbody></table></div>`;
}

/* ── Tuval ─────────────────────────────────────────────────────────── */

// Yalnızca gösterim içindir. Analize girmeyen görünüş ve çok durumlu
// aileler de çizimde kalır. SG-DONATI üzerinde yalnız kapı yayını göster.
function saggCizgiRolu(temel, blok, coklu) {
  const rol = blok ? saggBlokRolu(blok) : temel;
  if (temel === 'gizle' && rol !== 'kapi') return 'gizle';
  if (blok && coklu.has(blok)) return 'sagg';
  if (!rol || rol === 'gorunus') return 'diger';
  return rol;
}

function katmanYollariAl(durum) {
  const olcek = Number(durum.plan.olcek) || 1;
  const roller = durum.plan.roller || {};
  const anahtar = `${G.surum}|${olcek}|${JSON.stringify(roller)}`;
  if (G.katmanAnahtari !== anahtar || !G.katmanYollari) {
    const yollar = new Map();
    const coklu = new Set(G.cizim.cokluAileler || []);
    for (const [katman, liste] of Object.entries(G.cizim.yollar)) {
      const secim = roller[katman] || 'diger';
      if (secim === 'gizle') continue;
      const otomatik = secim === 'sagg';
      const temel = otomatik ? rolTahmini(katman) : secim;
      const bloklar = G.cizim.yolBloklari?.[katman];
      for (const [i, n] of liste.entries()) {
        const rol = otomatik ? saggCizgiRolu(temel, bloklar?.[i], coklu) : secim;
        if (rol === 'gizle') continue;
        if (!yollar.has(rol)) yollar.set(rol, new Path2D());
        const yol = yollar.get(rol);
        yol.moveTo(n[0] * olcek, n[1] * olcek);
        for (let j = 2; j < n.length; j += 2) yol.lineTo(n[j] * olcek, n[j + 1] * olcek);
      }
    }
    G.katmanYollari = yollar;
    G.katmanAnahtari = anahtar;
  }
  return G.katmanYollari;
}

function mahalYolu(m) {
  if (!m._yol) {
    const yol = new Path2D();
    for (const h of m.halkalar) {
      yol.moveTo(h[0], h[1]);
      for (let i = 2; i < h.length; i += 2) yol.lineTo(h[i], h[i + 1]);
      yol.closePath();
    }
    m._yol = yol;
  }
  return m._yol;
}

/**
 * Görünümü bulunan mahallere sığdırır (mahal yoksa çizimin tamamına).
 * Paftalarda lejant, antet ve görünüşler de bulunur; hepsine sığdırmak
 * planları küçücük bırakırdı.
 */
function sigdir(durum, analiz, w, h) {
  const olcek = Number(durum.plan.olcek) || 1;
  let s = analiz.sinir || (G.cizim.sinir || [0, 0, 1, 1]).map((x) => x * olcek);
  if (analiz.mahaller.length) {
    s = [Infinity, Infinity, -Infinity, -Infinity];
    for (const m of analiz.mahaller) {
      for (const hlk of m.halkalar) {
        for (let i = 0; i < hlk.length; i += 2) {
          if (hlk[i] < s[0]) s[0] = hlk[i]; if (hlk[i] > s[2]) s[2] = hlk[i];
          if (hlk[i + 1] < s[1]) s[1] = hlk[i + 1]; if (hlk[i + 1] > s[3]) s[3] = hlk[i + 1];
        }
      }
    }
    const pay = Math.max(s[2] - s[0], s[3] - s[1]) * 0.06 + 0.5;
    s = [s[0] - pay, s[1] - pay, s[2] + pay, s[3] + pay];
  }
  const gen = Math.max(s[2] - s[0], 0.5), yuk = Math.max(s[3] - s[1], 0.5);
  const z = Math.min(w / gen, h / yuk) * 0.92;
  G.gorunum = { z, x0: s[0] - (w / z - gen) / 2, y0: s[1] - (h / z - yuk) / 2 };
}

/**
 * Planı tuvale çizer.
 * @param {number} k Piksel ölçüleri çarpanı (rapora aktarımda > 1)
 */
function tuvaliCiz(ctx, w, h, g, durum, analiz, k = 1) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  const X = (x) => (x - g.x0) * g.z;
  const Y = (y) => h - (y - g.y0) * g.z;

  ctx.save();
  ctx.transform(g.z, 0, 0, -g.z, -g.x0 * g.z, h + g.y0 * g.z);
  const px = k / g.z;

  for (const m of analiz.mahaller) {
    ctx.fillStyle = G.secim.includes(m.no) && k === 1 ? 'rgba(240,122,42,.34)' : MAHAL_RENKLERI[m.no % MAHAL_RENKLERI.length];
    ctx.fill(mahalYolu(m), 'evenodd');
  }

  const yollar = katmanYollariAl(durum);
  ctx.lineJoin = 'round';
  for (const [rol, stil] of Object.entries(ROL_CIZGISI)) {
    const yol = yollar.get(rol);
    if (!yol) continue;
    ctx.strokeStyle = stil.renk;
    ctx.lineWidth = stil.kalinlik * px;
    ctx.stroke(yol);
  }

  ctx.strokeStyle = '#e03131';
  ctx.lineWidth = 2 * px;
  ctx.setLineDash([6 * px, 4 * px]);
  for (const c of durum.plan.ekCizgiler || []) {
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  if (G.ilkNokta && k === 1) {
    ctx.fillStyle = '#e03131';
    ctx.beginPath(); ctx.arc(X(G.ilkNokta[0]), Y(G.ilkNokta[1]), 5, 0, 2 * Math.PI); ctx.fill();
  }

  /* Mahal adları */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boy = Math.max(9, Math.min(14, g.z / k * 0.2)) * k;
  for (const m of analiz.mahaller) {
    if (m.en * g.z < 46 * k || m.boy * g.z < 26 * k) continue;
    const x = X(m.ic[0]), y = Y(m.ic[1]);
    ctx.font = `600 ${boy}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#1b1f24';
    ctx.fillText(m.ad, x, y - boy * 0.6, m.en * g.z * 0.94);
    ctx.font = `${boy * 0.88}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#555c66';
    ctx.fillText(`${sayi(m.alan, 2)} m²`, x, y + boy * 0.6);
  }

  /* Etiket rozetleri */
  const dolu = new Map();
  for (const e of durum.plan.etiketler || []) {
    const konum = etiketKonumu(analiz, e);
    if (!konum) continue;
    let x = X(konum[0]), y = Y(konum[1]);
    const renk = ETIKET_RENKLERI[e.tur];

    if (e.tur === 'ID') {
      // Duvarı kesen kısa çift yönlü ok: hangi iki mahalin ilişkilendiğini gösterir
      const [a, b] = etiketMahalleri(analiz, e);
      const ortak = a && b ? komsulukBul(analiz, a.no, b.no) : null;
      const u = Math.min(0.55 * g.z, 34 * k);
      const [dx, dy] = ortak && !ortak.dusey ? [0, u] : [u, 0];
      ctx.strokeStyle = renk; ctx.lineWidth = 2.2 * k;
      ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, 3.2 * k, 0, 2 * Math.PI);
        ctx.fillStyle = renk; ctx.fill();
      }
    } else if (e.tur === 'DOS') {
      y += boy * 2.1;      // mahal adının altına
    }

    const anahtar = `${Math.round(x / (20 * k))}:${Math.round(y / (14 * k))}`;
    const sira = dolu.get(anahtar) || 0;
    dolu.set(anahtar, sira + 1);
    y += sira * 20 * k;

    ctx.font = `700 ${11 * k}px Inter, system-ui, sans-serif`;
    const gen = ctx.measureText(e.ad).width + 12 * k, yuk = 17 * k;
    ctx.fillStyle = renk;
    yuvarlakKutu(ctx, x - gen / 2, y - yuk / 2, gen, yuk, 4 * k);
    ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2 * k; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(e.ad, x, y + 0.5 * k);
  }
}

function yuvarlakKutu(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ── Etkileşim ─────────────────────────────────────────────────────── */

let yenidenCiz = () => {};

/** Sekme çizildikten sonra tuvali kurar ve olayları bağlar. */
export function bagla(kok, durum, api) {
  G.gozlemci?.disconnect();
  G.gozlemci = null;
  const tuval = kok.querySelector('#plan-tuval');
  if (!tuval || !G.cizim || !durum.plan) return;
  const analiz = analizAl(durum);
  const kap = tuval.parentElement;
  const ctx = tuval.getContext('2d');
  let w = 0, h = 0;

  yenidenCiz = () => {
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tuvaliCiz(ctx, w, h, G.gorunum, durum, analiz);
  };
  const boyutlandir = () => {
    const r = kap.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const dpr = window.devicePixelRatio || 1;
    w = r.width; h = r.height;
    tuval.width = Math.round(w * dpr); tuval.height = Math.round(h * dpr);
    const anahtar = `${G.surum}|${durum.plan.olcek}`;
    if (!G.gorunum || G.gorunumAnahtari !== anahtar) { sigdir(durum, analiz, w, h); G.gorunumAnahtari = anahtar; }
    yenidenCiz();
  };
  boyutlandir();
  G.gozlemci = new ResizeObserver(boyutlandir);
  G.gozlemci.observe(kap);

  const dunya = (sx, sy) => [G.gorunum.x0 + sx / G.gorunum.z, G.gorunum.y0 + (h - sy) / G.gorunum.z];
  const yakinlastir = (carpan, sx = w / 2, sy = h / 2) => {
    const g = G.gorunum;
    const [wx, wy] = dunya(sx, sy);
    g.z = Math.max(2, Math.min(4000, g.z * carpan));
    g.x0 = wx - sx / g.z; g.y0 = wy - (h - sy) / g.z;
    yenidenCiz();
  };
  G.yakinlastir = yakinlastir;
  G.sigdir = () => { sigdir(durum, analiz, w, h); yenidenCiz(); };
  /** Mahali ekranın ortasına getirir; çok küçük görünüyorsa yakınlaştırır. */
  G.odakla = (m) => {
    const g = G.gorunum;
    const istenen = Math.min(w / (m.en * 3.2), h / (m.boy * 3.2));
    if (g.z < istenen * 0.6) g.z = istenen;
    g.x0 = m.ic[0] - w / g.z / 2; g.y0 = m.ic[1] - h / g.z / 2;
  };
  G.disaAktar = () => {
    const hedefGen = 2200;
    const k = hedefGen / w;
    const t = document.createElement('canvas');
    t.width = hedefGen; t.height = Math.round(h * k);
    tuvaliCiz(t.getContext('2d'), t.width, t.height, { z: G.gorunum.z * k, x0: G.gorunum.x0, y0: G.gorunum.y0 }, durum, analiz, k);
    return t.toDataURL('image/jpeg', 0.9);
  };

  const secimiGuncelle = () => {
    const kutu = kok.querySelector('#plan-secim');
    if (kutu) kutu.innerHTML = secimHtml(durum, analiz);
    const satir = kok.querySelector('#plan-durum');
    if (satir) satir.textContent = durumSatiri(analiz);
    yenidenCiz();
  };
  G.secimiGuncelle = secimiGuncelle;

  const tikla = (sx, sy) => {
    const [x, y] = dunya(sx, sy);
    if (G.arac === 'cizgi') {
      if (!G.ilkNokta) { G.ilkNokta = [x, y]; secimiGuncelle(); return; }
      const r = (v) => Math.round(v * 1000) / 1000;
      (durum.plan.ekCizgiler ||= []).push([r(G.ilkNokta[0]), r(G.ilkNokta[1]), r(x), r(y)]);
      G.ilkNokta = null; G.arac = 'sec';
      api.ciz();
      return;
    }
    const no = analiz.mahalBul(x, y);
    if (!no) G.secim = [];
    else if (G.secim.includes(no)) G.secim = G.secim.filter((n) => n !== no);
    else G.secim = [...G.secim, no].slice(-2);
    secimiGuncelle();
  };

  let surukleme = null;
  tuval.addEventListener('pointerdown', (e) => {
    surukleme = { x: e.offsetX, y: e.offsetY, x0: G.gorunum.x0, y0: G.gorunum.y0, tasindi: false };
    tuval.setPointerCapture(e.pointerId);
  });
  tuval.addEventListener('pointermove', (e) => {
    if (!surukleme) return;
    const dx = e.offsetX - surukleme.x, dy = e.offsetY - surukleme.y;
    if (!surukleme.tasindi && Math.hypot(dx, dy) < 4) return;
    surukleme.tasindi = true;
    G.gorunum.x0 = surukleme.x0 - dx / G.gorunum.z;
    G.gorunum.y0 = surukleme.y0 + dy / G.gorunum.z;
    yenidenCiz();
  });
  tuval.addEventListener('pointerup', (e) => {
    const s = surukleme;
    surukleme = null;
    if (s && !s.tasindi) tikla(e.offsetX, e.offsetY);
  });
  tuval.addEventListener('pointercancel', () => { surukleme = null; });
  tuval.addEventListener('wheel', (e) => {
    e.preventDefault();
    yakinlastir(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
  }, { passive: false });
}

/** data-eylem="plan-…" düğmeleri. */
export function eylem(ad, dugme, durum, api) {
  const analiz = G.cizim && durum.plan ? analizAl(durum) : null;

  if (ad === 'plan-yakin') { G.yakinlastir?.(1.3); return; }
  if (ad === 'plan-uzak') { G.yakinlastir?.(1 / 1.3); return; }
  if (ad === 'plan-sigdir') { G.sigdir?.(); return; }
  if (ad === 'plan-arac') { G.arac = dugme.dataset.arac; G.ilkNokta = null; api.ciz(); return; }
  if (ad === 'plan-ek-sil') { durum.plan.ekCizgiler.pop(); api.ciz(); return; }

  if (ad === 'plan-mahal-sec') {
    G.secim = [Number(dugme.dataset.no)];
    const m = analiz?.mahaller[G.secim[0] - 1];
    if (m) G.odakla?.(m);
    G.secimiGuncelle?.();
    return;
  }
  if (ad === 'plan-mahal-ekle') { G.secim = [G.secim[0], Number(dugme.dataset.no)]; G.secimiGuncelle?.(); return; }
  if (ad === 'plan-secim-cevir') { G.secim = [...G.secim].reverse(); G.secimiGuncelle?.(); return; }

  if (ad === 'plan-etiket' && analiz) {
    const tur = dugme.dataset.tur;
    try {
      const { uyari, etiket } = etiketEkle(durum, analiz, tur, tur === 'ID' ? G.secim.slice(0, 2) : G.secim.slice(0, 1));
      G.secim = [];
      api.ciz();
      if (uyari) alert(`${etiket.ad} eklendi.\n\n${uyari}`);
    } catch (h) {
      alert(h.message);
    }
    return;
  }
  if (ad === 'plan-etiket-sil') {
    const e = (durum.plan.etiketler || []).find((x) => x.id === dugme.dataset.id);
    if (e && confirm(`${e.ad} etiketi ve bağlı hesap kaydı silinsin mi?`)) { etiketSil(durum, e.id); api.ciz(); }
    return;
  }
  if (ad === 'plan-etiket-git') {
    const e = (durum.plan.etiketler || []).find((x) => x.id === dugme.dataset.id);
    if (e) api.sekmeyeGit(ETIKET_TURLERI[e.tur].sekme);
    return;
  }

  if (ad === 'plan-rapora-ekle') {
    const veri = G.disaAktar?.();
    if (!veri) return;
    const g = yeniGorsel('katPlani');
    g.baslik = 'KAT PLANI — AKUSTİK İLİŞKİLER';
    g.aciklama = 'ID: iç ayırıcı eleman · DD: dış duvar / cephe · DOS: döşeme';
    g.veri = veri;
    durum.onbolum.gorseller.push(g);
    api.ciz();
    alert('Plan görünümü, etiketleriyle birlikte raporun kat planı görsellerine eklendi.\n(Rapor ön bölümü → Kat planları)');
    return;
  }

  if (ad === 'plan-kaldir') {
    const n = (durum.plan.etiketler || []).length;
    if (!confirm(`Plan çizimi projeden kaldırılsın mı?${n ? `\n\n${n} etiket silinir; açılmış hesap kayıtları yerinde kalır.` : ''}`)) return;
    delete durum.plan;
    cizimAyarla(null);
    api.cizimSil();
    api.ciz();
  }
}

/** data-plan-* alanlarındaki değişiklikler. İşlendiyse true döner. */
export function alanDegisti(el, durum, api) {
  const p = durum.plan;
  if (!p) return false;
  if (el.dataset.planAlan) {
    const alan = el.dataset.planAlan;
    if (alan === 'kapiKapat') p.kapiKapat = el.checked;
    else {
      const v = Number(String(el.value).replace(',', '.'));
      if (!(v > 0)) { api.ciz(); return true; }
      p[alan] = v;
    }
    api.ciz();
    return true;
  }
  if (el.dataset.planRol) {
    p.roller[el.dataset.planRol] = el.value;
    api.ciz();
    return true;
  }
  if (el.dataset.planAd) {
    const analiz = analizAl(durum);
    const no = Number(el.dataset.planAd);
    mahalAdiVer(durum, analiz, no, el.value);
    G.secim = [no];
    api.ciz();
    return true;
  }
  return false;
}
