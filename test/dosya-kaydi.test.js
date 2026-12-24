import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProjeDosyalari, akuUzantisi, guvenliYaz } from '../masaustu/proje-dosyalari.js';
import { menuSablonu } from '../masaustu/yardimcilar.js';
import * as DK from '../js/veri/dosya-kaydi.js';
import * as PK from '../js/veri/proje-kopyasi.js';
import { akuYaz, akuOku } from '../js/veri/aku-bicimi.js';

const klasor = () => fs.mkdtemp(path.join(os.tmpdir(), 'sagg-'));

test('masaüstü: kayıt aynı dosyanın üzerine yazılır ve bağ yeniden açılışta kalır', async () => {
  const k = await klasor();
  const yol = path.join(k, 'Yalı Evleri.aku');
  const a = new ProjeDosyalari(path.join(k, 'bag.json'));
  assert.equal(await a.bul('p1'), null);
  await a.yaz('p1', yol, 'bir');
  await a.yaz('p1', yol, 'iki');
  assert.equal(await fs.readFile(yol, 'utf8'), 'iki');
  assert.deepEqual((await fs.readdir(k)).sort(), ['Yalı Evleri.aku', 'bag.json'], 'geçici dosya kalmaz');
  assert.deepEqual(await new ProjeDosyalari(path.join(k, 'bag.json')).bul('p1'), { yol, durum: 'hazir' });
});

test('masaüstü: silinen ve dışarıda değişen dosya fark edilir', async () => {
  const k = await klasor();
  const yol = path.join(k, 'a.aku');
  const a = new ProjeDosyalari(path.join(k, 'bag.json'));
  await a.yaz('p1', yol, 'x');
  await fs.utimes(yol, new Date(), new Date(Date.now() + 60000));
  assert.equal((await a.bul('p1')).durum, 'degismis');
  await fs.rm(yol);
  assert.equal((await a.bul('p1')).durum, 'yok');
});

test('masaüstü: bir dosya tek projeye bağlıdır; .aku olmayan yola bağlanmaz', async () => {
  const k = await klasor();
  const yol = path.join(k, 'a.aku');
  const a = new ProjeDosyalari(path.join(k, 'bag.json'));
  await a.yaz('p1', yol, 'x');
  await a.yaz('p2', yol, 'y');
  assert.equal(await a.bul('p1'), null);
  assert.equal(await a.bagla('p3', path.join(k, 'a.json')), false);
  assert.equal(await a.bagla('p3', ''), false);
  await a.coz('p2');
  assert.equal(await a.bul('p2'), null);
  assert.equal(akuUzantisi('/x/ev'), '/x/ev.aku');
  assert.equal(akuUzantisi('/x/ev.AKU'), '/x/ev.AKU');
});

test('yazma başarısızsa eski dosya durur, geçici dosya silinir', async () => {
  const k = await klasor();
  const hedef = path.join(k, 'a.aku');
  await fs.mkdir(path.join(hedef, 'dolu'), { recursive: true });
  await assert.rejects(guvenliYaz(hedef, 'x'));
  assert.deepEqual(await fs.readdir(k), ['a.aku']);
});

test('Dosya menüsünde Kaydet vardır', () => {
  let n = 0;
  const m = menuSablonu({ kaydet: () => { n += 1; } }, '1').find((x) => x.label === 'Dosya');
  const g = m.submenu.find((x) => x.label === 'Kaydet');
  assert.equal(g.accelerator, 'CmdOrCtrl+S');
  g.click();
  assert.equal(n, 1);
});

test('üzerine yazamayan tarayıcıda dosya indirilir', async () => {
  const inen = [];
  const r = await DK.kaydet({ kimlik: 'p', onerilen: 'a.aku', uret: async () => new Uint8Array([1]), indir: (b, ad) => inen.push(ad) });
  assert.deepEqual(r, { ad: 'a.aku', yontem: 'indirme' });
  assert.deepEqual(inen, ['a.aku']);
});

test('proje adı sonradan değişen dosya yeniden adlandırılmış sayılmaz', async () => {
  const { proje, zarf } = await akuOku(await akuYaz({ proje: { ad: 'Yeni Ad' } }, { dosyaAdi: 'Eski Ad.aku' }));
  assert.equal(PK.yeniDosyaAdi(proje, 'Eski Ad.aku', zarf.dosyaAdi), '');
  assert.equal(PK.yeniDosyaAdi(proje, 'Başka.aku', zarf.dosyaAdi), 'Başka');
});
