import { useEffect, useState } from 'react'
import { getPrefs, type ThemeKey, type ThemeMode } from '@/data/prefs'
import { syncSystemBars } from '@/data/notify'

export interface DayInfo {
  key: ThemeKey
  greeting: string
  periodLabel: string
}

/** Saate göre selamlama + tema dönemi */
export function dayInfoForHour(hour: number): DayInfo {
  if (hour >= 5 && hour < 11) return { key: 'morning', greeting: 'Günaydın', periodLabel: 'Sabah' }
  if (hour >= 11 && hour < 14) return { key: 'day', greeting: 'Merhaba', periodLabel: 'Gündüz' }
  if (hour >= 14 && hour < 18) return { key: 'afternoon', greeting: 'Tünaydın', periodLabel: 'Öğleden sonra' }
  if (hour >= 18 && hour < 22) return { key: 'evening', greeting: 'İyi akşamlar', periodLabel: 'Akşam' }
  return { key: 'night', greeting: 'İyi geceler', periodLabel: 'Gece' }
}

export function resolveTheme(mode: ThemeMode, hour: number): ThemeKey {
  return mode === 'auto' ? dayInfoForHour(hour).key : mode
}

/** Dakikada bir güncellenen saat + tercih edilen tema modu (cihazda saklanır) */
export function useDayTheme() {
  const [now, setNow] = useState(() => new Date())
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getPrefs().themeMode)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 30_000)
    const onPref = () => setThemeMode(getPrefs().themeMode)
    const onVis = () => {
      if (!document.hidden) {
        tick()
        onPref()
      }
    }
    window.addEventListener('firsat:prefchange', onPref)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      window.removeEventListener('firsat:prefchange', onPref)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  // Test / önizleme için ?theme=morning gibi doğrudan tema seçimi
  const forced =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('theme') : null
  const validForced = ['morning', 'day', 'afternoon', 'evening', 'night'].includes(forced || '') ? (forced as ThemeKey) : null

  const hour = now.getHours()
  const dayInfo = dayInfoForHour(hour)
  const theme: ThemeKey = validForced || resolveTheme(themeMode, hour)
  const isDark = theme === 'night'

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.classList.toggle('dark', isDark)
    const meta = document.querySelector('meta[name="theme-color"]')
    const skyTop: Record<ThemeKey, string> = {
      morning: '#ff9d6c',
      day: '#7fbdf8',
      afternoon: '#ffb765',
      evening: '#6a5ae0',
      night: '#070a1e',
    }
    if (meta) meta.setAttribute('content', skyTop[theme])
    // Android: durum çubuğu gökyüzünün üst rengi, gezinme çubuğu sayfa zemini
    const bg: Record<ThemeKey, string> = {
      morning: '#FDF4EE',
      day: '#F3F4F7',
      afternoon: '#FBF5EC',
      evening: '#F8F2F9',
      night: '#0B0D1B',
    }
    syncSystemBars(skyTop[theme], bg[theme], !isDark, !isDark)
  }, [theme, isDark])

  return { now, dayInfo, theme, themeMode, isDark }
}
