import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dxfOku, dxfMetniCoz, metniTemizle, DxfHatasi } from '../js/cekirdek/dxf-oku.js';
import {
  planAnalizi, varsayilanAyar, rolTahmini, olcekTahmini, mekanTahmini, komsulukBul,
} from '../js/cekirdek/plan-analiz.js';
import {
  etiketEkle, etiketSil, siradakiAd, adlariUygula, mahalAdiVer, etiketMahalleri, etiketKonumu,
  yetimEtiketleriAyikla,
} from '../js/cekirdek/plan-etiket.js';
import { bosProje } from '../js/durum.js';
import { ornekDxf } from './yardimci/ornek-dxf.js';

const yakin = (a, b, tol, mesaj) => assert.ok(Math.abs(a - b) <= tol, `${mesaj || ''} beklenen ${b}, bulunan ${a}`);

function hazirla(ayarEk = {}) {
  const cizim = dxfOku(ornekDxf());
  const ayar = { ...varsayilanAyar(cizim), ...ayarEk };
  const analiz = planAnalizi(cizim, ayar);
  const mahal = (ad) => analiz.mahaller.find((m) => m.ad === ad);
  return { cizim, ayar, analiz, mahal };
}

/* ── DXF okuyucu ───────────────────────────────────────────────────── */

test('DXF: katmanlar, yollar, yazılar ve birim okunur', () => {
  const c = dxfOku(ornekDxf());
  assert.equal(c.birimKodu, 5);
  assert.deepEqual(Object.keys(c.yollar).sort(), ['DUVAR', 'KAPI', 'MOBILYA', 'PENCERE']);
  assert.equal(c.yollar.DUVAR.length, 8);
  assert.equal(c.yazilar.length, 4);
  assert.deepEqual(c.sinir, [0, 0, 1000, 800]);
  // kapalı çoklu çizgi başa döner
  assert.deepEqual(c.yollar.DUVAR[0], [0, 0, 1000, 0, 1000, 25, 0, 25, 0, 0]);
});

test('DXF: blok yerine açılır, 0 katmanı eklemenin katmanını alır, döndürme uygulanır', () => {
  const c = dxfOku(ornekDxf());
  assert.equal(c.yollar.PENCERE.length, 4);            // 2 ekleme × (dikdörtgen + çizgi)
  const donuk = c.yollar.PENCERE[2];                   // 90° dönük: x 0…25, y 300…420
  const xs = donuk.filter((_, i) => i % 2 === 0), ys = donuk.filter((_, i) => i % 2 === 1);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [0, 25, 300, 420]);
});

test('DXF: yay parçalı çizgiye çevrilir, uçları doğrudur', () => {
  const yay = dxfOku(ornekDxf()).yollar.KAPI[1];
  assert.deepEqual(yay.slice(0, 2), [605, 300]);
  assert.deepEqual(yay.slice(-2), [515, 390]);
  assert.ok(yay.length >= 2 * 9);
});

test('DXF: bulge (yaylı çoklu çizgi) açılır', () => {
  const dxf = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LWPOLYLINE', '8', 'A', '70', '0',
    '10', '0', '20', '0', '42', '1', '10', '2', '20', '0', '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const yol = dxfOku(dxf).yollar.A[0];
  // pozitif bulge = saat yönünün tersine yay: (0,0)→(2,0) yarım çemberi (1,−1)'den geçer
  const orta = yol.slice(yol.length / 2 - 1, yol.length / 2 + 1);
  yakin(orta[0], 1, 0.01); yakin(orta[1], -1, 0.01);
});

test('DXF: metin kaçışları ve MTEXT biçim kodları temizlenir', () => {
  assert.equal(metniTemizle('{\\fArial|b0;YATAK\\PODASI}'), 'YATAK ODASI');
  assert.equal(metniTemizle('\\U+00C7ALI\\U+015EMA'), 'ÇALIŞMA');
  assert.equal(metniTemizle('%%uSALON'), 'SALON');
});

test('DXF: Türkçe ANSI (1254) ve UTF-8 çözülür; DWG ve ikili DXF anlaşılır hata verir', () => {
  assert.equal(dxfMetniCoz(new Uint8Array([0xDE, 0xD6, 0x46])), 'ŞÖF');       // windows-1254
  assert.equal(dxfMetniCoz(new TextEncoder().encode('ŞÖF')), 'ŞÖF');
  assert.throws(() => dxfMetniCoz(new TextEncoder().encode('AC1027\0\0\0')), /DWG/);
  assert.throws(() => dxfMetniCoz(new TextEncoder().encode('AutoCAD Binary DXF\r\n')), /binary/i);
  assert.throws(() => dxfOku('merhaba\ndunya\n1\n2\n3\n4\n'), DxfHatasi);
});

