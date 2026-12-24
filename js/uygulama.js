/**
 * uygulama.js — Uygulamanın giriş noktası: durum yönetimi, sekme yönlendirme,
 * olay bağlama ve dosya işlemleri.
 */

import { $, $$, sayiOku, yeniId, aramaMetni, katlamayiDegistir, tumunuKatla } from './arayuz/ortak.js';
import { simge } from './arayuz/simgeler.js';
import * as YK from './cekirdek/katmanli-eleman.js';
import { DUVARLAR, DOSEMELER, SIVALAR, bul as malzemeBul } from './veri/malzemeler.js';
import { odaSVG, cepheSVG } from './arayuz/oda-cizimi.js';
import { icindekileriDoldur } from './arayuz/sayfa-numaralari.js';
import { oturumBandiniBaslat, demoMu, oturumAcikMi, ILETISIM_EPOSTA } from './arayuz/oturum-bandi.js';
import { v3ProjeyiDonustur, v3SemasiMi } from './veri/v3-donusturucu.js';
import * as FAV from './veri/favoriler.js';
import * as HAZIR from './veri/hazir-gorseller.js';
import * as SP from './veri/son-projeler.js';
import * as AKU from './veri/aku-bicimi.js';
import * as RD from './veri/rapor-dogrulama.js';
import * as DK from './veri/dosya-kaydi.js';
import * as PK from './veri/proje-kopyasi.js';
import { programSurumu } from './veri/lisans.js';
import { favoriTaslaginiAyarla, favoriTaslaginiOku, favoriTaslaginiTemizle } from './arayuz/katman-editor.js';
import * as D from './durum.js';
import { projeyiHesapla } from './hesap.js';
import * as sekmeBaslangic from './arayuz/sekme-baslangic.js';
import * as sekmePanel from './arayuz/sekme-panel.js';
import * as sekmePlan from './arayuz/sekme-plan.js';
import * as PD from './veri/plan-deposu.js';
import { DxfHatasi } from './cekirdek/dxf-oku.js';
import * as sekmeProje from './arayuz/sekme-proje.js';
import * as sekmeOnBolum from './arayuz/sekme-onbolum.js';
import * as sekmeAyirici from './arayuz/sekme-ayirici.js';
import * as sekmeDarbe from './arayuz/sekme-darbe.js';
import * as sekmeCephe from './arayuz/sekme-cephe.js';
import * as sekmeReverberasyon from './arayuz/sekme-reverberasyon.js';
import * as sekmeKutuphane from './arayuz/sekme-kutuphane.js';
import * as sekmeYonetmelik from './arayuz/sekme-yonetmelik.js';
import * as sekmeRapor from './arayuz/sekme-rapor.js';
import {
  EK2_TABLO_2_1, EK3_TABLO_3_1, EK3_TABLO_3_2, EK3_TABLO_3_3,
  EK3_TABLO_3_4, EK3_TABLO_3_5,
  EK4_TABLO_4_1, EK6_TABLO_6_1, veriPaketi, SURUM,
} from './veri/yonetmelik.js';

const YONETMELIK_DEPO = 'sagg-akustik-yonetmelik-v1';
const YONETMELIK_TABLOLARI = {
  EK2_TABLO_2_1, EK3_TABLO_3_1, EK3_TABLO_3_2, EK3_TABLO_3_3,
  EK3_TABLO_3_4, EK3_TABLO_3_5,
  EK4_TABLO_4_1, EK6_TABLO_6_1,
};

// Kayıtlı bir çalışma varsa ondan devam edilir; yoksa panel boş bir projeyle
// açılır. Örnek proje yalnızca üst çubuktaki "Örnek proje" düğmesiyle yüklenir.
// Yeni açılan boş projeye, hazır kitaplık yüklendiğinde uzman belgesi ve
// nokta detaylar eklenir (bkz. Başlangıç).
let durum = D.yukle();
const yeniProjeyleAcildi = !durum;
durum ||= D.bosProje();
SP.kimlikAta(durum);
// Uygulama, AutoCAD'deki gibi son projelerin listelendiği başlangıç
// ekranıyla açılır; açık proje orada "Açık" kartı olarak görünür.
let etkinSekme = 'baslangic';

const TEMA_DEPO = 'sagg-akustik-tema';

/**
 * Kenar çubuğu menüsü. `sayim`, o bölümdeki bileşen sayısını verir;
 * `eksik` ise gereksinimi sağlamayan bileşen sayısını verir.
 */
const SEKMELER = [
  { grup: 'Genel', id: 'baslangic', ad: 'Başlangıç',
    baslik: 'Başlangıç', yol: 'Son projeler · yeni proje · proje aç' },
  { id: 'panel',   ad: 'Panel',              simge: '▤',
    baslik: 'Panel', yol: 'Akustik performans genel görünümü' },
  { id: 'proje',   ad: 'Proje künyesi',      simge: '▣',
    baslik: 'Proje künyesi', yol: 'Künye, hedef sınıf ve hesap ayarları' },
  { id: 'onbolum', ad: 'Rapor ön bölümü', simge: '▧',
    baslik: 'Rapor ön bölümü', yol: 'Giriş, çevresel gürültü, anahtar paftalar ve sonuç',
    sayim: (d) => (d.onbolum?.gorseller || []).length },

  { grup: 'Hesaplar', id: 'plan', ad: 'Mimari plan',
    baslik: 'Mimari plan', yol: 'DXF çizimi · mahal tespiti · ID / DD / DOS etiketleri',
    sayim: (d) => (d.plan?.etiketler || []).length },
  { id: 'ayirici', ad: 'Ayırıcı elemanlar', simge: '▥',
    baslik: 'Ayırıcı elemanlarda hava doğuşlu ses yalıtımı', yol: 'TS EN 12354-1 · DnT,A · EK-3 Tablo 3.2',
    sayim: (d) => d.ayiricilar.length, eksik: (s) => s.ayiricilar.filter((x) => x.degerlendirme && !x.degerlendirme.uygun).length },
  { id: 'darbe',   ad: 'Darbe sesi',         simge: '▤',
    baslik: 'Döşemelerde darbe sesi yalıtımı', yol: "TS EN 12354-2 · L'nT,w · EK-3 Tablo 3.3",
    sayim: (d) => d.darbeler.length, eksik: (s) => s.darbeler.filter((x) => x.degerlendirme && !x.degerlendirme.uygun).length },
  { id: 'cephe',   ad: 'Cephe',              simge: '▦',
    baslik: 'Cephede (dış yapı elemanı) ses yalıtımı', yol: 'TS EN 12354-3 · DnT,A,tr · EK-3 Tablo 3.1',
    sayim: (d) => d.cepheler.length, eksik: (s) => s.cepheler.filter((x) => x.degerlendirme && !x.degerlendirme.uygun).length },
  { id: 'reverberasyon', ad: 'Reverberasyon', simge: '◍',
    baslik: 'Reverberasyon (çınlama) süresi', yol: 'Sabine bağıntısı · EK-6 Tablo 6.1',
    sayim: (d) => d.hacimler.length, eksik: (s) => s.hacimler.filter((x) => x.degerlendirme && !x.degerlendirme.uygun).length },

  { grup: 'Başvuru', id: 'kutuphane', ad: 'Malzeme kütüphanesi',
    baslik: 'Malzeme kütüphanesi', yol: 'Yapı elemanları, yalıtım ürünleri ve yüzey kaplamaları' },
  { id: 'yonetmelik', ad: 'Yönetmelik verileri', simge: '⚖',
    baslik: 'Yönetmelik verileri', yol: 'EK-2 – EK-6 sınır değerleri · düzenlenebilir' },
  { id: 'rapor',   ad: 'Akustik rapor',      simge: '🖹',
    baslik: 'Akustik rapor', yol: 'Yazdırılabilir özet çıktı' },
];

/* ── Durum yolu okuma / yazma ───────────────────────────────────────── */

function yolAyarla(nesne, yol, deger) {
  const parcalar = yol.split('.');
  let hedef = nesne;
  for (const p of parcalar.slice(0, -1)) {
    if (hedef == null) return;
    hedef = hedef[p];
  }
  if (hedef != null) hedef[parcalar[parcalar.length - 1]] = deger;
}

/** Nokta ayraçlı bir yoldaki nesneyi okur (bulunamazsa undefined). */
function yolDegerAl(nesne, yol) {
  return yol.split('.').reduce((h, p) => (h == null ? h : h[p]), nesne);
}

function degerCoz(el) {
  const tur = el.dataset.tur;
  if (tur === 'sayi') return sayiOku(el.value, 0);
  if (tur === 'bool') return el.checked;
  if (tur === 'sayiVeyaNull') {
    return el.value.trim() === '' ? null : sayiOku(el.value, null);
  }
  return el.value;
}

/**
 * Binanın resmini okur ve proje verisine data: URL olarak gömer.
 *
 * Resim proje JSON'unun içinde taşınır (harici dosya bağımlılığı olmaz).
 * localStorage kotasını doldurmamak için 2 MB üstü dosyalar reddedilir.
 */
const BINA_RESMI_SINIRI = 2 * 1024 * 1024;

function binaResminiOku(dosya) {
  if (!dosya.type.startsWith('image/')) {
    alert('Lütfen bir resim dosyası seçin.');
    return;
  }
  if (dosya.size > BINA_RESMI_SINIRI) {
    alert(`Resim çok büyük (${(dosya.size / 1024 / 1024).toFixed(1)} MB). En çok 2 MB olmalı.`);
    return;
  }
  const okuyucu = new FileReader();
  okuyucu.onload = () => {
    durum.proje.binaResmi = String(okuyucu.result || '');
    ciz();
  };
  okuyucu.onerror = () => alert('Resim okunamadı.');
  okuyucu.readAsDataURL(dosya);
}

/* ── Rapor ön bölümü: görseller ─────────────────────────────────────── */

/**
 * Kat planı / kesit / detay görselini okur ve ön bölüm kaydına gömer.
 *
 * Çizimler binanın resminden büyük olduğundan sınır daha yüksek tutulur;
 * yine de localStorage kotasını (tipik 5 MB) tek çizimle doldurmamak için
 * bir üst sınır gerekir.
 */
const GORSEL_SINIRI = 4 * 1024 * 1024;

