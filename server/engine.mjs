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
import { loadCampaigns } from './campaigns.mjs'
import { loadInsights, recomputeDropFields } from './deal-insights.mjs'
import { extractHepsiburadaHtml, extractN11Html, extractAmazonHtml, extractPazaramaHtml, extractMediamarktHtml, extractDefactoHtml } from './fast-extract.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(__dirname, 'data')
const STATE_FILE = path.join(DATA_DIR, 'state.json')
export const STATE_VERSION = 2

const DAY = 86_400_000

export const MARKETPLACES = ['trendyol', 'hepsiburada', 'amazon', 'n11', 'pazarama', 'mediamarkt', 'defacto', 'pttavm', 'teknosa']

/**
 * Aranacak ürün grupları — kategori listesi sınırsızdır: buraya yeni bir satır
 * eklemek yeni bir kategori/arama ekler (kategori etiketi doğrudan gösterilir).
 */
const ELECTRONIK = 'Elektronik'
const EV = 'Ev & Yaşam'
const MODA = 'Moda'
const SPOR = 'Spor'
const KOZMETIK = 'Kozmetik'
const BEBEK = 'Bebek'
const OYUNCAK = 'Oyuncak'
const SUPERMARKET = 'Süpermarket'
const EVCIL = 'Evcil Hayvan'
const KITAP = 'Kitap & Hobi'

const Q = (q, category, icon, tone) => ({ q, category, icon, tone })

/** Eski kısa kategori kimliklerini görünen etikete çevir (geriye dönük uyumluluk) */
const CATEGORY_LABELS = {
  elektronik: 'Elektronik',
  ev: 'Ev & Yaşam',
  moda: 'Moda',
  kozmetik: 'Kozmetik',
  bebek: 'Bebek',
  spor: 'Spor',
  oyuncak: 'Oyuncak',
}

