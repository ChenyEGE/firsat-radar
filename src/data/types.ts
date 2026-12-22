export type Verdict = 'real' | 'suspicious' | 'unverified'
export type MarketplaceId =
  | 'trendyol'
  | 'hepsiburada'
  | 'amazon'
  | 'n11'
  | 'pazarama'
  | 'mediamarkt'
  | 'defacto'
  | 'pttavm'
  | 'teknosa'
/** Kategori listesi sınırsızdır: sunucu kategori etiketini serbest metin olarak üretir */
export type CategoryId = string
/** İkon anahtarı serbesttir; bilinmeyen ikonlar için yedek ikon kullanılır */
export type IconKey = string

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

export interface CompareSeller {
  site?: string
  /** Satıcı / mağaza adı (Amazon Türkiye, n11, Hepsiburada...) */
  seller?: string
  price: number
  shipping?: number
  /** Kargo dahil toplam */
  total?: number
  freeShipping?: boolean
  url?: string
  name?: string
}

export interface PriceCompareResult {
  best?: CompareSeller
  all?: CompareSeller[]
  akakce?: {
    name?: string
    pageTitle?: string
    url?: string
    discount?: number
    matchScore?: number
    /** Akakçe'deki toplam satıcı sayısı */
    sellerCount?: number
  } | null
  query?: string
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

/** Akakçe aktif kampanyası (api6.akakce.com/campaign/active?v=v2) */
export interface Campaign {
  id: string
  source: 'akakce'
  title: string
  image: string
  imageDesktop?: string
  vendorLogo?: string
  storeSlug?: string
  storeName?: string
  dateRange?: string
  startAt?: number | null
  endAt?: number | null
  url: string
  external?: boolean
  color?: string
  vdCode?: number | null
  section?: string
}

/** Fırsat ürününün GERÇEK fiyat geçmişinden çıkarılan karar (server/deal-insights.mjs) */
export interface DealInsight {
  verdict: Verdict
  /** Şişirme riski 0-100 (42 üzeri şüpheli) */
  fakeScore: number
  hook: string
  /** Gerçek fiyat kaydı sayısı */
  points: number
  spanDays: number
  low90: number
  low180: number
  median90: number
  avg30: number
  /** Son 20 gündeki en yüksek fiyat (indirim öncesi zirve) */
  peak20: number
  aboveLowPct: number
  /** Son 30 günün tipik (medyan) fiyatı — indirim oranının referansı */
  peak30?: number
  /** Son 30 günün tipik (medyan) fiyatına göre indirim yüzdesi (ör. %32 indirim) */
  dropPct?: number
  /** Fiyatın en son düştüğü gün (gün başı, ms) — "Son indirimler" için */
  droppedAt?: number | null
  /** O günkü düşüş yüzdesi */
  lastDropPct?: number
  /** Gerçek fiyat geçmişi: [timestamp, fiyat] (artan sırada) */
  history: [number, number][]
  updatedAt: number
}

/** Akakçe "Son Yakalanan İndirimler" (api6.akakce.com/home/lastDiscounts?v=v4) */
export interface AkakceDiscount {
  insight?: DealInsight
  /** İlk kez listeye girdiği zaman */
  firstSeenAt?: number
  id: string
  source?: 'akakce'
  /** 'son' = son yakalanan indirim, 'sepette' = sepette indirimle en ucuz */
  tag?: 'son' | 'sepette'
  code: string
  name: string
  brand: string
  category?: string
  price: number | null
  image: string
  url: string
  dropRatio: number
  sellerCount: number
  badge: string
  badgeTone?: string
  hasSpotCampaign?: boolean
  unitPrice?: number | null
  unit?: string
}

/** Epey "Fırsat Ürünler" (epey.com/firsat-urunler – Cloudflare, gerçek tarayıcı) */
export interface EpeyDeal {
  insight?: DealInsight
  firstSeenAt?: number
  id: string
  source: 'epey'
  name: string
  category: string
  price: number
  image: string
  url: string
  sellerCount: number | null
  offerCount: number | null
  sitesText?: string
}

export interface Snapshot {
  generatedAt: number
  status: ScanStatus
  products: Product[]
  events: DropEvent[]
  campaigns?: Campaign[]
  akakceDeals?: AkakceDiscount[]
  akakceDiscounts?: AkakceDiscount[]
  epeyDeals?: EpeyDeal[]
  epeyTotal?: number
  campaignsUpdatedAt?: number
}

export const MARKETPLACES: Record<MarketplaceId, Marketplace> = {
  trendyol: { id: 'trendyol', name: 'Trendyol', short: 'TY', color: '#ff7a1a', bg: 'rgba(255,122,26,0.14)', domain: 'trendyol.com' },
  hepsiburada: { id: 'hepsiburada', name: 'Hepsiburada', short: 'HB', color: '#ff8a3d', bg: 'rgba(255,138,61,0.14)', domain: 'hepsiburada.com' },
  amazon: { id: 'amazon', name: 'Amazon TR', short: 'AMZ', color: '#ffb547', bg: 'rgba(255,181,71,0.14)', domain: 'amazon.com.tr' },
  n11: { id: 'n11', name: 'N11', short: 'N11', color: '#d06bff', bg: 'rgba(208,107,255,0.14)', domain: 'n11.com' },
  pazarama: { id: 'pazarama', name: 'Pazarama', short: 'PZR', color: '#7c5cff', bg: 'rgba(124,92,255,0.14)', domain: 'pazarama.com' },
  mediamarkt: { id: 'mediamarkt', name: 'MediaMarkt', short: 'MM', color: '#e2001a', bg: 'rgba(226,0,26,0.12)', domain: 'mediamarkt.com.tr' },
  defacto: { id: 'defacto', name: 'DeFacto', short: 'DF', color: '#2757d9', bg: 'rgba(39,87,217,0.14)', domain: 'defacto.com.tr' },
  pttavm: { id: 'pttavm', name: 'PttAVM', short: 'PTT', color: '#c79a12', bg: 'rgba(199,154,18,0.14)', domain: 'pttavm.com' },
  teknosa: { id: 'teknosa', name: 'Teknosa', short: 'TKN', color: '#f58220', bg: 'rgba(245,130,32,0.14)', domain: 'teknosa.com' },
}

/** Eski kayıtlardaki kısa kategori kimliklerini görünen ada çevirir; yeni etiketler olduğu gibi döner */
const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  elektronik: 'Elektronik',
  ev: 'Ev & Yaşam',
  moda: 'Moda',
  kozmetik: 'Kozmetik',
  bebek: 'Bebek',
  spor: 'Spor',
  oyuncak: 'Oyuncak',
}

export function categoryLabel(category: string): string {
  return LEGACY_CATEGORY_LABELS[category] || category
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
