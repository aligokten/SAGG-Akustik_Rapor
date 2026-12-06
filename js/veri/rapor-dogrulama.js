/**
 * rapor-dogrulama.js — Rapor PDF'inin gerçekliğini doğrulamaya yarayan
 * QR kod ve doğrulama kodu.
 *
 * Her rapora tahmin edilemez bir doğrulama kodu verilir (ör. 7KQ2-M9XA-3FHT).
 * Kapakta ve sayfaların alt bilgisinde, şu adresi taşıyan bir QR kod basılır:
 *
 *     https://akustik.saggplus.com/dogrula/<kod>
 *
 * PDF kaydedildikten sonra dijital kopyası bu kodla doğrulama sunucusuna
 * yüklenir (saggplus.com uygulaması). QR'ı okutan kişi o sayfada raporun
 * kendisini, her sayfasında "Bu akustik hesap raporu … tarafından
 * hazırlanmıştır." etiketiyle görür. Kopya yüklenmemiş, başka biri adına
 * üretilmiş ya da iptal edilmiş bir kod sayfada açıkça belirtilir.
 *
 * Kodun ömrü: rapor değişmedikçe aynı kod kullanılır (aynı rapor yeniden
 * basılırsa yeni bir kayıt açılmaz). Kopyası yüklenmiş bir rapor sonradan
 * değişirse, bir sonraki PDF'e yeni kod verilir — yüklenmiş belge sessizce
 * başka bir içerikle değişmesin diye.
 */

import qrcode from '../vendor/qrcode-generator.js';

export const DOGRULAMA_SUNUCUSU = 'https://akustik.saggplus.com';
export const DOGRULAMA_KOKU = `${DOGRULAMA_SUNUCUSU}/dogrula/`;
/** Kısaltılmış, kâğıtta okunacak biçim. */
export const DOGRULAMA_KISA = 'akustik.saggplus.com/dogrula/';
export const YUKLEME_YOLU = '/api/akustik/rapor';

// Karıştırılabilecek karakterler (0/O, 1/I/L) ve U çıkarıldı: kod telefonda
// elle de yazılabilir. 30^12 ≈ 5·10^17 olası kod.
const ALFABE = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const KOD_DESENI = /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

/** Rastgele doğrulama kodu: "XXXX-XXXX-XXXX". */
export function kodUret(rastgele = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const sayilar = rastgele(12);
  let s = '';
  for (let i = 0; i < 12; i += 1) s += ALFABE[sayilar[i] % ALFABE.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

export function kodGecerli(kod) {
  return KOD_DESENI.test(String(kod || ''));
}

export function dogrulamaAdresi(kod) {
  return `${DOGRULAMA_KOKU}${kod}`;
}

/**
 * Rapor içeriğinin kısa özeti (FNV-1a, 32 bit). Kodun yenilenip
 * yenilenmeyeceğine karar vermek içindir; güvenlik amacı yoktur.
 * Doğrulama bilgisinin kendisi ve proje kimliği özete girmez.
 */
export function icerikOzeti(durum) {
  const { dogrulama: _d, kimlik: _k, ...icerik } = durum || {};
  const metin = JSON.stringify(icerik);
  let h = 0x811c9dc5;
  for (let i = 0; i < metin.length; i += 1) {
    h ^= metin.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Raporun gösterilmesi için kod: yoksa üretir, varsa dokunmaz. */
export function dogrulamaHazirla(durum, uret = kodUret) {
  if (!durum.dogrulama || !kodGecerli(durum.dogrulama.kod)) {
    durum.dogrulama = { kod: uret(), ozet: '', yuklendi: null };
  }
  return durum.dogrulama;
}

/**
 * PDF kaydedilmeden hemen önce çağrılır. Kopyası yüklenmiş bir rapor
 * değiştiyse yeni kod verir. Döndürülen `yeni`, raporun yeniden
 * çizilmesi gerekip gerekmediğini söyler.
 */
export function disaAktarimaHazirla(durum, uret = kodUret) {
  const d = dogrulamaHazirla(durum, uret);
  const ozet = icerikOzeti(durum);
  if (d.yuklendi && d.ozet && d.ozet !== ozet) {
    durum.dogrulama = { kod: uret(), ozet, yuklendi: null };
    return { dogrulama: durum.dogrulama, yeni: true };
  }
  d.ozet = ozet;
  return { dogrulama: d, yeni: false };
}

/** "2026-12-04" → "04.12.2026" */
export function tarihGunAyYil(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/** Doğrulama sayfasında her sayfaya basılan etiket. */
export function etiketMetni({ tarih, uzman }) {
  return `Bu akustik hesap raporu ${tarihGunAyYil(tarih) || '—'} tarihinde SAGG AKUSTİK HESAP PROGRAMI © `
    + `kullanılarak Akustik Uzmanı ${String(uzman || '').trim() || '—'} tarafından hazırlanmıştır.`;
}

/** Yüklemede sunucuya gönderilen künye. */
export function yuklemeKunyesi(durum, uygulamaSurumu = '') {
  const p = durum.proje || {};
  return {
    kod: durum.dogrulama?.kod || '',
    projeAd: String(p.ad || '').trim(),
    raporKodu: String(p.kod || '').trim(),
    uzman: String(p.akustikUzman || '').trim(),
    tarih: String(p.tarih || '').slice(0, 10),
    uygulamaSurumu,
  };
}

/**
 * Adresi QR kod olarak SVG'ye çevirir. Modüller tek bir <path> ile çizilir:
 * baskıda keskin, dosyada küçük kalır. Hata düzeltme "M" (%15): küçük
 * baskıda ve hafif kirde okunabilirlik ile yoğunluk arasındaki denge.
 *
 * @param {string} metin
 * @param {Object} [opts]
 * @param {number} [opts.sessiz=2] Kenar boşluğu (modül sayısı)
 * @param {string} [opts.sinif]
 */
export function qrSvg(metin, { sessiz = 2, sinif = '' } = {}) {
  const q = qrcode(0, 'M');
  q.addData(metin);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (q.isDark(y, x)) d += `M${x + sessiz} ${y + sessiz}h1v1h-1z`;
    }
  }
  const boy = n + sessiz * 2;
  return `<svg${sinif ? ` class="${sinif}"` : ''} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${boy} ${boy}" `
    + `shape-rendering="crispEdges" role="img" aria-label="Doğrulama QR kodu">`
    + `<rect width="${boy}" height="${boy}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