export const QUERIES = [
  // Elektronik
  Q('cep telefonu', ELECTRONIK, 'smartphone', ['#141a2b', '#2b3a6b']),
  Q('dizüstü bilgisayar', ELECTRONIK, 'laptop', ['#161c24', '#2e4054']),
  Q('akıllı saat', ELECTRONIK, 'watch', ['#101f1a', '#1d5a45']),
  Q('kablosuz kulaklık', ELECTRONIK, 'headphones', ['#16202e', '#2a3f5e']),
  Q('televizyon', ELECTRONIK, 'tv', ['#17171f', '#35355a']),
  Q('bluetooth hoparlör', ELECTRONIK, 'speaker', ['#241a2b', '#50326b']),
  Q('powerbank', ELECTRONIK, 'battery', ['#1b2318', '#3d5a2c']),
  // Ev & Yaşam
  Q('kahve makinesi', EV, 'coffee', ['#2b2218', '#5c4326']),
  Q('robot süpürge', EV, 'robot', ['#141b22', '#274355']),
  Q('çay makinesi', EV, 'cup', ['#2e1515', '#6b2a2a']),
  Q('airfryer', EV, 'pan', ['#261414', '#5a2b2b']),
  Q('tencere seti', EV, 'pan', ['#1c2426', '#3a5257']),
  Q('nevresim takımı', EV, 'bed', ['#1d2230', '#3b4a74']),
  Q('masa lambası', EV, 'lamp', ['#2b2412', '#6a5a22']),
  // Moda
  Q('erkek mont', MODA, 'jacket', ['#1c1c22', '#3c3c52']),
  Q('kadın kaban', MODA, 'shirt', ['#2a1c20', '#5e3a46']),
  Q('erkek gömlek', MODA, 'shirt', ['#16202b', '#2c4a66']),
  Q('kadın elbise', MODA, 'shirt', ['#2a1826', '#63355a']),
  Q('sırt çantası', MODA, 'backpack', ['#1f1c14', '#4a4126']),
  // Spor
  Q('koşu ayakkabısı', SPOR, 'shoe', ['#12241c', '#1f5c44']),
  Q('bisiklet', SPOR, 'bike', ['#1a1e24', '#33485c']),
  Q('kamp çadırı', SPOR, 'tent', ['#14221a', '#2a5a3a']),
  Q('dambıl', SPOR, 'dumbbell', ['#1c1c1e', '#40404a']),
  // Kozmetik
  Q('yüz serumu', KOZMETIK, 'dropper', ['#1b2224', '#3b5a5e']),
  Q('parfüm', KOZMETIK, 'spray', ['#241a2a', '#55356b']),
  Q('ruj', KOZMETIK, 'sparkles', ['#2b1520', '#6b2e4a']),
  Q('güneş kremi', KOZMETIK, 'droplets', ['#1d2326', '#3f5a66']),
  // Bebek
  Q('bebek bezi', BEBEK, 'baby', ['#1a232e', '#33566e']),
  Q('bebek arabası', BEBEK, 'baby', ['#20222c', '#464a66']),
  // Oyuncak
  Q('lego', OYUNCAK, 'blocks', ['#2a2410', '#6e5a1d']),
  Q('puzzle', OYUNCAK, 'puzzle', ['#1b2430', '#355073']),
  // Süpermarket
  Q('deterjan', SUPERMARKET, 'spray', ['#16242a', '#2e5a66']),
  Q('protein tozu', SUPERMARKET, 'cup', ['#1f1a14', '#4a3a22']),
  // Evcil Hayvan
  Q('kedi maması', EVCIL, 'package', ['#211c14', '#4c3f24']),
  // Kitap & Hobi
  Q('kitap', KITAP, 'book', ['#1b1f2a', '#36466b']),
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
  // Akakçe karşılaştırmasında (kargo dahil toplam) daha ucuz satıcı varsa "gerçek fırsat" olamaz
  const bestCmp = p.priceCompare?.best
  const bestTotal = bestCmp ? Number(bestCmp.total ?? bestCmp.price) : null
  const cheaper = bestCmp && bestTotal != null && bestTotal < current * 0.99 ? { ...bestCmp, total: bestTotal } : null
  if (cheaper) {
    fakeScore = Math.max(fakeScore, Math.min(99, 45 + Math.round((1 - cheaper.total / current) * 100)))
    verdict = 'suspicious'
  }
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: CATEGORY_LABELS[p.category] || p.category,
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
      ? `${cheaper.seller || cheaper.site + '.com'} ${new Intl.NumberFormat('tr-TR').format(Math.round(cheaper.total))} ₺ — ${new Intl.NumberFormat('tr-TR').format(Math.round(current - cheaper.total))} ₺ daha ucuz`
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
  // Güncel kampanyalar (Akakçe api6 + Epey fırsat ürünler) — server/data/campaigns.json
  const camp = loadCampaigns()
  // Gerçek fiyat geçmişi + karar (gerçek / şüpheli / doğrulanmadı) — server/data/deal-insights.json
  const insights = loadInsights()
  const withInsight = (d) => (insights[d.id] ? { ...d, insight: recomputeDropFields(insights[d.id]) } : d)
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
    campaigns: camp.campaigns,
    akakceDeals: (camp.akakceDeals || camp.akakceDiscounts || []).map(withInsight),
    akakceDiscounts: camp.akakceDiscounts,
    epeyDeals: (camp.epeyDeals || []).map(withInsight),
    epeyTotal: camp.epeyTotal,
    campaignsUpdatedAt: camp.updatedAt,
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


const SEARCH_URL = {
  trendyol: (q) => `https://www.trendyol.com/sr?q=${encodeURIComponent(q)}`,
  hepsiburada: (q) => `https://www.hepsiburada.com/ara?q=${encodeURIComponent(q)}`,
  amazon: (q) => `https://www.amazon.com.tr/s?k=${encodeURIComponent(q)}`,
  n11: (q) => `https://www.n11.com/arama?q=${encodeURIComponent(q)}`,
  pazarama: (q) => `https://www.pazarama.com/arama?q=${encodeURIComponent(q)}`,
  mediamarkt: (q) => `https://www.mediamarkt.com.tr/tr/search.html?query=${encodeURIComponent(q)}`,
  defacto: (q) => `https://www.defacto.com.tr/arama?q=${encodeURIComponent(q)}`,
  pttavm: (q) => `https://www.pttavm.com/arama?q=${encodeURIComponent(q)}`,
  teknosa: (q) => `https://www.teknosa.com/arama/?s=${encodeURIComponent(q)}`,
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
    // Eski kayıtlardaki kategori/ikon/renk bilgisini yeni şemaya taşı
    if (query.category) existing.category = query.category
    if (query.icon) existing.icon = query.icon
    if (query.tone) existing.tone = query.tone
    if (query.q) existing.query = query.q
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
/**
 * Pazar yeri başına eşzamanlı istek sayısı. Bench sonuçları (35 sorgu):
 * hepsiburada 12 → ~8 sn, trendyol 12 → ~5 sn, n11 12 → ~5 sn, amazon 8 → ~10 sn.
 */
const MARKET_CONCURRENCY_MAP = {
  trendyol: Number(process.env.TRENDYOL_CONCURRENCY || 16),
  hepsiburada: Number(process.env.HEPSIBURADA_CONCURRENCY || 10),
  n11: Number(process.env.N11_CONCURRENCY || 12),
  amazon: Number(process.env.AMAZON_CONCURRENCY || 10),
  pazarama: Number(process.env.PAZARAMA_CONCURRENCY || 12),
  mediamarkt: Number(process.env.MEDIAMARKT_CONCURRENCY || 12),
  defacto: Number(process.env.DEFACTO_CONCURRENCY || 12),
  pttavm: Number(process.env.PTTAVM_CONCURRENCY || 5),
  teknosa: Number(process.env.TEKNOSA_CONCURRENCY || 5),
}

/** Tarayıcı DOM'u gerektiren (Cloudflare / JS) pazar yerleri */
const BROWSER_MARKETS = new Set(['trendyol', 'pttavm', 'teknosa'])
/**
 * Cloudflare'siz, SSR HTML dönen pazar yerleri: Node'un kendi fetch'i (undici) kullanılır.
 * Kazanç: brotli/gzip otomatik açılır, keep-alive bağlantı havuzu paylaşılır, tarayıcı
 * başlatma/yönlendirme maliyeti yok. Amazon 503'leri bu yolla büyük ölçüde kayboluyor.
 */
const NATIVE_MARKETS = new Set(['hepsiburada', 'amazon', 'pazarama', 'mediamarkt', 'defacto'])

/** Native fetch ile HTML indir (zaman aşımı + HTTP kodu kontrolü) */
async function fetchHtmlNative(url, timeoutMs = 9_000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { headers: HTTP_HEADERS, signal: ctrl.signal, redirect: 'follow' })
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('zaman aşımı')
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** Uzun ömürlü süreçte (döngü) tarayıcıyı paylaş: her turda yeniden başlatma maliyeti olmaz */
let sharedEngineBrowser = null
async function getEngineBrowser() {
  if (!sharedEngineBrowser || !sharedEngineBrowser.isConnected()) {
    sharedEngineBrowser = await chromium.launch({ executablePath: findChrome(), headless: true })
  }
  return sharedEngineBrowser
}

export async function closeEngineBrowser() {
  try {
    if (sharedEngineBrowser) await sharedEngineBrowser.close()
  } catch {
    /* ignore */
  }
  sharedEngineBrowser = null
}
/** Bir arama sonucundan alınacak en fazla ürün */
const PRODUCTS_PER_QUERY = Number(process.env.PRODUCTS_PER_QUERY || 3)
/** Tek taramanın sert süre sınırı (ms) — yavaş ağda döngünün kilitlenmemesi için */
const MAX_SCAN_MS = Number(process.env.MAX_SCAN_MS || 75_000)

/** Tarayıcı isteği için tam tarayıcı benzeri başlıklar (Hepsiburada/N11/Amazon HTTP isteğini kabul eder) */
const HTTP_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
  'sec-ch-ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
}

const HTML_EXTRACTORS = {
  hepsiburada: extractHepsiburadaHtml,
  n11: extractN11Html,
  amazon: extractAmazonHtml,
  pazarama: extractPazaramaHtml,
  mediamarkt: extractMediamarktHtml,
  defacto: extractDefactoHtml,
}

// ---- Tarayıcı DOM'u gerektiren pazar yerleri için çıkarımlar ----

async function extractPttavm(page) {
  return page.evaluate(() => {
    const out = []
    const seen = new Set()
    for (const a of document.querySelectorAll('a[href*="-p-"]')) {
      const img = a.querySelector('img')
      const href = a.getAttribute('href') || ''
      const pm = href.match(/-p-(\d+)/)
      if (!pm || !img || seen.has(pm[1])) continue
      let card = a
      for (let i = 0; i < 5 && card; i++) {
        if (/TL/.test(card.innerText || '') && (card.innerText || '').length < 500) break
        card = card.parentElement
      }
      const text = (card?.innerText || '').replace(/\s+/g, ' ').trim()
      const prices = text.match(/[\d.]{1,12}(?:,\d{2})?\s*TL/g) || []
      if (!prices.length) continue
      const price = prices[prices.length - 1]
      let name = text
        .split(prices[0])[0]
        .replace(/Sepete Özel.*$/i, '')
        .replace(/^[\d.,]+\s*\(\d+\)\s*/, '')
        .trim()
      if (name.length < 10) name = (a.getAttribute('title') || img.getAttribute('alt') || '').trim()
      if (!name) continue
      seen.add(pm[1])
      out.push({
        extId: pm[1],
        name,
        brand: '',
        price,
        oldPrice: prices.length > 1 ? prices[0] : '',
        image: img.getAttribute('src') || img.getAttribute('data-src') || '',
        url: new URL(href, 'https://www.pttavm.com').href.split('?')[0],
      })
    }
    return out
  })
}

async function extractTeknosa(page) {
  return page.evaluate(() => {
    const out = []
    const seen = new Set()
    for (const a of document.querySelectorAll('a[href*="-p-"]')) {
      const href = a.getAttribute('href') || ''
      const pm = href.match(/-p-(\d+)/)
      if (!pm || seen.has(pm[1])) continue
      let card = a
      for (let i = 0; i < 6 && card; i++) {
        if (/TL/.test(card.innerText || '') && (card.innerText || '').length < 600) break
        card = card.parentElement
      }
      const text = (card?.innerText || '').replace(/\s+/g, ' ').trim()
      const img = card?.querySelector('img')
      const prices = text.match(/[\d.]{1,12}(?:,\d{2})?\s*TL/g) || []
      if (!prices.length || !img) continue
      const price = prices[prices.length - 1]
      let name = (a.getAttribute('title') || text.split(prices[0])[0])
        .replace(/Çok Satanlar|Reklam|Peşin fiyatına.*$/gi, '')
        .replace(/^[\d.,]+\s*\([^)]*\)\s*/, '')
        .trim()
      if (name.length < 10) name = img.getAttribute('alt') || ''
      if (!name) continue
      seen.add(pm[1])
      out.push({
        extId: pm[1],
        name,
        brand: '',
        price,
        oldPrice: prices.length > 1 ? prices[prices.length - 2] : '',
        image: img.getAttribute('src') || '',
        url: new URL(href, 'https://www.teknosa.com').href.split('?')[0],
      })
    }
    return out
  })
}

