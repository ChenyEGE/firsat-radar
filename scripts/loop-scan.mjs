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
import { spawnSync } from 'node:child_process'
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
const GH_TOKEN = process.env.GH_TOKEN || ''
const REPO = process.env.GITHUB_REPOSITORY || 'ChenyEGE/firsat-radar'
const WORKFLOW = process.env.GITHUB_WORKFLOW_FILE || 'scan.yml'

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

function runScan() {
  const t0 = Date.now()
  const r = spawnSync(process.execPath, ['server/scan-once.mjs'], { cwd: root, stdio: 'inherit', env: process.env })
  if (r.status !== 0) log('scan hata kodu', r.status)
  const e = spawnSync(process.execPath, ['scripts/export-mobile-data.mjs'], { cwd: root, stdio: 'inherit', env: process.env })
  if (e.status !== 0) log('export hata kodu', e.status)
  publish()
  log('tarama yayınlandı', Math.round((Date.now() - t0) / 1000) + 'sn')
}

let lastNtfy = Math.floor(Date.now() / 1000)

async function checkTrigger() {
  if (!NTFY) return false
  try {
    const res = await fetch(`${NTFY}/json?poll=1&since=${lastNtfy}`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return false
    const text = await res.text()
    let hit = false
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        const j = JSON.parse(line)
        if (j.event === 'message') {
          lastNtfy = Math.max(lastNtfy, Number(j.time) || lastNtfy)
          if (String(j.message || '').includes('scan')) hit = true
        }
      } catch {
        /* ignore */
      }
    }
    return hit
  } catch {
    return false
  }
}

async function dispatchNext() {
  if (!GH_TOKEN) return
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'firsat-radar-loop',
      },
      body: JSON.stringify({ ref: 'main', inputs: {} }),
    })
    log('sonraki çalışma tetiklendi:', res.status)
  } catch (e) {
    log('dispatch hata:', String(e))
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
      try {
        runScan()
      } catch (e) {
        log('tarama istisnası:', String(e))
      }
      nextScanAt = Date.now() + SCAN_EVERY_MS
    } else {
      await new Promise((r) => setTimeout(r, 6000))
    }
  }
  log('döngü süresi doldu, sonraki çalışma başlatılıyor')
  await dispatchNext()
}

await main()
