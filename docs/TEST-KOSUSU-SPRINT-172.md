# Test koşusu raporu · Sprint (iş #172)

Tarih: 20 Aralık 2026

## Özet

- Birim testleri: 203/203 geçti (`npm test`). Derleme başarılı (`npm run build`).
- Ay boyu kullanım koşusu **tamamlanamadı**: Davranış Testçisi Android emülatöründe yalnız karşılama ekranını ve giriş/üye ol/davet çekmecelerini gezebildi.
- Engel: testçinin uygulamayı başlatan aracı paketi `VITE_TEST_ARACLARI=1` olmadan yeniden derliyor; bu yüzden karşılamadaki "Test ekranları" bağlantısı görünmüyor. Canlıda kullanılabilir test hesabı da tanımlı değil. `npm run android:emu` ile test araçlı APK kurulmuş olsa da testçinin aracı onu kendi derlemesiyle değiştirdi.

## Ekranda görülen ve sorunsuz olanlar

- Karşılama: Giriş yap, Üye hesabı aç, Davet kodum var; konsol hatası ve düzen uyarısı yok.
- Üye hesabı aç, boş gönderim: "Adınızı ve e-postanızı yazın."
- Giriş yap, boş gönderim: "E-posta ve şifreyi yazın."; Şifremi unuttum çekmecesi açılıyor.
- Davet kodum var, kısa kod: "6 karakterli davet kodunu yazın."; koyu temada okunuyor.

## Ekranda görülen küçük sorunlar

| Önem | Yer | Gözlem |
| --- | --- | --- |
| DÜŞÜK | Hesap çekmeceleri → Vazgeç | Klavye açıkken ilk basış yalnız klavyeyi kapatıyor, çekmece ikinci basışta kapanıyor. |
| DÜŞÜK | Giriş çekmecesi → hata metni | Alana yazmaya başlayınca eski hata metni ekranda kalıyor. |

## Kod incelemesiyle doğrulananlar

- Spesifikasyondaki "Kısa süreli bütçe kur test ekranlarında ölü" bulgusu güncel değil: test ekranlarında düğme bir bildirim gösteriyor ("Kısa süreli bütçe kurmak gerçek veri gerektirdiği için test ekranlarında açılmıyor.").
- Spesifikasyondaki "hata metinlerinde nokta tutarsız" bulgusu ekranda görünmüyor: hata kutusu (ErrorText) eksik noktayı kendisi ekliyor.
- Bütçesi olmayan girişli kişi için çıkış yolu var: "Bütçe kur" ve "Davet kodum var" çekmecelerinde "Farklı bir e-postayla giriş yap" bağlantısı duruyor. Seçim ekranının kendisinde doğrudan bir çıkış yok (düşük öncelik).

## Bu turda düzeltilenler

- Giriş çekmecesi: doğrulama hatası düğme adına ek bağlamıyor; yanlış e-posta davet hatası yeniden yazıldı.
- Özet: boş liste satırında yön tarifi kalktı; "Tüm işlemleri göster"; "oto" etiketi "Otomatik ödenir" oldu ve etiket iki satıra kırılabiliyor.
- Karşılama: "Test ekranları" bağlantısı uygulamanın mavi bağlantı biçimini kullanıyor.

## Karar bekleyenler

- Hesap düzeni seçiminde "Önerilen" rozeti hangi seçenekte kalsın ya da kalksın mı?
- "Sabit gider" / "Değişken gider kategorisi" yerine "Sabit ödeme" / "Değişken harcama kategorisi" kullanılsın mı? (Kurulum adımlarındaki metinler bu karara bağlı olduğu için değiştirilmedi.)
- "Düzenle" mi "Düzelt" mi?

## Koşulamayanlar

Kurulum sihirbazı (iki hesap düzeni), Özet, Ödemeler, Rapor, Ayarlar, harcama ekle/düzelt/sil, Tüm işlemler, ay kapatma, bankayla karşılaştırma, yedekleme, haftalık harçlık, bütçesi olmayan üye ekranı, masaüstü degrade kenarı ve büyük yazı boyutu.

## Değerlendirilen seçenekler

- Testçiyi gerçek hesapla giriş yaptırmak: canlı servise deneme verisi yazacağı için seçilmedi.
- Test araçlı APK'yı elle kurmak: denendi, testçinin aracı paketi kendi derlemesiyle değiştirdi.
- Kurulum terimlerini hemen değiştirmek: sözlük kararı beklediği için ertelendi.

## Koşuyu tamamlamak için gereken tek adım

Testçinin uygulama başlatma aracının web paketini `VITE_TEST_ARACLARI=1` ile derlemesi ya da proje ayarında test hesabı için "Bu hesap canlıda yalnız test için açıldı" kutusunun işaretlenmesi.
