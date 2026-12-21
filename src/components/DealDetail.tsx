import { useMemo, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowUpRight, CalendarClock, Check, Clock, ExternalLink, Flame, Heart, Info, Store, Tag, TrendingDown } from 'lucide-react'
import { formatTL } from '@/data/types'
import { MarketDealCard, trendHistory, type UnifiedDeal } from '@/components/MarketDealCard'
import { IconButton } from '@/components/kit'
import { cn } from '@/lib/utils'

interface DealDetailProps {
  deal: UnifiedDeal
  saved: boolean
  onToggleSave: (key: string) => void
  onBack: () => void
  /** Benzer fırsatlar (aynı kategori / kaynak) */
  related?: UnifiedDeal[]
  onOpenRelated?: (key: string) => void
}

const SOURCE = {
  akakce: { name: 'Akakçe', color: '#6a3fe0', soft: '#f0ebff', domain: 'akakce.com' },
  epey: { name: 'Epey', color: '#c2502c', soft: '#fdeee8', domain: 'epey.com' },
} as const

const RIBBON = {
  sepette: { bg: '#f0ebff', fg: '#6a3fe0' },
  discount: { bg: '#e3f4ec', fg: '#177a43' },
  red: { bg: '#ffe9e9', fg: '#c93a3a' },
  none: { bg: '#f1ece3', fg: '#4f4b44' },
} as const

/**
 * Uygulama içi fırsat ürünü detayı: Akakçe / Epey kartına dokununca açılır.
 * Ürün adı, fiyat, düşüş bilgisi, satıcı sayısı, fiyat seyri grafiği ve "Ürüne git" butonu.
 * Dış site yalnızca "Ürüne git"e basınca açılır.
 */
