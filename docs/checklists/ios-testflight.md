# iPhone ve iPad'de deneme (TestFlight)

Mac olmadan, Expo'nun derleme sunucularıyla. İlk kez yapılacak işler sırayla.
Yanında **(para)** yazan adım ödeme ister. Tarih: 2027-01-01.

Bu yol hiç denenmedi: uygulama iOS için bugüne kadar derlenmedi. Burada
yalnızca şunlar görüldü: iOS ayarları okunuyor, JavaScript paketi iOS için
derleniyor, yerel iOS projesi üretiliyor (izin metinleri ve ekran yönleri
yerinde). İlk gerçek derlemede hata çıkabilir; çıktısını bana gönder.

## Bilmen gerekenler

- **Apple Developer Program (para):** yılda 99 dolar. Ücretsiz hesapla
  TestFlight kullanılamaz ve Mac olmadan telefona kurulum yapılamaz.
- **Hesap kimin:** geliştirici hesabı senin yeni Apple hesabın olur. Eşinin
  iPhone'u ve iPad'i kendi hesabında kalır; onu e-postasıyla deneme
  kullanıcısı olarak davet edersin.
- **Derleme hakkı:** Expo'nun ücretsiz planında aylık iOS derlemesi sınırlıdır
  (sayıyı <https://expo.dev/pricing> sayfasında kontrol et). JavaScript
  değişiklikleri derleme istemez, Android'deki gibi güncellemeyle gelir.
- **iOS'ta olmayanlar:** PDF'lerin şekil ve tabloları (resimleri çizen modül
  yalnızca Android için yazıldı; metin şekilsiz açılır).
- **Hiç çalıştırılmadı:** kamerayla ekleme, otomatik çeviri, sayfa kıvrılması,
  hatırlatma bildirimleri, seslendirme.

## Hazır olanlar (depoda)

- `app.json` içinde `ios`: paket kimliği `com.hodbin.readdy`, iPad desteği
  açık, şifreleme beyanı ("özel şifreleme kullanmıyor").
- `eas.json` içinde `testflight` profili: mağaza imzasıyla derler, güncelleme
  kanalı `preview`, derleme numarasını kendisi artırır.

## Adımlar

1. **(para)** Yeni Apple hesabınla <https://developer.apple.com/programs/enroll/>
   adresinden Apple Developer Program'a kaydol. Hesapta iki adımlı doğrulama
   açık olmalı. Onay birkaç saat ile birkaç gün sürebilir.
2. Ubuntu bilgisayarında deponun klasöründe Expo'ya gir:
   ```bash
   npx eas-cli@latest login
   ```
3. Derlemeyi başlat:

   ```bash
   npx eas-cli@latest build --platform ios --profile testflight
   ```

   İlk seferde sorular sorar:
   - "Apple hesabına giriş yapılsın mı?" → evet; Apple kimliğini, şifreni ve
     telefona gelen kodu girersin. Şifre Expo'ya kaydedilmez, yalnızca
     sertifika almak için kullanılır.
   - "Dağıtım sertifikası ve profil oluşturulsun mu?" → evet (Expo saklar).

   Derleme Expo'nun sunucusunda 15 ile 30 dakika sürer; bilgisayarı kapatsan
   da devam eder. Hata verirse bağlantısını ya da çıktısını bana gönder.

4. Derlemeyi Apple'a gönder:
   ```bash
   npx eas-cli@latest submit --platform ios --profile testflight --latest
   ```
   İlk seferde uygulamanın App Store Connect kaydını oluşturmayı önerir: evet.
5. <https://appstoreconnect.apple.com> → Uygulamalar → Readdy → TestFlight.
   Derleme "işleniyor" durumundan çıkınca (10 ile 30 dakika) görünür.
6. Deneme kullanıcısı ekle. En kolayı **dahili test**: "Kullanıcılar ve
   Erişim" bölümünden eşinin Apple hesabının e-postasını ekle, sonra
   TestFlight'ta dahili gruba al. Dahili testte Apple incelemesi beklenmez.
7. Eşinin iPhone'unda ve iPad'inde App Store'dan **TestFlight** uygulamasını
   kur, gelen davet e-postasındaki bağlantıyı aç, Readdy'yi yükle.
8. Uygulamayı aç, bir kez kapatıp yeniden aç: son JavaScript güncellemesini
   alır.

## Bakılacaklar

- Açılış, beş sekme, bir metin (kaydırma ve sayfa modu), kelime kaydetme,
  tekrar.
- Sayfa geçişleri: "Kaydırma", "Üstten", "Kıvrılma".
- Kamerayla ekleme ve otomatik çeviri.
- Dosya içe aktarma (EPUB, PDF, DOCX), yedek alma ve paylaşma.
- Hatırlatma bildirimi izni.
- iPad'de dikey ve yatay: satır genişliği, listeler, klavye.

## Sonrası

- Yeni bir yerel paket eklendiğinde ya da `app.json` sürümü arttığında 3. ve 4. adım yeniden yapılır.
- TestFlight derlemesi 90 gün sonra kendiliğinden sona erer.
