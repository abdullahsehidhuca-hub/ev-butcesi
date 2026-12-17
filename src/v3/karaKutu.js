// Uygulama kaydı ("kara kutu", Abdullah 2026-12-16). Uygulamanın son 10 dakikası tek satırlık kayıtlar olarak bu cihazda tutulur:
// açılış, açılan ekran ve çekmece, dokunulan düğme ve o dokunuşun NE YAPTIĞI (veri değişti mi, çekmece açıldı/kapandı mı, internet
// isteği gitti mi, hata yazısı çıktı mı), internet istekleri (sunucu, yol, sonuç kodu, süre), bulut eşitleme durumu ve hatalar.
// Çökme olmadan yanlış çalışan düğmeler de yakalanır (eylemDegerlendir): hiçbir şey yapmayan dokunuş, veri değiştirmeyen "Kaydet",
// kayıt silen "Ekle", veri değiştiren "Vazgeç", kapanmayan çekmece, iki kez işleyen eylem. Her veri değişikliğinden sonra veri
// tutarlılığı (veriDenetimi) ve ekranda "NaN", "undefined" gibi bozuk değer denetlenir (karaKutuTarayici.js).
// İçerik GİRMEZ: tutar, açıklama, hesap/kart/kategori adı, e-posta, istek/cevap gövdesi, sorgu dizesi. Rakamlar "#" olur.
// Her 10 dakikada pencere kapanır: uyarı ya da hata satırı yoksa silinir; varsa saklanır ve ARDINDAN gelen pencere de (hatadan sonra
// ne olduğu görünsün diye) saklanır. Düzgün kapanmayan pencere (çökme) sonraki açılışta "yarım" olarak saklanır.
// Geliştirici kipi (TestFlight ve geliştirme derlemesi, testTools.js): sorunsuz pencereler de saklanır ("temiz").
// Bu dosya tarayıcıya bağlı değildir (depolama ve saat dışarıdan gelir); düğüm testiyle sınanır: tests/kara-kutu.test.js.
// Tarayıcı kancaları ve geliştiriciye gönderim: karaKutuTarayici.js. Okuma aracı: scripts/kayit-incele.mjs.

export const PENCERE = 10 * 60 * 1000;
export const YAVAS = 15000;                 // bu süreyi aşan istek uyarıdır (cevapsız kalmaya yakın)
export const ETKI_SURESI = 1500;            // dokunuştan sonra etkilerin beklendiği süre
const PENCERE_SATIR = 1500;
const BILGI_SINIRI = 1000;                  // aşılınca yalnız uyarı ve hata satırları yazılır
const SATIR_SINIRI = 1200;
const SAKLANAN_SINIRI = 20;
const SAKLANAN_KARAKTER = 1000000;          // localStorage bütçe verisiyle paylaşılır; kayıt onu sıkıştırmasın

export const ETKIN_KEY = "evButcesi.kk.etkin";
export const SAKLANAN_KEY = "evButcesi.kk.saklanan";
export const PAYLASIM_KEY = "evButcesi.kk.paylasim";

const SEVIYE = { bilgi: 0, uyari: 1, hata: 2 };
const enYuksek = list => list.reduce((a, b) => (SEVIYE[b] > SEVIYE[a] ? b : a), "bilgi");

// Metin kayda girmeden önce: e-posta atılır, rakamlar "#" olur (tutar, tarih, kart numarası), boşluklar sadeleşir, kısaltılır.
export function maskele(v, n = 120) {
  return String(v ?? "").replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "<e-posta>").replace(/\d/g, "#").replace(/\s+/g, " ").trim().slice(0, n);
}

// "https://h/a/b?x=1" → { sunucu: "h", yol: "/a/b" }; sorgu dizesi atılır, uzun kimlikler ve rakamlı parçalar ":kimlik" olur.
export function adres(u) {
  try {
    const a = new URL(String(u?.url ?? u), "http://yerel");
    const yol = a.pathname.split("/").map(p => (/^[A-Za-z0-9_-]{20,}$/.test(p) || /\d{3,}/.test(p) ? ":kimlik" : p)).join("/").slice(0, 160);
    return { sunucu: a.host, yol };
  } catch { return { sunucu: "?", yol: "" }; }
}

// Ağ hatası, zaman aşımı, 5xx, 408, 429 → hata; yavaş → uyarı; diğer 4xx kullanıcı hatasıdır (yanlış şifre gibi) → bilgi.
export function istekSeviyesi(durum, sure, hata) {
  if (hata || durum >= 500 || durum === 408 || durum === 429) return "hata";
  return sure > YAVAS ? "uyari" : "bilgi";
}

