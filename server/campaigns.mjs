/**
 * Güncel kampanya ve fırsat API'si — Akakçe + Epey (tersine mühendislik).
 *
 * reverse-api-engineer yöntemiyle (gerçek tarayıcı trafiğini dinleyip
 * yakalanan uç noktalar) iki siteden güncel kampanya/fırsat verisi çekilir:
 *
 * 1) AKAKÇE — genel JSON API (Cloudflare yok, düz fetch ile ~1 sn):
 *    • https://api6.akakce.com/campaign/active?v=v2
 *        → Ana sayfadaki "gündem" kampanya kutusunu besleyen uç nokta.
 *          result.components[].data[].campaigns[]: başlık, mağaza URL'si,
 *          tarih aralığı ("14 Aralık - 31 Aralık"), görseller, marka logosu,
 *          arka plan rengi, harici mi.
 *    • https://api6.akakce.com/home/lastDiscounts?v=v4
 *        → "Son Yakalanan İndirimler" listesi (ana sayfa HPL kutusu):
 *          ürün adı, marka, fiyat, düşüş oranı (dropRatio), satıcı sayısı,
 *          "2sa 49dk önce" / "8.871 TL kaçtı!" rozet etiketleri.
 *
 * 2) EPEY — /firsat-urunler/ sayfası Cloudflare arkasında:
 *    • Doğrudan istek 403 döner; ana sayfadan çıkan bağlantıya tıklanınca
 *      (aynı oturum + referer) sayfa açılır ve ürünler sunucu tarafında
 *      basılmış HTML olarak gelir: a.cell → .adi, .kategori_adi, .fiyat,
 *      .fiyatsayi ("6 site, 7 fiyat"), img.
 *    • Sayfalama: POST https://www.epey.com/kat/listele/
 *        form: kategori_id=115, cerez=<sayfadaki çerez>, limit=30, sayfa=N
 *        (sayfa içi fetch: oturum çerezleri + Origin/Referer doğal gelir).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { parse as parseHtml } from 'node-html-parser'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(__dirname, 'data')
export const CAMPAIGNS_FILE = path.join(DATA_DIR, 'campaigns.json')

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const AKAKCE_CAMPAIGNS_URL = 'https://api6.akakce.com/campaign/active?v=v2'
const AKAKCE_DISCOUNTS_URL = 'https://api6.akakce.com/home/lastDiscounts?v=v4'
const EPEY_HOME = 'https://www.epey.com/'
const EPEY_DEALS = 'https://www.epey.com/firsat-urunler/'
const EPEY_LIST_URL = 'https://www.epey.com/kat/listele/'
const EPEY_KATEGORI_ID = '115' // "Fırsat Ürünler" listesi

const MONTHS = {
  ocak: 0, şubat: 1, subat: 1, mart: 2, nisan: 3, mayıs: 4, mayis: 4,
  haziran: 5, temmuz: 6, ağustos: 7, agustos: 7, eylül: 8, eylul: 8,
  ekim: 9, kasım: 10, kasim: 10, aralık: 11, aralik: 11,
}

/** "14 Aralık - 31 Aralık" → { startAt, endAt } (yıl yoksa içinde bulunulan yıl; bitiş geçmişse sonraki yıl) */
export function parseDateRange(text, now = Date.now()) {
  if (!text) return { startAt: null, endAt: null }
  const parts = String(text).split(/\s*[-–—]\s*/)
  const parseOne = (s) => {
    const m = String(s).trim().toLowerCase().match(/(\d{1,2})\s+([a-zçğıöşü]+)/)
    if (!m) return null
    const month = MONTHS[m[2]]
    if (month == null) return null
    const year = new Date(now).getFullYear()
    const d = new Date(year, month, Number(m[1]), 23, 59, 59)
    return d.getTime()
  }
  const startAt = parts[0] ? parseOne(parts[0]) : null
  let endAt = parts[1] ? parseOne(parts[1]) : startAt
  // Aralık → Ocak geçişi: bitiş başlangıçtan küçükse bitiş sonraki yıla taşınır
  if (startAt && endAt && endAt < startAt - 24 * 3600_000) endAt = new Date(endAt).setFullYear(new Date(endAt).getFullYear() + 1)
  if (startAt) startAt && (startAt - (startAt % 1000))
  return { startAt: startAt ? new Date(startAt).setHours(0, 0, 0, 0) : null, endAt }
}

