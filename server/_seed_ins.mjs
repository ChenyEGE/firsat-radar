import fs from 'node:fs'
import { updateDealInsights, loadInsights } from './deal-insights.mjs'
const r = await updateDealInsights({ maxDeals: 700, refreshHours: 0 })
const m = loadInsights(); const keys = Object.keys(m)
const dist = {}; for (const k of keys) dist[m[k].verdict] = (dist[m[k].verdict]||0)+1
console.log('BATCH2', JSON.stringify(r), JSON.stringify(dist), 'total', keys.length, 'KB', Math.round(fs.statSync('server/data/deal-insights.json').size/1024))
process.exit(0)
