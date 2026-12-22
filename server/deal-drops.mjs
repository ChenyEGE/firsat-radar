/**
 * "Son indirimler" + bildirim kaynağı: Akakçe ve Epey fırsat ürünlerinde YENİ fiyat düşüşleri.
 *
 * Eski sistemde bildirimler pazar yeri taramasının her turda yeniden ürettiği olaylardan
 * geliyordu (aynı ürün tekrar tekrar bildirim oluyordu). Yeni akış:
 *  - Kaynak: her fırsat ürününün GERÇEK fiyat geçmişinden çıkarılan `droppedAt` (son düşüş günü)
 *    ve `price` (deal-insights.json).
 *  - Damga (id): `deal:<key>:<droppedAt>:<price>` — aynı gün aynı fiyata düşen ürün bir kez duyurulur.
 *    Fiyat daha da düşerse damga değişir → yeni bildirim (gerçekten yeni indirim).
 *  - Görülen damgalar `server/data/deal-drops.json` içinde tutulur; `recent` son 7 günün düşüşlerini taşır.
 * live.json → `dealDrops` alanı (Android bildirim servisi bunu okur).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const CAMPAIGNS_FILE = path.join(DATA_DIR, 'campaigns.json')
const INSIGHTS_FILE = path.join(DATA_DIR, 'deal-insights.json')
export const DROPS_FILE = path.join(DATA_DIR, 'deal-drops.json')

const DAY = 86_400_000

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

export function loadDrops() {
  return readJson(DROPS_FILE, { seen: {}, recent: [] })
}

function saveDrops(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${DROPS_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data))
  fs.renameSync(tmp, DROPS_FILE)
}

function round(n) {
  return Math.round(Number(n || 0) * 100) / 100
}

function dropItem(d, ins, now) {
  const pct = Number(ins.lastDropPct ?? ins.dropPct ?? 0)
  const id = `deal:${d.id}:${ins.droppedAt}:${Math.round(d.price * 100)}`
  const oldPrice =
    ins.peak30 && ins.peak30 > d.price ? ins.peak30 : d.price / (1 - Math.min(0.9, Math.max(pct, ins.dropPct || 0) / 100))
  return {
    id,
    key: d.id,
    source: d.source || (String(d.id).startsWith('epey:') ? 'epey' : 'akakce'),
    name: d.name,
    price: round(d.price),
    oldPrice: round(oldPrice),
    pct: Math.round(pct),
    dropPct: Math.round(ins.dropPct ?? pct),
    verdict: ins.verdict || 'unverified',
    droppedAt: ins.droppedAt,
    image: d.image || '',
    url: d.url || '',
    category: d.category || '',
    detectedAt: now,
  }
}

/**
 * Yeni düşüşleri hesaplar; görülenleri işaretler; recent (son 7 gün) listesini döndürür.
 * @returns {{ recent: object[], fresh: object[], total: number }}
 */
export function computeDealDrops({ now = Date.now() } = {}) {
  const camp = readJson(CAMPAIGNS_FILE, {})
  const insights = readJson(INSIGHTS_FILE, {})
  const data = loadDrops()
  const seen = data.seen || {}

  const deals = [...(camp.akakceDeals || []), ...(camp.epeyDeals || [])]
  const fresh = []
  const recentById = new Map()

  for (const d of deals) {
    const ins = insights[d.id]
    if (!ins || !ins.droppedAt || !d.price) continue
    const pct = Number(ins.lastDropPct ?? ins.dropPct ?? 0)
    const item = dropItem(d, ins, now)
    // Son 7 günde düşmüş ürünler listede her zaman görünür (yeni olsun ya da olmasın)
    if (now - ins.droppedAt <= 7 * DAY) recentById.set(item.id, item)
    // Bildirim/duyuru yalnızca ilk kez görülen anlamlı düşüşler için
    if (pct >= 2 && !seen[item.id]) {
      seen[item.id] = now
      fresh.push(item)
    }
  }

  // Eski "recent" kayıtlarından hâlâ 7 gün içinde olanları koru
  for (const it of data.recent || []) {
    if (it && it.id && now - (it.droppedAt || 0) <= 7 * DAY && !recentById.has(it.id)) recentById.set(it.id, it)
  }

  // Süresi geçmiş damgaları temizle (30 günden eski)
  for (const [id, at] of Object.entries(seen)) {
    if (now - at > 30 * DAY) delete seen[id]
  }

  const recent = [...recentById.values()]
    .sort((a, b) => (b.droppedAt || 0) - (a.droppedAt || 0) || b.pct - a.pct)
    .slice(0, 30)

  saveDrops({ seen, recent, updatedAt: now })
  return { recent, fresh, total: recent.length }
}

export function loadRecentDrops() {
  const data = loadDrops()
  const now = Date.now()
  return (data.recent || []).filter((it) => now - (it.droppedAt || 0) <= 7 * DAY)
}