/* ── Tahminler ─────────────────────────────────────────────────────── */

test('katman rolleri adlardan tahmin edilir', () => {
  assert.equal(rolTahmini('DUVAR'), 'duvar');
  assert.equal(rolTahmini('A-WALL'), 'duvar');
  assert.equal(rolTahmini('Perde Beton'), 'duvar');
  assert.equal(rolTahmini('PENCERE'), 'pencere');
  assert.equal(rolTahmini('KAPI-PENCERE'), 'pencere');
  assert.equal(rolTahmini('Kapılar'), 'kapi');
  assert.equal(rolTahmini('DUVAR TARAMA'), 'gizle');
  assert.equal(rolTahmini('ÖLÇÜ'), 'gizle');
  assert.equal(rolTahmini('MAHAL ADI'), 'diger');
});

test('birim: INSUNITS, yoksa yazı yüksekliğinden', () => {
  assert.equal(olcekTahmini({ birimKodu: 4 }), 0.001);
  assert.equal(olcekTahmini({ birimKodu: 0, yazilar: [{ h: 20 }, { h: 20 }, { h: 12 }] }), 0.01);
  assert.equal(olcekTahmini({ birimKodu: 0, yazilar: [{ h: 0.2 }, { h: 0.25 }, { h: 0.2 }] }), 1);
  assert.equal(olcekTahmini({ birimKodu: 0, yazilar: [{ h: 200 }, { h: 250 }, { h: 200 }] }), 0.001);
  assert.equal(olcekTahmini({ birimKodu: 0, yazilar: [], sinir: [0, 0, 1000, 800] }), 0.01);
});

test('mahal adından mekân türü', () => {
  assert.equal(mekanTahmini('EBEVEYN YATAK ODASI'), 'konut-yatak-odalari');
  assert.equal(mekanTahmini('Salon'), 'konut-yasam-alanlari');
  assert.equal(mekanTahmini('MUTFAK'), 'konut-mutfaklar-banyo');
  assert.equal(mekanTahmini('KAT HOLÜ'), 'konut-sirkulasyon-alanlari');
  assert.equal(mekanTahmini('Mahal 3'), null);
});

/* ── Plan analizi ──────────────────────────────────────────────────── */

test('üç mahal bulunur; adlar yazılardan, alan ve ölçüler çizimden gelir', () => {
  const { analiz, mahal } = hazirla();
  assert.equal(analiz.mahaller.length, 3);
  assert.deepEqual(analiz.mahaller.map((m) => m.ad), ['YATAK ODASI', 'SALON', 'MUTFAK']);
  yakin(mahal('SALON').alan, 4.75 * 7.5, 0.4, 'salon alanı');
  yakin(mahal('YATAK ODASI').alan, 4.6 * 3.6, 0.25, 'yatak odası alanı');
  yakin(mahal('MUTFAK').alan, 4.6 * 3.75, 0.25, 'mutfak alanı');
  yakin(mahal('YATAK ODASI').en, 4.6, 0.05); yakin(mahal('YATAK ODASI').boy, 3.6, 0.05);
  yakin(mahal('SALON').en, 4.75, 0.05); yakin(mahal('SALON').boy, 7.5, 0.05);
});

test('ortak duvar uzunlukları', () => {
  const { analiz, mahal } = hazirla();
  const k = (a, b) => komsulukBul(analiz, mahal(a).no, mahal(b).no);
  yakin(k('SALON', 'YATAK ODASI').uzunluk, 3.6, 0.08);
  yakin(k('SALON', 'MUTFAK').uzunluk, 3.75, 0.08);
  yakin(k('YATAK ODASI', 'MUTFAK').uzunluk, 4.6, 0.08);
  assert.equal(k('SALON', 'YATAK ODASI').dusey, true);
  assert.equal(k('YATAK ODASI', 'MUTFAK').dusey, false);
  assert.equal(analiz.komsuluklar.length, 3);
});

