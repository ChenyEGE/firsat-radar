/**
 * Fırsat Radarı — sürekli veri akışı (GitHub Actions içinde çalışır).
 *
 * Akış (her ~2 dakikada bir, sırayla; tek süreç, arka plan yok):
 *   1. refreshCampaigns()  Akakçe (api6 kampanyalar + son indirimler + sepette indirim) ve
 *                          Epey (fırsat ürünler, gerçek tarayıcı) listelerini çeker → campaigns.json
 *   2. updateDealInsights() Geçmişi eski/eksik ürünler için gerçek fiyat geçmişi + karar
 *                          (Akakçe graph_table · Epey /kat/fg/) → deal-insights.json
 *   3. computeDealDrops()  YENİ fiyat düşüşlerini damgalar (aynı düşüş bir kez duyurulur) → deal-drops.json
 *   4. exportMobileData()  public/data/state.json + live.json (dealDrops) → gh-pages'e force-push
 *
 * Pazar yeri ürün taraması (Trendyol/HB/Amazon…) kaldırıldı: arayüz yalnızca Akakçe + Epey
 * fırsat ürünlerini gösteriyor; eski tarama yavaştı ve her turda aynı olayları üretip
 * bildirimlerin tekrar etmesine neden oluyordu.
 *
 * - ntfy.sh tetikleme konusu dinlenir: uygulamadan "scan" gelirse hemen çalışır ("Yenile").
 * - LOOP_MINUTES dolunca bir sonraki workflow çalışmasını workflow'un son adımı başlatır.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { refreshCampaigns } from '../server/campaigns.mjs'
import { updateDealInsights } from '../server/deal-insights.mjs'
import { computeDealDrops } from '../server/deal-drops.mjs'
import { exportMobileData } from './export-mobile-data.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOOP_MINUTES = Number(process.env.LOOP_MINUTES || 335)
const SCAN_EVERY_MS = Number(process.env.SCAN_EVERY_MS || 2 * 60_000)
const GH_PAGES_DIR = process.env.GH_PAGES_DIR || path.join(os.tmpdir(), 'firsat-gh-pages')
const TRIGGER_TOPIC = process.env.TRIGGER_TOPIC || ''
const NTFY = TRIGGER_TOPIC ? `https://ntfy.sh/${TRIGGER_TOPIC}` : ''

const log = (...a) => console.log(`[loop ${new Date().toISOString().slice(11, 19)}]`, ...a)

function git(args) {
  const r = spawnSync('git', args, { cwd: GH_PAGES_DIR, encoding: 'utf8' })
  if (r.status !== 0) log('git', args[0], 'hata:', (r.stderr || '').slice(0, 300))
  return r.status === 0
}

/** public/data içeriğini gh-pages dalına tek commit olarak yayınlar (amend + force push) */
function publish() {
  const src = path.join(root, 'public', 'data')
  for (const f of ['state.json', 'live.json']) {
    const from = path.join(src, f)
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(GH_PAGES_DIR, f))
  }
  if (!git(['add', '-A'])) return
  const st = spawnSync('git', ['status', '--porcelain'], { cwd: GH_PAGES_DIR, encoding: 'utf8' }).stdout.trim()
  if (!st) return
  git(['commit', '--amend', '-m', `data ${new Date().toISOString()}`])
  if (git(['push', '-f', 'origin', 'HEAD:gh-pages'])) log('gh-pages güncellendi')
}

let cycle = 0

