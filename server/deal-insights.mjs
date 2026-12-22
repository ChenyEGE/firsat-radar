/**
 * Fırsat ürünleri için GERÇEK fiyat geçmişi + karar (gerçek / şüpheli / doğrulanmadı).
 *
 * Kaynaklar (reverse-api-engineer ile yakalanan uçlar):
 *  • Akakçe ürün sayfası (SSR HTML, düz fetch): `table.graph_table tbody tr`
 *      → [tarih (gg.aa.yyyy), en ucuz fiyat ("118.397,00 TL"), değişim, %]
 *  • Epey ürün sayfası (Cloudflare, gerçek tarayıcı oturumu): sayfa içi
 *      POST https://www.epey.com/kat/fg/  gövde: id=<resim id>&fiyat=<fiyat, 23495.00>
 *      → [["10.11.2025","35880.00",36], ...]  (tarih, fiyat, aralık-ay)
 *
 * Çıktı: server/data/deal-insights.json  →  { [dealKey]: { history, verdict, fakeScore, ... } }
 * buildSnapshot bu dosyayı akakceDeals / epeyDeals üzerine `insight` alanı olarak ekler.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { parse as parseHtml } from 'node-html-parser'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(__dirname, 'data')
const CAMPAIGNS_FILE = path.join(DATA_DIR, 'campaigns.json')
export const INSIGHTS_FILE = path.join(DATA_DIR, 'deal-insights.json')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const DAY = 86_400_000

// ---------- yardımcılar ----------

/** "118.397,00 TL" (TR) veya "23495.00" (Epey JSON) → sayı */
function toNum(text) {
  if (typeof text === 'number') return Number.isFinite(text) && text > 0 ? text : null
  let s = String(text || '').replace(/[^\d.,]/g, '')
  if (!s) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > lastDot) {
    // TR biçimi: 1.234,56
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (lastDot > lastComma) {
    const dots = (s.match(/\./g) || []).length
    const frac = s.length - lastDot - 1
    // 23495.00 → ondalık nokta; 1.499 veya 1.234.567 → binlik ayırıcı
    if (!(dots === 1 && frac <= 2)) s = s.replace(/\./g, '')
  }
  const n = Number.parseFloat(s)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** "21.12.2026" → UTC gün başı (ms) */
function parseTrDate(text) {
  const m = String(text || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (!m) return null
  const t = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  return Number.isFinite(t) ? t : null
}

/** [{t, price}] → aynı güne ait tekrar varsa sonuncuyu tut, artan sırala, 180 güne kırp */
export function normalizeHistory(points, now = Date.now()) {
  const byDay = new Map()
  for (const p of points || []) {
    if (!p || !Number.isFinite(p.t) || !Number.isFinite(p.price) || p.price <= 0) continue
    const day = Math.floor(p.t / DAY) * DAY
    byDay.set(day, p.price)
  }
  const arr = [...byDay.entries()].map(([t, price]) => ({ t, price })).sort((a, b) => a.t - b.t)
  return arr
}

/** Grafik için seyrelt: son 14 gün günlük, öncesi haftada/5 günde bir, en fazla ~40 nokta */
export function slimHistory(history, now = Date.now()) {
  if (history.length <= 40) return history
  const recentCut = now - 14 * DAY
  const recent = history.filter((p) => p.t >= recentCut)
  const old = history.filter((p) => p.t < recentCut)
  const maxOld = Math.max(0, 36 - recent.length)
  const step = Math.max(1, Math.ceil(old.length / Math.max(1, maxOld)))
  const slimOld = old.filter((_, i) => i % step === 0)
  return [...slimOld, ...recent]
}

// ---------- Akakçe: ürün sayfasından grafik tablosu ----------

/** Akakçe ürün HTML'inden { history, low90?, graph? } çıkarır */
export function parseAkakceProductHistory(html) {
  const root = parseHtml(String(html || ''))
  const rows = root.querySelectorAll('table.graph_table tbody tr')
  const raw = []
  for (const tr of rows) {
    const tds = tr.querySelectorAll('td')
    if (tds.length < 2) continue
    const t = parseTrDate(tds[0].textContent)
    const price = toNum(tds[1].textContent)
    if (t && price) raw.push({ t, price })
  }
  return normalizeHistory(raw)
}

async function fetchTextRetry(url, { timeoutMs = 15000, attempts = 5 } = {}) {
  let err = null
  for (let i = 0; i < attempts; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'tr-TR,tr;q=0.9',
          'User-Agent': UA,
        },
        signal: ctrl.signal,
      })
      if (res.status === 429) {
        // Akakçe hız sınırı: artan bekleme ile tekrar dene
        await new Promise((r) => setTimeout(r, 2500 + i * 1500))
        throw new Error('HTTP 429')
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (e) {
      err = e
      await new Promise((r) => setTimeout(r, 400 + i * 400))
    } finally {
      clearTimeout(timer)
    }
  }
  throw err
}

