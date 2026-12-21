import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dxfOku } from '../js/cekirdek/dxf-oku.js';
import {
  alanYazisi, dogramaEtiketi, olcekTahmini, planAnalizi, rolTahmini,
  saggBlokRolu, varsayilanAyar,
} from '../js/cekirdek/plan-analiz.js';

const line = (k,x,y,u,v) => [0,'LINE',8,k,10,x,20,y,11,u,21,v];
const insert = (k,ad,x,y) => [0,'INSERT',8,k,2,ad,10,x,20,y];
const block = (ad,...icerik) => [0,'BLOCK',2,ad,10,0,20,0,...icerik,0,'ENDBLK'];
const text = (m,h=15,k='SG-MAHAL',tur='TEXT') => [0,tur,8,k,10,230,20,180,40,h,1,m];
const k = 'SG-KONTUR', d = 'SG-DOGRAMA';
const oda = [line(k,0,0,500,0),line(k,500,0,500,400),line(k,500,400,0,400),line(k,0,400,0,0)];
function oku(entities, blocks=[], birim=5) {
  return dxfOku([0,'SECTION',2,'HEADER',9,'$INSUNITS',70,birim,0,'ENDSEC',
    0,'SECTION',2,'BLOCKS',blocks,0,'ENDSEC',0,'SECTION',2,'ENTITIES',
    entities,0,'ENDSEC',0,'EOF'].flat(Infinity).join('\n'));
}
const analiz = (c) => planAnalizi(c,varsayilanAyar(c));
const kasa = [0,'LWPOLYLINE',8,'0',90,4,70,1,10,0,20,0,10,120,20,0,10,120,20,10,10,0,20,10];

