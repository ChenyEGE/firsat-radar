import { ArrowUpRight, Clock, Flame, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import { formatTL, type AkakceDiscount, type DealInsight, type EpeyDeal, type PricePoint, type Verdict } from '@/data/types'
import { mainCategory } from '@/data/categories'
import { FavButton } from '@/components/DealCard'
import { Sparkline } from '@/components/Sparkline'
import { cn } from '@/lib/utils'

/**
 * Birleşik fırsat ürünü: Akakçe (son yakalanan indirimler + sepette indirimle en ucuz) ve
 * Epey (fırsat ürünler) aynı listede gösterilir.
 *
 * Tek bakışta kaynak: görselin sol üstünde HER KARTTA sabit renkli kaynak etiketi
 *   [akakçe] = mor (#6a3fe0) · [epey] = kiremit (#c2502c)
 * Tek bakışta indirim: yanında yeşil [%12 indirim] etiketi (gerçek fiyat geçmişindeki
 *   son 30 günün tipik (medyan) fiyatına göre — Akakçe ve Epey için ortak) + karta özel şerit
 *   ("Sepette 200 TL ↓" mor, "8.871 TL kaçtı!" kırmızı).
 * Sağ altta gerçek fiyat geçmişinden mini grafik (Sparkline), altta karar rozeti.
 */
export interface UnifiedDeal {
  key: string
  source: 'akakce' | 'epey'
  name: string
  price: number | null
  image: string
  url: string
  /** Karta özel şerit: "Sepette 200 TL ↓", "8.871 TL kaçtı!" */
  badge: string
  /** 'discount' = yeşil düşüş, 'red' = "kaçtı", 'sepette' = mor sepette indirim */
  badgeKind: 'discount' | 'sepette' | 'red' | 'none'
  /** Ana kategori (Elektronik, Ev & Yaşam…) — karolar ve filtreler bunu kullanır */
  category: string
  /** Kaynak sitenin alt kategorisi (Televizyon, Kulaklık…) — kartta küçük yazı */
  subCategory: string
  /** İlk kez listeye girdiği zaman (ilk görülme) */
  listedAt: number
  brand: string
  sellerCount: number
  /** "+22 FİYAT" (Akakçe) / "7 site, 8 fiyat" (Epey) */
  offerText: string
  /** "3sa önce" gibi zaman rozeti (Akakçe son düşüşler) */
  timeText: string
  /** İndirim oranı (%) — son 30 günün tipik (medyan) fiyatına göre, iki kaynakta da gerçek geçmişten */
  dropRatio: number
  /** Fiyatın en son düştüğü gün (ms) */
  droppedAt: number | null
  /** Gerçek fiyat geçmişi + karar (sunucudan) */
  insight?: DealInsight
}

export function fromAkakce(d: AkakceDiscount): UnifiedDeal {
  const isSon = d.tag === 'son'
  let badge = ''
  let badgeKind: UnifiedDeal['badgeKind'] = 'none'
  if (d.badge && /kaçtı/i.test(d.badge)) {
    badge = d.badge
    badgeKind = 'red'
  } else if (d.badge && /sepette/i.test(d.badge)) {
    badge = d.badge
    badgeKind = 'sepette'
  } else if (isSon && !d.badge) {
    badge = d.dropRatio ? `%${d.dropRatio} düşüş` : ''
    badgeKind = d.dropRatio ? 'discount' : 'none'
  }
  const dropRatio = d.insight?.dropPct != null ? d.insight.dropPct : d.dropRatio || 0
  return {
    key: d.id,
    source: 'akakce',
    name: d.name,
    price: d.price,
    image: d.image,
    url: d.url,
    badge,
    badgeKind,
    category: mainCategory(d.category),
    subCategory: d.category || 'Diğer',
    listedAt: d.firstSeenAt || 0,
    brand: d.brand || '',
    sellerCount: d.sellerCount || 0,
    offerText: d.sellerCount ? `+${d.sellerCount} FİYAT` : '',
    timeText: isSon && d.badge && !/^şimdi$/i.test(d.badge) ? d.badge : '',
    dropRatio,
    droppedAt: d.insight?.droppedAt ?? null,
    insight: d.insight,
  }
}

export function fromEpey(d: EpeyDeal): UnifiedDeal {
  const dropRatio = d.insight?.dropPct != null ? d.insight.dropPct : 0
  return {
    key: d.id,
    source: 'epey',
    name: d.name,
    price: d.price,
    image: d.image,
    url: d.url,
    badge: '',
    badgeKind: 'none',
    category: mainCategory(d.category),
    subCategory: d.category || 'Diğer',
    listedAt: d.firstSeenAt || 0,
    brand: '',
    sellerCount: d.sellerCount || 0,
    offerText: d.sitesText || (d.offerCount ? `${d.sellerCount ?? 0} site, ${d.offerCount} fiyat` : ''),
    timeText: '',
    dropRatio,
    droppedAt: d.insight?.droppedAt ?? null,
    insight: d.insight,
  }
}

/** Sabit kaynak renkleri (tek bakışta ayırt etmek için) */
export const SOURCE_VIEW = {
  akakce: { name: 'Akakçe', short: 'akakçe', color: '#6a3fe0', soft: '#f0ebff', ring: 'rgba(106,63,224,0.22)' },
  epey: { name: 'Epey', short: 'epey', color: '#c2502c', soft: '#fdeee8', ring: 'rgba(194,80,44,0.28)' },
} as const

const RIBBON: Record<UnifiedDeal['badgeKind'], { bg: string; fg: string }> = {
  sepette: { bg: '#f0ebff', fg: '#5c33d6' },
  discount: { bg: '#e3f4ec', fg: '#177a43' },
  red: { bg: '#ffe9e9', fg: '#c93a3a' },
  none: { bg: '#f1ece3', fg: '#4f4b44' },
}

const DAY_MS = 86_400_000

/**
 * "En son ne zaman düştü" etiketi — HER kartta gösterilir.
 * Göreli ifadeler: "şimdi düştü" · "12 dakika önce düştü" · "4 saat önce düştü" ·
 * "1 gün önce düştü" · "2 gün önce düştü" …
 * (Düşüş günü kaynaktan gün başı olarak gelir; bugünkü düşüşler için saat/dakika
 *  bilgisi ürünün listeye giriş zamanıyla yaklaşık hesaplanır.)
 */
export function timeLabel(deal: UnifiedDeal, now = Date.now()): string {
  const droppedAt = deal.insight?.droppedAt
  if (droppedAt) {
    const todayStart = new Date(now).setHours(0, 0, 0, 0)
    const dropDay = new Date(droppedAt).setHours(0, 0, 0, 0)
    const dayDiff = Math.round((todayStart - dropDay) / DAY_MS)
    if (dayDiff >= 1) return `${dayDiff} gün önce düştü`
    // Bugünün düşüşü: listeye giriş zamanına göre dakika/saat; yoksa gün başından bu yana geçen saat
    const since = deal.listedAt && deal.listedAt > droppedAt ? Math.max(0, now - deal.listedAt) : Math.max(0, now - droppedAt)
    const mins = Math.floor(since / 60_000)
    if (mins < 1) return 'şimdi düştü'
    if (mins < 60) return `${mins} dakika önce düştü`
    return `${Math.floor(mins / 60)} saat önce düştü`
  }
  const at = deal.listedAt
  if (!at) return ''
  const min = Math.floor((now - at) / 60_000)
  if (min < 1) return 'şimdi eklendi'
  if (min < 60) return `${min} dakika önce eklendi`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} saat önce eklendi`
  return `${Math.floor(h / 24)} gün önce eklendi`
}

/**
 * Kart içi fiyat seyri: gerçek fiyat geçmişi varsa (Akakçe graph_table / Epey /kat/fg/)
 * onu kullanır; yoksa ürün anahtarına bağlı deterministik geçici eğri çizer.
 */
export function trendHistory(deal: UnifiedDeal): PricePoint[] {
  const real = deal.insight?.history
  if (real && real.length >= 4) return real.map(([t, price]) => ({ t, price }))
  const price = deal.price ?? 0
  if (!price) return []
  let h = 2166136261
  for (let i = 0; i < deal.key.length; i++) {
    h ^= deal.key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const rnd = () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 10000) / 10000
  }
  const drop = Math.min(60, Math.max(0, deal.dropRatio)) / 100
  const start = drop > 0 ? price / (1 - drop) : price * 1.03
  const span = Math.max(price - start, price * 0.015)
  const n = 24
  const pts: PricePoint[] = []
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1)
    const base = price + (start - price) * Math.pow(1 - k, 1.7)
    const noise = i === 0 || i === n - 1 ? 0 : (rnd() - 0.5) * Math.abs(span) * 0.28
    pts.push({ t: i, price: Math.max(0.01, base + noise) })
  }
  return pts
}

/** Görsel yüklenemezse küçük varyanta düşer: /z/ → /x/ (Akakçe), /b_ → /k_ (Epey) */
export function fallbackImage(src: string) {
  if (src.includes('/z/')) return src.replace('/z/', '/x/')
  if (src.includes('/b_')) return src.replace('/b_', '/k_')
  return ''
}
export function onImageError(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget
  const fb = fallbackImage(img.src)
  if (fb && img.dataset.fb !== '1') {
    img.dataset.fb = '1'
    img.src = fb
    return
  }
  img.style.visibility = 'hidden'
}

/** Akakçe fiyatı: "1.499,00 TL" — kuruş kısmı küçük yazılır (site görünümü) */
function AkakcePrice({ price }: { price: number }) {
  const hasKurus = Math.round(price * 100) % 100 !== 0
  const whole = new Intl.NumberFormat('tr-TR').format(Math.floor(price))
  const cents = String(Math.round((price % 1) * 100)).padStart(2, '0')
  return (
    <span className="inline-flex items-baseline font-extrabold leading-none text-[#6a3fe0]">
      <span className="text-[19px] tracking-[-0.02em] tnum">{whole}</span>
      {hasKurus && <span className="text-[12px] tnum">,{cents}</span>}
      <span className="ml-0.5 text-[11.5px] font-bold">TL</span>
    </span>
  )
}

/** Kart içi mini fiyat grafiği */
function TrendChart({ deal, width = 60, height = 24, className }: { deal: UnifiedDeal; width?: number; height?: number; className?: string }) {
  const history = trendHistory(deal)
  if (history.length === 0) return null
  const verdict: Verdict = deal.insight?.verdict ?? 'unverified'
  return (
    <span className={cn('inline-flex shrink-0 items-center', className)} aria-label="Fiyat seyri grafiği" role="img">
      <Sparkline history={history} verdict={verdict} width={width} height={height} />
    </span>
  )
}

/** Karar rengi + kısa etiket: kartlardaki mini rozet (tüm uygulamada ortak) */
export const VERDICT_VIEW: Record<Verdict, { short: string; label: string; color: string; soft: string }> = {
  real: { short: 'Gerçek', label: 'Gerçek fırsat', color: 'var(--signal)', soft: 'var(--signal-soft)' },
  suspicious: { short: 'Şüpheli', label: 'Şüpheli indirim', color: 'var(--warn)', soft: 'var(--warn-soft)' },
  unverified: { short: 'Doğrulanmadı', label: 'Doğrulanmadı', color: 'var(--info)', soft: 'var(--info-soft)' },
}

export function VerdictIcon({ verdict, className }: { verdict: Verdict; className?: string }) {
  if (verdict === 'real') return <Zap className={className} />
  if (verdict === 'suspicious') return <ShieldAlert className={className} />
  return <ShieldQuestion className={className} />
}

/** Kart içi mini karar rozeti */
function VerdictMini({ verdict, className }: { verdict: Verdict; className?: string }) {
  const v = VERDICT_VIEW[verdict]
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none', className)}
      style={{ color: v.color, background: v.soft }}
      title={v.label}
    >
      <VerdictIcon verdict={verdict} className="size-2.5" />
      {v.short}
    </span>
  )
}

/** Sabit kaynak etiketi: [akakçe] mor · [epey] kiremit — her kartta sol üstte */
export function SourcePill({ source, small }: { source: 'akakce' | 'epey'; small?: boolean }) {
  const s = SOURCE_VIEW[source]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-extrabold uppercase leading-none tracking-[0.02em] text-white shadow-[0_4px_10px_-4px_rgba(0,0,0,0.35)]',
        small ? 'px-1.5 py-1 text-[8.5px]' : 'px-2 py-1.5 text-[10.5px]',
      )}
      style={{ background: s.color }}
    >
      {!small && <span className="inline-block size-1.5 rounded-full bg-white/90" />}
      {s.short}
    </span>
  )
}

/** İndirim yüzdesi etiketi: [%12 indirim] yeşil — iki kaynakta da */
function DiscountPill({ pct, small }: { pct: number; small?: boolean }) {
  if (!(pct > 0)) return null
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full bg-[#dff3e8] font-extrabold leading-none text-[#0f6f3c] ring-1 ring-[#b7e2cb]',
        small ? 'px-1.5 py-1 text-[8.5px] whitespace-nowrap' : 'px-2 py-1.5 text-[10.5px] whitespace-nowrap',
      )}
      title="Son 30 günün tipik fiyatına göre indirim"
    >
      %{pct}{small ? '' : ' indirim'}
    </span>
  )
}

export interface MarketDealCardProps {
  deal: UnifiedDeal
  saved: boolean
  onToggleSave: (key: string) => void
  /** Karta dokununca uygulama içi ürün detayı açılır */
  onOpen: (key: string) => void
  /** 4 sütun: yalnız görsel + fiyat + mini grafik */
  compact?: boolean
  /** 1 sütun: daha geniş grafik */
  large?: boolean
}

export function MarketDealCard({ deal, saved, onToggleSave, onOpen, compact, large }: MarketDealCardProps) {
  const isEpey = deal.source === 'epey'
  const src = SOURCE_VIEW[deal.source]
  const ribbon = RIBBON[deal.badgeKind]
  const trendW = compact ? 38 : large ? 92 : 58
  const trendH = compact ? 16 : large ? 32 : 24
  const showSiteRibbon = deal.badge && deal.badgeKind !== 'none' && !(deal.badgeKind === 'discount' && deal.dropRatio > 0)

  if (compact) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => onOpen(deal.key)}
          className={cn(
            'press ds-focus group flex w-full flex-col overflow-hidden rounded-[14px] bg-white p-1 text-left focus-visible:outline-none',
            isEpey ? 'ring-1 ring-[#e3d9b8]' : 'ring-1 ring-black/[0.08]',
          )}
        >
          <div className="relative">
            <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[10px] bg-white">
              {deal.image ? (
                <img src={deal.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onImageError} className="size-full object-contain p-1" />
              ) : (
                <Flame className="size-6 text-coral" />
              )}
            </div>
            <span className="absolute left-0 top-0 inline-flex flex-col items-start gap-0.5">
              <SourcePill source={deal.source} small />
              <DiscountPill pct={deal.dropRatio} small />
            </span>
          </div>
          <div className="px-0.5 pt-1">
            <span className="block truncate text-[12.5px] font-extrabold leading-none text-[#12161c] tnum">
              {deal.price != null ? formatTL(deal.price) : '—'}
            </span>
            <span className="mt-0.5 block truncate text-[9px] font-bold text-ink">{timeLabel(deal)}</span>
            <span className="mt-1 flex items-center justify-between gap-1">
              <span className="inline-flex min-w-0 items-center gap-1">
                {deal.insight && (
                  <span
                    className="inline-block size-2.5 shrink-0 rounded-full"
                    style={{ background: VERDICT_VIEW[deal.insight.verdict].color }}
                    title={VERDICT_VIEW[deal.insight.verdict].label}
                    aria-label={VERDICT_VIEW[deal.insight.verdict].label}
                  />
                )}
              </span>
              <TrendChart deal={deal} width={trendW} height={trendH} className="opacity-95" />
            </span>
          </div>
        </button>
        <FavButton
          saved={saved}
          onToggle={() => onToggleSave(deal.key)}
          productName={deal.name}
          className="absolute right-1.5 top-1.5 size-6 [&_svg]:size-3"
        />
      </div>
    )
  }

  // ---------- Akakçe kartı ----------
  if (!isEpey) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => onOpen(deal.key)}
          className="press ds-focus group flex w-full flex-col overflow-hidden rounded-[14px] bg-white p-2.5 text-left shadow-[0_8px_20px_-16px_rgba(40,35,20,0.4)] focus-visible:outline-none"
          style={{ boxShadow: `inset 0 0 0 1.5px ${src.ring}, 0 8px 20px -16px rgba(40,35,20,0.4)` }}
        >
          <div className="relative">
            <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[10px] bg-white">
              {deal.image ? (
                <img src={deal.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onImageError} className="size-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.04]" />
              ) : (
                <Flame className="size-8 text-coral" />
              )}
            </div>
            <span className="absolute left-0 top-2 inline-flex max-w-[calc(100%-42px)] flex-wrap items-center gap-1">
              <SourcePill source="akakce" />
              <DiscountPill pct={deal.dropRatio} />
            </span>
            {showSiteRibbon && (
              <span
                className="absolute bottom-2 left-0 inline-flex max-w-[92%] items-center truncate rounded-r-full px-2 py-1 text-[10.5px] font-extrabold leading-none"
                style={{ background: ribbon.bg, color: ribbon.fg }}
              >
                {deal.badge}
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col px-0.5 pt-2">
            <h3 className="line-clamp-2 min-h-[2.5em] text-[13.5px] font-semibold leading-[1.25] text-[#33414f]">{deal.name}</h3>
            <p className="mt-0.5 text-[11px] font-extrabold tracking-[0.01em] text-[#2a3038]">En Ucuz</p>
            <div className="mt-1.5 flex items-end justify-between gap-1.5">
              {deal.price != null ? <AkakcePrice price={deal.price} /> : <span className="text-[13px] font-bold text-ink">—</span>}
              {deal.offerText && <span className="pb-0.5 shrink-0 text-[10px] font-bold text-[#1675d5]">{deal.offerText}</span>}
            </div>
            <div className="mt-1.5 flex items-end justify-between gap-1.5">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[#5c5a55]">
                  {deal.insight && <VerdictMini verdict={deal.insight.verdict} />}
                  {timeLabel(deal) && (
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#3a3f45]">
                      <Clock className="size-3" /> {timeLabel(deal)}
                    </span>
                  )}
                </div>
                {(deal.brand || deal.sellerCount > 0) && (
                  <p className="mt-1 truncate text-[10.5px] text-[#5c5a55]">
                    {deal.brand && <span className="font-semibold text-[#2a3038]">{deal.brand}</span>}
                    {deal.brand && deal.sellerCount > 0 && <span className="text-ink/40"> · </span>}
                    {deal.sellerCount > 0 && <span>{deal.sellerCount} satıcı</span>}
                  </p>
                )}
              </div>
              <TrendChart deal={deal} width={trendW} height={trendH} className="mb-0.5" />
            </div>
          </div>
        </button>
        <FavButton
          saved={saved}
          onToggle={() => onToggleSave(deal.key)}
          productName={deal.name}
          className="absolute right-3 top-3 size-8 [&_svg]:size-3.5"
        />
      </div>
    )
  }

  // ---------- Epey kartı ----------
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(deal.key)}
        className="press ds-focus group flex w-full flex-col overflow-hidden rounded-[12px] bg-white p-2.5 text-left focus-visible:outline-none"
        style={{ boxShadow: `inset 0 0 0 1.5px ${src.ring}, 0 8px 20px -18px rgba(60,50,20,0.35)` }}
      >
        <div className="relative">
          <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden bg-white">
            {deal.image ? (
              <img src={deal.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onImageError} className="size-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.04]" />
            ) : (
              <Flame className="size-8 text-coral" />
            )}
          </div>
          <span className="absolute left-0 top-2 inline-flex max-w-[calc(100%-42px)] flex-wrap items-center gap-1">
            <SourcePill source="epey" />
            <DiscountPill pct={deal.dropRatio} />
          </span>
        </div>

        <div className="flex flex-1 flex-col px-0.5 pt-2.5">
          <p className="truncate text-[12px] font-semibold text-[#4a4636]">{deal.subCategory}</p>
          <h3 className="mt-0.5 line-clamp-2 min-h-[2.5em] text-[14.5px] font-bold leading-[1.25] text-[#11151b]">{deal.name}</h3>
          <div className="mt-1.5 flex items-baseline justify-between gap-1.5">
            <span className="text-[18px] font-extrabold leading-none tracking-[-0.02em] text-[#0c1015] tnum">
              {deal.price != null ? formatTL(deal.price) : '—'}
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-[#c2502c]" />
          </div>
          <div className="mt-1.5 flex items-end justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                {deal.insight && <VerdictMini verdict={deal.insight.verdict} />}
                {timeLabel(deal) && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#3a3f45]">
                    <Clock className="size-3" /> {timeLabel(deal)}
                  </span>
                )}
              </div>
              {deal.offerText && <p className="mt-1 truncate text-[11.5px] font-semibold text-[#4a4636]">{deal.offerText}</p>}
            </div>
            <TrendChart deal={deal} width={trendW} height={trendH} className="mb-0.5" />
          </div>
        </div>
      </button>
      <FavButton
        saved={saved}
        onToggle={() => onToggleSave(deal.key)}
        productName={deal.name}
        className="absolute right-3 top-3 size-8 [&_svg]:size-3.5"
      />
    </div>
  )
}
