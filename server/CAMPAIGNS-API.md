# Güncel Kampanya API'si (Akakçe + Epey)

`reverse-api-engineer` yöntemiyle (gerçek tarayıcı trafiği dinlenerek) yakalanan uç noktalar.
Uygulama: `server/campaigns.mjs` · CLI: `node scripts/update-campaigns.mjs [epeySayfa] [--no-epey]`
Çıktı: `server/data/campaigns.json` → snapshot'a `campaigns`, `akakceDiscounts`, `epeyDeals`, `epeyTotal` olarak eklenir.

## Akakçe (genel JSON API — kimlik doğrulama yok, ~1 sn)

| Amaç | İstek | Yanıt yolu | Alanlar |
|---|---|---|---|
| Aktif kampanyalar | `GET https://api6.akakce.com/campaign/active?v=v2` | `result.components[].data[].campaigns[]` | `title`/`anchorTitle` (`</br>` temizlenir), `dateRangeText`, `mobileImageUrl`, `desktopImageUrl`, `vendorImageUrl`, `url`, `vdCode`, `isActive`, `isExternalUrl`, `backgroundColor` |
| Son yakalanan indirimler | `GET https://api6.akakce.com/home/lastDiscounts?v=v4` | `result.data[].productList[]` | `name`, `code`, `make.mkName`, `price`, `imageUrl`, `url`, `dropRatio`, `countOfPrices`, `badge.text` ("2sa 49dk önce" / "8.871 TL kaçtı!"), `hasSpotCampaign` |

Gerekli başlıklar: `Accept: application/json`, `Accept-Language: tr-TR`, `Origin/Referer: https://www.akakce.com/`, normal tarayıcı UA.
Bağlantı zaman zaman `fetch failed` (DNS/ECONNRESET) verebilir → 3 denemeli tekrar + 600 ms artan bekleme uygulanır.
Kampanya mağaza adı `url` içindeki `/magaza/<slug>.html` üzerinden türetilir; tarih aralığı `"14 Aralık - 31 Aralık"` → `startAt`/`endAt` (yıl yoksa içinde bulunulan yıl, Aralık→Ocak geçişi sonraki yıla taşınır).

## Epey (Cloudflare arkasında — gerçek tarayıcı gerekir)

- `GET https://www.epey.com/firsat-urunler/` doğrudan **403** döner.
- Çalışan akış (`fetchEpeyDeals`):
  1. `https://www.epey.com/` açılır (oturum çerezleri + referer oluşur).
  2. Sayfadaki `a[href*="firsat-urunler"]` bağlantısına tıklanır → 200 HTML gelir.
  3. Kartlar: `a.cell` → `.adi` (ad), `.kategori_adi`, `.fiyat` ("23.495,00 TL"), `.fiyatsayi` ("6 site, 7 fiyat"), `img[src]`.
  4. Sayfalama: sayfa içi `fetch POST https://www.epey.com/kat/listele/`
     `Content-Type: application/x-www-form-urlencoded; charset=UTF-8`, `X-Requested-With: XMLHttpRequest`
     gövde: `kategori_id=115&cerez=<sayfadaki cerez:'...'>&limit=30&sayfa=N`.
- Cloudflare headless'i ayırt etmemesi için `--disable-blink-features=AutomationControlled` + `navigator.webdriver` gizlenir.
- Toplam sonuç sayısı sayfadaki `"1019 Arama Sonucu"` ifadesinden (`epeyTotal`) okunur.

## Zamanlama

Döngü (`scripts/loop-scan.mjs`) kampanyaları **15 dakikada bir** tazeler (Epey ~10–15 sn sürer, taramayı bloklamaz).
