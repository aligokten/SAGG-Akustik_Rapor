/**
 * dxf-oku.js — AutoCAD DXF (metin biçimi) okuyucu.
 *
 * Mimari planı programın içinde açabilmek içindir. Çizimi düzenlemek gibi bir
 * amacı yoktur; bu yüzden her şey iki yalın şeye indirgenir:
 *
 *   - yollar: katman başına nokta dizileri (çizgi, çoklu çizgi, yay, çember,
 *     elips ve eğriler parçalı çizgiye çevrilir; bloklar yerlerine açılır),
 *   - yazilar: konumu ve yüksekliğiyle metinler (mahal adları buradan okunur).
 *
 * DWG okunmaz: kapalı bir biçimdir. AutoCAD'de "Farklı Kaydet → DXF" ile
 * alınan dosya kullanılır. Saf JavaScript'tir, DOM'a dokunmaz.
 */

export class DxfHatasi extends Error {}

/** Yaylar bu açı adımıyla parçalı çizgiye çevrilir (10°). */
const YAY_ADIMI = Math.PI / 18;
const BLOK_DERINLIGI = 12;

/** Dosya baytlarını metne çevirir (UTF-8, değilse Türkçe ANSI). */
export function dxfMetniCoz(girdi) {
  const b = girdi instanceof Uint8Array ? girdi : new Uint8Array(girdi);
  const bas = String.fromCharCode(...b.subarray(0, 22));
  if (bas.startsWith('AutoCAD Binary DXF')) {
    throw new DxfHatasi('İkili (binary) DXF desteklenmiyor. AutoCAD\'de dosyayı "AutoCAD DXF" (metin) olarak kaydedin.');
  }
  if (/^AC10\d\d/.test(bas)) {
    throw new DxfHatasi('Bu bir DWG dosyası. AutoCAD\'de "Farklı Kaydet → AutoCAD DXF" ile kaydedip o dosyayı yükleyin.');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    // AutoCAD 2004 ve öncesi DXF'ler sistem kod sayfasıyla yazılır (TR: 1254).
    return new TextDecoder('windows-1254').decode(b);
  }
}

/* ── Dönüşümler: x' = a·x + c·y + e ; y' = b·x + d·y + f ───────────── */

const BIRIM = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function carp(m, n) {
  return {
    a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f,
  };
}

