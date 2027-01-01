# Vera — canlı kurulum notları

Bu dosya Vera'nın Anything'den taşındıktan sonraki canlı kurulumunu anlatır.
Yeni bir sohbette ya da yeni bir geliştiriciyle çalışırken önce bunu okuyun.
Gizli değerler (şifreler, anahtarlar) burada YOK; hepsi Vercel'de.

## Nerede ne var

| Parça | Servis | Not |
|---|---|---|
| Kod | GitHub `GamzeIzgi/Vera` (private), dal `main` | `main`'e her push Vercel'de otomatik yayın başlatır |
| Web + API | Vercel, ekip **Apostobiz** (Pro), proje `vera` | Root Directory: `apps/web`. Kurulum komutu `apps/web/vercel.json` içinde (sadece web paketi kurulur) |
| Alan adı | `heyvera.live` (ana adres), `www.heyvera.live` → 308 → `heyvera.live` | Uygulama ayarları www'suz adrese göre |
| Veritabanı | Neon, proje `vera`, Frankfurt, Postgres 18, veritabanı `neondb` | Vercel'de `DATABASE_URL` = pooling AÇIK adres. Temiz başlangıç yapıldı (Anything'den veri taşınmadı) |
| Dosyalar ve sesler | Cloudflare R2, bucket `vera-uploads` | Ses dosyaları burada; `S3_PUBLIC_URL` = bucket'ın r2.dev adresi |
| Yapay zekâ | Google Gemini (metin: `LLM_API_KEY`, ses: `TTS_API_KEY`) | `apps/web/src/app/api/utils/llm.ts`, `tts.ts` |
| Google ile giriş | Google Cloud projesi **Vera**, OAuth istemcisi (Web) | Yönlendirme adresi: `https://heyvera.live/api/auth/callback/google`. Uygulama "In production" |

## Vercel ortam değişkenleri (adlar)