test('cephe uzunlukları, köşe durumu ve pencereler', () => {
  const { mahal } = hazirla();
  const y = mahal('YATAK ODASI'), s = mahal('SALON'), m = mahal('MUTFAK');
  yakin(y.cepheUzunlugu, 4.6 + 3.6, 0.1); assert.equal(y.cepheYonleri, 2);
  yakin(s.cepheUzunlugu, 4.75 + 7.5 + 4.75, 0.15); assert.equal(s.cepheYonleri, 3);
  yakin(m.cepheUzunlugu, 4.6 + 3.75, 0.1);
  assert.equal(y.pencereler.length, 1); yakin(y.pencereler[0].en, 1.2, 0.02);
  assert.equal(s.pencereler.length, 1); yakin(s.pencereler[0].en, 1.2, 0.02, 'dönük pencere');
  assert.equal(m.pencereler.length, 0);
});

test('kapı boşluğu kapatılmazsa salon ile yatak odası birleşir; kanatlı kapı yine ayırır', () => {
  const { analiz } = hazirla({ kapiKapat: false });
  assert.equal(analiz.mahaller.length, 2);
  assert.ok(analiz.mahaller.some((m) => m.alan > 50), 'salon + yatak odası tek mahal');
  assert.ok(analiz.mahaller.some((m) => Math.abs(m.alan - 17.25) < 0.8), 'mutfak ayrı (kapı kanadı kapatır)');
});

test('elle eklenen kapatma çizgisi mahali böler', () => {
  const { analiz } = hazirla({ kapiKapat: false, ekCizgiler: [[5.0, 5.0, 5.0, 5.9], [5.15, 5.0, 5.15, 5.9]] });
  assert.equal(analiz.mahaller.length, 3);
});

test('mobilya engel sayılmaz; duvar katmanı yoksa mahal bulunmaz', () => {
  const { cizim, ayar } = hazirla();
  const roller = { ...ayar.roller, DUVAR: 'diger' };
  const a = planAnalizi(cizim, { ...ayar, roller });
  assert.equal(a.mahaller.length, 0);
  assert.equal(a.duvarVar, false);
});

test('mahal çokgeni: yatak odası dört köşeli tek halka; nokta → mahal', () => {
  const { analiz, mahal } = hazirla();
  const y = mahal('YATAK ODASI');
  assert.equal(y.halkalar.length, 1);
  assert.equal(y.halkalar[0].length, 8);
  assert.equal(analiz.mahalBul(7, 6), y.no);
  assert.equal(analiz.mahalBul(2, 2), mahal('SALON').no);
  assert.equal(analiz.mahalBul(5.07, 2), 0, 'duvarın içi mahal değil');
  assert.equal(analiz.mahalBul(-3, -3), 0);
});

test('milimetre çizim de aynı sonucu verir (ölçek)', () => {
  const cizim = dxfOku(ornekDxf());
  for (const l of Object.values(cizim.yollar)) for (const y of l) for (let i = 0; i < y.length; i += 1) y[i] *= 10;
  for (const y of cizim.yazilar) { y.x *= 10; y.y *= 10; y.h *= 10; }
  const a = planAnalizi(cizim, { ...varsayilanAyar(cizim), olcek: 0.001 });
  assert.deepEqual(a.mahaller.map((m) => m.ad), ['YATAK ODASI', 'SALON', 'MUTFAK']);
  yakin(a.mahaller[0].alan, 16.56, 0.25);
});

/* ── Etiketleme ────────────────────────────────────────────────────── */

function proje() {
  const d = bosProje();
  d.plan = { H: 2.8, pencereBoy: 1.5, etiketler: [], adlar: [] };
  return d;
}

test('ID: iki mahal → ayırıcı kayıt, S = ortak duvar × yükseklik, V = alıcı hacmi', () => {
  const { analiz, mahal } = hazirla();
  const d = proje();
  const { kayit, etiket, uyari } = etiketEkle(d, analiz, 'ID', [mahal('SALON').no, mahal('YATAK ODASI').no]);
  assert.equal(kayit.ad, 'ID1'); assert.equal(etiket.ad, 'ID1'); assert.equal(uyari, '');
  assert.equal(d.ayiricilar.length, 1);
  yakin(kayit.S, 3.6 * 2.8, 0.25);
  yakin(kayit.V, 16.56 * 2.8, 0.8);
  assert.equal(kayit.geometri.oda1.ad, 'SALON');
  assert.equal(kayit.geometri.oda2.ad, 'YATAK ODASI');
  assert.equal(kayit.kaynakMekanId, 'konut-yasam-alanlari');
  assert.equal(kayit.aliciMekanId, 'konut-yatak-odalari');
  const tavan = kayit.yanElemanlar.find((y) => y.geometriRolu === 'tabanTavan');
  yakin(tavan.lf, 3.6, 0.08);
  assert.equal(kayit.yanElemanlar.find((y) => y.geometriRolu === 'yanDuvar').lf, 2.8);
});

