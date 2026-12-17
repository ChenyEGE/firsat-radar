/** Android köprüsü (window.Android) + web bildirim yedeği */

import type { NotifyConfig, Prefs } from './prefs'

interface AndroidBridge {
  savePrefs(json: string): void
  getPrefs(): string
  hasNotificationPermission(): boolean
  requestNotificationPermission(): void
  syncService(): void
  testNotification(): void
  appVersion(): string
  setSystemBars(statusHex: string, navHex: string, lightStatus: boolean, lightNav: boolean): void
}

declare global {
  interface Window {
    Android?: AndroidBridge
  }
}

export function hasNativeBridge(): boolean {
  return typeof window !== 'undefined' && !!window.Android
}

export function nativeVersion(): string | null {
  try {
    return window.Android?.appVersion() ?? null
  } catch {
    return null
  }
}

/** Ayarları native tarafa yaz (bildirim servisi aynı SharedPreferences'ı okur) */
/** Android durum/gezinme çubuğu renklerini aktif gökyüzü temasına uydur */
export function syncSystemBars(statusHex: string, navHex: string, lightStatus: boolean, lightNav: boolean) {
  try {
    window.Android?.setSystemBars(statusHex, navHex, lightStatus, lightNav)
  } catch {
    /* ignore */
  }
}

export function syncNativePrefs(p: Prefs) {
  try {
    if (!window.Android) return
    window.Android.savePrefs(
      JSON.stringify({
        name: p.name,
        refreshMin: p.refreshMin,
        notifyEnabled: p.notify.enabled,
        minDiscount: p.notify.minDiscount,
        onlyReal: p.notify.onlyReal,
        minDrop: p.notify.minDrop,
        notifySound: p.notify.sound,
        island: p.notify.island,
      }),
    )
  } catch {
    /* ignore */
  }
}

export function notificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  try {
    if (window.Android) {
      return window.Android.hasNotificationPermission() ? 'granted' : 'denied'
    }
    if (typeof Notification === 'undefined') return 'unsupported'
    return Notification.permission
  } catch {
    return 'unsupported'
  }
}

export function requestNotificationPermission() {
  try {
    if (window.Android) {
      window.Android.requestNotificationPermission()
      return
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  } catch {
    /* ignore */
  }
}

/** Test bildirimi: native'de gerçek sistem bildirimi, web'de Notification API veya sayfa içi uyarı */
export function sendTestNotification(config?: NotifyConfig): boolean {
  const pct = config?.minDiscount ?? 15
  try {
    if (window.Android) {
      window.Android.testNotification()
      return true
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('Test: %' + pct + ' indirim · n11', {
        body: 'Test ürünü — akıllı kahve makinesi · ₺1.299 (önce ₺2.199)',
      })
      return true
    }
  } catch {
    /* ignore */
  }
  return false
}