`DATABASE_URL`, `APP_URL` (=https://heyvera.live), `BETTER_AUTH_URL` (=https://heyvera.live),
`BETTER_AUTH_SECRET`, `NEXT_PUBLIC_AUTH_PROVIDERS` (=google), `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `LLM_API_KEY`, `TTS_API_KEY`, `S3_BUCKET`, `S3_REGION` (=auto),
`S3_ENDPOINT` (=https://<hesap-id>.r2.cloudflarestorage.com, sonunda bucket adı yok),
`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`.

Bir ortam değişkeni değişince Vercel'de **Redeploy** gerekir.

## Test ortamı (test dalı)

Yeni özellikler önce `test` dalına alınır, Vercel'in bu dal için verdiği sabit adreste
e-posta + şifre ile denenir, sonra `main`'e (canlıya) alınır. Google girişi testte
kapalıdır (Google'da yönlendirme adresi sadece heyvera.live için tanımlı).

Test adresi: Vercel → vera → Deployments → `test` dalının kurulumu → **Domains** altında
`vera-git-test-....vercel.app` biçimindeki adres (dal değişmedikçe sabit kalır).
Vercel önizlemeleri varsayılan olarak sadece Vercel hesabına giriş yapmış ekip
üyelerine açıktır (Settings → Deployment Protection).

Bir kez yapılacak kurulum:

1. **Neon:** vera projesinde `production`'dan bir dal aç, adı `test`. Bağlantı adresini
   (pooled) kopyala.
2. **Ortam değişkenleri:** Vercel → Settings → Environment Variables. Aşağıdakileri
   **sadece Preview** için ekle:
   - `DATABASE_URL` = Neon `test` dalının adresi
   - `APP_URL` = `BETTER_AUTH_URL` = yukarıdaki test adresi (`https://` ile, sonda `/` yok)
   - `NEXT_PUBLIC_AUTH_PROVIDERS` = boş bırak (Google butonu gizlenir)
   Diğerleri (`BETTER_AUTH_SECRET`, Gemini, R2) Preview'da da işaretli olsun.
   Sonra `test` dalının son kurulumunda **Redeploy**.
3. Migration dosyalarını Neon'un `test` dalında da çalıştır.

Not: Testte yüklenen dosyalar aynı R2 bucket'ına gider (ayrı klasör gerekmiyor).

## Taşımadan sonra yapılan kod değişiklikleri

- Anything'e özel yükleme adresi (`/_create/api/upload/`) kaldırıldı, sadece `/api/upload` kullanılıyor.
- Google ile giriş butonu mobil uygulamanın içindeki web görünümünde gizlendi
  (`SocialSignInButtons.tsx`): Google web görünümünde girişi engelliyor ve böylece
  App Store "Apple ile Giriş" istemiyor. Web sitesinde Google girişi açık.
- Seslendirmeler WAV yerine MP3 48 kbps kaydediliyor (`api/utils/mp3.ts`, yaklaşık 8 kat küçük).
- PDF metnindeki NUL (`\u0000`) karakterleri kaydetmeden önce temizleniyor (`api/documents/route.ts`).
- Oynatıcı (web ve mobil): metin adımından sonra ses adımını da istiyor; önceden bölüm
  "hazırlanıyor"da takılıyordu.
- `/gizlilik` gizlilik politikası sayfası eklendi (Google onay ekranı ve App Store için). v0.7'den beri `/privacy`'ye yönlendiriyor.
- Mobil uygulama kimliği: iOS `bundleIdentifier` ve Android `package` = `live.heyvera.app`.
  `apps/mobile/eas.json` içinde `EXPO_PUBLIC_APP_URL=https://heyvera.live`.
- **v0.6 (dal `v0.6-sayfa-secimi`):** sayfa seçimi ("1-3, 5"; Read, Explain ve Kısa özet).
  Yüklemede her sayfanın başına `[[P:n]]` işareti eklenir (`api/utils/pages.ts`); bu yüzden
  sayfa seçimi sadece v0.6'dan sonra yüklenen belgelerde görünür. Read ekranında ses dili
  seçimi kaldırıldı (belge kendi dilinde okunur). Görsel kapalıyken sadece görselden oluşan
  parçalar oluşturulmuyor; boş kalan bölümde hata yerine kısa bir not okunuyor.
  `narrations` sütunlarını uygulamanın kendisinin eklemesi kaldırıldı (aşağıdaki migration).
- **v0.6.1:** Belgeler tarayıcıdan doğrudan R2'ye yüklenir (`/api/upload/presign`, kısa süreli
  imzalı adres). Vercel bir isteğe en fazla 4,5 MB taşıdığı için büyük dosyalar eskiden
  yüklenemiyordu. Belge sınırı **25 MB** (`lib/uploads/document-limits.ts`), sınır yükleme
  düğmesinin altında yazıyor. Doğrudan yükleme olmazsa 4 MB'a kadar dosyalar eski yoldan
  (`/api/upload`) gider. Hata mesajları açıklandı (şifreli/bozuk PDF, bozuk PPTX, bağlantı,
  oturum, zaman aşımı). Uzun dosya adları kartların dışına taşmıyor. Sayfa no kutusunda
  telefonda tam klavye açılıyor (`-` ve `,` yazılabiliyor).
  **Gerekli ayar: R2 CORS** (aşağıda).
- **v0.6.2 (Explain akışı):** Parçalar sayfa sınırından bölünüyor (`splitByPages`); Explain'de
  2600 karaktere kadar bir sayfa tek parçada kalıyor. Explain her parçada önceki parçanın
  sonunu görüyor (giriş/tekrar yapmadan kaldığı yerden devam), bölümün son parçası değilse
  kapanış yapmıyor, PDF'te sayfanın görüntüsünü de görüyor (görseldeki başlıkları adıyla
  söylesin, "birinci grup" demesin). Yeni yüklenen PDF'lerde sayfa görüntüsü işareti
  sayfanın başına konuyor.
- **v0.6.3:** Explain "son olarak" ifadesini sadece listenin gerçek son öğesi için kullanıyor.
- **v0.7 (diller + İngilizce arayüz):** Arayüz tamamen İngilizce (web ve mobil, sunucu hata
  mesajları dahil). Gizlilik politikası `/privacy` (önce İngilizce, altında Türkçe);
  `/gizlilik` oraya yönlendiriyor. Desteklenen diller: en, tr, de, fr, es, it
  (v0.7.1 ile pt, nl, pl, id de eklendi; `api/utils/lang.ts`). Belge dili yüklemede tespit edilip `documents.detected_language`'e
  yazılıyor (eski belgelerde ilk dinlemede). Dinleme dili seçimi her modda: varsayılan
  "Document language"; Read'de başka bir dil seçilirse metin önce birebir çevrilip okunuyor
  (çeviri adımı LLM ile, sonra ses). Explain/Abstract istenen dilde anlatıyor. Slayt ve
  konuşmacı notu etiketleri dinleme dilinde. Yeni bölüm başlıkları İngilizce
  ("Section n", "Slide n", "Summary"); eski kayıtlardaki Türkçe başlıklar aynen kalır.
  **Gerekli migration:** `2026-12-06_document_language.sql`.
