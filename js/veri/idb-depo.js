/**
 * idb-depo.js — IndexedDB üzerinde küçük bir anahtar–kayıt deposu.
 *
 * Hazır görseller ve son projeler gibi localStorage'ın ~5 MB'lık kotasına
 * sığmayacak verileri tutar. Her depo `hepsi / al / yaz / sil` sözleri
 * döner; testler aynı arayüzü bellekte taklit eder.
 *
 * @param {string} vtAdi Veritabanı adı
 * @param {string} depoAdi Nesne deposunun adı (anahtar alanı: `keyPath`)
 * @param {string} [keyPath='id']
 */
export function idbDeposu(vtAdi, depoAdi, keyPath = 'id') {
  let vtSozu = null;
  const vt = () => {
    vtSozu ??= new Promise((coz, reddet) => {
      const istek = indexedDB.open(vtAdi, 1);
      istek.onupgradeneeded = () => istek.result.createObjectStore(depoAdi, { keyPath });
      istek.onsuccess = () => coz(istek.result);
      istek.onerror = () => reddet(istek.error);
    });
    return vtSozu;
  };
  const islem = async (kip, is) => {
    const db = await vt();
    return new Promise((coz, reddet) => {
      const tx = db.transaction(depoAdi, kip);
      const istek = is(tx.objectStore(depoAdi));
      tx.oncomplete = () => coz(istek?.result);
      tx.onerror = () => reddet(tx.error);
      tx.onabort = () => reddet(tx.error);
    });
  };
  return {
    hepsi: () => islem('readonly', (d) => d.getAll()),
    al: (anahtar) => islem('readonly', (d) => d.get(anahtar)),
    yaz: (kayit) => islem('readwrite', (d) => d.put(kayit)),
    sil: (anahtar) => islem('readwrite', (d) => d.delete(anahtar)),
  };
}

/** Testler ve IndexedDB'siz ortamlar için bellekte aynı arayüz. */
export function bellekDeposu(keyPath = 'id', baslangic = []) {
  const kayitlar = new Map(baslangic.map((k) => [k[keyPath], structuredClone(k)]));
  return {
    kayitlar,
    hepsi: async () => [...kayitlar.values()].map((k) => structuredClone(k)),
    al: async (a) => (kayitlar.has(a) ? structuredClone(kayitlar.get(a)) : undefined),
    yaz: async (k) => { kayitlar.set(k[keyPath], structuredClone(k)); },
    sil: async (a) => { kayitlar.delete(a); },
  };
}
