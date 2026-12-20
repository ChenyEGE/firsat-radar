/**
 * Güncel kampanyaları çeker ve server/data/campaigns.json'a yazar.
 *   node scripts/update-campaigns.mjs [epeySayfa=3] [--no-epey]
 * Akakçe: api6.akakce.com/campaign/active + home/lastDiscounts (JSON)
 * Epey:   epey.com/firsat-urunler (gerçek tarayıcı, Cloudflare)
 */
import { refreshCampaigns } from '../server/campaigns.mjs'

const args = process.argv.slice(2)
const noEpey = args.includes('--no-epey')
const pages = Number(args.find((a) => /^\d+$/.test(a)) || 3)
const t0 = Date.now()
const r = await refreshCampaigns({ epeyPages: pages, includeEpey: !noEpey })
console.log(
  `[campaigns] ${r.campaigns.length} kampanya · ${r.akakceDiscounts.length} son indirim · ${r.epeyDeals.length} Epey fırsat ürünü (${Math.round((Date.now() - t0) / 1000)} sn)${r.errors.length ? ` · hata: ${r.errors.join(' | ')}` : ''}`,
)
process.exit(0)