function gorseliOku(id, dosya) {
  if (!dosya.type.startsWith('image/')) {
    alert('Lütfen bir resim dosyası seçin (PNG, JPG veya SVG).');
    return;
  }
  if (dosya.size > GORSEL_SINIRI) {
    alert(`Görsel çok büyük (${(dosya.size / 1024 / 1024).toFixed(1)} MB). En çok 4 MB olmalı.`);
    return;
  }
  const kayit = (durum.onbolum?.gorseller || []).find((g) => g.id === id);
  if (!kayit) return;
  const okuyucu = new FileReader();
  okuyucu.onload = () => {
    kayit.veri = String(okuyucu.result || '');
    ciz();
  };
  okuyucu.onerror = () => alert('Görsel okunamadı.');
  okuyucu.readAsDataURL(dosya);
}

/**
 * Bir görseli kendi bölümü içinde yukarı/aşağı taşır.
 *
 * Şekil numaraları listedeki sıraya göre verildiğinden, taşıma yalnızca
 * aynı türdeki görseller arasında anlamlıdır: bir kat planını nokta
 * detayların arasına sokmak numaralandırmayı bozardı.
 */
function gorseliTasi(id, yon) {
  const liste = durum.onbolum?.gorseller || [];
  const g = liste.find((x) => x.id === id);
  if (!g) return;
  const ayniTur = liste.filter((x) => x.tur === g.tur);
  const yer = ayniTur.indexOf(g);
  const hedef = ayniTur[yer + yon];
  if (!hedef) return;
  const a = liste.indexOf(g), b = liste.indexOf(hedef);
  [liste[a], liste[b]] = [liste[b], liste[a]];
}

/* ── Yönetmelik verisi düzenleme ve kalıcılık ───────────────────────── */

function yonetmelikDegistir(el) {
  const tabloAdi = el.dataset.yonetmelik;
  const tablo = YONETMELIK_TABLOLARI[tabloAdi];
  if (!tablo) return;
  const anahtar = el.dataset.anahtar;
  const altAnahtar = el.dataset.altAnahtar;
  const sinif = el.dataset.sinif;
  const alanAdi = el.dataset.alan;

  if (tabloAdi === 'EK2_TABLO_2_1') {
    tablo.mekanlar[Number(anahtar)][alanAdi] = el.value;
  } else if (tabloAdi === 'EK5_REVERBERASYON' || tabloAdi === 'EK6_TABLO_6_1') {
    const v = el.value.trim() === '' ? null : sayiOku(el.value, null);
    tablo.mekanlar[Number(anahtar)][alanAdi] = v;
  } else if (anahtar === 'indirim') {
    // EK-3 Tablo 3.1 sabit matris değil, Lgag'dan çıkarılan indirimdir.
    tablo.indirim[altAnahtar][sinif] = sayiOku(el.value, null);
  } else if (altAnahtar) {
    tablo.degerler[anahtar][altAnahtar][sinif] = sayiOku(el.value, null);
  } else {
    tablo.degerler[anahtar][sinif] = sayiOku(el.value, null);
  }
  yonetmeligiKaydet();
}

function yonetmeligiKaydet() {
  try {
    const paket = {};
    for (const [ad, t] of Object.entries(YONETMELIK_TABLOLARI)) {
      paket[ad] = t.indirim ? { indirim: t.indirim }
                : t.degerler ? { degerler: t.degerler }
                : { mekanlar: t.mekanlar };
    }
    localStorage.setItem(YONETMELIK_DEPO, JSON.stringify(paket));
  } catch { /* yoksay */ }
}

function yonetmeligiYukle() {
  try {
    const ham = localStorage.getItem(YONETMELIK_DEPO);
    if (!ham) return;
    yonetmeligiUygula(JSON.parse(ham));
  } catch { /* yoksay */ }
}

function yonetmeligiUygula(paket) {
  for (const [ad, veri] of Object.entries(paket || {})) {
    const t = YONETMELIK_TABLOLARI[ad];
    if (!t || !veri) continue;
    if (veri.degerler && t.degerler) Object.assign(t.degerler, veri.degerler);
    if (veri.indirim && t.indirim) Object.assign(t.indirim, veri.indirim);
    if (veri.mekanlar && t.mekanlar) {
      veri.mekanlar.forEach((m, i) => { if (t.mekanlar[i]) Object.assign(t.mekanlar[i], m); });
    }
  }
}

/* ── Eylemler ───────────────────────────────────────────────────────── */

const EYLEMLER = {
  'ekle-ayirici': () => durum.ayiricilar.push(D.yeniAyirici()),
  'sil-ayirici': (i) => durum.ayiricilar.splice(i, 1),
  // Kopyalar listenin SONUNA eklenir, kaynağın hemen ardına değil: sıralamayı
  // kullanıcı belirlesin. Araya girmek, uzun listelerde kartların yerini
  // kaydırıp kullanıcının o an baktığı yeri kaybettiriyordu.
  'kopyala-ayirici': (i) => {
    const k = yapiKopyala(durum.ayiricilar[i]);
    k.ad += ' (kopya)';
    durum.ayiricilar.push(k);
  },
  'ekle-yan': (i) => durum.ayiricilar[i].yanElemanlar.push({
    id: yeniId('y'), ad: 'Yeni yan eleman', elemanId: 'ddt-190', sivaId: 'alci-15',
    sivaliYuzSayisi: 2, RwBeyan: null, yogunlukBeyan: null, lf: 3, birlesim: 'T',
    giydirmeId: 'yok', dolguId: null, esnekBaglanti: false, katmanlar: [],
    // geometriRolu kasıtlı olarak atanmaz: kullanıcının eklediği yan elemanlar
    // geometri modunda bile manuel lf kullanır (bkz. ayiriciHesapla).
  }),
  'sil-yan': (i, j) => durum.ayiricilar[i].yanElemanlar.splice(j, 1),

  'ekle-darbe': () => durum.darbeler.push(D.yeniDarbe()),
  'sil-darbe': (i) => durum.darbeler.splice(i, 1),
  'kopyala-darbe': (i) => {
    const k = yapiKopyala(durum.darbeler[i]); k.ad += ' (kopya)';
    durum.darbeler.push(k);
  },

  'ekle-cephe': () => durum.cepheler.push(D.yeniCephe()),
  'sil-cephe': (i) => durum.cepheler.splice(i, 1),
  'kopyala-cephe': (i) => {
    const k = yapiKopyala(durum.cepheler[i]); k.ad += ' (kopya)';
    durum.cepheler.push(k);
  },
  'ekle-cephe-eleman': (i) => durum.cepheler[i].elemanlar.push({
    id: yeniId('e'), ad: 'Yeni eleman', tur: 'duvar', duvarNo: 1, elemanId: 'tugla-d190',
    sivaId: 'cimento-20', sivaliYuzSayisi: 2, RwBeyan: null, yogunlukBeyan: null,
    S: 5, en: 1.2, boy: 1.4, katmanlar: [],
  }),
  'sil-cephe-eleman': (i, j) => durum.cepheler[i].elemanlar.splice(j, 1),
  'ekle-kucuk': (i) => durum.cepheler[i].kucukElemanlar.push({
    id: yeniId('k'), elemanId: 'menfez-akustik', adet: 1, DnewBeyan: null,
  }),
  'sil-kucuk': (i, j) => durum.cepheler[i].kucukElemanlar.splice(j, 1),

  'ekle-hacim': () => durum.hacimler.push(D.yeniHacim()),
  'sil-hacim': (i) => durum.hacimler.splice(i, 1),
  'kopyala-hacim': (i) => {
    const k = yapiKopyala(durum.hacimler[i]); k.ad += ' (kopya)';
    durum.hacimler.push(k);
  },
  'ekle-yuzey': (i) => durum.hacimler[i].yuzeyler.push({ id: yeniId('s'), sogurucuId: 'siva', alan: 10 }),
  'sil-yuzey': (i, j) => durum.hacimler[i].yuzeyler.splice(j, 1),
  'ekle-nesne': (i) => durum.hacimler[i].nesneler.push({ id: yeniId('n'), nesneId: 'kisi-koltuk', adet: 1 }),
  'sil-nesne': (i, j) => durum.hacimler[i].nesneler.splice(j, 1),
};

/**
 * Katman listesi ve geometri modu için yol tabanlı eylemler.
 *
 * Bu eylemler (i,j) indeksleriyle değil, durum içindeki bir nesneyi
 * doğrudan gösteren `data-yol-tabani` yolu ile çalışır — çünkü katman
 * düzenleyici; ayırıcı ana eleman, her yan eleman, döşeme ve cephe duvar
 * elemanı gibi çok farklı derinliklerde yeniden kullanılır.
 *
 * @param {HTMLElement} dugme
 * @returns {boolean} eylem işlendiyse true
 */
