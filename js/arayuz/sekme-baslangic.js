/**
 * sekme-baslangic.js — Başlangıç ekranı: yeni / aç / örnek ve son projeler.
 *
 * AutoCAD'in giriş ekranındaki düzen örnek alındı: solda proje başlatma
 * düğmeleri, sağda son projelerin kartları (ızgara ya da liste), sıralama
 * ve arama. Kartlar bu cihazda otomatik saklanan projelerdir
 * (bkz. js/veri/son-projeler.js); tıklanan proje kaldığı yerden açılır.
 */

import { kacis, aramaMetni } from './ortak.js';
import { simge } from './simgeler.js';
import * as SP from '../veri/son-projeler.js';

/**
 * @param {Object} durum Açık proje
 * @param {Object} tercih { gorunum: 'izgara'|'liste', sira: SIRALAMALAR anahtarı }
 */
export function ciz(durum, tercih = {}) {
  const gorunum = tercih.gorunum === 'liste' ? 'liste' : 'izgara';
  const sira = SP.SIRALAMALAR[tercih.sira] ? tercih.sira : 'acilma';
  const kayitlar = SP.sirala(SP.sonProjeler(), sira);

  return `
  <div class="baslangic">
    <aside class="baslangic-yan">
      <div class="baslangic-marka">SAGG Akustik</div>
      <button type="button" class="dugme baslangic-dugme" data-eylem="proje-yeni">
        ${simge('arti', '')} Yeni proje</button>
      <label class="dugme acik baslangic-dugme" for="dosya-ac">
        ${simge('klasor', '')} Proje aç…</label>
      <button type="button" class="dugme acik baslangic-dugme" data-eylem="proje-ornek">
        ${simge('panel', '')} Örnek proje</button>
      <p class="baslangic-not">
        Projeleriniz bu ${ortamAdi()} otomatik saklanır ve burada listelenir.
        Başka bir bilgisayara taşımak için <b>Projeyi indir</b> ile <b>.aku</b> proje
        dosyasını alın; dosyayı <b>Proje aç…</b> ile${globalThis.saggMasaustu ? ' ya da çift tıklayarak' : ''}
        açtığınızda bu listeye de girer.
      </p>
    </aside>

    <section class="baslangic-ana">
      <div class="baslangic-arac">
        <h2>Son projeler <span class="soluk">(${kayitlar.length})</span></h2>
        <div class="baslangic-araclar">
          <div class="gorunum-sec" role="group" aria-label="Görünüm">
            <button type="button" class="dugme acik simgeli${gorunum === 'liste' ? ' secili' : ''}"
              data-eylem="baslangic-gorunum" data-gorunum="liste" title="Liste">${simge('liste', '')}</button>
            <button type="button" class="dugme acik simgeli${gorunum === 'izgara' ? ' secili' : ''}"
              data-eylem="baslangic-gorunum" data-gorunum="izgara" title="Izgara">${simge('izgara', '')}</button>
          </div>
          <label class="baslangic-sira">Sırala
            <select data-baslangic-sira>
              ${Object.entries(SP.SIRALAMALAR).map(([k, ad]) =>
                `<option value="${k}"${k === sira ? ' selected' : ''}>${ad}</option>`).join('')}
            </select>
          </label>
          <input type="search" class="baslangic-ara" data-filtre="son-projeler"
            placeholder="Son projelerde ara" aria-label="Son projelerde ara">
        </div>
      </div>

      ${!SP.kullanilabilir()
        ? `<div class="bos-durum">Bu ortamda kalıcı depolama kullanılamıyor (ör. gizli pencere);
            son projeler listesi tutulamıyor. Projelerinizi <b>Projeyi indir</b> ile saklayın.</div>`
        : kayitlar.length === 0
          ? `<div class="bos-durum">Henüz kayıtlı proje yok. <b>Yeni proje</b> ile başlayın ya da
              bir proje dosyasını <b>Proje aç…</b> ile açın. Projeye ad verdiğiniz ya da ilk
              bileşeni eklediğiniz anda burada görünür.</div>`
          : `<div class="proje-kartlari ${gorunum}" data-filtre-kapsam>
              ${kayitlar.map((o) => kart(o, o.kimlik === durum.kimlik)).join('')}
            </div>`}
    </section>
  </div>`;
}

function ortamAdi() {
  return globalThis.saggMasaustu ? 'bilgisayarda' : 'tarayıcıda';
}

function kart(o, acik) {
  const ad = SP.gorunenAd(o);
  const b = o.bilesen || {};
  const bilesen = (b.ayirici || 0) + (b.darbe || 0) + (b.cephe || 0) + (b.hacim || 0);
  const alt = [o.yer, o.kod, bilesen ? `${bilesen} bileşen` : '', o.hedefSinif ? `Hedef ${o.hedefSinif}` : '']
    .filter(Boolean).join(' · ');

  return `
  <article class="proje-kart${acik ? ' acik' : ''}" data-proje-ac="${kacis(o.kimlik)}" tabindex="0"
    data-filtre-satir="${kacis(aramaMetni(SP.aramaAnahtari(o)))}" title="${kacis(ad)}">
    <div class="proje-onizleme">
      ${o.onizleme
        ? `<img src="${kacis(o.onizleme)}" alt="" loading="lazy">`
        : `<span class="proje-harf">${kacis(basHarfler(ad))}</span>`}
      ${acik ? '<span class="rozet bilgi proje-acik">Açık</span>' : ''}
    </div>
    <div class="proje-bilgi">
      <h3>${kacis(ad)}</h3>
      <div class="proje-tarih">${kacis(SP.tarihMetni(o.acilma))}</div>
      ${alt ? `<div class="proje-alt">${kacis(alt)}</div>` : ''}
    </div>
    <div class="proje-eylemler">
      <button type="button" class="ikon-dugme${o.sabit ? ' secili' : ''}" data-eylem="proje-sabitle"
        data-kimlik="${kacis(o.kimlik)}" title="${o.sabit ? 'Sabitlemeyi kaldır' : 'Başa sabitle'}">${simge('raptiye', '')}</button>
      <button type="button" class="ikon-dugme" data-eylem="proje-kopyala" data-kimlik="${kacis(o.kimlik)}"
        title="Bu projeden yeni proje oluştur (yeni ad, yeni QR kodu)">${simge('kopyala', '')}</button>
      <button type="button" class="ikon-dugme" data-eylem="proje-indir" data-kimlik="${kacis(o.kimlik)}"
        title="Proje dosyasını (.aku) indir">${simge('indir', '')}</button>
      <button type="button" class="ikon-dugme" data-eylem="proje-kaldir" data-kimlik="${kacis(o.kimlik)}"
        title="Listeden kaldır">${simge('kapat', '')}</button>
    </div>
  </article>`;
}

function basHarfler(ad) {
  return String(ad).trim().split(/\s+/).slice(0, 2).map((s) => s[0] || '').join('').toLocaleUpperCase('tr') || '?';
}
