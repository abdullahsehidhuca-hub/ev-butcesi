// Uygulama kaydını paylaşma tercihi (kara kutu, karaKutu.js; Arayüz ve Metin danışmanı kararları 2026-12-16).
// Giriş yapılıp bütçe açıldıktan sonra, bu hesapta tercih hiç verilmemişse bir kez açılır (V3App); Ayarlar › Uygulama kaydını
// paylaş satırı da bu çekmeceyi açar. İki eşit düğme, önceden seçili yok; Ayarlar'dan açılınca mevcut seçim ✓ ile işaretlidir.
// Kapat (×, dışa dokunma, geri tuşu) karar verilmedi sayılır: hiçbir şey kaydedilmez, sonraki açılışta bir kez daha sorulur.
// Seçim kaydedilemezse çekmece açık kalır ve satır içi hata görünür; kayıtlı olmayan tercihle hiçbir şey gönderilmez.
import { useState } from "react";
import { Sheet } from "../ui.jsx";

const SECENEKLER = [[true, "Paylaşmak istiyorum"], [false, "Paylaşmak istemiyorum"]];

// deger: true | false | null (seçilmedi). onSec(deger) kaydı yapar, başarılıysa true döner.
export default function PaylasimSheet({ ilk, deger, onSec, onClose }) {
  const [hata, setHata] = useState(false);
  const sec = v => { if (onSec(v)) return; setHata(true); };
  return (
    <Sheet title="Hata olursa uygulama kaydı paylaşılsın mı?" onClose={onClose}>
      <p className="v3-sheet-text">Uygulama, cihazınızda son 10 dakikada olanları tutar. Kayıtta açılan ekranlar, dokunduğunuz düğmelerin ne yaptığı, internet isteklerinin sonucu ve süresi ile hatalar bulunur. Sorun çıkmazsa kayıt kendiliğinden silinir. Hata ya da beklenmeyen bir durum olursa kayıt, ardından gelen 10 dakikayla birlikte saklanır.</p>
      <p className="v3-sheet-text">Tutarlar, açıklamalar, hesap, kart ve kategori adları ile e-posta adresiniz kayda girmez.</p>
      <p className="v3-sheet-text">Paylaşırsanız saklanan kayıt, üye hesabınızla birlikte geliştiriciye iletilir ve 30 gün sonra silinir. Paylaşmazsanız cihazınızda kalır.</p>
      {hata && <p className="v3-error" role="alert">Seçiminiz kaydedilemedi. Lütfen tekrar dokunun. Olmazsa ekranı kapatıp sonra yeniden deneyin.</p>}
      <div className="v3-choices" role="group" aria-label="Uygulama kaydı paylaşımı">
        {SECENEKLER.map(([v, label]) => (
          <button key={label} type="button" className="v3-choice" data-kk="cekmece" aria-pressed={ilk ? undefined : deger === v} onClick={() => sec(v)}>
            {!ilk && deger === v && <span aria-hidden="true">✓ </span>}{label}
          </button>
        ))}
      </div>
      <p className="v3-hint" style={{ margin: "12px 4px 0" }}>
        {ilk ? "Kapatırsanız bir sonraki açılışta yeniden sorulur. Tercihi Ayarlar'dan değiştirebilirsiniz."
          : "Paylaşımı kapatırsanız bekleyen kayıtlar geliştiriciye ulaşmaz, cihazınızda kalır. Yer açmak için en eskileri kendiliğinden silinir."}
      </p>
    </Sheet>
  );
}
