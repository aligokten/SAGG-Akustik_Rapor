/**
 * proje-dosyalari.js — "Kaydet" düğmesinin hangi .aku dosyasına yazacağı.
 *
 * Her projenin kimliği, en son kaydedildiği ya da açıldığı dosyaya bağlanır.
 * Bağlar uygulama kapansa da kalsın diye kullanıcı veri klasöründe bir JSON
 * dosyasında tutulur. Electron'a bağımlı değildir; testlerle sınanır.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

/** Bulut eşitleme ve FAT diskler değişiklik saatini yuvarlayabilir. */
const ZAMAN_PAYI = 2500;

export class ProjeDosyalari {
  /** @param {string} kayitYolu Bağların saklandığı JSON dosyası */
  constructor(kayitYolu) {
    this.kayitYolu = kayitYolu;
    this.baglar = null;       // { [kimlik]: { yol, zaman } }
  }

  async #oku() {
    if (this.baglar) return this.baglar;
    let ham = {};
    try { ham = JSON.parse(await fs.readFile(this.kayitYolu, 'utf8')) || {}; } catch { /* ilk kullanım */ }
    this.baglar ??= new Map(Object.entries(ham).filter(([, b]) => akuYolu(b?.yol)));
    return this.baglar;
  }

  async #sakla() {
    try {
      await guvenliYaz(this.kayitYolu, JSON.stringify(Object.fromEntries(this.baglar)));
    } catch { /* bağ bu oturumda bellekte kalır */ }
  }

  /** Projeyi dosyaya bağlar; aynı dosyaya bağlı başka proje varsa bağı çözülür. */
  async bagla(kimlik, yol) {
    if (!kimlik || !akuYolu(yol)) return false;
    const b = await this.#oku();
    for (const [k, x] of b) if (x.yol === yol) b.delete(k);
    b.set(kimlik, { yol, zaman: await degisme(yol) });
    await this.#sakla();
    return true;
  }

  async coz(kimlik) {
    const b = await this.#oku();
    if (b.delete(kimlik)) await this.#sakla();
  }

  /**
   * Projenin dosyası.
   * @returns {Promise<null|{yol:string, durum:'hazir'|'yok'|'degismis'}>}
   *   'yok': dosya silinmiş/taşınmış; 'degismis': program dışında değişmiş
   */
  async bul(kimlik) {
    const bag = (await this.#oku()).get(kimlik);
    if (!bag) return null;
    const simdi = await degisme(bag.yol);
    if (simdi === null) return { yol: bag.yol, durum: 'yok' };
    const ayni = bag.zaman === null || Math.abs(simdi - bag.zaman) <= ZAMAN_PAYI;
    return { yol: bag.yol, durum: ayni ? 'hazir' : 'degismis' };
  }

  async yaz(kimlik, yol, baytlar) {
    await guvenliYaz(yol, baytlar);
    await this.bagla(kimlik, yol);
  }
}

export function akuYolu(yol) {
  return typeof yol === 'string' && path.isAbsolute(yol) && /\.aku$/i.test(yol);
}

/** Kaydetme penceresinden gelen yola gerekiyorsa .aku ekler. */
export function akuUzantisi(yol) {
  return /\.aku$/i.test(yol) ? yol : `${yol}.aku`;
}

async function degisme(yol) {
  try { return (await fs.stat(yol)).mtimeMs; } catch { return null; }
}

/**
 * Önce yanına geçici dosya yazar, sonra adını değiştirir: yazma sırasında
 * çökme ya da elektrik kesintisi olursa önceki kayıt bozulmadan kalır.
 */
export async function guvenliYaz(yol, veri) {
  const gecici = path.join(path.dirname(yol), `.${path.basename(yol)}.${process.pid}.tmp`);
  try {
    const d = await fs.open(gecici, 'w');
    try { await d.writeFile(veri); await d.sync(); } finally { await d.close(); }
    // Windows'ta virüs tarayıcı ya da bulut eşitleme dosyayı anlık kilitleyebilir.
    for (let i = 0; ; i += 1) {
      try { await fs.rename(gecici, yol); return; } catch (h) {
        if (i >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(h?.code)) throw h;
        await new Promise((c) => setTimeout(c, 60 * (i + 1)));
      }
    }
  } catch (h) {
    await fs.rm(gecici, { force: true }).catch(() => {});
    throw h;
  }
}
