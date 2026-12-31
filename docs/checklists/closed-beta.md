# Kapalı betaya çıkış (Google Play)

İlk kez yapılacak işler sırayla. Yanında **(para)** yazan adım ödeme ister; ona
sen karar verirsin. Tarih: 2026-12-31.

## Bilmen gerekenler

- **Geliştirici hesabı (para):** Google Play'de yayımlamak için Play Console
  hesabı gerekir; tek seferlik bir kayıt ücreti vardır (tutarı kayıt sayfasında
  kontrol et).
- **12 kişi, 14 gün:** 13 Kasım 2023'ten sonra açılan kişisel hesaplar, üretime
  çıkmadan önce en az 12 deneme kullanıcısıyla, kesintisiz en az 14 gün kapalı
  test yapmak zorunda. Kaynak (okundu 2026-12-31):
  <https://support.google.com/googleplay/android-developer/answer/14151465>
- Şu anki deneme APK'sı deneme anahtarıyla imzalı ve taslak metinleri gösteriyor:
  mağazaya o yüklenmez.

## Hazır olanlar (depoda)

- Gizlilik politikası taslağı: `docs/store/privacy-policy.md`
- Veri güvenliği formu için hazırlık: `docs/store/data-safety.md`
- Mağaza sayfası metinleri: `docs/store/listing.md`
- Mağaza sürümü için derleme ayarı: `eas.json` içinde `production` profili
  (henüz hiç çalıştırılmadı).

## Adımlar

1. Gizlilik politikasını oku, iletişim e-postanı ekle. Depo herkese açık olduğu
   için dosyanın GitHub'daki adresi politika adresi olarak kullanılabilir.
2. **(para)** Play Console hesabı aç: <https://play.google.com/console/signup>.
   Kimlik doğrulaması birkaç gün sürebilir.
3. Play Console'da "Uygulama oluştur": ad Readdy, dil Türkçe, uygulama, ücretsiz.
4. Mağaza sürümünü derle. Bunu birlikte yaparız: Expo'nun derleme servisi imza
   anahtarını üretir ve saklar (`eas build --profile production --platform
android`), çıkan `.aab` dosyası Play Console'a yüklenir. Expo'nun ücretsiz
   planındaki derleme hakkı yeterli mi, o gün kontrol edilecek.
5. "Uygulama içeriği" bölümünü doldur: gizlilik politikası adresi, veri güvenliği
   (hazırlık dosyasına göre), reklam yok, hedef kitle 18+, içerik derecelendirme
   anketi.
6. Mağaza sayfası: metinler, simge, tanıtım görseli, ekran görüntüleri.
7. "Test > Kapalı test" kanalı aç, `.aab` dosyasını yükle, 12 kişinin e-posta
   adresini ekle, katılım bağlantısını gönder.
8. 14 gün sonunda üretim erişimi için başvur.

## Betadan önce karar bekleyenler

- **Kullanım ölçümü:** şu an hiçbir ölçüm yok. Seçenekler: (a) betada ölçüm
  olmadan, deneme kullanıcılarına sorarak ilerlemek; (b) kendi Cloudflare
  adresimize kimliksiz sayaçlar (açılış, okunan metin, yapılan tekrar) göndermek.
  (b) seçilirse gizlilik metni ve veri güvenliği formu değişir.
- **Ödeme:** betada yok. Abonelik ve kredi, API hesabı kararına bağlı.
- **Güncelleme kanalı:** mağaza sürümü `production` kanalını dinler; deneme APK'sı
  `preview` kanalında kalır. Mağaza sürümüne güncelleme göndermek için ayrı bir
  yayın adımı gerekir (henüz kurulmadı).
- **Test bloğu:** ayarların sonundaki ölçüm bloğu taslak metinlerle aynı ayara
  bağlı (`EXPO_PUBLIC_SHOW_DRAFTS`); mağaza derlemesi bu ayarı vermediği için
  görünmez. İlk mağaza derlemesinde yine de bakılacak.
