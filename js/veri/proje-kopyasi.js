/**
 * proje-kopyasi.js — Var olan bir projeden yeni proje türetme ve rapora
 * yeni dijital kimlik verme.
 *
 * Bir projenin iki kimliği vardır:
 *   - `kimlik`: "Son projeler" listesindeki kart ve plan çiziminin anahtarı,
 *   - `dogrulama.kod`: raporun QR kodundaki dijital kimlik.
 *
 * Proje dosyasını Finder/Gezgin'de kopyalayıp yeniden adlandırmak ikisini de
 * değiştirmez: kopya, onaylı projenin kartının üzerine yazar ve onun QR
 * kodunu taşır. Buradaki işlevler kopyayı kaynağından ayırır; kaynağa ve
 * sunucuya yüklenmiş raporuna dokunulmaz.
 */

import { yeniId } from '../arayuz/ortak.js';
import { kodUret } from './rapor-dogrulama.js';
import { dosyaAdi as akuDosyaAdi } from './aku-bicimi.js';

/**
 * Kaynağın içeriğiyle yeni bir proje döndürür (derin kopya).
 * Rapor tarihi bugüne çekilir, önceki rapora ait EK-10 belge numarası
 * boşaltılır (boşken rapor kodu kullanılır).
 */
export function projeKopyasi(kaynak, { ad, kod, bugun = new Date(), uret = kodUret } = {}) {
  const yeni = JSON.parse(JSON.stringify(kaynak));
  yeni.kimlik = yeniId('p');
  yeni.dogrulama = { kod: uret(), ozet: '', yuklendi: null };
  yeni.proje = { ...yeni.proje, belgeNo: '', tarih: yerelTarih(bugun) };
  if (ad !== undefined) yeni.proje.ad = String(ad).trim();
  if (kod !== undefined) yeni.proje.kod = String(kod).trim();
  return yeni;
}

/** Aynı rapora yeni QR kodu verir; başka hiçbir şeyi değiştirmez. */
export function yeniDijitalKimlik(durum, uret = kodUret) {
  const onceki = durum.dogrulama?.kod;
  let kod = uret();
  while (kod === onceki) kod = uret();
  durum.dogrulama = { kod, ozet: '', yuklendi: null };
  return durum.dogrulama;
}

/** Projenin raporu daha önce PDF olarak alınmış ya da doğrulamaya yüklenmiş mi? */
export function raporuAlinmis(d) {
  return !!(d?.dogrulama?.kod && (d.dogrulama.yuklendi || d.dogrulama.ozet));
}

/** "Ev (1).aku" → "Ev" (tarayıcının indirme sırası ve uzantı atılır). */
function govde(dosya) {
  return String(dosya || '').normalize('NFC')
    .replace(/\.(aku|json)$/i, '').replace(/\s*\(\d+\)$/, '').trim();
}

/**
 * Dosya, kaydedildiği addan (`yazilanAd`; eski dosyalarda yoktur, o zaman
 * içindeki projenin adından) farklı bir ad mı taşıyor?
 * Öyleyse yeni ad (dosya adı) döner; değilse ''. Yalnızca .aku için: eski
 * .json dosyaları başka bir adlandırma kuralı kullanabilir.
 */
export function yeniDosyaAdi(d, dosya, yazilanAd = '') {
  if (!/\.aku$/i.test(String(dosya || ''))) return '';
  const ad = govde(dosya);
  const beklenen = govde(yazilanAd || akuDosyaAdi(String(d?.proje?.ad || '').normalize('NFC')));
  return ad && ad.toLocaleLowerCase('tr') !== beklenen.toLocaleLowerCase('tr') ? ad : '';
}

function yerelTarih(t) {
  const iki = (n) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${iki(t.getMonth() + 1)}-${iki(t.getDate())}`;
}
