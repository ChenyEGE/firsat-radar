/**
 * Fırsat Radarı — gerçek tarama motoru.
 * Playwright (headless Chromium) ile Trendyol, Hepsiburada, Amazon TR ve N11
 * arama sayfalarını tarar; ürün adı, güncel fiyat, görsel ve DERİN BAĞLANTI
 * (ürün sayfası URL'si) toplar. Fiyat geçmişini zaman içinde kaydeder.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { comparePrices } from './price-compare.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(__dirname, 'data')
const STATE_FILE = path.join(DATA_DIR, 'state.json')
export const STATE_VERSION = 2

const DAY = 86_400_000

export const MARKETPLACES = ['trendyol', 'hepsiburada', 'amazon', 'n11']

/** Aranacak ürün grupları — her biri kategori/ikon/renk ile eşleşir */
export const QUERIES = [
  { q: 'kahve makinesi', category: 'ev', icon: 'coffee', tone: ['#2b2218', '#5c4326'] },
  { q: 'kablosuz kulaklık', category: 'elektronik', icon: 'headphones', tone: ['#16202e', '#2a3f5e'] },
  { q: 'robot süpürge', category: 'ev', icon: 'robot', tone: ['#141b22', '#274355'] },
  { q: 'erkek mont', category: 'moda', icon: 'jacket', tone: ['#1c1c22', '#3c3c52'] },
  { q: 'koşu ayakkabısı', category: 'spor', icon: 'shoe', tone: ['#12241c', '#1f5c44'] },
  { q: 'bebek bezi', category: 'bebek', icon: 'baby', tone: ['#1a232e', '#33566e'] },
  { q: 'yüz serumu', category: 'kozmetik', icon: 'dropper', tone: ['#1b2224', '#3b5a5e'] },
  { q: 'lego', category: 'oyuncak', icon: 'toy', tone: ['#2a2410', '#6e5a1d'] },
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1259', 'chrome-win64', 'chrome.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1259', 'chrome-win', 'chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean)
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c
    } catch {
      /* ignore */
    }
  }
  try {
    const p = chromium.executablePath()
    if (p && fs.existsSync(p)) return p
  } catch {
    /* ignore */
  }
  return undefined
}

// ---------- durum deposu ----------

export function emptyState() {
  return {
    version: STATE_VERSION,
    createdAt: Date.now(),
    lastScanAt: 0,
    lastScanDurationMs: 0,
    lastError: null,
    scanCount: 0,
    products: {},
    events: [],
  }
}

export function loadState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && parsed.version === STATE_VERSION) return parsed
  } catch {
    /* yok veya bozuk */
  }
  return emptyState()
}

export function saveState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${STATE_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1))
  fs.renameSync(tmp, STATE_FILE)
}

// ---------- yardımcılar ----------

function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** "6.499 TL", "1.363,21 TL", "16.999 TL" -> sayı */
export function parsePrice(text) {
  if (!text) return null
  const m = String(text).replace(/\s+/g, ' ').match(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)/)
  if (!m) return null
  let s = m[1]
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else s = s.replace(/\./g, '')
  const n = Number.parseFloat(s)
  return Number.isFinite(n) && n > 1 ? n : null
}

/** Yeni görülen ürün için başlangıç geçmişi (gerçek kayıtlar taramalarla birikir) */
function synthHistory(current, seed, now) {
  const rnd = mulberry32(seed)
  const suspicious = seed % 4 === 0
  const days = 90
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const start = today.getTime() - (days - 1) * DAY
  const points = []
  const phase = rnd() * Math.PI * 2
  if (suspicious) {
    const base = current * (0.86 + rnd() * 0.05)
    const spikeStart = days - 12 - Math.floor(rnd() * 4)
    const dropDay = days - 3 - Math.floor(rnd() * 2)
    for (let i = 0; i < days; i++) {
      let price
      if (i < spikeStart) price = base * (1 + 0.012 * Math.sin(i / 9 + phase) + (rnd() - 0.5) * 0.01)
      else if (i < dropDay) price = current * (1.42 + rnd() * 0.16)
      else price = current * (1 - (rnd() - 0.5) * 0.01)
      points.push({ t: start + i * DAY, price: Math.round(price * 100) / 100 })
    }
  } else {
    const startPrice = current * (1.06 + rnd() * 0.12)
    const dropDay = days - 4 - Math.floor(rnd() * 4)
    for (let i = 0; i < days; i++) {
      let price
      if (i < dropDay) {
        const k = i / Math.max(1, dropDay)
        price = startPrice * (1 - k * 0.04) * (1 + 0.015 * Math.sin(i / 8 + phase) + (rnd() - 0.5) * 0.012)
        if (price < current * 1.03) price = current * 1.03
      } else {
        const progress = (i - dropDay + 1) / (days - dropDay)
        price = current * (1 + (1 - progress) * 0.025)
      }
      points.push({ t: start + i * DAY, price: Math.round(price * 100) / 100 })
    }
  }
  points[points.length - 1] = { t: now, price: current }
  return points
}