- **v0.8 (yeni belge türleri):** Word (.docx), TXT, Markdown, RTF yükleme ve **link ekleme**
  (web makalesi, PDF/Word/PowerPoint linki, herkese açık Google Docs/Slides linki →
  export ile indirilir). Linkler `lib/public-fetch.ts` ile (özel ağ adresleri engelli, 25 MB
  sınırı) indiriliyor; makale metni jsdom ile çıkarılıyor (`api/utils/extract-flow.ts`).
  Sayfası olmayan türler başlıklardan ~700 kelimelik **bölümlere** ayrılıyor; mod ekranında
  "Selected sections" ile başlık listesinden seçiliyor (`documents/[id]` → `parts`).
  Word'deki resimler ve grafikler bulundukları yerde görsel olarak işleniyor.
  **Taranmış PDF (OCR):** sayfa başına ortalama 40 kelimeden az metin varsa ilk 30 sayfanın
  görüntüsü Gemini ile okunuyor (`ocrPageImage`, 5 paralel). Her sayfa bir LLM çağrısı.
  **Gerekli migration:** `2026-12-06_document_file_types.sql`.
- **v0.9 (hesap ve dosya silme):** Web'de `/account` sayfası (oturum bilgisi, çıkış, hesap
  silme: "DELETE" yazarak onay), mobilde Library'deki kullanıcı simgesi → Account ekranı.
  `DELETE /api/account` kullanıcının tüm belgelerini, dinlemelerini, ilerlemesini, R2'deki
  dosyalarını (yükleme, sayfa görselleri, sesler) ve Better Auth kayıtlarını (oturumlar,
  bağlı hesaplar, kullanıcı; `internalAdapter.deleteUser`) siler. Belge ve dinleme silinince de
  R2 dosyaları siliniyor (`api/utils/cleanup.ts`, `lib/uploads/delete-files.ts`; silme hatası
  işlemi durdurmaz, loglanır). R2 API anahtarının silme izni olmalı ("Object Read & Write").
  Gizlilik politikası buna göre güncellendi.
- **v1.0 (tanıtım sayfası, SEO, logo):** Giriş yapmamış ziyaretçiye `/` artık sunucuda
  çizilen tanıtım sayfasını gösteriyor (`components/landing/`), giriş yapmışa kütüphaneyi
  (`components/vera/Library.tsx`). Açık/koyu tema: cihaz ayarını izler, sağ üstteki düğmeyle
  değiştirilebilir (tarayıcıda hatırlanır). Yazı tipleri sitenin kendisinden
  (`public/fonts`, Schibsted Grotesk + Source Serif 4, OFL lisanslı; Google Fonts çağrısı yok).
  SEO: başlık/açıklama/anahtar kelimeler, Open Graph görseli (`public/og.png`),
  `robots.txt`, `sitemap.xml`, JSON-LD (SoftwareApplication + FAQ). Logo: beş ses çubuğu,
  tepeleri "V" çiziyor (`components/landing/Logo.tsx`, `brand/` klasörü, `favicon.svg`,
  `apple-touch-icon.png`, `icon-512.png`). Mobil uygulama ikonu henüz değiştirilmedi.
  Başlık ve açıklamada "heyvera" da geçiyor. Search Console doğrulaması: DNS TXT kaydı ya da
  Vercel ortam değişkeni `GOOGLE_SITE_VERIFICATION` (HTML etiketi yöntemi; değişince Redeploy).
- **v1.0.1–1.0.2:** Sabit üst çubuk (logo ve "← Library" kütüphaneye döner), iletişim
  info@heyvera.live, Vercel Web Analytics (çerezsiz; `layout.tsx` içindeki
  `/_vercel/insights/script.js`, Vercel → Analytics açık olmalı).
