/**
 * Sürekli tarama döngüsü (GitHub Actions içinde çalışır).
 * - SCAN_EVERY_MS (varsayılan 2 dk) aralıkla tüm pazar yerlerini tarar
 * - sonucu public/data'ya yazar ve gh-pages dalına force-push eder (Pages yayını)
 * - ntfy.sh tetikleme konusunu dinler: uygulamadan "scan" mesajı gelirse hemen tarar
 * - LOOP_MINUTES dolunca bir sonraki workflow çalışmasını API ile başlatır (zincir)
 *
 * Neden: GitHub'ın zamanlanmış (cron) tetikleyicisi güvenilir çalışmıyor; tek uzun
 * ömürlü job içinde döngü + kendini yeniden tetikleme ile 7/24 ~2 dk'lık taze veri sağlanır.
 */
import { spawn, spawnSync } from 'node:child_process'
import { scanAll, closeEngineBrowser, MARKETPLACES } from '../server/engine.mjs'
import { exportMobileData } from './export-mobile-data.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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

/** Aynı anda iki arka plan işi (kampanya + fiyat geçmişi) yayınlamasın diye basit kilitleme */
function withPublishLock(fn) {
  const lockFile = path.join(GH_PAGES_DIR, '.publish.lock')
  const start = Date.now()
  let fd = null
  for (let i = 0; i < 120 && fd === null; i++) {
    try {
      fd = fs.openSync(lockFile, 'wx')
    } catch {
      // Bayat kilit (30 sn'den eski) temizlenir
      try {
        if (Date.now() - fs.statSync(lockFile).mtimeMs > 30_000) fs.unlinkSync(lockFile)
      } catch {
        /* ignore */
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400)
    }
  }
  try {
    return fn()
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd)
      } catch {
        /* ignore */
      }
      try {
        fs.unlinkSync(lockFile)
      } catch {
        /* ignore */
      }
    }
  }
}

/** public/data içeriğini gh-pages dalına tek commit olarak yayınlar (amend + force push) */
function publish() {
  return withPublishLock(() => {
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
  })
}

let cycle = 0
const SLOW_MARKETS = new Set(['pttavm', 'teknosa'])

let lastCampaignsAt = 0

async function runScan(triggered = false) {
  const t0 = Date.now()
  cycle++
  // Güncel fırsat ürünleri (Akakçe + Epey) her 15 dakikada bir ve "Yenile" tetiklemesinde
  // ARKA PLANDA tazelenir; taramayı bekletmez
  if (triggered || Date.now() - lastCampaignsAt > 15 * 60_000) {
    lastCampaignsAt = Date.now()
    const cc = spawn(process.execPath, ['scripts/update-campaigns.mjs'], { cwd: root, stdio: 'inherit', env: process.env })
    cc.on('exit', (code) => {
      if (code !== 0) {
        log('kampanya hata kodu', code)
        return
      }
      // Kampanyalar güncellendi: yeni Akakçe/Epey fırsatlarını hemen yayınla
      const e = spawnSync(process.execPath, ['scripts/export-mobile-data.mjs'], { cwd: root, stdio: 'inherit', env: process.env })
      if (e.status === 0) publish()
      log('kampanyalar yayınlandı')
    })
  }
  // Yavaş (tarayıcı gerektiren) pazar yerleri her 6 turda bir taranır; süre 75 sn ile sınırlı.
  // "Yenile" tetiklemesinde yalnızca hızlı pazar yerleri taranır ve süre 35 sn'ye sınırlanır
  // (kullanıcı en kısa sürede taze sonucu görsün).
  const includeSlow = !triggered && cycle % 6 === 1
  const markets = includeSlow ? MARKETPLACES : MARKETPLACES.filter((m) => !SLOW_MARKETS.has(m))
  const r = await scanAll(
    (evt) => log(`DÜŞÜŞ ${evt.productId} ${evt.oldPrice} → ${evt.price} (%${evt.discountPct})`),
    null,
    { markets, maxMs: triggered ? 35_000 : includeSlow ? 75_000 : 45_000 },
  )
  log(`tarama: ${r.found} ürün, ${r.failed} hata, ${Math.round(r.durationMs / 1000)} sn`)
  await exportMobileData()
  publish()
  log('yayınlandı', Math.round((Date.now() - t0) / 1000) + 'sn')
  // Fırsat ürünlerinin gerçek fiyat geçmişi + kararı arka planda tazelenir (her turda 30 ürün)
  const ins = spawn(process.execPath, ['scripts/update-insights.mjs', process.env.INSIGHTS_BATCH || '30'], { cwd: root, stdio: 'inherit', env: process.env })
  ins.on('exit', async (code) => {
    if (code !== 0) {
      log('insight hata kodu', code)
      return
    }
    try {
      await exportMobileData()
      publish()
      log('fiyat geçmişi yayınlandı')
    } catch (e) {
      log('insight yayın hata:', String(e).slice(0, 80))
    }
  })
  // Akakçe karşılaştırması: tetiklenen turlarda atlanır; diğer turlarda 2 turda bir, kısa süreyle
  if (!triggered && cycle % 2 === 0) {
    const c = spawnSync(process.execPath, ['scripts/update-compares.mjs', process.env.COMPARE_BATCH || '6', '8000'], {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
    })
    if (c.status !== 0) log('compare hata kodu', c.status)
    // update-compares sonrası veri değişmiş olabilir: yalnızca güncelleme varsa yeniden dışa aktar + yayınla
    if (!/\b0\//.test(String(c.stdout || ''))) {
      await exportMobileData()
      publish()
    }
  }
}