async function runScan(triggered = false) {
  const t0 = Date.now()
  cycle++
  // 1) Akakçe + Epey fırsat ürünleri
  let campErr = null
  try {
    const camp = await refreshCampaigns({ epeyPages: 200, includeEpey: true })
    log(`fırsatlar: Akakçe ${camp.akakceDeals.length} · Epey ${camp.epeyDeals.length}${camp.errors.length ? ` · hata: ${camp.errors.join(' | ').slice(0, 120)}` : ''}`)
  } catch (e) {
    campErr = String(e?.message || e).slice(0, 120)
    log('fırsat çekme hatası:', campErr)
  }

  // 2) Gerçek fiyat geçmişi + karar (her turda bir grup ürün; tetiklemede daha küçük grup → hızlı yanıt)
  let insInfo = null
  try {
    insInfo = await updateDealInsights({ maxDeals: triggered ? 8 : 24, refreshHours: 8 })
    log(`geçmiş: ${insInfo.updated}/${insInfo.checked} güncellendi, kalan ${insInfo.remaining}${insInfo.errors.length ? ` · ${insInfo.errors.join(' | ').slice(0, 80)}` : ''}`)
  } catch (e) {
    log('geçmiş hatası:', String(e?.message || e).slice(0, 120))
  }

  // 3) Yeni düşüşler (bildirim + "son indirimler" kaynağı)
  let drops = null
  try {
    drops = computeDealDrops()
    log(`düşüşler: son 7 gün ${drops.total} · yeni duyuru ${drops.fresh.length}`)
  } catch (e) {
    log('düşüş hatası:', String(e?.message || e).slice(0, 120))
  }

  // 4) Yayın
  await exportMobileData()
  publish()
  log('tarama tamamlandı', Math.round((Date.now() - t0) / 1000) + 'sn')
}

/** Promise'e sert zaman aşımı ekler */
function withTimeout(promise, ms, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} zaman aşımı`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

let ntfyFails = 0
const seenNtfy = new Set()
let lastNtfy = Math.floor(Date.now() / 1000)

async function checkTrigger() {
  if (!NTFY) return false
  try {
    const res = await withTimeout(
      fetch(`${NTFY}/json?poll=1&since=${lastNtfy}`, { signal: AbortSignal.timeout(6000) }),
      7000,
      'ntfy',
    )
    if (!res.ok) {
      ntfyFails++
      if (ntfyFails === 1 || ntfyFails % 20 === 0) log('ntfy yanıt', res.status)
      return false
    }
    const text = await withTimeout(res.text(), 6000, 'ntfy-body')
    ntfyFails = 0
    let hit = false
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        const j = JSON.parse(line)
        const id = String(j.id || '')
        if (id && seenNtfy.has(id)) continue
        if (id) {
          seenNtfy.add(id)
          if (seenNtfy.size > 300) seenNtfy.delete(seenNtfy.values().next().value)
        }
        if (j.event === 'message' && String(j.message || '').includes('scan')) hit = true
      } catch {
        /* ignore */
      }
    }
    // ntfy `since` kapsayıcıdır: her okumadan sonra "şimdi"ye ilerlet (yinelenenler seenNtfy ile elenir)
    if (hit || text.length > 0) lastNtfy = Math.floor(Date.now() / 1000)
    return hit
  } catch (e) {
    ntfyFails++
    if (ntfyFails === 1 || ntfyFails % 20 === 0) log('ntfy erişilemedi:', String(e?.message || e).slice(0, 80))
    return false
  }
}

async function main() {
  log(`başladı: ${LOOP_MINUTES} dk, her ${Math.round(SCAN_EVERY_MS / 1000)} sn veri turu, gh-pages=${GH_PAGES_DIR}`)
  if (!fs.existsSync(GH_PAGES_DIR)) {
    log('HATA: gh-pages çalışma dizini yok:', GH_PAGES_DIR)
    process.exitCode = 1
    return
  }
  const deadline = Date.now() + LOOP_MINUTES * 60_000
  let nextScanAt = 0
  while (Date.now() < deadline) {
    const triggered = await checkTrigger()
    if (Date.now() >= nextScanAt || triggered) {
      if (triggered) log('ntfy tetiklemesi alındı')
      const scanStart = Date.now()
      try {
        await runScan(triggered)
      } catch (e) {
        log('tur istisnası:', String(e?.stack || e).slice(0, 300))
      }
      nextScanAt = scanStart + SCAN_EVERY_MS
      if (Date.now() >= nextScanAt) nextScanAt = Date.now()
    } else {
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
  log('döngü süresi doldu')
}

await main()