function yolTabaniEylemiUygula(dugme) {
  const yolTabani = dugme.dataset.yolTabani;
  if (!yolTabani) return false;
  const eylem = dugme.dataset.eylem;
  const nesne = yolDegerAl(durum, yolTabani);
  if (!nesne) return false;

  if (eylem === 'katmanli-moda-gec') {
    if (!nesne.katmanlar) nesne.katmanlar = [];
    if (nesne.katmanlar.length === 0) {
      // Mevcut basit seçimi, serbest alanlı başlangıç katmanlarına çevirir.
      const TUM = [...DUVARLAR, ...DOSEMELER];
      const eleman = malzemeBul(TUM, nesne.elemanId || nesne.dosemeId);
      const siva = malzemeBul(SIVALAR, nesne.sivaId);
      // Sıva kayıtları yalnızca alan kütlesi taşır; kalınlık, adındaki
      // "X mm" ibaresinden çözülür (ör. "Alçı sıva, 15 mm").
      const sivaKalinlik = Number(siva?.ad.match(/(\d+(?:[.,]\d+)?)\s*mm/)?.[1]?.replace(',', '.')) || 15;
      const sivaYogunluk = siva && siva.mAlan > 0 ? Math.round(siva.mAlan / (sivaKalinlik / 1000)) : 1000;
      const sivaAdi = siva?.ad.replace(/,?\s*\d+(?:[.,]\d+)?\s*mm/, '').trim() || 'Sıva';

      const sivaKatmani = () => ({ tur: 'siva', ad: sivaAdi, kalinlik: sivaKalinlik, yogunluk: sivaYogunluk });
      const baslangic = [];
      for (let n = 0; n < (nesne.sivaliYuzSayisi || 0); n++) baslangic.push(sivaKatmani());

      const ortaMasif = eleman ? {
        tur: 'masif', ad: eleman.ad,
        kalinlik: eleman.kalinlik ?? 150,
        yogunluk: Number.isFinite(nesne.yogunlukBeyan) ? nesne.yogunlukBeyan : (eleman.yogunluk ?? 400),
      } : YK.yeniKatman('masif');

      // Sıvalar iki yüzdeyse taşıyıcının iki tarafına yerleştir.
      nesne.katmanlar = baslangic.length >= 2
        ? [baslangic[0], ortaMasif, ...baslangic.slice(1)]
        : [ortaMasif, ...baslangic];
    }
    return true;
  }

  if (eylem === 'basit-moda-don') {
    nesne.katmanlar = [];
    return true;
  }

  if (eylem === 'favori-ekle') {
    // Ad ve kategori projeye yazılmaz; katman düzenleyicinin taslağında
    // tutulur (bkz. katman-editor.js) ve çizimler arasında korunur.
    const taslak = favoriTaslaginiOku(yolTabani);
    // Kategori taslakta yoksa, çubuğun gösterdiği ön seçim kullanılır —
    // kullanıcı listeye hiç dokunmadıysa ekranda görünen değer geçerlidir.
    const kategori = taslak.kategori || dugme.dataset.favoriKategori;
    const sonuc = FAV.favoriEkle(taslak.ad, kategori, nesne.katmanlar || []);
    if (!sonuc.ok) { alert(sonuc.hata); return false; }
    favoriTaslaginiTemizle(yolTabani);
    return true;
  }

  if (eylem === 'katman-ekle') {
    if (!nesne.katmanlar) nesne.katmanlar = [];
    nesne.katmanlar.push(YK.yeniKatman(dugme.dataset.tur || 'masif'));
    return true;
  }

  const katmanIdx = Number(dugme.dataset.katmanIdx);
  if (eylem === 'katman-sil') {
    nesne.katmanlar?.splice(katmanIdx, 1);
    return true;
  }
  if (eylem === 'katman-yukari' && katmanIdx > 0) {
    const dizi = nesne.katmanlar;
    [dizi[katmanIdx - 1], dizi[katmanIdx]] = [dizi[katmanIdx], dizi[katmanIdx - 1]];
    return true;
  }
  if (eylem === 'katman-asagi' && nesne.katmanlar && katmanIdx < nesne.katmanlar.length - 1) {
    const dizi = nesne.katmanlar;
    [dizi[katmanIdx], dizi[katmanIdx + 1]] = [dizi[katmanIdx + 1], dizi[katmanIdx]];
    return true;
  }

  // Geometri kipi değişimleri. Darbe kaydında kipler arası ölçü taşıma
  // kuralı durum.js'te (darbeKipiDegistir) — orada sınanabiliyor.
  if (eylem === 'geometri-moda-gec' || eylem === 'hacim-moda-don' || eylem === 'iki-oda-moda-gec') {
    if (!nesne.geometri) nesne.geometri = { mod: 'hacim', L: 6, W: 3, H: 2.62 };
    const kip = eylem === 'geometri-moda-gec' ? 'olculer'
      : eylem === 'iki-oda-moda-gec' ? 'iki-oda' : 'hacim';
    D.darbeKipiDegistir(nesne.geometri, kip);
    return true;
  }

  return false;
}

function yapiKopyala(nesne) {
  const k = JSON.parse(JSON.stringify(nesne));
  const yenile = (o) => {
    if (Array.isArray(o)) return o.forEach(yenile);
    if (o && typeof o === 'object') {
      if ('id' in o) o.id = yeniId('k');
      Object.values(o).forEach(yenile);
    }
  };
  yenile(k);
  return k;
}

/* ── Dosya işlemleri ────────────────────────────────────────────────── */

function indir(veri, dosyaAdi) {
  bloguIndir(new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' }), dosyaAdi);
}

function bloguIndir(blob, dosyaAdi) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = dosyaAdi;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function dosyaOku(dosya, geriCagri) {
  const okuyucu = new FileReader();
  okuyucu.onload = () => {
    try { geriCagri(JSON.parse(okuyucu.result)); }
    catch { alert('Dosya okunamadı: geçerli bir JSON değil.'); }
  };
  okuyucu.readAsText(dosya);
}

/* ── Son projeler (başlangıç ekranı) ────────────────────────────────── */

const BASLANGIC_DEPO = 'sagg-akustik-baslangic';

function baslangicTercihi() {
  try { return JSON.parse(localStorage.getItem(BASLANGIC_DEPO)) || {}; } catch { return {}; }
}

function baslangicTercihiAyarla(degisiklik) {
  const t = { ...baslangicTercihi(), ...degisiklik };
  try { localStorage.setItem(BASLANGIC_DEPO, JSON.stringify(t)); } catch { /* yoksay */ }
}

/**
 * Açık proje, son değişiklikten 1,5 sn sonra son projeler listesine yazılır.
 * Liste başlangıç ekranında kart olarak görünür.
 */
let sonProjeZamani = null;
function sonProjeyiZamanla() {
  clearTimeout(sonProjeZamani);
  sonProjeZamani = setTimeout(() => sonProjeyiKaydet(), 1500);
}

// Son yazılan içerik: sekme değiştirmek gibi içeriği değiştirmeyen çizimler
// "son değişiklik" tarihini tazelemesin diye aynı içerik yeniden yazılmaz.
const sonYazilan = { kimlik: '', json: '' };

async function sonProjeyiKaydet(ek = {}, d = durum) {
  clearTimeout(sonProjeZamani);
  SP.kimlikAta(d);
  const json = JSON.stringify(d);
  if (d === durum) kayitDurumunuGoster(json);
  if (!SP.kullanilabilir()) return null;
  const ayni = sonYazilan.kimlik === d.kimlik && sonYazilan.json === json && SP.ozetBul(d.kimlik);
  if (ayni && !ek.acildi && !ek.dosyaAdi) return null;
  try {
    const sonuc = await SP.kaydet(d, { ...ek, onizleme: await onizlemeUret(d) });
    if (sonuc) Object.assign(sonYazilan, { kimlik: d.kimlik, json });
    return sonuc;
  } catch {
    return null;   // depo dolu/kapalı: liste güncellenmez, çalışma etkilenmez
  }
}

/**
 * Kart önizlemesi: binanın resmi, yoksa ilk vaziyet planı / kat planı /
 * kesit, yoksa herhangi bir ön bölüm görseli. Liste hafif kalsın diye en çok
 * 400 px genişliğe küçültülür; aynı kaynak için yeniden üretilmez.
 */
const onizlemeOnbellegi = { kaynak: '', sonuc: '' };
async function onizlemeUret(d) {
  const gorseller = (d.onbolum?.gorseller || []).filter((g) => g.veri);
  const kaynak = d.proje?.binaResmi
    || ['vaziyet', 'katPlani', 'kesit'].map((t) => gorseller.find((g) => g.tur === t)?.veri).find(Boolean)
    || gorseller[0]?.veri || '';
  if (!kaynak) return '';
  if (kaynak === onizlemeOnbellegi.kaynak) return onizlemeOnbellegi.sonuc;
  const sonuc = await new Promise((coz) => {
    const img = new Image();
    img.onload = () => {
      const oran = Math.min(1, 400 / (img.naturalWidth || 400));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || 400) * oran));
      c.height = Math.max(1, Math.round((img.naturalHeight || 300) * oran));
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      try { coz(c.toDataURL('image/jpeg', 0.8)); } catch { coz(''); }
    };
    img.onerror = () => coz('');
    img.src = kaynak;
  });
  Object.assign(onizlemeOnbellegi, { kaynak, sonuc });
  return sonuc;
}

/* ── Mimari plan çizimi ─────────────────────────────────────────────── */

/** Plan sekmesinin uygulamadan istedikleri. */
const PLAN_API = {
  ciz: () => ciz(),
  sekmeyeGit: (id) => sekmeyeGit(id),
  cizimSil: () => { PD.cizimSil(durum.kimlik); },
};

/** Açık projenin plan çizimini depodan okuyup plan sekmesine verir. */
async function planCiziminiYukle() {
  const kimlik = durum.kimlik;
  const cizim = durum.plan ? await PD.cizimAl(kimlik) : null;
  if (kimlik !== durum.kimlik) return;        // bu arada başka projeye geçildi
  sekmePlan.cizimAyarla(cizim);
  if (etkinSekme === 'plan') ciz();
}

/** Seçilen DXF dosyasını açık projenin planı yapar. */
async function dxfYukle(dosya) {
  if (durum.plan?.etiketler?.length && !confirm(
    'Yeni bir çizim yüklenirse plandaki etiketler silinir (açılmış hesap kayıtları kalır). Devam edilsin mi?')) return;
  try {
    const cizim = sekmePlan.dosyaYukle(durum, await dosya.arrayBuffer(), dosya.name);
    SP.kimlikAta(durum);
    await PD.cizimYaz(durum.kimlik, cizim);
    ciz();
  } catch (h) {
    alert(h instanceof DxfHatasi ? h.message : `DXF dosyası okunamadı.\n\n${h?.message || h}`);
  }
}

/** Açık projeyi kaydedip başka bir projeye geçer. */
async function projeyeGec(yeni, { sekme = 'panel', ek = {}, planCizim = null } = {}) {
  await sonProjeyiKaydet();
  durum = yeni;
  SP.kimlikAta(durum);
  sekmePlan.cizimAyarla(null);
  if (planCizim && durum.plan) await PD.cizimYaz(durum.kimlik, planCizim);
  planCiziminiYukle();
  etkinSekme = sekme;
  ciz();
  window.scrollTo({ top: 0 });
  await sonProjeyiKaydet({ acildi: true, ...ek });
  if (etkinSekme === 'baslangic') ciz();
}

async function sonProjeyiAc(kimlik) {
  if (kimlik === durum.kimlik) { sekmeyeGit('panel'); return; }
  const veri = await SP.veriAl(kimlik).catch(() => null);
  if (!veri?.proje) { alert('Bu proje artık bulunamıyor; listeden kaldırılabilir.'); return; }
  await projeyeGec(D.normallestir(veri));
}

function projeDosyaAdi(d) {
  return AKU.dosyaAdi(d.proje?.ad);
}

/** Projenin .aku baytları (yönetmelik veri paketi ve plan çizimiyle). */
async function akuBaytlari(d, dosyaAdi) {
  // Plan çizimi proje verisinin dışında durur; dosyaya burada eklenir.
  const planCizim = d.plan ? await PD.cizimAl(d.kimlik) : null;
  return AKU.akuYaz(
    { ...d, yonetmelik: veriPaketiOzet(), ...(planCizim ? { planCizim } : {}) },
    { uygulamaSurumu: programSurumu(), dosyaAdi });
}

/* Açık projenin dosyadaki son hâli: "kaydedilmemiş değişiklik" uyarısı için. */
const dosyadaki = { kimlik: '', json: '', metin: '' };

