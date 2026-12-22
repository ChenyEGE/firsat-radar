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

/** Akakçe ürün URL'sindeki kategori bölümü: "/ekran-karti/en-ucuz-..." → "Ekran Kartı" */
const SLUG_LABELS = {
  'cep-telefonu': 'Cep Telefonu', 'ekran-karti': 'Ekran Kartı', 'bluetooth-kulaklik': 'Bluetooth Kulaklık',
  'lego-parcali-bloklar': 'LEGO', 'robot-supurge': 'Robot Süpürge', 'filtre-kahve-makinesi': 'Filtre Kahve Makinesi',
  'kopek-mamasi': 'Köpek Maması', 'kedi-mamasi': 'Kedi Maması', 'oyun-seti': 'Oyun Seti', 'lokma-takimi': 'Lokma Takımı',
  'guvenlik-kamerasi': 'Güvenlik Kamerası', 'elektrikli-bisiklet': 'Elektrikli Bisiklet', 'aksiyon-kamera': 'Aksiyon Kamera',
  'akim-korumali-priz': 'Akım Korumalı Priz', 'temizlik-seti': 'Temizlik Seti', 'yilbasi-agaci': 'Yılbaşı Ağacı',
  'robotic-vacuum': 'Robot Süpürge', 'kahve-makinesi': 'Kahve Makinesi', 'kulaklik': 'Kulaklık', 'televizyon': 'Televizyon',
  'laptop': 'Laptop', 'monitor': 'Monitör', 'tablet': 'Tablet', 'saat': 'Saat', 'kol-saati': 'Kol Saati', 'ayakkabi': 'Ayakkabı',
  'spor-ayakkabi': 'Spor Ayakkabı', 'mont': 'Mont', 'ceket': 'Ceket', 'parfum': 'Parfüm', 'ruj': 'Ruj', 'bebek-bezi': 'Bebek Bezi',
  'bisiklet': 'Bisiklet', 'cadir': 'Çadır', 'matkap': 'Matkap', 'drone': 'Drone', 'valiz': 'Valiz', 'tencere-seti': 'Tencere Seti',
  'bicak': 'Bıçak', 'ses-sistemi': 'Ses Sistemi', 'sarj-aleti': 'Şarj Aleti', 'sarj-kablosu': 'Şarj Kablosu', 'powerbank': 'PowerBank',
  'batarya': 'Batarya', 'dumbell': 'Dambıl', 'masa-lambasi': 'Masa Lambası', 'nevresim-takimi': 'Nevresim Takımı',
}
function categoryFromUrl(url) {
  const m = String(url || '').match(/(?:akakce\.com)?\/([a-z0-9-]+)\/en-ucuz/i)
  if (!m) return 'Diğer'
  const slug = m[1]
  if (SLUG_LABELS[slug]) return SLUG_LABELS[slug]
  return slug
    .split('-')
    .map((p) => {
      const w = SLUG_WORDS[p] || p
      return w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)
    })
    .join(' ')
}

