import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as AKU from '../js/veri/aku-bicimi.js';
import { ornekProje } from '../js/durum.js';

const proje = () => ({ ...ornekProje(), kimlik: 'p-test' });

test('.aku gidiş-dönüş: proje birebir geri gelir, zarf bilgileri taşınır', async () => {
  const p = proje();
  const baytlar = await AKU.akuYaz(p, { uygulamaSurumu: '9.9.9', simdi: new Date('2026-12-04T09:15:00Z') });
  const { proje: geri, bicim, zarf } = await AKU.akuOku(baytlar);
  assert.equal(bicim, 'aku');
  assert.deepEqual(geri, JSON.parse(JSON.stringify(p)));
  assert.equal(zarf.bicim, AKU.BICIM);
  assert.equal(zarf.surum, AKU.BICIM_SURUMU);
  assert.equal(zarf.uygulamaSurumu, '9.9.9');
  assert.equal(zarf.kaydedilme, '2026-12-04T09:15:00.000Z');
});

test('.aku gzip ile sıkıştırılır ve JSON\'dan belirgin küçüktür', async () => {
  const p = proje();
  const baytlar = await AKU.akuYaz(p);
  assert.equal(baytlar[0], 0x1f);
  assert.equal(baytlar[1], 0x8b);
  const json = new TextEncoder().encode(JSON.stringify(p, null, 2)).length;
  assert.ok(baytlar.length * 3 < json, `aku ${baytlar.length} B, json ${json} B`);
});

test('sıkıştırılmamış .aku da okunur', async () => {
  const baytlar = await AKU.akuYaz(proje(), { sikistir: false });
  assert.equal(String.fromCharCode(baytlar[0]), '{');
  const { proje: geri, bicim } = await AKU.akuOku(baytlar);
  assert.equal(bicim, 'aku');
  assert.equal(geri.kimlik, 'p-test');
});

test('eski .json proje dosyası (zarfsız) açılmaya devam eder', async () => {
  const p = proje();
  const eski = new TextEncoder().encode(JSON.stringify(p, null, 2));
  const { proje: geri, bicim, zarf } = await AKU.akuOku(eski.buffer);
  assert.equal(bicim, 'json');
  assert.equal(zarf, null);
  assert.equal(geri.proje.ad, p.proje.ad);
});

test('BOM ile başlayan JSON okunur', async () => {
  const b = new TextEncoder().encode('﻿' + JSON.stringify({ proje: { ad: 'X' } }));
  assert.equal((await AKU.akuOku(b)).proje.proje.ad, 'X');
});

test('bozuk dosyalar anlaşılır hata verir', async () => {
  await assert.rejects(AKU.akuOku(new TextEncoder().encode('bu bir proje değil')), AKU.AkuHatasi);
  await assert.rejects(AKU.akuOku(new Uint8Array([0x1f, 0x8b, 1, 2, 3, 4])), /bozuk/);
  const zarfsiz = new TextEncoder().encode(JSON.stringify({ bicim: AKU.BICIM, surum: 1 }));
  await assert.rejects(AKU.akuOku(zarfsiz), /proje verisi yok/);
});

test('daha yeni biçim sürümüyle yazılmış dosya güncelleme ister', async () => {
  const b = new TextEncoder().encode(JSON.stringify({
    bicim: AKU.BICIM, surum: AKU.BICIM_SURUMU + 1, uygulamaSurumu: '5.0.0', proje: {} }));
  await assert.rejects(AKU.akuOku(b), /daha yeni.*5\.0\.0.*güncelleyin/s);
});

test('dosya adı: Türkçe korunur, yasak karakterler atılır, uzantı .aku', () => {
  assert.equal(AKU.dosyaAdi('Birgilli Konutları — B/Blok'), 'Birgilli Konutları BBlok.aku');
  assert.equal(AKU.dosyaAdi(''), 'akustik-proje.aku');
  assert.equal(AKU.dosyaAdi('A:*?"<>|'), 'A.aku');
});
