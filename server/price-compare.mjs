/**
 * Hızlı fiyat karşılaştırma: akakce.com & cimri.com
 * - Ürün adından arama yapar, ilk sonucun en düşük fiyatını alır
 * - Paralel istekler, agresif timeout, bellek önbelleği
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 saat
const cache = new Map()

function cacheKey(site, query) {
  return `${site}:${query.toLowerCase().replace(/\s+/g, ' ').slice(0, 80)}`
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
async function getBrowser() {
  if (!sharedBrowser || !sharedBrowser.isConnected()) {
    sharedBrowser = await chromium.launch({ executablePath: findChrome(), headless: true })
  }
  return sharedBrowser
}

async function withBrowser(fn) {
  const browser = await getBrowser()
  return fn(browser)
}

export async function closeSharedBrowser() {
  try {
    if (sharedBrowser) await sharedBrowser.close()
  } catch {
    /* ignore */
  }
  sharedBrowser = null
}

async function fetchAkakce(query) {
  const key = cacheKey('akakce', query)
  if (cache.has(key)) {
    const [val, ts] = cache.get(key)
    if (Date.now() - ts < CACHE_TTL_MS) return val
  }
  return withBrowser(async (browser) => {
    const ctx = await browser.newContext({ locale: 'tr-TR', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    try {
      await page.route('**/*', (route) => {
        const type = route.request().resourceType()
        if (type === 'image' || type === 'font' || type === 'media' || type === 'stylesheet') return route.abort()
        return route.continue()
      })
      await page.goto(`https://www.akakce.com/arama/?q=${encodeURIComponent(query)}`, { waitUntil: 'domcontentloaded', timeout: 15000 })
      await page.waitForTimeout(900)
      const result = await page.evaluate(() => {
        // Akakçe ürün linkleri: .../en-ucuz-...-fiyati,123456.html
        const anchors = [...document.querySelectorAll('a[href*="-fiyati,"]')]
        if (!anchors.length) return null
        const anchor = anchors[0]
        const absUrl = new URL(anchor.getAttribute('href') || '', 'https://www.akakce.com').href
        let name =
          (anchor.getAttribute('title') || anchor.innerText || anchor.querySelector('img')?.alt || '')
            .replace(/\s+/g, ' ')
            .trim()
        // Fiyat: linkten yukarı doğru, içinde "TL" geçen en yakın kapsayıcı
        let card = anchor
        for (let i = 0; i < 6 && card; i++) {
          const t = card.innerText || ''
          if (/TL/.test(t) && t.length > 15) break
          card = card.parentElement
        }
        const text = (card?.innerText || '').replace(/\s+/g, ' ')
        // "Kargo dahil en ucuz 7.366,75 TL" kalıbını tercih et, yoksa ilk TL fiyatı
        const cheapest = text.match(/en ucuz\s*(?:fiyat[ıi]?\s*)?([\d]{1,3}(?:\.[\d]{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*TL/i)
        const any = text.match(/([\d]{1,3}(?:\.[\d]{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*TL/i)
        const raw = cheapest?.[1] || any?.[1] || null
        const price = raw ? parseFloat(raw.replace(/\./g, '').replace(',', '.')) : null
        if (!name && card) {
          name = text.slice(0, 90)
        }
        return { price, name: name?.slice(0, 120), url: absUrl }
      })
      cache.set(key, [result, Date.now()])
      return result
    } finally { await ctx.close() }
  })
}

async function fetchCimri(query) {
  const key = cacheKey('cimri', query)
  if (cache.has(key)) {
    const [val, ts] = cache.get(key)
    if (Date.now() - ts < CACHE_TTL_MS) return val
  }
  return withBrowser(async (browser) => {
    const ctx = await browser.newContext({ locale: 'tr-TR', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    try {
      await page.route('**/*', (route) => {
        const type = route.request().resourceType()
        if (type === 'image' || type === 'font' || type === 'media' || type === 'stylesheet') return route.abort()
        return route.continue()
      })
      await page.goto(`https://www.cimri.com/arama?q=${encodeURIComponent(query)}`, { waitUntil: 'domcontentloaded', timeout: 8000 })
      await page.waitForTimeout(800)
      const result = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="product-card"]') ||
          document.querySelector('.product-card') ||
          [...document.querySelectorAll('a[href*="/fiyatlari/"]')].find(a => a.querySelector('img'))
        if (!card) return null
        const priceText = (card.innerText || '').match(/([\d]{1,3}(?:\.[\d]{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*TL/)
        const price = priceText ? parseFloat(priceText[1].replace(/\./g, '').replace(',', '.')) : null
        const link = card.querySelector('a[href*="/fiyatlari/"]')?.href || card.querySelector('a')?.href
        const name = card.querySelector('img')?.alt || card.querySelector('[class*="name"], [class*="title"], h3')?.innerText || ''
        return { price, name: name?.slice(0, 120), url: link }
      })
      cache.set(key, [result, Date.now()])
      return result
    } finally { await ctx.close() }
  })
}

/** İki siteyi paralelde sorgula; en düşük fiyatı döndür */
export async function comparePrices(productName) {
  const clean = productName
    .replace(/\(.*?\)/g, '')
    .replace(/\d+\s*(parça|adet|numara|beden)\s*\d*/gi, '')
    .replace(/\b\d{3,}\s*(tl|₺)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  const [akakce, cimri] = await Promise.allSettled([fetchAkakce(clean), fetchCimri(clean)])
  const results = []
  if (akakce.status === 'fulfilled' && akakce.value?.price) results.push({ site: 'akakce', price: akakce.value.price, url: akakce.value.url, name: akakce.value.name })
  if (cimri.status === 'fulfilled' && cimri.value?.price) results.push({ site: 'cimri', price: cimri.value.price, url: cimri.value.url, name: cimri.value.name })
  if (!results.length) return null
  const best = results.reduce((a, b) => a.price < b.price ? a : b)
  return { best, all: results }
}

export function clearCache() { cache.clear() }