test('Rev02 sekiz katman, Türkçe ve benzer isimler',()=>{
  for (const [ad,rol] of Object.entries({TASIYICI:'duvar',KESIT:'duvar',KONTUR:'duvar',
    GORUNUS:'diger',DOGRAMA:'sagg',DONATI:'gizle',OLCU:'gizle',TARAMA:'gizle'}))
    assert.equal(rolTahmini('SG-'+ad),rol);
  assert.equal(rolTahmini('X|SG-KESİT'),'duvar');
  assert.equal(rolTahmini('SG-KESIT-IZ'),'diger');
  assert.equal(rolTahmini('KESIT'),'diger');
});
test('SG2 sabit ve dinamik aileler, sürme kapı ve sürme pencere ayrımı',()=>{
  for (const [rol,tipler] of Object.entries({kapi:['KAPI','CIFT','ASIM','SURME','CEP','KATLANIR'],
    pencere:['SABIT','PENCERE','PENCERE3','P_SURME','P_KOSE']}))
    for (const tip of tipler) for (const ad of ['SG2_D_'+tip,'SG2_V_'+tip+'_01'])
      assert.equal(saggBlokRolu(ad),rol,ad);
});
test('SG3 en × yükseklik görünüşleri, korkuluk, cephe, çatı ve detay',()=>{
  for (const t of ['K','P']) for(let i=1;i<=6;i++)
    assert.equal(saggBlokRolu('SG3_V_'+t+'0'+i+'_01'),'gorunus');
  for (const ad of ['SG2_D_K_CAM','SG2_V_P_CEPHE_01','SG_CAT_P01_PLAN','SG3_D_N03','SG3_D_CAM'])
    assert.equal(saggBlokRolu(ad),null);
  const r=analiz(oku([oda,insert(k,'SG3_V_P01_01',900,0)],
    [block('SG3_V_P01_01',[0,'LWPOLYLINE',8,k,70,1,10,0,20,0,10,120,20,0,10,120,20,140,10,0,20,140])]));
  assert.deepEqual(r.sinir,[0,0,5,4]);
  assert.equal(r.mahaller.length,1);
});
test('KONTUR dış sınır, KESIT bölme, tefriş ve görünüş etkisiz',()=>{
  const r=analiz(oku([oda,line('SG-KESIT',250,0,250,400),line('SG-DONATI',100,0,100,400),
    line('SG-GORUNUS',400,0,400,400)]));
  assert.equal(r.mahaller.length,2);
  assert.notEqual(r.mahalBul(1,2),r.mahalBul(4,2));
});
test('Aynı katmanda iki eş kasa, yalnız pencere cama girer, JSON bağı korunur',()=>{
  const c=oku([oda,insert(d,'SG2_V_KAPI_01',20,0),insert(d,'SG2_V_SABIT_01',260,0),
    [0,'TEXT',8,'SG-ACIKLAMA',10,290,20,5,40,8,1,'K01   90/210']],
    [block('SG2_V_KAPI_01',kasa),block('SG2_V_SABIT_01',kasa,
      [0,'TEXT',8,'SG-ACIKLAMA',10,0,20,-16,40,9,1,'P01   120/140'])]);
  const [m]=analiz(JSON.parse(JSON.stringify(c))).mahaller;
  assert.deepEqual(m.pencereler.map(p=>[p.kod,p.en,p.boy]),[['P01',1.2,1.4]]);
  const a=varsayilanAyar(c);
  a.roller[d]='gizle';
  assert.equal(planAnalizi(c,a).mahaller[0].pencereler.length,0);
  a.roller[d]='pencere';
  assert.equal(planAnalizi(c,a).mahaller[0].pencereler.length,2);
});
test('İç içe INSERT, 90 derece dönüş ve katman 0',()=>{
  const c=oku([oda,insert('0','SG2_D_P_SURME',0,100),50,90],
    [block('SG2_D_P_SURME',insert('0','IC',0,0)),block('IC',kasa)]);
  assert.equal(analiz(c).mahaller[0].pencereler[0].en,1.2);
});
test('Çok durumlu aile ve bloksuz doğrama cam miktarını artırmaz',()=>{
  const c=oku([oda,insert(d,'SG2_D_SABIT',50,0),line(d,260,0,400,0)],
    [block('SG2_D_SABIT',kasa,text('P01 120/140',9,'SG-ACIKLAMA'),text('P01 150/140',9,'SG-ACIKLAMA'))]);
  assert.equal(analiz(c).mahaller[0].pencereler.length,0);
});
test('SG_MAHAL AD niteliği öncelikli, KOD ve tefriş ad olmaz',()=>{
  const c=oku([oda,insert('SG-SEMBOL','SG_MAHAL',230,180),66,1,
    text('ÇOCUK ODASI',12,'SG-SEMBOL','ATTRIB'),2,'AD',
    text('AB12',30,'SG-SEMBOL','ATTRIB'),2,'KOD',0,'SEQEND',
    text('DOLAP',40),text('19,80 m²')],[block('SG_MAHAL',line('0',0,0,10,0))]);
  const [m]=analiz(c).mahaller;
  assert.equal(m.ad,'ÇOCUK ODASI');
  assert.equal(m.yaziliAlan,19.8);
});
test('MTEXT ve alan, Türkçe ondalık ve m2',()=>{
  const [m]=analiz(oku([oda,text('YATAK ODASI\\PA: 19,75 m²',15,'SG-MAHAL','MTEXT'),
    text('TEFRİŞ',45,'SG-DONATI')])).mahaller;
  assert.equal(m.ad,'YATAK ODASI');
  assert.equal(m.yaziliAlan,19.75);
  assert.deepEqual(alanYazisi('HOL 3.20 m2'),{ad:'HOL',alan:3.2});
  assert.equal(alanYazisi('ODA 2'),null);
  assert.deepEqual(dogramaEtiketi('P04 180×140'),{kod:'P04',en:1.8,boy:1.4});
});
test('INSUNITS=5, cm → m ve m², mm/m/inç önceliği',()=>{
  const c=oku(oda);
  assert.equal(olcekTahmini(c),0.01);
  assert.ok(Math.abs(analiz(c).mahaller[0].alan-20)<0.25);
  for(const [kod,olcek] of [[4,0.001],[6,1],[1,0.0254]])
    assert.equal(olcekTahmini(oku(oda,[],kod)),olcek);
});
test('Birim tanımsız küçük çizimde SAGG imzası, genel tahmin korunur',()=>{
  const c=oku([line(k,0,0,200,0),line('SG-KESIT',0,0,0,180)],[],0);
  assert.equal(olcekTahmini(c),0.01);
  assert.equal(olcekTahmini({sinir:c.sinir}),1);
});
