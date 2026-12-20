// Uygulama kaydı (kara kutu, src/v3/karaKutu.js) ve sunucu uç noktası (functions/errorLog.js). Tarayıcı ve Firebase'e bağlanılmaz:
// depolama bellekte taklit edilir, saat elle ilerletilir. Çalıştırma: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createKaraKutu, eylemDegerlendir, veriFarki, veriDenetimi, maskele, adres, istekSeviyesi, paylasimTercihi, paylasimKaydet, PENCERE, ETKIN_KEY, SAKLANAN_KEY } from "../src/v3/karaKutu.js";
import { parseLog, MAX_LOG_CHARS } from "../functions/errorLog.js";
import { errorLog } from "../functions/index.js";
import { buildSampleState, SAMPLE_TODAY } from "../src/v3/sampleData.js";
import { computePeriod, periodOf } from "../src/core/index.js";

const bellek = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
const saat = (t = Date.UTC(2026, 11, 16, 9)) => { const c = { t, now: () => c.t, ileri: ms => { c.t += ms; } }; return c; };
const kutu = (o = {}) => { const st = bellek(), c = saat(); return { st, c, kk: createKaraKutu({ storage: st, now: c.now, ...o }) }; };
const eylem = o => ({ tur: "dugme", fiil: null, beklenti: null, veri: [], cekmece: [], ekran: [], ag: 0, dom: 0, onay: null, dogrulama: false, bildirim: false, dosya: false, indirme: false, hata: false, ...o });
const kurallar = e => eylemDegerlendir(eylem(e)).map(b => `${b.s}:${b.kural}`);

test("sorunsuz 10 dakika silinir; hatalı pencere ve ardından gelen pencere saklanır", () => {
  const { kk, c } = kutu();
  kk.baslat();
  kk.yaz("ekran", "ekran", "bilgi", { sekme: "home" });
  c.ileri(PENCERE); kk.denetle();
  assert.equal(kk.saklanan().length, 0, "temiz pencere silinir");

  kk.yaz("ag", "istek", "hata", { durum: 503 });
  c.ileri(PENCERE); kk.denetle();
  kk.yaz("ekran", "ekran", "bilgi", { sekme: "plan" });
  c.ileri(PENCERE); kk.denetle();
  kk.yaz("ekran", "ekran", "bilgi", { sekme: "report" });
  c.ileri(PENCERE); kk.denetle();
  assert.deepEqual(kk.saklanan().map(p => p.neden), ["sorunlu", "sonrasi"], "hatalı ve sonraki pencere; üçüncüsü silinir");
  assert.match(kk.saklanan()[0].satirlar, /"durum":503/);
});

test("geliştirici kipinde temiz pencere de saklanır", () => {
  const { kk, c } = kutu({ gelistirici: true });
  kk.baslat();
  kk.yaz("ekran", "ekran", "bilgi", { sekme: "home" });
  c.ileri(PENCERE); kk.denetle();
  assert.deepEqual(kk.saklanan().map(p => p.neden), ["temiz"]);
});

test("düzgün kapanmayan pencere sonraki açılışta yarım olarak saklanır; arka planda kapatılan saklanmaz", () => {
  const st = bellek(), c = saat();
  const a = createKaraKutu({ storage: st, now: c.now });
  a.baslat(); a.yaz("ekran", "ekran", "bilgi", { sekme: "home" }); a.kaydet();
  const b = createKaraKutu({ storage: st, now: c.now });
  b.baslat();
  assert.deepEqual(b.saklanan().map(p => p.neden), ["yarim"]);

  const st2 = bellek();
  const d = createKaraKutu({ storage: st2, now: c.now });
  d.baslat(); d.yaz("ekran", "ekran", "bilgi", {}); d.yaz("uygulama", "arka_plan", "bilgi"); d.kaydet();
  const e = createKaraKutu({ storage: st2, now: c.now });
  e.baslat();
  assert.equal(e.saklanan().length, 0);
  assert.ok(st2.getItem(ETKIN_KEY));
});

test("saklanan pencere sayısı sınırlıdır, en eskisi düşer; sil gönderileni kaldırır", () => {
  const { kk, c, st } = kutu();
  kk.baslat();
  for (let i = 0; i < 25; i++) { kk.yaz("ag", "istek", "hata", { i }); c.ileri(PENCERE); kk.denetle(); }
  const list = JSON.parse(st.getItem(SAKLANAN_KEY));
  assert.equal(list.length, 20);
  kk.sil(list[0].ad);
  assert.equal(kk.saklanan().length, 19);
});

test("maskeleme: rakam ve e-posta kayda girmez; adreste sorgu dizesi ve kimlik atılır", () => {
  assert.equal(maskele("1.250,50 ₺ aktarıldı ali@ornek.com"), "#.###,## ₺ aktarıldı <e-posta>");
  assert.deepEqual(adres("https://x.firebaseio.com/families/AbCdEfGhIjKlMnOpQrStUv/v3?auth=gizli"), { sunucu: "x.firebaseio.com", yol: "/families/:kimlik/v3" });
  assert.equal(istekSeviyesi(503, 100), "hata");
  assert.equal(istekSeviyesi(400, 100), "bilgi");
  assert.equal(istekSeviyesi(200, 20000), "uyari");
  assert.equal(istekSeviyesi(0, 100, "TypeError"), "hata");
});

