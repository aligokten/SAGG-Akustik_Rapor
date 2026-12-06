import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as RD from '../js/veri/rapor-dogrulama.js';
import { ornekProje } from '../js/durum.js';
import { kapakSayfasi } from '../js/arayuz/rapor-kapak.js';
import { oturumGecerli, DOGRULAMA_SUNUCUSU } from '../masaustu/yardimcilar.js';

test('doğrulama kodu XXXX-XXXX-XXXX biçiminde, karıştırılabilir harf yok', () => {
  for (let i = 0; i < 200; i += 1) {
    const k = RD.kodUret();
    assert.ok(RD.kodGecerli(k), k);
    assert.doesNotMatch(k, /[01OILU]/);
  }
  assert.equal(RD.kodGecerli('abcd-efgh-jkmn'), false);
  assert.equal(RD.kodGecerli('ABCD-EFGH'), false);
});

test('kodlar tekrarlanmıyor (rastgele)', () => {
  const kume = new Set(Array.from({ length: 2000 }, () => RD.kodUret()));
  assert.equal(kume.size, 2000);
});

test('doğrulama adresi ve kâğıttaki kısa yazım', () => {
  assert.equal(RD.dogrulamaAdresi('ABCD-EFGH-JKMN'), 'https://akustik.saggplus.com/dogrula/ABCD-EFGH-JKMN');
  assert.ok(RD.dogrulamaAdresi('X').startsWith(RD.DOGRULAMA_SUNUCUSU));
  assert.equal(DOGRULAMA_SUNUCUSU, RD.DOGRULAMA_SUNUCUSU, 'masaüstü ve web aynı sunucuyu kullanır');
});

test('kod rapor gösterilince bir kez üretilir, sonra değişmez', () => {
  const d = ornekProje();
  let n = 0;
  const uret = () => `AAAA-BBBB-CCC${++n + 1}`;
  const ilk = RD.dogrulamaHazirla(d, uret).kod;
  assert.equal(RD.dogrulamaHazirla(d, uret).kod, ilk);
});

test('yüklenmemiş rapor değişse de kod korunur; yüklenmiş rapor değişince yeni kod', () => {
  const d = ornekProje();
  const kodlar = ['AAAA-AAAA-AAA2', 'BBBB-BBBB-BBB2', 'CCCC-CCCC-CCC2'];
  const uret = () => kodlar.shift();
  RD.dogrulamaHazirla(d, uret);
  d.proje.ad = 'değişti';
  let r = RD.disaAktarimaHazirla(d, uret);
  assert.equal(r.yeni, false);
  assert.equal(d.dogrulama.kod, 'AAAA-AAAA-AAA2', 'henüz kimse görmedi: aynı kod');

  d.dogrulama.yuklendi = '2026-12-06T10:00:00Z';
  r = RD.disaAktarimaHazirla(d, uret);
  assert.equal(r.yeni, false, 'içerik aynıyken yeniden basmak kodu değiştirmez');
  assert.equal(d.dogrulama.kod, 'AAAA-AAAA-AAA2');

  d.ayiricilar[0].ad = 'revize';
  r = RD.disaAktarimaHazirla(d, uret);
  assert.equal(r.yeni, true);
  assert.equal(d.dogrulama.kod, 'BBBB-BBBB-BBB2');
  assert.equal(d.dogrulama.yuklendi, null);
});

test('içerik özeti doğrulama bilgisinden ve proje kimliğinden etkilenmez', () => {
  const d = ornekProje();
  const o1 = RD.icerikOzeti(d);
  d.dogrulama = { kod: 'X', yuklendi: 'y' };
  d.kimlik = 'p1';
  assert.equal(RD.icerikOzeti(d), o1);
  d.proje.notlar = 'farklı';
  assert.notEqual(RD.icerikOzeti(d), o1);
});

test('doğrulama etiketi istenen cümle', () => {
  assert.equal(
    RD.etiketMetni({ tarih: '2026-12-04', uzman: 'Ali Gökten' }),
    'Bu akustik hesap raporu 04.12.2026 tarihinde SAGG AKUSTİK HESAP PROGRAMI © kullanılarak '
    + 'Akustik Uzmanı Ali Gökten tarafından hazırlanmıştır.');
  assert.match(RD.etiketMetni({}), /raporu — tarihinde .* Uzmanı — tarafından/);
});

test('yükleme künyesi proje künyesinden gelir', () => {
  const d = ornekProje();
  d.proje.akustikUzman = ' Ali Gökten ';
  d.dogrulama = { kod: 'ABCD-EFGH-JKMN' };
  assert.deepEqual(RD.yuklemeKunyesi(d, '1.11.0'), {
    kod: 'ABCD-EFGH-JKMN', projeAd: d.proje.ad, raporKodu: d.proje.kod || '',
    uzman: 'Ali Gökten', tarih: d.proje.tarih, uygulamaSurumu: '1.11.0',
  });
});

test('QR SVG: kare, beyaz zeminli, tek path, sürüm 4 (33 modül + kenar)', () => {
  const svg = RD.qrSvg(RD.dogrulamaAdresi('ABCD-EFGH-JKMN'));
  assert.match(svg, /^<svg[^>]+viewBox="0 0 37 37"/);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.match(svg, /<rect width="37" height="37" fill="#fff"\/>/);
  assert.equal(svg, RD.qrSvg(RD.dogrulamaAdresi('ABCD-EFGH-JKMN')), 'aynı adres aynı QR');
  assert.notEqual(svg, RD.qrSvg(RD.dogrulamaAdresi('ABCD-EFGH-JKMP')));
});

test('kapakta doğrulama bloğu: QR ve kod', () => {
  const p = ornekProje().proje;
  const html = kapakSayfasi(p, { kod: 'ABCD-EFGH-JKMN' });
  assert.match(html, /kapak-dogrulama/);
  assert.match(html, /<svg class="kapak-qr"/);
  assert.match(html, /ABCD-EFGH-JKMN/);
  assert.doesNotMatch(kapakSayfasi(p), /kapak-dogrulama/, 'kod yoksa blok yok');
});

test('masaüstü doğrulama oturumu bitişine 5 dk kala geçersiz sayılır', () => {
  const simdi = 1_000_000_000;
  assert.equal(oturumGecerli({ token: 't', bitis: simdi + 10 * 60_000 }, simdi), true);
  assert.equal(oturumGecerli({ token: 't', bitis: simdi + 60_000 }, simdi), false);
  assert.equal(oturumGecerli({ bitis: simdi + 10 * 60_000 }, simdi), false);
  assert.equal(oturumGecerli(null, simdi), false);
});