export async function fetchAkakceHistory(url, now = Date.now()) {
  const html = await fetchTextRetry(url)
  return normalizeHistory(parseAkakceProductHistory(html), now)
}

// ---------- Epey: sayfa içi /kat/fg/ isteği ----------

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

/**
 * Epey fiyat geçmişleri: tek tarayıcı sayfası açılır (ana sayfa → Fırsat Ürünler ile Cloudflare oturumu),
 * ardından her ürün için sayfa içi fetch ile /kat/fg/ çağrılır (her ürün ~0.4 sn).
 * items: [{ key, productId, price }]
 */
export async function fetchEpeyHistories(items, { concurrency = 3, now = Date.now(), onProgress } = {}) {
  const out = new Map()
  if (!items.length) return out
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--disable-blink-features=AutomationControlled'] })
  const ctx = await browser.newContext({
    locale: 'tr-TR',
    userAgent: UA,
    viewport: { width: 1366, height: 900 },
    extraHTTPHeaders: { 'Accept-Language': 'tr-TR,tr;q=0.9' },
  })
  await ctx.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
    } catch {
      /* ignore */
    }
  })
  const page = await ctx.newPage()
  try {
    await page.goto('https://www.epey.com/', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(900)
    const link = page.locator('a[href*="firsat-urunler"]').first()
    if ((await link.count()) > 0) await link.click({ noWaitAfter: true }).catch(() => {})
    else await page.goto('https://www.epey.com/firsat-urunler/', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForSelector('a.cell', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(500)

    let cursor = 0
    let done = 0
    const worker = async () => {
      while (cursor < items.length) {
        const it = items[cursor++]
        const fiyat = Number(it.price).toFixed(2)
        try {
          const res = await page.evaluate(
            async ({ id, fiyat }) => {
              for (let attempt = 0; attempt < 2; attempt++) {
                try {
                  const r = await fetch('https://www.epey.com/kat/fg/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
                    body: 'id=' + encodeURIComponent(id) + '&fiyat=' + encodeURIComponent(fiyat),
                  })
                  if (r.status === 200) return await r.json()
                } catch {
                  /* tekrar dene */
                }
                await new Promise((r) => setTimeout(r, 400))
              }
              return null
            },
            { id: it.productId, fiyat },
          )
          if (Array.isArray(res) && res.length > 0) {
            const pts = []
            for (const row of res) {
              if (!Array.isArray(row) || row.length < 2) continue
              const t = parseTrDate(row[0])
              const price = toNum(row[1])
              if (t && price) pts.push({ t, price })
            }
            const hist = normalizeHistory(pts, now)
            if (hist.length > 0) out.set(it.key, hist)
          }
        } catch {
          /* tek ürün atlanır */
        }
        done++
        if (onProgress && done % 25 === 0) onProgress(done, items.length)
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))
    return out
  } finally {
    await page.close().catch(() => {})
    await ctx.close().catch(() => {})
    await browser.close().catch(() => {})
  }
}

// ---------- Karar (gerçek / şüpheli / doğrulanmadı) ----------

function median(arr) {
  if (!arr.length) return 0
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Gerçek fiyat geçmişinden karar üretir (eski "şişirme riski" mantığının fırsat ürünleri sürümü):
 *  - şişirme riski (0-100): güncel fiyatın 90 gün dibine uzaklığı + son 20 gündeki zirvenin
 *    90 gün medyanına oranı.
 *  - 42 üzeri ya da güncel fiyat 90 gün dibinin %3 üzerindeyse → şüpheli
 *  - yeterli gerçek veri yoksa (en az 4 nokta ve 7 günlük aralık) → doğrulanmadı
 */
export function buildInsight(history, currentPrice, now = Date.now()) {
  const current = Number(currentPrice)
  // Yalnızca son 180 günün gerçek kayıtları (Epey 3 yıla kadar veri döndürebiliyor)
  const cutoff = Math.floor((now - 180 * DAY) / DAY) * DAY
  const pts = normalizeHistory(history, now).filter((p) => p.t >= cutoff)
  // Bugünkü fiyatı son nokta olarak ekle (kaynak sayfada henüz yoksa)
  if (current > 0) {
    const today = Math.floor(now / DAY) * DAY
    const last = pts[pts.length - 1]
    if (!last || last.t < today) pts.push({ t: today, price: current })
    else last.price = current
  }
  const prices = pts.map((p) => p.price)
  const spanDays = pts.length >= 2 ? Math.round((pts[pts.length - 1].t - pts[0].t) / DAY) : 0
  const evaluated = pts.length >= 4 && spanDays >= 7 && current > 0

  const lastAt = (days) => pts.filter((p) => p.t >= now - days * DAY).map((p) => p.price)
  const p90 = lastAt(90).length ? lastAt(90) : prices
  const p180 = prices
  const p30 = lastAt(30).length ? lastAt(30) : prices.slice(-7)
  const low90 = Math.min(...p90)
  const low180 = Math.min(...p180)
  const med90 = median(p90)
  const avg30 = p30.reduce((a, b) => a + b, 0) / p30.length
  const beforeToday = pts.filter((p) => p.t < Math.floor(now / DAY) * DAY)
  const peak20 = Math.max(...(beforeToday.slice(-12).map((p) => p.price) || [current]).concat([current]))
  const aboveLowPct = low90 > 0 ? Math.round(((current - low90) / low90) * 100) : 0

  const rawScore =
    Math.max(0, (current / low90 - 1) * 260) +
    Math.max(0, (peak20 / med90 - 1) * 130) +
    Math.max(0, (med90 > 0 ? (1 - current / Math.max(peak20 || current, current)) * 18 : 0))
  const fakeScore = Math.round(Math.min(100, Math.max(0, rawScore)))

  let verdict = 'unverified'
  if (evaluated) {
    verdict = fakeScore >= 42 || current > low90 * 1.03 ? 'suspicious' : 'real'
  }
  const hook =
    verdict === 'unverified'
      ? 'Karar için yeterli fiyat geçmişi yok'
      : verdict === 'real'
        ? 'Fiyat son 90 günün dibinde'
        : current > low90 * 1.03
          ? `Son 90 günde ${low90.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺'ye satıldı — şu an dibinde değil`
          : 'İndirim öncesi fiyat şişirilmiş görünüyor'
  const d = deriveDropFields(pts, current, now)
  return {
    verdict,
    fakeScore,
    hook,
    points: pts.length,
    spanDays,
    low90: Math.round(low90 * 100) / 100,
    low180: Math.round(low180 * 100) / 100,
    median90: Math.round(med90 * 100) / 100,
    avg30: Math.round(avg30 * 100) / 100,
    peak20: Math.round(peak20 * 100) / 100,
    aboveLowPct,
    ...d,
    history: slimHistory(pts, now).map((p) => [p.t, Math.round(p.price * 100) / 100]),
    updatedAt: now,
  }
}

/**
 * İndirim oranı + son düşüş zamanı (her iki kaynak için ortak):
 *  - dropPct: son 30 günün zirvesine göre güncel fiyatın indirimi ("%32 indirim")
 *  - droppedAt: fiyatın en son düştüğü gün (son indirimler listesi)
 *  - lastDropPct: o günkü düşüş yüzdesi
 */
function deriveDropFields(pts, current, now) {
  // Son 30 günün MEDYANI referans alınır (tek günlük veri hatası/asıri zirve indirimi şişirmesin)
  const last30 = pts.filter((p) => p.t >= now - 30 * DAY).map((p) => p.price)
  const med30 = median(last30.length ? last30 : [current])
  const peak30 = med30
  const dropPct = peak30 > current * 1.03 ? Math.min(95, Math.round((1 - current / peak30) * 100)) : 0
  let droppedAt = null
  let lastDropPct = 0
  for (let i = pts.length - 1; i > 0; i--) {
    if (pts[i].price < pts[i - 1].price * 0.99) {
      droppedAt = pts[i].t
      lastDropPct = Math.round((1 - pts[i].price / pts[i - 1].price) * 100)
      break
    }
  }
  return { peak30: Math.round(peak30 * 100) / 100, dropPct, droppedAt, lastDropPct }
}

/** Kayıtlı geçmişten indirim alanlarını yeniden hesapla (şema güncellemesi) */
export function recomputeDropFields(existing, now = Date.now()) {
  if (!existing || !Array.isArray(existing.history) || existing.history.length < 2) return existing
  const pts = normalizeHistory(
    existing.history.map(([t, price]) => ({ t, price })),
    now,
  )
  const current = Number(existing.price)
  if (!(current > 0)) return existing
  const today = Math.floor(now / DAY) * DAY
  const last = pts[pts.length - 1]
  if (!last || last.t < today) pts.push({ t: today, price: current })
  else last.price = current
  return { ...existing, ...deriveDropFields(pts, current, now) }
}

// ---------- depolama ----------

export function loadInsights() {
  try {
    const raw = fs.readFileSync(INSIGHTS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') return parsed
  } catch {
    /* yok */
  }
  return {}
}

export function saveInsights(map) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${INSIGHTS_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(map))
  fs.renameSync(tmp, INSIGHTS_FILE)
}

export function loadCampaignsData() {
  try {
    return JSON.parse(fs.readFileSync(CAMPAIGNS_FILE, 'utf8'))
  } catch {
    return { akakceDeals: [], epeyDeals: [] }
  }
}

/**
 * Fırsat ürünlerinden geçmişi/kararı eksik ya da eski olanları seçip günceller.
 *  - Akakçe: ürün sayfasındaki grafik tablosu (paralel düz fetch)
 *  - Epey: tek tarayıcı oturumunda sayfa içi /kat/fg/ (zaten taze olanlar atlanır)
 */
export async function updateDealInsights({ maxDeals = 60, refreshHours = 8, now = Date.now() } = {}) {
  const camp = loadCampaignsData()
  const map = loadInsights()
  const staleMs = refreshHours * 3600_000

  const akDeals = (camp.akakceDeals || []).map((d) => ({
    key: d.id,
    source: 'akakce',
    url: d.url,
    price: d.price,
    productId: d.code || '',
  }))
  const epDeals = (camp.epeyDeals || []).map((d) => ({
    key: d.id,
    source: 'epey',
    url: d.url,
    price: d.price,
    productId: d.image ? (String(d.image).match(/resim\.epey\.com\/(\d+)\//) || [])[1] || '' : '',
  }))

  // Önce Akakçe (az sayıda, ~151), sonra Epey — ikisi de en eski güncellenenden başlar
  const all = [...akDeals, ...epDeals]
  const needs = (d) => {
    const cur = map[d.key]
    if (!cur || !cur.updatedAt) return true
    if (cur.updatedAt < now - staleMs) return true
    // fiyat değiştiyse insight'ı tazele
    if (cur.price != null && d.price != null && Math.abs(cur.price - d.price) > 0.01) return true
    return false
  }
  const queue = all.filter((d) => (d.source === 'akakce' || d.productId) && d.url && needs(d)).sort((a, b) => {
    const ua = map[a.key]?.updatedAt || 0
    const ub = map[b.key]?.updatedAt || 0
    return ua - ub
  })

  const picked = queue.slice(0, maxDeals)
  const akPicked = picked.filter((d) => d.source === 'akakce')
  const epPicked = picked.filter((d) => d.source === 'epey')
  let updated = 0
  const errors = []

  // Akakçe: 4 paralel
  {
    let cursor = 0
    const worker = async () => {
      while (cursor < akPicked.length) {
        const d = akPicked[cursor++]
        try {
          const hist = await fetchAkakceHistory(d.url, now)
          if (hist.length > 0) {
            map[d.key] = { ...buildInsight(hist, d.price, now), price: d.price, source: 'akakce' }
            updated++
          }
        } catch (e) {
          errors.push(`akakce/${d.key}: ${String(e?.message || e).slice(0, 60)}`)
        }
        // Sayfalar arası kısa nefes: 429'a yakalanmamak için
        await new Promise((r) => setTimeout(r, 350))
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, Math.max(1, akPicked.length)) }, () => worker()))
  }

  // Epey: tek oturum, sayfa içi istekler
  if (epPicked.length > 0) {
    try {
      const histMap = await fetchEpeyHistories(epPicked, { concurrency: 3, now })
      for (const d of epPicked) {
        const hist = histMap.get(d.key)
        if (hist && hist.length > 0) {
          map[d.key] = { ...buildInsight(hist, d.price, now), price: d.price, source: 'epey' }
          updated++
        }
      }
    } catch (e) {
      errors.push(`epey: ${String(e?.message || e).slice(0, 80)}`)
    }
  }

  saveInsights(map)
  return { checked: picked.length, updated, remaining: Math.max(0, queue.length - updated), errors: errors.slice(0, 6) }
}
