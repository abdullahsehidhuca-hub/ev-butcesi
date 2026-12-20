// Uygulama kaydı (kara kutu) uç noktası: uygulama (src/v3/karaKutuTarayici.js) saklanan 10 dakikalık pencereyi buraya gönderir.
// Yalnız kullanıcı "Uygulama kaydını paylaş" iznini verdiyse gönderim yapılır; izin uygulamada tutulur, burada yalnız oturum denetlenir.
// Kayıt Realtime Database'de errorLogs/{uid}/{anahtar} yoluna yazılır. Kök kuralı bu yolu istemciye açmaz (database.rules.json):
// okuyan ve yazan yalnız sunucu (yönetici SDK) ve geliştiricinin Firebase CLI oturumudur (scripts/kayit-incele.mjs).
// Kullanıcı başına günde en çok DAILY_LIMIT kayıt (errorLogCounters/{uid}); 30 günden eski kayıtlar her gün silinir (cleanup).
// Kayıtta tutar, açıklama, hesap/kart/kategori adı ve e-posta yoktur; uygulama satırları göndermeden önce maskeler.

import { getDatabase } from "firebase-admin/database";
import { adminApp, verifyUser } from "./ai/common.js";

export const DAILY_LIMIT = 200;
export const MAX_LOG_CHARS = 700 * 1024;
export const KEEP_DAYS = 30;
const REASONS = ["sorunlu", "sonrasi", "yarim", "temiz"];

const short = (v, n) => (typeof v === "string" ? v.slice(0, n) : null);
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });

// Gövde denetimi ağa çıkmadan sınanabilsin diye ayrı: geçerliyse yazılacak kayıt, değilse null.
export function parseLog(body, now = Date.now()) {
  const b = body && typeof body === "object" ? body : {};
  if (typeof b.kayit !== "string" || !b.kayit.trim() || b.kayit.length > MAX_LOG_CHARS) return null;
  if (!REASONS.includes(b.neden)) return null;
  return {
    zaman: now,
    neden: b.neden,
    ad: short(b.ad, 80),
    baslangic: short(b.baslangic, 40),
    bitis: short(b.bitis, 40),
    platform: short(b.platform, 20),
    derleme: short(b.derleme, 40),
    gelistirici: b.gelistirici === true,
    kayit: b.kayit
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const uid = await verifyUser(req);
  if (!uid) return res.status(401).json({ error: "Giriş yapmanız gerekiyor" });
  const log = parseLog(req.body);
  if (!log) return res.status(400).json({ error: "Kayıt biçimi geçersiz" });

  const db = getDatabase(adminApp());
  const day = today();
  try {
    const { committed } = await db.ref(`errorLogCounters/${uid}`).transaction(c => {
      const used = c?.gun === day ? c.sayi || 0 : 0;
      if (used >= DAILY_LIMIT) return;
      return { gun: day, sayi: used + 1 };
    });
    if (!committed) return res.status(429).json({ error: "Günlük kayıt sınırı doldu" });
    const ref = db.ref(`errorLogs/${uid}`).push();
    await ref.set(log);
    return res.status(200).json({ ok: true, id: ref.key });
  } catch (e) {
    console.error("errorLog yazılamadı", e?.message);
    return res.status(503).json({ error: "Geçici bir sorun oluştu" });
  }
}

// Her gün: zaman alanı KEEP_DAYS günden eski kayıtlar silinir (errorLogs/{uid} altında zaman dizinli).
export async function cleanup(now = Date.now()) {
  const db = getDatabase(adminApp());
  const cutoff = now - KEEP_DAYS * 86400000;
  // Kullanıcı listesi küçük sayaç yolundan alınır; bütün kayıtlar indirilmez.
  const users = (await db.ref("errorLogCounters").once("value")).val() || {};
  let removed = 0;
  for (const uid of Object.keys(users)) {
    const old = await db.ref(`errorLogs/${uid}`).orderByChild("zaman").endAt(cutoff).once("value");
    const patch = {};
    old.forEach(s => { patch[s.key] = null; });
    removed += Object.keys(patch).length;
    if (Object.keys(patch).length) await db.ref(`errorLogs/${uid}`).update(patch);
  }
  return removed;
}
