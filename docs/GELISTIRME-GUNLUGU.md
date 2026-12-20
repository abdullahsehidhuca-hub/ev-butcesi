# Geliştirme günlüğü

Bu dosya depoya eklenen işlerin kısa kaydıdır: ne değişti, neden, nasıl doğrulandı, ne kaldı. Her iş en üste yeni bir başlıkla eklenir.
Kararlar "Değerlendirilen seçenekler" altında yazılır: ele alınan alternatifler, seçim gerekçesi, karşılaşılan zorluklar.
Ayrıntılı yol haritası: `ROADMAP.md`.

---

## 2026-12-16 · Uygulama kaydı (kara kutu), paylaşım tercihi, Firebase iletimi (İş #161)

### Ne istendi
- Uygulamayla birlikte arka planda çalışan, yalnız uygulamanın kendi olaylarını ve uzak istekleri tutan kayıt. Son 10 dakikayı
  kapsar; sorunsuz 10 dakika silinir, hata ya da olumsuz bir durum olursa saklanır.
- Çökme olmadan yanlış çalışan düğmeler de hata sayılmalı: asıl işini yapmayan, eksik ya da fazla iş yapan düğme.
- İlk açılışta "hata kayıtlarımı geliştiriciyle paylaş" tercihi (ekran ve işlev). İletim: Firebase. Saklama: 30 gün.
- TestFlight'ta geliştirici kipi açık (sorunsuz dakikalar da tutulur). "Sorun bildir" düğmesi sonraki işe bırakıldı.
- Canlı testten sonra "20 dakikadır kullanıyorum, kayıtları incele" demek yeterli olmalı.

### Ne yapıldı
| Parça | Dosya |
| --- | --- |
| 10 dakikalık pencere, saklama kuralı, çökme sonrası "yarım" pencere, maskeleme, eylem değerlendirme, veri denetimi | `src/v3/karaKutu.js` |
| Tarayıcı kancaları: dokunuş ve etkisi, fetch, hatalar, görünüm denetimi, gönderim, geliştirme sunucusuna aktarım | `src/v3/karaKutuTarayici.js`, `src/main.jsx` |
| Ekran, veri, bulut durumu ve tercihin bildirilmesi; tercih çekmecesinin bir kez açılması | `src/v3/V3App.jsx` |
| Paylaşım çekmecesi, Ayarlar satırı, Test › Geliştirici kipi satırı | `src/v3/screens/PaylasimSheet.jsx`, `src/v3/screens/Ayarlar.jsx`, `src/v3/v3.css` |
| Çekmecelerde Tab odağının içeride tutulması (testçi bulgusu) | `src/v3/ui.jsx` |
| Firebase uç noktası `errorLog` ve günlük temizlik `errorLogDailyCleanup` | `functions/errorLog.js`, `functions/index.js` |
| Veritabanı kuralı: `errorLogs`, `errorLogCounters` istemciye kapalı, `zaman` dizini | `database.rules.json`, `rules-test/database.rules.test.mjs` |
| Geliştirme sunucusunda satırların `logs/kara-kutu/` altına yazılması, derleme zamanı | `vite.config.js`, `.gitignore` |
| Döküm aracı | `scripts/kayit-incele.mjs` (`npm run kayit:incele`) |
| Test senaryosu: Test ekranları › Ayarlar › Uygulama kaydı paylaşımı | `src/v3/testScenarios.js` |
| Düğüm sınaması | `tests/kara-kutu.test.js` |

### Kayda ne girer, ne girmez
- Girer: açılış (platform, derleme, ekran boyutu), açılan sekme ve çekmece, her dokunuş ve etkisi (veri değişikliğinin
  dilim adı ve kayıt sayısı farkı, çekmece/ekran geçişi, istek sayısı, onay penceresi sonucu, hata yazısı, bildirim, dosya seçici,
  indirme), istekler (yöntem, sunucu, yol, durum kodu, süre), bulut durumu, yakalanmamış hatalar ve `console.error`, ön plan /
  arka plan geçişleri, veri tutarlılığı bulguları, ekranda bozuk değer ve yatay taşma.
