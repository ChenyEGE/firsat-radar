/**
 * Fiyat karşılaştırma: akakce.com (tüm satıcılar) → en düşük fiyat + satıcı listesi.
 *
 * Akıllı eşleştirme: ürün adındaki anlamlı kelimeler (marka, seri, varyant kodu,
 * renk) aday ürün başlıklarıyla token benzerliğine göre puanlanır; ilk sonuç değil
 * en iyi eşleşen ürün seçilir. Böylece "Flormar ... 018 Enchanted Kiss" aramasında
 * yanlış renk varyantı (019 Mystic Rose) seçilmez.
 *
 * Akakçe ürün sayfasındaki #PL listesi tüm satıcıları (Amazon Türkiye, n11, Pazarama...)
 * fiyat + kargo ile verir; "kargo dahil en ucuz" toplam üzerinden karşılaştırılır.
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { parse as parseHtml } from 'node-html-parser'

const CACHE_TTL_MS = 3 * 60 * 60 * 1000 // 3 saat
const cache = new Map()
const MAX_SELLERS = 8
const ACCESSORY = /(k[ıi]l[ıi]f|filtre|yedek|uyumlu|apar|ba[şs]l[ıi][ğg]|f[ıi]r[çc]a|batarya|[şs]arj|kablo|ask[ıi]|stand|tutucu|po[şs]et|yede[ğg]i)/i

/** Akakçe istekleri: aynı anda tek istek + istekler arası minimum aralık (429 önlemi) */
const AKAKCE_GAP_MS = Number(process.env.AKAKCE_GAP_MS || 700)
let akakceChain = Promise.resolve()
let akakceLastAt = 0

function akakceGet(ctx, url, timeout = 12_000) {
  const run = async () => {
    const wait = Math.max(0, akakceLastAt + AKAKCE_GAP_MS - Date.now())
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    let res = await ctx.request.get(url, { headers: HTTP_HEADERS, timeout, failOnStatusCode: false })
    if (res.status() === 429) {
      await new Promise((r) => setTimeout(r, 3_000))
      akakceLastAt = Date.now()
      res = await ctx.request.get(url, { headers: HTTP_HEADERS, timeout, failOnStatusCode: false })
    }
    akakceLastAt = Date.now()
    return res
  }
  const p = akakceChain.then(run, run)
  akakceChain = p.then(() => {}, () => {})
  return p
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const HTTP_HEADERS = {
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1259', 'chrome-win64', 'chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean)
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c } catch { /* ignore */ }
  }
  try { return chromium.executablePath() } catch { /* ignore */ }
  return undefined
}

let sharedBrowser = null
let sharedCtx = null
let initPromise = null

/** Tek seferde kurulan paylaşılan tarayıcı + istek bağlamı (eşzamanlı çağrılarda yarış koşulu olmaz) */
async function getContext() {
  if (sharedCtx) return sharedCtx
  if (!initPromise) {
    initPromise = (async () => {
      const browser = await chromium.launch({ executablePath: findChrome(), headless: true })
      const ctx = await browser.newContext({
        locale: 'tr-TR',
        userAgent: UA,
        viewport: { width: 1280, height: 720 },
        extraHTTPHeaders: HTTP_HEADERS,
      })
      sharedBrowser = browser
      sharedCtx = ctx
      return ctx
    })()
  }
  try {
    return await initPromise
  } catch (e) {
    initPromise = null
    throw e
  }
}

export async function closeSharedBrowser() {
  try { if (sharedBrowser) await sharedBrowser.close() } catch { /* ignore */ }
  sharedBrowser = null
  sharedCtx = null
  initPromise = null
}

// ---------- eşleştirme ----------

const STOPWORDS = new Set([
  've', 'ile', 'icin', 'için', 'bir', 'bu', 'da', 'de', 'mi', 'mu', 've', 'the', 'and', 'for', 'with',
  'yeni', 'orijinal', 'türkiye', 'turkiye', 'garantili', 'adet', 'parça', 'parca', 'beden', 'numara',
  'erkek', 'kadın', 'kadin', 'unisex', 'çocuk', 'cocuk', 'kız', 'erkek', 'siyah', 'beyaz', 'renk',
])

