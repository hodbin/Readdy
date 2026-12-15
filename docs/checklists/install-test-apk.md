# Deneme APK'sını telefona kurma (bilgisayar gerekmez)

Depoya her kod gönderiminde GitHub, uygulamanın kurulabilir bir deneme sürümünü
(APK) derler ve aynı adrese koyar. Bu sürüm kendi başına çalışır; bilgisayar ya
da sunucu gerekmez.

Bu bir mağaza sürümü değildir: deneme anahtarıyla imzalıdır ve taslak metinleri
de gösterir.

## Kurulum

1. Telefonda Chrome ile şu adresi aç:
   <https://github.com/hodbin/Readdy/releases/tag/apk-latest>
2. Sayfanın altındaki **Assets** bölümünde `readdy-test.apk` dosyasına dokun.
   Görünmüyorsa "Assets" yazısına dokunup listeyi aç.
3. Chrome "Bu tür dosyalar cihazınıza zarar verebilir" diye uyarabilir:
   **Yine de indir**'e dokun.
4. İndirme bitince bildirimdeki **Aç**'a dokun (ya da Dosyalar > İndirilenler
   içinden dosyaya dokun).
5. Android ilk seferde "Güvenliğiniz için telefonunuzun bu kaynaktan gelen
   bilinmeyen uygulamaları yüklemesine izin verilmiyor" der:
   **Ayarlar**'a dokun, **Bu kaynaktan izin ver**'i aç, geri dön.
6. **Yükle**'ye dokun. Play Protect "uygulama taransın mı" ya da "bilinmeyen
   geliştirici" diye sorarsa **Yine de yükle**'yi seç.
7. **Aç**'a dokun. "Metinler" ekranını görmelisin.

## Güncelleme

Yeni bir sürüm çıktığında aynı adresten APK'yı tekrar indirip üzerine kur.
Kayıtlı kelimelerin durur.

İstisna: kurulum "Uygulama yüklenmedi" ya da "paket mevcut paketle çakışıyor"
derse imza değişmiştir. O zaman eski uygulamayı kaldırıp yenisini kurman
gerekir ve **kayıtlar silinir**. Böyle bir durumda önce bana haber ver.

## Sorun çıkarsa

| Belirti                                 | Ne yapmalı                                                                |
| --------------------------------------- | ------------------------------------------------------------------------- |
| Adres "404" veriyor                     | Derleme henüz bitmemiş ya da başarısız olmuştur; bana yaz                 |
| "Uygulama yüklenmedi"                   | Telefonda yer var mı? Varsa yukarıdaki imza durumu olabilir; bana yaz     |
| Uygulama açılır açılmaz kapanıyor       | Ne yaparken kapandığını bana yaz                                          |
| "Metinler" ekranı boş                   | Bana yaz; taslakları gösteren derleme ayarı çalışmamış demektir           |
| Telefon 64 bit değilse ("uyumlu değil") | Bana yaz; APK yalnızca 64 bit ARM için derleniyor, diğer mimariyi eklerim |

## M1 kabul testi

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
- [ ] "+ Elle ekle": kelime ve cümle yaz, kaydet; listede görünür. Klavye
      açıkken "Kaydet" düğmesine ulaşabiliyorsun.
- [ ] Bir kaydın "Sil" yazısına dokun ve onayla: listeden kalkar.
- [ ] Uygulamayı tamamen kapat (son uygulamalardan at) ve yeniden aç: kayıtlar
      duruyor.
- [ ] Telefonu uçak moduna al: okuma ve kaydetme yine çalışıyor.