- **v1.1:** Ana renk Pantone 14-4812 Aqua Splash `#85CED1` (logo, düğmeler, vurgu; web ve
  mobil). Açık renk olduğu için üzerindeki yazı koyu lacivert (`#0D1322`); açık temada yazı
  boyutundaki vurgular koyu turkuaz `#1F6B70` (okunabilirlik). Logo, ikonlar ve paylaşım görseli
  yeniden üretildi (`brand/`).
- **v1.2 (fotoğraf):** Sayfa fotoğrafları (JPG, PNG, WebP, HEIC; en fazla 30) tek belge olarak
  yükleniyor; her fotoğraf bir sayfa, Gemini ile OCR (`file_type = 'images'`). Kütüphanede
  kamera düğmesi (telefonda kamerayı açar), çoklu seçim; mobil uygulamada da çoklu fotoğraf.
  Fotoğraf sayfanın görüntüsü olarak saklanıyor (sesli anlatılmıyor, Explain başlıklar için
  bakıyor; belge silinince siliniyor). Hiç metin okunamazsa fotoğraflar hemen siliniyor.
- **v1.2.1:** Tanıtım sayfası `/` herkese açık (giriş yapmışa "Library" / "Open your library"
  gösterir); kütüphane `/library`'ye taşındı. Uygulama üst çubuğunda logo `/`'a, "← Library"
  `/library`'ye gider; bağlantılar düz `<a>` (tam sayfa yükleme, telefonda eski sayfa açıkken de
  çalışır). `/about` → `/`. Giriş/kayıt bağlantıları `callbackUrl=/library` ile.
- **v1.3 (planlar ve limitler):** Yeni hesap 7 günlük deneme ile başlar (3 saat yeni ses, tüm
  özellikler); sonra Free: ayda 30 dk yeni ses (UTC takvim ayı), podcast yok, OCR belge başına
  5 sayfa. Limit öncesi hesaplar için deneme 6 Aralık 2026'dan başlar. Sadece üretilen ses
  sayılır (`usage_events`, `api/utils/plan.ts`); tekrar dinleme sayılmaz. Limit dolunca yeni
  dinleme başlatılamaz (402) ve oynatıcı yeni parça üretmez, mesaj gösterir. `GET /api/usage`;
  kütüphane, mod ekranı ve Account'ta kalan süre. Tanıtım sayfasında "Plans" bölümü (Plus
  €7,99/ay · €59/yıl, Pro €14,99/ay · €119/yıl, "coming soon"). Vercel'de `UNLIMITED_EMAILS`
  (virgülle) limitsiz hesaplar (ör. sahibinin). **Gerekli migration:**
  `2026-12-06_usage_events.sql`.