test("çökmeyen ama yanlış çalışan düğmeler hata sayılır", () => {
  assert.deepEqual(kurallar({}), ["uyari:etkisiz-dokunma"], "hiçbir şey yapmayan dokunuş");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "kaydet", dom: 2 }), ["hata:eksik-islev"], "Kaydet veri değiştirmedi, çekmece kapanmadı");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "kaydet", dom: 2, dogrulama: true }), [], "doğrulama yazısı çıktıysa kullanıcı hatasıdır");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "kaydet", veri: [{ transactions: { once: 3, sonra: 2, degisen: 0 } }], cekmece: [{ once: "quick", sonra: null }] }),
    ["hata:fazla-islev"], "Ekle kayıt sildi");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "sil", veri: [{ accounts: { once: 2, sonra: 2, degisen: 1 } }], cekmece: [{ once: "remove", sonra: null }] }),
    ["hata:eksik-islev"], "Sil kayıt sayısını azaltmadı");
  assert.deepEqual(kurallar({ tur: "vazgec", icerideCekmece: true, veri: [{ settings: { alanlar: ["payDay"] } }], cekmece: [{ once: "payday", sonra: null }] }),
    ["hata:fazla-islev"], "Vazgeç veri değiştirdi");
  assert.deepEqual(kurallar({ tur: "kapat", icerideCekmece: true, dom: 1 }), ["hata:eksik-islev"], "Kapat çekmeceyi kapatmadı");
  assert.deepEqual(kurallar({ tur: "satir", veri: [{ obligations: { once: 1, sonra: 1, degisen: 1 } }], cekmece: [{ once: null, sonra: "obligationEdit" }] }),
    ["uyari:fazla-islev"], "açma satırı veri değiştirdi");
  assert.deepEqual(kurallar({ tur: "sekme", dom: 3 }), ["hata:eksik-islev"], "sekme ekranı değiştirmedi");
  const f = { transactions: { once: 1, sonra: 2, degisen: 0 } };
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "kaydet", veri: [f, f], cekmece: [{ once: "quick", sonra: null }] }), ["uyari:cift-islem"], "aynı kayıt iki kez");
  assert.deepEqual(kurallar({ beklenti: "ag", dom: 1 }), ["hata:eksik-islev"], "data-kk sözleşmesi tutmadı");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "sil", onay: "ret" }), [], "onay penceresinde vazgeçildi");
  assert.deepEqual(kurallar({ tur: "gonder", fiil: "kaydet", veri: [f], cekmece: [{ once: "quick", sonra: null }] }), [], "doğru çalışan Kaydet");
});

test("veri farkı değer değil yalnız sayı ve alan adı tutar; veri denetimi kopuk kaydı ve bozuk hesabı bulur", () => {
  const s = buildSampleState();
  const id = Object.keys(s.transactions)[0];
  const t = s.transactions[id];
  const next = { ...s, transactions: { ...s.transactions, [id]: { ...t, accountId: "yok" } }, settings: { ...s.settings, payDay: 1 } };
  assert.deepEqual(veriFarki(s, next), { transactions: { once: Object.keys(s.transactions).length, sonra: Object.keys(s.transactions).length, degisen: 1 }, settings: { alanlar: ["payDay"] } });
  const p = periodOf(SAMPLE_TODAY, s.settings.payDay);
  assert.deepEqual(veriDenetimi(s, computePeriod(s, p)), [], "örnek veri tutarlı");
  assert.deepEqual(veriDenetimi(next).map(b => b.kural), ["kopuk-hesap"]);
  const bozuk = { ...s, transactions: { ...s.transactions, [id]: { ...t, amount: 12.5 } } };
  assert.deepEqual(veriDenetimi(bozuk, { toplam: NaN, kalemler: [{ kalan: Infinity }] }).map(b => b.kural), ["gecersiz-tutar", "bozuk-hesap"]);
});

test("paylaşım tercihi hesaba bağlıdır; verilmemişse null", () => {
  const st = bellek();
  assert.equal(paylasimTercihi("u1", st), null);
  assert.ok(paylasimKaydet("u1", true, st));
  assert.equal(paylasimTercihi("u1", st), true);
  assert.equal(paylasimTercihi("u2", st), null, "başka hesap ayrı sorulur");
  paylasimKaydet("u1", null, st);
  assert.equal(paylasimTercihi("u1", st), null);
  assert.equal(paylasimKaydet(null, true, st), false);
});

test("sunucu: kayıt gövdesi denetlenir; errorLog europe-west1'de ve gizli anahtar kullanmaz", async () => {
  assert.equal(parseLog({ neden: "sorunlu", kayit: "" }), null);
  assert.equal(parseLog({ neden: "baska", kayit: "x" }), null);
  assert.equal(parseLog({ neden: "sorunlu", kayit: "x".repeat(MAX_LOG_CHARS + 1) }), null);
  const r = parseLog({ neden: "temiz", kayit: "{}", ad: "a".repeat(200), gelistirici: "evet" }, 5);
  assert.equal(r.zaman, 5); assert.equal(r.ad.length, 80); assert.equal(r.gelistirici, false);
  assert.deepEqual(errorLog.__endpoint.region, ["europe-west1"]);
  assert.equal(errorLog.__endpoint.secretEnvironmentVariables, undefined, "gizli anahtar kullanmaz");
});