- Girmez: tutar, açıklama, hesap/kart/kategori adı, e-posta, istek/cevap gövdesi, sorgu dizesi. Rakamlar `#` olur.
  App Store derlemesinde liste satırlarının yazısı yerine bölüm adı ve sıra yazılır; geliştirici kipinde (TestFlight, geliştirme)
  düğme yazıları, bildirim ve hata yazıları da maskelenerek girer.

### Hata sayılan durumlar
| Kural | Seviye | Ne zaman |
| --- | --- | --- |
| `etkisiz-dokunma` | uyarı | Dokunuştan sonra ekran, veri, istek hiçbir şey değişmedi |
| `eksik-islev` | hata | Formun ana düğmesi veri değiştirmedi, istek göndermedi, çekmeceyi değiştirmedi; Sil kayıt azaltmadı; Kapat/Vazgeç çekmeceyi kapatmadı; sekme ekranı değiştirmedi; `data-kk` sözleşmesi tutmadı |
| `fazla-islev` | hata / uyarı | Kaydet/Ekle kayıt sildi; Vazgeç/Kapat veri değiştirdi; açma satırı ya da sekme veri değiştirdi; Sil kayıt ekledi |
| `cift-islem` | uyarı | Aynı veri değişikliği tek dokunuşta iki kez yapıldı |
| `eylemde-hata` | hata | Dokunuştan sonra uygulama hatası oluştu |
| `bozuk-deger` | hata | Ekranda `NaN`, `undefined`, `Infinity`, `[object Object]` göründü |
| `yatay-tasma` | uyarı | Sayfa yatayda taştı |
| `gecersiz-tutar`, `bozuk-hesap` | hata | Tutar kuruş tam sayısı değil; dönem hesabında sayı olmayan değer |
| `kopuk-hesap`, `kopuk-kategori`, `kopuk-odeme` | uyarı | Kayıt olmayan bir hesaba, kategoriye ya da ödemeye bağlı |
| istek | hata / uyarı | Ağ hatası, zaman aşımı, 5xx, 408, 429 hata; 15 sn'den uzun uyarı; 330 sn cevapsız hata |
| `yarim` | uyarı | Uygulama düzgün kapanmadı (çökme) |

Doğru çalıştığı halde yanlış alarm veren öğeye `data-kk="veri|cekmece|ekran|ag|yok"` eklenir.

### Dosyalar ve yerler
- Cihaz (localStorage): `evButcesi.kk.etkin` (şimdiki pencere), `evButcesi.kk.saklanan` (en çok 20 pencere, ~1 MB),
  `evButcesi.kk.paylasim` (hesap başına tercih).
- Mac (geliştirme sunucusu): `logs/kara-kutu/<gün>.jsonl`.
- Firebase: Realtime Database `errorLogs/{uid}/{anahtar}` (`zaman`, `neden`, `platform`, `derleme`, `gelistirici`, `kayit`),
  günlük sayaç `errorLogCounters/{uid}` (kullanıcı başına günde 200). 30 günden eski kayıt her gece 04:00'te silinir.

### Geliştirici olarak kullanım
```
npm run kayit:incele -- --dakika 20                 # yerel + bulut, son 20 dakika
npm run kayit:incele -- --dakika 20 --kaynak yerel  # yalnız npm run ios:canli / npm run dev kayıtları
npm run kayit:incele -- --dakika 90 --kaynak bulut  # yalnız TestFlight'tan gönderilenler
```

### Doğrulama
- `npm test`: 201 test geçti (yeni: `tests/kara-kutu.test.js`, 9 test).
- `npm run test:rules`: 14 test geçti (yeni: `errorLogs` istemciye kapalı).
- `npm run build`: geçti.
- Davranış testçisi (web, 360 px, `?ornek=paylasim`): çekmece bir kez çıkıyor, Kapat sonrası tekrar çıkmıyor, Açık/Kapalı
  bildirim ve Ayarlar değeri doğru, koyu tema okunuyor, yatay kaydırma ve konsol hatası yok, `logs/kara-kutu/` yazılıyor.
  İki bulgu düzeltildi (seçim değiştiren düğme etkisiz sayılıyordu; çekmecede Tab arka plana kaçıyordu). Düzeltmelerin
  testçi tarafından yeniden denenmesi ortam engeli (test hesabı tanımlı değil) yüzünden yapılamadı.

