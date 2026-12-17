/** Uygulama tercihleri (cihazda saklanır) */

const REFRESH_KEY = 'firsat.refreshMin'
export const REFRESH_OPTIONS = [5, 10, 15, 30, 60] as const
export const DEFAULT_REFRESH_MIN = 5

/** Otomatik veri yenileme/tarama aralığı (dakika) */
export function getRefreshMinutes(): number {
  try {
    const v = Number(localStorage.getItem(REFRESH_KEY))
    if (Number.isFinite(v) && v >= 1) return v
  } catch {
    /* ignore */
  }
  return DEFAULT_REFRESH_MIN
}

export function setRefreshMinutes(min: number) {
  try {
    localStorage.setItem(REFRESH_KEY, String(Math.max(1, Math.round(min))))
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('firsat:prefchange'))
}
