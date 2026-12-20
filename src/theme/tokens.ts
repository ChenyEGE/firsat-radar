/**
 * Fırsat Radarı — tasarım token'ları (tek kaynak, TS tarafı).
 *
 * Renkler CSS değişkenleri olarak `theme/themes.css` içinde tanımlıdır ve
 * bileşenler bunları Tailwind sınıflarıyla (`bg-card`, `text-ink`, `bg-coral`…)
 * tüketir. Bu dosya ise ölçekleri (tipografi, boşluk, köşe, gölge, hareket) ve
 * TS içinde hesaplama gerektiren anlamsal sabitleri tutar.
 *
 * Kurallar:
 *  - 4/8 px ritmi: boşluklar SPACE'ten, tipografi TYPE'tan seçilir.
 *  - Sabit hex yalnızca burada / themes.css içinde bulunur.
 *  - Dokunma hedefi en az 44 px (TOUCH.min).
 */

export const SPACE = {
  /** 4px */
  xxs: 4,
  /** 8px */
  xs: 8,
  /** 12px */
  sm: 12,
  /** 16px */
  md: 16,
  /** 20px */
  lg: 20,
  /** 24px */
  xl: 24,
  /** 32px */
  xxl: 32,
  /** 40px */
  xxxl: 40,
} as const

/** Tipografi ölçeği (px). Tailwind karşılığı parantez içinde. */
export const TYPE = {
  /** 28 / 1.04 / -0.045em — ekran başlığı (selamlama) */
  display: { size: 28, line: 1.04, tracking: '-0.045em' },
  /** 22 / 1.12 / -0.035em — detay başlığı */
  h1: { size: 22, line: 1.12, tracking: '-0.035em' },
  /** 18 / 1.2 / -0.03em — bölüm başlığı */
  h2: { size: 18, line: 1.2, tracking: '-0.03em' },
  /** 15 / 1.3 / -0.02em — kart başlığı */
  title: { size: 15, line: 1.3, tracking: '-0.02em' },
  /** 13 / 1.45 — gövde */
  body: { size: 13, line: 1.45, tracking: '-0.01em' },
  /** 12 / 1.4 — ikincil metin */
  caption: { size: 12, line: 1.4, tracking: '-0.01em' },
  /** 11 / 1.2 / 0.06em — etiket (büyük harf) */
  label: { size: 11, line: 1.2, tracking: '0.06em' },
  /** 19 / 1 — fiyat */
  price: { size: 19, line: 1, tracking: '-0.035em' },
  /** 30 / 1 — detay fiyatı */
  priceLg: { size: 30, line: 1, tracking: '-0.045em' },
} as const

/** Köşe yarıçapları (px) — yumuşak, tutarlı. */
export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const

/** Gölgeler — CSS değişkeni eşdeğerleriyle. */
export const ELEVATION = {
  card: 'var(--shadow-card)',
  float: 'var(--shadow-float)',
  sheet: 'var(--shadow-sheet)',
} as const

/** Hareket — süre (ms) ve easing. prefers-reduced-motion'a CSS'te saygı gösterilir. */
export const MOTION = {
  fast: 140,
  base: 220,
  slow: 360,
  easeOut: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

/** Dokunma hedefleri — Apple HIG / Material asgari 44 px. */
export const TOUCH = {
  /** Görsel olarak daha küçük olabilir ama tıklanabilir alan bu kadar olmalı */
  min: 44,
} as const

/** Yerleşim sabitleri. */
export const LAYOUT = {
  /** İçerik sütunu genişliği */
  maxWidth: 1152,
  /** Mobil yatay kenar boşluğu */
  gutter: 16,
  /** Alt yüzen bar için içerik alt boşluğu */
  dockSpace: 112,
} as const

/** Karar (verdict) stilleri — renkler CSS değişkenlerinden okunur. */
export const VERDICT = {
  real: {
    label: 'Gerçek fırsat',
    short: 'Gerçek',
    tone: 'success',
    /** bg: var(--signal), fg: var(--signal-foreground) */
    color: 'var(--signal)',
    on: 'var(--signal-foreground)',
    soft: 'color-mix(in srgb, var(--signal) 12%, transparent)',
  },
  suspicious: {
    label: 'Şüpheli indirim',
    short: 'Şüpheli',
    tone: 'warning',
    color: 'var(--warn)',
    on: 'var(--warn-foreground)',
    soft: 'color-mix(in srgb, var(--warn) 12%, transparent)',
  },
  unverified: {
    label: 'Doğrulanmadı',
    short: 'Doğrulanmadı',
    tone: 'info',
    color: 'var(--info)',
    on: 'var(--info-foreground)',
    soft: 'color-mix(in srgb, var(--info) 12%, transparent)',
  },
} as const

export type VerdictKey = keyof typeof VERDICT

/** Anlamsal tonlar — Badge / Button / Toast için ortak eşleme. */
export const TONE = {
  accent: { bg: 'var(--coral)', fg: 'var(--coral-foreground)', soft: 'var(--coral-soft)' },
  success: { bg: 'var(--signal)', fg: 'var(--signal-foreground)', soft: 'var(--signal-soft)' },
  warning: { bg: 'var(--warn)', fg: 'var(--warn-foreground)', soft: 'var(--warn-soft)' },
  info: { bg: 'var(--info)', fg: 'var(--info-foreground)', soft: 'var(--info-soft)' },
  danger: { bg: 'var(--hot)', fg: 'var(--hot-foreground)', soft: 'var(--hot-soft)' },
  neutral: { bg: 'var(--foreground)', fg: 'var(--background)', soft: 'var(--surface)' },
} as const

export type ToneKey = keyof typeof TONE

/** Ruh hali (mood) meta bilgisi: selamlama + gökyüzü üst rengi (durum çubuğu için). */
export const MOOD = {
  morning: { greeting: 'Günaydın', period: 'Sabah', skyTop: '#FF9D6C', ground: '#FDF4EE', dark: false },
  day: { greeting: 'Merhaba', period: 'Gündüz', skyTop: '#7FBDF8', ground: '#F3F4F7', dark: false },
  afternoon: { greeting: 'Tünaydın', period: 'Öğleden sonra', skyTop: '#FFB765', ground: '#FBF5EC', dark: false },
  evening: { greeting: 'İyi akşamlar', period: 'Akşam', skyTop: '#6A5AE0', ground: '#F8F2F9', dark: false },
  night: { greeting: 'İyi geceler', period: 'Gece', skyTop: '#070A1E', ground: '#0B0D1B', dark: true },
} as const

export type MoodKey = keyof typeof MOOD
