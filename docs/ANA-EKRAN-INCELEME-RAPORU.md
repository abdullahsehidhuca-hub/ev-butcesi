# Ana ekran (Özet) inceleme raporu

Tarih: 30 Kasım 2026 · İş #121

Bu rapor uygulamaya başlamadan önce hazırlandı. Hiçbir kod değişmedi. Bulgular koddan okundu ve satır numarasıyla doğrulandı; ekran bu turda cihazda açılmadı. Giriş ve karşılama ekranlarının tasarım dili (kartlar, `setup-*` sınıfları, parlak ana düğme) korunacak; ana ekranda yeni bileşen yazılmayacak, mevcut `card`, `li`, `v3-alert`, `badge`, `why-btn` sınıfları kullanılacak.

---

## 1. Seçenek B neydi? (hatırlatma)

Ana ekrandaki büyük rakamın adı şu an **Serbest**. Motor bu rakamı dönemin **gelirinden** başlatır:

> Serbest = dönem geliri − düzenli ödemeler − harcamalar − ekstresi bu dönem ödenen kart harcamaları (yalnız kart ödeme ayarı “ödendiği dönemin bütçesinden” olan kartlarda) − önceki dönemden devreden açık (“sonraki bütçemden düşülsün” seçildiyse) + birikimden serbest tutara aktarılan − kategorilere ayrılan

(`src/core/engine.js:105` ve `:140`)

Hesaplarda **duran para bu rakama girmez.** Örnek: maaş 40.000 ₺, hesaplarınızda ayrıca 12.000 ₺ var. Serbest 40.000 ₺ üzerinden hesaplanır, 12.000 ₺ hiç görünmez. Bu sizin önceki işte söylediğiniz “bütçe, başlangıçta girilen hesaplardır” cümlesiyle çelişiyor.

- **Seçenek A (şimdiki hâl):** rakam gelirden başlar; olduğu gibi kalır, yalnız etiket ve çubuk düzeltilir.
- **Seçenek B:** **Kalan = bütçe hesaplarındaki para + henüz yatmamış gelir − ödenecekler − kategorilere ayrılan.** Yani “elimdeki para + gelecek maaş − çıkacaklar”.

**Önerim B.** Ekrandaki rakamlar ilk kez birbirini tutar. Risk: dönem kapatma, devreden ve testler motorun rakamına bağlı. Bunu önlemek için B'yi yalnız görünüm katmanında (`balanceView`) hesaplamayı öneriyorum; önceki işte Bloke'yi de böyle yapmıştık. Motorun dönem kapatma hesabı ve Rapor değişmez.

---

## 2. Ana ekranda görünüp motorda karşılığı olmayan iş var mı?

**Yok.** Ana ekrandaki her düğme bir çekmeceye ya da motor işlevine bağlı. Sorun karşılıksız düğme değil, **aynı paranın farklı yerlerden hesaplanmış ve birbirini tutmayan tutarlarla gösterilmesi**.

## 3. Motorda olup ana ekranda görünmeyen özellikler

| Özellik | Bugün nerede | Öneri |
| --- | --- | --- |
| Kategori limitleri (harcanan / limit) | Rapor | Ana ekrana eklenmesin; ekran kalabalıklaşır |
| Birikim hedefleri, acil durum fonu | Birikim çekmecesi | Hesaplar listesinin altına tek satır: “Birikim ve hedefler ›” |
| Taksit yükü, taksit deneme | Ödemeler | Ana ekrana eklenmesin |
| Döviz kuru girişi | Birikim ekranı | Kur eksik uyarısına “Kur gir” düğmesi |
| Hesap dökümü (Döküm penceresi) | Yalnız ana karttaki “Döküm” | Her hesap satırı da açsın |

---

## 4. Koddan doğrulanan sorunlar

### Veri ve hesap