/** "</br>" etiketlerini temizler, boşlukları düzenler */
function cleanText(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "1.234,56 TL" / "272.9" → sayı */
function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const m = String(v || '').match(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)/)
  if (!m) return null
  let s = m[1]
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = Number.parseFloat(s)
  return Number.isFinite(n) ? n : null
}

/** /magaza/trendyol.html?p=... → slug "trendyol" */
function storeSlugFromUrl(url) {
  const m = String(url || '').match(/akakce\.com\/magaza\/([a-z0-9-]+)\.html/i)
  return m ? m[1] : ''
}

function slugToName(slug) {
  if (!slug) return ''
  return slug
    .split('-')
    .map((p) => p.charAt(0).toLocaleUpperCase('tr-TR') + p.slice(1))
    .join(' ')
}

async function fetchJson(url, { timeoutMs = 12000, headers = {}, attempts = 3 } = {}) {
  let lastErr = null
  for (let i = 1; i <= attempts; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'tr-TR,tr;q=0.9',
          'User-Agent': USER_AGENT,
          Origin: 'https://www.akakce.com',
          Referer: 'https://www.akakce.com/',
          ...headers,
        },
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      lastErr = new Error(`${err?.message || err}${err?.cause?.code ? ` (${err.cause.code})` : ''}`)
      if (i < attempts) await new Promise((r) => setTimeout(r, 600 * i))
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr
}

/**
 * Akakçe aktif kampanyalar (api6.akakce.com/campaign/active?v=v2).
 * Dönen liste: mağaza kampanyaları, kuponlar, "sepette ek indirim" duyuruları.
 */
export async function fetchAkakceCampaigns(now = Date.now()) {
  const json = await fetchJson(AKAKCE_CAMPAIGNS_URL)
  const out = []
  const seen = new Set()
  for (const comp of json?.result?.components || []) {
    for (const block of comp?.data || []) {
      const list = Array.isArray(block?.campaigns) ? block.campaigns : []
      for (const c of list) {
        if (!c || c.isActive === false || !c.title) continue
        const url = c.url || ''
        const storeSlug = storeSlugFromUrl(url)
        const title = cleanText(c.anchorTitle || c.title)
        const dateRange = cleanText(c.dateRangeText)
        const { startAt, endAt } = parseDateRange(dateRange, now)
        const id = `akakce:${c.vdCode || ''}:${title.slice(0, 40)}`
        if (seen.has(id)) continue
        seen.add(id)
        out.push({
          id,
          source: 'akakce',
          title,
          image: c.mobileImageUrl || c.desktopImageUrl || '',
          imageDesktop: c.desktopImageUrl || c.mobileImageUrl || '',
          vendorLogo: c.vendorImageUrl || '',
          storeSlug,
          storeName: slugToName(storeSlug),
          dateRange,
          startAt,
          endAt,
          url,
          external: Boolean(c.isExternalUrl),
          color: c.backgroundColor || '',
          vdCode: c.vdCode || null,
          section: cleanText(block?.title || ''),
        })
      }
    }
  }
  // Süresi dolmamışlar önce, bitişe göre yakın olan önce
  out.sort((a, b) => (a.endAt || 0) - (b.endAt || 0))
  return out
}

