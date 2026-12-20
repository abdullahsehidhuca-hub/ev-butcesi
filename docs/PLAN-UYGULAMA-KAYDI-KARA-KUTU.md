# Plan: Uygulama kaydı (kara kutu), paylaşım tercihi ve canlı testte otomatik hata dökümü

Tarih: 2026-12-16 · Durum: ONAYLANDI ve uygulandı (kararlar: Firebase, TestFlight geliştirici kipi açık, Sorun bildir sonra, 30 gün). Uygulama kaydı: `docs/GELISTIRME-GUNLUGU.md`.

## 1. İsteği nasıl anladım

1. Depoya, yapılan işlerin kısa kaydını tutan bir geliştirme günlüğü dosyası eklenecek (`docs/GELISTIRME-GUNLUGU.md`).
2. Asıl iş: uygulama kullanıcının cihazına (iPhone / Android) kurulduğunda arka planda kendi kendine bir **uygulama kaydı** tutacak.
   - Kayıt yalnız uygulamanın kendi olaylarını ve uygulamanın yaptığı uzak istekleri (Firebase, yapay zekâ uç noktaları) içerir.
   - Kayıt **son 10 dakikayı** kapsar. Sorunsuz geçen 10 dakikanın sonunda silinir, yeni kayıt başlar.
   - O 10 dakika içinde ekranda görünen ya da kullanıcının fark etmediği bir hata olursa (cevapsız istek, zaman aşımı, çökme vb.) o kayıt **saklanır**.
3. İlk açılışta **"Hata kayıtlarımı geliştiriciyle paylaşmayı kabul ediyorum"** tercihini soran yeni bir ekran olacak (ekran da işlev de yok, kurulacak). Kabul edilirse saklanan hatalı kayıtlar geliştiriciye iletilecek.
4. Sen canlı test ettikten sonra bana yalnızca "şu ekranda sorun yaşadım" ya da "20 dakikadır kullanıyorum, kayıtları incele" demen yeterli olacak; hatayı senin anlatımın değil, **uygulamanın kaydı** söyleyecek. Sen yalnız görünümle ilgili şeyleri anlatacaksın.
5. Akademik Ofis'te aynı istekle kurulan sistem incelenip buraya uyarlanacak.

Kısaca: **Uygulanabilir.** Akademik Ofis'teki sistemin aynısı buraya uyarlanabilir; tek fark aşağıdaki "Akademik Ofis'ten farkı" bölümünde.

## 2. Akademik Ofis'te ne yapılmış (12 Aralık 2026, iş #145)

| Parça | Ne yapıyor |
| --- | --- |
| Kara kutu (`ekran/ana/kara-kutu.js`) | Son 10 dakikayı satır satır diske yazar. Uyarı/hata yoksa pencere silinir; varsa `saklanan/` altına taşınır ve hatadan sonraki 10 dakika da saklanır. Düzgün kapanmayan (çöken) pencere sonraki açılışta "yarım" diye saklanır. Bütün `fetch` istekleri tek yerden izlenir. |
| Ne girer / ne girmez | Girer: açılan ekran, hata kodu, isteğin sunucusu, yolu, sonuç kodu, süresi. Girmez: istek/cevap içeriği, şifre, anahtar, yazılan metin, dosya adları, e-posta. |
| Seviye kuralı | Ağ hatası, zaman aşımı, 5xx, 408, 429 → hata; 15 sn'den uzun istek → uyarı; yanlış şifre gibi 4xx → bilgi. |
| Paylaşım tercihi ekranı (`ekran/arayuz/ofis/paylasim.js`) | Girişten sonra bir kez çıkar; iki eşit düğme ("Paylaşmayı kabul et" / "Paylaşmayı reddet"), önceden seçili yok. Sonradan menüden değiştirilebilir. Tercih hesaba bağlı. |
| İletim (`ekran/ana/kayit-gonder.js` + `bulut/functions` → `hataKaydi`) | **E-posta değil Firebase.** Uygulama oturum jetonuyla bir Firebase fonksiyonuna gönderir; kayıt yalnız fonksiyonun yazabildiği bir koleksiyona düşer. Ağ yoksa kuyrukta bekler, sonra yeniden dener. Kullanıcı başına günlük sınır var. |
| Geliştirici aracı (`ekran/araclar/kayit-incele.js`) | `--dakika 20` ile son 20 dakikanın hata dökümünü çıkarır. "Geliştirici kipi" açıkken sorunsuz pencereler de 48 saat tutulur (sorun yaşamasan da inceleme yapılabilsin diye). |
| Canlı test bağlantısı | Ajan "20 dakikadır kullanıyorum, kayıtları incele" isteğinde bu aracı çalıştırır, dökümden düzeltme talebi çıkarır. Uzak kullanıcıların kayıtları Firebase konsolunda durur. |

## 3. Akademik Ofis'ten farkı

Akademik Ofis Mac'te çalışan bir masaüstü uygulaması; kayıt dosyası doğrudan bu Mac'in diskinde, ajan dosyayı okuyabiliyor.
Ev Bütçesi ise **iPhone'da (TestFlight) ve Android'de** çalışıyor. Telefonun içindeki dosyayı Mac'teki ajan doğrudan okuyamaz. Bu yüzden kayıt ajana iki yoldan ulaşacak:

