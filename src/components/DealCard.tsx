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
}

export function DealCard({ deal, product, now, onOpen }: DealCardProps) {
  const market = MARKETPLACES[product.marketplace]
  const isReal = deal.verdict === 'real'
  const isUnverified = deal.verdict === 'unverified'
  const vColor = isUnverified ? 'var(--info)' : isReal ? 'var(--signal)' : 'var(--warn)'
  const chipBg = isUnverified ? 'bg-info' : isReal ? 'bg-signal' : 'bg-warn'
  const chipFg = isUnverified || !isReal ? 'text-black' : 'text-signal-foreground'

  return (
    <button
      type="button"
      onClick={() => onOpen(product.id)}
      className={cn(
        'ios-card press group relative flex w-full flex-col overflow-hidden rounded-[28px] p-2.5 text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
        deal.live && 'animate-ticker-in',
      )}
    >
      <div className="relative">
        <ProductTile
          product={product}
          className="aspect-[4/3] w-full rounded-[22px]"
          iconClassName="size-14"
          imageClassName="p-3"
        />

        <span
          className={cn(
            'absolute left-3 top-3 rounded-full px-2.5 py-1 text-[13px] font-bold leading-none tracking-tight shadow-lg',
            chipBg,
            chipFg,
          )}
        >
          %{deal.discountPct}
        </span>

        <span
          className="glass absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{ color: vColor }}
        >
          {isUnverified ? (
            <ShieldQuestion className="size-3" />
          ) : isReal ? (
            <Zap className="size-3" />
          ) : (
            <ShieldAlert className="size-3" />
          )}
          {isUnverified ? 'Doğrulanmadı' : isReal ? 'Gerçek fırsat' : 'Şüpheli'}
        </span>

        {deal.live && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">
            <span className="size-1.5 rounded-full bg-signal" /> yeni
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="flex items-center gap-1.5 text-[11px] text-ink">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
            style={{ color: market.color, background: market.bg }}
          >
            <span className="size-1.5 rounded-full" style={{ background: market.color }} />
            {market.name}
          </span>
          <span className="truncate">{categoryLabel(product.category)}</span>
          <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
            <Clock className="size-3" />
            {timeAgo(deal.at, now)}
          </span>
        </div>

        <h3 className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[15px] font-semibold leading-[1.28] tracking-[-0.015em] text-foreground">
          {product.name}
        </h3>

        <div className="mt-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[22px] font-bold leading-none tracking-[-0.03em]" style={{ color: vColor }}>
                {formatTL(deal.price)}
              </span>
              <span className="text-xs text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
            </div>
            <p className="mt-1.5 truncate text-[11px] text-ink">{product.hook}</p>
          </div>
          <Sparkline history={product.history} verdict={deal.verdict} className="shrink-0" />
        </div>
      </div>
    </button>
  )
}
