/**
 * dosya-kaydi.js — Projeyi .aku dosyasına kaydetme; bir sonraki "Kaydet"
 * aynı dosyanın üzerine yazar.
 *
 * Üç ortam vardır:
 *   - Masaüstü: dosya yolunu ana süreç bilir (masaustu/proje-dosyalari.js).
 *   - Chrome/Edge: File System Access API; dosya tutamacı IndexedDB'de durur.
 *   - Diğer tarayıcılar (Safari, Firefox, Brave): sayfa diskteki bir dosyanın
 *     üzerine yazamaz; dosya her seferinde yeniden indirilir.
 */

import { idbDeposu } from './idb-depo.js';
import { MIME } from './aku-bicimi.js';

let depo = null;
/** Testler için. */
export function depoAyarla(d) { depo = d; }
function depoAl() {
  if (!depo && typeof indexedDB !== 'undefined') depo = idbDeposu('sagg-akustik-dosya-tutamaclari', 'tutamac', 'kimlik');
  return depo;
}

const TURLER = [{ description: 'SAGG Akustik projesi', accept: { [MIME]: ['.aku'] } }];

const kopru = () => globalThis.saggMasaustu;
const masaustuMu = () => !!kopru()?.kayitYeri;
const tutamacVar = () => typeof globalThis.showSaveFilePicker === 'function';

/** Bu ortamda var olan dosyanın üzerine yazılabilir mi? */
export function uzerineYazilabilir() {
  return masaustuMu() || tutamacVar();
}

/** Web'de dosyayı, sonra üzerine yazılabilecek biçimde seçtirir. */
export function tutamaclaAcilabilir() {
  return !masaustuMu() && typeof globalThis.showOpenFilePicker === 'function';
}

/** @returns {Promise<null|{dosya:File, tutamac:Object}>} null: vazgeçildi */
export async function dosyaSec() {
  try {
    const [tutamac] = await globalThis.showOpenFilePicker({
      types: [{ description: 'SAGG Akustik projesi', accept: { [MIME]: ['.aku'], 'application/json': ['.json'] } }],
    });
    return { dosya: await tutamac.getFile(), tutamac };
  } catch (h) {
    if (h?.name === 'AbortError') return null;
    throw h;
  }
}

/**
 * Açılan dosyayı projeye bağlar; Kaydet bundan sonra ona yazar.
 * @param {string} kimlik
 * @param {{dosya?:File, yol?:string, tutamac?:Object}} kaynak
 */
export async function bagla(kimlik, { dosya, yol, tutamac } = {}) {
  try {
    if (masaustuMu()) { await kopru().kayitBagla(kimlik, yol || dosya); return; }
    if (!tutamac || !/\.aku$/i.test(tutamac.name)) { await coz(kimlik); return; }
    await tutamacYaz(kimlik, tutamac, (dosya || await tutamac.getFile()).lastModified);
  } catch { /* bağ kurulamadı: ilk Kaydet yer sorar */ }
}

/** Projenin dosya bağını kaldırır; sonraki Kaydet yer sorar. */
export async function coz(kimlik) {
  try {
    if (masaustuMu()) await kopru().kayitCoz(kimlik);
    else await depoAl()?.sil(kimlik);
  } catch { /* yoksay */ }
}

async function tutamacYaz(kimlik, tutamac, zaman) {
  const d = depoAl();
  if (!d) return;
  for (const k of await d.hepsi()) {
    if (k.kimlik !== kimlik && await k.tutamac.isSameEntry?.(tutamac)) await d.sil(k.kimlik);
  }
  await d.yaz({ kimlik, tutamac, zaman });
}

/**
 * Projeyi dosyasına yazar.
 *
 * @param {Object} s
 * @param {string} s.kimlik
 * @param {string} s.onerilen İlk kayıtta önerilen dosya adı
 * @param {boolean} [s.yerSor] Bağlı dosya olsa da yer sorulsun
 * @param {(ad:string) => Promise<Uint8Array>} s.uret Dosya içeriğini üretir
 * @param {(blob:Blob, ad:string) => void} s.indir Üzerine yazılamayan ortam için
 * @param {(ad:string) => boolean} s.degismisOnayi Dosya dışarıda değişmişse
 * @returns {Promise<null|{ad:string, yontem:'dosya'|'indirme'}>} null: vazgeçildi
 */
export async function kaydet({ kimlik, onerilen, yerSor = false, uret, indir, degismisOnayi }) {
  if (masaustuMu()) {
    const yer = await kopru().kayitYeri({ kimlik, onerilen, yerSor });
    if (!yer) return null;
    const r = await kopru().kayitYaz({ kimlik, veri: await uret(yer.ad) });
    if (r?.durum !== 'kaydedildi') throw new Error(r?.mesaj || 'Dosya yazılamadı.');
    return { ad: yer.ad, yontem: 'dosya' };
  }

  if (tutamacVar()) {
    let kayit = yerSor ? null : await Promise.resolve(depoAl()?.al(kimlik)).catch(() => null);
    if (kayit) kayit = await kullanilabilirMi(kayit, degismisOnayi);
    let tutamac = kayit?.tutamac;
    if (kayit === false) return null;
    if (!tutamac) {
      try {
        tutamac = await globalThis.showSaveFilePicker({ suggestedName: onerilen, types: TURLER });
      } catch (h) {
        if (h?.name === 'AbortError') return null;
        throw h;
      }
    }
    // İçerik close() ile bir kerede yerine geçer; yarıda kalan yazma eskisini bozmaz.
    const veri = await uret(tutamac.name);
    const akis = await tutamac.createWritable();
    try { await akis.write(veri); } catch (h) { await akis.abort?.().catch(() => {}); throw h; }
    await akis.close();
    await tutamacYaz(kimlik, tutamac, (await tutamac.getFile()).lastModified).catch(() => {});
    return { ad: tutamac.name, yontem: 'dosya' };
  }

  indir(new Blob([await uret(onerilen)], { type: MIME }), onerilen);
  return { ad: onerilen, yontem: 'indirme' };
}

/** null: yer sor · false: kullanıcı vazgeçti */
async function kullanilabilirMi(kayit, degismisOnayi) {
  const t = kayit.tutamac;
  try {
    const izin = { mode: 'readwrite' };
    if (await t.queryPermission(izin) !== 'granted' && await t.requestPermission(izin) !== 'granted') return false;
    const { lastModified } = await t.getFile();   // silinmişse NotFoundError
    if (Math.abs(lastModified - kayit.zaman) > 2500 && !degismisOnayi(t.name)) return false;
    return kayit;
  } catch {
    return null;
  }
}
