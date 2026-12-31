# Google Play "Veri güvenliği" formu için hazırlık

Formu doldurmak geliştiricinin sorumluluğundadır; aşağısı bir öneridir. Kaynak
okundu (2026-12-31): <https://developers.google.com/ml-kit/android-data-disclosure>
(son değişiklik 14 Mayıs 2025). Sayfa hangi kutuların işaretleneceğini söylemez.

## Uygulamanın kendisi

| Soru                                    | Cevap | Neden                                                 |
| --------------------------------------- | ----- | ----------------------------------------------------- |
| Hesap oluşturma var mı?                 | Hayır | Kullanıcı hesabı yok                                  |
| Reklam var mı?                          | Hayır |                                                       |
| Kullanıcı verisi sunucumuza gidiyor mu? | Hayır | Kelimeler, notlar, metinler, sayfalar telefonda kalır |
| Fotoğraf toplanıyor mu?                 | Hayır | Fotoğraf telefonda işlenir ve hemen silinir           |

## Kullanılan kitaplıkların topladıkları

Google ML Kit (metin tanıma `expo-text-extractor`, çeviri
`@react-native-ml-kit/translate-text`) şunları tanılama ve kullanım analizi için
toplar: cihaz bilgisi, uygulama bilgisi (paket adı, sürüm), kurulum başına
tanımlayıcı, performans ölçümleri, API ayarı, girdi ve çıktı boyutu, olay türü, hata
kodları; çeviride ayarlı diller. İletimde şifrelenir, üçüncü tarafa aktarılmaz.

Formda önerilen işaretler:

| Veri türü                                  | Toplanıyor | Paylaşılıyor | Amaç   | Zorunlu mu                    |
| ------------------------------------------ | ---------- | ------------ | ------ | ----------------------------- |
| Cihaz veya diğer kimlikler                 | Evet       | Hayır        | Analiz | Kamera ve çeviri kullanılırsa |
| Uygulama bilgileri ve performans: tanılama | Evet       | Hayır        | Analiz | Kamera ve çeviri kullanılırsa |

- "Veriler aktarım sırasında şifrelenir": Evet.
- "Kullanıcı verilerinin silinmesini isteyebilir": bizde veri yok; uygulamayı
  kaldırmak telefondaki her şeyi siler.

## Formdan önce bakılacaklar

- Expo Updates ve bildirim paketi için Expo'nun kendi veri açıklaması okunmadı:
  formu doldurmadan önce okunmalı.
- İzinler: kamera (sayfa fotoğrafı), bildirim (günlük hatırlatma). Mikrofon izni
  kapalı (`app.json`).
- Kullanım ölçümü eklenirse (M7'de karar verilecek) bu sayfa ve gizlilik metni
  güncellenir.
