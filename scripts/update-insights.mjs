/**
 * Fırsat ürünlerinin gerçek fiyat geçmişini ve kararını (gerçek / şüpheli / doğrulanmadı) günceller.
 *   node scripts/update-insights.mjs [maxDeals=30] [refreshHours=8]
 * Akakçe: ürün sayfasındaki graph_table · Epey: sayfa içi /kat/fg/ (gerçek tarayıcı oturumu)
 */
import { updateDealInsights } from '../server/deal-insights.mjs'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const maxDeals = Number(args[0] || process.env.INSIGHTS_BATCH || 30)
const refreshHours = Number(args[1] || process.env.INSIGHTS_REFRESH_HOURS || 8)
const t0 = Date.now()
const r = await updateDealInsights({ maxDeals, refreshHours })
console.log(
  `[insights] ${r.updated}/${r.checked} ürün güncellendi (${Math.round((Date.now() - t0) / 1000)} sn) · kalan ${r.remaining}${r.errors?.length ? ` · hata: ${r.errors.join(' | ')}` : ''}`,
)
process.exit(0)
