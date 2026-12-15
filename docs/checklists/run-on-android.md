# Uygulamayı Android telefonda çalıştırma (Expo Go)

Bu liste M1 içindir. Uygulama, bilgisayarında çalışan geliştirme sunucusundan
telefona yüklenir; bilgisayar kapalıyken uygulama açılmaz. Kendi başına açılan
kurulum (APK) M2'nin sonunda ayrı bir listeyle gelecek.

## Bir kez yapılacaklar

1. **Node.js sürümünü kontrol et.** Terminalde:
   ```bash
   node -v
   ```
   `v22.13` ya da daha yenisi olmalı (Expo SDK 58 daha eskisini kabul etmiyor). Değilse
   [nvm](https://github.com/nvm-sh/nvm) ile kur: `nvm install 22`.
2. **Depoyu indir ve bağımlılıkları kur.**
   ```bash
   git clone https://github.com/hodbin/Readdy.git
   cd Readdy
   git checkout claude/focused-franklin-j7siwu
   npm install
   ```
   `npm install` birkaç dakika sürebilir. Sonunda `better-sqlite3` için derleme
   hatası görürsen `sudo apt install build-essential python3` kurup tekrar dene
   (bu paket yalnızca testler içindir).
3. **Telefona Expo Go kur.** Play Store'da "Expo Go" uygulamasını yükle.
4. **Telefon ve bilgisayar aynı Wi-Fi ağında olsun.** Misafir ağları ve bazı
   iş yeri ağları cihazların birbirini görmesini engeller; ev ağı kullan.

## Her çalıştırmada

1. Proje dizininde sunucuyu başlat:
   ```bash
   npm start
   ```
   Terminalde bir QR kod ve `exp://192.168.x.x:8081` gibi bir adres görünür.
2. Telefonda Expo Go'yu aç, **Scan QR code**'a dokun ve terminaldeki kodu okut.
3. İlk açılış 10–30 saniye sürer (paket telefona iner). "Metinler" ekranını
   görmelisin.
4. Bitirince terminalde `Ctrl+C` ile sunucuyu durdur.

## Sorun çıkarsa

| Belirti                                           | Ne yapmalı                                                                                                                                                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo Go "Something went wrong" ya da bağlanamıyor | Telefon ve bilgisayar aynı ağda mı? Ubuntu güvenlik duvarı açıksa: `sudo ufw allow 8081/tcp`                                                                                                                                                        |
| Expo Go "SDK sürümü uyumsuz" diyor                | Expo Go'yu Play Store'dan güncelle. Hâlâ olmuyorsa bana hata metnini gönder                                                                                                                                                                         |
| Aynı ağda olduğun hâlde bağlanmıyor               | Telefonu USB ile bağla, [USB hata ayıklamayı](https://developer.android.com/studio/debug/dev-options) aç, `adb reverse tcp:8081 tcp:8081` çalıştır ve Expo Go'da adresi `exp://localhost:8081` olarak elle gir (`adb` için: `sudo apt install adb`) |
| Kırmızı hata ekranı                               | Ekran görüntüsünü ve terminal çıktısını bana gönder                                                                                                                                                                                                 |
| Kod değişti ama ekran değişmedi                   | Terminalde `r` tuşuna bas (yeniden yükler)                                                                                                                                                                                                          |

## M1 kabul testi

Sırayla dene; her biri beklenen gibi olmalı.

- [ ] "Metinler" ekranında B1 ve B2 başlıkları altında üç metin, yanlarında
      "Taslak" etiketi var.
- [ ] Bir metni aç, bir kelimeye dokun: kelime mavi olur, altta kelime ve
      "Kaydet" çıkar.
- [ ] "Kaydet"e dokun: "Kaydedildi" yazısı görünür, kelimenin harfleri metinde
      turuncu ve kalın kalır.
- [ ] Aynı cümlede iki ayrı kelimeye dokun (örn. "The Repair Café" metninde
      "drop" ve "off"): altta öbek olarak görünür; kaydet.
- [ ] Bir kelimeye basılı tut (yaklaşık yarım saniye), kelime mavi olunca
      parmağını kaldırmadan yandaki kelimelere kaydır: aradaki kelimeler
      boşluklarıyla birlikte tek parça seçilir ve ilk kelime seçimde kalır.
- [ ] Bir kelimeye basılı tutup kaydırmadan bırak: kelime seçili kalır.
- [ ] Seçim varken metnin boş bir yerine (kenar boşluğu, paragraf arası)
      dokun: seçim kalkar.
- [ ] Basılı tutmadan kaydırınca sayfa normal kayar, hiçbir şey seçilmez.
- [ ] Geri dön, "Kelimeler" sekmesine geç: kayıtlar cümleleriyle listede,
      kelime cümlede sarı işaretli.
- [ ] "+ Elle ekle": kelime ve cümle yaz, kaydet; listede görünür.
- [ ] Bir kaydın "Sil" yazısına dokun ve onayla: listeden kalkar.
- [ ] Expo Go'yu tamamen kapat (son uygulamalardan at), yeniden aç ve projeyi
      tekrar yükle: kayıtlar duruyor.
- [ ] Bilgisayarda `npm run check` hatasız bitiyor.

Not: veriler Expo Go'nun içinde saklanır. Expo Go'yu kaldırırsan ya da
verilerini temizlersen kayıtlar silinir. Kalıcı kurulum M2'de.