function dosyadakiniAyarla(json, metin) {
  Object.assign(dosyadaki, { kimlik: durum.kimlik, json, metin });
  kayitDurumunuGoster(json);
}

function kayitDurumunuGoster(json) {
  const el = $('#kayit-durumu');
  if (!el) return;
  const bizim = dosyadaki.kimlik === durum.kimlik;
  const degisti = bizim && dosyadaki.json !== json;
  el.textContent = !bizim ? '' : degisti ? 'Kaydedilmedi' : dosyadaki.metin;
  el.classList.toggle('bekliyor', degisti);
}

/**
 * Projeyi .aku dosyasına yazar. Proje daha önce kaydedildiyse ya da dosyadan
 * açıldıysa aynı dosyanın üzerine; değilse (ya da `yerSor` ise) yer sorulur.
 * @returns {Promise<string|null>} dosya adı; vazgeçildiyse null
 */
let kayitSuruyor = false;
async function dosyayaKaydet(d, { yerSor = false } = {}) {
  if (kayitSuruyor) return null;
  kayitSuruyor = true;
  try {
    SP.kimlikAta(d);
    let json = '';
    const sonuc = await DK.kaydet({
      kimlik: d.kimlik,
      onerilen: projeDosyaAdi(d),
      yerSor,
      uret: (ad) => { json = JSON.stringify(d); return akuBaytlari(d, ad); },
      indir: bloguIndir,
      degismisOnayi: (ad) => confirm(`"${ad}" son kayıttan sonra başka bir yerde değiştirilmiş. `
        + 'Üzerine yazılırsa oradaki değişiklikler kaybolur.\n\nÜzerine yazılsın mı?'),
    });
    if (!sonuc) return null;
    if (d.kimlik === durum.kimlik) {
      const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      dosyadakiniAyarla(json, `${sonuc.yontem === 'dosya' ? 'Kaydedildi' : 'İndirildi'} ${saat}`);
      $('#kayit-durumu').title = sonuc.ad;
      kayitDurumunuGoster(JSON.stringify(durum));
      await sonProjeyiKaydet({ dosyaAdi: sonuc.ad });
    }
    return sonuc.ad;
  } catch (h) {
    alert(`Proje dosyaya kaydedilemedi.\n\n${h?.message || h}\n\nÇalışmanız bu cihazdaki `
      + '"Son projeler" listesinde duruyor; "Projeyi indir" ile başka bir yere kaydedebilirsiniz.');
    return null;
  } finally {
    kayitSuruyor = false;
  }
}

/** Kaydet düğmesi, Ctrl/Cmd+S ve masaüstü menüsü. */
function acikProjeyiKaydet() {
  if (document.querySelector('dialog[open]')) return;
  // Yazılmakta olan alan, değeri ancak odaktan çıkınca projeye işler.
  const alan = document.activeElement;
  if (alan?.matches?.('input, textarea, select')) { alan.blur(); alan.focus({ preventScroll: true }); }
  dosyayaKaydet(durum);
}

/**
 * Bir proje dosyasını açar: .aku (yeni biçim), eski .json ya da
 * "Katmanlı Model v3" JSON'u. Dosya seçme penceresi ve masaüstünde
 * dosyaya çift tıklama aynı yoldan geçer.
 */
/** @param {Object} [kaynak] Dosyanın kendisi: { dosya } | { yol } | { tutamac, dosya } */
async function projeDosyasiniAc(baytlar, dosyaAdi, kaynak = {}) {
  let veri;
  let zarf;
  try {
    ({ proje: veri, zarf } = await AKU.akuOku(baytlar));
  } catch (h) {
    alert(h instanceof AKU.AkuHatasi ? h.message : 'Dosya okunamadı.');
    return;
  }
  const ek = { dosyaAdi };
  if (v3SemasiMi(veri)) {
    await projeyeGec(v3ProjeyiDonustur(veri), { sekme: 'ayirici', ek });
    alert('"Katmanlı Model v3" formatındaki dosya içe aktarıldı. Ayırıcı elemanlar sekmesinden düzenleyebilirsiniz.');
    return;
  }
  if (!veri?.proje) { alert('Bu dosya tanınan bir SAGG akustik proje biçiminde değil.'); return; }
  if (veri.yonetmelik) yonetmeligiUygula(veri.yonetmelik);
  delete veri.yonetmelik;
  const planCizim = veri.planCizim || null;
  delete veri.planCizim;
  let proje = D.cepheleriNormallestir(veri);

  // Raporu alınmış ya da dosyası yeniden adlandırılmış bir proje: aynı proje mi
  // sürdürülüyor, yoksa ondan yeni bir proje mi türetiliyor? Sorulmazsa kopya,
  // kaynağın kartının üzerine yazar ve onun QR kodunu taşırdı.
  const yeniAd = PK.yeniDosyaAdi(proje, dosyaAdi, zarf?.dosyaAdi);
  let kopya = false;
  if (proje.kimlik !== SP.ORNEK_KIMLIK && (PK.raporuAlinmis(proje) || (yeniAd && proje.kimlik))) {
    const secim = await kopyaPenceresi({
      baslik: 'Proje nasıl açılsın?',
      aciklama: PK.raporuAlinmis(proje)
        ? `"${proje.proje.ad || 'Adsız proje'}" projesinin raporu daha önce alınmış (QR kodu ${proje.dogrulama.kod}).`
        : `Bu dosya "${proje.proje.ad || 'Adsız proje'}" projesinin yeniden adlandırılmış kopyası.`,
      ad: yeniAd || kopyaAdi(proje),
      kod: proje.proje.kod,
      ayniDugme: 'Aynı projeyi aç',
      onayDugme: 'Yeni proje olarak aç',
    });
    if (!secim) return;
    if (secim !== 'ayni') { proje = PK.projeKopyasi(proje, secim); kopya = true; }
  }
  await projeyeGec(proje, { ek, planCizim });
  // Kaydet açılan dosyanın üzerine yazar. Türetilen yeni proje bağlanmaz:
  // ilk Kaydet yer sorar, kaynak dosya yanlışlıkla değişmez.
  if (!kopya && /\.aku$/i.test(dosyaAdi)) {
    await DK.bagla(durum.kimlik, kaynak);
    dosyadakiniAyarla(JSON.stringify(durum), '');
  } else if (!kopya) await DK.coz(durum.kimlik);
}

function kopyaAdi(d) {
  return `${String(d.proje?.ad || '').trim() || 'Adsız proje'} - kopya`;
}

/**
 * Yeni projenin adını ve rapor kodunu sorar (Electron'da prompt() yoktur).
 * @returns {Promise<null|'ayni'|{ad:string, kod:string}>} null: vazgeçildi
 */
function kopyaPenceresi({ baslik, aciklama, ad, kod, ayniDugme = '', onayDugme }) {
  return new Promise((coz) => {
    const p = document.createElement('dialog');
    p.className = 'giris-penceresi kopya-penceresi';
    p.innerHTML = `
      <form method="dialog">
        <h3></h3>
        <p class="kopya-aciklama"></p>
        <p>Yeni proje bütün hesapları ve çizimleri alır; <b>kendi QR kodu</b> olur ve rapor tarihi
           bugüne çekilir. Kaynak proje ve onaylı raporu değişmez.</p>
        <label>Yeni proje adı<input name="ad" type="text" required autocomplete="off"></label>
        <label>Rapor kodu<input name="kod" type="text" autocomplete="off"></label>
        <div class="giris-dugmeler">
          <button type="button" class="dugme acik" value="iptal">Vazgeç</button>
          ${ayniDugme ? '<button type="button" class="dugme acik" value="ayni"></button>' : ''}
          <button type="submit" class="dugme"></button>
        </div>
      </form>`;
    p.querySelector('h3').textContent = baslik;
    p.querySelector('.kopya-aciklama').textContent = aciklama;
    p.querySelector('[type="submit"]').textContent = onayDugme;
    const form = p.querySelector('form');
    form.elements.ad.value = ad || '';
    form.elements.kod.value = kod || '';
    document.body.appendChild(p);
    const kapat = (sonuc) => { p.close(); p.remove(); coz(sonuc); };
    p.querySelector('[value="iptal"]').addEventListener('click', () => kapat(null));
    p.addEventListener('cancel', (e) => { e.preventDefault(); kapat(null); });
    const ayni = p.querySelector('[value="ayni"]');
    if (ayni) {
      ayni.textContent = ayniDugme;
      ayni.addEventListener('click', () => kapat('ayni'));
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const yeni = { ad: form.elements.ad.value.trim(), kod: form.elements.kod.value.trim() };
      if (yeni.ad) kapat(yeni); else form.elements.ad.focus();
    });
    p.showModal();
    form.elements.ad.select();
  });
}

/**
 * Farklı kaydet: projeden yeni ad ve yeni QR koduyla bir proje türetir, ona
 * geçer ve .aku dosyasını indirir. Kaynak "Son projeler"de olduğu gibi kalır.
 */
async function farkliKaydet(kaynak) {
  const secim = await kopyaPenceresi({
    baslik: 'Farklı kaydet',
    aciklama: `Kaynak: "${kaynak.proje?.ad || 'Adsız proje'}"`,
    ad: kopyaAdi(kaynak),
    kod: kaynak.proje?.kod,
    onayDugme: 'Yeni proje oluştur',
  });
  if (!secim) return;
  const planCizim = kaynak.plan ? await PD.cizimAl(kaynak.kimlik) : null;
  await projeyeGec(D.normallestir(PK.projeKopyasi(kaynak, secim)), { sekme: 'proje', planCizim });
  await dosyayaKaydet(durum, { yerSor: true });
}

/** Örnek projeyi baştan yükler; önceki örneğin dosyasının üzerine yazılmaz. */
async function ornegiAc() {
  const ornek = D.ornekProje();
  ornek.kimlik = SP.ORNEK_KIMLIK;
  await DK.coz(ornek.kimlik);
  dosyadaki.kimlik = '';
  await projeyeGec(ornek);
}

/* ── Çizim ──────────────────────────────────────────────────────────── */

/**
 * Bir form alanını çizimler arasında yeniden bulmaya yarayan kararlı kimlik.
 *
 * Değerler nokta ve köşeli ayraç içerdiğinden CSS seçici kurmak yerine düz
 * dizge karşılaştırması yapılır; böylece kaçış kurallarına takılmayız.
 * Yönetmelik tablosu hücrelerinde `data-yol` yoktur; onlar kendi veri
 * öznitelikleriyle tanımlanır.
 */