/**
 * Akakçe "Son Yakalanan İndirimler" (api6.akakce.com/home/lastDiscounts?v=v4).
 * Fiyatı son saatlerde düşen ürünler + düşüş oranı + "kaçtı" / "3sa önce" rozeti.
 */
export async function fetchAkakceLastDiscounts() {
  const json = await fetchJson(AKAKCE_DISCOUNTS_URL)
  const out = []
  for (const block of json?.result?.data || []) {
    for (const p of block?.productList || []) {
      if (!p || !p.name || !p.code) continue
      out.push({
        id: `akakce-discount:${p.code}`,
        code: String(p.code),
        name: cleanText(p.name),
        brand: p.make?.mkName || '',
        price: Number(p.price) || null,
        image: p.imageUrl || '',
        url: p.url || '',
        dropRatio: Number(p.dropRatio) || 0,
        sellerCount: Number(p.countOfPrices) || 0,
        badge: p.badge?.text || '',
        badgeTone: p.badge?.txtColor || '',
        hasSpotCampaign: Boolean(p.hasSpotCampaign),
        unitPrice: p.unitPrice || null,
        unit: p.unit || '',
      })
    }
  }
  return out
}

/** Epey fırsat ürünler sayfasının HTML'inden ürün kartlarını çıkarır */
export function parseEpeyCards(html) {
  const root = parseHtml(html)
  const out = []
  const seen = new Set()
  for (const a of root.querySelectorAll('a.cell')) {
    const href = a.getAttribute('href') || ''
    const name = cleanText(a.querySelector('.adi')?.textContent)
    const priceText = cleanText(a.querySelector('.fiyat')?.textContent)
    const price = toNumber(priceText)
    if (!name || !price || !href || seen.has(href)) continue
    seen.add(href)
    const sitesText = cleanText(a.querySelector('.fiyatsayi')?.textContent) // "6 site, 7 fiyat"
    const sm = sitesText.match(/(\d+)\s*site,\s*(\d+)\s*fiyat/i)
    const imgEl = a.querySelector('img')
    const idm = href.match(/\/([^/]+)\.html$/)
    out.push({
      id: `epey:${idm ? idm[1] : href.slice(-24)}`,
      source: 'epey',
      name,
      category: cleanText(a.querySelector('.kategori_adi')?.textContent),
      price,
      image: imgEl?.getAttribute('src') || imgEl?.getAttribute('data-src') || '',
      url: href,
      sellerCount: sm ? Number(sm[1]) : null,
      offerCount: sm ? Number(sm[2]) : null,
      sitesText,
    })
  }
  return out
}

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
 * Epey "Fırsat Ürünler" listesi (Cloudflare arkasında → gerçek tarayıcı).
 * 1. Ana sayfa açılır (çerez + referer oturumu).
 * 2. "Fırsat Ürünler" bağlantısına tıklanır (doğrudan goto 403 alır).
 * 3. İlk sayfa HTML'den, sonraki sayfalar POST /kat/listele/ ile çekilir.
 */
