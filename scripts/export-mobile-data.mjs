/**
 * Mobil (APK) için gömülü veri üretir: server/data/state.json -> public/data/state.json
 * APK içindeki ön yüz, sunucu yokken bu dosyayı kullanır (bağımsız mod).
 *   node scripts/export-mobile-data.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSnapshot, loadState, QUERIES, MARKETPLACES } from '../server/engine.mjs'
import { loadRecentDrops } from '../server/deal-drops.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public', 'data')
const outFile = path.join(outDir, 'state.json')

import { pathToFileURL } from 'node:url'

export async function exportMobileData() {
const state = loadState()
const productCount = Object.keys(state.products).length
if (productCount === 0) {
  console.error('[mobile-data] server/data/state.json boş. Önce `npm run scan` çalıştır.')
  process.exit(1)
}

const snap = buildSnapshot(state)

// Mobil veri boyutu optimizasyonu:
// - Fiyatlar tam liraya yuvarlanır (kuruşlar grafikte fark etmez)
// - Geçmiş seyreltilir: son 30 gün günlük, öncesi 3 günde bir (180 günlük grafik için yeterli)
const THIRTY_DAYS = 30 * 86_400_000
function slimHistory(history) {
  const last = history[history.length - 1]?.t ?? 0
  const out = []
  for (let i = 0; i < history.length; i++) {
    const p = history[i]
    const age = last - p.t
    const old = age > THIRTY_DAYS
    // 30 günden eski: 3 günde bir; 90 günden eski: 6 günde bir (boyut ~%45 küçülür)
    if (old && i % (age > 90 * 86_400_000 ? 6 : 3) !== 0 && i !== history.length - 1) continue
    out.push({ t: p.t, price: Math.round(p.price) })
  }
  return out
}
const products = snap.products.map((p) => {
  const out = { ...p, history: slimHistory(p.history) }
  // Satıcı listesi: en ucuz 12 satıcı yeterli (dosya boyutu / mobil indirme hızı)
  if (out.priceCompare?.all && out.priceCompare.all.length > 12) {
    out.priceCompare = {
      ...out.priceCompare,
      all: [...out.priceCompare.all].sort((a, b) => Number(a.total ?? a.price) - Number(b.total ?? b.price)).slice(0, 12),
    }
  }
  return out
})

// Gömülü veri için gereksiz alanları kırp
const generatedAt = Date.now()
const pruned = {
  generatedAt,
  status: {
    ...snap.status,
    // Bu akışta her veri turu bir "tarama" sayılır (kampanya + geçmiş + düşüşler)
    lastScanAt: generatedAt,
    scanning: false,
    progress: '',
    nextScanAt: 0,
    intervalMs: 0,
    standalone: true,
    queries: QUERIES.map((q) => q.q),
    marketplaces: MARKETPLACES,
  },
  products,
  events: [],
  campaigns: snap.campaigns || [],
  dealDrops: loadRecentDrops(),
  akakceDeals: (snap.akakceDeals || []).slice(0, 160),
  akakceDiscounts: snap.akakceDiscounts || [],
  epeyDeals: snap.epeyDeals || [],
  epeyTotal: snap.epeyTotal || 0,
  campaignsUpdatedAt: snap.campaignsUpdatedAt || 0,
}

fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(pruned))

// Canlı takip için hafif dosya: uygulama bunu sık aralıkla çeker, yeni olay görürse
// tam state.json'ı yeniden indirir (mobil veri tasarrufu).
const liveFile = path.join(outDir, 'live.json')
const live = {
  generatedAt: pruned.generatedAt,
  lastScanAt: pruned.status.lastScanAt,
  scanCount: pruned.status.scanCount,
  // Bildirimler artık pazar yeri olaylarından değil, Akakçe/Epey'de YENİ düşen fiyatlardan gelir
  events: [],
  dealDrops: pruned.dealDrops,
}
fs.writeFileSync(liveFile, JSON.stringify(live))

const kb = Math.round(fs.statSync(outFile).size / 1024)
const liveKb = Math.max(1, Math.round(fs.statSync(liveFile).size / 1024))
console.log(
  `[mobile-data] ${outFile} — ${pruned.products.length} ürün, ${pruned.events.length} olay, ${pruned.campaigns.length} kampanya, ${pruned.epeyDeals.length} Epey fırsatı, ${kb} KB · live.json ${liveKb} KB`,
)

}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await exportMobileData()
}