// Veri değişikliğinin özeti (değer değil, yalnız sayılar ve alan adları): { accounts: { once, sonra, degisen }, settings: { alanlar } }.
export function veriFarki(once, sonra) {
  const fark = {};
  for (const k of new Set([...Object.keys(once || {}), ...Object.keys(sonra || {})])) {
    const a = once?.[k], b = sonra?.[k];
    if (a === b) continue;
    if (k === "settings") {
      const alanlar = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(x => a?.[x] !== b?.[x]);
      if (alanlar.length) fark.settings = { alanlar };
    } else if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a)) {
      const ka = Object.keys(a), kb = Object.keys(b);
      const degisen = kb.filter(id => id in a && a[id] !== b[id]).length;
      if (ka.length !== kb.length || degisen) fark[k] = { once: ka.length, sonra: kb.length, degisen };
    } else fark[k] = { degisti: true };
  }
  return fark;
}

const azalan = fark => Object.entries(fark).filter(([, v]) => v.sonra < v.once).map(([k]) => k);
const artan = fark => Object.entries(fark).filter(([, v]) => v.sonra > v.once).map(([k]) => k);

// Sayı olması gereken her yerde sonlu sayı: NaN / Infinity bulunan alan yolları (en çok 5).
export function bozukSayilar(obj, yol = "", out = [], derinlik = 0) {
  if (out.length >= 5 || derinlik > 8 || obj == null) return out;
  if (typeof obj === "number") { if (!Number.isFinite(obj)) out.push(yol || "(kök)"); return out; }
  if (typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    // Kayıt kimlikleri yola girmez (kişisel ad olabilir); yalnız yapı görünür.
    const parca = Array.isArray(obj) ? "[]" : /^[a-z][A-Za-z]*$/.test(k) ? k : "*";
    bozukSayilar(v, yol ? `${yol}.${parca}` : parca, out, derinlik + 1);
  }
  return out;
}

// Veri tutarlılığı: çökme olmadan yanlış hesaplanan ya da kopuk kalan kayıtlar. Dönüş: [{ s, kural, not }]. Değer yazılmaz.
export function veriDenetimi(state, donem) {
  const out = [];
  const acc = state?.accounts || {}, cat = state?.categories || {}, obl = state?.obligations || {};
  const say = { tutar: 0, hesap: 0, kategori: 0, odeme: 0, odemeHesap: 0 };
  for (const t of Object.values(state?.transactions || {})) {
    if (!Number.isFinite(t?.amount) || !Number.isInteger(t.amount)) say.tutar++;
    if (t?.accountId && !acc[t.accountId]) say.hesap++;
    if (t?.toAccountId && !acc[t.toAccountId]) say.hesap++;
    if (t?.categoryId && !cat[t.categoryId]) say.kategori++;
    if (t?.obligationId && !obl[t.obligationId]) say.odeme++;
  }
  for (const o of Object.values(obl)) if (o?.accountId && !acc[o.accountId]) say.odemeHesap++;
  if (say.tutar) out.push({ s: "hata", kural: "gecersiz-tutar", not: `${say.tutar} işlemin tutarı tam sayı (kuruş) değil` });
  if (say.hesap) out.push({ s: "uyari", kural: "kopuk-hesap", not: `${say.hesap} işlem olmayan bir hesaba bağlı` });
  if (say.kategori) out.push({ s: "uyari", kural: "kopuk-kategori", not: `${say.kategori} işlem olmayan bir kategoriye bağlı` });
  if (say.odeme) out.push({ s: "uyari", kural: "kopuk-odeme", not: `${say.odeme} işlem olmayan bir düzenli ödemeye bağlı` });
  if (say.odemeHesap) out.push({ s: "uyari", kural: "kopuk-odeme-hesabi", not: `${say.odemeHesap} düzenli ödeme olmayan bir hesaba bağlı` });
  if (donem !== undefined) {
    const bozuk = bozukSayilar(donem);
    if (bozuk.length) out.push({ s: "hata", kural: "bozuk-hesap", not: `dönem hesabında sayı olmayan değer: ${bozuk.join(", ")}` });
  }
  return out;
}

