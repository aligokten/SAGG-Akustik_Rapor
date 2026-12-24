/** sayfalama.test.js — Raporun kâğıtlara dizilmesi (js/arayuz/sayfa-numaralari.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sayfala, enIyiDizgi } from '../js/arayuz/sayfa-numaralari.js';

const A4 = { sayfa: 1000, altSerit: 50 };
/** Yükseklik listesinden aralıksız atomlar üretir. */
function dizi(...parcalar) {
  let y = 0;
  return parcalar.map((p) => {
    const a = { ...(typeof p === 'number' ? { h: p } : p), ust: y };
    if (a.satir) {
      a.basH = 20;
      a.satirlar = Array.from({ length: a.satir }, (_, i) => ({ ust: y + 20 + i * 30, h: 30 }));
      a.h = 20 + a.satir * 30;
    }
    y += a.h;
    return a;
  });
}
const altbilgi = { h: 30, altbilgi: true, sonrakiyle: true };

test('sığan bölüm tek kâğıttır, itme yapılmaz', () => {
  assert.deepEqual(sayfala(dizi(400, 500, 50), A4), { kagit: 1, bolunen: 0, kaydirmalar: [] });
});

test('hiçbir blok alt şeride giremez', () => {
  const d = sayfala(dizi(400, 500, 60), A4);
  assert.equal(d.kagit, 2);
  assert.deepEqual(d.kaydirmalar, [{ atom: 2, satir: null, miktar: 100, sayfa: 1 }]);
});

test('altbilgi yeni kâğıda tek başına düşmez', () => {
  const d = sayfala(dizi(500, { h: 30, sonrakiyle: true }, 200, 190, altbilgi, 20), A4);
  assert.equal(d.kagit, 2);
  assert.equal(d.kaydirmalar[0].atom, 1, 'önündeki bölüm başlığıyla birlikte iner');
});

test('altbilgi, önünde uzun bir tablo varsa son satırlarını götürür', () => {
  const d = sayfala(dizi(300, { satir: 20 }, altbilgi, 20), A4);
  assert.equal(d.kagit, 2);
  assert.deepEqual([d.kaydirmalar[0].atom, d.kaydirmalar[0].satir], [1, 17]);
});

test('başlık, ardından gelen bloktan ayrılmaz', () => {
  const d = sayfala(dizi(800, { h: 30, sonrakiyle: true }, 300), A4);
  assert.equal(d.kaydirmalar[0].atom, 1);
});

test('kâğıttan uzun tablo satır arasından bölünür ve her parça sığar', () => {
  const liste = dizi(200, { satir: 80 }, 40);
  const d = sayfala(liste, A4);
  assert.equal(d.bolunen, 1);
  assert.ok(d.kagit >= 3);
  let k = 0;
  liste[1].satirlar.forEach((s, i) => {
    const it = d.kaydirmalar.find((x) => x.satir === i);
    if (it) k += it.miktar + 20;
    const ust = s.ust + k;
    assert.ok(ust % 1000 + s.h <= 950.5, `satır ${i} şeride giriyor`);
  });
});

test('kısa tablo yalnızca istenirse bölünür', () => {
  const liste = dizi(700, { satir: 12 });
  assert.equal(sayfala(liste, A4).bolunen, 0);
  assert.equal(sayfala(liste, { ...A4, bol: true }).bolunen, 1);
});

test('en az kâğıt, eşitlikte en rahat dizgi seçilir', () => {
  const x = (kagit, sik, bolunen = 0) => ({ kagit, sik, bolunen });
  assert.deepEqual(enIyiDizgi([x(3, 0), x(2, 1), x(2, 2)]), x(2, 1));
  assert.deepEqual(enIyiDizgi([x(2, 0), x(2, 3)]), x(2, 0));
  assert.deepEqual(enIyiDizgi([x(2, 0, 1), x(2, 1)]), x(2, 1));
  assert.deepEqual(enIyiDizgi([x(2, 0, 1), x(2, 2)]), x(2, 0, 1));
});
