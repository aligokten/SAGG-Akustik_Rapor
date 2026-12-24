/**
 * onyukleme.cjs — Ön yükleme (preload) betiği.
 *
 * Web uygulaması masaüstünde de tarayıcıdakiyle birebir aynı kodu çalıştırır.
 * Bu yüzden köprü olabildiğince dar tutulur: salt okunur bir künye (arayüz
 * "masaüstü sürümündeyim" diyebilsin) ve tek bir eylem — raporu PDF olarak
 * kaydetmek. Node erişimi kapalıdır (contextIsolation + sandbox); PDF çağrısı
 * yalnızca ana sürece bir istek iletir, dosyayı nereye yazacağını kullanıcı
 * kaydetme penceresinde seçer.
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('saggMasaustu', {
  surum: (process.argv.find((a) => a.startsWith('--sagg-surum=')) || '=').split('=')[1] || null,
  platform: process.platform,
  masaustu: true,
  /**
   * Raporu PDF olarak kaydeder. Web sürümünde bu köprü yoktur; arayüz orada
   * tarayıcının yazdırma penceresine düşer (bkz. js/uygulama.js).
   */
  pdfeAktar: (dosyaAdi) => ipcRenderer.invoke('sagg:pdfe-aktar', String(dosyaAdi || '')),
  /**
   * Çift tıklanarak açılan .aku dosyaları: { ad, veri (baytlar) } listesi.
   * Yolları işletim sistemi verir; arayüz kendi başına dosya okutamaz.
   */
  bekleyenDosyalar: () => ipcRenderer.invoke('sagg:bekleyen-dosyalar'),
  /** Uygulama açıkken yeni bir .aku dosyası açıldığında haber verir. */
  dosyaGelince: (geriCagri) => ipcRenderer.on('sagg:dosya-var', () => geriCagri()),
  /**
   * Rapor PDF'inin dijital kopyasını doğrulama sunucusuna yükler. `baytlar`
   * verilmezse son kaydedilen PDF yüklenir. Yanıt durumu: 'yuklendi' |
   * 'giris-gerekli' | 'hata'.
   */
  raporDogrula: (istek) => ipcRenderer.invoke('sagg:rapor-dogrula', istek),
  /** Akustik hesabıyla doğrulama oturumu açar (anahtar ana süreçte kalır). */
  dogrulamaGiris: (email, sifre) => ipcRenderer.invoke('sagg:dogrulama-giris', { email, sifre }),
  /** Menüdeki "Raporu PDF olarak kaydet…" (Ctrl/Cmd+P) seçildiğinde. */
  pdfIstegi: (geriCagri) => ipcRenderer.on('sagg:pdf-iste', () => geriCagri()),
  /** Menüdeki "Kaydet" (Ctrl/Cmd+S) seçildiğinde. */
  kaydetIstegi: (geriCagri) => ipcRenderer.on('sagg:kaydet-iste', () => geriCagri()),
  /**
   * Projenin yazılacağı .aku dosyasını belirler: bağlı dosya, yoksa kaydetme
   * penceresi. Yanıt { ad } ya da vazgeçildiyse null. Yazma kayitYaz iledir;
   * arayüz yazılacak yolu kendisi veremez.
   */
  kayitYeri: (istek) => ipcRenderer.invoke('sagg:kayit-yeri', istek),
  kayitYaz: (istek) => ipcRenderer.invoke('sagg:kayit-yaz', istek),
  /**
   * Açılan dosyayı projeye bağlar. `kaynak`: kullanıcının seçtiği File (yolu
   * Electron'dan okunur) ya da ana sürecin çift tıklamada verdiği yol.
   */
  kayitBagla: (kimlik, kaynak) => {
    if (typeof kaynak === 'string') return ipcRenderer.invoke('sagg:kayit-bagla', { kimlik, yol: kaynak });
    let yol = '';
    try { yol = webUtils.getPathForFile(kaynak); } catch { /* diskte karşılığı yok */ }
    return ipcRenderer.invoke('sagg:kayit-bagla', { kimlik, yol, secildi: true });
  },
  kayitCoz: (kimlik) => ipcRenderer.invoke('sagg:kayit-coz', kimlik),
});