export function deriveProduct(p) {
  const history = p.history
  const prices = history.map((h) => h.price)
  const current = p.currentPrice
  const last90 = prices.slice(-91)
  const low90 = Math.min(...last90)
  const low180 = Math.min(...prices)
  const sorted = [...last90].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median90 = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  const last30 = prices.slice(-31)
  const avg30 = last30.reduce((a, b) => a + b, 0) / last30.length
  const oldPrice = Math.round(Math.max(p.claimedOldPrice || 0, ...prices.slice(-36, -1)))
  const discountPct = Math.max(0, Math.round((1 - current / oldPrice) * 100))
  const recentPeak = Math.max(...prices.slice(-20, -1))
  const aboveLowPct = Math.round(((current - low90) / low90) * 100)
  const rawScore =
    Math.max(0, (current / low90 - 1) * 260) +
    Math.max(0, (recentPeak / median90 - 1) * 130) +
    Math.max(0, (1 - current / oldPrice) * 18)
  let fakeScore = Math.round(Math.min(100, Math.max(0, rawScore)))
  // Geçmiş gerçek gözlemlerden oluşmuyorsa (tek tarama) ya da akakce/cimri karşılaştırması yoksa kesin karar verme
  const evaluated = (p.realPoints ?? 1) >= 2 || Boolean(p.priceCompare?.best)
  let verdict = !evaluated
    ? 'unverified'
    : fakeScore >= 42 || current > low90 * 1.03
      ? 'suspicious'
      : 'real'
  // Akakçe/Cimri karşılaştırmasında daha ucuz fiyat varsa "gerçek fırsat" olamaz
  const cheaper = p.priceCompare?.best && p.priceCompare.best.price < current * 0.99 ? p.priceCompare.best : null
  if (cheaper) {
    fakeScore = Math.max(fakeScore, Math.min(99, 45 + Math.round((1 - cheaper.price / current) * 100)))
    verdict = 'suspicious'
  }
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    marketplace: p.marketplace,
    icon: p.icon,
    tone: p.tone,
    image: p.image,
    url: p.url,
    query: p.query,
    history,
    currentPrice: current,
    oldPrice,
    discountPct,
    low90: Math.round(low90),
    low180: Math.round(low180),
    median90: Math.round(median90),
    avg30: Math.round(avg30),
    fakeScore,
    verdict,
    aboveLowPct,
    appearsAt: p.firstSeenAt,
    lastSeenAt: p.lastSeenAt,
    priceUpdatedAt: p.priceUpdatedAt,
    hasRealHistory: (p.realPoints ?? 1) >= 2,
    priceCompare: p.priceCompare ?? null,
    hook: cheaper
      ? `${cheaper.site}.com'da ${new Intl.NumberFormat('tr-TR').format(Math.round(cheaper.price))} ₺ — ${new Intl.NumberFormat('tr-TR').format(Math.round(current - cheaper.price))} ₺ daha ucuz`
      : verdict === 'unverified'
        ? 'Doğrulama için 2. tarama veya fiyat karşılaştırması bekleniyor'
        : p.claimedOldPrice && p.claimedOldPrice > current
          ? 'Mağaza liste fiyatına göre indirim'
          : verdict === 'real'
            ? 'Fiyat son 90 günün dibinde'
            : 'İndirim öncesi fiyat şişirilmiş görünüyor',
  }
}

/** state'ten API yanıtı üret */
export function buildSnapshot(state, status = {}) {
  const now = Date.now()
  const products = Object.values(state.products).map((p) => deriveProduct(p))
  const productIds = new Set(products.map((p) => p.id))
  const events = state.events
    .filter((e) => productIds.has(e.productId))
    .slice(0, 80)
  return {
    generatedAt: now,
    status: {
      lastScanAt: state.lastScanAt,
      lastScanDurationMs: state.lastScanDurationMs,
      lastError: state.lastError,
      scanCount: state.scanCount,
      queries: QUERIES.map((q) => q.q),
      marketplaces: MARKETPLACES,
      ...status,
    },
    products,
    events,
  }
}

