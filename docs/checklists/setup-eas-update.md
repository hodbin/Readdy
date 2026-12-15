# EAS Update kurulumu (bir kez)

Amaç: kod değişince APK'yı yeniden kurmadan, uygulamayı açtığında yeni sürümün
kendiliğinden gelmesi.

İki şey gerekiyor: Expo'daki projenin kimliği (gizli değil) ve GitHub'ın senin
adına Expo'ya yayın yapabilmesi için bir erişim anahtarı (gizli).

## 1. Proje kimliğini bul

1. <https://expo.dev> adresinde giriş yap ve projeni aç.
2. Proje sayfasında **ID** (ya da "Project ID") yazan satırı bul. Şuna benzer:
   `1a2b3c4d-1234-5678-9abc-def012345678`
3. Bu kimliği, hesap adını (adres çubuğunda `expo.dev/accounts/` sonrasındaki
   ad) ve projenin **slug** adını bana yaz. Bunlar gizli değil; depoya
   yazılacak.

## 2. Erişim anahtarını oluştur ve GitHub'a ekle

Anahtar bir paroladır: **bana gönderme, depoya ya da sohbete yazma.**

1. <https://expo.dev/settings/access-tokens> adresini aç.
2. **Create token**'a dokun, ad olarak `github-actions` yaz, oluştur.
3. Gösterilen anahtarı kopyala. Sayfadan çıkınca bir daha gösterilmez.
4. <https://github.com/hodbin/Readdy/settings/secrets/actions> adresini aç.
5. **New repository secret**'a dokun.
6. **Name** alanına tam olarak `EXPO_TOKEN` yaz, **Secret** alanına anahtarı
   yapıştır, **Add secret**'a dokun.

## 3. Sonrası

Bana "ekledim" yazıp proje kimliğini gönder. Ben kimliği uygulama ayarına
işlerim; ardından son bir kez yeni APK kurman gerekir (güncelleme alabilen ilk
sürüm o olacak). Ondan sonra:

- Kod değişikliği gönderdiğimde 2–3 dakika içinde yayınlanır.
- Uygulamayı açtığında yeni sürümü indirir ve kendini bir kez yeniden başlatır
  (açılışta kısa bir yeniden yüklenme görürsün). İnternet yoksa kurulu sürümle
  çalışmaya devam eder.
- Yeni APK yalnızca yerel bir bileşen eklendiğinde gerekir (örneğin M4'teki
  kamera); o zaman ayrıca söylerim.

## Anahtarı iptal etmek

Anahtarın sızdığından şüphelenirsen expo.dev'deki aynı sayfadan sil ve yenisini
oluşturup GitHub'daki `EXPO_TOKEN` değerini güncelle.
