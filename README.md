# Fırsat Radarı

Trendyol, Hepsiburada, Amazon TR ve N11'deki gerçek ürünleri tarayan; fiyat düşüşlerini ekranda ~1.9 saniyelik flash bildirimle gösteren, tüm fırsatları "Son indirimler" listesinde tutan ve ürüne tıklayınca **tarih bazlı fiyat geçmişini** (Highcharts Stock) gösteren web uygulaması. Ürün kartları gerçek mağaza görselini kullanır; "Ürün sayfasını aç" butonu ürünün kendi mağaza sayfasına (derin bağlantı) gider.

## Teknoloji

- **Ön yüz:** Vite 8 + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui (`radix-nova`), `@/` alias, framer-motion, lucide-react, **@highcharts/react** + Highcharts Stock
- **Arka uç:** `server/` altında bağımlılıksız Node HTTP sunucusu + Playwright (`playwright-core`) tabanlı tarama motoru. Veriler `server/data/state.json` içinde tutulur.

## Çalıştırma

```bash
npm install
npm run server   # API + tarama motoru (http://127.0.0.1:8787)  — 1. terminal
npm run dev      # Vite ön yüz (http://127.0.0.1:5173)          — 2. terminal
```

`npm run dev` içindeki `/api` istekleri 8787'ye proxy'lenir. Sunucu açılışta veri yoksa otomatik tarama başlatır; sonrasında **15 dakikada bir** otomatik tarar. Arayüzdeki **Şimdi tara** butonu (`POST /api/scan`) elle tarama tetikler.

Tek seferlik tarama (sunucu olmadan):

```bash
npm run scan                               # tüm pazar yerleri × 8 sorgu (~4-5 dk)
node server/scan-once.mjs --market=n11 --query=kahve
```

## API

| Uç | Açıklama |
|---|---|
| `GET /api/state` | `{ status, products, events }` anlık görüntü |
| `POST /api/scan` | Tarama başlat (zaten taranıyorsa `{ started:false }`) |
| `GET /api/stream` | SSE: `status`, `progress`, `deal` (yeni fiyat düşüşü), `snapshot`, `done` |
| `GET /api/health` | Sağlık + durum |

## Tarama motoru (`server/engine.mjs`)

- **Kategori listesi sınırsızdır:** `server/engine.mjs` içindeki `QUERIES` dizisine satır eklemek yeni arama/kategori ekler (35 arama, 10 kategori: Elektronik, Ev & Yaşam, Moda, Spor, Kozmetik, Bebek, Oyuncak, Süpermarket, Evcil Hayvan, Kitap & Hobi). Uygulama kategorileri veriden türetir; filtre ve çipler otomatik oluşur.
- **4 pazar yeri:** Trendyol (DOM), Hepsiburada / N11 / Amazon TR (ham HTML ayrıştırma, `server/fast-extract.mjs`) — her aramada ilk 3 ürün alınır (~500–700 ürün)
- Toplanan alanlar: ürün adı, marka, güncel fiyat, mağaza liste fiyatı (varsa), **gerçek ürün görseli**, **ürün sayfası derin bağlantısı**
- **Hız:** tam tarama ~12–20 sn. Trendyol dışındaki 3 pazar yeri Playwright HTTP istemcisiyle indirilip `node-html-parser` ile ayrıştırılır (sayfa render edilmez); Trendyol sayfası JS/görsel/css olmadan yüklenir. Pazar yeri başına eşzamanlılık: Trendyol 10, Hepsiburada 12, N11 8, Amazon 10.
- **Fiyat geçmişi:** ürün ilk kez görüldüğünde 90 günlük tahmini seri üretilir; her sonraki taramada gerçek fiyatlar seriye eklenir. Bir ürünün fiyatı önceki kayda göre düşerse `deal` olayı yayınlanır.
- **Karar skoru (`verdict`):** 3 durum vardır:
  - `real` (Gerçek fırsat): en az 2 gerçek tarama kaydı (veya akakce/cimri karşılaştırması) var, `fakeScore < 42`, fiyat 90 gün dibinin %3'ünden yüksek değil ve akakce/cimri'de daha ucuz fiyat yok.
  - `suspicious` (Şüpheli): `fakeScore >= 42`, fiyat 90 gün dibinin üzerinde **veya** akakce/cimri'de bu fiyattan daha düşük bir fiyat bulundu.
  - `unverified` (Doğrulanmadı): ürün yalnızca tek taramada görüldü ve henüz fiyat karşılaştırması yok; kesin karar için ikinci tarama ya da akakce/cimri sorgusu beklenir.
