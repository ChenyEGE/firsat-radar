import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchLive,
  fetchState,
  getMode,
  requestRemoteScan,
  subscribeStream,
  triggerScan as triggerServerScan,
} from '@/data/api'
import { getRefreshMinutes } from '@/data/prefs'
import {
  eventToDeal,
  productToDeal,
  type Deal,
  type DropEvent,
  type Product,
  type Snapshot,
  type ScanStatus,
} from '@/data/types'

/** Flash kartın ekranda kalma süresi (ms) */
export const FLASH_MS = 1900

const EMPTY_STATUS: ScanStatus = {
  scanning: false,
  progress: '',
  nextScanAt: 0,
  intervalMs: 0,
  lastScanAt: 0,
  lastScanDurationMs: 0,
  lastError: null,
  scanCount: 0,
  queries: [],
  marketplaces: [],
}

/**
 * Sunucudaki gerçek tarama motoruna bağlanır:
 * - /api/state ile anlık ürün/fırsat verisini alır
 * - /api/stream (SSE) üzerinden tarama durumunu ve yeni fiyat düşüşlerini dinler
 * - Düşüşleri flash kuyruğuna ve "Son indirimler" listesine ekler
 */
export function useDealRadar() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [status, setStatus] = useState<ScanStatus>(EMPTY_STATUS)
  const [connected, setConnected] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [drops, setDrops] = useState<DropEvent[]>([])
  const [queue, setQueue] = useState<Deal[]>([])
  const [active, setActive] = useState<Deal | null>(null)
  const [paused, setPaused] = useState(false)
  const [mode, setMode] = useState<'remote' | 'server'>(() => getMode())
  const pendingRef = useRef<Set<string>>(new Set())
  const introDoneRef = useRef(false)
  const wasConnectedRef = useRef(false)
  const refreshRef = useRef<() => Promise<void>>(async () => {})
  const snapshotRef = useRef<Snapshot | null>(null)
  /** Bu oturumda görülmüş (flash'ı gösterilmiş) düşüş olayı kimlikleri */
  const seenEventIdsRef = useRef<Set<string>>(new Set())
  const lastLiveGenRef = useRef<number>(0)

  // İlk yükleme
  const refresh = useCallback(async () => {
    try {
      const snap = await fetchState()
      snapshotRef.current = snap
      setSnapshot(snap)
      setStatus(snap.status)
      setDrops((prev) => {
        const seen = new Set(prev.map((d) => d.id))
        const merged = [...prev]
        for (const e of snap.events) {
          if (!seen.has(e.id)) merged.push(e)
          seenEventIdsRef.current.add(e.id)
        }
        return merged.slice(0, 60)
      })
      if (snap.status.remote && snap.generatedAt) lastLiveGenRef.current = snap.generatedAt
      // İlk açılışta en yeni kayıtlı düşüşler kısa flash olarak gösterilir (uygulama canlı görünsün)
      if (!introDoneRef.current && snap.status.remote && snap.events.length > 0) {
        introDoneRef.current = true
        const intro = snap.events
          .slice(0, 2)
          .map((e) => ({ ...eventToDeal(e, e.at + 1), live: false }))
        setQueue((prev) => [...intro, ...prev])
      }
      // Gömülü veriye düşüldüyse (internet yok) ilk açılışta yine de birkaç örnek göster
      if (!introDoneRef.current && snap.status.fallback && snap.events.length > 0) {
        introDoneRef.current = true
        const intro = snap.events.slice(0, 2).map((e) => ({ ...eventToDeal(e, e.at + 1), live: false }))
        setQueue((prev) => [...intro, ...prev])
      }
      setLoadError(null)
    } catch (err) {
      setLoadError(String((err as Error)?.message || err))
    }
  }, [])

  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Sunucu modunda bağlantı yokken (ör. APK gömülü veriye düştüyse) 20 sn'de bir yeniden dene
  useEffect(() => {
    if (mode !== 'server' || connected) return
    const t = setInterval(() => void refresh(), 20_000)
    return () => clearInterval(t)
  }, [mode, connected, refresh])

  // OTOMATİK CANLI MOD: Ayarlardaki "tarama aralığı" (dk) kadar bekleyip GitHub Pages'teki
  // live.json'ı yoklar. Yeni düşüş olayı varsa flash kuyruğuna ekler ve tam görüntüyü tazeler.
  useEffect(() => {
    if (mode !== 'remote') return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastPollAt = Date.now()

    const schedule = (ms: number) => {
      if (stopped) return
      clearTimeout(timer)
      timer = setTimeout(() => void tick(), ms)
    }

    const poll = async () => {
      const live = await fetchLive()
      if (!live || stopped) return
      // Gömülü veriden canlıya geçiş: ilk başarılı yoklamada tam görüntüyü çek
      const statusNow = snapshotRef.current?.status
      if (statusNow?.fallback) {
        await refreshRef.current()
        lastLiveGenRef.current = live.generatedAt
        return
      }
      const fresh = live.events.filter((e) => !seenEventIdsRef.current.has(e.id))
      if (fresh.length > 0) {
        for (const e of fresh) seenEventIdsRef.current.add(e.id)
        setDrops((prev) => {
          const ids = new Set(prev.map((d) => d.id))
          return [...fresh.filter((e) => !ids.has(e.id)), ...prev].slice(0, 60)
        })
        setQueue((prev) => [...prev, ...fresh.slice().reverse().map((e) => eventToDeal(e))])
        await refreshRef.current()
      } else if (live.generatedAt && live.generatedAt !== lastLiveGenRef.current) {
        // Yeni tarama yapılmış ama yeni düşüş yok → fiyatları sessizce güncelle
        await refreshRef.current()
      }
      if (live.generatedAt) lastLiveGenRef.current = live.generatedAt
    }

    const tick = async () => {
      if (stopped) return
      if (typeof document !== 'undefined' && document.hidden) {
        schedule(30_000)
        return
      }
      if (!snapshotRef.current) {
        schedule(3_000)
        return
      }
      await poll()
      lastPollAt = Date.now()
      // İnternet yoksa (gömülü veri) 30 sn'de bir yeniden dene; bağlantı gelince canlıya dön
      if (snapshotRef.current?.status?.fallback) schedule(30_000)
      else schedule(getRefreshMinutes() * 60_000)
    }

    // İlk tarama refresh() ile zaten yapıldı; sonraki kontrol seçilen aralıktan sonra
    schedule(getRefreshMinutes() * 60_000)

    const onVisible = () => {
      if (typeof document !== 'undefined' && !document.hidden && Date.now() - lastPollAt >= getRefreshMinutes() * 60_000) {
        void tick()
      }
    }
    const onPref = () => {
      // Aralık değişti: yeni süreyle planla
      schedule(getRefreshMinutes() * 60_000)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('firsat:prefchange', onPref)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('firsat:prefchange', onPref)
    }
  }, [mode])

  // Detay ekranındaki "fiyat karşılaştırması yenile" sonrası anlık görüntüyü tazele
  useEffect(() => {
    const onRefresh = () => void refresh()
    window.addEventListener('firsat:refresh', onRefresh)
    return () => window.removeEventListener('firsat:refresh', onRefresh)
  }, [refresh])

  // SSE akışı (API adresi değişince yeniden bağlan)
  const [streamKey, setStreamKey] = useState(0)
  useEffect(() => {
    const onApiChange = () => {
      setMode(getMode())
      setConnected(false)
      introDoneRef.current = false
      lastLiveGenRef.current = 0
      setStreamKey((k) => k + 1)
      void refresh()
    }
    window.addEventListener('firsat:apichange', onApiChange)
    return () => window.removeEventListener('firsat:apichange', onApiChange)
  }, [refresh])

  useEffect(() => {
    // Otomatik modda SSE yoktur (statik JSON yoklaması kullanılır); bağlantı hazır sayılır
    if (mode === 'remote') {
      setConnected(true)
      return
    }
    setConnected(false)
    const close = subscribeStream({
      onOpen: () => setConnected(true),
      onError: () => {
        setConnected(false)
        wasConnectedRef.current = false
      },
      onStatus: (s) => {
        const firstConnect = !wasConnectedRef.current
        wasConnectedRef.current = true
        setConnected(true)
        setStatus(s)
        // Bağlantı (yeniden) kurulduysa tam anlık görüntüyü çek
        if (firstConnect) void refreshRef.current()
      },
      onProgress: (progress) => setStatus((prev) => ({ ...prev, scanning: true, progress })),
      onDeal: (evt) => {
        if (pendingRef.current.has(evt.id)) return
        pendingRef.current.add(evt.id)
        setDrops((prev) => [evt, ...prev].slice(0, 60))
        setQueue((prev) => [...prev, eventToDeal(evt)])
      },
      onSnapshot: (snap) => {
        setSnapshot(snap)
        setStatus(snap.status)
      },
      onRefresh: () => {
        void refresh()
      },
    })
    return close
  }, [streamKey, mode])

  // Yeni düşüş geldiğinde ürün listesindeki fiyatları tazele (snapshot'ı yeniden çek)
  useEffect(() => {
    if (drops.length === 0) return
    const t = setTimeout(() => void refresh(), 600)
    return () => clearTimeout(t)
  }, [drops.length, refresh])

  // Kuyruk boşsa sıradaki kartı göster
  useEffect(() => {
    if (!active && queue.length > 0) {
      setActive(queue[0])
      setQueue((prev) => prev.slice(1))
    }
  }, [active, queue])

  // Flash kart süresi — üzerine gelince (paused) sayaç durur
  useEffect(() => {
    if (!active || paused) return
    const timer = setTimeout(() => setActive(null), FLASH_MS)
    return () => clearTimeout(timer)
  }, [active, paused])

  const products = useMemo(() => snapshot?.products ?? [], [snapshot])
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])

  // Son indirimler: düşüş olayları öncelikli, yoksa ürünlerin ilk görülme zamanı
  const feed = useMemo<Deal[]>(() => {
    const map = new Map<string, Deal>()
    for (const p of products) map.set(p.id, productToDeal(p))
    for (const evt of drops) {
      const p = productMap.get(evt.productId)
      if (!p) continue
      map.set(evt.productId, { ...eventToDeal(evt), verdict: p.verdict })
    }
    for (const evt of snapshot?.events ?? []) {
      const p = productMap.get(evt.productId)
      if (!p || map.get(evt.productId)?.at && (map.get(evt.productId)!.at > evt.at)) continue
      if (map.has(evt.productId) && drops.some((d) => d.productId === evt.productId)) continue
      map.set(evt.productId, { ...eventToDeal(evt), verdict: p.verdict, live: false })
    }
    return [...map.values()].sort((a, b) => b.at - a.at)
  }, [products, drops, snapshot, productMap])

  const triggerScan = useCallback(async () => {
    if (getMode() === 'remote') {
      const before = snapshotRef.current?.status?.lastScanAt ?? 0
      // Sunucudaki sürekli döngüye "şimdi tara" sinyali gönder
      await requestRemoteScan()
      // Döngü tetiklemeyi ≤6 sn içinde alır, tarama ~15-40 sn, yayın ~5 sn → 3 dk beklemek yeterli
      const deadline = Date.now() + 180_000
      let started = false
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3500))
        const live = await fetchLive()
        if (live && live.lastScanAt > before) {
          started = true
          break
        }
      }
      await refresh()
      return { started }
    }
    return triggerServerScan()
  }, [refresh])

  return {
    snapshot,
    products,
    productMap,
    feed,
    status,
    connected,
    loadError,
    mode,
    active,
    paused,
    setPaused,
    refresh,
    triggerScan,
  }
}

export type { Product }
