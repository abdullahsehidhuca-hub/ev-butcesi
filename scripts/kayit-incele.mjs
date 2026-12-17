// Uygulama kaydı (kara kutu, src/v3/karaKutu.js) dökümü: son N dakikada uygulamanın kendi yazdığı hatalar, yanlış çalışan düğmeler,
// istekler ve dokunuş zaman çizelgesi Markdown olarak çıkar. Canlı testten sonra "20 dakikadır kullanıyorum, kayıtları incele"
// denince bu araç çalıştırılır; düzeltme talebi dökümdeki bulgulardan yazılır (CLAUDE.md › Uygulama kaydı).
//
//   node scripts/kayit-incele.mjs --dakika 20             son 20 dakika (varsayılan 60), yerel + bulut
//   node scripts/kayit-incele.mjs --dakika 20 --kaynak yerel   yalnız geliştirme sunucusunun yazdıkları (npm run dev, ios:canli)
//   node scripts/kayit-incele.mjs --dakika 90 --kaynak bulut   yalnız Firebase'e gönderilenler (TestFlight, paylaşım açık)
//   node scripts/kayit-incele.mjs ... --cikti logs/kara-kutu/dokum.md   dökümü dosyaya da yazar
//
// Okunan yerler: logs/kara-kutu/*.jsonl (vite.config.js yazar) ve Realtime Database errorLogs/ (Firebase CLI oturumuyla; bu yol
// uygulamaya kapalıdır). Hiçbir şeyi değiştirmez. Sorunsuz dakikalar yalnız geliştirici kipinde (TestFlight, geliştirme) tutulur;
// App Store derlemesinde dökümde görünmeyen dakika "sorun kaydedilmedi" demektir.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROJE = "ev-butcesi-96167";
const arg = (ad, varsayilan) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : varsayilan; };
const dakika = Number(arg("--dakika", 60)) || 60;
const kaynak = arg("--kaynak", "hepsi");
const cikti = arg("--cikti", null);
const simdi = Date.now();
const baslangic = simdi - dakika * 60000;
const notlar = [];

const ayristir = (metin, etiket) => metin.split("\n").filter(Boolean).map(l => { try { return { ...JSON.parse(l), _k: etiket }; } catch { return null; } }).filter(Boolean);

function yerel() {
  const klasor = join(root, "logs", "kara-kutu");
  if (!existsSync(klasor)) { notlar.push("Yerel kayıt yok (logs/kara-kutu/): geliştirme sunucusu bu sürede açılmamış."); return []; }
  return readdirSync(klasor).filter(f => f.endsWith(".jsonl")).sort().flatMap(f => ayristir(readFileSync(join(klasor, f), "utf8"), "yerel"));
}

