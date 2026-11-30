# Hesap fonksiyonları: ne hesaplar, nerede görünür, nasıl düzenlenir

Tarih: 2026-11-28. Bu belge uygulamadaki para hesaplarının dökümüdür. Her satırda fonksiyonun ne hesapladığı, ekranda nerede göründüğü ve kullanıcının rakamı nasıl değiştirebileceği yazılıdır. Son bölümde bu turda düzeltilen çift sayma ve görmezden gelme sorunları ile hâlâ karar bekleyen konular vardır.

## 1. Temel kavramlar

- **Dönem**: Bütçenin süresi. İlk girilen maaşın yattığı gün dönemin başlangıcıdır (`settings.payDay`). Maaşın hangi hesaba yattığı dönemi belirlemez.
- **Maaşın hesabı ne işe yarar?** İki işi vardır: maaş "alındı" işaretlenince o hesabın bakiyesi artar; bakiye tahmini ("hangi gün eksiye düşerim") ilk maaşın hesabını izler. Tek bütçe hesabı varsa artık sorulmaz.
- **Bütçe hesapları**: Gelir tarafındaki TL banka ve nakit hesapları. Birikim hesabı, gider takibi hesapları (otomatik ödemeler, kart aktarımları, günlük harcama), kredi kartları, döviz ve altın bu toplama girmez.
- **Serbest**: Dönem geliri − düzenli ödemeler − harcamalar − kart ekstresi yükü − devreden açık + birikimden aktarılan − bütçelere ayrılan. Bakiyeden değil dönemin gelirinden başlar (bkz. 4. bölüm, karar bekliyor).
- **Bloke**: Bu dönem çıkacak ama henüz çıkmamış ödemeler.

## 2. Fonksiyon dökümü

| Fonksiyon (dosya) | Ne hesaplar | Nerede görünür | Nasıl düzenlenir |
| --- | --- | --- | --- |
| `liveSummary` / `computePeriod` (src/core/engine.js) | Dönem geliri (alınan + beklenen), düzenli ödemeler, harcamalar, bütçelere ayrılan, Serbest | Özet ana rakamı ve maaş çubuğu, Serbest tutar dökümü | Gelir, ödeme ve harcama kayıtlarını düzelterek. Kapalı dönem dondurulur, değişmez |
| `balanceOf`, `movementsOf`, `autoCharges` (src/core/accounts.js) | Hesap bakiyesi: açılış bakiyesi + gerçekleşen hareketler. Kartta taksit ve abonelik dönem başında, hesapta talimatlı ödeme ödeme gününde kendiliğinden düşer | Hesaplar şeridi, Serbest tutar dökümündeki hesap satırları | Hesap düzenle (açılış bakiyesi), Bankayla karşılaştır, bakiye düzeltme |
| `effectOn` (src/core/accounts.js) | Bir işlemin hesaba etkisi (+ giriş, − çıkış). `inOpening` işaretli işlem bakiyeyi değiştirmez | Bakiyelerin hepsi | — |
| `balanceView` (src/v3/selectors.js) | Bütçe hesapları toplamı, tüm hesaplar toplamı, Bloke, bloke sonrası kalan | Özet'teki "Bütçe hesaplarında · Bloke" kutusu, Serbest tutar dökümü | Ödeme ya da hesap kaydı düzeltilerek |
| `forecast`, `resolveOptions` (src/v3/selectors.js) | Maaş hesabının gün gün tahmini, eksiye düşüş uyarısı ve çözüm seçenekleri | Özet'teki uyarı satırı | Ödeme tarihini öteleme, nakitten aktarım, kısmi ödeme planı |
| `paymentsOf`, `paymentsView` (src/v3/selectors.js) | Dönemin ödeme kalemleri, toplam ve kalan ödeme | Ödemeler sekmesi, Özet'in altındaki "Bu dönem … ödeme kaldı" satırı | Ödemeyi düzenle, ödendi işaretle, sonlandır |
| `occurrence`, `amountFor`, `isAutopay` (src/core/schedule.js) | Ödemenin hangi dönemde, hangi gün, hangi tutarla düştüğü; zam sonrası tutar; talimatın başladığı dönem | Ödemeler, Ayarlar | Düzenleme çekmecesinde "… döneminden itibaren tutar" ve "Otomatik talimatla ödeniyor" |
| `cardBudget` (src/core/cardBudget.js) | Kart harcamasının hangi dönemin bütçesinden düşeceği; kart blokesi, ekstre yükü, gelecek dönem yükü | Kart blokesi çekmecesi | Ayarlar'daki kart ödeme ayarı |
| `closePeriod`, `carryover` (src/core/engine.js, carryover.js) | Dönemi dondurur; ödenmemiş kalemi taşır, öteler ya da bırakır; devredeni karara bağlar | Ay kapatma, Devreden çekmecesi | Kapatmadaki kararlar |
| `setupSteps` (src/v3/selectors.js) | Kurulum adımlarının tamamlanma durumu | Hoş geldiniz sihirbazı | Adımlarda kayıt ekleyerek ya da "Şimdilik atla" |

