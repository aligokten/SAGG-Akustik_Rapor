/**
 * son-projeler.js — Başlangıç ekranındaki "Son projeler" listesi.
 *
 * Üzerinde çalışılan her proje, kimliğiyle birlikte bu cihazın kalıcı
 * deposunda (IndexedDB) saklanır: web sürümünde tarayıcıda, Windows ve macOS
 * uygulamasında uygulamanın kendi deposunda. Başlangıç ekranı bu listeden
 * kartlar çizer; bir karta tıklamak o projeyi kaldığı yerden açar.
 *
 * İki depo vardır:
 *   - özet: ad, konum, tarihler, küçük önizleme — liste çizimi bunu okur,
 *   - veri: projenin tam JSON'u (gömülü çizimler dahil, MB'larca olabilir) —
 *     yalnızca proje açılırken okunur.
 *
 * Liste cihaza özeldir; bir bilgisayardaki proje ötekinde görünmez. Proje
 * dosyası (JSON) kimliği taşıdığından, başka cihazda açılan aynı dosya o
 * cihazın listesinde de aynı kart olarak kalır.
 */

import { yeniId } from '../arayuz/ortak.js';
import { idbDeposu } from './idb-depo.js';

/** Örnek proje her yüklendiğinde yeni kart açılmasın: kimliği sabittir. */
export const ORNEK_KIMLIK = 'ornek-proje';

/** Listede tutulan en fazla proje (sabitlenenler sayılmaz). */
export const EN_FAZLA = 60;

let ozetDeposu = null;
let veriDeposu = null;
let liste = [];
let hazir = false;

/** Testler için depoları değiştirir. */
export function depolariAyarla(ozet, veri) {
  ozetDeposu = ozet;
  veriDeposu = veri;
  liste = [];
  hazir = false;
}

function depolar() {
  if (!ozetDeposu && typeof indexedDB !== 'undefined') {
    ozetDeposu = idbDeposu('sagg-akustik-son-projeler-ozet', 'ozet', 'kimlik');
    veriDeposu = idbDeposu('sagg-akustik-son-projeler-veri', 'veri', 'kimlik');
  }
  return ozetDeposu && veriDeposu ? { ozet: ozetDeposu, veri: veriDeposu } : null;
}

/** Projeye kalıcı bir kimlik verir (yoksa). Kimlik proje dosyasına da yazılır. */
export function kimlikAta(durum) {
  if (durum && !durum.kimlik) durum.kimlik = yeniId('p');
  return durum?.kimlik;
}

/**
 * Listeye girmeye değer mi? Hiç dokunulmamış boş proje kart açmaz; ad
 * verildiği ya da ilk bileşen/çizim eklendiği anda listeye girer.
 */
export function anlamliMi(d) {
  if (!d?.proje) return false;
  return !!String(d.proje.ad || '').trim()
    || ['ayiricilar', 'darbeler', 'cepheler', 'hacimler'].some((k) => (d[k] || []).length > 0)
    || (d.onbolum?.gorseller || []).some((g) => g.veri);
}

/** Kartta gösterilecek özet bilgiler. */
export function ozetCikar(d, onceki = {}, simdi = new Date()) {
  const p = d.proje || {};
  const yer = [p.ilce, p.il].map((x) => String(x || '').trim()).filter(Boolean).join(' / ');
  const iso = simdi.toISOString();
  return {
    kimlik: d.kimlik,
    ad: String(p.ad || '').trim(),
    kod: String(p.kod || '').trim(),
    yer,
    hedefSinif: p.hedefSinif || '',
    bilesen: {
      ayirici: (d.ayiricilar || []).length,
      darbe: (d.darbeler || []).length,
      cephe: (d.cepheler || []).length,
      hacim: (d.hacimler || []).length,
    },
    olusturma: onceki.olusturma || iso,
    guncelleme: iso,
    acilma: onceki.acilma || iso,
    sabit: !!onceki.sabit,
    dosyaAdi: onceki.dosyaAdi || '',
    onizleme: onceki.onizleme || '',
    ornek: d.kimlik === ORNEK_KIMLIK,
  };
}

/** Listeyi depodan belleğe okur. Depo yoksa ya da açılamazsa boş kalır. */
export async function yukle() {
  try {
    const d = depolar();
    liste = d ? (await d.ozet.hepsi()) || [] : [];
    hazir = !!d;
  } catch {
    liste = [];
    hazir = false;
  }
  return liste;
}

export function kullanilabilir() {
  return hazir;
}

