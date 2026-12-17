/**
 * Akakçe fiyat karşılaştırmalarını toplu günceller (paralel, zaman sınırlı).
 * Kullanım: node scripts/update-compares.mjs [maxProducts] [maxMs]
 */
import { updatePriceComparisons } from '../server/engine.mjs'

const maxProducts = Number(process.argv[2] || process.env.COMPARE_BATCH || 30)
const maxMs = Number(process.argv[3] || process.env.COMPARE_MAX_MS || 75_000)
const t0 = Date.now()

const timer = setTimeout(() => {
  console.log('[compares] süre sınırı, işlenenler kaydediliyor…')
  process.exit(0)
}, maxMs)
timer.unref?.()

const r = await updatePriceComparisons(maxProducts)
console.log(`[compares] ${r.updated}/${r.checked} ürün güncellendi (${Math.round((Date.now() - t0) / 1000)} sn)`)
process.exit(0)
