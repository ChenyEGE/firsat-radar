import { motion } from 'framer-motion'
import { ArrowUpRight, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import { FLASH_MS } from '@/hooks/useDealRadar'
import { MARKETPLACES, formatTL, type Deal, type Product } from '@/data/types'
import { ProductTile } from '@/components/ProductTile'

interface FlashDealProps {
  deal: Deal
  product: Product
  onOpen: (productId: string) => void
  /** Ada (Dynamic Island) tarzı kompakt siyah hap */
  island?: boolean
}

/** Ekranın üstünde kısa süre kalan "anlık düşüş" bildirimi */
export function FlashDeal({ deal, product, onOpen, island }: FlashDealProps) {
  const market = MARKETPLACES[product.marketplace]
  const vColor = deal.verdict === 'unverified' ? 'var(--info)' : deal.verdict === 'real' ? 'var(--signal)' : 'var(--warn)'
  const VerdictIcon = deal.verdict === 'unverified' ? ShieldQuestion : deal.verdict === 'real' ? Zap : ShieldAlert

  if (island) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -34, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.65 }}
        className="pointer-events-auto fixed inset-x-0 top-2 z-50 mx-auto w-[min(94vw,420px)]"
        role="status"
        aria-live="polite"
      >
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="relative block w-full overflow-hidden rounded-full bg-[#0b0b10] pr-4 text-left text-white shadow-[0_22px_50px_-16px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2.5 py-1.5 pl-1.5">
            <ProductTile
              product={product}
              className="size-11 shrink-0 rounded-full"
              iconClassName="size-5"
              imageClassName="p-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="relative flex size-1.5 shrink-0">
                  <span className="radar-ping absolute inline-flex size-1.5 rounded-full text-[#ff4d6d]" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-[#ff4d6d]" />
                </span>
                <span className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-[#ff6b85]">Anlık düşüş</span>
                <span className="truncate text-[10.5px] text-white/55">· {market.name}</span>
                <VerdictIcon className="ml-auto size-3 shrink-0" style={{ color: vColor }} />
              </div>
              <p className="mt-0.5 flex items-baseline gap-1.5 truncate">
                <span className="text-[16px] font-bold leading-none tracking-[-0.03em] text-white tnum">{formatTL(deal.price)}</span>
                <span className="text-[10.5px] text-white/45 line-through tnum">{formatTL(deal.oldPrice)}</span>
                <span className="ml-auto shrink-0 rounded-full bg-[#ff385c] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">%{deal.discountPct}</span>
              </p>
            </div>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
              <ArrowUpRight className="size-4" strokeWidth={2.4} />
            </span>
          </div>
          <div className="absolute inset-x-5 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/10">
            <div key={deal.id} className="flash-progress h-full bg-[#ff385c]" style={{ '--flash-ms': `${FLASH_MS}ms` } as React.CSSProperties} />
          </div>
        </button>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -36, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -22, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }}
      className="pointer-events-auto fixed inset-x-3 top-3 z-50 mx-auto w-auto max-w-[540px] sm:left-1/2 sm:right-auto sm:w-[540px] sm:-translate-x-1/2"
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className="glass-solid relative block w-full overflow-hidden rounded-[30px] text-left shadow-[0_26px_60px_-18px_rgba(20,18,60,0.5)]"
      >
        <div className="flex items-center gap-3 p-2.5 pr-3.5">
          <ProductTile product={product} className="size-[58px] shrink-0 rounded-[17px]" iconClassName="size-8" imageClassName="p-1.5" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-coral px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-coral-foreground">
                <span className="relative flex size-1.5">
                  <span className="radar-ping absolute inline-flex size-1.5 rounded-full text-white" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-white" />
                </span>
                Anlık düşüş
              </span>
              <span className="truncate text-[11.5px] font-medium text-ink">{market.name}</span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold" style={{ color: vColor }}>
                <VerdictIcon className="size-3" />
              </span>
            </div>
            <p className="line-clamp-1 text-[13px] font-semibold tracking-[-0.01em] text-foreground">{product.name}</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-[11.5px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
              <span className="text-[19px] font-bold leading-none tracking-[-0.035em] text-foreground tnum">{formatTL(deal.price)}</span>
              <span className="rounded-full bg-coral/10 px-2 py-0.5 text-[11px] font-bold leading-tight text-coral">%{deal.discountPct}</span>
              <span className="ml-auto flex size-7 items-center justify-center rounded-full bg-coral text-coral-foreground">
                <ArrowUpRight className="size-4" strokeWidth={2.4} />
              </span>
            </div>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-surface-2">
          <div
            key={deal.id}
            className="flash-progress h-full bg-coral"
            style={{ '--flash-ms': `${FLASH_MS}ms` } as React.CSSProperties}
          />
        </div>
      </button>
    </motion.div>
  )
}
