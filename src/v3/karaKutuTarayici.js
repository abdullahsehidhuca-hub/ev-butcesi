// Uygulama kaydının (karaKutu.js) tarayıcıdaki kancaları ve gönderimi. main.jsx açılışta kur() çağırır; V3App ekran, veri, bulut
// durumu ve paylaşım tercihini buraya bildirir.
// İzlenenler: bütün fetch istekleri (yapay zekâ uç noktaları, Firebase oturumu), yakalanmamış hatalar ve console.error, ön plan /
// arka plan geçişleri, her dokunuş ve o dokunuşun ETKİSİ (eylem): veri değişikliği, çekmece/ekran geçişi, istek, onay penceresi,
// hata yazısı (role=alert), bildirim (toast), sayfadaki değişiklik sayısı. Eylem ETKI_SURESI sonra (istek sürüyorsa bitince)
// karaKutu.eylemDegerlendir ile değerlendirilir; ardından ekranda "NaN" / "undefined" gibi bozuk değer ve yatay taşma aranır.
// Etiket: geliştirici kipinde düğmenin yazısı (rakamlar "#"); App Store derlemesinde yalnız sabit düğmelerin (Kaydet, Vazgeç,
// Kapat, sekmeler) yazısı, liste satırlarında bölüm adı + sıra (satır başlığı hesap/kategori adı olabilir).
// Gönderim: yalnız kullanıcı "Uygulama kaydını paylaş" iznini verdiyse ve oturum açıksa saklanan pencereler Firebase'deki errorLog
// uç noktasına (functions/errorLog.js) gider; başarılı ya da kalıcı reddedilen pencere cihazdan silinir, geçici hata (ağ, 401, 429,
// 5xx) olursa yerinde kalır ve 5 dakikada bir yeniden denenir. Geliştirme sunucusunda (npm run dev, npm run ios:canli) Firebase'e
// gönderilmez; bunun yerine her satır Mac'teki logs/kara-kutu/ klasörüne yazılır (vite.config.js › karaKutuSunucusu).

import { createKaraKutu, eylemDegerlendir, veriFarki, veriDenetimi, istekSeviyesi, adres, maskele, ETKI_SURESI, YAVAS } from "./karaKutu.js";
import { TEST_TOOLS } from "./testTools.js";

const GONDERIM_ADRESI = "https://europe-west1-ev-butcesi-96167.cloudfunctions.net/errorLog";
const YEREL_ADRES = "/__kara-kutu";
const GELISTIRME = import.meta.env.DEV;
const DERLEME = typeof __DERLEME__ !== "undefined" ? __DERLEME__ : "?";
const AZAMI_BEKLEME = 330000;

let kk = null;
let asilFetch = null;
let ekranDurumu = { sekme: null, cekmece: null };
let aktif = null;
let zamanlayici = null;
let denetim = null;
let denetimZamani = null;
let sonVeri = null;
let gorulenBozuk = new Set();
const bekleyen = new Map();
let istekNo = 0;
let gonderim = { kullanici: null, izin: false };
let gonderiliyor = false;
let yerelTampon = [];

const platform = () => globalThis.Capacitor?.getPlatform?.() || "web";
const yaz = (...a) => kk?.yaz(...a);
const bilgi = (k, t, alanlar) => yaz(k, t, "bilgi", alanlar);