/** Türkçe karakteri düşmüş slug kelimeleri (sac → Saç, duzlestirici → Düzleştirici …) */
const SLUG_WORDS = {
  sac: 'saç', duzlestirici: 'düzleştirici', tasinabilir: 'taşınabilir', guc: 'güç', kaynagi: 'kaynağı', dambil: 'dambıl',
  cikolata: 'çikolata', ceket: 'ceket', ayakkabi: 'ayakkabı', bebek: 'bebek', arabasi: 'arabası', mamasi: 'maması',
  kahve: 'kahve', makinesi: 'makinesi', kulaklik: 'kulaklık', kulakligi: 'kulaklığı', supurge: 'süpürge', bisikleti: 'bisikleti',
  cam: 'cam', sis: 'şiş', kupa: 'kupa', bardak: 'bardak', tava: 'tava', tencere: 'tencere', seti: 'seti', lambasi: 'lambası',
  bilgisayar: 'bilgisayar', masaustu: 'masaüstü', dizustu: 'dizüstü', oyuncu: 'oyuncu', koltugu: 'koltuğu', klavye: 'klavye',
  mouse: 'mouse', yazici: 'yazıcı', tarayici: 'tarayıcı', hoparlor: 'hoparlör', mikrofon: 'mikrofon', kamera: 'kamera',
  saati: 'saati', gozlugu: 'gözlüğü', cantasi: 'çantası', cuzdan: 'cüzdan', kemer: 'kemer', gomlek: 'gömlek', pantolon: 'pantolon',
  elbise: 'elbise', kazak: 'kazak', hirka: 'hırka', mont: 'mont', kaban: 'kaban', bot: 'bot', cizme: 'çizme', terlik: 'terlik',
  corap: 'çorap', ic: 'iç', giyim: 'giyim', bakim: 'bakım', temizleyici: 'temizleyici', sampuan: 'şampuan', krem: 'krem',
  serum: 'serum', maske: 'maske', parfum: 'parfüm', deodorant: 'deodorant', makyaj: 'makyaj', firca: 'fırça', tarak: 'tarak',
  makasi: 'makası', trasi: 'tıraşı', takimi: 'takımı', yedek: 'yedek', yastik: 'yastık', yorgan: 'yorgan', nevresim: 'nevresim',
  havlu: 'havlu', perde: 'perde', hali: 'halı', koltuk: 'koltuk', masa: 'masa', sandalye: 'sandalye', dolap: 'dolap',
  buzdolabi: 'buzdolabı', firin: 'fırın', ocak: 'ocak', davlumbaz: 'davlumbaz', bulasik: 'bulaşık', camasir: 'çamaşır',
  kurutma: 'kurutma', utu: 'ütü', elektrikli: 'elektrikli', su: 'su', isitici: 'ısıtıcı', sogutucu: 'soğutucu', vantilator: 'vantilatör',
  isi: 'ısı', pompa: 'pompa', matkap: 'matkap', vidalama: 'vidalama', testere: 'testere', zimbalamasi: 'zımbalaması', boya: 'boya',
  fircasi: 'fırçası', hortum: 'hortum', bahce: 'bahçe', cim: 'çim', bisiklet: 'bisiklet', scooter: 'scooter', kaykay: 'kaykay',
  oyuncak: 'oyuncak', bebek: 'bebek', puzzle: 'puzzle', kitap: 'kitap', defter: 'defter', kalem: 'kalem', canta: 'çanta',
  spor: 'spor', ayakkabisi: 'ayakkabısı', kosu: 'koşu', forma: 'forma', top: 'top', raket: 'raket', dambili: 'dambılı',
  protein: 'protein', tozu: 'tozu', vitamin: 'vitamin', takviye: 'takviye', mama: 'mama', kum: 'kum', tasma: 'tasma',
  oyun: 'oyun', kolu: 'kolu', konsol: 'konsol', ekran: 'ekran', kart: 'kart', islemci: 'işlemci', anakart: 'anakart',
  bellek: 'bellek', disk: 'disk', modem: 'modem', router: 'router', switch: 'switch', kablo: 'kablo', adaptor: 'adaptör',
  batarya: 'batarya', sarj: 'şarj', istasyonu: 'istasyonu', aleti: 'aleti', kablosu: 'kablosu', kilifi: 'kılıfı', kilif: 'kılıf',
  ekran: 'ekran', koruyucu: 'koruyucu', film: 'film', cam: 'cam', stand: 'stand', tripod: 'tripod', isik: 'ışık',
  aydinlatma: 'aydınlatma', avize: 'avize', aplik: 'aplik', abajur: 'abajur', saat: 'saat', duvar: 'duvar', resim: 'resim',
  cerceve: 'çerçeve', ayna: 'ayna', sehpa: 'sehpa', kutu: 'kutu', saklama: 'saklama', düzenleyici: 'düzenleyici', duzenleyici: 'düzenleyici',
  cop: 'çöp', kovasi: 'kovası', poseti: 'poşeti', sunger: 'sünger', bez: 'bez', deterjan: 'deterjan', yumusatici: 'yumuşatıcı',
  kagit: 'kâğıt', havlu: 'havlu', islak: 'ıslak', mendil: 'mendil', dezenfektan: 'dezenfektan', sabun: 'sabun',
  dis: 'diş', macunu: 'macunu', fircasi: 'fırçası', makinesi: 'makinesi', tras: 'tıraş', bicak: 'bıçak', seti: 'seti',
  tepsisi: 'tepsisi', kasik: 'kaşık', catal: 'çatal', bicagi: 'bıçağı', rende: 'rende', dograyici: 'doğrayıcı', blender: 'blender',
  mikser: 'mikser', tost: 'tost', waffle: 'waffle', izgara: 'ızgara', kek: 'kek', kaliplari: 'kalapları', tenceresi: 'tenceresi',
  caydanlik: 'çaydanlık', cezve: 'cezve', termos: 'termos', matara: 'matara', tabak: 'tabak', kase: 'kase', kavanoz: 'kavanoz',
  saklama: 'saklama', buzdolabi: 'buzdolabı', poseti: 'poşeti', folyo: 'folyo', strec: 'streç',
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
        category: categoryFromUrl(p.url),
        price: Number(p.price) || null,
        image: upgradeImage('akakce', p.imageUrl || ''),
        imageSmall: p.imageUrl || '',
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
      image: upgradeImage('epey', imgEl?.getAttribute('src') || imgEl?.getAttribute('data-src') || ''),
      url: href,
      sellerCount: sm ? Number(sm[1]) : null,
      offerCount: sm ? Number(sm[2]) : null,
      sitesText,
    })
  }
  return out
}