test('DD: cephe kaydı, pencere plandan; duvar alanı = cephe × yükseklik − pencere', () => {
  const { analiz, mahal } = hazirla();
  const d = proje();
  const { kayit } = etiketEkle(d, analiz, 'DD', [mahal('YATAK ODASI').no]);
  assert.equal(kayit.ad, 'DD1');
  assert.equal(kayit.konum, 'kose');
  assert.equal(kayit.mekanId, 'konut-yatak-odalari');
  const pencereler = kayit.elemanlar.filter((e) => e.tur === 'dograma');
  assert.equal(pencereler.length, 1);
  yakin(pencereler[0].en, 1.2, 0.02); assert.equal(pencereler[0].boy, 1.5);
  yakin(pencereler[0].S, 1.8, 0.04);
  yakin(kayit.elemanlar.find((e) => e.tur === 'duvar').S, 8.2 * 2.8 - 1.8, 0.4);
  yakin(kayit.V, 16.56 * 2.8, 0.8);
});

test('DD: pencere bulunamazsa uyarı verir, örnek pencere kalır', () => {
  const { analiz, mahal } = hazirla();
  const { kayit, uyari } = etiketEkle(proje(), analiz, 'DD', [mahal('MUTFAK').no]);
  assert.match(uyari, /pencere bulunamadı/);
  assert.equal(kayit.elemanlar.filter((e) => e.tur === 'dograma').length, 1);
});

test('DOS: darbe kaydı, hacim ve ölçüler mahalden', () => {
  const { analiz, mahal } = hazirla();
  const d = proje();
  const { kayit } = etiketEkle(d, analiz, 'DOS', [mahal('MUTFAK').no]);
  assert.equal(kayit.ad, 'DOS1');
  yakin(kayit.V, 17.25 * 2.8, 0.8);
  yakin(kayit.geometri.L, 4.6, 0.05); yakin(kayit.geometri.W, 3.75, 0.05);
  assert.equal(kayit.ustMekanId, 'konut-mutfaklar-banyo');
});

test('adlar sırayla verilir; mevcut kayıt adları da sayılır; silinen etiket kaydını götürür', () => {
  const { analiz, mahal } = hazirla();
  const d = proje();
  const s = mahal('SALON').no, y = mahal('YATAK ODASI').no, m = mahal('MUTFAK').no;
  const ilk = etiketEkle(d, analiz, 'ID', [s, y]);
  assert.equal(etiketEkle(d, analiz, 'ID', [s, m]).kayit.ad, 'ID2');
  assert.equal(etiketEkle(d, analiz, 'DD', [s]).kayit.ad, 'DD1');
  d.darbeler.push({ id: 'x', ad: 'dos7' });
  assert.equal(siradakiAd(d, 'DOS'), 'DOS8');
  etiketSil(d, ilk.etiket.id);
  assert.deepEqual(d.ayiricilar.map((a) => a.ad), ['ID2']);
  assert.equal(d.plan.etiketler.length, 2);
  assert.equal(siradakiAd(d, 'ID'), 'ID3');
});

test('ID için tek mahal ya da olmayan mahal hata verir; komşu olmayan çift uyarı verir', () => {
  const { analiz, mahal } = hazirla();
  assert.throws(() => etiketEkle(proje(), analiz, 'ID', [mahal('SALON').no]), /iki mahal/);
  assert.throws(() => etiketEkle(proje(), analiz, 'DD', [99]), /bir mahal/);
  analiz.komsuluklar.length = 0;
  assert.match(etiketEkle(proje(), analiz, 'ID', [1, 2]).uyari, /ortak duvar bulunamadı/);
});