- **v1.4 (Stripe ödeme):** Ayrı Stripe hesabı (aposto.biz organizasyonunda), **Managed Payments**
  (Stripe satıcı: KDV, dolandırıcılık, itiraz Stripe'ta; işlem başına +%3,5). SDK yok, REST
  (`lib/stripe.ts`, API sürümü `2026-04-22.dahlia`). Ürünler ilk kullanımda otomatik
  oluşturuluyor: `vera_plus`, `vera_pro` (vergi kodu `txcd_10103000`), fiyatlar lookup key
  `vera_{plus|pro}_{month|year}`, EUR, KDV dahil (€7,99/€59, €14,99/€119). Rotalar:
  `/api/billing/checkout`, `/portal`, `/sync`, `/webhook`. Abonelik `billing` tablosunda;
  Plus ayda 8 saat, Pro ayda 25 saat (yıllık planda da aylık). Hesap silinince abonelik hemen
  iptal ediliyor. **Test anahtarıyla (`sk_test_`) ödeme ekranı sadece `UNLIMITED_EMAILS`
  hesaplarına görünür**; canlı anahtar (`sk_live_`) girilince herkese açılır.
  Vercel: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Stripe: webhook
  `https://heyvera.live/api/billing/webhook` (olaylar: `checkout.session.completed`,
  `customer.subscription.created`, `.updated`, `.deleted`); Settings → Billing → Customer portal
  bir kez kaydedilmeli. **Gerekli migration:** `2026-12-06_billing.sql`.
- **v1.5 (tema):** Açık/koyu tema tüm sayfalarda: renkler `global.css` içindeki `--c-*`
  değişkenleri; varsayılan cihaz ayarı, seçim (üst çubuktaki ay/güneş düğmesi) tarayıcıda
  `vera-theme` olarak saklanıyor ve kök layout'taki betikle her sayfada uygulanıyor. Giriş/kayıt
  sayfaları marka renginde. My account'ta (sadece `UNLIMITED_EMAILS` hesaplarına) Stripe
  kurulum durumu: anahtar türü ve webhook sırrı var mı.

## R2 CORS ayarı (büyük dosya yükleme için)

Cloudflare → R2 → `vera-uploads` → **Settings** → **CORS Policy** → **Add CORS policy** /
Edit, şunu yapıştır (test adresi kurulunca `AllowedOrigins`'e onu da ekle):

```json
[
  {
    "AllowedOrigins": ["https://heyvera.live"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

Bu ayar yoksa 4 MB'tan büyük belgeler "Dosya depolamaya gönderilemedi" hatası verir.

## Veritabanı şeması

Tablolar Neon SQL Editor'de Anything şemasından kuruldu. Şema değişikliklerini uygulama
açılırken değil, ayrı ve bilinçli bir adım olarak yapın (Neon SQL Editor ya da bir
migration dosyası).

Migration dosyaları `apps/web/migrations/` içinde, tarih sırasıyla. Her birini Neon SQL
Editor'de **kodu canlıya almadan önce** bir kez çalıştırın (hepsi tekrar çalıştırılabilir).

| Dosya | Ne yapar | Canlıda çalıştırıldı mı |
|---|---|---|
| `2026-12-06_narrations_describe_images_pages.sql` | `narrations.describe_images`, `narrations.pages` | [x] canlı (2026-12-06) · test dalı [ ] |
| `2026-12-06_billing.sql` | `billing` tablosu (Stripe müşteri ve abonelik) | [x] canlı (2026-12-06) · test dalı [ ] |
| `2026-12-07_app_store_subscriptions.sql` | `app_store_subscriptions` (iPhone uygulamasında alınan abonelikler) | [ ] canlı · test dalı [ ] |
| `2026-12-06_usage_events.sql` | `usage_events` tablosu (üretilen ses süresi) | [x] canlı (2026-12-06) · test dalı [ ] |
| `2026-12-06_document_file_types.sql` | `documents.file_type` üzerindeki pdf/pptx kısıtını (varsa) kaldırır | [x] canlı (2026-12-06) · test dalı [ ] |
| `2026-12-06_document_language.sql` | `documents.detected_language`; `narrations.language` üzerindeki tr/en kısıtını (varsa) kaldırır | [x] canlı (2026-12-06) · test dalı [ ] |

- **v2.1 (uygulama webdeki özelliklere eşitlendi):** Açık/koyu tema (My account → Appearance,
  cihazda saklanır), Library'de Photos / Camera / link ile ekleme, son dinlemeler, silme, kalan
  süre; mod ekranında sayfa/bölüm seçimi, "Describe images", açılır dil listesi, podcast plan
  kontrolü; oynatıcı webdeki hazırlama mantığıyla (telefon ~60 sn'de beklemeyi kesse de sunucu
  çalışmaya devam ediyor, takılan parça için "Try again"), kilit ekranı kontrolleri. Giriş
  ekranı: **Continue with Apple** (yerel), **Continue with Google** (sistem giriş penceresi →
  `/account/mobile-social` → `/api/auth/mobile-callback` → `heyvera://auth`), e-posta.
  Apple girişi için Vercel'de `APPLE_CLIENT_ID=live.heyvera.app`,
  `APPLE_APP_BUNDLE_IDENTIFIER=live.heyvera.app` ve boş olmayan bir `APPLE_CLIENT_SECRET`
  gerekli (yalnızca uygulama içi Apple girişi var; sır bu yolda kullanılmıyor).

- **v2.3 (uygulama içi satın alma):** Plus/Pro iPhone'da Apple aboneliği olarak (RevenueCat).
  App Store ürünleri `heyvera_plus_monthly`, `heyvera_plus_yearly`, `heyvera_pro_monthly`,
  `heyvera_pro_yearly` (tek abonelik grubu "HeyVera"); RevenueCat entitlement'ları `plus` ve
  `pro`, varsayılan offering'de 4 paket. Uygulama RevenueCat'e kullanıcı kimliğimizle giriyor;
  satın alma / "Restore purchases" sonrası `POST /api/billing/app-store/sync`, ayrıca
  RevenueCat webhook'u `POST /api/billing/app-store/webhook`. Vercel: `REVENUECAT_SECRET_KEY`,
  `REVENUECAT_WEBHOOK_AUTH`. Uygulama: `EXPO_PUBLIC_REVENUE_CAT_APP_STORE_API_KEY`
  (`eas.json`, herkese açık anahtar). Webden alınmış (Stripe) abonelik uygulamada sadece
  gösteriliyor; App Store aboneliği webde "iPhone'da yönetiliyor" diye görünüyor ve Stripe
  ödemesi engelleniyor. **Gerekli migration:** `2026-12-07_app_store_subscriptions.sql`.

- **v2.4 (uygulama):** Tüm dinlemeler ekranı (belgeye göre filtre, "Saved on phone"),
  Library'de son 3 dinleme + "All listens", mod ekranında "Your listens of this document",
  belge satırında dinleme sayısı. **Çevrimdışı dinleme:** oynatıcıda "Save for offline
  listening" parçaları telefona indiriyor (Documents/downloads/<id>/); bağlantı yokken oynatıcı
  ve Library kayıtlı kopyayı kullanıyor. Görsel yoksa "Describe images" yerine açıklama
  gösteriliyor. API: `GET /api/narrations` artık `document_id` ve `ready_duration`,
  `GET /api/narrations/[id]` `document_title` döndürüyor.

- **v3.15 (sunucu; uygulama güncellemesi gerekmez):** Bir dinlemede aynı anda en fazla 3 bölüm
  seslendiriliyor (`api/utils/turns.ts`), diğerleri sırada bekliyor; Google sınırlarına
  takılmayı azaltır (sınır dolunca ne olacağı: `tts-quota.ts`, `tts.ts`). PDF'te sayfa altı
  dipnotlar, kaynakça ve sayfa numaralı üst/alt bilgiler Read ve Explain'de okunmuyor
  (`references.ts`; sadece yeni dinlemelerde). Sahibine giden uyarı e-postası ilkinden sonra
  hiç gitmiyordu (`email_log` birincil anahtarı); artık 6 saatte bir tekrar gidebiliyor.

- **v3.16 (sunucu + uygulama 1.0.5):** Oynatıcıda dinlenen sayfa görünüyor ve sesle birlikte
  değişiyor (`GET /api/narrations/[id]/pages`, `part-pages.ts`, `PageView.tsx`). PDF ve fotoğraf
  belgelerinde, ilk 30 sayfa. Read: metin sayfayla eşleştiriliyor (eski dinlemelerde de);
  Explain: sayfalar dinleme oluşturulurken kaydediliyor (yeni dinlemeler); Abstract: cümleler en
  çok benzeyen sayfaya bağlanıyor. **Gerekli migration:** `2027-01-01_segment_pages.sql`
  (çalıştırılmazsa dinleme bozulmaz, yalnızca Explain'de sayfa görünmez). Giriş ekranında hesapsız
  dinlenen örnek ses (`SampleCard.tsx`, `assets/audio/sample.mp3`).

## Yapılacaklar

- [x] **App Store öncesi zorunlu:** uygulama içinden hesap silme (Apple kuralı 5.1.1(v)) — v0.9.
- [x] Belge silinince R2'deki dosyalarının da silinmesi — v0.9. (v0.9 öncesi silinen
      belgelerin dosyaları R2'de kalmış olabilir; istenirse ayrıca temizlenebilir.)
- [x] Mobil: Expo hesabı, derleme hattı (v2.0).
- [ ] App Store Connect uygulama kaydı, `ascAppId`, TestFlight; sonra RevenueCat (2. aşama).
- [ ] İsteğe bağlı: R2 için r2.dev yerine kendi alt alan adı (ör. `files.heyvera.live`);
      r2.dev hız sınırlıdır.
- [ ] Gizlilik politikasındaki iletişim adresi ve şirket bilgisi gözden geçirilmeli.
