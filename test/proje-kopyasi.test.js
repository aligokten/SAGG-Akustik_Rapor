import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PK from '../js/veri/proje-kopyasi.js';
import * as RD from '../js/veri/rapor-dogrulama.js';
import { ornekProje } from '../js/durum.js';

const onayli = () => {
  const d = ornekProje();
  d.kimlik = 'p-eski';
  d.proje.belgeNo = 'EK10-7';
  d.dogrulama = { kod: 'AAAA-AAAA-AAA2', ozet: 'x', yuklendi: '2026-12-06T10:00:00Z' };
  return d;
};

test('kopya yeni kimlik ve yeni QR kodu alır; kaynak değişmez', () => {
  const d = onayli();
  const once = JSON.stringify(d);
  const y = PK.projeKopyasi(d, { ad: ' Yeni Ev ', kod: 'R-2', bugun: new Date(2026, 11, 24, 0, 30) });
  assert.notEqual(y.kimlik, d.kimlik);
  assert.ok(RD.kodGecerli(y.dogrulama.kod));
  assert.notEqual(y.dogrulama.kod, d.dogrulama.kod);
  assert.equal(y.dogrulama.yuklendi, null);
  assert.equal(y.proje.ad, 'Yeni Ev');
  assert.equal(y.proje.kod, 'R-2');
  assert.equal(y.proje.belgeNo, '');
  assert.equal(y.proje.tarih, '2026-12-24', 'yerel gün');
  assert.deepEqual(y.ayiricilar, d.ayiricilar, 'hesaplar korunur');
  y.ayiricilar[0].ad = 'değişti';
  assert.equal(JSON.stringify(d), once);
});

test('yeni dijital kimlik yalnızca kodu değiştirir ve dışa aktarımda korunur', () => {
  const d = onayli();
  const ozet = RD.icerikOzeti(d);
  const kodlar = ['AAAA-AAAA-AAA2', 'BBBB-BBBB-BBB2'];
  PK.yeniDijitalKimlik(d, () => kodlar.shift());
  assert.deepEqual(d.dogrulama, { kod: 'BBBB-BBBB-BBB2', ozet: '', yuklendi: null });
  assert.equal(d.kimlik, 'p-eski');
  assert.equal(RD.icerikOzeti(d), ozet);
  assert.equal(RD.disaAktarimaHazirla(d).yeni, false);
  assert.equal(d.dogrulama.kod, 'BBBB-BBBB-BBB2');
});

test('raporu alınmış proje tanınır', () => {
  assert.equal(PK.raporuAlinmis(onayli()), true);
  assert.equal(PK.raporuAlinmis({ dogrulama: { kod: 'AAAA-AAAA-AAA2', ozet: '', yuklendi: null } }), false);
  assert.equal(PK.raporuAlinmis({}), false);
});

test('yeniden adlandırılmış dosya tanınır', () => {
  const d = { proje: { ad: 'Çamlık: Evleri' } };
  assert.equal(PK.yeniDosyaAdi(d, 'Çamlık Evleri.aku'), '');
  assert.equal(PK.yeniDosyaAdi(d, 'Çamlık Evleri (2).aku'), '', 'tarayıcının eklediği sıra no');
  assert.equal(PK.yeniDosyaAdi(d, 'Çamlık Evleri.aku'.normalize('NFD')), '', 'macOS ayrışık Unicode');
  assert.equal(PK.yeniDosyaAdi(d, 'Yalı Evleri.aku'), 'Yalı Evleri');
  assert.equal(PK.yeniDosyaAdi(d, 'baska.json'), '');
  assert.equal(PK.yeniDosyaAdi({ proje: { ad: '' } }, 'akustik-proje.aku'), '');
});
