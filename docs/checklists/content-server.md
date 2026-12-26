# Kitap bölümlerinin sunucusu (Cloudflare)

Amaç: kitap bölümlerini uygulamanın kendi adresinden vermek. Bölüm dosyaları
depoda durmaya devam eder; Cloudflare'deki küçük program (Worker) isteği
depoya iletir ve dosyayı beş dakika kendi tarafında tutar.

- Adres: `https://readdy-content.readdy-app.workers.dev/content/...`
- Hesap: senin Cloudflare hesabın, ücretsiz plan (günde 100.000 istek).
  Ödeme bilgisi istenmedi, ücretli hiçbir şey açılmadı.
- Anahtar ya da şifre yok; program kullanıcı hakkında hiçbir şey tutmaz.
- Programın kaynağı: `server/content-worker.js`.

Kurulum 2026-12-26'da bir Claude Code oturumunda Cloudflare bağlantısı
üzerinden yapıldı; senin yapman gereken bir şey yok.

## Ne zaman dokunmak gerekir

Yalnızca dosyaların yeri değişirse: dal adı değişirse, depo gizli yapılırsa
ya da dosyalar başka bir yere taşınırsa. O zaman `server/content-worker.js`
içindeki `ORIGIN` satırı değişir ve program yeniden yüklenir. Uygulamanın
adresi aynı kalır, yeni APK ya da güncelleme gerekmez.

Yeniden yükleme iki yoldan biriyle yapılır:

1. Bir Claude Code oturumunda "content-worker'ı Cloudflare'e yeniden yükle"
   demek (Cloudflare bağlantısı açık olmalı).
2. Elle: <https://dash.cloudflare.com> → **Workers & Pages** →
   **readdy-content** → **Edit code**, dosyanın içeriğini yapıştır,
   **Deploy**.

## Çalıştığını denemek

Tarayıcıda şu adresi aç; bir metin dosyası (JSON) görünmeli:

<https://readdy-content.readdy-app.workers.dev/content/texts/the-happy-prince.json>

## Cloudflare çalışmazsa

Uygulama sırayla iki yedek adresi dener (jsDelivr, sonra GitHub'ın kendisi);
kullanıcı bir şey fark etmez. Yeni eklenen ya da değişen bir bölüm Cloudflare
adresinde en geç beş dakika sonra görünür.
