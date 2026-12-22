/** Uygulama tercihleri (cihazda saklanır; Android köprüsü varsa oraya da yazılır) */

import { syncNativePrefs } from './notify'

export type ThemeKey = 'morning' | 'day' | 'afternoon' | 'evening' | 'night'
export type ThemeMode = 'auto' | ThemeKey

export interface NotifyConfig {
  enabled: boolean
  /** Bildirim için en az indirim yüzdesi */
  minDiscount: number
  /** Yalnızca "gerçek fırsat" kararı verilen ürünler için bildirim */
  onlyReal: boolean
  /** Bildirim için en az TL düşüş */
  minDrop: number
  /** Özel "Fırsat" bildirim sesi çalsın mı */
  sound: boolean
  /** Ada (Dynamic Island) tarzı kompakt anlık düşüş bildirimi */
  island: boolean
}

export interface Prefs {
  /** Uygulama / site adı (Ayarlar'dan değiştirilebilir) */
  appName: string
  name: string
  refreshMin: number
  themeMode: ThemeMode
  notify: NotifyConfig
}

export const REFRESH_OPTIONS = [2, 5, 10, 15, 30, 60] as const
export const DEFAULT_REFRESH_MIN = 2

/** Ürün listesi sütun sayısı (1 = tek sıra, 2 = iki sütun, 4 = dört sütun sıkı grid) */
export type GridCols = 1 | 2 | 4
export function getGridCols(): GridCols {
  try {
    const v = Number(localStorage.getItem('firsat.gridCols'))
    if (v === 1 || v === 2 || v === 4) return v
  } catch {
    /* ignore */
  }
  // Varsayılan: 2 sütun (Akakçe / Epey mobil listeleri gibi)
  return 2
}
export function setGridCols(v: GridCols) {
  try {
    localStorage.setItem('firsat.gridCols', String(v))
  } catch {
    /* ignore */
  }
}
export const DEFAULT_NAME = 'Ceyhan'
export const DEFAULT_APP_NAME = 'Fırsat Radarı'

/** Kaydedilen (kalp) ürün kimlikleri */
export function getFavs(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem('firsat.favs') || '[]')
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
export function saveFavs(ids: string[]) {
  try {
    localStorage.setItem('firsat.favs', JSON.stringify(ids.slice(0, 200)))
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('firsat:favchange'))
}

export const DEFAULT_NOTIFY: NotifyConfig = {
  enabled: true,
  minDiscount: 10,
  onlyReal: false,
  minDrop: 0,
  sound: true,
  island: true,
}

const DEFAULTS: Prefs = {
  appName: DEFAULT_APP_NAME,
  name: DEFAULT_NAME,
  refreshMin: DEFAULT_REFRESH_MIN,
  themeMode: 'auto',
  notify: DEFAULT_NOTIFY,
}

function readRaw(): Prefs {
  try {
    const appName = localStorage.getItem('firsat.appName')
    const name = localStorage.getItem('firsat.name')
    const refreshMin = Number(localStorage.getItem('firsat.refreshMin'))
    const themeMode = (localStorage.getItem('firsat.themeMode') || 'auto') as ThemeMode
    const nRaw = localStorage.getItem('firsat.notify')
    const n = nRaw ? (JSON.parse(nRaw) as Partial<NotifyConfig>) : {}
    return {
      appName: appName?.trim() || DEFAULTS.appName,
      name: name || DEFAULTS.name,
      refreshMin: Number.isFinite(refreshMin) && refreshMin >= 1 ? refreshMin : DEFAULTS.refreshMin,
      themeMode: ['auto', 'morning', 'day', 'afternoon', 'evening', 'night'].includes(themeMode)
        ? themeMode
        : 'auto',
      notify: {
        enabled: n.enabled ?? DEFAULTS.notify.enabled,
        minDiscount: clampNum(n.minDiscount, 0, 90, DEFAULTS.notify.minDiscount),
        onlyReal: n.onlyReal ?? DEFAULTS.notify.onlyReal,
        minDrop: clampNum(n.minDrop, 0, 10000, DEFAULTS.notify.minDrop),
        sound: n.sound ?? DEFAULTS.notify.sound,
        island: n.island ?? DEFAULTS.notify.island,
      },
    }
  } catch {
    return { ...DEFAULTS, notify: { ...DEFAULTS.notify } }
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number) {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function getPrefs(): Prefs {
  return readRaw()
}

export function savePrefs(partial: Partial<Prefs>) {
  const cur = readRaw()
  const next: Prefs = {
    ...cur,
    ...partial,
    notify: { ...cur.notify, ...(partial.notify || {}) },
  }
  try {
    localStorage.setItem('firsat.appName', next.appName)
    localStorage.setItem('firsat.name', next.name)
    localStorage.setItem('firsat.refreshMin', String(next.refreshMin))
    localStorage.setItem('firsat.themeMode', next.themeMode)
    localStorage.setItem('firsat.notify', JSON.stringify(next.notify))
  } catch {
    /* ignore */
  }
  syncNativePrefs(next)
  window.dispatchEvent(new CustomEvent('firsat:prefchange'))
  return next
}

/** Eski API uyumluluğu */
export function getRefreshMinutes(): number {
  return readRaw().refreshMin
}

export function setRefreshMinutes(min: number) {
  savePrefs({ refreshMin: Math.max(1, Math.round(min)) })
}

export const THEME_OPTIONS: { key: ThemeKey; label: string; greeting: string }[] = [
  { key: 'morning', label: 'Sabah', greeting: 'Günaydın' },
  { key: 'day', label: 'Gündüz', greeting: 'Merhaba' },
  { key: 'afternoon', label: 'Öğleden sonra', greeting: 'Tünaydın' },
  { key: 'evening', label: 'Akşam', greeting: 'İyi akşamlar' },
  { key: 'night', label: 'Gece', greeting: 'İyi geceler' },
]
