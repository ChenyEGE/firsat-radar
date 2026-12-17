import { Heart, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import { MARKETPLACES, categoryLabel, formatTL, type Deal, type Product } from '@/data/types'
import { ProductTile } from '@/components/ProductTile'
import { Sparkline } from '@/components/Sparkline'
import { cn } from '@/lib/utils'

interface DealCardProps {
  deal: Deal
  product: Product
  now: number
  onOpen: (productId: string) => void
  /** 4'lü sıkı grid görünümü */
  compact?: boolean
  /** 2 sütunlu görünüm: dar kart, rozetler kısa */
  dense?: boolean
  /** Kaydedildi mi (kalp) */
  saved?: boolean
  onToggleSave?: (productId: string) => void
}

function VerdictIcon({ verdict, className }: { verdict: Deal['verdict']; className?: string }) {
  if (verdict === 'unverified') return <ShieldQuestion className={className} />
  if (verdict === 'real') return <Zap className={className} />
  return <ShieldAlert className={className} />
}

export function verdictColor(verdict: Deal['verdict']) {
  return verdict === 'unverified' ? 'var(--info)' : verdict === 'real' ? 'var(--signal)' : 'var(--warn)'
}

/** Kaydet (kalp) butonu */
export function FavButton({
  saved,
  onToggle,
  productName,
  className,
}: {
  saved: boolean
  onToggle: () => void
  productName: string
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      aria-label={saved ? `${productName} kaydedildi, kaldır` : `${productName} kaydet`}
      aria-pressed={saved}
      className={cn(
        'press flex size-8 items-center justify-center rounded-full bg-white/80 backdrop-blur-md shadow-[0_4px_14px_-6px_rgba(20,20,50,0.45)] ring-1 ring-white/70',
        className,
      )}
    >
      <Heart className={cn('size-4 transition-colors', saved ? 'fill-coral text-coral' : 'text-[#2a2838]')} />
    </button>
  )
}

export function DealCard({ deal, product, now, onOpen, compact, dense, saved, onToggleSave }: DealCardProps) {
  const market = MARKETPLACES[product.marketplace]
  const vColor = verdictColor(deal.verdict)
  const verdictLabel = deal.verdict === 'unverified' ? 'Doğrulanmadı' : deal.verdict === 'real' ? 'Gerçek fırsat' : 'Şüpheli'

  if (compact) {
    return (
      <div className={cn('relative', deal.live && 'animate-ticker-in')}>
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="ios-card press group relative flex w-full flex-col overflow-hidden rounded-[20px] p-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
        >
          <div className="relative">
            <ProductTile
              product={product}
              className="aspect-square w-full rounded-[15px]"
              iconClassName="size-7"
              imageClassName="p-1.5"
            />
            <span className="absolute left-1.5 top-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold leading-none text-coral-foreground">
              %{deal.discountPct}
            </span>
          </div>
          <div className="min-w-0 px-0.5 pb-0.5 pt-1.5">
            <h3 className="line-clamp-2 min-h-[2.3em] text-[10.5px] font-semibold leading-[1.16] tracking-[-0.01em] text-foreground">
              {product.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1">
              <span className="text-[13px] font-bold leading-none tracking-[-0.02em]">{formatTL(deal.price)}</span>
              <span className="text-[9px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[9px] text-ink">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: market.color }} />
              <span className="truncate">{market.name}</span>
            </div>
          </div>
        </button>
        {onToggleSave && (
          <FavButton
            saved={Boolean(saved)}
            onToggle={() => onToggleSave(product.id)}
            productName={product.name}
            className="absolute right-2.5 top-2.5 size-6 [&_svg]:size-3"
          />
        )}
      </div>
    )
  }

  return (
    <div className={cn('group relative', deal.live && 'animate-ticker-in')}>
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className={cn(
          'ios-card press flex w-full flex-col overflow-hidden text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
          dense ? 'rounded-[22px] p-1.5' : 'rounded-[28px] p-2',
        )}
      >
        <div className="relative">
          <ProductTile
            product={product}
            className={cn('w-full', dense ? 'aspect-square rounded-[17px]' : 'aspect-[4/3] rounded-[22px]')}
            iconClassName={dense ? 'size-10' : 'size-14'}
            imageClassName={dense ? 'p-2' : 'p-4'}
          />

          <span
            className={cn(
              'absolute rounded-full bg-coral font-bold leading-none text-coral-foreground shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--coral)_70%,transparent)]',
              dense ? 'left-2 top-2 px-2 py-1 text-[11px]' : 'left-3 top-3 px-2.5 py-1.5 text-[13px] tracking-tight',
            )}
          >
            %{deal.discountPct} indirim
          </span>

          {deal.live && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-coral backdrop-blur">
              <span className="size-1.5 rounded-full bg-coral" /> yeni düştü
            </span>
          )}
        </div>

        <div className={cn('flex flex-1 flex-col pb-1', dense ? 'px-1 pt-2.5' : 'px-1.5 pt-3.5')}>
          <div className={cn('flex items-center gap-1.5 text-ink', dense ? 'text-[10px]' : 'text-[11.5px]')}>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: market.color }}>
              <span className="size-1.5 rounded-full" style={{ background: market.color }} />
              {market.name}
            </span>
            {!dense && (
              <>
                <span className="text-ink/50">·</span>
                <span className="truncate">{categoryLabel(product.category)}</span>
              </>
            )}
            <span
              className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 12%, transparent)` }}
              title={verdictLabel}
            >
              <VerdictIcon verdict={deal.verdict} className="size-3" />
              {!dense && verdictLabel}
            </span>
          </div>

          <h3
            className={cn(
              'line-clamp-2 font-semibold tracking-[-0.015em] text-foreground',
              dense ? 'mt-1.5 min-h-[2.4em] text-[12.5px] leading-[1.22]' : 'mt-1.5 min-h-[2.5em] text-[15.5px] leading-[1.26]',
            )}
          >
            {product.name}
          </h3>

          <div className={cn('flex items-end justify-between gap-2', dense ? 'mt-2' : 'mt-2.5')}>
            <div className="min-w-0">
              <div className={cn('flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5', !dense && 'gap-x-2')}>
                <span className={cn('font-bold leading-none tracking-[-0.035em] text-foreground', dense ? 'text-[17px]' : 'text-[23px]')}>
                  {formatTL(deal.price)}
                </span>
                <span className={cn('text-ink line-through tnum', dense ? 'text-[10px]' : 'text-[12.5px]')}>{formatTL(deal.oldPrice)}</span>
              </div>
              {!dense && (
                <p className="mt-1.5 truncate text-[11.5px] text-ink">
                  {product.hook}
                  <span className="text-ink/55"> · {timeShort(deal.at, now)}</span>
                </p>
              )}
            </div>
            {!dense && <Sparkline history={product.history} verdict={deal.verdict} className="shrink-0" />}
          </div>
        </div>
      </button>
      {onToggleSave && (
        <FavButton
          saved={Boolean(saved)}
          onToggle={() => onToggleSave(product.id)}
          productName={product.name}
          className={cn('absolute', dense ? 'right-3 top-3 size-7 [&_svg]:size-3.5' : 'right-4 top-4 size-9')}
        />
      )}
    </div>
  )
}

function timeShort(at: number, now: number) {
  const min = Math.max(0, Math.floor((now - at) / 60_000))
  if (min < 1) return 'az önce'
  if (min < 60) return `${min} dk önce`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} sa önce`
  return `${Math.floor(h / 24)} gün önce`
}