// ── Dokunma ve etkisi ─────────────────────────────────────────────────────────────────────────────────────────────────
const SABIT = ".v3-submit, .v3-cancel, .v3-sheet-x, .tabbar button, .v3-link, [data-kk-etiket]";
function etiketOf(el) {
  const yazi = el.getAttribute("data-kk-etiket") || el.getAttribute("aria-label") || el.innerText || el.value || el.title || el.tagName.toLowerCase();
  if (TEST_TOOLS || el.matches(SABIT)) return maskele(yazi, 60);
  const bolum = el.closest("section[aria-label], [role=dialog]");
  const ad = bolum?.getAttribute("aria-label") || (bolum ? "çekmece" : "sayfa");
  const kardesler = bolum ? [...bolum.querySelectorAll(el.tagName)] : [];
  return maskele(`${ad} › ${el.tagName.toLowerCase()} ${kardesler.indexOf(el) + 1}`, 60);
}
function turOf(el) {
  if (el.type === "submit" || el.matches(".v3-submit")) return "gonder";
  if (el.matches(".v3-cancel")) return "vazgec";
  if (el.matches(".v3-sheet-x")) return "kapat";
  if (el.closest(".tabbar .tabs")) return "sekme";
  if (el.matches(".li, .v3-row")) return "satir";
  return "dugme";
}
function fiilOf(el) {
  const t = (el.innerText || el.getAttribute("aria-label") || "").toLocaleLowerCase("tr-TR");
  if (/\b(sil|kaldır)/.test(t)) return "sil";
  if (/(kaydet|ekle|öde|aktar|uygula|oluştur|yükle|onayla|kapat|katıl|başla)/.test(t)) return "kaydet";
  return null;
}

function dokunma(ev) {
  const el = ev.target?.closest?.("button, a, [role=button], summary, input[type=checkbox], input[type=radio], input[type=file]");
  if (!el || !el.closest("#root")) {
    // Programla tıklanan dosya seçici ve indirme bağlantısı (Yedek indir, Yedekten geri yükle) önceki dokunuşun etkisidir.
    if (aktif && el?.matches("a[download]")) aktif.indirme = true;
    return;
  }
  if (el.matches("input[type=file]")) { if (aktif) aktif.dosya = true; return; }
  if (aktif) bitir();
  aktif = {
    z: Date.now(), etiket: etiketOf(el), tur: turOf(el), fiil: el.type === "submit" || el.matches(".v3-submit") ? fiilOf(el) : null,
    beklenti: el.getAttribute("data-kk") || null, ekranda: { ...ekranDurumu }, icerideCekmece: !!el.closest("[role=dialog]"),
    ayniSekme: el.getAttribute("aria-current") === "page",
    veri: [], cekmece: [], ekran: [], ag: 0, agBekleyen: 0, dom: 0, onay: null, dogrulama: false, bildirim: false, dosya: false, indirme: false, hata: false
  };
  zamanla(ETKI_SURESI);
}
function zamanla(ms) { clearTimeout(zamanlayici); zamanlayici = setTimeout(sonraki, ms); }
function sonraki() {
  if (!aktif) return;
  if (aktif.agBekleyen > 0 && Date.now() - aktif.z < AZAMI_BEKLEME) { zamanla(500); return; }
  bitir();
}
function bitir() {
  clearTimeout(zamanlayici);
  const e = aktif;
  aktif = null;
  if (!e) return;
  const bulgular = eylemDegerlendir(e);
  const etkiler = [
    ...e.veri.map(v => `veri:${Object.entries(v).map(([k, x]) => (x.alanlar ? `${k}(${x.alanlar.join("/")})` : x.sonra !== x.once ? `${k}${x.sonra > x.once ? "+" : ""}${x.sonra - x.once}` : `${k}~${x.degisen || ""}`)).join(",")}`),
    ...e.cekmece.map(c => `cekmece:${c.once || "-"}→${c.sonra || "-"}`),
    ...e.ekran.map(c => `ekran:${c.once || "-"}→${c.sonra || "-"}`),
    e.ag && `istek:${e.ag}`, e.onay && `onay:${e.onay}`, e.dogrulama && "hata-yazisi", e.bildirim && "bildirim",
    e.dosya && "dosya-secici", e.indirme && "indirme", e.dom && `dom:${e.dom}`
  ].filter(Boolean);
  yaz("eylem", "dokunma", bulgular.length ? bulgular.reduce((a, b) => (b.s === "hata" || a === "hata" ? "hata" : "uyari"), "uyari") : "bilgi", {
    etiket: e.etiket, tur: e.tur, ...(e.fiil ? { fiil: e.fiil } : {}), ekran: e.ekranda.cekmece || e.ekranda.sekme, ms: Date.now() - e.z, etkiler,
    ...(bulgular.length ? { bulgular } : {})
  });
  gorunumDenetle();
}