/**
 * Net görsel: kaynak siteler liste sayfalarında küçük (bulanık) varyant veriyor.
 *  Epey  : /ID/k_xxx.jpg (küçük)  → /ID/b_xxx.jpg (büyük)   (~150 KB)
 *  Akakçe: /x/marka/xxx.jpg (küçük) → /z/marka/xxx.jpg (büyük)
 * Küçük varyant her zaman yedek olarak saklanır (imageSmall).
 */
export function upgradeImage(source, url) {
  const u = String(url || '')
  if (!u) return u
  if (source === 'epey') return u.replace('/k_', '/b_')
  return u.replace(/\/x\//, '/z/')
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
export async function fetchEpeyDeals({ pages = 200, limit = 200 } = {}) {
  const own = true
  const b = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--disable-blink-features=AutomationControlled'] })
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
    await page.waitForTimeout(900)
    const link = page.locator('a[href*="firsat-urunler"]').first()
    if ((await link.count()) > 0) await link.click({ noWaitAfter: true }).catch(() => {})
    else await page.goto(EPEY_DEALS, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForSelector('a.cell .fiyat', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(250)
    const first = await page.content()
    for (const it of parseEpeyCards(first)) {
      if (!seen.has(it.url)) {
        seen.add(it.url)
        items.push(it)
      }
    }
    const totalText = (first.match(/([\d.]+)\s*Arama Sonucu/) || [])[1] || ''
    const total = Number(String(totalText).replace(/\./g, '')) || items.length
    const pageCount = Number(pages) === 200 ? Math.min(60, Math.ceil(total / limit)) : Math.min(Number(pages), Math.ceil(total / limit))
    const cerez = (first.match(/cerez:'([^']+)'/) || [])[1] || ''
    // Kalan sayfalar tek evaluate içinde, 3'erli paralel (her sayfa ~1.2 sn)
    const htmls = await page.evaluate(
      async ({ url, kategori_id, cerez, limit, pageCount }) => {
        const out = []
        let next = 1
        const load = async (sayfa) => {
          for (let attempt = 1; attempt <= 4; attempt++) {
            try {
              const body = new URLSearchParams({ kategori_id, cerez, limit: String(limit), sayfa: String(sayfa) })
              const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
                body,
              })
              if (r.status === 200) return await r.text()
            } catch {
              /* tekrar dene */
            }
            await new Promise((res) => setTimeout(res, 700))
          }
          return null
        }
        const worker = async () => {
          while (next <= pageCount) {
            const sayfa = next++
            const html = await load(sayfa)
            if (html) out.push(html)
          }
        }
        await Promise.all(Array.from({ length: Math.min(2, Math.max(1, pageCount)) }, () => worker()))
        return out
      },
      { url: EPEY_LIST_URL, kategori_id: EPEY_KATEGORI_ID, cerez, limit, pageCount },
    )
    for (const html of htmls || []) {
      for (const it of parseEpeyCards(html)) {
        if (!seen.has(it.url)) {
          seen.add(it.url)
          items.push(it)
        }
      }
    }
    return { items, totalText, total }
  } finally {
    await page.close().catch(() => {})
    await ctx.close().catch(() => {})
    if (own) await b.close().catch(() => {})
  }
}

// ---------- Akakçe fırsat ürünleri (sepette indirimle en ucuz + son yakalanan indirimler) ----------

/** "//cdn..." → "https://cdn..." */
function absUrl(u, base) {
  if (!u) return ''
  if (u.startsWith('//')) return 'https:' + u
  if (u.startsWith('/')) return base + u
  return u
}

/** Remix bağlamındaki productList.products dizisini bulur (sayfa HTML'ine gömülü JSON) */
function findProductsArray(obj, depth = 0) {
  if (!obj || depth > 8) return null
  if (Array.isArray(obj.products) && obj.products.length && obj.products[0] && typeof obj.products[0].code !== 'undefined') return obj.products
  if (typeof obj === 'object') {
    for (const v of Object.values(obj)) {
      const r = findProductsArray(v, depth + 1)
      if (r) return r
    }
  }
  return null
}

/** Akakçe "Sepette İndirimle En Ucuz" sayfasının HTML'ini ürünlere çevirir */
export function parseAkakceSepette(html) {
  const m = String(html || '').match(/window\.__remixContext = (\{[\s\S]*?\});?<\/script>/)
  if (!m) return []
  let ctx
  try {
    ctx = JSON.parse(m[1])
  } catch {
    return []
  }
  const list = findProductsArray(ctx)
  if (!list) return []
  const out = []
  for (const p of list) {
    if (!p || !p.code || !p.name || !p.price) continue
    out.push({
      id: `akakce:${p.code}`,
      source: 'akakce',
      tag: 'sepette',
      code: String(p.code),
      name: cleanText(p.name),
      brand: p.mkName || '',
      category: categoryFromUrl(p.url),
      price: Number(p.price) || null,
      image: upgradeImage('akakce', absUrl(p.imageUrl, 'https://cdn.akakce.com')),
      imageSmall: absUrl(p.imageUrl, 'https://cdn.akakce.com'),
      url: absUrl(p.url, 'https://www.akakce.com'),
      dropRatio: Number(p.dropRatio) || 0,
      sellerCount: Number(p.countOfPrices) || 0,
      badge: p.dlBadge?.text || (p.dropRatio ? `% ${p.dropRatio} düştü` : ''),
      badgeTone: p.dlBadge?.red ? '#F15249' : '#1F8A4C',
      hasSpotCampaign: Boolean(p.dlBadge),
      unitPrice: p.unitPrice || null,
      unit: p.unit || '',
    })
  }
  return out
}

/** Tek sayfa HTML'i düz fetch ile indir (Akakçe SSR sayfaları Cloudflare'siz, ~50-200 ms) */
async function fetchText(url, { timeoutMs = 10000, attempts = 2 } = {}) {
  let lastErr = null
  for (let i = 1; i <= attempts; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'tr-TR,tr;q=0.9',
          'User-Agent': USER_AGENT,
        },
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      lastErr = new Error(`${err?.message || err}${err?.cause?.code ? ` (${err.cause.code})` : ''}`)
      if (i < attempts) await new Promise((r) => setTimeout(r, 400))
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr
}

/** Akakçe "sepette indirimle en ucuz" fırsat ürünleri (sayfa başına 32 ürün, ?p=N) */
export async function fetchAkakceSepette({ pages = 4 } = {}) {
  const urls = Array.from({ length: pages }, (_, i) => `https://www.akakce.com/sepette-indirimle-en-ucuz/?p=${i + 1}`)
  const out = []
  const seen = new Set()
  let cursor = 0
  const worker = async () => {
    while (cursor < urls.length) {
      const u = urls[cursor++]
      try {
        const html = await fetchText(u)
        for (const it of parseAkakceSepette(html)) {
          if (!seen.has(it.code)) {
            seen.add(it.code)
            out.push(it)
          }
        }
      } catch {
        /* tek sayfa düşerse diğerleri devam eder */
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, urls.length) }, () => worker()))
  return out
}