- **Canlı bağlantıyla deneme (`npm run ios:canli`, simülatör):** Uygulama zaten Mac'teki geliştirme sunucusuna bağlı. Kayıt satırları o sunucuya da gönderilir ve depodaki `logs/kara-kutu/` klasörüne yazılır (bu klasör git'e girmez). Ajan buradan okur.
- **TestFlight ile deneme:** Kayıt Firebase'e gider. Ajan Mac'teki Firebase oturumuyla (fonksiyonları yüklerken kullanılan) kendi kaydını çeker ve döküm çıkarır.

## 4. Ne yapacağım (onaylarsan)

1. **Kara kutu** (`src/v3/kayit/karaKutu.js`, yeni): 10 dakikalık dönen kayıt, saklama kuralı, çökme sonrası "yarım" pencere. Cihazda saklanır (yeni paket eklemeden, uygulamanın kendi depolamasında; saklanan pencere sayısı sınırlı).
2. **İzlenenler:**
   - Yapay zekâ çağrıları (fiş, ekstre, danışman): sunucu, yol, sonuç kodu, süre, zaman aşımı.
   - Firebase: bağlantı kopması/gelmesi, oturum hataları, eşitleme (sync) yazma hataları.
   - Uygulama içi beklenmeyen hatalar (ekranın çökmesi, yakalanmamış hata), açılan ekranın adı.
   - **Tutar, açıklama, hesap adı, kart bilgisi, e-posta kesinlikle yazılmaz.**
3. **Paylaşım tercihi ekranı:** Kurulum/girişten sonra bir kez çıkar; iki eşit düğme; sonradan **Ayarlar**'dan değiştirilebilir. Yer ve metin Arayüz ve Metin danışmanlarına sorularak belirlenir.
4. **İletim:** `functions/index.js`'e yeni bir `errorLog` uç noktası (oturum jetonu zorunlu, boyut ve günlük sınır). Kayıt veritabanında yalnız bu fonksiyonun yazabildiği bir yere düşer. **Veritabanı kuralı değişecek:** yeni yol istemciye tamamen kapalı olacak (`database.rules.json` + kural testi). Oturum açılmamış (yalnız cihazda kullanılan) durumda hiçbir şey gönderilmez, kayıt telefonda kalır.
5. **Geliştirici kipi:** Yalnız geliştirme ve TestFlight derlemesinde açık; sorunsuz pencereler de tutulur ve (TestFlight'ta) senin hesabından gönderilir. Böylece "sorun yaşamadım ama 20 dakikadır kullanıyorum" dediğinde de inceleme yapılabilir. App Store'daki son kullanıcıda kapalı.
6. **İnceleme aracı** (`scripts/kayit-incele.mjs`): `--dakika 20` ile son 20 dakikanın hata dökümünü Markdown olarak çıkarır (önce `logs/kara-kutu/`, sonra Firebase).
7. **Ajan talimatı:** `CLAUDE.md`'ye "Kayıtları incele denince bu aracı çalıştır, dökümden düzeltme talebi çıkar" kuralı eklenir.
8. **Geliştirme günlüğü** (`docs/GELISTIRME-GUNLUGU.md`) ve ROADMAP maddesi.
9. **Testler:** kara kutu için `npm test`, kural için `npm run test:rules`, `npm run build`, ardından proje kuralı gereği TestFlight'a yükleme. Test ekranlarına (`/?test`) tercih ekranı senaryosu eklenir.

## 5. Senden beklediğim kararlar

1. **İletim yolu:** Akademik Ofis'teki gibi **Firebase** (önerim) mi, e-posta mı? E-posta ya her seferinde kullanıcıya "Gönder"e bastırır ya da uygulamaya bir posta şifresi gömmeyi gerektirir (güvensiz).
2. **Geliştirici kipi TestFlight'ta açık olsun mu?** (Sorunsuz dakikalar da tutulur ve senin hesabından gönderilir.) Önerim: evet.
3. **"Sorun bildir" düğmesi** de eklensin mi? (Kullanıcı tek dokunuşla son 10 dakikanın kaydını, izinden bağımsız gönderir. Akademik Ofis'te var.) Önerim: şimdilik hayır, ikinci adımda.
4. Kayıtlar Firebase'de ne kadar tutulsun? Önerim: 30 gün.

## 6. Bilinen engel

Davranış testçisi Android emülatöründe uygulamayı açamadı: bu Mac'teki Java 25, Android derleme aracıyla (Gradle 8.14.3) çalışmıyor. Çözüm: `brew install openjdk@21` ve Android derlemesinin Java 21'i kullanması. iOS tarafını etkilemez.

## Değerlendirilen seçenekler

- **Kayıt cihazda nerede tutulur:** Yeni dosya eklentisi yerine uygulamanın mevcut cihaz depolaması seçildi; yeni paket gerekmez, saklanan pencere sayısı sınırlanır.
- **E-posta mı Firebase mi:** Uygulamanın sunucusu yok gibi görünse de Firebase fonksiyonları zaten var (yapay zekâ uç noktaları) ve oturum doğrulaması orada; e-posta gizlice gönderilemez.
- **Ajanın telefondaki kayda ulaşması:** Canlı bağlantıda Mac'teki geliştirme sunucusu, TestFlight'ta Firebase kullanılır; ikisi de aynı inceleme aracından okunur.
- **Zorluk:** Firebase veritabanı istekleri normal `fetch` değil sürekli bağlantı üzerinden gider; tek tek istek yerine bağlantı durumu ve yazma hataları kaydedilir.