function alanKimligi(el) {
  const d = el.dataset || {};
  if (d.yol) return `yol:${d.yol}`;
  if (d.yonetmelik) {
    return `yon:${d.yonetmelik}|${d.anahtar ?? ''}|${d.altAnahtar ?? ''}|${d.sinif ?? ''}|${d.alan ?? ''}`;
  }
  if (d.onayar) return `onayar:${d.onayar}`;
  if (el.id) return `id:${el.id}`;
  return null;
}

/**
 * Yeniden çizimden önce odaklı alanın kimliğini, ham metnini ve imleç
 * konumunu saklar.
 *
 * Görünüm her çizimde `innerHTML` ile baştan kurulduğu için, kullanıcı bir
 * kutuya yazarken araya giren çizim odağı düşürür ve yazmayı keser.
 */
function odakDurumunuAl() {
  const el = document.activeElement;
  if (!el || typeof el.matches !== 'function') return null;
  if (!el.matches('input, select, textarea')) return null;
  const kok = $('#icerik');
  if (!kok || !kok.contains(el)) return null;

  const kimlik = alanKimligi(el);
  if (!kimlik) return null;

  // number ve select alanları metin seçimini desteklemez; erişim bazı
  // tarayıcılarda hata fırlatır.
  let bas = null;
  let son = null;
  try { bas = el.selectionStart; son = el.selectionEnd; } catch { /* desteklenmiyor */ }

  return { kimlik, deger: el.value, secimVar: bas != null, bas, son, secimKutusu: el.tagName === 'SELECT' };
}

/**
 * Gecikmeli (alandan çıkışta tetiklenen) yeniden çizim.
 *
 * Odakta bir `<select>` varsa çizim atlanır: kullanıcı bir açılır listeyi
 * açmışken görünümü yeniden kurmak, seçim yapılmadan önce o denetimi DOM'dan
 * koparır ve seçim kaybolur. Bu durumda çizim, listenin kendi `change`
 * olayına bırakılır — durum zaten güncel olduğundan yalnızca ekrandaki
 * türetilmiş değerler bir etkileşim geç tazelenir.
 */
function gecikmeliCiz() {
  const el = document.activeElement;
  if (el && el.tagName === 'SELECT' && $('#icerik')?.contains(el)) return;
  ciz();
}

/** `odakDurumunuAl` ile saklanan odağı, ham metni ve imleci geri yükler. */
function odagiGeriYukle(od) {
  if (!od) return;
  const kok = $('#icerik');
  if (!kok) return;
  const el = $$('input, select, textarea', kok).find((x) => alanKimligi(x) === od.kimlik);
  if (!el) return;

  // Kullanıcının yazmakta olduğu ham metni koru: "6," ya da "-" gibi ara
  // durumlar sayıya çevrilip geri yazıldığında girdi bozulurdu.
  if (!od.secimKutusu && el.value !== od.deger) el.value = od.deger;

  el.focus({ preventScroll: true });
  if (od.secimVar) {
    try { el.setSelectionRange(od.bas, od.son); } catch { /* desteklenmiyor */ }
  }
}

function ciz() {
  const sonuclar = projeyiHesapla(durum);
  const kok = $('#icerik');
  const odak = odakDurumunuAl();
  const cizimler = {
    baslangic: () => sekmeBaslangic.ciz(durum, baslangicTercihi()),
    panel: () => sekmePanel.ciz(durum, sonuclar),
    proje: () => sekmeProje.ciz(durum),
    onbolum: () => sekmeOnBolum.ciz(durum, sonuclar),
    plan: () => sekmePlan.ciz(durum),
    ayirici: () => sekmeAyirici.ciz(durum, sonuclar),
    darbe: () => sekmeDarbe.ciz(durum, sonuclar),
    cephe: () => sekmeCephe.ciz(durum, sonuclar),
    reverberasyon: () => sekmeReverberasyon.ciz(durum, sonuclar),
    kutuphane: () => sekmeKutuphane.ciz(durum),
    yonetmelik: () => sekmeYonetmelik.ciz(),
    rapor: () => sekmeRapor.ciz(durum, sonuclar),
  };
  kok.innerHTML = (cizimler[etkinSekme] || cizimler.panel)();
  menuyuCiz(sonuclar);
  ustBasligiCiz();
  D.kaydet(durum);
  sonProjeyiZamanla();
  canliModelleriBagla();
  if (etkinSekme === 'plan') sekmePlan.bagla(kok, durum, PLAN_API);
  // İçindekilerin sayfa numaraları, ancak sayfa yazdırma düzeninde
  // ölçülerek bulunabilir; çizimden hemen sonra doldurulur.
  if (etkinSekme === 'rapor') {
    try { icindekileriDoldur(kok); } catch { /* ölçüm başarısızsa "—" kalır */ }
  }
  odagiGeriYukle(odak);
}

/**
 * Ayırıcı sekmesindeki "Canlı 3B model" şemalarını sürükleyerek döndürme
 * etkileşimini bağlar. Döndürme yalnızca görsel/geçicidir: geometri
 * verisini değiştirmez, `durum`a yazılmaz — bir sonraki tam çizimde
 * varsayılan açıya döner. Bu nedenle her ciz() çağrısından sonra yeniden
 * bağlanması yeterlidir.
 */
function canliModelleriBagla() {
  for (const sarmalayici of $$('.oda-svg-sarmalayici')) {
    const yolTabani = sarmalayici.dataset.yolTabani;
    const cepheYolu = sarmalayici.dataset.cepheYolu;
    const oda1Adi = sarmalayici.dataset.oda1Adi;
    const oda2Adi = sarmalayici.dataset.oda2Adi;
    const mekanAdi = sarmalayici.dataset.mekanAdi;
    let aci = 30;
    let surukluyorMu = false;
    let baslangicX = 0;
    let baslangicAci = 30;

    // Ayırıcı şeması geometri kaydını, cephe şeması cephe kaydının tamamını
    // (doğramalar ve konum bilgisi gerektiği için) çizer.
    const yenidenCiz = () => {
      const genislik = sarmalayici.clientWidth || 640;
      if (cepheYolu) {
        const cephe = yolDegerAl(durum, cepheYolu);
        if (!cephe) return;
        sarmalayici.innerHTML = cepheSVG(cephe, {
          mekanAdi, donusAcisiDeg: aci, genislik, yukseklik: 340,
        });
        return;
      }
      const geometri = yolDegerAl(durum, yolTabani);
      if (!geometri) return;
      sarmalayici.innerHTML = odaSVG(geometri, {
        oda1Adi, oda2Adi, donusAcisiDeg: aci, genislik, yukseklik: 340,
      });
    };

    sarmalayici.addEventListener('pointerdown', (e) => {
      surukluyorMu = true; baslangicX = e.clientX; baslangicAci = aci;
      sarmalayici.setPointerCapture(e.pointerId);
    });
    sarmalayici.addEventListener('pointermove', (e) => {
      if (!surukluyorMu) return;
      aci = baslangicAci + (e.clientX - baslangicX) * 0.4;
      yenidenCiz();
    });
    const birak = (e) => { surukluyorMu = false; try { sarmalayici.releasePointerCapture(e.pointerId); } catch { /* yoksay */ } };
    sarmalayici.addEventListener('pointerup', birak);
    sarmalayici.addEventListener('pointercancel', birak);
  }
}

/** Kenar çubuğu menüsünü, bileşen sayaçlarıyla birlikte çizer. */
function menuyuCiz(sonuclar) {
  const menu = $('#yan-menu');
  const html = SEKMELER.map((sek) => {
    const adet = sek.sayim ? sek.sayim(durum) : null;
    const eksik = sek.eksik ? sek.eksik(sonuclar) : 0;
    const rakam = adet == null ? ''
      : `<span class="rakam${eksik ? ' uyar' : ''}" title="${eksik ? `${eksik} bileşen gereksinimi sağlamıyor` : `${adet} bileşen`}">${eksik ? `${eksik}!` : adet}</span>`;
    return (sek.grup ? `<div class="yan-baslik">${sek.grup}</div>` : '') +
      `<button class="sekme${sek.id === etkinSekme ? ' etkin' : ''}" data-sekme="${sek.id}" role="tab">
         ${simge(sek.id)}
         <span>${sek.ad}</span>${rakam}
       </button>`;
  }).join('');

  // Değişmediyse yeniden kurma: bir alandan çıkarken tetiklenen çizim,
  // tıklanmakta olan sekme düğmesini DOM'dan koparıp tıklamayı düşürüyordu.
  if (menu.innerHTML !== html) menu.innerHTML = html;

  const s = $('#veri-surumu');
  if (s) s.textContent = SURUM.veriSurumu;
}

/** Üst çubuktaki başlık ve alt açıklamayı günceller. */
function ustBasligiCiz() {
  const sek = SEKMELER.find((x) => x.id === etkinSekme) || SEKMELER[0];
  $('#ust-baslik').textContent = sek.baslik;
  $('#ust-yol').textContent = sek.yol;
  document.title = `${sek.baslik} — SAGG Akustik Hesap Aracı`;
}