// Bir dokunuşun sonucu beklenene uyuyor mu? e: karaKutuTarayici.js'teki eylem kaydı. Dönüş: [{ s, kural, not }].
// tur: gonder (formun ana düğmesi) · vazgec · kapat (çekmecenin Kapat'ı) · sekme · satir (liste satırı) · dugme
// fiil (yalnız gonder): sil · kaydet · null. beklenti: öğedeki data-kk ("veri" | "cekmece" | "ekran" | "ag" | "yok") açık sözleşmedir.
export function eylemDegerlendir(e) {
  const out = [];
  const fark = e.veri.reduce((a, v) => ({ ...a, ...v }), {});
  const veri = Object.keys(fark).length > 0;
  const cekmece = e.cekmece.length > 0, ekran = e.ekran.length > 0;
  const gorunur = e.dom > 0 || cekmece || ekran || e.bildirim || e.dogrulama;
  const herhangi = veri || gorunur || e.ag > 0 || e.onay || e.dosya || e.indirme;
  const ekle = (s, kural, not) => out.push({ s, kural, not });

  if (e.hata) ekle("hata", "eylemde-hata", "dokunuştan sonra uygulama hatası oluştu");
  if (e.beklenti === "yok") return out;
  if (!herhangi) ekle("uyari", "etkisiz-dokunma", "dokunuş hiçbir şey yapmadı: ekran, veri ve istek değişmedi");
  if (e.beklenti && herhangi) {
    const ok = { veri, cekmece, ekran, ag: e.ag > 0 }[e.beklenti];
    if (ok === false && !e.dogrulama && e.onay !== "ret") ekle("hata", "eksik-islev", `beklenen etki olmadı: ${e.beklenti}`);
  }
  if (e.tur === "gonder" && herhangi && !e.dogrulama && e.onay !== "ret") {
    if (!veri && !e.ag && !cekmece && !ekran && !e.indirme) ekle("hata", "eksik-islev", "ana düğme çalıştı ama veri değişmedi, istek gitmedi, çekmece kapanmadı");
    if (e.fiil === "sil" && veri && !azalan(fark).length) ekle("hata", "eksik-islev", "silme düğmesi kayıt sayısını azaltmadı");
    if (e.fiil === "sil" && artan(fark).length) ekle("uyari", "fazla-islev", `silme düğmesi kayıt ekledi: ${artan(fark).join(", ")}`);
    if (e.fiil === "kaydet" && azalan(fark).length) ekle("hata", "fazla-islev", `kaydetme düğmesi kayıt sildi: ${azalan(fark).join(", ")}`);
  }
  if ((e.tur === "vazgec" || e.tur === "kapat") && veri) ekle("hata", "fazla-islev", `${e.tur === "vazgec" ? "Vazgeç" : "Kapat"} veriyi değiştirdi: ${Object.keys(fark).join(", ")}`);
  // Kapanınca önceki çekmeceye dönen akışlar (liste → düzenle) de çekmece değişikliği sayılır.
  if ((e.tur === "vazgec" || e.tur === "kapat") && !cekmece && e.icerideCekmece) ekle("hata", "eksik-islev", "çekmece kapanmadı");
  if ((e.tur === "satir" || e.tur === "sekme") && veri && e.beklenti !== "veri") ekle("uyari", "fazla-islev", `açma düğmesi veriyi değiştirdi: ${Object.keys(fark).join(", ")}`);
  if (e.tur === "sekme" && !ekran && !e.ayniSekme) ekle("hata", "eksik-islev", "sekme düğmesi ekranı değiştirmedi");
  const imzalar = e.veri.map(v => JSON.stringify(v));
  if (imzalar.some((x, i) => i > 0 && x === imzalar[i - 1] && x !== "{}")) ekle("uyari", "cift-islem", "aynı veri değişikliği tek dokunuşta iki kez yapıldı");
  return out;
}