// Sayfadaki değişiklikler: dokunuşun görünür etkisi, yeni hata yazısı ve bildirim.
function degisiklik(kayitlar) {
  for (const r of kayitlar) {
    for (const n of r.addedNodes || []) {
      if (n.nodeType !== 1) continue;
      const alert = n.matches("[role=alert], .v3-error") ? n : n.querySelector?.("[role=alert], .v3-error");
      const toast = n.matches(".toast") ? n : null;
      if (alert) {
        if (aktif) aktif.dogrulama = true;
        yaz("gorunum", "hata-yazisi", alert.matches(".v3-alert.is-error") ? "uyari" : "bilgi", { ekran: ekranAdi(), ...(TEST_TOOLS ? { metin: maskele(alert.innerText, 160) } : {}) });
      }
      if (toast) {
        if (aktif) aktif.bildirim = true;
        bilgi("gorunum", "bildirim", { ekran: ekranAdi(), ...(TEST_TOOLS ? { metin: maskele(toast.innerText, 120) } : {}) });
      }
    }
  }
  if (aktif) aktif.dom += kayitlar.length;
}

// Ekranda sayı yerine görünen bozuk değer ve sayfanın yatayda taşması (360 px telefon dahil). Ekran başına pencerede bir kez.
const BOZUK = /(^|[\s(:₺])(NaN|undefined|Infinity|\[object Object\])(?=$|[\s).,:;₺%])/;
function gorunumDenetle() {
  setTimeout(() => {
    const kok = document.querySelector(".v3");
    if (!kok) return;
    const ad = ekranAdi();
    const m = BOZUK.exec(kok.innerText || "");
    if (m && !gorulenBozuk.has(`b:${ad}`)) {
      gorulenBozuk.add(`b:${ad}`);
      const i = m.index;
      yaz("gorunum", "bozuk-deger", "hata", { ekran: ad, deger: m[2], cevre: maskele(kok.innerText.slice(Math.max(0, i - 40), i + 40), 90) });
    }
    const tasma = document.documentElement.scrollWidth - window.innerWidth;
    if (tasma > 2 && !gorulenBozuk.has(`t:${ad}`)) {
      gorulenBozuk.add(`t:${ad}`);
      yaz("gorunum", "yatay-tasma", "uyari", { ekran: ad, px: tasma, genislik: window.innerWidth });
    }
  }, 250);
}

const ekranAdi = () => ekranDurumu.cekmece || ekranDurumu.sekme || "?";