function norm(s) {
  return (s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Anlamlı token'lar: 2+ harf veya sayısal varyant kodu (018, 40, 250ml...) */
export function tokens(s) {
  return norm(s)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
}

function tokenSet(s) {
  const set = new Set()
  for (const t of tokens(s)) {
    set.add(t)
    // "250ml" -> "250" "ml" ; "spf50+" -> "spf50"
    const parts = t.match(/[a-zçğıöşü]+|\d+/g) || []
    if (parts.length > 1) for (const p of parts) if (p.length >= 2) set.add(p)
  }
  return set
}

/** Sorgu token'larının adayda bulunma oranı (0..1) + nadir/uzun token ağırlığı */
export function matchScore(query, candidate) {
  const q = tokenSet(query)
  const c = tokenSet(candidate)
  if (q.size === 0 || c.size === 0) return 0
  let hit = 0
  let total = 0
  for (const t of q) {
    // sayısal kod (018) ve uzun kelimeler daha ayırt edici
    const w = /\d/.test(t) ? 2.2 : t.length >= 6 ? 1.4 : 1
    total += w
    if (c.has(t)) hit += w
    else if (/^\d+$/.test(t) && t.length === 3) {
      // "18" yerine "018" gibi biçim farkı: adayda aynı sayı varsa kabul et
      const num = String(Number(t))
      if ([...c].some((x) => /^\d+$/.test(x) && String(Number(x)) === num)) hit += w
    }
  }
  return total ? hit / total : 0
}

/** Ürün adından sonuç sayfası/satıcı eşleştirmesinde kullanılacak sorgu */
export function cleanQuery(name) {
  return (name || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b\d{12,14}\b/g, ' ') // barkodlar
    .replace(/\b\d{2,3}\s*(?:adet|parça|parca|numara|beden|ml|gr|g|kg)\b/gi, ' ')
    .replace(/\b\d{3,}\s*(?:tl|₺)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
}

// ---------- akakçe ----------

function parseTry(text) {
  if (!text) return null
  const m = String(text).replace(/\s+/g, ' ').match(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)/)
  if (!m) return null
  let s = m[1]
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else s = s.replace(/\./g, '')
  const n = Number.parseFloat(s)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function parseAkakceSearch(html, query) {
  const root = parseHtml(html)
  const candidates = []
  const seen = new Set()
  for (const a of root.querySelectorAll('a[href*="-fiyati,"]')) {
    const href = a.getAttribute('href') || ''
    const abs = href.startsWith('http') ? href : new URL(href, 'https://www.akakce.com').href
    if (seen.has(abs)) continue
    seen.add(abs)
    const b = a.querySelector('b')
    const img = a.querySelector('img')
    const name = (b?.textContent || img?.getAttribute('alt') || a.textContent || '').replace(/\s+/g, ' ').trim()
    if (!name || name.length < 8) continue
    // Akakçe kartı bir <li> içindedir; başlık linki (<b>) ile fiyat (.pt_v8) kardeş
    // elemanlarda olabilir — bu yüzden fiyatı linkten değil, kart kapsayıcısından oku.
    let card = a
    for (let i = 0; i < 4 && card; i++) {
      if (card.querySelector && card.querySelector('.pt_v8')) break
      card = card.parentNode
    }
    const cardText = ((card || a).textContent || '').replace(/\s+/g, ' ').trim()
    const priceEl = (card || a).querySelector?.('.pt_v8')
    const price = parseTry(priceEl?.textContent || cardText)
    // Kart dışındaki fiyat başka yerde değilse yine de dene
    const discount = Number((cardText.match(/%\s*(\d{1,2})/) || [])[1] || 0)
    const count = Number((cardText.match(/\+\s*(\d{2,4})\s*F[İI]YAT/i) || [])[1] || 0)
    if (!price) continue
    candidates.push({ url: abs, name, price, discount, sellerCount: count, score: matchScore(query, name) })
  }
  candidates.sort((a, b) => b.score - a.score || a.price - b.price)
  return candidates
}

/** Akakçe ürün sayfasındaki #PL listesinden satıcıları çıkarır */
export function parseAkakceSellers(html, query) {
  const root = parseHtml(html)
  const sellers = []
  const seen = new Set()
  const items = root.querySelectorAll('#PL li, ul[id="PL"] > li, .pl_v9 > li')
  for (const li of items) {
    const price = parseTry(li.querySelector('.pt_v8')?.textContent)
    if (!price) continue
    const shipTxt = li.querySelector('.n_uk_v8')?.textContent || ''
    const ship = /ücretsiz|bedava/i.test(shipTxt) ? 0 : parseTry(shipTxt) || 0
    const imgAlt = (li.querySelector('.v_v8 img')?.getAttribute('alt') || li.querySelector('.v_v8 img')?.getAttribute('title') || '').replace(/\s+/g, ' ').trim()
    const txtName = (li.querySelector('.v_v8')?.textContent || '').replace(/\s+/g, ' ').trim()
    const sellerName = imgAlt || (txtName.length <= 32 ? txtName : '')
    const productName = (li.querySelector('.pn_v8')?.textContent || '').replace(/\s+/g, ' ').trim()
    if (!sellerName) continue
    const key = `${sellerName}|${price}|${productName.slice(0, 30)}`
    if (seen.has(key)) continue
    seen.add(key)
    sellers.push({
      seller: sellerName,
      price,
      shipping: ship,
      total: Math.round((price + ship) * 100) / 100,
      freeShipping: ship === 0 || /ücretsiz/i.test(shipTxt),
      productName: productName.slice(0, 120),
      score: matchScore(query, productName),
    })
  }
  return sellers
}

export async function fetchAkakce(query) {
  const key = `akakce:${norm(query).slice(0, 80)}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.val

  const ctx = await getContext()
  const t0 = Date.now()
  try {
    const searchRes = await akakceGet(ctx, `https://www.akakce.com/arama/?q=${encodeURIComponent(query)}`)
    if (searchRes.status() !== 200) {
      const val = { error: `arama HTTP ${searchRes.status()}` }
      console.log('[akakce]', val.error, query.slice(0, 40))
      cache.set(key, { ts: Date.now(), val })
      return val
    }
    const candidates = parseAkakceSearch(await searchRes.text(), query)
    if (candidates.length === 0) {
      cache.set(key, { ts: Date.now(), val: null })
      return null
    }

    // Varyant ayıklama: başlıkta görünmeyen renk/varyant kodu (ör. "018 Enchanted Kiss")
    // Akakçe ürün sayfasındaki "Renk seçenekleri" listesinde bulunur. İlk 5 adayın sayfası
    // paralel çekilir; sorguyla en iyi eşleşen (başlık + varyant listesi) kazanır.
    const shortlist = candidates.filter((c) => c.score >= 0.4).slice(0, 2)
    if (shortlist.length === 0) shortlist.push(candidates[0])
    const pages = await Promise.all(
      shortlist.map(async (c) => {
        try {
          const r = await akakceGet(ctx, c.url)
          if (r.status() !== 200) return { c, html: null, score: c.score }
          const html = await r.text()
          const root = parseHtml(html)
          // Ürün ailesi sayfasındaki "Renk seçenekleri" (varyant) listesi — 018 Enchanted Kiss gibi
          // başlıkta görünmeyen varyantlar burada yakalanır.
          const variantLinks = root
            .querySelectorAll('#PRV_v8 a, ul[id="PRV_v8"] a')
            .map((a) => ({
              name: (a.getAttribute('title') || a.textContent || '').replace(/\s+/g, ' ').trim(),
              href: a.getAttribute('href') || '',
              url: (() => {
                try { return new URL(a.getAttribute('href') || '', 'https://www.akakce.com').href } catch { return '' }
              })(),
            }))
            .filter((v) => v.name && v.url)
          let variantBest = 0
          for (const v of variantLinks) variantBest = Math.max(variantBest, matchScore(query, v.name))
          const titleScore = matchScore(query, c.name)
          // Varyant listesinde sorguyla tam eşleşen (ör. 018 + enchanted + kiss) ürün ailesi sayfası kazanır
          const score = variantBest >= 0.78 ? variantBest + 0.1 : Math.max(titleScore, variantBest)
          return { c, html, score, variantLinks }
        } catch {
          return { c, html: null, score: c.score }
        }
      }),
    )
    pages.sort((a, b) => b.score - a.score || a.c.price - b.c.price)
    const qIsAcc = ACCESSORY.test(query)
    const winner =
      pages.find((pg) => {
        if (pg.score < 0.6) return false
        if (qIsAcc) return true
        return !ACCESSORY.test(pg.c.name)
      }) || null
    if (!winner) {
      cache.set(key, { ts: Date.now(), val: null })
      return null
    }
    const best = winner.c
    const result = {
      site: 'akakce',
      name: best.name,
      url: best.url,
      price: best.price,
      discount: best.discount,
      sellerCount: best.sellerCount,
      matchScore: Math.round(winner.score * 100) / 100,
      sellers: [],
      updatedAt: Date.now(),
    }
    try {
      if (winner.html) {
        let html = winner.html
        // Tam varyant sayfası varsa (ör. "...-018-enchanted-kiss-stick-fiyati,...") onu kullan:
        // satıcı listesi o varyanta ait olur (başka renklerin fiyatı karışmaz).
        let pickedVariant = null
        let bestV = 0
        for (const v of winner.variantLinks || []) {
          const sc = matchScore(query, v.name)
          if (sc >= 0.78 && sc > bestV) {
            bestV = sc
            pickedVariant = v
          }
        }
        if (pickedVariant) {
          try {
            const vr = await akakceGet(ctx, pickedVariant.url)
            if (vr.status() === 200) {
              const vh = await vr.text()
              if (vh.includes('id="PL"')) {
                html = vh
                result.url = pickedVariant.url
                result.name = pickedVariant.name
                result.variant = pickedVariant.name
              }
            }
          } catch {
            /* varyant sayfası alınamadı: aile sayfasıyla devam */
          }
        }
        // Aynı ürün varyantına ait satıcıları al (ürün adı eşleşmesi yüksek olanlar); satıcı başına en ucuz
        const qDigits = new Set(tokens(query).filter((t) => /^\d{2,4}$/.test(t)).map((t) => String(Number(t))))
        const raw = parseAkakceSellers(html, query).filter((s) => {
          if (s.score === 1) return true
          if (s.score < 0.5) return false
          if (!pickedVariant && qDigits.size > 0) {
            const sNums = new Set(tokens(s.productName).filter((t) => /^\d{2,4}$/.test(t)).map((t) => String(Number(t))))
            const any = [...qDigits].some((d) => sNums.has(d))
            if (!any && s.score < 0.7) return false
          }
          return true
        })
        const bySeller = new Map()
        for (const s of raw.sort((a, b) => a.total - b.total)) {
          const k = s.seller.toLocaleLowerCase('tr-TR')
          if (!bySeller.has(k)) bySeller.set(k, s)
        }
        result.sellers = [...bySeller.values()].sort((a, b) => a.total - b.total).slice(0, MAX_SELLERS)
        const pageName = (html.match(/<title[^>]*>([^<]*)</) || [])[1]
        if (pageName) result.pageTitle = pageName.split(' Fiyatları')[0].replace(/&amp;/g, '&')
        const cheapest = result.sellers[0]
        if (cheapest && cheapest.total < result.price) result.price = cheapest.total
        else if (cheapest && cheapest.price < result.price) result.price = cheapest.price
        if (result.sellers.length > 0) {
          const min = result.sellers.reduce((a, b) => (a.total <= b.total ? a : b))
          result.best = min
          result.price = min.total
          result.seller = min.seller
          result.shipping = min.shipping
        }
      }
    } catch {
      /* ürün sayfası alınamadı: arama sonucu fiyatıyla devam */
    }
    cache.set(key, { ts: Date.now(), val: result })
    return result
  } catch (err) {
    console.log('[akakce] hata:', String(err?.message || err).slice(0, 80))
    return { error: String(err?.message || err).slice(0, 120) }
  } finally {
    void t0
  }
}

/** Cimri (Cloudflare engeli olursa sessizce atlanır) */
async function fetchCimri(query) {
  const key = `cimri:${norm(query).slice(0, 80)}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.val
  const ctx = await getContext()
  try {
    const res = await ctx.request.get(`https://www.cimri.com/arama?q=${encodeURIComponent(query)}`, {
      headers: HTTP_HEADERS,
      timeout: 8_000,
      failOnStatusCode: false,
    })
    if (res.status() !== 200) return null
    const html = await res.text()
    if (/Attention Required|Just a moment/i.test(html)) return null
    const root = parseHtml(html)
    const anchors = root.querySelectorAll('a[href*="/fiyatlari/"]')
    const candidates = []
    const seen = new Set()
    for (const a of anchors.slice(0, 40)) {
      const href = a.getAttribute('href') || ''
      const abs = href.startsWith('http') ? href : new URL(href, 'https://www.cimri.com').href
      if (seen.has(abs)) continue
      seen.add(abs)
      const name = (a.querySelector('img')?.getAttribute('alt') || a.querySelector('h3')?.textContent || a.textContent || '').replace(/\s+/g, ' ').trim()
      const price = parseTry(a.textContent)
      if (!name || !price) continue
      candidates.push({ url: abs, name: name.slice(0, 120), price, score: matchScore(query, name) })
    }
    candidates.sort((a, b) => b.score - a.score || a.price - b.price)
    const best = candidates[0]
    const val = best && best.score >= 0.4 ? { site: 'cimri', price: best.price, url: best.url, name: best.name } : null
    cache.set(key, { ts: Date.now(), val })
    return val
  } catch {
    return null
  }
}