- Tarayıcı: `CHROME_PATH` ortam değişkeni, Playwright Chromium veya sistemdeki Chrome/Edge otomatik bulunur.

## Fiyat karşılaştırma: akakce.com & cimri.com (`server/price-compare.mjs`)

- Ürün adından temizlenmiş bir sorguyla akakce.com ve cimri.com arama sayfaları **paralel** sorgulanır (paylaşılan tek tarayıcı, görseller engelli, 6 saatlik bellek önbelleği).
- Sonuç `product.priceCompare = { best: {site, price, url, name}, all: [...], updatedAt }` olarak saklanır.
- **akakce.com** ürünün en düşük fiyatını ve ürün sayfası bağlantısını döndürür. **cimri.com** Cloudflare koruması nedeniyle sunucudan gelen otomatik isteklere 403 dönebiliyor; erişilebilirse aynı şekilde ayrıştırılır, engellenirse yalnızca akakce sonucu kullanılır.
- Tarama bittikten sonra arka planda ilk 16 ürün için karşılaştırma tazelenir; ürün detayındaki **Fiyatları sorgula / Yenile** butonu `POST /api/compare/:id` ile tek ürünü anında sorgular.
- Karşılaştırmada daha ucuz fiyat varsa ürün otomatik **şüpheli** olur ve kartta "akakce.com'da 7.099 ₺ — 1.401 ₺ daha ucuz" notu görünür.

## API hızı

- `/api/state` yanıtı gzip ile sıkıştırılır (`Accept-Encoding: gzip`, ~650 KB JSON → ~70 KB).
- Yeni fırsatlar SSE (`/api/stream`) üzerinden anlık itilir; tarama bitince ve karşılaştırma güncellenince istemciye `refresh` olayı gider, istemci yalnızca state'i yeniden çeker (tam sayfa yenileme yok).
- Tarayıcılar arası `refresh` akışı mobil uygulama için de uygundur: `GET /api/state` + SSE `deal`/`status`/`refresh` olayları.

## Ön yüz dosyaları

| Yol | Görev |
|---|---|
| `src/data/types.ts` | Tipler, pazar yeri/kategori sabitleri, biçimlendirme yardımcıları |
| `src/data/api.ts` | REST çağrıları + SSE aboneliği |
| `src/hooks/useDealRadar.ts` | Sunucuya bağlanır; düşüşleri kuyruğa ve listeye işler (`FLASH_MS = 1900`) |
| `src/components/FlashDeal.tsx` | Üst-orta flash bildirim; hover'da durur, tıklayınca detayı açar |
| `src/components/DealCard.tsx` | Ürün kartı (gerçek görsel, indirim %, karar rozeti, mini sparkline) |
| `src/components/ProductTile.tsx` | Gerçek ürün görseli; yüklenemezse gradyan + ikon yedeği |
| `src/components/ProductDetail.tsx` | Detay: fiyat kararı, şişirme riski, değişim günlüğü, "Ürün sayfasını aç" |
| `src/components/PriceHistoryChart.tsx` | Highcharts Stock grafiği (30/90/180 gün, dönem dibi + medyan) |

## Android APK

`npm run apk` (veya `powershell -ExecutionPolicy Bypass -File android/build-apk.ps1`) → proje kökünde **`firsat-radar.apk`** (~0.73 MB).