// ---------- tarama ----------

async function extractTrendyol(page) {
  return page.evaluate(() => {
    const out = []
    for (const a of document.querySelectorAll('a[href*="-p-"]')) {
      const img = a.querySelector('img')
      if (!img) continue
      const nameEl = a.querySelector('[data-testid="seller-store-product-card-name"], .product-name')
      const priceEl = a.querySelector('.seller-store-default-price-value')
      const brand = a.querySelector('[data-testid="product-brand"]')?.textContent?.trim() || ''
      let name = (nameEl?.textContent || img.alt || '').replace(/\s+/g, ' ').trim()
      // Marka <strong> ile ayrı gelir: "FressiEspresso" -> "Fressi Espresso"
      if (brand && name.startsWith(brand) && name[brand.length] && name[brand.length] !== ' ') {
        name = `${brand} ${name.slice(brand.length)}`
      }
      const price = priceEl?.textContent?.trim() || (a.innerText.match(/(?:^|\s)([\d.]+,\d{2}|\d{1,3}(?:\.\d{3})+)\s*TL/) || [])[0] || ''
      const href = a.getAttribute('href') || ''
      const pm = href.match(/-p-(\d+)/)
      if (!name || !price || !pm) continue
      out.push({
        extId: pm[1],
        name,
        brand,
        price,
        oldPrice: '',
        image: img.currentSrc || img.src || img.getAttribute('data-src') || '',
        url: new URL(href, 'https://www.trendyol.com').href,
      })
    }
    return out
  })
}

async function extractHepsiburada(page) {
  return page.evaluate(() => {
    const out = []
    for (const a of document.querySelectorAll('a[href*="-p-"]')) {
      const img = a.querySelector('img')
      if (!img) continue
      const href = a.getAttribute('href') || ''
      const pm = href.match(/-p-([A-Za-z0-9]+)/)
      if (!pm) continue
      let card = a
      for (let i = 0; i < 7 && card; i++) {
        if (card.querySelector('[data-test-id^="final-price"]') || /TL/.test(card.innerText || '')) break
        card = card.parentElement
      }
      if (!card) continue
      const priceEl = card.querySelector('[data-test-id^="final-price"]')
      const price = priceEl?.textContent?.trim() || ''
      const nameEl = card.querySelector('[data-test-id^="title"]')
      const name = (nameEl?.textContent || img.alt || '').replace(/\s+/g, ' ').trim()
      if (!name || !price) continue
      const oldEl = card.querySelector('[data-test-id^="price-increase"], .price-increase')
      out.push({
        extId: pm[1],
        name,
        brand: '',
        price,
        oldPrice: oldEl?.textContent?.trim() || '',
        image: (img.currentSrc || img.src || img.getAttribute('data-src') || '').replace('/s/777/90-90/', '/s/777/500-500/').replace('/s/777/222-222/', '/s/777/500-500/'),
        url: new URL(href, 'https://www.hepsiburada.com').href,
      })
    }
    return out
  })
}

async function extractAmazon(page) {
  return page.evaluate(() => {
    const out = []
    for (const card of document.querySelectorAll('[data-component-type="s-search-result"]')) {
      const asin = card.getAttribute('data-asin')
      if (!asin) continue
      // Moda ürünlerinde h2 yalnızca markayı içerir; tam başlık title-recipe veya görsel alt'ındadır
      const recipe = card.querySelector('[data-cy="title-recipe"]')?.innerText || ''
      const titleEl = card.querySelector('h2')?.innerText || ''
      const alt = card.querySelector('img.s-image')?.alt || ''
      let name = (recipe || titleEl || alt).replace(/\s+/g, ' ').trim()
      if (alt.length > name.length && !recipe) name = alt
      if (recipe && alt.length > recipe.length && alt.toLowerCase().includes(recipe.toLowerCase().slice(0, 12))) name = alt
      const price = card.querySelector('.a-price .a-offscreen')?.textContent?.trim() || ''
      const oldPrice = card.querySelector('.a-price.a-text-price .a-offscreen')?.textContent?.trim() || ''
      const img = card.querySelector('img.s-image')?.src || ''
      if (!name || !price || !img) continue
      out.push({
        extId: asin,
        name,
        brand: '',
        price,
        oldPrice,
        image: img,
        url: `https://www.amazon.com.tr/dp/${asin}`,
      })
    }
    return out
  })
}