1. **Çubuk ana rakamı tutmuyor.** Serbest, ekstresi bu dönem ödenen kart harcamalarını (kart ödeme ayarı B) ve devreden açığı da düşüyor, birikimden aktarılanı ekliyor (`engine.js:105`), ama çubuk yalnız ödemeler + harcama + kategorilere ayrılanı çiziyor (`Ozet.jsx:292`, `:384-389`). Bu üç kalemden biri olan kişide yeşil kısım Serbest'ten farklı görünür; varsayılan kart ayarında (A) ve devredeni olmayan kişide çubuk rakamı tutar. *(Spesifikasyonda yoktu, bu turda bulundu.)*
2. **Beş farklı tutar, ortak bir denklem yok.** Serbest (gelirden), “Bütçe hesaplarında” (gerçek bakiye), “Bloke” (ödenmemiş ödeme + günü gelmemiş talimat), “Kart blokesi” (bu dönem kart harcaması), “Hesaplar · net” (her şey). Kullanıcı bunları toplayıp bir sonuca varamıyor.
3. **“Hesaplar · net” kart borcunu ve arşivlenmiş hesapları sayıyor.** `accountsView` hiçbir hesabı ayıklamıyor (`selectors.js:300-302`); arşivlenmiş hesap ana ekranda listede de görünüyor (haftalık yükleme satırı ise arşivi ayıklıyor, `Ozet.jsx:260`). Döküm penceresindeki “Tüm hesaplar toplamı” kartları saymadığı için aynı ad iki yerde iki ayrı sayı veriyor. *(Arşiv kısmı bu turda bulundu.)*
4. **Eksiye düşüş uyarısı yalnız ilk maaşın yattığı hesaba bakıyor** (`selectors.js:30-33`, `:80`, `:92`, `:101`). Birden çok bütçe hesabı olan kişide uyarı yanlış alarm verir ya da hiç vermez; satırda hangi hesap olduğu da yazmıyor.
5. **“Yaklaşan · 5” sayısı en çok 5 çıkıyor**, çünkü liste 5'te kesiliyor (`selectors.js:211-219`). Gerçek sayı değil.

### Ekran yapısı

6. **Uyarı yığını ana rakamı aşağı itiyor.** Dönem kapatma, devreden, yedek, her talimat hesabı için ayrı aktarım kartı, bankayla karşılaştırma ve eksik kur aynı anda çıkabiliyor; hepsi ana karttan önce (`Ozet.jsx:316-370`).
7. **“Bu dönem … ödeme kaldı · Tümü” satırı iki sekmenin de altında** (`Ozet.jsx` dosya sonu). Son işlemler sekmesinde alakasız.
8. **Hesap satırlarına dokunulamıyor** (`Ozet.jsx:245`, `li` düz öğe). Üstteki “Birikim ›” bağlantısı hesapları açıyormuş gibi duruyor.
9. **“Gerçek tutarı gir” her satırda ek bir sütun açıyor** (`Ozet.jsx:462-464`); 360 px'te kalem adı “…” ile kesiliyor.
10. **Boş durumlarda sonraki adım yok:** “Yaklaşan ödeme yok.” düğmesiz; “Sağ alttaki + ile…” düğmenin yerini tarif ediyor.
11. **Hız rozeti yargılıyor:** “plandan 450 ₺ hızlı” turuncu, “plana göre geride” yeşil; ne anlama geldiği belirsiz.
12. **Çubuk açıklamasında ₺ yok**, yeşil kısmın ve gelir toplamının adı yazmıyor; ödenmiş ve bekleyen ödeme çubukta iki ton, açıklamada tek madde (`Ozet.jsx:385-394`).

### Metin

13. “Serbest”, “Bloke”, “Kart blokesi”, “Bütçelere ayrılan” sözlük dışı ya da karışık; iki “bloke” farklı şeyleri sayıyor.
14. Dönem kapatma başlığı “dönem”, düğmesi “Ay kapatmaya başla” diyor (`Ozet.jsx:318-320`).
15. Aktarım uyarısı “Ana hesaptan” diyor (`Ozet.jsx:346`); sözlükte “bütçe hesabı”.
16. Yedek uyarısı “tarayıcı temizlenirse” diyor (`Ozet.jsx:335`); uygulama yalnız iOS ve Android kabuğunda çalışıyor. Eşitleme ve kayıt hatalarında da “sayfa”, “sekme” geçiyor.
17. Eksik kur uyarısı ne yapılacağını söylemiyor (`Ozet.jsx:365-370`).
18. “Aile hesabı”, “aile yöneticisi” ifadeleri ana ekranda ve Ayarlar'daki “Yedekten geri yükle” alt yazısında (`Ayarlar.jsx:165`; ayrıca “Aile üyeleri” satırı `:156-157` ve “Tüm verileri sil” alt yazısı `:170`) hâlâ duruyor.

### Listeden gelen iki düzeltme

19. **Gerçek tutarı gir penceresi başlığı:** `PaySheet` başlığı her düzenli kalemde “{ad} ödendi mi?”, ana düğme “Ödendi” (`Sheets.jsx:112`, `:143`). Ana ekrandaki “Gerçek tutarı gir” de aynı pencereyi açtığı için başlık yanıltıyor. Kısmi ödeme kutusu da bu durumda anlamsız ve uzun tire içeriyor (`Sheets.jsx:139`).
20. **“Sonlandırma” başlığı düğmelere yapışık:** Düzenleme çekmecesinde Sonlandırma seçimi, formun Kaydet/Vazgeç düğmelerinin hemen altına ayrı bir bölüm boşluğu olmadan konmuş (`TanimSheet.jsx:285` → `:293`). Çözüm: Sonlandırma'yı ayrı bölüm olarak üstte 24 px, altta 8 px boşlukla ayırmak.

