import { test } from 'node:test';
import assert from 'node:assert/strict';
import { katmanEditoru, SUTUN_SAYISI } from '../js/arayuz/katman-editor.js';

/** Bir <tr> içindeki hücre sayısı (colspan dahil). */
function hucreSayisi(tr) {
  const hucreler = tr.match(/<t[hd]\b[^>]*>/g) || [];
  return hucreler.reduce((t, h) => t + Number(/colspan="(\d+)"/.exec(h)?.[1] || 1), 0);
}

function satirlar(html) {
  return html.match(/<tr\b[\s\S]*?<\/tr>/g) || [];
}

test('başlık ve her katman satırı aynı sayıda sütundan oluşur', () => {
  const html = katmanEditoru('ayiricilar.0', [
    { tur: 'siva', ad: 'Alçı sıva', kalinlik: 20, yogunluk: 1000 },
    { tur: 'masif', ad: 'Blok bims', kalinlik: 190, yogunluk: 900 },
    { tur: 'bosluk', dolguId: '', kalinlik: 50 },
  ]);
  const [baslik, ...govde] = satirlar(html);
  assert.equal(hucreSayisi(baslik), SUTUN_SAYISI);
  assert.equal(govde.length, 3);
  for (const tr of govde) assert.equal(hucreSayisi(tr), SUTUN_SAYISI, tr);
});

test('boş liste satırı tüm sütunları kaplar', () => {
  const [baslik, bos] = satirlar(katmanEditoru('ayiricilar.0', []));
  assert.equal(hucreSayisi(baslik), SUTUN_SAYISI);
  assert.equal(hucreSayisi(bos), SUTUN_SAYISI);
});

test('başlık sırası: hazır malzeme, malzeme adı, kalınlık, yoğunluk, m′', () => {
  const [baslik] = satirlar(katmanEditoru('ayiricilar.0', []));
  const metinler = [...baslik.matchAll(/<th\b[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(metinler, ['', 'Tür', 'Hazır malzeme', 'Malzeme adı',
    'Kalınlık (mm)', 'Yoğunluk (kg/m³)', 'm′ (kg/m²)', '']);
});
