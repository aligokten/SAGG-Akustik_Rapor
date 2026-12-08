/**
 * plan-etiket.js — Plan üzerindeki ID / DD / DOS etiketleri ve bunlardan
 * hesap kayıtlarının üretilmesi.
 *
 *   ID  — iki mahal arasındaki ayırıcı eleman (hava doğuşlu ses)
 *   DD  — bir mahalin dış duvarı / cephesi
 *   DOS — bir mahalin döşemesi (darbe sesi)
 *
 * Etiket konulduğunda ilgili hesap kaydı ölçüleriyle birlikte açılır ve
 * sıradaki adı alır (ID1, ID2, DD1, DOS1 …). Etiket, mahali numarasıyla
 * değil içindeki bir noktayla hatırlar: katman rolleri değişip mahaller
 * yeniden numaralansa da etiket doğru mahalde kalır.
 */

import { yeniAyirici, yeniCephe, yeniDarbe } from '../durum.js';
import { yeniId } from '../arayuz/ortak.js';
import { komsulukBul, mekanTahmini } from './plan-analiz.js';

export const ETIKET_TURLERI = {
  ID: { ad: 'İç ayırıcı eleman', liste: 'ayiricilar', sekme: 'ayirici' },
  DD: { ad: 'Dış duvar / cephe', liste: 'cepheler', sekme: 'cephe' },
  DOS: { ad: 'Döşeme (darbe sesi)', liste: 'darbeler', sekme: 'darbe' },
};

const yuvarla = (x) => Math.round(x * 100) / 100;

/** Plan ayarının varsayılanlarla tamamlanmış hâli. */
export function planAyari(durum) {
  const p = durum.plan || {};
  return {
    H: Number(p.H) > 0 ? Number(p.H) : 2.6,
    pencereBoy: Number(p.pencereBoy) > 0 ? Number(p.pencereBoy) : 1.4,
  };
}

/** Türün sıradaki adı: mevcut etiket ve kayıt adlarındaki en büyük sayının bir fazlası. */
export function siradakiAd(durum, tur) {
  const desen = new RegExp(`^${tur}\\s*(\\d+)$`, 'i');
  let enBuyuk = 0;
  const bak = (ad) => {
    const m = desen.exec(String(ad || '').trim());
    if (m) enBuyuk = Math.max(enBuyuk, Number(m[1]));
  };
  for (const e of durum.plan?.etiketler || []) if (e.tur === tur) bak(e.ad);
  for (const k of durum[ETIKET_TURLERI[tur].liste] || []) bak(k.ad);
  return `${tur}${enBuyuk + 1}`;
}

/** Kullanıcının verdiği mahal adlarını analize uygular (nokta → mahal). */
export function adlariUygula(analiz, plan) {
  for (const m of analiz.mahaller) m.ad = m.otomatikAd || `Mahal ${m.no}`;
  for (const a of plan?.adlar || []) {
    const no = analiz.mahalBul(a.x, a.y);
    if (no && a.ad) analiz.mahaller[no - 1].ad = a.ad;
  }
}

/** Bir mahale kullanıcı adı verir (boş ad, otomatik ada döner). */
export function mahalAdiVer(durum, analiz, no, ad) {
  const m = analiz.mahaller[no - 1];
  if (!m) return;
  const plan = durum.plan;
  plan.adlar = (plan.adlar || []).filter((a) => analiz.mahalBul(a.x, a.y) !== no);
  const temiz = String(ad || '').trim().slice(0, 60);
  if (temiz && temiz !== m.otomatikAd) plan.adlar.push({ x: yuvarla(m.ic[0]), y: yuvarla(m.ic[1]), ad: temiz });
  adlariUygula(analiz, plan);
}

/** Etiketin mahallerini bugünkü analizde bulur. */
export function etiketMahalleri(analiz, etiket) {
  return (etiket.noktalar || []).map(([x, y]) => analiz.mahaller[analiz.mahalBul(x, y) - 1] || null);
}

/** Etiket rozetinin plan üzerindeki yeri (m). */
export function etiketKonumu(analiz, etiket) {
  const [a, b] = etiketMahalleri(analiz, etiket);
  if (!a) return etiket.noktalar?.[0] || null;
  if (etiket.tur === 'ID' && b) {
    const k = komsulukBul(analiz, a.no, b.no);
    return k ? k.orta : [(a.ic[0] + b.ic[0]) / 2, (a.ic[1] + b.ic[1]) / 2];
  }
  if (etiket.tur === 'DD') return a.cepheOrta || a.ic;
  return a.ic;
}

function mekanId(durum, mahal, varsayilan) {
  if (durum.proje?.binaTuru !== 'konut') return varsayilan;
  return mekanTahmini(mahal.ad) || varsayilan;
}

/**
 * Etiket ekler ve hesap kaydını oluşturur.
 *
 * @param {Object} durum Proje (plan.etiketler ve ilgili hesap listesi değişir)
 * @param {Object} analiz planAnalizi çıktısı (adlar uygulanmış)
 * @param {'ID'|'DD'|'DOS'} tur
 * @param {number[]} mahalNolar ID için [kaynak, alıcı]; DD ve DOS için [mahal]
 * @returns {{etiket:Object, kayit:Object, uyari:string}}
 */