## 3. Çift sayma önlemleri

| Önlem | Neyi önler | Nerede |
| --- | --- | --- |
| Bağlı ödeme varsa otomatik çekim düşürülür | Talimatlı ya da karttan çekilen giderin gerçek tutarı girilince iki kez düşmesi | accounts.js `autoCharges` (linked kümesi) |
| Bağsız gelir bekleyen geliri karşılar, fazlası ek gelir olur | Maaşı "alındı" yerine ayrı gelir olarak girince iki kez gelir sayılması | engine.js `expectedOpen` |
| Karttan otomatik kalem toplamda sayılmaz | Kart aboneliğinin hem kendi satırında hem kart ekstresinde sayılması | selectors.js `paymentsView.total` |
| Kart ödeme ayarı B'de kalem harcamadan çıkarılıp ekstre döneminde yük olur | Kart harcamasının iki dönemde birden düşmesi | cardBudget.js |
| **Yeni:** "Bu dönemin maaşı yattı mı? → Yattı" | Açılış bakiyesinde zaten olan maaşın "alındı" işaretlenince bakiyeye ikinci kez eklenmesi | Sheets.jsx `ObligationSheet`, accounts.js `effectOn` (`inOpening`) |

## 4. Bu turda düzeltilenler

| # | Sorun | Ne değişti | Ekranda nasıl görünür |
| --- | --- | --- | --- |
| a | Özet'teki "Bankada" rakamı birikim ve gider takibi hesaplarını da topluyordu; bütçe sanılıyordu | `balanceView` artık `budget` (yalnız bütçe hesapları) verir; bloke sonrası kalan bundan hesaplanır | Özet kutusu "Bütçe hesaplarında" yazar. Serbest tutar dökümünde "Bütçe hesapları toplamı" kalın; başka hesap varsa altında "Tüm hesaplar toplamı" |
| b | Hesaptan talimatla ödenen gider, günü gelene kadar ne bakiyeden düşmüş ne Bloke'de görünüyordu | Günü gelmemiş ve gerçek tutarı girilmemiş talimatlı banka ödemesi blokeye girer | Bloke tutarı ve listesi bu kalemleri de gösterir; günü gelince hesaptan düşer ve blokeden çıkar |
| c | Ödemeler toplamı ve "… ödeme kaldı" satırı banka talimatlarını hiç saymıyordu | `paymentsView` banka talimatını toplama sokar; bugün verilince günü gelmemiş talimat kalana da girer. Karttan otomatikler yine ekstrede sayılır | Ödemeler sekmesinde toplam ve kalan; Özet'in altındaki satır |
| d | Açılış bakiyesinde olan maaş, "alındı" işaretlenince bakiyeye ikinci kez ekleniyordu | İlk maaş girilirken "Bu dönemin maaşı yattı mı?" sorulur; "Yattı" seçilirse maaş bu dönem alındı sayılır ama bakiye değişmez | Maaş çekmecesinde iki seçenek; Özet'te "Alındı mı?" satırı çıkmaz |
| e | Karşılamada "Sabit gider kategorileri" ve "Kira, fatura gibi sabit ödemeler" iki ayrı adımdı; ödeme eklemek için önce kategori gerekiyordu | Tek "Sabit giderler" adımı; kategori sorulmaz, gider aynı adlı sabit gider kategorisine bağlanır, yoksa açılır | Kart düzeninde 6, tek hesap düzeninde 4 adım |
| f | Son ödeme günü zorunluydu (varsayılan 1) | İsteğe bağlı; varsayılan "Belirtilmedi", motor dönemin ilk gününe yazar | Sabit gider çekmecesi |
| g | Faturanın tutarı değişken olsa da sabit gibi görünüyordu | "Tutarı her dönem değişiyor" işareti (`variableAmount`); Ödemeler'de "Tahmini" rozeti; otomatik kalemde "Gerçek tutarı gir" düğmesi. Girilen gerçek tutar otomatik çekimin yerini alır | Sabit gider ve düzenleme çekmecesi, Ödemeler listesi |
| h | Tek seferlik planlı gider girilemiyordu | "Tekrar: Her dönem / Yalnız bir kez" (`count: 1`) | Sabit gider çekmecesi |