---

## 5. Önerilen ana ekran (üstten alta)

1. **Başlık:** “Dönemin 3. günü · 28 gün kaldı” / büyük başlık “28 Kasım – 27 Aralık”.
2. **Hata uyarıları** (yalnız kayıt ya da eşitleme hatası varsa).
3. **Ana kart:** “Kalan” + büyük rakam + “Günde 1.200 ₺”. Eksiyse altında “Dönem sonuna kadar 4.300 ₺ eksik.” ve “Ödemeleri gözden geçir”. Rozet nötr gri ve sayıyla: “Bugüne kadar planlanandan 450 ₺ fazla harcandı”.
4. **Çubuk (B seçilirse):** Ödenecek | Kategorilere ayrılan | Kalan; her biri ₺'lı ve adlı. Altında “Bütçe hesaplarında 12.000 ₺ · Beklenen gelir 40.000 ₺ · Döküm ›”. Satırların toplamı Kalan'a eşit olur ve bunu doğrulayan test yazılır.
5. **Kart satırı:** “Kartla harcanan 6.000 ₺ · Bu dönem ekstre … · Kartlar ›”.
6. **Bekleyen işler:** en çok iki uyarı kartı (öncelik: dönem kapat → devreden → aktarım → bankayla karşılaştır → eksik kur → yedek), gerisi tek satırda “2 bekleyen iş daha ›”.
7. **Hesaplar:** sağda “Tüm hesaplar toplamı” (kart ve döviz hariç, Döküm ile aynı sayı); arşivlenmiş hesaplar gizli; her satır dokunulur ve Döküm'ü açar; sonda “Birikim ve hedefler ›”.
8. **Yaklaşan:** sekme sayısız; eksiye düşüş satırı hesap adıyla ve iki satıra sararak; tutarı değişen satırın kendisi düğme, alt yazısında “Gerçek tutarı gir”; sonda “Tüm ödemeler · 8.200 ₺ kaldı ›”.
9. **Son işlemler:** boşsa “Henüz işlem yok.” + “Harcama ekle”; doluysa “Tüm işlemler ›”.
10. **Gerçek tutarı gir penceresi:** başlık “Gerçek tutarı gir: Elektrik”, gövde “Tahmini tutar 1.200 ₺. Faturadaki gerçek tutarı yazın; otomatik çekimin yerine bu tutar işlenir.”, düğme “Tutarı kaydet”, kısmi ödeme kutusu gizli.

Metinlerin tam listesi iş tanımındaki spesifikasyon tablosundadır; uygulama aşamasında Metin Danışmanı'na son kez sorulup öyle konacak.

Doğrulama planı: Android emülatörü ve iOS Simülatörü (uygulama kabuğunun içinde dahil), açık ve koyu tema, 360 px, büyük yazı boyutu; ardından TestFlight.

---

## 6. Sizden beklenen kararlar

1. **Ana rakam:** Seçenek **B** (önerim) mi, **A** mı?
2. **Adlar:** “Bloke” yerine “Ödenecek”, “Kart blokesi” yerine “Kartla harcanan”, “Bütçelere ayrılan” yerine “Kategorilere ayrılan”, “Serbest” yerine “Kalan” olsun mu?
3. **Başlık:** “Kasım” yerine tarih aralığı (“28 Kasım – 27 Aralık”) mı?
4. **Uyarılar:** ana kartın altında en çok iki tane görünsün, gerisi “N bekleyen iş daha” satırında toplansın mı?
5. **Nakit:** Nakit hesabı bütçe hesaplarına (dolayısıyla Kalan'a) girsin mi? (önceki işten açık)

## Değerlendirilen seçenekler

- **B'yi motorda mı görünümde mi hesaplamak:** Motorda değiştirmek dönem kapatma, devreden ve Rapor'u da değiştirirdi; görünümde hesaplamak bunları korur. Görünüm seçildi (karar sonrası).
- **Kategori limitleri ve taksitleri ana ekrana almak:** Ekranı kalabalıklaştıracağı için önerilmedi; Rapor ve Ödemeler'de kalıyor.
- **Uyarıları ayrı bir sekmeye taşımak:** Dönem kapatma gibi zorunlu işler gözden kaçabileceği için yerine en çok iki uyarı + özet satırı önerildi.
- **Zorluk:** Çubuk ile Serbest arasındaki fark (kart ekstresi ve devreden) ancak motor formülü okununca görüldü; B seçilirse bu fark kendiliğinden kapanıyor, A seçilirse çubuğa “Kart ekstresi” ve “Devreden” dilimleri eklenmeli.
