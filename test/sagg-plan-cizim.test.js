import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bosProje } from '../js/durum.js';
import { projeyiHesapla } from '../js/hesap.js';
import { planAnalizi } from '../js/cekirdek/plan-analiz.js';
import { etiketEkle } from '../js/cekirdek/plan-etiket.js';
import { raporSayfalari } from '../js/arayuz/sekme-rapor.js';
import { alanDegisti, bagla, cizimAyarla, dosyaYukle, eylem } from '../js/arayuz/sekme-plan.js';
import { saggPlanDxf, dograma, donati, ekle, cizgi, blok } from './yardimci/sagg-plan-dxf.js';

const kapi = '#8d6e63', pencere = '#1c7ed6', duvar = '#111418', diger = '#b9bec7';
const bos = () => {};

// Canvas komutlarını kaydet. Her moveTo ayrı bir DXF yoludur.
// Üretimdeki bagla ve plan-rapora-ekle üzerinden iki çizimi de çalıştır.
class Yol {
  parcalar = [];
  moveTo(x, y) { this.parcalar.push([x, y]); }
  lineTo(x, y) { this.parcalar.at(-1).push(x, y); }
  closePath() {}
}

function tuval() {
  const ctx = {
    cizgiler: [], metinler: [],
    fillRect() { this.cizgiler = []; this.metinler = []; },
    setTransform: bos, save: bos, restore: bos, setLineDash: bos, fill: bos,
    beginPath: bos, moveTo: bos, arcTo: bos, closePath: bos,
    transform(...m) { this.matris = m; },
    fillText(s) { this.metinler.push(s); },
    measureText: () => ({ width: 20 }),
    stroke(yol) {
      for (const n of yol?.parcalar || []) this.cizgiler.push({ n, renk: this.strokeStyle, en: this.lineWidth });
    },
  };
  return {
    ctx, getContext: () => ctx, addEventListener: bos,
    parentElement: { getBoundingClientRect: () => ({ width: 880, height: 560 }) },
    toDataURL(tur, kalite) {
      assert.equal(tur, 'image/jpeg');
      assert.equal(kalite, 0.9);
      return 'data:image/jpeg;base64,VEVTVA==';
    },
  };
}

function kur(t, ekler, bloklar) {
  const ekran = tuval(), rapor = tuval(), durum = bosProje();
  const ortam = {
    window: { devicePixelRatio: 2 }, document: { createElement: () => rapor },
    Path2D: Yol, ResizeObserver: class { observe() {} disconnect() {} }, alert: bos,
  };
  for (const [ad, deger] of Object.entries(ortam)) {
    const eski = Object.getOwnPropertyDescriptor(globalThis, ad);
    t.after(() => {
      if (eski) Object.defineProperty(globalThis, ad, eski);
      else delete globalThis[ad];
    });
    globalThis[ad] = deger;
  }
  t.after(() => cizimAyarla(null));
  const veri = new TextEncoder().encode(saggPlanDxf(ekler, bloklar));
  const c = dosyaYukle(durum, veri, 'sagg.dxf');
  const kok = { querySelector: (s) => s === '#plan-tuval' ? ekran : null };
  const api = { ciz: () => bagla(kok, durum, api) };
  api.ciz();
  return {
    c, durum, ekran: ekran.ctx, rapor, ciz: api.ciz,
    uygula: (ad) => eylem(ad, {}, durum, api),
    degistir: (dataset, value) => alanDegisti({ dataset, value }, durum, api),
  };
}

function kontrol(ctx, c, katman, i, renk, olcek = 0.01) {
  const n = c.yollar[katman][i].map((v) => v * olcek);
  const eslesen = ctx.cizgiler.filter((p) => p.n.length === n.length && p.n.every((v, j) => v === n[j]));
  assert.deepEqual(eslesen.map((p) => p.renk), renk ? [renk] : [], katman + ' yol ' + i);
}

test('SAGG: tek katmanda kapı, serbest çizgi, iç içe pencere ve kasa birer kez çizilir', (t) => {
  const { c, ekran, durum } = kur(t);
  assert.equal(durum.plan.roller[dograma], 'sagg');
  kontrol(ekran, c, dograma, 0, kapi);
  kontrol(ekran, c, dograma, 1, '#596c7b');
  kontrol(ekran, c, dograma, 2, pencere);
  kontrol(ekran, c, dograma, 3, pencere);
  kontrol(ekran, c, 'SG-KONTUR', 0, duvar);
});

test('SG-DONATI: açılış yayı görünür, tefriş gizli kalır, Gizle yayı da kaldırır', (t) => {
  const { c, ekran, degistir } = kur(t);
  assert.ok(c.yollar[donati][0].length > 4);
  kontrol(ekran, c, donati, 0, kapi);
  kontrol(ekran, c, donati, 1, null);
  degistir({ planRol: donati }, 'gizle');
  kontrol(ekran, c, donati, 0, null);
});