// ── Ağ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
function fetchIzle() {
  asilFetch = globalThis.fetch?.bind(globalThis);
  if (!asilFetch) return;
  globalThis.fetch = async function (girdi, secenek) {
    const url = String(girdi?.url ?? girdi);
    if (url.includes(YEREL_ADRES) || !/^https?:|^\//.test(url)) return asilFetch(girdi, secenek);
    const yontem = String(secenek?.method || girdi?.method || "GET").toUpperCase();
    const a = adres(url);
    const kendi = url.startsWith(GONDERIM_ADRESI);
    const no = ++istekNo;
    const e = aktif;
    if (e) { e.ag++; e.agBekleyen++; }
    const bas = Date.now();
    bekleyen.set(no, { bas, ...a, yontem });
    let durum = 0, hata = null;
    try {
      const r = await asilFetch(girdi, secenek);
      durum = r.status;
      return r;
    } catch (err) {
      hata = err?.name === "AbortError" ? "zaman-asimi-ya-da-iptal" : maskele(err?.name || "ag-hatasi", 40);
      throw err;
    } finally {
      bekleyen.delete(no);
      const sure = Date.now() - bas;
      // Kendi gönderimimiz ağ yokken her pencereyi "hatalı" göstermesin diye bilgi sayılır.
      yaz("ag", "istek", kendi ? "bilgi" : istekSeviyesi(durum, sure, hata), { yontem, sunucu: a.sunucu, yol: a.yol, ms: sure, ...(durum ? { durum } : {}), ...(hata ? { hata } : {}) });
      if (e) { e.agBekleyen--; if (aktif === e) zamanla(ETKI_SURESI); }
    }
  };
}

// ── Uygulamanın bildirdikleri (V3App) ─────────────────────────────────────────────────────────────────────────────
export function kkEkran(sekme, cekmece) {
  const once = ekranDurumu;
  if (once.sekme === sekme && once.cekmece === cekmece) return;
  ekranDurumu = { sekme, cekmece };
  bilgi("ekran", "ekran", { sekme, cekmece: cekmece || null });
  if (aktif) {
    if (once.cekmece !== cekmece) aktif.cekmece.push({ once: once.cekmece, sonra: cekmece });
    if (once.sekme !== sekme) aktif.ekran.push({ once: once.sekme, sonra: sekme });
  }
  gorunumDenetle();
}

// Veri değişikliği: kaynak "kullanici" (commit) dokunuşa bağlanır; "bulut" (başka üyenin değişikliği) ayrı satırdır.
export function kkVeri(once, sonra, kaynak = "kullanici") {
  if (!kk || once === sonra) return;
  const fark = veriFarki(once, sonra);
  if (!Object.keys(fark).length) return;
  if (kaynak === "kullanici" && aktif) aktif.veri.push(fark);
  else bilgi("veri", kaynak === "bulut" ? "bulut-degisikligi" : "degisiklik", { fark: Object.keys(fark) });
  sonVeri = sonra;
  clearTimeout(denetimZamani);
  denetimZamani = setTimeout(veriyiDenetle, 400);
}
function veriyiDenetle() {
  if (!denetim || !sonVeri) return;
  let bulgular;
  try { bulgular = denetim(sonVeri); } catch (err) { bulgular = [{ s: "hata", kural: "hesap-coktu", not: maskele(err?.message, 120) }]; }
  for (const b of bulgular) yaz("veri", "tutarlilik", b.s, { kural: b.kural, not: b.not, ekran: ekranAdi() });
}
// V3App hesap motorunu verir: state → [{ s, kural, not }] (karaKutu.veriDenetimi + dönem hesabı).
export function kkDenetimAyarla(fn) { denetim = fn ? s => fn(s, veriDenetimi) : null; }

export function kkDogrulama(hatalar) { bilgi("eylem", "dogrulama", { sayi: hatalar?.length || 0, ...(TEST_TOOLS ? { metin: maskele(hatalar?.[0], 100) } : {}) }); }
export function kkHata(kaynak, err) {
  if (aktif) aktif.hata = true;
  yaz(kaynak, "hata", "hata", { ad: maskele(err?.name, 40), mesaj: maskele(err?.message || err, 160), ekran: ekranAdi() });
}
export function kkBulut(durum, hata) {
  yaz("bulut", "durum", durum === "error" ? "hata" : "bilgi", { durum, ...(hata ? { mesaj: maskele(hata, 160) } : {}) });
}

// ── Gönderim ─────────────────────────────────────────────────────────────────────────────────────────────────────
// kullanici: Firebase oturum kullanıcısı (getIdToken). Test ekranlarındaki sahte hesapta getIdToken yoktur, gönderim olmaz.
export function kkPaylasim(kullanici, izin) {
  gonderim = { kullanici: kullanici?.getIdToken ? kullanici : null, izin: izin === true };
  gonder();
}
async function gonder() {
  if (!kk || GELISTIRME || gonderiliyor || !gonderim.izin || !gonderim.kullanici) return;
  gonderiliyor = true;
  try {
    for (const p of kk.saklanan()) {
      if (!gonderim.izin) break;
      let token;
      try { token = await gonderim.kullanici.getIdToken(); } catch { break; }
      let r;
      try {
        r = await globalThis.fetch(GONDERIM_ADRESI, {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ad: p.ad, neden: p.neden, baslangic: p.baslangic, bitis: p.bitis, platform: platform(), derleme: DERLEME, gelistirici: TEST_TOOLS, kayit: p.satirlar })
        });
      } catch { break; }
      if (r.ok || r.status === 400 || r.status === 413) kk.sil(p.ad);
      else break;
    }
  } finally { gonderiliyor = false; }
}