/** OCS'si ters dönmüş (ekstrüzyon Z = −1) varlıklarda X aynalanır. */
const AYNA_X = { a: -1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/* ── Yardımcılar ───────────────────────────────────────────────────── */

function al(v, kod, varsayilan = 0) {
  const g = v.g;
  for (let i = 0; i < g.length; i += 2) if (g[i] === kod) return Number(g[i + 1]);
  return varsayilan;
}

function metinAl(v, kod) {
  const g = v.g;
  for (let i = 0; i < g.length; i += 2) if (g[i] === kod) return g[i + 1];
  return '';
}

function yayNoktalari(cx, cy, r, a0, a1, cikti) {
  const adim = Math.max(2, Math.ceil(Math.abs(a1 - a0) / YAY_ADIMI));
  for (let s = 0; s <= adim; s += 1) {
    const a = a0 + (a1 - a0) * s / adim;
    cikti.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
}

/** Çoklu çizgi "bulge" yayının ara noktaları (uçlar hariç). */
function bulgeNoktalari(x1, y1, x2, y2, bulge, cikti) {
  const dx = x2 - x1, dy = y2 - y1;
  const d = Math.hypot(dx, dy);
  if (!(d > 0)) return;
  const th = 4 * Math.atan(bulge);
  const r = d / (2 * Math.sin(th / 2));
  const h = r * Math.cos(th / 2);
  const cx = (x1 + x2) / 2 - dy / d * h;
  const cy = (y1 + y2) / 2 + dx / d * h;
  const a0 = Math.atan2(y1 - cy, x1 - cx);
  const adim = Math.max(2, Math.ceil(Math.abs(th) / YAY_ADIMI));
  for (let s = 1; s < adim; s += 1) {
    const a = a0 + th * s / adim;
    cikti.push(cx + Math.abs(r) * Math.cos(a), cy + Math.abs(r) * Math.sin(a));
  }
}

/** Köşeleri (x, y, bulge) üçlüleri olan çoklu çizgiyi noktalara açar. */
function cokluCizgi(koseler, kapali) {
  const n = [];
  const adet = koseler.length / 3;
  for (let i = 0; i < adet; i += 1) {
    const x = koseler[i * 3], y = koseler[i * 3 + 1], b = koseler[i * 3 + 2];
    n.push(x, y);
    const j = i + 1 < adet ? i + 1 : (kapali ? 0 : -1);
    if (b && j >= 0) bulgeNoktalari(x, y, koseler[j * 3], koseler[j * 3 + 1], b, n);
  }
  if (kapali && adet > 1) n.push(koseler[0], koseler[1]);
  return n;
}

/** DXF metin kaçışlarını ve MTEXT biçim kodlarını temizler. */
export function metniTemizle(ham) {
  return String(ham || '')
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\P/g, ' ')
    .replace(/\\[ACFHQTWfacqtwp][^;\\]*;/g, '')
    .replace(/\\S([^;]*);/g, '$1')
    .replace(/\\[LlOoKk~]/g, ' ')
    .replace(/%%[cdpCDP]/g, '')
    .replace(/%%[uoUO]/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ── Okuma ─────────────────────────────────────────────────────────── */

/**
 * DXF metnini çizime çevirir.
 *
 * @returns {{
 *   bicim: 1, birimKodu: number,
 *   katmanlar: Object<string,{renk:number, kapali:boolean, yol:number}>,
 *   yollar: Object<string, number[][]>,
 *   yazilar: Array<{k:string,x:number,y:number,h:number,m:string}>,
 *   sinir: number[]|null,
 * }} Koordinatlar çizim birimindedir.
 */
export function dxfOku(metin) {
  const satirlar = String(metin).split(/\r\n|\r|\n/);
  if (satirlar.length < 6) throw new DxfHatasi('Dosya boş ya da DXF değil.');

  const baslik = {};
  const katmanKayitlari = [];
  const bloklar = Object.create(null);
  const model = [];

  let bolum = '';
  let degisken = '';
  let blok = null;
  let v = null;
  let gorulen = false;

  for (let i = 0; i + 1 < satirlar.length; i += 2) {
    const kod = parseInt(satirlar[i], 10);
    const deger = satirlar[i + 1].trim();
    if (Number.isNaN(kod)) continue;

    if (kod === 0) {
      v = null;
      if (deger === 'SECTION') { bolum = '?'; gorulen = true; continue; }
      if (deger === 'ENDSEC') { bolum = ''; continue; }
      if (deger === 'EOF') break;
      if (bolum === 'TABLES') {
        if (deger === 'LAYER') { v = { tur: 'LAYER', ad: '', renk: 7, bayrak: 0 }; katmanKayitlari.push(v); }
      } else if (bolum === 'BLOCKS') {
        if (deger === 'BLOCK') { blok = { ad: '', x: 0, y: 0, varliklar: [] }; v = { tur: 'BLOCK', blok }; }
        else if (deger === 'ENDBLK') { if (blok) bloklar[blok.ad] = blok; blok = null; }
        else if (blok) { v = { tur: deger, k: '0', g: [] }; blok.varliklar.push(v); }
      } else if (bolum === 'ENTITIES') {
        v = { tur: deger, k: '0', g: [] };
        model.push(v);
      }
      continue;
    }
    if (bolum === '?' && kod === 2) { bolum = deger; continue; }
    if (bolum === 'HEADER') {
      if (kod === 9) degisken = deger;
      else if (!(degisken in baslik)) baslik[degisken] = deger;
      continue;
    }
    if (!v) continue;
    if (v.tur === 'LAYER') {
      if (kod === 2) v.ad = deger; else if (kod === 62) v.renk = Number(deger); else if (kod === 70) v.bayrak = Number(deger);
    } else if (v.tur === 'BLOCK') {
      if (kod === 2) v.blok.ad = deger; else if (kod === 10) v.blok.x = Number(deger); else if (kod === 20) v.blok.y = Number(deger);
    } else if (kod === 8) {
      v.k = deger;
    } else {
      v.g.push(kod, deger);
    }
  }
  if (!gorulen) throw new DxfHatasi('Dosya DXF biçiminde değil (SECTION bulunamadı).');

  const yollar = Object.create(null);
  // Seyrek dizin: katman → yol sırası → SAGG blok adı. Nokta dizileri
  // değişmez ve JSON ile kaydedilip açıldığında blok bağı korunur.
  const yolBloklari = Object.create(null);
  // Birden çok görünürlük durumu üst üste kayıtlıysa etkin varyantı
  // seçemeyiz. Geometri önizlemede kalır, otomatik hesaba katılmaz.
  const cokluAileler = Object.values(bloklar).filter((b) => /^SG2_D_/i.test(b.ad)
    && b.varliklar.filter((e) => e.tur === 'TEXT' && /^SG-ACIKLAMA$/i.test(e.k)).length > 1)
    .map((b) => b.ad);
  const yazilar = [];
  const sinir = [Infinity, Infinity, -Infinity, -Infinity];

  const yolEkle = (katman, n, T, blokAdi) => {
    if (n.length < 4) return;
    const c = new Array(n.length);
    for (let i = 0; i < n.length; i += 2) {
      const x = T.a * n[i] + T.c * n[i + 1] + T.e;
      const y = T.b * n[i] + T.d * n[i + 1] + T.f;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      c[i] = Math.round(x * 1e4) / 1e4;
      c[i + 1] = Math.round(y * 1e4) / 1e4;
      if (x < sinir[0]) sinir[0] = x; if (x > sinir[2]) sinir[2] = x;
      if (y < sinir[1]) sinir[1] = y; if (y > sinir[3]) sinir[3] = y;
    }
    const sira = (yollar[katman] ||= []).push(c) - 1;
    if (blokAdi) (yolBloklari[katman] ||= {})[sira] = blokAdi;
  };

  const yaziEkle = (katman, x, y, h, ham, T, blokAdi, alan) => {
    const m = metniTemizle(ham);
    if (!m) return;
    const olcek = Math.hypot(T.c, T.d) || 1;
    yazilar.push({
      k: katman,
      ...(blokAdi ? { blokAdi } : {}),
      ...(alan ? { alan } : {}),
      x: Math.round((T.a * x + T.c * y + T.e) * 1e4) / 1e4,
      y: Math.round((T.b * x + T.d * y + T.f) * 1e4) / 1e4,
      h: Math.round(h * olcek * 1e4) / 1e4,
      m,
    });
  };

  const yay = (liste, T, ustKatman, derinlik, blokAdi = '') => {
    let mahalNiteligi = false;
    for (let i = 0; i < liste.length; i += 1) {
      const e = liste[i];
      if (e.tur !== 'ATTRIB') mahalNiteligi = e.tur === 'INSERT' && /^SG_MAHAL$/i.test(metinAl(e, 2));
      if (al(e, 67) === 1) continue;                 // kâğıt uzayı
      const katman = e.k === '0' && ustKatman ? ustKatman : e.k;
      const Te = al(e, 230, 1) < 0 ? carp(T, AYNA_X) : T;

      switch (e.tur) {
        case 'LINE':
          yolEkle(katman, [al(e, 10), al(e, 20), al(e, 11), al(e, 21)], T, blokAdi);
          break;
        case 'LWPOLYLINE': {
          const k = [];
          for (let j = 0; j < e.g.length; j += 2) {
            const kod = e.g[j], d = Number(e.g[j + 1]);
            if (kod === 10) k.push(d, 0, 0);
            else if (kod === 20 && k.length) k[k.length - 2] = d;
            else if (kod === 42 && k.length) k[k.length - 1] = d;
          }
          yolEkle(katman, cokluCizgi(k, (al(e, 70) & 1) === 1), Te, blokAdi);
          break;
        }
        case 'POLYLINE': {
          const k = [];
          const kapali = (al(e, 70) & 1) === 1;
          while (liste[i + 1] && liste[i + 1].tur === 'VERTEX') {
            i += 1;
            const p = liste[i];
            if (al(p, 70) & 128 && !(al(p, 70) & 64)) continue;   // çokyüz yüz kaydı
            k.push(al(p, 10), al(p, 20), al(p, 42));
          }
          if (liste[i + 1] && liste[i + 1].tur === 'SEQEND') i += 1;
          yolEkle(katman, cokluCizgi(k, kapali), Te, blokAdi);
          break;
        }
        case 'ARC': {
          const n = [];
          let a0 = al(e, 50) * Math.PI / 180, a1 = al(e, 51) * Math.PI / 180;
          if (a1 <= a0) a1 += 2 * Math.PI;
          yayNoktalari(al(e, 10), al(e, 20), al(e, 40), a0, a1, n);
          yolEkle(katman, n, Te, blokAdi);
          break;
        }
        case 'CIRCLE': {
          const n = [];
          yayNoktalari(al(e, 10), al(e, 20), al(e, 40), 0, 2 * Math.PI, n);
          yolEkle(katman, n, Te, blokAdi);
          break;
        }
        case 'ELLIPSE': {
          const cx = al(e, 10), cy = al(e, 20), mx = al(e, 11), my = al(e, 21), oran = al(e, 40, 1);
          const t0 = al(e, 41, 0);
          let t1 = al(e, 42, 2 * Math.PI);
          if (t1 <= t0) t1 += 2 * Math.PI;
          const n = [];
          const adim = Math.max(8, Math.ceil((t1 - t0) / YAY_ADIMI));
          for (let s = 0; s <= adim; s += 1) {
            const t = t0 + (t1 - t0) * s / adim;
            n.push(cx + mx * Math.cos(t) - my * oran * Math.sin(t), cy + my * Math.cos(t) + mx * oran * Math.sin(t));
          }
          yolEkle(katman, n, T, blokAdi);
          break;
        }
        case 'SPLINE': {
          // Uyum noktaları varsa onlar, yoksa denetim noktaları: plan için yeterli yaklaşım.
          const uyum = [], denetim = [];
          for (let j = 0; j < e.g.length; j += 2) {
            const kod = e.g[j], d = Number(e.g[j + 1]);
            if (kod === 11) uyum.push(d, 0); else if (kod === 21 && uyum.length) uyum[uyum.length - 1] = d;
            else if (kod === 10) denetim.push(d, 0); else if (kod === 20 && denetim.length) denetim[denetim.length - 1] = d;
          }
          yolEkle(katman, uyum.length >= 4 ? uyum : denetim, T, blokAdi);
          break;
        }
        case 'TEXT':
        case 'ATTRIB': {
          const hizali = (al(e, 72) || al(e, 73) || al(e, 74)) && e.g.includes(11);
          yaziEkle(katman, hizali ? al(e, 11) : al(e, 10), hizali ? al(e, 21) : al(e, 20), al(e, 40, 1), metinAl(e, 1), Te, blokAdi,
            mahalNiteligi && e.tur === 'ATTRIB' ? metinAl(e, 2).toUpperCase() : '');
          break;
        }
        case 'MTEXT': {
          let m = '';
          for (let j = 0; j < e.g.length; j += 2) if (e.g[j] === 3) m += e.g[j + 1];
          yaziEkle(katman, al(e, 10), al(e, 20), al(e, 40, 1), m + metinAl(e, 1), Te, blokAdi);
          break;
        }
        case 'INSERT': {
          const b = bloklar[metinAl(e, 2)];
          if (!b || derinlik >= BLOK_DERINLIGI) break;
          const sx = al(e, 41, 1), sy = al(e, 42, 1);
          const a = al(e, 50) * Math.PI / 180;
          const cs = Math.cos(a), sn = Math.sin(a);
          // T · Öteleme(ekleme) · Döndürme · Ölçek · Öteleme(−taban)
          const yerel = {
            a: cs * sx, b: sn * sx, c: -sn * sy, d: cs * sy,
            e: al(e, 10) - (cs * sx * b.x - sn * sy * b.y),
            f: al(e, 20) - (sn * sx * b.x + cs * sy * b.y),
          };
          // Dıştaki kütüphane ailesi, içindeki yardımcı blokları da tanımlar.
          const aile = blokAdi || (/^SG(?:2|3)?_(?:[DV]_|CAT_|M\d+_KESIT|KESIT$|MAHAL$)/i.test(b.ad) ? b.ad : '');
          yay(b.varliklar, carp(Te, yerel), katman, derinlik + 1, aile);
          break;
        }
        default:
          break;   // DIMENSION, HATCH, SOLID, ATTDEF… plan tespiti için gerekmez
      }
    }
  };
  yay(model, BIRIM, '', 0);

  const katmanlar = Object.create(null);
  for (const k of katmanKayitlari) {
    if (k.ad) katmanlar[k.ad] = { renk: Math.abs(k.renk), kapali: k.renk < 0 || (k.bayrak & 1) === 1, yol: 0 };
  }
  for (const [ad, liste] of Object.entries(yollar)) {
    (katmanlar[ad] ||= { renk: 7, kapali: false, yol: 0 }).yol = liste.length;
  }
  if (!Object.keys(yollar).length) throw new DxfHatasi('Çizimde okunabilir çizgi bulunamadı.');

  return {
    bicim: 1,
    birimKodu: Number(baslik.$INSUNITS) || 0,
    katmanlar: { ...katmanlar },
    yollar: { ...yollar },
    ...(Object.keys(yolBloklari).length ? { yolBloklari: { ...yolBloklari } } : {}),
    ...(cokluAileler.length ? { cokluAileler } : {}),
    yazilar,
    sinir: Number.isFinite(sinir[0]) ? sinir.map((x) => Math.round(x * 1e4) / 1e4) : null,
  };
}
