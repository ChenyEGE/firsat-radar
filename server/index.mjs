/**
 * Fırsat Radarı yerel sunucusu (bağımlılık yok, Node HTTP).
 *  GET  /api/state   -> ürünler, fırsatlar, tarama durumu
 *  POST /api/scan    -> hemen tarama başlat
 *  GET  /api/stream  -> SSE: tarama durumu ve yeni fiyat düşüşleri
 */
import http from 'node:http'
import zlib from 'node:zlib'
import { URL } from 'node:url'
import { buildSnapshot, loadState, scanAll, updatePriceComparisonFor, updatePriceComparisons, QUERIES, MARKETPLACES } from './engine.mjs'

/** JSON yanıtı: istemci gzip kabul ediyorsa sıkıştır (624 KB -> ~60 KB) */
function sendJson(req, res, status, data) {
  const body = JSON.stringify(data)
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Private-Network': 'true',
  }
  if ((req.headers['accept-encoding'] || '').includes('gzip') && body.length > 1024) {
    const gz = zlib.gzipSync(body, { level: 6 })
    res.writeHead(status, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': gz.length })
    res.end(gz)
  } else {
    res.writeHead(status, headers)
    res.end(body)
  }
}

const PORT = Number(process.env.PORT || 8787)
const SCAN_INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MS || 15 * 60_000)
// İlk açılışta veri yoksa hemen tara
const AUTO_SCAN = process.env.AUTO_SCAN !== '0'

const clients = new Set()
let scanning = false
let currentProgress = ''
let lastResult = null
let timer = null
let nextScanAt = 0

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of clients) {
    try {
      res.write(payload)
    } catch {
      /* bağlantı kopmuş olabilir */
    }
  }
}

function status() {
  const state = loadState()
  return {
    scanning,
    progress: currentProgress,
    nextScanAt,
    intervalMs: SCAN_INTERVAL_MS,
    lastScanAt: state.lastScanAt,
    lastScanDurationMs: state.lastScanDurationMs,
    lastError: state.lastError,
    scanCount: state.scanCount,
    lastResult,
    queries: QUERIES.map((q) => q.q),
    marketplaces: MARKETPLACES,
  }
}

function snapshot() {
  return buildSnapshot(loadState(), status())
}

async function runScan(reason = 'manual') {
  if (scanning) return { started: false }
  scanning = true
  currentProgress = 'Tarama başlıyor…'
  lastResult = null
  broadcast('status', status())

  const onEvent = (evt) => {
    broadcast('deal', evt)
  }
  try {
    const result = await scanAll(
      onEvent,
      (msg) => {
        currentProgress = msg
        broadcast('progress', { progress: msg })
      },
      {},
    )
    lastResult = { ...result, reason }
  } catch (err) {
    lastResult = { error: String(err?.message || err), reason }
  } finally {
    scanning = false
    currentProgress = ''
    nextScanAt = Date.now() + SCAN_INTERVAL_MS
    broadcast('done', { result: lastResult, status: status() })
    broadcast('refresh', { at: Date.now() })
    // Tarama bitti: arka planda ilk ürünlerin akakce/cimri karşılaştırmasını tazele
    void updatePriceComparisons(16)
      .then((r) => {
        if (r.updated) broadcast('refresh', { at: Date.now() })
      })
      .catch(() => {})
    scheduleNext(SCAN_INTERVAL_MS)
  }
  return { started: true }
}

function scheduleNext(delay) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    runScan('auto')
  }, Math.max(10_000, delay))
  if (timer.unref) timer.unref()
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Access-Control-Request-Private-Network')
  // Chromium Private Network Access: localhost/LAN kaynaklı WebView veya tarayıcı
  // özel ağdaki API'ye istek atarken preflight'ta bu başlığı arar.
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()
    return
  }

  if (url.pathname === '/api/state' && req.method === 'GET') {
    sendJson(req, res, 200, snapshot())
    return
  }

  if (url.pathname === '/api/scan' && req.method === 'POST') {
    if (scanning) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ started: false, scanning: true, status: status() }))
      return
    }
    runScan('manual')
    res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ started: true }))
    return
  }

  if (url.pathname === '/api/stream' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Private-Network': 'true',
    })
    res.write(`event: hello\ndata: ${JSON.stringify({ status: status() })}\n\n`)
    clients.add(res)
    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n')
      } catch {
        /* ignore */
      }
    }, 20_000)
    req.on('close', () => {
      clearInterval(ping)
      clients.delete(res)
    })
    return
  }

  // Tek ürün için akakce + cimri fiyat karşılaştırması
  const compareMatch = url.pathname.match(/^\/api\/compare\/(.+)$/)
  if (compareMatch && req.method === 'POST') {
    const productId = decodeURIComponent(compareMatch[1])
    try {
      const updated = await updatePriceComparisonFor(productId)
      console.log('[compare]', JSON.stringify(productId), '->', updated ? 'ok' : 'null')
      if (!updated) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ error: 'product not found or no comparison result' }))
        return
      }
      broadcast('refresh', { at: Date.now() })
      sendJson(req, res, 200, { ok: true, product: updated })
    } catch (err) {
      sendJson(req, res, 500, { error: String(err?.message || err) })
    }
    return
  }

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, status: status(), productCount: Object.keys(loadState().products).length }))
    return
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ error: 'not found' }))
})

const HOST = process.env.HOST || '0.0.0.0'
server.listen(PORT, HOST, () => {
  console.log(`[firsat-radar] API http://127.0.0.1:${PORT} (LAN: ${HOST})`)
  const st = loadState()
  const count = Object.keys(st.products).length
  if (AUTO_SCAN && count === 0) {
    console.log('[firsat-radar] veri yok, ilk tarama başlıyor…')
    runScan('initial')
  } else {
    nextScanAt = Date.now() + SCAN_INTERVAL_MS
    scheduleNext(SCAN_INTERVAL_MS)
    console.log(`[firsat-radar] ${count} ürün yüklendi; sonraki tarama ${Math.round(SCAN_INTERVAL_MS / 60000)} dk sonra`)
  }
})