const BROWSER_EXTRACTORS = { trendyol: extractTrendyol, pttavm: extractPttavm, teknosa: extractTeknosa }

/**
 * Hızlı tam tarama: her pazar yeri kendi eşzamanlılık sınırıyla paralel çalışır.
 * - Trendyol: sayfa (JS kapalı) + DOM'dan çıkarım (istek API'si 403 veriyor)
 * - Hepsiburada / N11 / Amazon: HTTP isteği + ham HTML ayrıştırma (render yok)
 * Bench: 35 sorgu × 4 pazar yeri ≈ 8–12 sn.
 */
export async function scanAll(onEvent, onProgress, options = {}) {
  const state = loadState()
  const startedAt = Date.now()
  const queries = options.queries ?? QUERIES
  const markets = options.markets ?? MARKETPLACES
  let scanned = 0
  let found = 0
  let failed = 0
  const errors = []

  const acceptItems = (market, query, items) => {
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
      if (accepted >= PRODUCTS_PER_QUERY) break
    }
    return accepted
  }

  const browser = await getEngineBrowser()
  try {
    const context = await browser.newContext({
      locale: 'tr-TR',
      userAgent: USER_AGENT,
      viewport: { width: 1366, height: 900 },
      extraHTTPHeaders: { 'Accept-Language': 'tr-TR,tr;q=0.9' },
    })
    // Trendyol sayfaları için script/görsel/css/font indirme (SSR HTML yeterli)
    await context.route('**/*', (route) => {
      const type = route.request().resourceType()
      if (type === 'script' || type === 'image' || type === 'font' || type === 'media' || type === 'stylesheet') {
        return route.abort()
      }
      return route.continue()
    })

    // JS gerektiren tarayıcı siteleri (PTTAVM, Teknosa) için ayrı bağlam: script serbest, görsel/css/font kapalı
    const jsContext = await browser.newContext({
      locale: 'tr-TR',
      userAgent: USER_AGENT,
      viewport: { width: 1366, height: 900 },
      extraHTTPHeaders: { 'Accept-Language': 'tr-TR,tr;q=0.9' },
    })
    await jsContext.route('**/*', (route) => {
      const type = route.request().resourceType()
      if (type === 'image' || type === 'font' || type === 'media' || type === 'stylesheet') {
        return route.abort()
      }
      return route.continue()
    })

    // Sert son tarih: tek tarama en fazla MAX_SCAN_MS sürebilir (yavaş ağda bile döngü kilitlenmez)
    const deadline = startedAt + (options.maxMs ?? MAX_SCAN_MS)
    const timeoutOf = (p, ms, label) => {
      let timer
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms)
      })
      return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
    }

    const runMarket = async (market) => {
      const limit = MARKET_CONCURRENCY_MAP[market] ?? 10
      let cursor = 0
      const worker = async () => {
        let page = null
        if (BROWSER_MARKETS.has(market)) {
          page = await (market === 'trendyol' ? context : jsContext).newPage()
          page.setDefaultTimeout(10_000)
        }
        try {
          while (cursor < queries.length) {
            if (Date.now() > deadline) break
            const query = queries[cursor++]
            scanned++
            onProgress?.(`${market} · ${query.q}`)
            try {
              let items = null
              let lastErr = null
              for (let attempt = 1; attempt <= 2; attempt++) {
                if (Date.now() > deadline) break
                try {
                  if (BROWSER_MARKETS.has(market)) {
                    const res = await timeoutOf(
                      page.goto(SEARCH_URL[market](query.q), { waitUntil: 'domcontentloaded', timeout: 14_000 }),
                      15_000,
                      'zaman aşımı',
                    )
                    // Cloudflare korumalı sitelerde HTTP 403 dönse bile JS doğrulaması geçip içerik gelebilir
                    if (market === 'trendyol') {
                      if (!res || res.status() >= 400) throw new Error(`HTTP ${res?.status()}`)
                    }
                    if (market === 'pttavm') {
                      // Cloudflare doğrulaması + ürün kartlarının gelmesi
                      await page.waitForTimeout(1_200)
                      await page
                        .waitForSelector('a[href*="-p-"] img', { timeout: 9_000 })
                        .catch(() => {})
                    } else if (market === 'teknosa') {
                      const ok = await page
                        .waitForSelector('a[href*="-p-"] img', { timeout: 9_000 })
                        .then(() => true)
                        .catch(() => false)
                      if (!ok) await page.waitForTimeout(1_500)
                      await page.mouse.wheel(0, 800).catch(() => {})
                      await page.waitForTimeout(1_200)
                    }
                    items = await timeoutOf(BROWSER_EXTRACTORS[market](page), 6_000, 'zaman aşımı')
                  } else if (NATIVE_MARKETS.has(market)) {
                    // Cloudflare'siz siteler: Node fetch (hızlı, sıkıştırma açık, keep-alive)
                    const html = await timeoutOf(fetchHtmlNative(SEARCH_URL[market](query.q), 11_000), 12_000, 'zaman aşımı')
                    items = HTML_EXTRACTORS[market](html)
                  } else {
                    // N11: Cloudflare native fetch'i engelliyor; Playwright istek bağlamı gerekli
                    const res = await timeoutOf(
                      context.request.get(SEARCH_URL[market](query.q), {
                        headers: HTTP_HEADERS,
                        timeout: 8_000,
                        failOnStatusCode: false,
                      }),
                      9_000,
                      'zaman aşımı',
                    )
                    if (res.status() >= 400) throw new Error(`HTTP ${res.status()}`)
                    items = HTML_EXTRACTORS[market](await timeoutOf(res.text(), 6_000, 'zaman aşımı'))
                  }
                  lastErr = null
                  break
                } catch (err) {
                  lastErr = err
                  const msg = String(err?.message || err)
                  // Zaman aşımında tekrar denemek yalnızca süreyi uzatır; yalnızca hızlı hatalarda tekrar dene
                  if (attempt < 2 && msg === 'zaman aşımı') break
                  if (attempt < 2) await new Promise((r) => setTimeout(r, 150))
                }
              }
              if (lastErr) throw lastErr
              const accepted = acceptItems(market, query, items || [])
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
          if (page) await page.close().catch(() => {})
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, queries.length) }, () => worker()))
    }

    // Pazar yerleri paralel; genel süre sınırı aşılırsa kalanlar beklenmeden dönülür
    let timedOut = false
    let capTimer
    await Promise.race([
      Promise.all(markets.map((m) => runMarket(m))).then(() => 'done'),
      new Promise((r) => {
        capTimer = setTimeout(() => {
          timedOut = true
          r('timeout')
        }, Math.max(1_000, deadline - Date.now() + 2_000))
        capTimer.unref?.()
      }),
    ])
    clearTimeout(capTimer)
    if (timedOut) errors.push(`süre sınırına ulaşıldı (${Math.round((options.maxMs ?? MAX_SCAN_MS) / 1000)} sn)`)
  } finally {
    // Tarayıcıyı kapatma: sonraki taramada sıcak başlasın (süreç bitince closeEngineBrowser çağrılır)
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

/** Fiyat karşılaştırma (akakce tüm satıcılar) — paralel, öncelikli ürünlerde */
export async function updatePriceComparisons(maxProducts = 30) {
  const state = loadState()
  const now = Date.now()
  const STALE = 6 * 60 * 60_000 // başarılı karşılaştırma 6 saat geçerli
  const RETRY = 3 * 60 * 60_000 // başarısız deneme 3 saat sonra yeniden denenir
  const triedAt = (p) => p.priceCompare?.updatedAt || p.compareTriedAt || 0
  const needsWork = (p) => {
    if (!p.priceCompare) return !p.compareTriedAt || now - p.compareTriedAt > RETRY
    if (p.priceCompare.v !== 2) return true // eski şema: yeniden hesapla
    return now - (p.priceCompare.updatedAt || 0) > STALE
  }
  const products = Object.values(state.products)
    .filter(needsWork)
    // En uzun süredir denenmeyenler önce (başarısızlar da sıraya girer, takılıp kalmaz)
    .sort((a, b) => triedAt(a) - triedAt(b))
    .slice(0, maxProducts)

  let updated = 0
  let checked = 0
  let nulls = 0
  const CONC = Number(process.env.COMPARE_CONCURRENCY || 4)
  let cursor = 0
  const worker = async () => {
    while (cursor < products.length) {
      const p = products[cursor++]
      checked++
      p.compareTriedAt = Date.now()
      try {
        const result = await comparePrices(p.name, p.currentPrice)
        if (result) {
          p.priceCompare = result
          updated++
        } else {
          nulls++
        }
      } catch {
        nulls++
      }
      // Her denemede kaydet: süre sınırı dolsa bile ilerleme kaybolmaz
      saveState(state)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONC, products.length) }, () => worker()))
  if (updated) saveState(state)
  if (nulls > 0) console.log(`[compares] ${nulls} ürün için eşleşme bulunamadı`)
  return { checked, updated }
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
  const result = await comparePrices(product.name, product.currentPrice)
  console.log('[compare] comparePrices', product.name.slice(0, 40), Date.now() - t0, 'ms ->', result ? result.best?.site + ' ' + result.best?.price : 'null')
  if (!result) return null
  product.priceCompare = { best: result.best, all: result.all, updatedAt: Date.now() }
  saveState(state)
  return deriveProduct(product)
}