test('etiket mahali noktayla hatırlar; kullanıcı adı korunur; yetim etiket ayıklanır', () => {
  const { analiz, mahal } = hazirla();
  const d = proje();
  const y = mahal('YATAK ODASI');
  mahalAdiVer(d, analiz, y.no, 'EBEVEYN YATAK ODASI');
  assert.equal(y.ad, 'EBEVEYN YATAK ODASI');
  const { etiket } = etiketEkle(d, analiz, 'DD', [y.no]);

  // Yeni analiz (ör. katman rolü değişti): adlar ve etiket yeniden bağlanır
  const yeni = hazirla().analiz;
  adlariUygula(yeni, d.plan);
  assert.equal(etiketMahalleri(yeni, etiket)[0].ad, 'EBEVEYN YATAK ODASI');
  const konum = etiketKonumu(yeni, etiket);
  assert.ok(konum[1] > 7.7 || konum[0] > 9.7, 'DD rozeti cephe üzerinde');

  mahalAdiVer(d, yeni, y.no, '');
  assert.equal(yeni.mahaller[y.no - 1].ad, 'YATAK ODASI');

  d.cepheler.length = 0;             // kayıt hesap sekmesinden silindi
  yetimEtiketleriAyikla(d);
  assert.equal(d.plan.etiketler.length, 0);
});

/* ── Gerçek proje çizimlerinden çıkan durumlar ─────────────────────── */

import { dogramaEtiketi, alanYazisi } from '../js/cekirdek/plan-analiz.js';

/** Metre biriminde, doğrudan çizim nesnesi kuran küçük yardımcı. */
function cizimKur(katmanlar, yazilar = []) {
  const yollar = {}; const tablo = {};
  for (const [ad, liste] of Object.entries(katmanlar)) { yollar[ad] = liste; tablo[ad] = { renk: 7, kapali: false, yol: liste.length }; }
  return { bicim: 1, birimKodu: 6, katmanlar: tablo, yollar, yazilar, sinir: [0, 0, 10, 10] };
}
const kutu = (x1, y1, x2, y2) => [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];

test('bb_ katman adları (wall, bearing, joinery, glass, openning, plaster) tanınır', () => {
  assert.equal(rolTahmini('bb_wall'), 'duvar');
  assert.equal(rolTahmini('bb_bearing'), 'duvar');
  assert.equal(rolTahmini('bb_bearing_hatch'), 'gizle');
  assert.equal(rolTahmini('bb_joinery'), 'pencere');
  assert.equal(rolTahmini('bb_glass'), 'pencere');
  assert.equal(rolTahmini('bb_openning'), 'kapi');
  assert.equal(rolTahmini('bb_plaster'), 'diger', 'sıva engel değil: yazılı alanlar duvardan duvara');
  assert.equal(rolTahmini('bb_objects'), 'diger');
});

test('doğrama etiketi ve alan yazısı ayrıştırılır', () => {
  assert.deepEqual(dogramaEtiketi('P1:60/190'), { kod: 'P1', en: 0.6, boy: 1.9 });
  assert.deepEqual(dogramaEtiketi('GK1:150/220'), { kod: 'GK1', en: 1.5, boy: 2.2 });
  assert.equal(dogramaEtiketi('SALON'), null);
  assert.equal(dogramaEtiketi('A:46.55'), null);
  assert.deepEqual(alanYazisi('BANYO ALAN :4,84'), { ad: 'BANYO', alan: 4.84 });
  assert.deepEqual(alanYazisi('ÇOCUK ODASI 1 ALAN :15,54'), { ad: 'ÇOCUK ODASI 1', alan: 15.54 });
  assert.equal(alanYazisi('KLİMA DIŞ ÜNİTE ALANI'), null);
  assert.equal(metniTemizle('\\pi10.3;ÇAMAŞIR \\pi9.8;MAKİNASI'), 'ÇAMAŞIR MAKİNASI');
});

test('birkaç santimetrelik çizim açıklığı mahali dışarıya sızdırmaz', () => {
  // 4 × 3 m oda; sağ duvarın alt ucu ile alt duvar arasında 3 cm açıklık
  const c = cizimKur({ DUVAR: [[0, 0, 4, 0], [0, 0, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0.03]] });
  const a = planAnalizi(c, varsayilanAyar(c));
  assert.equal(a.mahaller.length, 1);
  yakin(a.mahaller[0].alan, 12, 0.2);
  // 20 cm'lik açıklık ise gerçekten açıktır
  const c2 = cizimKur({ DUVAR: [[0, 0, 4, 0], [0, 0, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0.2]] });
  assert.equal(planAnalizi(c2, varsayilanAyar(c2)).mahaller.length, 0);
});

