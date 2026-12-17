import type { DropEvent, Snapshot } from './types'

const STORAGE_KEY = 'firsat.apiBase'
const APP_PORT = '8123'

/**
 * Otomatik canlı veri kaynağı: GitHub Actions 15 dakikada bir tarar ve
 * sonucu GitHub Pages'e yayınlar (repo: ChenyEGE/firsat-radar).
 * APK'da kullanıcı hiçbir adres girmez; uygulama bu adresi kendisi kullanır.
 */
export const REMOTE_BASE = 'https://chenyege.github.io/firsat-radar'

/**
 * Anında tarama tetikleme: GitHub Actions içindeki sürekli döngü bu ntfy.sh konusunu
 * dinler; uygulama "scan" mesajı gönderince tarama ~10 sn içinde başlar, sonuç
 * genelde 40-70 sn içinde yayınlanır. Kimlik doğrulama gerektirmez.
 */
export const TRIGGER_TOPIC = 'firsat-radar-f45cbb6c7a9e4d73'

export async function requestRemoteScan(): Promise<boolean> {
  try {
    await fetch(`https://ntfy.sh/${TRIGGER_TOPIC}`, {
      method: 'POST',
      mode: 'no-cors',
      body: 'scan',
      signal: AbortSignal.timeout(6000),
    })
    return true
  } catch {
    return false
  }
}

/** APK/WebView kabuğu içinde miyiz? (yerel assets http://localhost:8123 ile sunulur) */
export function isAppShell(): boolean {
  if (typeof window === 'undefined') return false
  const loc = window.location
  return loc.protocol === 'file:' || loc.port === APP_PORT
}

/** Kullanıcının elle kaydettiği sunucu adresi (boşsa: otomatik mod) */
export function getApiBase(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

/**
 * 'remote': otomatik canlı mod — GitHub Pages'teki veriyi çeker (APK varsayılanı).
 * 'server': web geliştirme sunucusu (/api) veya kullanıcının girdiği sunucu.
 */
export function getMode(): 'remote' | 'server' {
  if (isAppShell() && !getApiBase()) return 'remote'
  return 'server'
}

export function setApiBase(base: string) {
  const clean = base.trim().replace(/\/+$/, '')
  try {
    if (clean) localStorage.setItem(STORAGE_KEY, clean)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('firsat:apichange'))
}

function timeoutSignal(ms: number) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  return { signal: ctrl.signal, done: () => clearTimeout(timer) }
}

/** APK içine gömülü anlık görüntü (internet yokken son çare) */
export async function fetchEmbeddedState(): Promise<Snapshot> {
  const res = await fetch(`./data/state.json?t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Gömülü veri okunamadı (${res.status})`)
  const snap = (await res.json()) as Snapshot
  return {
    ...snap,
    status: { ...snap.status, scanning: false, progress: '', nextScanAt: 0, intervalMs: 0, standalone: true },
  }
}

/** GitHub Pages'teki otomatik canlı görüntü */
export async function fetchRemoteState(): Promise<Snapshot> {
  const t = timeoutSignal(12_000)
  try {
    const res = await fetch(`${REMOTE_BASE}/state.json?t=${Date.now()}`, { cache: 'no-store', signal: t.signal })
    if (!res.ok) throw new Error(`Canlı veri ${res.status}`)
    const snap = (await res.json()) as Snapshot
    return {
      ...snap,
      status: {
        ...snap.status,
        scanning: false,
        progress: '',
        nextScanAt: 0,
        intervalMs: 0,
        standalone: false,
        fallback: false,
        remote: true,
      },
    }
  } finally {
    t.done()
  }
}

export interface LiveInfo {
  generatedAt: number
  lastScanAt: number
  scanCount: number
  events: DropEvent[]
}