### Değerlendirilen seçenekler
- **İletim: e-posta mı, Firebase mi?** Abdullah Firebase'i seçti. E-posta ya her seferinde "Gönder"e bastırır ya da uygulamaya
  posta şifresi gömmeyi gerektirir; Firebase'de oturum doğrulaması ve fonksiyonlar zaten var.
- **Firestore mu, Realtime Database mi?** Proje yalnız Realtime Database kullanıyor; ek ürün açmamak için oraya yazıldı.
- **Kayıt nerede tutulur?** Yeni dosya eklentisi yerine localStorage; bütçe verisini sıkıştırmasın diye toplam boyut sınırlı.
- **Telefondaki kayda ajan nasıl ulaşır?** Geliştirme sunucusunda satırlar Mac'e yazılır; TestFlight'ta Firebase'e gider,
  inceleme aracı ikisini birlikte okur.
- **"Düğme işini yaptı mı" nasıl anlaşılır?** Her düğmeye tek tek kural yazmak yerine etki gözlemi: dokunuştan sonraki 1,5 sn'de
  (istek sürüyorsa bitince) veri, çekmece, ekran, istek ve sayfa değişiklikleri toplanır; düğmenin türüne (ana düğme, Vazgeç,
  Kapat, sekme, liste satırı) ve fiiline (sil, kaydet) göre beklenenle karşılaştırılır. Özel durumlar `data-kk` ile bildirilir.
- **Mobilde arka planda kapatılan uygulama çökme sayılmasın:** arka plana geçerken satır yazılır; son satırı bu olmayan pencere
  "yarım" sayılır.
- **Zorluk:** Firebase veritabanı bağlantısı `fetch` değil sürekli bağlantı kullanıyor; tek tek istek yerine bulut durumu
  (eşitlendi, çevrimdışı, hata) kaydediliyor.

### Düzeltme (aynı gün, Abdullah onayıyla)
- `errorLog`, `errorLogDailyCleanup` ve veritabanı kuralı canlıya yüklendi (europe-west1; Cloud Scheduler API açıldı).
  Canlıda: GET 405, oturumsuz POST 401, `capacitor://localhost` kaynağına CORS izni var.
- Android: Gradle her zaman Homebrew openjdk@21 ile çalışır (`android/gradle.properties` › `org.gradle.java.home`).
  Java 25 (Android Studio) ve Java 26 (Homebrew varsayılanı) ortamından başlatılınca da `assembleDebug` geçti.
- DevHub davranış testçisi için canlı Firebase'de ayrı test hesabı ve boş "Test bütçesi" açıldı. Bilgiler depoya girmeyen
  `yedek/DEVHUB-TEST-HESABI.md` dosyasında; DevHub proje ayarlarına girilmesi gerekiyor.
- TestFlight: arşiv oluştu, dışa aktarma Xcode hesap oturumu (App Store Connect erişimi) olmadığı için durdu.

### Düzeltme (2026-12-17)
- Test hesabı DevHub › ev-butcesi › Düzenle › "Davranış testi: test hesabı" alanına kaydedildi (panelde doğrulandı); hesap
  canlıda giriş yapıyor ve bir bütçesi var.
- Davranış testçisi Android emülatöründe uygulamayı açtı (Java 21 düzeltmesiyle derleme geçiyor) ama otomatik giriş yine
  çalışmadı: DevHub'ın otomatik girişi telefon hedeflerinde "Deneme ortamı" tanımı istiyor.
- TestFlight: arşiv yine oluştu, dışa aktarma aynı hatayla durdu. Xcode'un hesap listesi bu Mac'te boş görünüyor.

### Kalan
- Xcode › Settings › Accounts'ta Apple hesabı ekli değil; eklendikten sonra `npm run ios:testflight`.
- Testçinin telefonda otomatik girişi için DevHub'da deneme ortamı tanımı ya da testçinin açtığı pencerede elle giriş.
- "Sorun bildir" düğmesi (sonraki iş).
