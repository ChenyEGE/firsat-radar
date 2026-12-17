import { motion } from 'framer-motion'
import { ArrowUpRight, ShieldAlert, ShieldQuestion, TrendingDown, Zap } from 'lucide-react'
import { FLASH_MS } from '@/hooks/useDealRadar'
import { MARKETPLACES, VERDICT_META, formatTL, type Deal, type Product } from '@/data/types'
import { ProductTile } from '@/components/ProductTile'
import { cn } from '@/lib/utils'

interface FlashDealProps {
  deal: Deal
  product: Product
  paused: boolean
  onPauseChange: (paused: boolean) => void
  onOpen: (productId: string) => void
}

/**
 * Ekranın üstünde ~1.9 sn kalan "anlık düşüş" balonu (iOS dynamic-island estetiği).
 */
export function FlashDeal({ deal, product, paused, onPauseChange, onOpen }: FlashDealProps) {
  const market = MARKETPLACES[product.marketplace]
  const isReal = deal.verdict === 'real'
  const isUnverified = deal.verdict === 'unverified'
  const meta = VERDICT_META[deal.verdict]
  const vColor = isUnverified ? 'var(--info)' : isReal ? 'var(--signal)' : 'var(--warn)'
  const chipBg = isUnverified ? 'bg-info' : isReal ? 'bg-signal' : 'bg-warn'
  const chipFg = isUnverified || !isReal ? 'text-black' : 'text-signal-foreground'

  return (
    <motion.div
      initial={{ opacity: 0, y: -40, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -24, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }}
      className="pointer-events-auto fixed inset-x-3 top-3 z-50 mx-auto w-auto max-w-[560px] sm:left-1/2 sm:right-auto sm:w-[560px] sm:-translate-x-1/2"
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className="glass-solid relative block w-full overflow-hidden rounded-[30px] text-left shadow-[0_26px_60px_-18px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center gap-3 p-3 pr-4">
          <ProductTile
            product={product}
            className="size-[62px] shrink-0 rounded-[18px]"
            iconClassName="size-9"
            imageClassName="p-1.5"
          />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2">
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em]"
                style={{ background: `color-mix(in srgb, ${vColor} 16%, transparent)`, color: vColor }}
              >
                <span className="relative flex size-1.5">
                  <span className="radar-ping absolute inline-flex size-1.5 rounded-full" style={{ color: vColor }} />
                  <span className="relative inline-flex size-1.5 rounded-full" style={{ background: vColor }} />
                </span>
                <span className="whitespace-nowrap">Anlık düşüş</span>
              </span>
              <span className="text-[11px] text-ink">{market.name}</span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold" style={{ color: vColor }}>
                {isUnverified ? <ShieldQuestion className="size-3" /> : isReal ? <Zap className="size-3" /> : <ShieldAlert className="size-3" />}
                <span className="whitespace-nowrap">{meta.label}</span>
              </span>
            </div>

            <p className="line-clamp-1 text-[13px] font-semibold tracking-[-0.01em] text-foreground">{product.name}</p>

            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-xs text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
              <TrendingDown className="size-3.5 self-center text-ink" />
              <span className="text-[19px] font-bold leading-none tracking-[-0.03em]" style={{ color: vColor }}>
                {formatTL(deal.price)}
              </span>
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold leading-tight', chipBg, chipFg)}>
                %{deal.discountPct}
              </span>
              <span className="ml-auto hidden items-center gap-1 text-[11px] text-ink sm:inline-flex">
                Geçmişi gör <ArrowUpRight className="size-3" />
              </span>
            </div>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-surface-2">
          <div
            key={deal.id}
            className={cn('flash-progress h-full', paused && 'is-paused', chipBg)}
            style={{ '--flash-ms': `${FLASH_MS}ms` } as React.CSSProperties}
          />
        </div>
      </button>
    </motion.div>
  )
}