/** Sekme değiştirir ve görünümü tazeler. */
function sekmeyeGit(id) {
  etkinSekme = id;
  kenarCubuguKapat();
  ciz();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ── Tema ───────────────────────────────────────────────────────────── */

function temayiUygula(tema) {
  document.documentElement.dataset.tema = tema;
  const d = $('#btn-tema');
  if (d) {
    // Referans arayüzdeki gibi iki durum da görünür; etkin olan CSS ile vurgulanır.
    d.innerHTML = `<span class="gunes">${simge('gunes', '')}</span><span class="ay">${simge('ay', '')}</span>`;
    d.title = tema === 'koyu' ? 'Açık temaya geç' : 'Koyu temaya geç';
  }
  try { localStorage.setItem(TEMA_DEPO, tema); } catch { /* yoksay */ }
}

function temayiBaslat() {
  let tema = null;
  try { tema = localStorage.getItem(TEMA_DEPO); } catch { /* yoksay */ }
  // Panel tasarımı koyu tema için kurgulandığından varsayılan koyudur;
  // kullanıcı açık temaya geçerse tercihi kalıcı olarak saklanır.
  if (!tema) tema = 'koyu';
  temayiUygula(tema);
}

/* ── Raporu PDF olarak dışa aktarma ─────────────────────────────────── */

/** Proje adından dosya adı türetir (kaydetme penceresine önerilir). */
function raporDosyaAdi() {
  const ad = (durum.proje.ad || 'akustik-rapor')
    .replace(/[^\wğüşıöçĞÜŞİÖÇ -]/g, '').trim() || 'akustik-rapor';
  const kod = (durum.proje.kod || '').replace(/[^\wğüşıöçĞÜŞİÖÇ-]/g, '').trim();
  return kod ? `${ad} - ${kod}` : ad;
}

/**
 * Raporu PDF olarak kaydeder.
 *
 * Masaüstü (Electron) sürümünde bu gerçek bir dışa aktarmadır: yazdırma
 * penceresi hiç açılmaz, yalnızca dosyanın nereye kaydedileceği sorulur ve
 * PDF doğrudan yazılır.
 *
 * Tarayıcıda ise bir web sayfasının kendi başına PDF dosyası yazması mümkün
 * değildir; tek yol tarayıcının kendi PDF motorudur ve ona ancak yazdırma
 * penceresi üzerinden ulaşılır (hedef: "PDF olarak kaydet"). Harici bir PDF
 * kitaplığı eklemek hem projenin bağımsızlığını bozar hem de tarayıcının
 * kendi çıktısından daha kötü sonuç verir: sayfa sonları, tablo bölünmeleri
 * ve yazı tipleri `@media print` kurallarıyla zaten doğru dökülüyor.
 */
async function raporuPdfeAktar() {
  // Demo hesabı raporu dışa aktaramaz; tarayıcının yazdırma penceresi de
  // @media print kurallarıyla rapor yerine uyarı sayfasını basar.
  if (demoMu()) {
    alert(
      'Demo sürümünde rapor PDF olarak kaydedilemez ve çıktısı alınamaz.\n\n' +
      `Tam sürüm için lütfen bizimle iletişime geçiniz:\n${ILETISIM_EPOSTA}`
    );
    return;
  }

  // Doğrulama kodu: rapor yüklenmiş ve sonra değişmişse yeni kod verilir;
  // QR'ın doğru kodu taşıması için rapor yeniden çizilir.
  if (!String(durum.proje.akustikUzman || '').trim() && !confirm(
    'Proje künyesinde Akustik Uzmanı adı boş. Doğrulama sayfasındaki etikette uzman adı '
    + 'görünmeyecek.\n\nYine de devam edilsin mi?')) return;
  const { yeni } = RD.disaAktarimaHazirla(durum);
  if (yeni || etkinSekme !== 'rapor') { etkinSekme = 'rapor'; ciz(); }

  const kopru = window.saggMasaustu;
  if (kopru?.pdfeAktar) {
    try {
      const sonuc = await kopru.pdfeAktar(raporDosyaAdi());
      // Kaydedilen dosya ana süreçte Dosya Gezgini'nde gösterilir. Ardından
      // dijital kopya doğrulama sunucusuna yüklenir.
      if (sonuc?.durum === 'kaydedildi' && kopru.raporDogrula) await dogrulamaKopyasiniYukle();
      return;
    } catch {
      // Köprü beklenmedik biçimde düşerse tarayıcı yoluna geri dönülür.
    }
  }
  window.print();
  // Tarayıcı PDF'i sayfaya geri vermez: kullanıcı kaydettiği dosyayı seçer.
  if (webdenYuklenebilir() && confirm(
    'Raporu PDF olarak kaydettiyseniz, QR kodun açacağı doğrulama sayfası için dijital '
    + 'kopyasını şimdi yükleyin.\n\n"Tamam" deyip kaydettiğiniz PDF dosyasını seçin.')) {
    $('#rapor-pdf-yukle')?.click();
  }
}

/* ── Rapor doğrulama: dijital kopyayı yükleme ──────────────────────── */

/**
 * Web sürümünde yükleme ancak giriş kapısının arkasında (akustik.saggplus.com,
 * açık oturumla) olur: yükleme ucu aynı adrestedir ve oturum çereziyle
 * kimlik doğrular. GitHub Pages kopyasında oturum yoktur.
 */
function webdenYuklenebilir() {
  return oturumAcikMi();
}

/**
 * PDF'in dijital kopyasını doğrulama koduna yükler.
 * @param {Uint8Array|null} baytlar Yoksa (masaüstü) son kaydedilen PDF
 */
async function dogrulamaKopyasiniYukle(baytlar = null) {
  if (demoMu()) { alert('Demo sürümünde rapor doğrulamaya yüklenemez.'); return; }
  RD.dogrulamaHazirla(durum);
  const meta = RD.yuklemeKunyesi(durum, programSurumu());
  const kopru = window.saggMasaustu;

  let sonuc;
  if (kopru?.raporDogrula) {
    sonuc = await kopru.raporDogrula({ meta, baytlar });
    if (sonuc?.durum === 'giris-gerekli') {
      if (!(await masaustuDogrulamaGirisi())) {
        alert('Doğrulama kopyası yüklenmedi. Rapor sekmesindeki "PDF\'i doğrulamaya yükle…" '
          + 'düğmesiyle daha sonra yükleyebilirsiniz.');
        return;
      }
      sonuc = await kopru.raporDogrula({ meta, baytlar });
    }
  } else if (webdenYuklenebilir()) {
    if (!baytlar) return;
    const form = new FormData();
    form.append('pdf', new Blob([baytlar], { type: 'application/pdf' }), `${meta.kod}.pdf`);
    for (const [k, v] of Object.entries(meta)) form.append(k, v);
    try {
      const yanit = await fetch(RD.YUKLEME_YOLU, { method: 'POST', body: form, credentials: 'same-origin' });
      const j = await yanit.json().catch(() => ({}));
      sonuc = yanit.ok ? { durum: 'yuklendi', yuklendi: j.yuklendi } : { durum: 'hata', mesaj: j.error || `Yükleme başarısız (${yanit.status}).` };
    } catch {
      sonuc = { durum: 'hata', mesaj: 'Doğrulama sunucusuna ulaşılamadı.' };
    }
  } else {
    alert('Raporun dijital kopyası yalnızca akustik.saggplus.com adresinde giriş yapılmışken '
      + 'ya da masaüstü uygulamasından yüklenebilir.');
    return;
  }

  if (sonuc?.durum === 'yuklendi') {
    durum.dogrulama.yuklendi = sonuc.yuklendi || new Date().toISOString();
    durum.dogrulama.ozet = RD.icerikOzeti(durum);
    ciz();
    alert(`Raporun dijital kopyası doğrulama sistemine yüklendi.\n\nQR kod şu adresi açar:\n${RD.dogrulamaAdresi(meta.kod)}`);
  } else {
    alert(`Doğrulama kopyası yüklenemedi.\n\n${sonuc?.mesaj || 'Bilinmeyen hata.'}`);
  }
}

/**
 * Masaüstünde akustik hesabıyla doğrulama oturumu açar (yalnızca ilk
 * yüklemede ya da oturum süresi dolunca). Electron'da prompt() olmadığı için
 * küçük bir form penceresi kullanılır.
 */
function masaustuDogrulamaGirisi() {
  return new Promise((coz) => {
    const p = document.createElement('dialog');
    p.className = 'giris-penceresi';
    p.innerHTML = `
      <form method="dialog">
        <h3>Doğrulama hesabı</h3>
        <p>Raporun dijital kopyasını QR doğrulama sistemine yüklemek için
           akustik.saggplus.com hesabınızla bir kez giriş yapın.</p>
        <label>E-posta<input name="email" type="email" required autocomplete="username"></label>
        <label>Şifre<input name="sifre" type="password" required autocomplete="current-password"></label>
        <p class="giris-hata" hidden></p>
        <div class="giris-dugmeler">
          <button type="button" class="dugme acik" value="iptal">Vazgeç</button>
          <button type="submit" class="dugme">Giriş yap ve yükle</button>
        </div>
      </form>`;
    document.body.appendChild(p);
    const form = p.querySelector('form');
    const hata = p.querySelector('.giris-hata');
    const kapat = (sonuc) => { p.close(); p.remove(); coz(sonuc); };
    p.querySelector('[value="iptal"]').addEventListener('click', () => kapat(false));
    p.addEventListener('cancel', () => kapat(false));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const veri = new FormData(form);
      hata.hidden = true;
      const sonuc = await window.saggMasaustu.dogrulamaGiris(veri.get('email'), veri.get('sifre'));
      if (sonuc?.durum === 'tamam') { kapat(true); return; }
      hata.textContent = sonuc?.mesaj || 'Giriş yapılamadı.';
      hata.hidden = false;
    });
    p.showModal();
  });
}

/* ── Kenar çubuğu ───────────────────────────────────────────────────── */

/** Dar ekranda kenar çubuğu çekmeceye dönüşür; katlama yalnızca geniş ekranda. */
const DAR_EKRAN = '(max-width:1000px)';
const YAN_DEPO = 'sagg-yan-cubuk';

function darEkranMi() {
  return window.matchMedia(DAR_EKRAN).matches;
}

/** Geniş ekranda kenar çubuğunu katlar/açar ve tercihi saklar. */
function yanCubuguKatla(kapali) {
  document.body.classList.toggle('yan-kapali', kapali);
  $('#btn-menu')?.setAttribute('aria-expanded', String(!kapali));
  try { localStorage.setItem(YAN_DEPO, kapali ? 'kapali' : 'acik'); } catch { /* yoksay */ }
}

/** Sayfa açılışında saklanan katlama tercihini uygular. */
function yanCubuguKur() {
  let kapali = false;
  try { kapali = localStorage.getItem(YAN_DEPO) === 'kapali'; } catch { /* yoksay */ }
  document.body.classList.toggle('yan-kapali', kapali);
  $('#btn-menu')?.setAttribute('aria-expanded', String(!kapali));
}

/** Menü düğmesi: dar ekranda çekmece, geniş ekranda katlama. */
function yanCubuguDegistir() {
  if (darEkranMi()) {
    $('#yan-cubuk').classList.contains('acik') ? kenarCubuguKapat() : kenarCubuguAc();
  } else {
    yanCubuguKatla(!document.body.classList.contains('yan-kapali'));
  }
}

/* ── Kenar çubuğu (dar ekran çekmecesi) ───────────────────────────────────────── */

function kenarCubuguAc() {
  $('#yan-cubuk').classList.add('acik');
  if (!$('.perde')) {
    const perde = document.createElement('div');
    perde.className = 'perde';
    perde.addEventListener('click', kenarCubuguKapat);
    document.body.appendChild(perde);
  }
}

function kenarCubuguKapat() {
  $('#yan-cubuk').classList.remove('acik');
  $('.perde')?.remove();
}

/* ── Olay bağlama ───────────────────────────────────────────────────── */