/** Hafif canlı dosya: yeni düşüş var mı diye sık sık kontrol edilir (~5-10 KB) */
export async function fetchLive(): Promise<LiveInfo | null> {
  try {
    const t = timeoutSignal(8000)
    try {
      const res = await fetch(`${REMOTE_BASE}/live.json?t=${Date.now()}`, { cache: 'no-store', signal: t.signal })
      if (!res.ok) return null
      return (await res.json()) as LiveInfo
    } finally {
      t.done()
    }
  } catch {
    return null
  }
}

export async function fetchState(): Promise<Snapshot> {
  if (getMode() === 'remote') {
    try {
      return await fetchRemoteState()
    } catch (err) {
      // İnternet yok / Pages erişilemiyor: APK'daki gömülü veriyle devam et
      const snap = await fetchEmbeddedState()
      return {
        ...snap,
        status: {
          ...snap.status,
          standalone: true,
          fallback: true,
          lastError: `Canlı veriye ulaşılamadı (${String((err as Error)?.message || err).slice(0, 60)})`,
        },
      }
    }
  }

  // server modu: yerel API (web) veya kullanıcının girdiği sunucu
  const base = getApiBase() || '/api'
  const t = timeoutSignal(5000)
  try {
    const res = await fetch(`${base}/state`, { cache: 'no-store', signal: t.signal })
    if (!res.ok) throw new Error(`API ${res.status}`)
    const snap = (await res.json()) as Snapshot
    return { ...snap, status: { ...snap.status, standalone: false, fallback: false } }
  } catch (err) {
    if (isAppShell()) {
      const snap = await fetchEmbeddedState()
      return {
        ...snap,
        status: {
          ...snap.status,
          standalone: true,
          fallback: true,
          lastError: `Canlı sunucuya ulaşılamadı (${String((err as Error)?.message || err).slice(0, 60)})`,
        },
      }
    }
    throw err
  } finally {
    t.done()
  }
}

export async function triggerScan(): Promise<{ started: boolean; scanning?: boolean }> {
  if (getMode() === 'remote') {
    // Otomatik modda taramayı GitHub Actions yapar; istemci yalnızca veriyi tazeler
    return { started: false }
  }
  const base = getApiBase() || '/api'
  const res = await fetch(`${base}/scan`, { method: 'POST' })
  if (!res.ok) throw new Error(`API ${res.status}`)
  return await res.json()
}

export interface StreamHandlers {
  onDeal?: (evt: { id: string; productId: string; price: number; oldPrice: number; discountPct: number; at: number }) => void
  onStatus?: (status: Snapshot['status']) => void
  onProgress?: (progress: string) => void
  onSnapshot?: (snap: Snapshot) => void
  onRefresh?: () => void
  onOpen?: () => void
  onError?: () => void
}

/** Sunucudaki SSE akışına bağlan (yalnız server modu); otomatik modda SSE yoktur. */
export function subscribeStream(handlers: StreamHandlers): () => void {
  if (getMode() !== 'server') return () => {}
  const es = new EventSource(`${getApiBase() || '/api'}/stream`)
  es.onopen = () => handlers.onOpen?.()
  es.onerror = () => handlers.onError?.()
  es.addEventListener('hello', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data)
      if (data.status) handlers.onStatus?.(data.status)
    } catch {
      /* ignore */
    }
  })
  es.addEventListener('status', (e) => {
    try {
      handlers.onStatus?.(JSON.parse((e as MessageEvent).data))
    } catch {
      /* ignore */
    }
  })
  es.addEventListener('progress', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data)
      if (data.progress) handlers.onProgress?.(data.progress)
    } catch {
      /* ignore */
    }
  })
  es.addEventListener('deal', (e) => {
    try {
      handlers.onDeal?.(JSON.parse((e as MessageEvent).data))
    } catch {
      /* ignore */
    }
  })
  es.addEventListener('refresh', () => {
    handlers.onRefresh?.()
  })
  es.addEventListener('snapshot', (e) => {
    try {
      handlers.onSnapshot?.(JSON.parse((e as MessageEvent).data))
    } catch {
      /* ignore */
    }
  })
  return () => es.close()
}
