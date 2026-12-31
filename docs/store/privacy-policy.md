# Readdy Gizlilik Politikası (taslak)

_Son güncelleme: 31 Aralık 2026. Bu bir taslaktır; yayımlamadan önce sahibi okur ve
iletişim adresini ekler._

Readdy, İngilizce okuyarak kelime öğrenmek için bir uygulamadır. Hesap açmazsın;
uygulama senden ad, e-posta ya da telefon numarası istemez.

## Telefonunda kalanlar

Aşağıdakilerin hepsi yalnızca telefonunda saklanır ve bize gönderilmez:

- Kaydettiğin kelimeler, cümleleri ve notların.
- Tekrar geçmişin, sınav sonuçların, okuma yerin ve yer imlerin.
- Kendi eklediğin metinler ve kitaplar, taranan sayfaların metni.
- İlk açılışta verdiğin cevaplar (seviye, ilgi alanları, amaç) ve ayarların.

Kamerayla çektiğin fotoğraf metni okunur okunmaz silinir; fotoğraf telefondan çıkmaz.
Yedek dosyasını yalnızca sen oluşturur ve sen paylaşırsın.

## Telefondan çıkanlar

Uygulama reklam göstermez, seni izleyen bir analiz aracı içermez. Yine de şu
durumlarda internete bağlanır ve karşı taraf, her internet bağlantısında olduğu
gibi IP adresini görür:

- **Uygulama güncellemesi:** açılışta Expo'nun sunucusuna yeni sürüm olup olmadığı
  sorulur.
- **Kitap bölümleri:** bir kitap bölümünü ilk açtığında dosyası içerik sunucumuzdan
  (Cloudflare) ya da yedek adreslerden (jsDelivr, GitHub) indirilir. Hangi bölümü
  istediğin dışında bir bilgi gönderilmez.
- **Metin tanıma ve otomatik çeviri (Google ML Kit):** metin telefonda tanınır ve
  çevrilir. Google'ın açıklamasına göre ML Kit; cihaz bilgisi (üretici, model,
  işletim sistemi sürümü), uygulama bilgisi (paket adı, sürüm), kullanıcıyı ya da
  cihazı tek başına tanımlaması amaçlanmayan kurulum tanımlayıcıları, performans
  ölçümleri, hata kodları ve çeviride ayarlı diller gibi verileri tanılama ve
  kullanım analizi için Google'a gönderir; bu veri iletim sırasında şifrelenir ve
  üçüncü taraflara aktarılmaz. Kaynak:
  <https://developers.google.com/ml-kit/android-data-disclosure>
- **Sesli okuma:** telefonunun kendi seslendirme motoru kullanılır.

## Çocuklar

Uygulama yetişkinler içindir.

## Verilerini silme

Uygulamayı kaldırdığında telefondaki bütün veriler silinir. Bizde saklanan bir verin
olmadığı için silinecek bir hesap yoktur.

## İletişim

`<iletişim e-postası: sahibi ekleyecek>`

---

# Readdy Privacy Policy (draft)

Readdy has no accounts and asks for no name, e-mail or phone number. Saved words,
notes, review history, quiz results, reading positions, bookmarks, imported texts
and scanned page text stay on the device and are never sent to us. Photos taken
for text recognition are deleted as soon as the text is read and never leave the
device. The app shows no ads and contains no tracking analytics.

The app connects to the internet to check for an app update (Expo), to download a
book chapter the first time it is opened (Cloudflare, with jsDelivr and GitHub as
fallbacks), and through Google ML Kit, which recognises and translates text on the
device and, according to Google's disclosure linked above, sends device and app
information, per-installation identifiers, performance metrics and error codes to
Google for diagnostics and usage analytics, encrypted in transit and not
transferred to third parties. Uninstalling the app deletes all data on the device.