function olaylariBagla() {
  $('#btn-menu').innerHTML = simge('menu');
  $('#btn-menu').title = 'Yan paneli aç / kapat';
  yanCubuguKur();

  // Sekme değiştirme (menü her çizimde yenilendiği için delege edilir)
  $('#yan-menu').addEventListener('click', (e) => {
    const b = e.target.closest('.sekme');
    if (b) sekmeyeGit(b.dataset.sekme);
  });

  // Girdi değişiklikleri (delege)
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset?.filtre === 'kutuphane' || el.dataset?.filtre === 'son-projeler') {
      kutuphaneyiSuz(el.value);
      return;
    }
    if (el.dataset?.favoriAlan) {
      favoriTaslaginiAyarla(el.dataset.yolTabani, el.dataset.favoriAlan, el.value);
      return;
    }
    if (el.dataset?.yolGorsel) {
      // "<id>.<alan>" — görsel kaydını kimliğinden bulup alanını yazar.
      const [id, alanAdi] = el.dataset.yolGorsel.split('.');
      const g = (durum.onbolum?.gorseller || []).find((x) => x.id === id);
      if (g) g[alanAdi] = el.value;
      setTimeout(gecikmeliCiz, 0);
      return;
    }
    if (el.dataset?.yolOneri !== undefined) {
      const i = Number(el.dataset.yolOneri);
      if (durum.onbolum?.oneriler && i >= 0 && i < durum.onbolum.oneriler.length) {
        durum.onbolum.oneriler[i] = el.value;
      }
      setTimeout(gecikmeliCiz, 0);
      return;
    }
    if (el.dataset?.yol) {
      yolAyarla(durum, el.dataset.yol, degerCoz(el));
      D.kaydet(durum);
      // Metin alanlarında odak kaybını önlemek için anlık yeniden çizim yapılmaz;
      // sonuçlar 'change' olayında güncellenir.
      if (el.type === 'number' || el.tagName === 'SELECT') planlaCizim();
    } else if (el.dataset?.yonetmelik) {
      yonetmelikDegistir(el);
      planlaCizim();
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if ((el.dataset?.planAlan || el.dataset?.planRol || el.dataset?.planAd)
      && sekmePlan.alanDegisti(el, durum, PLAN_API)) return;
    if (el.dataset?.baslangicSira !== undefined) {
      baslangicTercihiAyarla({ sira: el.value });
      ciz();
      return;
    }
    if (el.dataset?.hazirOtomatik) {
      HAZIR.otomatikAyarla(el.dataset.hazirOtomatik, el.checked).catch(() => {});
      return;
    }
    if (el.dataset?.favoriAlan) {
      favoriTaslaginiAyarla(el.dataset.yolTabani, el.dataset.favoriAlan, el.value);
      return;
    }
    if (el.dataset?.favoriYukle) {
      const id = el.value;
      if (id) {
        const katmanlar = FAV.favoriKatmanlari(id);
        const hedef = yolDegerAl(durum, el.dataset.favoriYukle);
        if (katmanlar && hedef) {
          hedef.katmanlar = katmanlar;
          ciz();
          return;
        }
      }
      el.value = '';
      return;
    }
    if (el.dataset?.onayar) {
      // Katman ön ayarı: seçilen malzemenin adını ve yoğunluğunu katmana
      // kopyalar (kalınlık kullanıcının kendi girdiği değerde kalır).
      const secenek = el.selectedOptions[0];
      if (secenek && secenek.value) {
        yolAyarla(durum, `${el.dataset.onayar}.ad`, secenek.value);
        yolAyarla(durum, `${el.dataset.onayar}.yogunluk`, Number(secenek.dataset.yogunluk));
        ciz();
      }
      return;
    }
    if (el.dataset?.yolGorsel) {
      // "<id>.<alan>" — görsel kaydını kimliğinden bulup alanını yazar.
      const [id, alanAdi] = el.dataset.yolGorsel.split('.');
      const g = (durum.onbolum?.gorseller || []).find((x) => x.id === id);
      if (g) g[alanAdi] = el.value;
      setTimeout(gecikmeliCiz, 0);
      return;
    }
    if (el.dataset?.yolOneri !== undefined) {
      const i = Number(el.dataset.yolOneri);
      if (durum.onbolum?.oneriler && i >= 0 && i < durum.onbolum.oneriler.length) {
        durum.onbolum.oneriler[i] = el.value;
      }
      setTimeout(gecikmeliCiz, 0);
      return;
    }
    if (el.dataset?.yol) {
      yolAyarla(durum, el.dataset.yol, degerCoz(el));
      // Çizim bir sonraki döngüye bırakılır: 'change' alandan çıkarken
      // (mousedown → blur) tetiklenir; hemen çizmek, tıklanmakta olan
      // düğmeyi mouseup'tan önce DOM'dan koparıp tıklamayı düşürürdü.
      setTimeout(gecikmeliCiz, 0);
    } else if (el.dataset?.yonetmelik) {
      yonetmelikDegistir(el);
      setTimeout(gecikmeliCiz, 0);
    } else if (el.id === 'dosya-ac' && el.files?.[0]) {
      const dosya = el.files[0];
      dosya.arrayBuffer().then((b) => projeDosyasiniAc(b, dosya.name, { dosya }));
      el.value = '';
    } else if (el.id === 'plan-dosya' && el.files?.[0]) {
      const dosya = el.files[0];
      el.value = '';
      dxfYukle(dosya);
    } else if (el.id === 'rapor-pdf-yukle' && el.files?.[0]) {
      const dosya = el.files[0];
      el.value = '';
      dosya.arrayBuffer().then((b) => dogrulamaKopyasiniYukle(new Uint8Array(b)));
    } else if (el.id === 'bina-resmi' && el.files?.[0]) {
      binaResminiOku(el.files[0]);
      el.value = '';
    } else if (el.dataset?.gorselDosya && el.files?.[0]) {
      gorseliOku(el.dataset.gorselDosya, el.files[0]);
      el.value = '';
    } else if (el.id === 'favori-ice' && el.files?.[0]) {
      dosyaOku(el.files[0], (veri) => {
        const r = FAV.favorileriIceAktar(veri);
        alert(`${r.eklenen} favori eklendi, ${r.guncellenen} favori güncellendi.`);
        ciz();
      });
      el.value = '';
    } else if (el.id === 'yonetmelik-ice' && el.files?.[0]) {
      dosyaOku(el.files[0], (veri) => { yonetmeligiUygula(veri); yonetmeligiKaydet(); ciz(); });
      el.value = '';
    }
  });

  // Düğmeler (delege)
  document.addEventListener('click', (e) => {
    const kart = !e.target.closest('[data-eylem]') && e.target.closest('[data-proje-ac]');
    if (kart) { sonProjeyiAc(kart.dataset.projeAc); return; }
    const dugme = e.target.closest('[data-eylem]');
    if (dugme) {
      const eylem = dugme.dataset.eylem;

      if (yolTabaniEylemiUygula(dugme)) { ciz(); return; }

      if (eylem.startsWith('plan-')) { sekmePlan.eylem(eylem, dugme, durum, PLAN_API); return; }

      if (eylem === 'proje-yeni') {
        const yeni = D.bosProje();
        SP.kimlikAta(yeni);
        HAZIR.otomatikleriEkle(yeni);
        projeyeGec(yeni, { sekme: 'proje' });
        return;
      }
      if (eylem === 'proje-ornek') {
        ornegiAc();
        return;
      }
      if (eylem === 'proje-sabitle') {
        const o = SP.ozetBul(dugme.dataset.kimlik);
        if (o) SP.sabitle(o.kimlik, !o.sabit).then(ciz).catch(() => {});
        return;
      }
      if (eylem === 'proje-indir') {
        const k = dugme.dataset.kimlik;
        (k === durum.kimlik ? Promise.resolve(durum) : SP.veriAl(k)).then((d) => {
          if (!d?.proje) { alert('Proje verisi bulunamadı.'); return; }
          return dosyayaKaydet(d, { yerSor: true });
        }).catch(() => alert('Proje verisi okunamadı.'));
        return;
      }
      if (eylem === 'proje-kopyala') {
        const k = dugme.dataset.kimlik;
        (k === durum.kimlik ? Promise.resolve(durum) : SP.veriAl(k)).then((d) => {
          if (!d?.proje) { alert('Proje verisi bulunamadı.'); return; }
          return farkliKaydet(d);
        }).catch(() => alert('Proje verisi okunamadı.'));
        return;
      }
      if (eylem === 'dijital-kimlik-yenile') {
        const eski = RD.dogrulamaHazirla(durum);
        if (!confirm('Bu rapora yeni bir QR kodu verilecek. Proje içeriği değişmez.\n\n'
          + (eski.yuklendi
            ? `Eski kod (${eski.kod}) ve yüklenmiş dijital kopyası geçerli kalır.`
            : `Eski kodun (${eski.kod}) dijital kopyası yüklenmedi; bu kodla basılmış bir PDF varsa QR'ı doğrulanamaz.`)
          + '\n\nYeni kodun geçerli olması için raporu yeniden PDF\'e aktarın. Devam edilsin mi?')) return;
        PK.yeniDijitalKimlik(durum);
        ciz();
        return;
      }
      if (eylem === 'proje-kaldir') {
        const o = SP.ozetBul(dugme.dataset.kimlik);
        if (!o) return;
        const acik = o.kimlik === durum.kimlik;
        if (confirm(`"${SP.gorunenAd(o)}" son projeler listesinden kaldırılsın mı?`
          + (acik ? '\n\nProje şu an açık; üzerinde çalışmaya devam ederseniz listeye yeniden girer.' : '')
          + '\n\nİndirdiğiniz proje dosyaları etkilenmez.')) {
          if (acik) clearTimeout(sonProjeZamani);
          if (!acik) PD.cizimSil(o.kimlik);
          SP.sil(o.kimlik).then(ciz).catch(() => {});
        }
        return;
      }
      if (eylem === 'baslangic-gorunum') {
        baslangicTercihiAyarla({ gorunum: dugme.dataset.gorunum });
        ciz();
        return;
      }

      const i = Number(dugme.dataset.idx);
      const j = Number(dugme.dataset.alt);
      if (EYLEMLER[eylem]) { EYLEMLER[eylem](i, j); ciz(); return; }

      if (eylem === 'cephe-olcu-moda-gec' || eylem === 'cephe-hacim-moda-don') {
        const c = durum.cepheler[Number(dugme.dataset.idx)];
        if (c) {
          if (!c.geometri) c.geometri = { mod: 'hacim', L: 4.5, W: 3.4, H: 2.62 };
          c.geometri.mod = eylem === 'cephe-olcu-moda-gec' ? 'olculer' : 'hacim';
          if (!c.yanElemanlar?.length) c.yanElemanlar = D.varsayilanCepheYanElemanlari();
        }
        ciz();
        return;
      }
      if (eylem === 'favori-sil') {
        const f = FAV.favoriBul(dugme.dataset.favoriId);
        if (f && confirm(`"${f.ad}" favorisi silinsin mi?`)) { FAV.favoriSil(f.id); ciz(); }
        return;
      }
      if (eylem === 'gorsel-ekle') {
        durum.onbolum.gorseller.push(D.yeniGorsel(dugme.dataset.tur));
        ciz();
        return;
      }
      if (eylem === 'gorsel-sil') {
        const liste = durum.onbolum.gorseller;
        const yer = liste.findIndex((g) => g.id === dugme.dataset.id);
        if (yer >= 0 && confirm('Bu görsel rapordan kaldırılsın mı?')) {
          liste.splice(yer, 1);
          ciz();
        }
        return;
      }
      if (eylem === 'hazir-kaydet') {
        const g = (durum.onbolum?.gorseller || []).find((x) => x.id === dugme.dataset.id);
        if (g) {
          HAZIR.kaydet(g).then(ciz).catch((e) => alert(`Hazır görsel kaydedilemedi: ${e?.message || e}`));
        }
        return;
      }
      if (eylem === 'hazir-ekle') {
        const k = HAZIR.hazirGorseller().find((x) => x.id === dugme.dataset.id);
        if (k) { HAZIR.projeyeEkle(durum, [k]); ciz(); }
        return;
      }
      if (eylem === 'hazir-hepsini-ekle') {
        HAZIR.projeyeEkle(durum, HAZIR.hazirGorseller(dugme.dataset.tur));
        ciz();
        return;
      }
      if (eylem === 'hazir-sil') {
        if (confirm('Bu görsel hazır kitaplıktan kaldırılsın mı? Projelere eklenmiş kopyalar yerinde kalır.')) {
          HAZIR.sil(dugme.dataset.id).then(ciz).catch((e) => alert(`Kaldırılamadı: ${e?.message || e}`));
        }
        return;
      }
      if (eylem === 'gorsel-yukari' || eylem === 'gorsel-asagi') {
        gorseliTasi(dugme.dataset.id, eylem === 'gorsel-yukari' ? -1 : 1);
        ciz();
        return;
      }
      if (eylem === 'oneri-ekle') { durum.onbolum.oneriler.push(''); ciz(); return; }
      if (eylem === 'oneri-sil') {
        durum.onbolum.oneriler.splice(Number(dugme.dataset.indeks), 1);
        ciz();
        return;
      }
      if (eylem === 'bina-resmi-sil') {
        durum.proje.binaResmi = '';
        ciz();
        return;
      }
      if (eylem === 'favori-disa') { indir(FAV.favoriPaketi(), 'katman-favorileri.json'); return; }
      if (eylem === 'panel-filtre') { sekmePanel.suzgeciAyarla(dugme.dataset.deger); ciz(); return; }
      if (eylem.startsWith('git-')) { sekmeyeGit(eylem.slice(4)); return; }
      if (eylem === 'ornek-yukle') { durum = D.ornekProje(); ciz(); return; }
      if (eylem === 'kart-katla') {
        katlamayiDegistir(dugme.dataset.kartId);
        ciz();
        return;
      }
      if (eylem === 'tumunu-katla') {
        // data-katla="true" → hepsini küçült, "false" → hepsini aç.
        const liste = durum[dugme.dataset.liste] || [];
        tumunuKatla(liste.map((k) => k.id), dugme.dataset.katla === 'true');
        ciz();
        return;
      }
      if (eylem === 'pdfe-aktar') { raporuPdfeAktar(); return; }
      if (eylem === 'excel-indir') {
        sekmeRapor.excelRaporunuIndir(durum.proje, projeyiHesapla(durum));
        return;
      }
      if (eylem === 'yonetmelik-disa') { indir(veriPaketi(), 'yonetmelik-verileri.json'); return; }
      if (eylem === 'yonetmelik-varsayilan') {
        if (confirm('Yönetmelik tablolarındaki düzenlemeleriniz silinip varsayılan değerlere dönülecek. Devam edilsin mi?')) {
          try { localStorage.removeItem(YONETMELIK_DEPO); } catch { /* yoksay */ }
          location.reload();
        }
        return;
      }
    }

    if (e.target.closest('.uyari-bandi .kapat')) {
      $('#dogrulama-uyarisi').style.display = 'none';
    }
  });

  $('#btn-tema').addEventListener('click', () => {
    temayiUygula(document.documentElement.dataset.tema === 'koyu' ? 'acik' : 'koyu');
  });
  $('#btn-menu').addEventListener('click', () => {
    yanCubuguDegistir();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') kenarCubuguKapat();
    if (e.key === 'Enter' && e.target.dataset?.projeAc) sonProjeyiAc(e.target.dataset.projeAc);
  });

  const kisayol = /mac/i.test(navigator.platform) ? '⌘S' : 'Ctrl+S';
  $('#btn-dosyaya-kaydet').title = DK.uzerineYazilabilir()
    ? `Son kaydedilen .aku dosyasının üzerine kaydet (${kisayol})`
    : `Projeyi .aku dosyası olarak indir (${kisayol}); bu tarayıcı var olan dosyanın üzerine yazamaz`;
  $('#btn-dosyaya-kaydet').addEventListener('click', acikProjeyiKaydet);
  // Masaüstünde kısayol menüden gelir (bkz. masaustu/yardimcilar.js).
  if (!window.saggMasaustu?.kaydetIstegi) {
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!e.repeat) acikProjeyiKaydet();
      }
    });
  }
  window.saggMasaustu?.kaydetIstegi?.(acikProjeyiKaydet);
  $('#btn-kaydet').addEventListener('click', () => dosyayaKaydet(durum, { yerSor: true }));
  // Chrome/Edge: dosya, sonra üzerine yazılabilecek biçimde seçtirilir.
  $('#dosya-ac').addEventListener('click', (e) => {
    if (!DK.tutamaclaAcilabilir()) return;
    e.preventDefault();
    DK.dosyaSec().then(async (s) => {
      if (s) await projeDosyasiniAc(await s.dosya.arrayBuffer(), s.dosya.name, s);
    }).catch(() => alert('Dosya okunamadı.'));
  });
  $('#btn-farkli-kaydet').addEventListener('click', () => {
    SP.kimlikAta(durum);
    farkliKaydet(durum);
  });
  $('#btn-ornek').addEventListener('click', () => {
    if (confirm('Örnek proje açılacak. Mevcut proje "Son projeler" listesinde saklanır. Devam edilsin mi?')) {
      ornegiAc();
    }
  });
  $('#btn-sifirla').addEventListener('click', () => {
    if (confirm('Yeni, boş bir projeye geçilecek. Mevcut proje "Son projeler" listesinde saklanır. Devam edilsin mi?')) {
      const yeni = D.bosProje();
      HAZIR.otomatikleriEkle(yeni);
      projeyeGec(yeni, { sekme: etkinSekme === 'baslangic' ? 'proje' : etkinSekme });
    }
  });
}

