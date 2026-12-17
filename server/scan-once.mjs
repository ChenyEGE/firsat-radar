/** Tek seferlik tarama: `npm run scan` */
import { buildSnapshot, loadState, saveState, scanAll, QUERIES, MARKETPLACES } from './engine.mjs'

const args = process.argv.slice(2)
const onlyMarket = args.find((a) => a.startsWith('--market='))?.split('=')[1]
const onlyQuery = args.find((a) => a.startsWith('--query='))?.split('=')[1]

const markets = onlyMarket ? [onlyMarket] : MARKETPLACES
const queries = onlyQuery ? QUERIES.filter((q) => q.q.includes(onlyQuery)) : QUERIES

const started = Date.now()
console.log(`Tarama: ${markets.join(', ')} × ${queries.length} sorgu`)
let last = ''
const result = await scanAll(
  (evt) => console.log(`  ↓ DÜŞÜŞ ${evt.productId} ${evt.oldPrice} → ${evt.price} (%${evt.discountPct})`),
  (msg) => {
    if (msg !== last) {
      last = msg
      process.stdout.write(`  · ${msg}\n`)
    }
  },
  { markets, queries },
)
console.log('Sonuç:', JSON.stringify(result, null, 1))
console.log(`Toplam süre: ${((Date.now() - started) / 1000).toFixed(1)} sn`)
const state = loadState()
console.log(`Kayıtlı ürün: ${Object.keys(state.products).length}`)
saveState(state)
void buildSnapshot
