/**
 * plan-deposu.js — Projelerin mimari plan çizimleri (DXF'ten okunmuş hâli).
 *
 * Çizim megabaytlarca olabilir; proje verisinin içinde taşınsaydı her
 * değişiklikte localStorage'a yazılmaya çalışılır (kota ~5 MB) ve arayüzü
 * yavaşlatırdı. Bu yüzden çizim, proje kimliğiyle ayrı bir IndexedDB
 * deposunda durur; proje verisinde yalnızca plan ayarları ve etiketler
 * bulunur. Çizim, proje .aku dosyasına kaydedilirken dosyaya eklenir.
 */

import { idbDeposu } from './idb-depo.js';

let depo = null;
const bellek = new Map();     // depo yoksa (ör. gizli pencere) oturum boyunca

/** Testler için depoyu değiştirir. */
export function depoAyarla(yeni) {
  depo = yeni;
  bellek.clear();
}

function depoAl() {
  if (!depo && typeof indexedDB !== 'undefined') {
    depo = idbDeposu('sagg-akustik-plan-cizimleri', 'cizim', 'kimlik');
  }
  return depo;
}

export async function cizimYaz(kimlik, cizim) {
  if (!kimlik) return;
  bellek.set(kimlik, cizim);
  try { await depoAl()?.yaz({ kimlik, cizim }); } catch { /* bellekte kalır */ }
}

export async function cizimAl(kimlik) {
  if (!kimlik) return null;
  if (bellek.has(kimlik)) return bellek.get(kimlik);
  try {
    const k = await depoAl()?.al(kimlik);
    return k?.cizim || null;
  } catch {
    return null;
  }
}

export async function cizimSil(kimlik) {
  bellek.delete(kimlik);
  try { await depoAl()?.sil(kimlik); } catch { /* yoksay */ }
}