export function etiketEkle(durum, analiz, tur, mahalNolar) {
  const { H, pencereBoy } = planAyari(durum);
  const mahaller = mahalNolar.map((no) => analiz.mahaller[no - 1]);
  if (mahaller.some((m) => !m) || mahaller.length !== (tur === 'ID' ? 2 : 1)) {
    throw new Error(tur === 'ID' ? 'ID için iki mahal seçin.' : `${tur} için bir mahal seçin.`);
  }
  const ad = siradakiAd(durum, tur);
  let kayit;
  let uyari = '';

  if (tur === 'ID') {
    const [kaynak, alici] = mahaller;
    const k = komsulukBul(analiz, kaynak.no, alici.no);
    kayit = yeniAyirici();
    kayit.ad = ad;
    kayit.kaynakMekanId = mekanId(durum, kaynak, kayit.kaynakMekanId);
    kayit.aliciMekanId = mekanId(durum, alici, kayit.aliciMekanId);
    kayit.V = yuvarla(alici.alan * H);
    kayit.geometri.oda1 = { ad: kaynak.ad, L: kaynak.en, W: kaynak.boy, H };
    kayit.geometri.oda2 = { ad: alici.ad, L: alici.en, W: alici.boy, H };
    if (k) {
      kayit.S = yuvarla(k.uzunluk * H);
      for (const y of kayit.yanElemanlar) {
        if (y.geometriRolu === 'yanDuvar') y.lf = yuvarla(H);
        else if (y.geometriRolu === 'tabanTavan') y.lf = k.uzunluk;
      }
    } else {
      uyari = 'Bu iki mahal arasında ortak duvar bulunamadı; ayırıcı alanını (S) kayıtta elle girin.';
    }
  } else if (tur === 'DD') {
    const [m] = mahaller;
    kayit = yeniCephe();
    kayit.ad = ad;
    kayit.mekanId = mekanId(durum, m, kayit.mekanId);
    kayit.V = yuvarla(m.alan * H);
    kayit.konum = m.cepheYonleri >= 2 ? 'kose' : 'orta';
    kayit.geometri = { ...kayit.geometri, L: m.en, W: m.boy, H };
    const duvar = kayit.elemanlar.find((e) => e.tur === 'duvar');
    const ornekPencere = kayit.elemanlar.find((e) => e.tur === 'dograma');
    let pencereAlani = ornekPencere ? ornekPencere.S : 0;
    if (m.pencereler.length) {
      const pencereler = m.pencereler.map((p, i) => ({
        ...ornekPencere,
        id: yeniId('e'),
        ad: p.kod ? `${p.kod} (${Math.round(p.en * 100)}/${Math.round((p.boy || pencereBoy) * 100)})`
          : (m.pencereler.length > 1 ? `Pencere ${i + 1}` : 'Pencere'),
        en: p.en, boy: p.boy || pencereBoy, S: yuvarla(p.en * (p.boy || pencereBoy)),
      }));
      pencereAlani = pencereler.reduce((t, p) => t + p.S, 0);
      kayit.elemanlar = [duvar, ...pencereler];
    } else {
      uyari = 'Bu mahalin cephesinde pencere bulunamadı; kayıttaki pencere ölçülerini denetleyin.';
    }
    if (m.cepheUzunlugu > 0) {
      duvar.S = Math.max(0.1, yuvarla(m.cepheUzunlugu * H - pencereAlani));
    } else {
      uyari = 'Bu mahalin dış cephesi bulunamadı; cephe alanlarını kayıtta elle girin.';
    }
  } else {
    const [m] = mahaller;
    kayit = yeniDarbe();
    kayit.ad = ad;
    kayit.ustMekanId = mekanId(durum, m, kayit.ustMekanId);
    kayit.altMekanId = mekanId(durum, m, kayit.altMekanId);
    kayit.V = yuvarla(m.alan * H);
    kayit.geometri = { ...kayit.geometri, L: m.en, W: m.boy, H };
  }

  durum[ETIKET_TURLERI[tur].liste].push(kayit);
  const etiket = {
    id: yeniId('pe'), tur, ad, kayitId: kayit.id,
    noktalar: mahaller.map((m) => [yuvarla(m.ic[0]), yuvarla(m.ic[1])]),
  };
  (durum.plan.etiketler ||= []).push(etiket);
  return { etiket, kayit, uyari };
}

/** Etiketi ve (istenirse) bağlı hesap kaydını siler. */
export function etiketSil(durum, etiketId, kayitDa = true) {
  const liste = durum.plan?.etiketler || [];
  const yer = liste.findIndex((e) => e.id === etiketId);
  if (yer < 0) return;
  const [e] = liste.splice(yer, 1);
  if (!kayitDa) return;
  const kayitlar = durum[ETIKET_TURLERI[e.tur].liste] || [];
  const k = kayitlar.findIndex((x) => x.id === e.kayitId);
  if (k >= 0) kayitlar.splice(k, 1);
}

/** Bağlı kaydı silinmiş etiketleri ayıklar (kayıt hesap sekmesinden silinmişse). */
export function yetimEtiketleriAyikla(durum) {
  const plan = durum.plan;
  if (!plan?.etiketler?.length) return;
  plan.etiketler = plan.etiketler.filter((e) =>
    (durum[ETIKET_TURLERI[e.tur]?.liste] || []).some((k) => k.id === e.kayitId));
}
