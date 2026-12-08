/**
 * ornek-dxf.js — Testler için küçük bir kat planı DXF'i üretir (birim: cm).
 *
 *   10,00 × 8,00 m dış ölçü, dış duvar 25 cm, iç duvar 15 cm.
 *   SALON (sol, 4,75 × 7,50) · YATAK ODASI (sağ üst, 4,60 × 3,60) ·
 *   MUTFAK (sağ alt, 4,60 × 3,75)
 *
 *   - Salon–mutfak kapısı: kanat + yay KAPI katmanında çizili.
 *   - Salon–yatak odası kapısı: yalnızca boşluk (kasa uçları) var.
 *   - Pencereler: PENCERE120 bloğu; yatak odasının üst cephesinde ve
 *     salonun sol cephesinde (90° dönük).
 */
const s = [];
const yaz = (...c) => { for (let i = 0; i < c.length; i += 2) s.push(String(c[i]), String(c[i + 1])); };

function dikdortgen(katman, x1, y1, x2, y2) {
  yaz(0, 'LWPOLYLINE', 8, katman, 90, 4, 70, 1, 10, x1, 20, y1, 10, x2, 20, y1, 10, x2, 20, y2, 10, x1, 20, y2);
}
const cizgi = (katman, x1, y1, x2, y2) => yaz(0, 'LINE', 8, katman, 10, x1, 20, y1, 11, x2, 21, y2);
const yazi = (katman, x, y, h, m) => yaz(0, 'TEXT', 8, katman, 10, x, 20, y, 40, h, 1, m);

export function ornekDxf({ birimKodu = 5 } = {}) {
  s.length = 0;
  yaz(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1027', 9, '$INSUNITS', 70, birimKodu, 0, 'ENDSEC');
  yaz(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER');
  for (const k of ['DUVAR', 'KAPI', 'PENCERE', 'YAZI', 'MOBILYA']) yaz(0, 'LAYER', 2, k, 70, 0, 62, 7);
  yaz(0, 'ENDTAB', 0, 'ENDSEC');

  yaz(0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 8, '0', 2, 'PENCERE120', 70, 0, 10, 0, 20, 0);
  dikdortgen('0', 0, 0, 120, 25);
  cizgi('0', 0, 12.5, 120, 12.5);
  yaz(0, 'ENDBLK', 0, 'ENDSEC');

  yaz(0, 'SECTION', 2, 'ENTITIES');
  // Dış duvarlar
  dikdortgen('DUVAR', 0, 0, 1000, 25);
  dikdortgen('DUVAR', 0, 775, 1000, 800);
  dikdortgen('DUVAR', 0, 0, 25, 800);
  dikdortgen('DUVAR', 975, 0, 1000, 800);
  // Orta düşey duvar (iki kapı boşluğuyla)
  dikdortgen('DUVAR', 500, 25, 515, 300);
  dikdortgen('DUVAR', 500, 390, 515, 500);
  dikdortgen('DUVAR', 500, 590, 515, 775);
  // Yatak odası–mutfak arası yatay duvar
  dikdortgen('DUVAR', 515, 400, 975, 415);
  // Salon–mutfak kapısı: kanat + yay
  cizgi('KAPI', 515, 300, 605, 300);
  yaz(0, 'ARC', 8, 'KAPI', 10, 515, 20, 300, 40, 90, 50, 0, 51, 90);
  // Pencereler
  yaz(0, 'INSERT', 8, 'PENCERE', 2, 'PENCERE120', 10, 650, 20, 775);
  yaz(0, 'INSERT', 8, 'PENCERE', 2, 'PENCERE120', 10, 25, 20, 300, 50, 90);
  // Mahal yazıları
  yazi('YAZI', 180, 400, 20, 'SALON');
  yazi('YAZI', 650, 600, 20, 'YATAK ODASI');
  yazi('YAZI', 650, 570, 12, '16.56 m2');
  yazi('YAZI', 650, 200, 20, 'MUTFAK');
  // Mobilya: engel sayılmamalı
  dikdortgen('MOBILYA', 100, 100, 300, 190);
  yaz(0, 'ENDSEC', 0, 'EOF');
  return `${s.join('\n')}\n`;
}