test('serbest biten bölme duvarı karşı duvara uzatılır (kapısız geçit iki mahal eder)', () => {
  // 6 × 4 m; x = 3'te alttan 2,8 m çıkan 10 cm'lik bölme, üstte 1,2 m geçit
  const c = cizimKur({ DUVAR: [kutu(0, 0, 6, 4), kutu(3, 0, 3.1, 2.8)] });
  const a = planAnalizi(c, varsayilanAyar(c));
  assert.equal(a.mahaller.length, 2);
  yakin(a.mahaller[0].alan + a.mahaller[1].alan, 24 - 0.4, 0.4);
  assert.equal(planAnalizi(c, { ...varsayilanAyar(c), kapiKapat: false }).mahaller.length, 1);
});

test('hizası tutmayan duvar uçları eşleştirilmez (koridoru bölen eğik çizgi olmaz)', () => {
  // Koridorun iki yanında, birbirinin karşısına düşmeyen (50 cm kaçık) iki duvar ucu
  const c = cizimKur({ DUVAR: [kutu(0, 0, 8, 5), [2, 0, 2, 1.5, 2.2, 1.5, 2.2, 0], [2.5, 5, 2.5, 3.2, 2.7, 3.2, 2.7, 5]] });
  const a = planAnalizi(c, varsayilanAyar(c));
  assert.equal(a.mahaller.length, 1, 'tek mahal: uçlar karşılıklı değil');
});

test('alan yazılı planda ad ve yazılı alan okunur; tefriş yazısı ad olmaz; ayrı "A:" alanı eşleşir', () => {
  const c = cizimKur({ bb_wall: [kutu(0, 0, 4, 3), kutu(4, 0, 9, 3), kutu(9, 0, 12, 3), kutu(12, 0, 15, 3)] }, [
    { k: 'bb_line', x: 1, y: 1.5, h: 0.1, m: 'BANYO ALAN :12,00' },
    { k: 'bb_objects', x: 1, y: 0.5, h: 0.3, m: 'ÇAMAŞIR MAKİNASI' },
    { k: 'bb_line', x: 5, y: 1.5, h: 0.1, m: 'AÇIK MUTFAK SALON' },
    { k: 'bb_line', x: 5, y: 1.2, h: 0.1, m: 'A:15.00' },
    { k: 'bb_line', x: 10, y: 1.5, h: 0.1, m: 'KİLER ALAN :9,00' },
    { k: 'bb_line', x: 13, y: 1.5, h: 0.1, m: 'OFİS ALAN :9,00' },
    { k: 'bb_line', x: 13, y: 2.5, h: 0.2, m: 'K1:90/210' },
  ]);
  const a = planAnalizi(c, varsayilanAyar(c));
  const m = Object.fromEntries(a.mahaller.map((x) => [x.ad, x]));
  assert.deepEqual(Object.keys(m).sort(), ['AÇIK MUTFAK SALON', 'BANYO', 'KİLER', 'OFİS']);
  assert.equal(m.BANYO.yaziliAlan, 12);
  assert.equal(m['AÇIK MUTFAK SALON'].yaziliAlan, 15);
  yakin(m.BANYO.alan, 12, 0.15);
});

test('pencere yüksekliği ve tipi doğrama etiketinden gelir; DD kaydına yazılır', () => {
  // 4 × 3 m oda, üst duvarda 0,6 m pencere (doğrama katmanı) ve yanında "P1:60/190"
  const c = cizimKur({
    bb_wall: [kutu(0, 0, 4, 3), kutu(-0.2, -0.2, 4.2, 3.2)],
    bb_joinery: [kutu(1.7, 3.0, 2.3, 3.2), [1.7, 3.1, 2.3, 3.1]],
  }, [{ k: 'bb_line', x: 1.6, y: 2.6, h: 0.12, m: 'P1:60/190' }, { k: 'bb_line', x: 1, y: 1.5, h: 0.1, m: 'ODA' }]);
  const a = planAnalizi(c, varsayilanAyar(c));
  assert.equal(a.mahaller.length, 1);
  assert.deepEqual(a.mahaller[0].pencereler.map((p) => [p.kod, p.en, p.boy]), [['P1', 0.6, 1.9]]);
  const d = proje();
  const { kayit } = etiketEkle(d, a, 'DD', [1]);
  const pencere = kayit.elemanlar.find((e) => e.tur === 'dograma');
  assert.equal(pencere.ad, 'P1 (60/190)');
  assert.equal(pencere.boy, 1.9);
  yakin(pencere.S, 1.14, 0.01);
});