function oku(storage, key, fallback) {
  try { const raw = storage?.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}
function yazDepo(storage, key, value) {
  try { storage?.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

// Paylaşım tercihi hesaba bağlıdır: { [uid]: true | false }. Verilmemişse null.
export function paylasimTercihi(uid, storage = globalThis.localStorage) {
  const v = uid ? oku(storage, PAYLASIM_KEY, {})[uid] : undefined;
  return v === true || v === false ? v : null;
}
export function paylasimKaydet(uid, deger, storage = globalThis.localStorage) {
  if (!uid) return false;
  const all = oku(storage, PAYLASIM_KEY, {});
  if (deger === true || deger === false) all[uid] = deger; else delete all[uid];
  return yazDepo(storage, PAYLASIM_KEY, all);
}

// Kayıt örneği. onSatir: her yazılan satır (geliştirme sunucusuna aktarım için); saklandi: pencere saklanınca.
export function createKaraKutu({ storage = globalThis.localStorage, now = () => Date.now(), gelistirici = false, onSatir = null, saklandi = () => {} } = {}) {
  let etkin = { baslangic: now(), satirlar: [], sonrakiniSakla: false };
  let bilgiSayisi = 0;

  const kaydet = () => yazDepo(storage, ETKIN_KEY, etkin);

  function yaz(k, t, s, alanlar) {
    const sev = s === "hata" || s === "uyari" ? s : "bilgi";
    if (sev === "bilgi" && (bilgiSayisi >= BILGI_SINIRI || etkin.satirlar.length >= PENCERE_SATIR)) return null;
    if (etkin.satirlar.length >= PENCERE_SATIR + 300) return null;
    if (sev === "bilgi") bilgiSayisi++;
    let satir = { z: new Date(now()).toISOString(), k, t, s: sev, ...(alanlar || {}) };
    if (JSON.stringify(satir).length > SATIR_SINIRI) satir = { z: satir.z, k, t, s: sev, kesildi: JSON.stringify(alanlar).slice(0, SATIR_SINIRI - 200) };
    etkin.satirlar.push(satir);
    if (sev !== "bilgi") kaydet();
    onSatir?.(satir);
    return satir;
  }

  function saklananlar() { return oku(storage, SAKLANAN_KEY, []); }
  function saklananaEkle(kayit) {
    let list = [...saklananlar(), kayit];
    while (list.length > SAKLANAN_SINIRI || (list.length > 1 && JSON.stringify(list).length > SAKLANAN_KARAKTER)) list = list.slice(1);
    if (!yazDepo(storage, SAKLANAN_KEY, list)) yazDepo(storage, SAKLANAN_KEY, list.slice(-3));
  }

  // Pencereyi kapatır: sorunluysa ya da önceki sorunluysa (ya da geliştirici kipindeyse) saklar, sonra yenisini başlatır.
  function kapat(sebep = "sure") {
    const satirlar = etkin.satirlar;
    const sorunlu = satirlar.some(x => x.s !== "bilgi");
    const neden = satirlar.some(x => x.t === "yarim") ? "yarim" : sorunlu ? "sorunlu" : etkin.sonrakiniSakla ? "sonrasi" : gelistirici ? "temiz" : null;
    if (satirlar.length && neden) {
      const bas = new Date(etkin.baslangic).toISOString();
      const kayit = { ad: `${bas.slice(0, 19).replace(/[:T]/g, "-")}-${neden}`, neden, baslangic: bas, bitis: satirlar[satirlar.length - 1].z,
        kapanis: sebep, satirlar: satirlar.map(x => JSON.stringify(x)).join("\n") };
      saklananaEkle(kayit);
      saklandi(kayit);
    }
    etkin = { baslangic: now(), satirlar: [], sonrakiniSakla: satirlar.length ? sorunlu : etkin.sonrakiniSakla };
    bilgiSayisi = 0;
    kaydet();
  }

  return {
    yaz,
    kapat,
    kaydet,
    // Açılış: önceki çalıştırmadan kalan pencere. Son satırı "arka plana geçti" değilse uygulama düzgün kapanmamıştır (çökme).
    baslat() {
      const onceki = oku(storage, ETKIN_KEY, null);
      if (onceki?.satirlar?.length) {
        etkin = { baslangic: onceki.baslangic || now(), satirlar: onceki.satirlar, sonrakiniSakla: !!onceki.sonrakiniSakla };
        const son = onceki.satirlar[onceki.satirlar.length - 1];
        if (son.t !== "arka_plan") etkin.satirlar.push({ z: son.z, k: "uygulama", t: "yarim", s: "uyari", not: "uygulama düzgün kapanmadı (çökme ya da zorla kapatma)" });
        kapat("onceki-acilis");
      } else if (onceki) etkin.sonrakiniSakla = !!onceki.sonrakiniSakla;
      etkin.baslangic = now();
      kaydet();
    },
    // Süre dolduysa pencereyi kapatır (zamanlayıcı ve ön plana dönüş çağırır).
    denetle() { if (now() - etkin.baslangic >= PENCERE) kapat("sure"); },
    saklanan: saklananlar,
    sil(ad) { yazDepo(storage, SAKLANAN_KEY, saklananlar().filter(x => x.ad !== ad)); },
    etkin: () => etkin,
    seviye: () => enYuksek(etkin.satirlar.map(x => x.s))
  };
}