export function DealDetail({ deal, saved, onToggleSave, onBack, related = [], onOpenRelated }: DealDetailProps) {
  const src = SOURCE[deal.source]
  const ribbon = RIBBON[deal.badgeKind]
  const history = useMemo(() => trendHistory(deal), [deal])
  const drop = deal.dropRatio > 0
  const oldPrice = drop && deal.price ? deal.price / (1 - Math.min(0.9, deal.dropRatio / 100)) : null
  const chartColor = drop ? 'var(--signal)' : 'var(--info)'

  const chart = useMemo(() => {
    const w = 600
    const h = 200
    const padX = 10
    const padY = 14
    const prices = history.map((p) => p.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    const span = max - min || 1
    const pts = history.map((p, i) => {
      const x = padX + (i / Math.max(1, history.length - 1)) * (w - padX * 2)
      const y = padY + (1 - (p.price - min) / span) * (h - padY * 2)
      return { x, y }
    })
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${h} L${pts[0].x.toFixed(1)},${h} Z`
    const last = pts[pts.length - 1]
    return { w, h, line, area, last, min, max }
  }, [history])

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className="relative min-h-svh overflow-x-clip pb-16"
    >
      <div className="sky h-[240px] lg:h-[340px]" aria-hidden />

      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 lg:px-6">
        {/* Üst bar */}
        <div className="flex items-center justify-between gap-2 py-3 lg:py-4">
          <button
            type="button"
            onClick={onBack}
            className="press ds-focus inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/90 py-1.5 pl-1.5 pr-4 text-[12.5px] font-bold text-[#1b1a24] shadow-[0_8px_18px_-12px_rgba(20,20,60,0.55)] ring-1 ring-white/70 backdrop-blur-md"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-[#f1eff4]">
              <ArrowLeft className="size-4" strokeWidth={2.4} />
            </span>
            Fırsatlar
          </button>
          <div className="flex items-center gap-1.5">
            <span className="sky-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold" style={{ color: 'var(--on-sky)' }}>
              <span className="size-2 rounded-full" style={{ background: src.color }} />
              {src.name}
            </span>
            <IconButton
              size="md"
              variant={saved ? 'accent' : 'outline'}
              label={saved ? 'Kaydedildi, kaldır' : 'Kaydet'}
              onClick={() => onToggleSave(deal.key)}
              aria-pressed={saved}
              icon={<Heart className={cn('size-[18px]', saved && 'fill-current')} />}
            />
          </div>
        </div>

        {/* Üst: görsel + bilgi */}
        <div className="animate-rise grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <div className="ios-card min-w-0 overflow-hidden rounded-[24px] p-2">
            <div className="relative">
              <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[18px] bg-white">
                {deal.image ? (
                  <img src={deal.image} alt={deal.name} referrerPolicy="no-referrer" className="size-full object-contain p-6 sm:p-10" />
                ) : (
                  <Flame className="size-16 text-coral" />
                )}
              </div>
              <span
                className="absolute left-2.5 top-2.5 rounded-r-full px-2.5 py-1.5 text-[12px] font-extrabold leading-none"
                style={{ background: ribbon.bg, color: ribbon.fg }}
              >
                {deal.badge || src.name}
              </span>
              <span
                className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold leading-none text-white"
                style={{ background: src.color }}
              >
                {src.name}
              </span>
            </div>

            <div className="px-1.5 pb-1.5 pt-3">
              <p className="text-[12px] font-semibold text-ink">
                {deal.category}
                {deal.brand ? ` · ${deal.brand}` : ''}
              </p>
              <h1 className="mt-1 break-words text-balance text-[20px] font-bold leading-[1.15] tracking-[-0.03em] md:text-[24px]">{deal.name}</h1>

              <div className="mt-3 flex flex-wrap items-end gap-x-2.5 gap-y-1">
                <span className="text-[32px] font-extrabold leading-none tracking-[-0.04em] tnum md:text-[36px]">
                  {deal.price != null ? formatTL(deal.price) : '—'}
                </span>
                {oldPrice != null && <span className="pb-0.5 text-[14px] text-ink line-through tnum">{formatTL(oldPrice)}</span>}
                {drop && (
                  <span className="mb-0.5 ml-auto inline-flex items-center gap-1 rounded-full bg-signal/12 px-2.5 py-1 text-[12px] font-bold leading-none text-signal">
                    <TrendingDown className="size-3.5" /> %{deal.dropRatio} düşüş
                  </span>
                )}
              </div>
              {!drop && deal.badge && (
                <p className="mt-2 inline-flex rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: ribbon.bg, color: ribbon.fg }}>
                  {deal.badge}
                </p>
              )}

              <div className="mt-4 flex items-stretch gap-2">
                <a
                  href={deal.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="press ds-focus inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-coral px-4 text-[14px] font-bold text-coral-foreground shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)]"
                >
                  Ürüne git · {src.domain} <ArrowUpRight className="size-4" strokeWidth={2.5} />
                </a>
                <IconButton
                  size="lg"
                  variant="outline"
                  label={saved ? 'Kaydedilenlerden çıkar' : 'Kaydet'}
                  onClick={() => onToggleSave(deal.key)}
                  icon={<Heart className={cn('size-5', saved && 'fill-coral text-coral')} />}
                />
              </div>
              <p className="mt-2.5 flex items-start gap-2 text-[11.5px] leading-relaxed text-ink">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Fiyat ve stok bilgisi {src.name} üzerinden gelir; satın alma işlemini site üzerinde tamamlarsın.
              </p>
            </div>
          </div>

          {/* Sağ: özet bilgiler + fiyat seyri */}
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="ios-card min-w-0 rounded-[24px] p-4">
              <h2 className="text-[15px] font-bold tracking-[-0.02em]">Fırsat bilgisi</h2>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <InfoTile label="Kaynak" value={src.name} icon={<ExternalLink className="size-3.5" />} />
                <InfoTile label="Kategori" value={deal.category} icon={<Tag className="size-3.5" />} />
                <InfoTile
                  label="Satıcı"
                  value={deal.sellerCount > 0 ? `${deal.sellerCount} satıcı` : '—'}
                  icon={<Store className="size-3.5" />}
                />
                <InfoTile
                  label="Teklif"
                  value={deal.offerText ? deal.offerText.replace(/^\+/, '') : '—'}
                  icon={<Tag className="size-3.5" />}
                />
                {deal.timeText && <InfoTile label="Düşüş zamanı" value={deal.timeText} icon={<Clock className="size-3.5" />} wide />}
                {drop && (
                  <InfoTile label="Düşüş oranı" value={`%${deal.dropRatio}`} icon={<TrendingDown className="size-3.5" />} tone="success" />
                )}
                {oldPrice != null && (
                  <InfoTile label="Önceki fiyat (tahmini)" value={formatTL(oldPrice)} icon={<CalendarClock className="size-3.5" />} wide={!drop} />
                )}
              </dl>
              {deal.dropRatio > 0 && (
                <p className="mt-3 rounded-[14px] bg-signal/10 px-3 py-2.5 text-[12px] font-semibold leading-relaxed text-signal">
                  {src.name}, bu fiyatın son dönemde %{deal.dropRatio} düştüğünü bildiriyor.
                </p>
              )}
            </div>

            <div className="ios-card min-w-0 rounded-[24px] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold tracking-[-0.02em]">Fiyat seyri</h2>
                <span className="rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: drop ? 'var(--signal-soft)' : 'var(--info-soft)', color: chartColor }}>
                  {drop ? `%${deal.dropRatio} düşüş` : 'son dönem'}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-ink">
                {drop ? 'Önceki fiyattan bugünkü fiyata iniş eğrisi (düşüş oranına göre)' : 'Fiyatın son dönemdeki seyri'}
              </p>
              <div className="mt-2">
                <svg viewBox={`0 0 ${chart.w} ${chart.h}`} className="h-[190px] w-full" preserveAspectRatio="none" role="img" aria-label="Fiyat seyri grafiği">
                  <defs>
                    <linearGradient id="dealTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColor} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={chartColor} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75].map((r) => (
                    <line key={r} x1="0" x2={chart.w} y1={chart.h * r} y2={chart.h * r} stroke="var(--border)" strokeWidth="1" strokeDasharray="4 5" />
                  ))}
                  <path d={chart.area} fill="url(#dealTrendFill)" />
                  <path d={chart.line} fill="none" stroke={chartColor} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <circle cx={chart.last.x} cy={chart.last.y} r="5" fill={chartColor} />
                  <circle cx={chart.last.x} cy={chart.last.y} r="9" fill={chartColor} opacity="0.2" />
                </svg>
                <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-ink">
                  <span>Önce {formatTL(chart.max)}</span>
                  <span>Bugün {formatTL(deal.price ?? chart.min)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Kaydet durumu */}
        {saved && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-signal/10 px-3.5 py-1.5 text-[12px] font-bold text-signal">
            <Check className="size-3.5" /> Kaydedilenler'de saklanıyor
          </p>
        )}

        {/* Benzer fırsatlar */}
        {related.length > 0 && onOpenRelated && (
          <section className="mt-8" aria-label="Benzer fırsatlar">
            <h2 className="text-[18px] font-bold leading-tight tracking-[-0.03em]">Benzer fırsatlar</h2>
            <p className="mt-0.5 text-[12px] text-ink">{deal.category} kategorisinden diğer fırsat ürünleri</p>
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
              {related.map((r) => (
                <div key={r.key} className="w-[170px] shrink-0 lg:w-auto">
                  <MarketDealCard deal={r} saved={false} onToggleSave={onToggleSave} onOpen={onOpenRelated} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </motion.div>
  )
}

function InfoTile({
  label,
  value,
  icon,
  wide,
  tone,
}: {
  label: string
  value: string
  icon?: ReactNode
  wide?: boolean
  tone?: 'success'
}) {
  return (
    <div className={cn('rounded-[14px] bg-surface px-3 py-2.5', wide && 'col-span-2')}>
      <dt className="flex items-center gap-1.5 text-[10.5px] font-medium text-ink">
        {icon}
        {label}
      </dt>
      <dd className={cn('mt-1 truncate text-[14px] font-bold leading-tight tracking-[-0.01em]', tone === 'success' && 'text-signal')}>{value}</dd>
    </div>
  )
}
