export type Verdict = 'real' | 'suspicious' | 'unverified'
export type MarketplaceId = 'trendyol' | 'hepsiburada' | 'amazon' | 'n11'
export type CategoryId =
  | 'elektronik'
  | 'ev'
  | 'moda'
  | 'kozmetik'
  | 'bebek'
  | 'spor'
  | 'oyuncak'

export type IconKey =
  | 'coffee'
  | 'headphones'
  | 'vacuum'
  | 'blender'
  | 'shoe'
  | 'dropper'
  | 'toy'
  | 'pan'
  | 'shirt'
  | 'earbuds'
  | 'baby'
  | 'hair'
  | 'robot'
  | 'watch'
  | 'glass'
  | 'jacket'

export interface PricePoint {
  t: number
  price: number
}

export interface Marketplace {
  id: MarketplaceId
  name: string
  short: string
  color: string
  bg: string
  domain: string
}

export interface Category {
  id: CategoryId
  name: string
}

export interface PriceCompareResult {
  best?: { site: 'akakce' | 'cimri'; price: number; url?: string; name?: string }
  all?: { site: 'akakce' | 'cimri'; price: number; url?: string; name?: string }[]
  updatedAt?: number
}

export interface Product {
  id: string
  name: string
  brand: string
  category: CategoryId
  marketplace: MarketplaceId
  icon: IconKey
  tone: [string, string]
  image: string
  url: string
  query: string
  history: PricePoint[]
  currentPrice: number
  oldPrice: number
  discountPct: number
  low90: number
  low180: number
  median90: number
  avg30: number
  fakeScore: number
  verdict: Verdict
  aboveLowPct: number
  appearsAt: number
  lastSeenAt: number
  priceUpdatedAt: number
  hasRealHistory: boolean
  hook: string
  priceCompare?: PriceCompareResult | null
}

export interface Deal {
  id: string
  productId: string
  price: number
  oldPrice: number
  discountPct: number
  verdict: Verdict
  at: number
  live: boolean
}

export interface DropEvent {
  id: string
  type?: 'drop'
  productId: string
  price: number
  oldPrice: number
  discountPct: number
  at: number
}

export interface ScanStatus {
  scanning: boolean
  progress: string
  nextScanAt: number
  intervalMs: number
  lastScanAt: number
  lastScanDurationMs: number
  lastError: string | null
  scanCount: number
  queries: string[]
  marketplaces: MarketplaceId[]
  standalone?: boolean
  fallback?: boolean
  remote?: boolean
  lastResult?: {
    scanned: number
    found: number
    failed: number
    durationMs: number
    products: number
    errors: string[]
    reason?: string
  } | null
}

export interface Snapshot {
  generatedAt: number
  status: ScanStatus
  products: Product[]
  events: DropEvent[]
}

export const MARKETPLACES: Record<MarketplaceId, Marketplace> = {
  trendyol: { id: 'trendyol', name: 'Trendyol', short: 'TY', color: '#ff7a1a', bg: 'rgba(255,122,26,0.14)', domain: 'trendyol.com' },
  hepsiburada: { id: 'hepsiburada', name: 'Hepsiburada', short: 'HB', color: '#ff8a3d', bg: 'rgba(255,138,61,0.14)', domain: 'hepsiburada.com' },
  amazon: { id: 'amazon', name: 'Amazon TR', short: 'AMZ', color: '#ffb547', bg: 'rgba(255,181,71,0.14)', domain: 'amazon.com.tr' },
  n11: { id: 'n11', name: 'N11', short: 'N11', color: '#d06bff', bg: 'rgba(208,107,255,0.14)', domain: 'n11.com' },
}

export const CATEGORIES: Record<CategoryId, Category> = {
  elektronik: { id: 'elektronik', name: 'Elektronik' },
  ev: { id: 'ev', name: 'Ev & Yaşam' },
  moda: { id: 'moda', name: 'Moda' },
  kozmetik: { id: 'kozmetik', name: 'Kozmetik' },
  bebek: { id: 'bebek', name: 'Bebek' },
  spor: { id: 'spor', name: 'Spor' },
  oyuncak: { id: 'oyuncak', name: 'Oyuncak' },
}

export function productToDeal(product: Product): Deal {
  return {
    id: `p-${product.id}`,
    productId: product.id,
    price: product.currentPrice,
    oldPrice: product.oldPrice,
    discountPct: product.discountPct,
    verdict: product.verdict,
    at: product.priceUpdatedAt || product.lastSeenAt || product.appearsAt,
    live: false,
  }
}

export function eventToDeal(evt: DropEvent, now = Date.now()): Deal {
  return {
    id: evt.id,
    productId: evt.productId,
    price: evt.price,
    oldPrice: evt.oldPrice,
    discountPct: evt.discountPct,
    verdict: 'unverified',
    at: evt.at,
    live: now - evt.at < 10 * 60_000,
  }
}

export const VERDICT_META: Record<Verdict, { label: string; short: string; color: string }> = {
  real: { label: 'Gerçek fırsat', short: 'Gerçek', color: '#b8f24a' },
  suspicious: { label: 'Şüpheli indirim', short: 'Şüpheli', color: '#ffb547' },
  unverified: { label: 'Doğrulanmadı', short: 'Doğrulanmadı', color: '#7fb8ff' },
}

export function formatTL(value: number) {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: value >= 1000 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(value)
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat('tr-TR').format(value)
}

export function timeAgo(at: number, now = Date.now()) {
  const diff = Math.max(0, now - at)
  const min = Math.floor(diff / 60_000)
  if (min < 1) return 'az önce'
  if (min < 60) return `${min} dk önce`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} sa önce`
  return `${Math.floor(h / 24)} gün önce`
}

export function formatDate(t: number, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) {
  return new Intl.DateTimeFormat('tr-TR', opts).format(new Date(t))
}

export function formatDateTime(t: number) {
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(t))
}
