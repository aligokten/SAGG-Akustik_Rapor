/**
 * aku-bicimi.js — SAGG Akustik proje dosyası biçimi (.aku).
 *
 * Bir .aku dosyası, aşağıdaki "zarfın" JSON metninin gzip ile
 * sıkıştırılmış hâlidir:
 *
 *   {
 *     "bicim": "SAGG-AKU",          // biçimin kimliği — dosyayı tanıtır
 *     "surum": 1,                   // biçim sürümü (ileride göç için)
 *     "uygulama": "SAGG Akustik Hesap Aracı",
 *     "uygulamaSurumu": "1.10.0",   // dosyayı yazan program sürümü
 *     "kaydedilme": "2026-12-04T09:15:00.000Z",
 *     "proje": { …proje durumu… }   // eski .json dosyasının içeriğinin aynısı
 *   }
 *
 * Neden gzip? Proje verisi tekrar eden anahtarlarla dolu bir JSON'dur ve
 * gzip onu kayıpsız olarak birkaç kat küçültür; tarayıcı (CompressionStream)
 * ve Node bunu ek kitaplık olmadan yapar. Gömülü çizimler zaten sıkıştırılmış
 * (PNG/JPG) olduğundan onlarda kazanç sınırlıdır.
 *
 * Okuyucu hoşgörülüdür: gzip'li .aku, sıkıştırılmamış .aku (sıkıştırmanın
 * olmadığı eski tarayıcılarda yazılmış olabilir) ve zarfsız eski .json proje
 * dosyalarının hepsini açar.
 */

export const UZANTI = '.aku';
export const BICIM = 'SAGG-AKU';
export const BICIM_SURUMU = 1;
export const MIME = 'application/x-sagg-aku';
/** Dosya seçme penceresinde kabul edilenler: yeni biçim + eski JSON. */
export const KABUL = '.aku,.json,application/json';

const GZIP_IMZASI = [0x1f, 0x8b];

/** Sıkıştırma bu ortamda var mı? (Node 18+, Chrome 80+, Safari 16.4+, Firefox 113+) */
function sikistirmaVar() {
  return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
}

async function akistanBaytlar(akis) {
  return new Uint8Array(await new Response(akis).arrayBuffer());
}

/**
 * Projeyi .aku baytlarına çevirir.
 *
 * @param {Object} proje Proje durumu (gerekirse `yonetmelik` paketi dahil)
 * @param {Object} [meta]
 * @param {string} [meta.uygulamaSurumu]
 * @param {string} [meta.dosyaAdi] Dosyanın kaydedildiği ad
 * @param {Date}   [meta.simdi]
 * @param {boolean} [meta.sikistir=true]
 * @returns {Promise<Uint8Array>}
 */
export async function akuYaz(proje, meta = {}) {
  const zarf = {
    bicim: BICIM,
    surum: BICIM_SURUMU,
    uygulama: 'SAGG Akustik Hesap Aracı',
    uygulamaSurumu: meta.uygulamaSurumu || '',
    ...(meta.dosyaAdi ? { dosyaAdi: meta.dosyaAdi } : {}),   // yazıldığı ad: yeniden adlandırma buradan anlaşılır
    kaydedilme: (meta.simdi || new Date()).toISOString(),
    proje,
  };
  const metin = new TextEncoder().encode(JSON.stringify(zarf));
  if (meta.sikistir === false || !sikistirmaVar()) return metin;
  return akistanBaytlar(new Blob([metin]).stream().pipeThrough(new CompressionStream('gzip')));
}

/** Okunan dosyanın sonucu. */
export class AkuHatasi extends Error {}

/**
 * Dosya baytlarını okur ve proje verisini döndürür.
 *
 * @param {ArrayBuffer|Uint8Array} girdi
 * @returns {Promise<{ proje: Object, bicim: 'aku'|'json', zarf: Object|null }>}
 *   `proje`: zarfın içindeki ya da (eski biçimde) dosyanın kendisi.
 */
export async function akuOku(girdi) {
  let baytlar = girdi instanceof Uint8Array ? girdi : new Uint8Array(girdi);

  if (baytlar[0] === GZIP_IMZASI[0] && baytlar[1] === GZIP_IMZASI[1]) {
    if (!sikistirmaVar()) {
      throw new AkuHatasi('Bu tarayıcı sıkıştırılmış .aku dosyalarını açamıyor; lütfen tarayıcınızı güncelleyin.');
    }
    try {
      baytlar = await akistanBaytlar(new Blob([baytlar]).stream().pipeThrough(new DecompressionStream('gzip')));
    } catch {
      throw new AkuHatasi('Dosya bozuk: sıkıştırılmış veri açılamadı.');
    }
  }

  let veri;
  try {
    veri = JSON.parse(new TextDecoder().decode(baytlar).replace(/^﻿/, ''));
  } catch {
    throw new AkuHatasi('Dosya okunamadı: geçerli bir SAGG Akustik proje dosyası değil.');
  }

  if (veri && veri.bicim === BICIM) {
    if (Number(veri.surum) > BICIM_SURUMU) {
      throw new AkuHatasi(
        `Bu dosya programın daha yeni bir sürümüyle kaydedilmiş (biçim ${veri.surum}`
        + `${veri.uygulamaSurumu ? `, program ${veri.uygulamaSurumu}` : ''}). Lütfen programı güncelleyin.`);
    }
    if (!veri.proje || typeof veri.proje !== 'object') throw new AkuHatasi('Dosyada proje verisi yok.');
    return { proje: veri.proje, bicim: 'aku', zarf: { ...veri, proje: undefined } };
  }
  return { proje: veri, bicim: 'json', zarf: null };
}

/** Proje adından güvenli bir dosya adı üretir: "Birgilli Konutları.aku". */
export function dosyaAdi(ad) {
  const temiz = String(ad || '').replace(/[^\wğüşıöçĞÜŞİÖÇ .()-]/g, '').replace(/\s+/g, ' ').trim();
  return `${temiz || 'akustik-proje'}${UZANTI}`;
}