- **Yapı:** `android/` altında Gradle'sız, doğrudan SDK build-tools ile derlenen WebView kabuğu (minSdk 24, targetSdk 35, `com.firsatradar.app`). `dist/` çıktısı `assets/www` içine gömülüdür. **Önemli:** Vite çıktısı `type="module" crossorigin` kullandığı için `file://` üzerinden yüklenince WebView CORS nedeniyle script'i engeller ve ekran siyah kalır. Bu yüzden `shouldInterceptRequest` ile tüm dosyalar sanal `http://localhost:8123` kaynağından sunulur (secure context → modül scriptleri çalışır, özel ağ API'sine fetch/SSE engellenmez). API yanıtları `Access-Control-Allow-Private-Network: true` başlığı döner.
- **Otomatik canlı mod (APK varsayılanı, ayar gerekmez):** APK açılınca `https://chenyege.github.io/firsat-radar/state.json` adresinden güncel veriyi çeker. Bu veri GitHub Actions işi (`.github/workflows/scan.yml`, repo `ChenyEGE/firsat-radar`) tarafından **5 dakikada bir** taranıp GitHub Pages'e yayınlanır (`state.json` + hafif `live.json`). Uygulama, **Ayarlar'daki "Otomatik tarama aralığı"** (5/10/15/30/60 dk) kadar bekleyip `live.json`'ı yoklar; yeni bir düşüş olayı görürse flash bildirim gösterir ve tam listeyi tazeler. Hiçbir adres girmek gerekmez, Wi-Fi şartı yoktur. Tarama sırasında ilerleme çubuğu gösterilmez; listede "Son tarama X dk önce · 12,3 sn sürdü" bilgisi yer alır.
- **İnternet yoksa (gömülü veri):** APK içine derleme sırasında `scripts/export-mobile-data.mjs` ile gömülen son veri (`assets/www/data/state.json`, ~1.5 MB) gösterilir; ekranda "gömülü veri gösteriliyor" uyarısı çıkar. Bağlantı gelince 45 sn içinde otomatik canlıya döner.
- **Kendi sunucun (gelişmiş):** Sağ üstteki **dişli** menüsüne `http://<LAN-IP>:8787/api` yazılırsa SSE'li yerel canlı sunucuya bağlanır ("Şimdi tara", anlık fiyat karşılaştırma). Alan boşaltılınca otomatik canlı moda dönülür.
- **Veriyi tazelemek:** Gömülü yedeği güncellemek için `npm run scan` → `npm run apk`. `npm run mobile-data` yalnızca gömülü veriyi yeniler. GitHub tarafındaki tarama otomatiktir; elle tetiklemek için Actions sekmesinden `Scan & Publish` → Run workflow ya da `POST /repos/ChenyEGE/firsat-radar/actions/workflows/scan.yml/dispatches`.
- **Gereksinimler:** JDK 21, Node.js, Android SDK (`C:\Android\sdk`, `ANDROID_HOME`), build-tools 35.0.0, platform android-35. Derleme ASCII bir geçici klasörde yapılır (aapt2 Türkçe yollarda hata verdiği için).
- **Paketleme (`android/pack-apk.mjs`):** aapt2 çıktısı ham kopyalanır, ters bölü içeren asset adları ileri bölüye çevrilir ve `classes.dex` eklenir. **`resources.arsc` ve `AndroidManifest.xml` STORED (sıkıştırılmamış)** yazılır; Android 11+ (targetSdk 30+) aksi halde kurulumu `INSTALL_FAILED_INVALID_APK` ile reddeder. PowerShell 5.1'in `ZipArchive` sınıfı `NoCompression` seçeneğinde bile DEFLATE ürettiği için bu adım Node ile yapılır (paketleme öncesi/sonrası `zipalign -c -p 4` doğrulanır).
- **İkon:** `android/res/mipmap-*` altında PNG launcher ikonları (vektör ikon bazı eski launcher'larda görünmüyordu).
- **Not:** Debug keystore ile imzalanmıştır (dağıtım için release keystore gerekir). İmzalı APK `apksigner verify`, `zipalign -c` ve `aapt2 dump badging` kontrollerinden geçer. Kurulum: `adb install -r firsat-radar.apk` veya dosyayı telefona kopyalayıp `Bilinmeyen kaynaklara izin ver` ile aç.

## iOS arayüz, günün teması ve selamlama

- **Arayüz:** iOS "liquid glass" dili — yüzen cam alt tab bar (Fırsatlar / Bildirim / Ayarlar), cam yüzeyler (`.glass`, `.ios-group`, `.ios-card`), iOS switch ve range slider, büyük yuvarlak köşeler, yumuşak basma animasyonu (`.press`).
- **Günün saatine göre 5 tema** (`src/hooks/useDayTheme.ts`, `html[data-theme]`):
  - `morning` 05–11 — gün doğumu (şeftali/krem, vurgu #FF6B35) · selamlama "Günaydın"
  - `day` 11–14 — berrak gökyüzü (açık mavi, vurgu #007AFF) · "Merhaba"
  - `afternoon` 14–18 — altın ışık (kehribar, vurgu #E8590C) · "Tünaydın"
  - `evening` 18–22 — alacakaranlık (mor/gül, vurgu #FFA26B) · "İyi akşamlar"
  - `night` 22–05 — yıldızlı gece (koyu lacivert, vurgu #B8F24A) · "İyi geceler"
  Tema 30 sn'de bir saatle birlikte güncellenir; grafik renkleri de aktif temanın CSS değişkenlerinden okunur. Ayarlar > Günün teması bölümünden sabit tema seçilebilir veya "Otomatik"te kalır.
- **Selamlama:** Başlıkta `Günaydın, Ceyhan` gibi kişisel selamlama gösterilir (isim Ayarlar > Selamlama'dan değiştirilebilir, varsayılan "Ceyhan"). Önizleme için `?theme=morning` gibi parametre kullanılabilir.

## Arka plan bildirimleri (Android)

Uygulama kapalıyken de telefon bildirimi gönderilir:

- **`android/.../NotifyService.java`** — ön plan servisi; Ayarlar'daki aralıkla (5/10/15/30/60 dk) `live.json` + `state.json`'ı indirir, yeni düşüş olaylarını kullanıcı eşikleriyle karşılaştırır ve sistem bildirimi atar. Bildirime dokununca uygulama o ürünün detayını açar.
- **Eşikler (Ayarlar → Bildirim sekmesi):** arka plan bildirimleri aç/kapa, en az indirim yüzdesi (0–80, adım 5), en az TL düşüş (0–1000, adım 25), sadece gerçek fırsatlar (switch). Test bildirimi butonu.
- **Köprü:** `MainActivity` içindeki `window.Android` JavaScript arayüzü (`savePrefs`, `getPrefs`, `hasNotificationPermission`, `requestNotificationPermission`, `syncService`, `testNotification`) ayarları `SharedPreferences("firsat")`'a yazar; web ön yüzü ile native servis aynı tercihleri paylaşır.
- **İzinler:** `POST_NOTIFICATIONS` (Android 13+ ilk açılışta istenir), `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC` / `FOREGROUND_SERVICE_SPECIAL_USE` (Android 14+ `specialUse`), `RECEIVE_BOOT_COMPLETED` + `BootReceiver`.
- İlk çalıştırmada mevcut olaylar "görüldü" sayılır (geçmiş için bildirim yağmuru olmaz). Bazı üreticiler (Xiaomi/Samsung/Huawei) pil optimizasyonuyla arka plan servisini durdurabilir; bu durumda telefon ayarlarından uygulamaya "Kısıtlama yok / Otomatik başlatma" izni verilmelidir.

## Responsive

320–1440 px arası tüm genişliklerde yatay taşma yoktur. Mobilde: filtre sekmeleri yatay kaydırılır, select'ler 2 sütun grid, detay başlığı ve grafik etiketleri daraltılır (medyan etiketi gizlenir, grafik 300 px), tablolar yatay kaydırılabilir, sunucu ayarı diyalogu tam genişlikte açılır.

## Notlar

- Fiyat ve stoklar mağaza tarafında değişebilir; gösterilen fiyat son tarama anına aittir.
- Mağaza sayfalarının kazınması ilgili sitelerin kullanım şartlarına tabidir; bu proje kişisel kullanım/demo amaçlıdır. Bağlantılar satış ortaklığı içermez.
- Highcharts ticari kullanım için lisans gerektirir.