let lastNtfy = Math.floor(Date.now() / 1000)

/** Promise'e sert zaman aşımı ekler (fetch/undici bazı ağ hatalarında asılı kalabilir) */
function withTimeout(promise, ms, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} zaman aşımı`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

let ntfyFails = 0
/** İşlenmiş ntfy mesaj kimlikleri: `since` kapsayıcı olduğu için aynı mesaj tekrar gelebilir */
const seenNtfy = new Set()

async function checkTrigger() {
  if (!NTFY) return false
  try {
    const res = await withTimeout(
      fetch(`${NTFY}/json?poll=1&since=${lastNtfy}`, { signal: AbortSignal.timeout(7000) }),
      8000,
      'ntfy',
    )
    if (!res.ok) {
      ntfyFails++
      if (ntfyFails === 1 || ntfyFails % 20 === 0) log('ntfy yanıt', res.status)
      return false
    }
    const text = await withTimeout(res.text(), 7000, 'ntfy-body')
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
          if (seenNtfy.size > 300) {
            const first = seenNtfy.values().next().value
            seenNtfy.delete(first)
          }
        }
        if (j.event === 'message' && String(j.message || '').includes('scan')) hit = true
      } catch {
        /* ignore */
      }
    }
    // ÖNEMLİ: ntfy `since` kapsayıcıdır; mesajın kendi zamanını since yapmak aynı
    // mesajı tekrar tekrar döndürür. Bu yüzden "şimdi"ye ilerlet (yinelenenler seenNtfy ile elenir).
    if (hit || text.length > 0) lastNtfy = Math.floor(Date.now() / 1000)
    return hit
  } catch (e) {
    ntfyFails++
    if (ntfyFails === 1 || ntfyFails % 20 === 0) log('ntfy erişilemedi:', String(e?.message || e).slice(0, 80))
    return false
  }
}

async function main() {
  log(`başladı: ${LOOP_MINUTES} dk, her ${Math.round(SCAN_EVERY_MS / 1000)} sn tarama, gh-pages=${GH_PAGES_DIR}`)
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
        log('tarama istisnası:', String(e))
      }
      // Aralık taramanın BAŞLANGIÇ zamanına göre hesaplanır; geç biten tarama
      // bir sonrakini geciktirmez (süre sınırı da ayrıca 75 sn ile sınırlı).
      nextScanAt = scanStart + SCAN_EVERY_MS
      if (Date.now() >= nextScanAt) nextScanAt = Date.now()
    } else {
      // "Yenile" tetiklemesini hızlı yakala (ntfy yoklaması 2.5 sn'de bir)
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
  await closeEngineBrowser()
  log('döngü süresi doldu')
}

await main()
