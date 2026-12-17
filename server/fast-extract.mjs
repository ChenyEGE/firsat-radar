/**
 * Hızlı HTML ayrıştırıcıları (tarayıcı DOM'u olmadan, ham HTML string'inden).
 * Hepsiburada, N11 ve Amazon arama sayfaları ürün verisini sunucu tarafında
 * (SSR) HTML'e gömer; bu sayfalar Playwright'ın HTTP istemcisiyle indirilip
 * burada hızlıca ayrıştırılır (sayfa render etmeye gerek yok).
 */
import { parse as parseHtml } from 'node-html-parser'

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim()

/** Hepsiburada: [data-test-id="title-N"] + [data-test-id="final-price-N"] */
export function extractHepsiburadaHtml(html) {
  const out = []
  const root = parseHtml(html)
  // Fiyatları numaraya göre haritala (title-1 ↔ final-price-1)
  const prices = new Map()
  for (const el of root.querySelectorAll('[data-test-id^="final-price-"]')) {
    const n = el.getAttribute('data-test-id')?.match(/final-price-(\d+)/)?.[1]
    if (n && !prices.has(n)) prices.set(n, clean(el.textContent))
  }
  for (const titleEl of root.querySelectorAll('[data-test-id^="title-"]')) {
    const n = titleEl.getAttribute('data-test-id')?.match(/title-(\d+)/)?.[1]
    const a = titleEl.querySelector('a') || titleEl
    const href = a.getAttribute('href') || ''
    const pm = href.match(/-p-([A-Za-z0-9]+)/)
    if (!pm) continue
    const name = clean(a.getAttribute('title') || titleEl.textContent || a.textContent)
    const price = prices.get(n) || ''
    if (!name || !price) continue
    // Görsel: başlıktan yukarı doğru ilk ürün görselli kapsayıcı
    let img = ''
    let node = titleEl
    for (let i = 0; i < 6 && node; i++) {
      const im = node.querySelector('img[src*="productimages.hepsiburada.net"]')
      if (im) {
        img = im.getAttribute('src') || ''
        break
      }
      node = node.parentNode
    }
    out.push({
      extId: pm[1],
      name,
      brand: '',
      price,
      oldPrice: '',
      image: img.replace('/s/777/90-90/', '/s/777/500-500/').replace('/s/777/222-222/', '/s/777/500-500/'),
      url: new URL(href, 'https://www.hepsiburada.com').href,
    })
  }
  return out
}

/** N11: arama sayfasındaki JSON-LD ItemList (name, url, image, offers.price) */
export function extractN11Html(html) {
  const out = []
  const re = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g
  let m
  while ((m = re.exec(html))) {
    let json
    try {
      json = JSON.parse(m[1])
    } catch {
      continue
    }
    const items = json?.itemListElement
    if (!Array.isArray(items)) continue
    for (const entry of items) {
      const p = entry?.item
      if (!p || p['@type'] !== 'Product') continue
      const url = p.url || p.offers?.url || ''
      const idm = String(url).match(/-(\d+)(?:$|\?)/)
      if (!idm) continue
      const price = p.offers?.price ?? p.offers?.lowPrice ?? ''
      if (!price) continue
      const image = Array.isArray(p.image) ? p.image[0] : p.image || ''
      out.push({
        extId: idm[1],
        name: clean(p.name),
        brand: clean(p.brand?.name || ''),
        price: `${Number(price).toLocaleString('tr-TR')} TL`,
        oldPrice: p.offers?.priceSpecification?.price ? `${Number(p.offers.priceSpecification.price).toLocaleString('tr-TR')} TL` : '',
        image: image || '',
        url: url.split('?')[0],
      })
    }
  }
  return out
}

/** Amazon TR: SSR kartları (data-component-type="s-search-result") */
export function extractAmazonHtml(html) {
  const out = []
  const marker = 'data-component-type="s-search-result"'
  let idx = -1
  while ((idx = html.indexOf(marker, idx + 1)) !== -1) {
    const next = html.indexOf(marker, idx + marker.length)
    const chunk = html.slice(idx, next === -1 ? idx + 30000 : next)
    // data-asin kart div'inin başında, marker'dan hemen önce gelir
    const before = html.slice(Math.max(0, idx - 1200), idx)
    const asins = before.match(/data-asin="([A-Z0-9]{10})"/g)
    const asin = asins ? asins[asins.length - 1].match(/"([A-Z0-9]{10})"/)[1] : null
    if (!asin) continue
    const titleMatch = chunk.match(/<h2[^>]*aria-label="([^"]+)"/)
    let name = clean(decodeEntities(titleMatch?.[1] || ''))
    if (!name || name.length < 12) {
      // Bazı kartlarda başlık sadece iç metindedir
      const h2 = chunk.match(/<h2[^>]*>([\s\S]{0,400}?)<\/h2>/)
      name = clean(decodeEntities(h2?.[1]?.replace(/<[^>]+>/g, ' ') || ''))
    }
    const priceMatch = chunk.match(/a-offscreen">([^<]+)</)
    const price = priceMatch ? clean(priceMatch[1]) : ''
    const imgMatch = chunk.match(/<img[^>]*class="s-image"[^>]*src="([^"]+)"/) || chunk.match(/<img[^>]*src="([^"]+)"[^>]*class="s-image"/)
    const img = imgMatch?.[1] || ''
    if (!name || !price || !img) continue
    const oldMatch = chunk.match(/a-text-price[^>]*>[\s\S]{0,200}?a-offscreen">([^<]+)</)
    out.push({
      extId: asin,
      name,
      brand: '',
      price,
      oldPrice: oldMatch ? clean(oldMatch[1]) : '',
      image: img,
      url: `https://www.amazon.com.tr/dp/${asin}`,
    })
  }
  return out
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
}
