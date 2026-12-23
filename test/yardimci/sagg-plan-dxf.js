// 5 × 4 m oda, aynı katmanda kapı, bloksuz çizgi ve pencere.
// Kapı yayıyla tefriş aynı katmandadır. Pencerenin kasası iç içe INSERT'tir.
export const dograma = 'SG-DOGRAMA';
export const donati = 'SG-DONATI';
const duvar = 'SG-KONTUR';
export const cizgi = (k, x, y, u, v) => [0, 'LINE', 8, k, 10, x, 20, y, 11, u, 21, v];
export const ekle = (k, ad, x, y) => [0, 'INSERT', 8, k, 2, ad, 10, x, 20, y];
export const blok = (ad, ...veri) => [0, 'BLOCK', 2, ad, 10, 0, 20, 0, veri, 0, 'ENDBLK'];
const kasa = [0, 'LWPOLYLINE', 8, '0', 90, 4, 70, 1,
  10, 0, 20, 0, 10, 120, 20, 0, 10, 120, 20, 10, 10, 0, 20, 10];

export function saggPlanDxf(ekler = [], bloklar = []) {
  return [0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 5, 0, 'ENDSEC',
    0, 'SECTION', 2, 'BLOCKS',
    blok('SG2_V_KAPI_01', cizgi('0', 0, 0, 0, 90),
      [0, 'ARC', 8, donati, 10, 0, 20, 0, 40, 90, 50, 0, 51, 90]),
    blok('SG2_D_P_SURME', ekle('0', 'IC', 0, 0)),
    blok('IC', kasa, cizgi('0', 0, 5, 120, 5)), bloklar, 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES',
    cizgi(duvar, 0, 0, 40, 0), cizgi(duvar, 130, 0, 500, 0),
    cizgi(duvar, 500, 0, 500, 400), cizgi(duvar, 500, 400, 0, 400),
    cizgi(duvar, 0, 400, 0, 0),
    ekle(dograma, 'SG2_V_KAPI_01', 40, 0),
    cizgi(dograma, 170, 10, 200, 10),
    ekle(dograma, 'SG2_D_P_SURME', 260, 0),
    cizgi(donati, 50, 200, 90, 200), ekler, 0, 'ENDSEC', 0, 'EOF'
  ].flat(Infinity).join('\n');
}