/** Bellekteki liste (kopya). */
export function sonProjeler() {
  return [...liste];
}

export function ozetBul(kimlik) {
  return liste.find((x) => x.kimlik === kimlik);
}

/**
 * Projeyi listeye yazar ya da günceller.
 *
 * @param {Object} d Proje durumu (kimliği olmalı)
 * @param {Object} [ek]
 * @param {boolean} [ek.acildi]   proje az önce açıldıysa "son açılma" tazelenir
 * @param {string}  [ek.onizleme] küçük önizleme (data: URL); verilmezse eskisi kalır
 * @param {string}  [ek.dosyaAdi] projenin açıldığı/indirildiği dosyanın adı
 * @param {Date}    [ek.simdi]
 */
export async function kaydet(d, ek = {}) {
  const dep = depolar();
  if (!dep || !d?.kimlik || !anlamliMi(d)) return null;
  const simdi = ek.simdi || new Date();
  const onceki = ozetBul(d.kimlik) || {};
  const ozet = ozetCikar(d, {
    ...onceki,
    ...(ek.onizleme !== undefined ? { onizleme: ek.onizleme } : {}),
    ...(ek.dosyaAdi ? { dosyaAdi: ek.dosyaAdi } : {}),
    ...(ek.acildi ? { acilma: simdi.toISOString() } : {}),
  }, simdi);

  await dep.veri.yaz({ kimlik: d.kimlik, durum: JSON.parse(JSON.stringify(d)) });
  await dep.ozet.yaz(ozet);
  liste = [...liste.filter((x) => x.kimlik !== d.kimlik), ozet];
  await budama();
  return ozet;
}

/** Sabitlenmemiş en eski kayıtları EN_FAZLA'nın üstünden atar. */
async function budama() {
  const sabitsiz = liste.filter((x) => !x.sabit).sort((a, b) => b.acilma.localeCompare(a.acilma));
  for (const x of sabitsiz.slice(EN_FAZLA)) await sil(x.kimlik);
}

/** Projenin tam verisini okur (açmak için). */
export async function veriAl(kimlik) {
  const dep = depolar();
  if (!dep) return null;
  const k = await dep.veri.al(kimlik);
  return k?.durum || null;
}

/** Listeden kaldırır. Projenin indirilmiş dosyalarına dokunmaz. */
export async function sil(kimlik) {
  const dep = depolar();
  if (!dep) return;
  await dep.ozet.sil(kimlik);
  await dep.veri.sil(kimlik);
  liste = liste.filter((x) => x.kimlik !== kimlik);
}

export async function sabitle(kimlik, sabit) {
  const dep = depolar();
  const o = ozetBul(kimlik);
  if (!dep || !o) return;
  const yeni = { ...o, sabit: !!sabit };
  await dep.ozet.yaz(yeni);
  liste = liste.map((x) => (x.kimlik === kimlik ? yeni : x));
}

/* ── Sıralama ve biçimleme (saf) ─────────────────────────────────────── */

export const SIRALAMALAR = {
  acilma: 'Son açılan',
  guncelleme: 'Son değişiklik',
  ad: 'Ad',
  olusturma: 'Oluşturma tarihi',
};

/** Sabitlenenler başta; sonra seçilen ölçüte göre. Tarihler yeniden eskiye. */
export function sirala(kayitlar, sira = 'acilma') {
  const anahtar = SIRALAMALAR[sira] ? sira : 'acilma';
  const karsilastir = anahtar === 'ad'
    ? (a, b) => gorunenAd(a).localeCompare(gorunenAd(b), 'tr')
    : (a, b) => String(b[anahtar] || '').localeCompare(String(a[anahtar] || ''));
  return [...kayitlar].sort((a, b) => (b.sabit - a.sabit) || karsilastir(a, b));
}

export function gorunenAd(o) {
  return o.ad || (o.ornek ? 'Örnek proje' : 'Adsız proje');
}

/** Arama metni: ad, kod, konum ve dosya adı. */
export function aramaAnahtari(o) {
  return [gorunenAd(o), o.kod, o.yer, o.dosyaAdi].filter(Boolean).join(' ');
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz',
  'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

/** "4 Aralık 2026 Cuma 09:15" — yerel saatle. */
export function tarihMetni(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const ss = String(t.getHours()).padStart(2, '0');
  const dd = String(t.getMinutes()).padStart(2, '0');
  return `${t.getDate()} ${AYLAR[t.getMonth()]} ${t.getFullYear()} ${GUNLER[t.getDay()]} ${ss}:${dd}`;
}
