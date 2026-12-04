import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as SP from '../js/veri/son-projeler.js';
import { bellekDeposu } from '../js/veri/idb-depo.js';
import { bosProje, ornekProje } from '../js/durum.js';

let ozet, veri;
beforeEach(async () => {
  ozet = bellekDeposu('kimlik');
  veri = bellekDeposu('kimlik');
  SP.depolariAyarla(ozet, veri);
  await SP.yukle();
});

function adli(ad) {
  const d = bosProje();
  d.proje.ad = ad;
  SP.kimlikAta(d);
  return d;
}

test('boş, dokunulmamış proje listeye girmez; ad verilince girer', async () => {
  const d = bosProje();
  SP.kimlikAta(d);
  assert.equal(SP.anlamliMi(d), false);
  assert.equal(await SP.kaydet(d), null);
  assert.equal(SP.sonProjeler().length, 0);

  d.proje.ad = 'Birgilli Konutları';
  await SP.kaydet(d);
  assert.equal(SP.sonProjeler().length, 1);
  assert.equal(SP.sonProjeler()[0].ad, 'Birgilli Konutları');
});

test('adsız proje ilk bileşenle listeye girer', () => {
  const d = bosProje();
  d.ayiricilar.push({ id: 'a1' });
  assert.equal(SP.anlamliMi(d), true);
});

test('kimlik kalıcıdır; aynı proje ikinci kez kaydedilince kart çoğalmaz', async () => {
  const d = adli('A');
  const k = d.kimlik;
  SP.kimlikAta(d);
  assert.equal(d.kimlik, k);
  await SP.kaydet(d);
  d.proje.ad = 'A (rev)';
  await SP.kaydet(d);
  assert.equal(SP.sonProjeler().length, 1);
  assert.equal(SP.sonProjeler()[0].ad, 'A (rev)');
});

test('tam veri ayrı depoda saklanır ve geri açılır; özet hafiftir', async () => {
  const d = ornekProje();
  d.kimlik = SP.ORNEK_KIMLIK;
  await SP.kaydet(d, { onizleme: 'data:image/jpeg;base64,AAA' });
  const o = SP.ozetBul(SP.ORNEK_KIMLIK);
  assert.equal(o.ornek, true);
  assert.equal(o.onizleme, 'data:image/jpeg;base64,AAA');
  assert.ok(!('durum' in o), 'özet proje verisini taşımaz');
  assert.ok(o.bilesen.ayirici > 0);

  const geri = await SP.veriAl(SP.ORNEK_KIMLIK);
  assert.deepEqual(geri, JSON.parse(JSON.stringify(d)));
});

test('liste yeniden açılışta depodan gelir', async () => {
  await SP.kaydet(adli('Kalıcı'));
  SP.depolariAyarla(ozet, veri);
  await SP.yukle();
  assert.deepEqual(SP.sonProjeler().map((x) => x.ad), ['Kalıcı']);
});

test('açılma tarihi yalnızca açılışta, değişiklik tarihi her kayıtta tazelenir', async () => {
  const d = adli('T');
  await SP.kaydet(d, { acildi: true, simdi: new Date('2026-12-01T09:00:00Z') });
  await SP.kaydet(d, { simdi: new Date('2026-12-02T10:00:00Z') });
  let o = SP.ozetBul(d.kimlik);
  assert.equal(o.acilma, '2026-12-01T09:00:00.000Z');
  assert.equal(o.guncelleme, '2026-12-02T10:00:00.000Z');
  assert.equal(o.olusturma, '2026-12-01T09:00:00.000Z');
  await SP.kaydet(d, { acildi: true, simdi: new Date('2026-12-03T08:00:00Z') });
  o = SP.ozetBul(d.kimlik);
  assert.equal(o.acilma, '2026-12-03T08:00:00.000Z');
});

test('sıralama: sabitlenenler başta, sonra son açılan; ada göre Türkçe sıralama', async () => {
  const a = adli('Çınar'); const b = adli('Ada'); const c = adli('Zeytin');
  await SP.kaydet(a, { acildi: true, simdi: new Date('2026-12-01') });
  await SP.kaydet(b, { acildi: true, simdi: new Date('2026-12-03') });
  await SP.kaydet(c, { acildi: true, simdi: new Date('2026-12-02') });
  assert.deepEqual(SP.sirala(SP.sonProjeler(), 'acilma').map((x) => x.ad), ['Ada', 'Zeytin', 'Çınar']);
  assert.deepEqual(SP.sirala(SP.sonProjeler(), 'ad').map((x) => x.ad), ['Ada', 'Çınar', 'Zeytin']);
  await SP.sabitle(a.kimlik, true);
  assert.deepEqual(SP.sirala(SP.sonProjeler(), 'acilma').map((x) => x.ad), ['Çınar', 'Ada', 'Zeytin']);
  // sabitleme kayıt güncellemesinde korunur
  await SP.kaydet(a);
  assert.equal(SP.ozetBul(a.kimlik).sabit, true);
});

test('listeden kaldırmak iki depodan da siler', async () => {
  const d = adli('Sil');
  await SP.kaydet(d);
  await SP.sil(d.kimlik);
  assert.equal(SP.sonProjeler().length, 0);
  assert.equal(ozet.kayitlar.size, 0);
  assert.equal(veri.kayitlar.size, 0);
  assert.equal(await SP.veriAl(d.kimlik), null);
});

test('sınır aşılınca sabitlenmemiş en eski kayıt düşer, sabitlenen kalır', async () => {
  const ilk = adli('ilk');
  await SP.kaydet(ilk, { acildi: true, simdi: new Date('2020-01-01') });
  await SP.sabitle(ilk.kimlik, true);
  const ikinci = adli('ikinci');
  await SP.kaydet(ikinci, { acildi: true, simdi: new Date('2020-01-02') });
  for (let i = 0; i < SP.EN_FAZLA; i++) {
    await SP.kaydet(adli(`p${i}`), { acildi: true, simdi: new Date(Date.UTC(2021, 0, 1 + i)) });
  }
  const adlar = SP.sonProjeler().map((x) => x.ad);
  assert.ok(adlar.includes('ilk'), 'sabitlenen kalır');
  assert.ok(!adlar.includes('ikinci'), 'en eski sabitsiz düşer');
  assert.equal(SP.sonProjeler().filter((x) => !x.sabit).length, SP.EN_FAZLA);
});

test('Türkçe tarih metni', () => {
  const t = new Date(2026, 11, 4, 9, 5); // 4 Aralık 2026 Cuma
  assert.equal(SP.tarihMetni(t.toISOString()), '4 Aralık 2026 Cuma 09:05');
  assert.equal(SP.tarihMetni('bozuk'), '');
});

test('görünen ad ve arama anahtarı', () => {
  assert.equal(SP.gorunenAd({ ad: '' }), 'Adsız proje');
  assert.equal(SP.gorunenAd({ ad: '', ornek: true }), 'Örnek proje');
  assert.match(SP.aramaAnahtari({ ad: 'X', kod: 'ID1', yer: 'Milas / Muğla', dosyaAdi: 'x.json' }), /Milas.*x\.json/);
});

test('depo yoksa liste boş ve kullanılamaz; kayıt sessizce atlanır', async () => {
  SP.depolariAyarla(null, null);
  await SP.yukle();
  assert.equal(SP.kullanilabilir(), false);
  assert.equal(await SP.kaydet(adli('x')), null);
});