export async function fetchEpeyDeals({ pages = 3, browser = null } = {}) {
  const own = !browser
  const b = browser || (await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--disable-blink-features=AutomationControlled'] }))
  const ctx = await b.newContext({
    locale: 'tr-TR',
    userAgent: USER_AGENT,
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
  const items = []
  const seen = new Set()
  try {
    await page.goto(EPEY_HOME, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(1800)
    const link = page.locator('a[href*="firsat-urunler"]').first()
    if ((await link.count()) > 0) {
      await link.click({ noWaitAfter: true }).catch(() => {})
    } else {
      await page.goto(EPEY_DEALS, { waitUntil: 'domcontentloaded', timeout: 30000 })
    }
    await page.waitForSelector('a.cell .fiyat', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(800)
    const first = await page.content()
    for (const it of parseEpeyCards(first)) {
      if (!seen.has(it.url)) {
        seen.add(it.url)
        items.push(it)
      }
    }
    const cerez = (first.match(/cerez:'([^']+)'/) || [])[1] || ''
    for (let sayfa = 2; sayfa <= pages; sayfa++) {
      const res = await page.evaluate(
        async ({ url, kategori_id, cerez, sayfa }) => {
          const body = new URLSearchParams({ kategori_id, cerez, limit: '30', sayfa: String(sayfa) })
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
            body,
          })
          return { status: r.status, text: await r.text() }
        },
        { url: EPEY_LIST_URL, kategori_id: EPEY_KATEGORI_ID, cerez, sayfa },
      )
      if (res.status !== 200 || !res.text) break
      const more = parseEpeyCards(res.text)
      if (more.length === 0) break
      let added = 0
      for (const it of more) {
        if (!seen.has(it.url)) {
          seen.add(it.url)
          items.push(it)
          added++
        }
      }
      if (added === 0) break
      await page.waitForTimeout(600)
    }
    return { items, totalText: (first.match(/([\d.]+)\s*Arama Sonucu/) || [])[1] || '' }
  } finally {
    await page.close().catch(() => {})
    await ctx.close().catch(() => {})
    if (own) await b.close().catch(() => {})
  }
}

// ---------- depolama ----------

export function emptyCampaigns() {
  return { updatedAt: 0, campaigns: [], akakceDiscounts: [], epeyDeals: [], epeyTotal: 0, errors: [] }
}

export function loadCampaigns() {
  try {
    const raw = fs.readFileSync(CAMPAIGNS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.campaigns)) return { ...emptyCampaigns(), ...parsed }
  } catch {
    /* yok */
  }
  return emptyCampaigns()
}

export function saveCampaigns(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${CAMPAIGNS_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1))
  fs.renameSync(tmp, CAMPAIGNS_FILE)
}

/**
 * Üç kaynağı paralel çeker, hata toleranslıdır: biri düşerse diğerleri yine kaydedilir.
 * Akakçe uçları ~1 sn; Epey gerçek tarayıcıyla ~10-15 sn.
 */
export async function refreshCampaigns({ epeyPages = 3, includeEpey = true, now = Date.now() } = {}) {
  const prev = loadCampaigns()
  const errors = []
  const [campaignsRes, discountsRes, epeyRes] = await Promise.allSettled([
    fetchAkakceCampaigns(now),
    fetchAkakceLastDiscounts(),
    includeEpey ? fetchEpeyDeals({ pages: epeyPages }) : Promise.resolve(null),
  ])

  const next = { ...prev, updatedAt: now, errors }
  if (campaignsRes.status === 'fulfilled' && campaignsRes.value.length > 0) {
    next.campaigns = campaignsRes.value
  } else {
    const msg = campaignsRes.status === 'rejected' ? String(campaignsRes.reason?.message || campaignsRes.reason) : 'boş yanıt'
    errors.push(`akakce/kampanya: ${msg}`)
  }
  if (discountsRes.status === 'fulfilled' && discountsRes.value.length > 0) {
    next.akakceDiscounts = discountsRes.value
  } else {
    const msg = discountsRes.status === 'rejected' ? String(discountsRes.reason?.message || discountsRes.reason) : 'boş yanıt'
    errors.push(`akakce/son-indirimler: ${msg}`)
  }
  if (includeEpey) {
    if (epeyRes.status === 'fulfilled' && epeyRes.value && epeyRes.value.items.length > 0) {
      next.epeyDeals = epeyRes.value.items
      next.epeyTotal = Number(String(epeyRes.value.totalText || '').replace(/\./g, '')) || epeyRes.value.items.length
      next.epeyUpdatedAt = now
    } else {
      const msg = epeyRes.status === 'rejected' ? String(epeyRes.reason?.message || epeyRes.reason).slice(0, 120) : 'boş yanıt'
      errors.push(`epey: ${msg}`)
    }
  }
  next.errors = errors
  saveCampaigns(next)
  return next
}