function veriPaketiOzet() {
  const paket = {};
  for (const [ad, t] of Object.entries(YONETMELIK_TABLOLARI)) {
    paket[ad] = t.degerler ? { degerler: t.degerler } : { mekanlar: t.mekanlar };
  }
  return paket;
}

/**
 * Malzeme kütüphanesi tablolarını metin filtresine göre süzer.
 * Yeniden çizim yapılmaz; yalnızca satır görünürlüğü değiştirilir, böylece
 * arama kutusundaki odak korunur.
 */
function kutuphaneyiSuz(metin) {
  const arama = aramaMetni(metin).trim();
  const parcalar = arama.split(/\s+/).filter(Boolean);
  for (const kapsam of $$('[data-filtre-kapsam]')) {
    let gorunen = 0;
    for (const satir of $$('[data-filtre-satir]', kapsam)) {
      const metni = satir.dataset.filtreSatir;
      const uyar = parcalar.every((k) => metni.includes(k));
      satir.style.display = uyar ? '' : 'none';
      if (uyar) gorunen += 1;
    }
    kapsam.style.display = gorunen === 0 && parcalar.length ? 'none' : '';
  }
}

let cizimZamani = null;
function planlaCizim() {
  clearTimeout(cizimZamani);
  cizimZamani = setTimeout(ciz, 400);
}

/* ── Başlangıç ──────────────────────────────────────────────────────── */

temayiBaslat();
yonetmeligiYukle();
olaylariBagla();
ciz();

// Hazır görsel kitaplığı (IndexedDB) eşzamansız okunur; okununca yeni
// projeye otomatik görseller eklenir ve ön bölüm sekmesi kitaplıkla çizilir.
HAZIR.yukle().then(() => {
  if (yeniProjeyleAcildi) HAZIR.otomatikleriEkle(durum);
  ciz();
});

// Son projeler listesi de eşzamansız okunur; açık proje "son açılan" olarak
// işaretlenir ve başlangıç ekranı kartlarla yeniden çizilir.
planCiziminiYukle();

SP.yukle().then(async () => {
  await sonProjeyiKaydet({ acildi: true });
  ciz();
  masaustuDosyalariniBagla();
});

/**
 * Masaüstünde .aku dosyasına çift tıklanınca (ya da Finder/Gezgin'den
 * uygulama simgesine bırakılınca) ana süreç dosyayı buraya iletir.
 * Uygulama o dosyayla açıldıysa dosya, açılışta bekleyenlerden alınır.
 */
async function masaustuDosyalariniBagla() {
  const kopru = window.saggMasaustu;
  kopru?.pdfIstegi?.(() => raporuPdfeAktar());
  if (!kopru?.bekleyenDosyalar) return;
  const cek = async () => {
    for (const d of await kopru.bekleyenDosyalar().catch(() => [])) {
      await projeDosyasiniAc(d.veri, d.ad, { yol: d.yol });
    }
  };
  kopru.dosyaGelince?.(cek);
  await cek();
}

// Oturum bilgisi ağdan geldiği için arayüz önce çizilir; demo filigranı ve
// dışa aktarma kısıtı bilgi gelince devreye girer. Rapor sekmesi demo
// hesabında da açıktır, yalnızca filigranlı görüntülenir ve dışa aktarılamaz.
oturumBandiniBaslat($('.ust-eylemler')).then(() => {
  if (demoMu()) ciz();
});