### Kartla ya da hesaptan ödenen gider nasıl işler?

- **Kart seçilirse**: Tutar dönem başında kartın borcuna kendiliğinden yazılır ve kart ekstresinde ödenir. Ayrı satırda bir daha sayılmaz.
- **Hesap seçilip "Otomatik talimatla ödeniyor" işaretlenirse**: Ödeme gününe kadar tutar Bloke'de görünür, serbest bütçe sanılmaz. Gün gelince hesaptan kendiliğinden düşer.
- **Talimatın günü geçtiyse**: Tutar hesaptan düşmüştür ve Ödemeler'de "Ödendi" görünür. Gün, hesabın açılış tarihinden önceyse (ör. kurulumu dönemin ortasında yaptınız ve son ödeme günü belirtilmedi, dönemin ilk günü sayıldı) ödeme açılış bakiyesinde zaten yapılmış sayılır; bakiyeden ikinci kez düşmez, Serbest'ten düşer.
- **Talimatsız hesapta**: Kalem açık kalır ve Bloke'de görünür; ödendiğinde kullanıcı işaretler.
- **Tutarı değişen gider**: Ortalama tutarla planlanır. Gerçek tutar girilince o dönem gerçek tutar sayılır, otomatik çekim düşürülür.

## 5. Karar bekleyenler

1. **Serbest bakiyeden mi başlasın?** Şu an Serbest dönem gelirinden başlar; girilen hesap bakiyesi (maaş dışında kalan kısım) Serbest'e eklenmez. İstediğiniz "bütçe başlangıçtaki giriş hesaplarıdır" ise Serbest'in bütçe hesapları bakiyesi + alınmamış gelir − açık ödemeler − ayrılan olarak yeniden tanımlanması gerekir (seçenek B). Bu değişiklik devreden, dönem kapatma ve testleri etkiler; onayınız olmadan yapılmadı. Şimdilik seçenek A: formül aynı, "Bütçe hesaplarında" rakamı ayrıldı, maaşın ikinci kez sayılması "Yattı" sorusuyla önlendi.
2. **Nakit bütçe hesaplarına girsin mi?** Şu an giriyor (harcanabilir para). Birikim girmiyor.
3. **Gider takibi hesaplarına aktarılan para**: Kart düzeninde otomatik ödeme hesabına dönem başında aktarım yapıldıysa, o hesaptan çıkacak ödemeler Bloke'de durduğu hâlde para artık bütçe hesaplarında değildir; bloke sonrası kalan olduğundan düşük görünebilir. Bu durum için aktarımla blokenin eşleştirilmesi ayrı bir iş olarak önerilir.

## 6. Değerlendirilen seçenekler

- Talimatlı ödemeyi blokede saymak için motorda (`engine.js`) kalemi açık saymak yerine görünüm katmanında (`balanceView`, `paymentsView`) bugünün tarihiyle karşılaştırma seçildi; dönem kapatma ve devreden hesapları değişmesin diye.
- "Yattı" için açılış tarihini maaş gününden sonraya kaydırmak yerine işleme `inOpening` işareti konuldu; açılış tarihi ve bankayla karşılaştırma bozulmasın diye.
- "Gerçek tutarı gir" mevcut ödeme çekmecesini kullanır; yeni bir kayıt türü eklenmedi.