/**
 * Akakçe fırsat ürünleri: "Son Yakalanan İndirimler" (api6 lastDiscounts, 24 ürün) +
 * "Sepette İndirimle En Ucuz" sayfaları (dropRatio + "Sepette X TL ↓" rozeti).
 */
export async function fetchAkakceDeals({ pages = 4 } = {}) {
  const [lastRes, sepRes] = await Promise.allSettled([fetchAkakceLastDiscounts(), fetchAkakceSepette({ pages })])
  const out = []
  const seen = new Set()
  if (lastRes.status === 'fulfilled') {
    for (const d of lastRes.value) {
      out.push({ ...d, tag: 'son' })
      seen.add(d.code)
    }
  }
  if (sepRes.status === 'fulfilled') {
    for (const d of sepRes.value) {
      if (seen.has(d.code)) continue
      seen.add(d.code)
      out.push(d)
    }
  }
  return out
}

export function emptyCampaigns() {
  return { updatedAt: 0, campaigns: [], akakceDeals: [], akakceDiscounts: [], epeyDeals: [], epeyTotal: 0, errors: [] }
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
export async function refreshCampaigns({ epeyPages = 200, includeEpey = true, now = Date.now(), akakcePages = 4 } = {}) {
  const prev = loadCampaigns()
  const errors = []
  const [campaignsRes, dealsRes, lastRes, epeyRes] = await Promise.allSettled([
    fetchAkakceCampaigns(now),
    fetchAkakceDeals({ pages: akakcePages }),
    fetchAkakceLastDiscounts(),
    includeEpey ? fetchEpeyDeals({ pages: epeyPages }) : Promise.resolve(null),
  ])

  const next = { ...prev, updatedAt: now, errors }
  // İlk görülme zamanı: ürün "ne zaman geldi" bilgisi her kartta gösterilebilsin
  const prevSeen = new Map()
  for (const list of [prev.akakceDeals, prev.epeyDeals, prev.campaigns]) {
    for (const d of list || []) if (d && d.id && d.firstSeenAt) prevSeen.set(d.id, d.firstSeenAt)
  }
  const stamp = (list) => (list || []).map((d) => ({ ...d, firstSeenAt: prevSeen.get(d.id) || now }))
  // Kısmi çekim koruması: yeni listede olmayan eski ürünler korunur (Akakçe sayfası geçici düşerse ürünler kaybolmaz)
  const merge = (freshList, prevList) => {
    const seen = new Set((freshList || []).map((d) => d.id))
    const list = [...(freshList || []), ...(prevList || []).filter((d) => d && !seen.has(d.id))]
    return stamp(list)
  }

  if (campaignsRes.status === 'fulfilled' && campaignsRes.value.length > 0) {
    next.campaigns = stamp(campaignsRes.value)
  } else {
    const msg = campaignsRes.status === 'rejected' ? String(campaignsRes.reason?.message || campaignsRes.reason) : 'boş yanıt'
    errors.push(`akakce/kampanya: ${msg}`)
  }
  if (dealsRes.status === 'fulfilled' && dealsRes.value.length > 0) {
    next.akakceDeals = merge(dealsRes.value, prev.akakceDeals)
  } else {
    const msg = dealsRes.status === 'rejected' ? String(dealsRes.reason?.message || dealsRes.reason) : 'boş yanıt'
    errors.push(`akakce/firsat: ${msg}`)
  }
  if (lastRes.status === 'fulfilled' && lastRes.value.length > 0) {
    next.akakceDiscounts = lastRes.value
  }
  if (includeEpey) {
    if (epeyRes.status === 'fulfilled' && epeyRes.value && epeyRes.value.items.length > 0) {
      next.epeyDeals = merge(epeyRes.value.items, prev.epeyDeals)
      next.epeyTotal = Number(epeyRes.value.total) || epeyRes.value.items.length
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