// Geliştirme sunucusu: satırlar 3 sn'de bir toplu olarak Mac'e yazılır (logs/kara-kutu/).
function yereleAktar() {
  if (!yerelTampon.length || !asilFetch) return;
  const govde = yerelTampon.map(x => JSON.stringify(x)).join("\n");
  yerelTampon = [];
  asilFetch(YEREL_ADRES, { method: "POST", headers: { "Content-Type": "text/plain" }, body: govde, keepalive: true }).catch(() => {});
}

// ── Kurulum ──────────────────────────────────────────────────────────────────────────────────────────────────────
export function kur() {
  if (kk || typeof window === "undefined") return;
  try {
    kk = createKaraKutu({ gelistirici: TEST_TOOLS, onSatir: GELISTIRME ? s => yerelTampon.push(s) : null, saklandi: () => { gorulenBozuk = new Set(); gonder(); } });
    fetchIzle();
    kk.baslat();
    bilgi("uygulama", "acilis", { platform: platform(), derleme: DERLEME, gelistirici: TEST_TOOLS, ekran: `${window.innerWidth}x${window.innerHeight}`, adres: location.pathname + (location.search ? "?…" : "") });

    addEventListener("error", ev => kkHata("uygulama", ev.error || { name: "Error", message: ev.message }));
    addEventListener("unhandledrejection", ev => kkHata("uygulama", ev.reason));
    const asilConsole = console.error.bind(console);
    console.error = (...a) => {
      try { yaz("uygulama", "konsol-hatasi", "hata", { mesaj: maskele(a.map(x => x?.message || x).join(" "), 200), ekran: ekranAdi() }); } catch { /* kayıt en iyi çaba */ }
      asilConsole(...a);
    };
    const asilConfirm = window.confirm?.bind(window);
    if (asilConfirm) window.confirm = m => { const r = asilConfirm(m); if (aktif) aktif.onay = r ? "kabul" : "ret"; bilgi("eylem", "onay-penceresi", { sonuc: r ? "kabul" : "ret" }); return r; };

    document.addEventListener("click", dokunma, true);
    // Öznitelikler de izlenir: yalnız seçimi değiştiren düğme (aria-pressed, sınıf) de görünür bir etkidir.
    new MutationObserver(degisiklik).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });

    // Arka plana geçerken pencere diske yazılır; uygulama arka planda kapatılırsa sonraki açılış bunu çökme saymaz.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (aktif) bitir();
        for (const b of bekleyen.values()) if (Date.now() - b.bas > YAVAS) yaz("ag", "cevapsiz", "uyari", { yontem: b.yontem, sunucu: b.sunucu, yol: b.yol, ms: Date.now() - b.bas });
        bilgi("uygulama", "arka_plan");
        kk.kaydet();
        yereleAktar();
      } else {
        bilgi("uygulama", "on_plan");
        kk.denetle();
        gonder();
      }
    });
    setInterval(() => {
      // Yapay zekâ istekleri 310 sn'ye kadar sürebilir (functions/index.js); bundan uzun süren istek cevapsız sayılır.
      for (const [no, b] of bekleyen) if (Date.now() - b.bas > AZAMI_BEKLEME) { bekleyen.delete(no); yaz("ag", "cevapsiz", "hata", { yontem: b.yontem, sunucu: b.sunucu, yol: b.yol, ms: Date.now() - b.bas }); }
      kk.denetle();
      kk.kaydet();
    }, 30000);
    setInterval(gonder, 5 * 60 * 1000);
    if (GELISTIRME) setInterval(yereleAktar, 3000);
  } catch { kk = null; /* kayıt kurulamazsa uygulama etkilenmez */ }
}
