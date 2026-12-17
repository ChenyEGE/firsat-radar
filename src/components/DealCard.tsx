import { Clock, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import { MARKETPLACES, categoryLabel, formatTL, timeAgo, type Deal, type Product } from '@/data/types'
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
}

export function DealCard({ deal, product, now, onOpen, compact, dense }: DealCardProps) {
  const market = MARKETPLACES[product.marketplace]
  const isReal = deal.verdict === 'real'
  const isUnverified = deal.verdict === 'unverified'
  const vColor = isUnverified ? 'var(--info)' : isReal ? 'var(--signal)' : 'var(--warn)'
  const chipBg = isUnverified ? 'bg-info' : isReal ? 'bg-signal' : 'bg-warn'
  const chipFg = isUnverified || !isReal ? 'text-black' : 'text-signal-foreground'

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className={cn(
          'ios-card press group relative flex w-full flex-col overflow-hidden rounded-2xl p-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
          deal.live && 'animate-ticker-in',
        )}
      >
        <div className="relative">
          <ProductTile
            product={product}
            className="aspect-square w-full rounded-xl"
            iconClassName="size-7"
            imageClassName="p-1.5"
          />
          <span
            className={cn(
              'absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
              chipBg,
              chipFg,
            )}
          >
            %{deal.discountPct}
          </span>
          <span
            className="glass absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full"
            style={{ color: vColor }}
            aria-label={isUnverified ? 'Doğrulanmadı' : isReal ? 'Gerçek fırsat' : 'Şüpheli'}
          >
            {isUnverified ? <ShieldQuestion className="size-3" /> : isReal ? <Zap className="size-3" /> : <ShieldAlert className="size-3" />}
          </span>
        </div>
        <div className="min-w-0 px-0.5 pb-0.5 pt-1.5">
          <h3 className="line-clamp-2 min-h-[2.3em] text-[10.5px] font-semibold leading-[1.15] tracking-[-0.01em] text-foreground">
            {product.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1">
            <span className="text-[13px] font-bold leading-none tracking-[-0.02em]" style={{ color: vColor }}>
              {formatTL(deal.price)}
            </span>
            <span className="text-[9px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[9px] text-ink">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: market.color }} />
            <span className="truncate">{market.name}</span>
          </div>
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(product.id)}
      className={cn(
        'ios-card press group relative flex w-full flex-col overflow-hidden text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
        dense ? 'rounded-[22px] p-2' : 'rounded-[28px] p-2.5',
        deal.live && 'animate-ticker-in',
      )}
    >
      <div className="relative">
        <ProductTile
          product={product}
          className={cn('aspect-[4/3] w-full', dense ? 'rounded-[16px]' : 'rounded-[22px]')}
          iconClassName={dense ? 'size-10' : 'size-14'}
          imageClassName={dense ? 'p-2' : 'p-3'}
        />

        <span
          className={cn(
            'absolute rounded-full font-bold leading-none shadow-lg',
            dense ? 'left-2 top-2 px-2 py-1 text-[11px]' : 'left-3 top-3 px-2.5 py-1 text-[13px] tracking-tight',
            chipBg,
            chipFg,
          )}
        >
          %{deal.discountPct}
        </span>

        <span
          className={cn(
            'glass absolute inline-flex items-center gap-1 rounded-full font-semibold',
            dense ? 'right-2 top-2 size-6 justify-center p-0' : 'right-3 top-3 px-2.5 py-1 text-[11px]',
          )}
          style={{ color: vColor }}
          title={isUnverified ? 'Doğrulanmadı' : isReal ? 'Gerçek fırsat' : 'Şüpheli'}
        >
          {isUnverified ? (
            <ShieldQuestion className="size-3" />
          ) : isReal ? (
            <Zap className="size-3" />
          ) : (
            <ShieldAlert className="size-3" />
          )}
          {!dense && (isUnverified ? 'Doğrulanmadı' : isReal ? 'Gerçek fırsat' : 'Şüpheli')}
        </span>

        {deal.live && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">
            <span className="size-1.5 rounded-full bg-signal" /> yeni
          </span>
        )}
      </div>

      <div className={cn('flex flex-1 flex-col pb-1', dense ? 'px-0.5 pt-2' : 'px-1.5 pt-3')}>
        <div className={cn('flex items-center gap-1.5 text-ink', dense ? 'text-[10px]' : 'text-[11px]')}>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
            style={{ color: market.color, background: market.bg }}
          >
            <span className="size-1.5 rounded-full" style={{ background: market.color }} />
            {market.name}
          </span>
          {!dense && <span className="truncate">{categoryLabel(product.category)}</span>}
          <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
            <Clock className="size-3" />
            {timeAgo(deal.at, now)}
          </span>
        </div>

        <h3 className={cn('line-clamp-2 font-semibold tracking-[-0.015em] text-foreground', dense ? 'mt-1 min-h-[2.4em] text-[12.5px] leading-[1.22]' : 'mt-1.5 min-h-[2.5em] text-[15px] leading-[1.28]')}>
          {product.name}
        </h3>

        <div className={cn('flex items-end justify-between gap-2', dense ? 'mt-1.5' : 'mt-2.5')}>
          <div className="min-w-0">
            <div className={cn('flex flex-wrap items-baseline gap-y-0.5', dense ? 'gap-x-1.5' : 'gap-x-2')}>
              <span className={cn('font-bold leading-none tracking-[-0.03em]', dense ? 'text-[17px]' : 'text-[22px]')} style={{ color: vColor }}>
                {formatTL(deal.price)}
              </span>
              <span className={cn('text-ink line-through tnum', dense ? 'text-[10px]' : 'text-xs')}>{formatTL(deal.oldPrice)}</span>
            </div>
            {!dense && <p className="mt-1.5 truncate text-[11px] text-ink">{product.hook}</p>}
          </div>
          {!dense && <Sparkline history={product.history} verdict={deal.verdict} className="shrink-0" />}
        </div>
      </div>
    </button>
  )
}