test('Elle rol, gizleme, otomatiğe dönüş ve ölçek değişikliği önbelleği yeniler', (t) => {
  const { c, ekran, degistir } = kur(t);
  for (const [rol, renk] of [['gizle', null], ['pencere', pencere], ['kapi', kapi], ['diger', diger], ['duvar', duvar]]) {
    degistir({ planRol: dograma }, rol);
    for (const i of [0, 1, 2, 3]) kontrol(ekran, c, dograma, i, renk);
  }
  degistir({ planRol: dograma }, 'sagg');
  degistir({ planAlan: 'olcek' }, '0.001');
  kontrol(ekran, c, dograma, 0, kapi, 0.001);
  kontrol(ekran, c, dograma, 2, pencere, 0.001);
  kontrol(ekran, c, dograma, 2, null);
});

test('JSON dönüşü: karma duvar katmanı, 90° pencere ve SG3 görünüşü ayrılır', (t) => {
  const k = 'SG-KONTUR';
  const { c, ciz, ekran } = kur(t, [
    ekle(k, 'SG2_D_P_SURME', 500, 80), 50, 90, ekle(k, 'SG3_V_K01_01', 100, 100),
  ], [blok('SG3_V_K01_01', cizgi('0', 0, 0, 80, 210))]);
  cizimAyarla(JSON.parse(JSON.stringify(c)));
  ciz();
  kontrol(ekran, c, k, 0, duvar);
  kontrol(ekran, c, k, 5, pencere);
  kontrol(ekran, c, k, 7, diger);
});

test('Çok durumlu aile görünür, belirsiz kasa ve kapı cam alanını artırmaz', (t) => {
  const yazi = (s) => [0, 'TEXT', 8, 'SG-ACIKLAMA', 10, 0, 20, 0, 40, 9, 1, s];
  const { c, ekran, durum } = kur(t, [ekle(dograma, 'SG2_D_SABIT', 10, 400)], [
    blok('SG2_D_SABIT', cizgi('0', 0, 0, 120, 0), yazi('P01 120/140'), yazi('P01 150/140')),
  ]);
  kontrol(ekran, c, dograma, 4, '#596c7b');
  assert.deepEqual(planAnalizi(c, durum.plan).mahaller[0].pencereler.map((p) => p.en), [1.2]);
});

test('Blok dizini olmayan eski çizim görünür, yeni çizim eski yolları kullanmaz', (t) => {
  const { c, ciz, ekran } = kur(t);
  const eski = structuredClone(c);
  delete eski.yolBloklari;
  cizimAyarla(eski);
  ciz();
  kontrol(ekran, c, dograma, 2, '#596c7b');
  kontrol(ekran, c, donati, 0, null);
});

test('Yakınlaştırılmış plan ve JPEG aynı yolları, kalınlıkları ve DD etiketini taşır', (t) => {
  const { c, durum, ekran, rapor, uygula, ciz } = kur(t);
  const { kayit } = etiketEkle(durum, planAnalizi(c, durum.plan), 'DD', [1]);
  assert.deepEqual(kayit.elemanlar.filter((e) => e.tur === 'dograma').map((e) => e.S), [1.68]);
  const once = structuredClone({ c, plan: durum.plan, cepheler: durum.cepheler });
  ciz();
  uygula('plan-yakin');
  const onizleme = structuredClone(ekran.cizgiler), matris = ekran.matris;
  uygula('plan-rapora-ekle');
  assert.deepEqual({ c, plan: durum.plan, cepheler: durum.cepheler }, once);
  assert.deepEqual([rapor.width, rapor.height], [2200, 1400]);
  kontrol(rapor.ctx, c, dograma, 0, kapi);
  kontrol(rapor.ctx, c, dograma, 2, pencere);
  kontrol(rapor.ctx, c, donati, 0, kapi);
  kontrol(rapor.ctx, c, donati, 1, null);
  assert.ok(rapor.ctx.metinler.includes('DD1'));
  assert.ok(rapor.ctx.matris.every((v, i) => Math.abs(v - matris[i] * 2.5) < 1e-8));
  assert.equal(rapor.ctx.cizgiler.length, onizleme.length);
  rapor.ctx.cizgiler.forEach(({ n, renk, en }, i) => {
    assert.deepEqual([n, renk], [onizleme[i].n, onizleme[i].renk]);
    assert.ok(Math.abs(en - onizleme[i].en) < 1e-10);
  });
  const [g] = durum.onbolum.gorseller;
  assert.equal(g.tur, 'katPlani');
  const pafta = raporSayfalari(durum, projeyiHesapla(durum)).find((p) => p.id === 'paftalar');
  assert.ok(pafta.html.includes('<img src="' + g.veri + '"'));
});