/** Akakçe (öncelikli) + cimri paralel; en düşük toplam fiyatı ve satıcı listesini döndür */
export async function comparePrices(productName, currentPrice) {
  const query = cleanQuery(productName)
  const [akakce, cimri] = await Promise.allSettled([fetchAkakce(query), fetchCimri(query)])
  const ak = akakce.status === 'fulfilled' ? akakce.value : null
  const cm = cimri.status === 'fulfilled' ? cimri.value : null

  // Aksesuar/parça yanlış eşleşmelerini ele: kılıf, filtre, yedek parça, uyumlu ürün...
  const queryIsAccessory = ACCESSORY.test(query)
  // Fiyat makul mü? (yanlış ürün/aksesuar eşleşmesine karşı: kendi fiyatımızın 0.25x–2.5x aralığı)
  const priceOk = (v) => !currentPrice || (v >= currentPrice * 0.25 && v <= currentPrice * 2.5)

  const sellers = []
  if (ak?.sellers?.length) {
    for (const s of ak.sellers) {
      if (!queryIsAccessory && ACCESSORY.test(s.productName)) continue
      if (!priceOk(s.total)) continue
      sellers.push({ ...s })
    }
  }
  if (cm && priceOk(cm.price)) sellers.push({ seller: 'Cimri en ucuz', price: cm.price, shipping: 0, total: cm.price, freeShipping: true, productName: cm.name, site: 'cimri' })
  sellers.sort((a, b) => a.total - b.total)

  // Akakçe'de yeterli eşleşme yoksa (skor düşük) sonucu kullanma — yanlış ürün gösterilmez
  const akakceOk = Boolean(ak && !ak.error && (ak.matchScore ?? 0) >= 0.68)
  const best =
    sellers.length > 0
      ? sellers[0]
      : akakceOk && priceOk(ak.price)
        ? { seller: ak.seller || ak.name, price: ak.price, shipping: 0, total: ak.price, freeShipping: true, productName: ak.name }
        : null
  if (!best) return null

  return {
    v: 2,
    best: best
      ? { site: 'akakce', seller: best.seller, price: best.price, shipping: best.shipping || 0, total: best.total, url: ak?.url, name: ak?.name || best.productName }
      : { site: 'cimri', price: cm.price, url: cm.url, name: cm.name },
    all: sellers.map((s) => ({ site: 'akakce', seller: s.seller, price: s.price, shipping: s.shipping || 0, total: s.total, name: s.productName, url: ak?.url })),
    akakce: ak && !ak.error ? {
      name: ak.name,
      pageTitle: ak.pageTitle || ak.name,
      url: ak.url,
      discount: ak.discount,
      matchScore: ak.matchScore,
      sellerCount: ak.sellerCount,
    } : null,
    query,
    updatedAt: Date.now(),
  }
}

export function clearCache() { cache.clear() }