function bulut() {
  let ham;
  try {
    ham = execFileSync("firebase", ["database:get", "/errorLogs", "--project", PROJE], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    notlar.push(`Bulut okunamadı (firebase database:get): ${String(e.stderr || e.message).split("\n")[0]}. Çözüm: firebase login.`);
    return [];
  }
  const agac = JSON.parse(ham || "null") || {};
  const out = [];
  let pencere = 0;
  for (const [uid, kayitlar] of Object.entries(agac)) {
    for (const k of Object.values(kayitlar || {})) {
      if (!k?.kayit || (k.bitis && Date.parse(k.bitis) < baslangic)) continue;
      pencere++;
      out.push(...ayristir(k.kayit, `bulut:${uid.slice(0, 6)}:${k.platform || "?"}:${k.neden}`));
    }
  }
  notlar.push(`Bulut: ${pencere} pencere okundu (errorLogs, ${PROJE}).`);
  return out;
}

const satirlar = [...(kaynak !== "bulut" ? yerel() : []), ...(kaynak !== "yerel" ? bulut() : [])]
  .filter(s => Date.parse(s.z) >= baslangic)
  .sort((a, b) => a.z.localeCompare(b.z));

const saat = z => new Date(z).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ozet = s => {
  if (s.t === "dokunma") return `dokunma "${s.etiket}" (${s.tur}${s.fiil ? `/${s.fiil}` : ""}) @${s.ekran} → ${(s.etkiler || []).join(" ") || "etkisiz"}`;
  if (s.t === "istek" || s.t === "cevapsiz") return `${s.t} ${s.yontem} ${s.sunucu}${s.yol} ${s.durum ?? ""}${s.hata ? ` ${s.hata}` : ""} ${s.ms} ms`;
  if (s.t === "ekran") return `ekran ${s.sekme}${s.cekmece ? ` › ${s.cekmece}` : ""}`;
  const { z, k, t, s: sev, _k, ...rest } = s;
  return `${k}/${t} ${JSON.stringify(rest)}`;
};

const sorunlar = satirlar.filter(s => s.s !== "bilgi");
const sayim = {};
for (const s of sorunlar) for (const b of s.bulgular || [{ kural: s.kural || s.t }]) sayim[`${s.s} · ${b.kural}`] = (sayim[`${s.s} · ${b.kural}`] || 0) + 1;

const md = [];
md.push(`# Uygulama kaydı dökümü · son ${dakika} dakika`, "");
md.push(`Oluşturma: ${new Date(simdi).toLocaleString("tr-TR")} · kaynak: ${kaynak} · ${satirlar.length} satır, ${sorunlar.length} sorun satırı`, "");
for (const n of notlar) md.push(`- ${n}`);
if (!satirlar.length) md.push("", "Bu sürede kayıt yok. Uygulama geliştirme sunucusundan (npm run ios:canli) açılmadıysa ve paylaşım kapalıysa kayıt bu Mac'e ulaşmaz.");

md.push("", "## Özet", "");
if (!sorunlar.length) md.push("Uyarı ya da hata yok.");
for (const [k, n] of Object.entries(sayim).sort((a, b) => b[1] - a[1])) md.push(`- ${k}: ${n}`);

md.push("", "## Bulgular (öncesindeki 5 satırla)", "");
for (const s of sorunlar) {
  const i = satirlar.indexOf(s);
  md.push(`### ${saat(s.z)} · ${s.s.toUpperCase()} · ${(s.bulgular || []).map(b => b.kural).join(", ") || s.kural || s.t} · ${s._k}`);
  for (const b of s.bulgular || []) md.push(`- ${b.not}`);
  if (s.not && !s.bulgular) md.push(`- ${s.not}`);
  md.push("", "```", ...satirlar.slice(Math.max(0, i - 5), i + 1).map(x => `${saat(x.z)} ${x.s === "bilgi" ? " " : "!"} ${ozet(x)}`), "```", "");
}

md.push("## İstekler", "", "| Sunucu ve yol | Sayı | Hatalı | Ort. ms | En uzun ms |", "| --- | --- | --- | --- | --- |");
const istek = {};
for (const s of satirlar.filter(x => x.t === "istek" || x.t === "cevapsiz")) {
  const k = `${s.yontem} ${s.sunucu}${s.yol}`;
  const v = istek[k] ||= { n: 0, h: 0, top: 0, max: 0 };
  v.n++; if (s.s === "hata") v.h++; v.top += s.ms || 0; v.max = Math.max(v.max, s.ms || 0);
}
for (const [k, v] of Object.entries(istek).sort((a, b) => b[1].h - a[1].h || b[1].n - a[1].n)) md.push(`| ${k} | ${v.n} | ${v.h} | ${Math.round(v.top / v.n)} | ${v.max} |`);

md.push("", "## Zaman çizelgesi (ekranlar, dokunuşlar ve sonuçları)", "", "```");
for (const s of satirlar.filter(x => ["ekran", "dokunma", "acilis", "arka_plan", "on_plan", "yarim", "hata", "konsol-hatasi", "bozuk-deger", "yatay-tasma", "tutarlilik", "bildirim", "hata-yazisi"].includes(x.t))) {
  md.push(`${saat(s.z)} ${s.s === "bilgi" ? " " : "!"} ${ozet(s)}`);
}
md.push("```", "");

const metin = md.join("\n");
if (cikti) { mkdirSync(dirname(join(root, cikti)), { recursive: true }); writeFileSync(join(root, cikti), metin, "utf8"); }
console.log(metin);