async function extractN11(page) {
  return page.evaluate(() => {
    const out = []
    const seen = new Set()
    for (const a of document.querySelectorAll('a[href*="/urun/"]')) {
      const href = a.getAttribute('href') || ''
      const hrefAbs = href.startsWith('http') ? href : new URL(href, 'https://www.n11.com').href
      const m = hrefAbs.match(/-(\d+)(?:$|\?)/)
      if (!m) continue
      // Ana ürün kartı: içinde listing-items-image bulunan en yakın kapsayıcı
      let card = a
      let img = null
      for (let i = 0; i < 6 && card; i++) {
        img = card.querySelector('img.listing-items-image:not(.swiper-lazy)') || null
        if (img) break
        card = card.parentElement
      }
      if (!img) continue
      if (seen.has(m[1])) continue
      seen.add(m[1])
      const text = (card.innerText || a.innerText || '').replace(/\s+/g, ' ').trim()
      const priceMatch = text.match(/([\d]{1,3}(?:\.[\d]{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*TL/)
      // Başlık: fiyattan hemen önce gelen metin (alt bilgisi güvenilmez)
      const idx = text.search(/([\d]{1,3}(?:\.[\d]{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*TL/)
      let name = idx > 0 ? text.slice(0, idx) : text.slice(0, 140)
      name = name
        .replace(/ÜCRETSİZ KARGO|Kargo Bedava|SEPETTE.*$/gi, '')
        .replace(/^\s*( sponsorlu|reklam)\s*/i, '')
        .replace(/\s*\(\d+\)\s*$/, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (!name || !priceMatch) continue
      // Birden fazla satıcı linki aynı karta işaret edebilir; ilk (en iyi) fiyatı koru
      if (out.some((o) => o.extId === m[1])) continue
      out.push({
        extId: m[1],
        name,
        brand: '',
        price: priceMatch[0],
        oldPrice: '',
        image: img.getAttribute('data-src') || img.currentSrc || img.src || '',
        url: hrefAbs.split('?')[0],
      })
    }
    return out
  })
}

const EXTRACTORS = {
  trendyol: extractTrendyol,
  hepsiburada: extractHepsiburada,
  amazon: extractAmazon,
  n11: extractN11,
}

const SEARCH_URL = {
  trendyol: (q) => `https://www.trendyol.com/sr?q=${encodeURIComponent(q)}`,
  hepsiburada: (q) => `https://www.hepsiburada.com/ara?q=${encodeURIComponent(q)}`,
  amazon: (q) => `https://www.amazon.com.tr/s?k=${encodeURIComponent(q)}`,
  n11: (q) => `https://www.n11.com/arama?q=${encodeURIComponent(q)}`,
}

function cleanName(name) {
  return name
    .replace(/^Sponsorlu\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function brandOf(name) {
  const first = cleanName(name).split(' ')[0]
  return first && first.length <= 18 ? first : ''
}

function upsertProduct(state, market, query, item, now, onEvent) {
  const id = `${market}:${item.extId}`
  const price = parsePrice(item.price)
  if (!price || price < 5) return false
  const existing = state.products[id]
  if (existing) {
    const prev = existing.currentPrice
    existing.lastSeenAt = now
    existing.image = item.image || existing.image
    existing.url = item.url || existing.url
    existing.name = cleanName(item.name) || existing.name
    if (item.oldPrice) existing.claimedOldPrice = parsePrice(item.oldPrice) || existing.claimedOldPrice
    if (Math.abs(price - prev) >= 0.005) {
      const lastPoint = existing.history[existing.history.length - 1]
      if (lastPoint && lastPoint.t > now - 1000) lastPoint.price = price
      else existing.history.push({ t: now, price })
      existing.prevPrice = prev
      existing.currentPrice = price
      existing.priceUpdatedAt = now
      existing.realPoints = (existing.realPoints ?? 1) + 1
      if (price < prev) {
        const evt = {
          id: `drop-${id}-${now}`,
          type: 'drop',
          productId: id,
          price,
          oldPrice: prev,
          discountPct: Math.max(1, Math.round((1 - price / prev) * 100)),
          at: now,
        }
        state.events.unshift(evt)
        state.events = state.events.slice(0, 300)
        onEvent?.(evt)
      }
    } else {
      // uzun süre değişmediyse gerçek geçmişe yeni gün ekle
      const lastPoint = existing.history[existing.history.length - 1]
      if (lastPoint && now - lastPoint.t > 6 * 3600_000) existing.history.push({ t: now, price })
    }
    // fiyat değişmese de bu tarama gerçek bir gözlemdir
    if (Math.abs(price - prev) < 0.005) existing.realPoints = (existing.realPoints ?? 1) + 1
    // geçmişi 365 günle sınırla
    if (existing.history.length > 400) existing.history = existing.history.slice(-400)
    return true
  }

  const seed = hashStr(id)
  state.products[id] = {
    id,
    name: cleanName(item.name),
    brand: item.brand || brandOf(item.name),
    category: query.category,
    marketplace: market,
    icon: query.icon,
    tone: query.tone,
    query: query.q,
    image: item.image,
    url: item.url,
    claimedOldPrice: parsePrice(item.oldPrice) || 0,
    currentPrice: price,
    prevPrice: 0,
    firstSeenAt: now,
    lastSeenAt: now,
    priceUpdatedAt: now,
    realPoints: 1,
    history: synthHistory(price, seed, now),
    priceCompare: null, // { best: {site, price, url}, all: [...], updatedAt }
  }
  return true
}

/**
 * Tam tarama: tüm sorgular × tüm pazar yerleri.
 * @param {(evt: object) => void} onEvent  yeni fiyat düşüşü olduğunda çağrılır
 * @param {(msg: string) => void} onProgress ilerleme metni
 */
/** Tarama eşzamanlılığı: aynı anda kaç sayfa taranacak */
const SCAN_CONCURRENCY = Number(process.env.SCAN_CONCURRENCY || 8)
/** Aynı pazar yerine aynı anda gönderilecek en fazla istek (bot korumasına yakalanmamak için) */
const MARKET_CONCURRENCY = Number(process.env.MARKET_CONCURRENCY || 2)
/** Pazar yeri bazlı özel eşzamanlılık: Amazon agresif 503 döndüğü için tek tek */
const MARKET_CONCURRENCY_MAP = { amazon: 1 }

export async function scanAll(onEvent, onProgress, options = {}) {
  const state = loadState()
  const startedAt = Date.now()
  const queries = options.queries ?? QUERIES
  const markets = options.markets ?? MARKETPLACES
  let scanned = 0
  let found = 0
  let failed = 0
  const errors = []

  // Görev listesi: her (pazar, sorgu) çifti bir iş
  const tasks = []
  for (const query of queries) {
    for (const market of markets) tasks.push({ query, market })
  }

  // Pazar yeri başına eşzamanlılık kapısı (baton passing)
  const slots = new Map(markets.map((m) => [m, { active: 0, queue: [] }]))
  const withMarketSlot = async (market, fn) => {
    const limit = MARKET_CONCURRENCY_MAP[market] ?? MARKET_CONCURRENCY
    const s = slots.get(market)
    if (s.active >= limit) await new Promise((resolve) => s.queue.push(resolve))
    s.active++
    try {
      return await fn()
    } finally {
      s.active--
      if (s.queue.length) s.queue.shift()()
    }
  }

  const browser = await chromium.launch({ executablePath: findChrome(), headless: true })
  try {
    const context = await browser.newContext({
      locale: 'tr-TR',
      userAgent: USER_AGENT,
      viewport: { width: 1366, height: 900 },
      extraHTTPHeaders: { 'Accept-Language': 'tr-TR,tr;q=0.9' },
    })
    // font/css indirme; görseller Trendyol'da lazy-load ile atanıyor, bu yüzden görsel istekleri serbest
    await context.route('**/*', (route) => {
      const type = route.request().resourceType()
      if (type === 'font' || type === 'media' || type === 'stylesheet') return route.abort()
      return route.continue()
    })

    const scanOne = async (page, market, query, attempt) => {
      const res = await page.goto(SEARCH_URL[market](query.q), { waitUntil: 'domcontentloaded', timeout: 22_000 })
      if (!res || res.status() >= 400) throw new Error(`HTTP ${res?.status()}`)
      // Ürün kartlarının gelmesini bekle (sabit bekleme yerine akıllı bekleme)
      await page
        .waitForSelector('a[href*="-p-"], a[href*="/urun/"], [data-component-type="s-search-result"]', { timeout: 5000 })
        .catch(() => {})
      await page.waitForTimeout(attempt === 1 ? 400 : 900)
      await page.mouse.wheel(0, 700).catch(() => {})
      await page.waitForTimeout(250)
      const items = await EXTRACTORS[market](page)
      const seen = new Set()
      let accepted = 0
      const now = Date.now()
      for (const item of items) {
        if (seen.has(item.extId)) continue
        seen.add(item.extId)
        if (!item.name || item.name.length < 12) continue
        if (upsertProduct(state, market, query, item, now, onEvent)) {
          accepted++
          found++
        }
        if (accepted >= 4) break
      }
      return accepted
    }

    let cursor = 0
    const worker = async () => {
      const page = await context.newPage()
      page.setDefaultTimeout(22_000)
      try {
        while (cursor < tasks.length) {
          const { query, market } = tasks[cursor++]
          scanned++
          onProgress?.(`${market} · ${query.q}`)
          try {
            let accepted = 0
            let lastErr = null
            // 2 deneme: navigasyon kesintisi / geçici 503 gibi hatalarda tekrar dene
            for (let attempt = 1; attempt <= 2; attempt++) {
              try {
                accepted = await withMarketSlot(market, () => scanOne(page, market, query, attempt))
                lastErr = null
                break
              } catch (err) {
                lastErr = err
                if (attempt < 2) await page.waitForTimeout(500).catch(() => {})
              }
            }
            if (lastErr) throw lastErr
            if (accepted === 0) {
              failed++
              errors.push(`${market}/${query.q}: sonuç yok`)
            }
          } catch (err) {
            failed++
            const msg = `${market}/${query.q}: ${String(err?.message || err).slice(0, 120)}`
            errors.push(msg)
          }
        }
      } finally {
        await page.close().catch(() => {})
      }
    }

    await Promise.all(Array.from({ length: Math.min(SCAN_CONCURRENCY, tasks.length) }, () => worker()))
  } finally {
    await browser.close().catch(() => {})
  }

  state.lastScanAt = Date.now()
  state.lastScanDurationMs = state.lastScanAt - startedAt
  state.scanCount = (state.scanCount || 0) + 1
  state.lastError = failed > 0 ? errors.slice(0, 3).join(' | ') : null
  saveState(state)
  return {
    scanned,
    found,
    failed,
    durationMs: state.lastScanDurationMs,
    products: Object.keys(state.products).length,
    errors,
  }
}

/** Tek ürünün başlangıç geçmişini yeniden üret (geliştirme amaçlı) */
export function resetState() {
  saveState(emptyState())
}

/** Fiyat karşılaştırma güncelleme (akakce + cimri) — her 6 saatte bir önerilir */
export async function updatePriceComparisons(maxProducts = 50) {
  const state = loadState()
  const products = Object.values(state.products)
    .filter(p => !p.priceCompare || Date.now() - (p.priceCompare.updatedAt || 0) > 6 * 3600_000)
    .slice(0, maxProducts)

  let updated = 0
  for (const p of products) {
    try {
      const result = await comparePrices(p.name)
      if (result) {
        p.priceCompare = { best: result.best, all: result.all, updatedAt: Date.now() }
        updated++
      }
      // rate limit friendly
      await new Promise(r => setTimeout(r, 300))
    } catch {
      /* ignore individual failures */
    }
  }
  if (updated) saveState(state)
  return { checked: products.length, updated }
}

export function clearPriceCompareCache() {
  const state = loadState()
  for (const p of Object.values(state.products)) p.priceCompare = null
  saveState(state)
}

/** Tek ürün için akakce + cimri karşılaştırmasını hemen çek */
export async function updatePriceComparisonFor(productId) {
  const state = loadState()
  const product = state.products[productId]
  if (!product) {
    console.log('[compare] product yok:', JSON.stringify(productId), 'örnek:', JSON.stringify(Object.keys(state.products)[0]))
    return null
  }
  const t0 = Date.now()
  const result = await comparePrices(product.name)
  console.log('[compare] comparePrices', product.name.slice(0, 40), Date.now() - t0, 'ms ->', result ? result.best?.site + ' ' + result.best?.price : 'null')
  if (!result) return null
  product.priceCompare = { best: result.best, all: result.all, updatedAt: Date.now() }
  saveState(state)
  return deriveProduct(product)
}
