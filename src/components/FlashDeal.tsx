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
 * Ekranın üst-orta kısmında ~1.9 sn kalan "anlık düşüş" kartı.
 * Kuyruk App tarafından yönetilir; bu bileşen yalnızca aktif kartı çizer.
 */
export function FlashDeal({ deal, product, paused, onPauseChange, onOpen }: FlashDealProps) {
  const market = MARKETPLACES[product.marketplace]
  const isReal = deal.verdict === 'real'
  const isUnverified = deal.verdict === 'unverified'
  const verdictMeta = VERDICT_META[deal.verdict]
  const accentBorder = isUnverified ? 'border-[#7fb8ff]/45 hover:border-[#7fb8ff]/70' : isReal ? 'border-signal/45 hover:border-signal/70' : 'border-warn/45 hover:border-warn/70'
  const accentText = isUnverified ? 'text-[#7fb8ff]' : isReal ? 'text-signal' : 'text-warn'
  const accentBg = isUnverified ? 'bg-[#7fb8ff]' : isReal ? 'bg-signal' : 'bg-warn'
  const accentSoft = isUnverified ? 'bg-[#7fb8ff]/15' : isReal ? 'bg-signal/15' : 'bg-warn/15'
  const accentLine = isUnverified ? 'via-[#7fb8ff]/80' : isReal ? 'via-signal/80' : 'via-warn/80'

  return (
    <motion.div
      initial={{ opacity: 0, y: -36, scale: 0.96, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: -22, scale: 0.97, filter: 'blur(4px)' }}
      transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
      className="pointer-events-auto fixed inset-x-3 top-4 z-50 mx-auto w-auto max-w-[600px] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2"
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className={cn(
          'group relative block w-full overflow-hidden rounded-2xl border bg-[#0d1218]/95 text-left shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl transition-colors',
          accentBorder,
        )}
      >
        {/* üst ışık çizgisi */}
        <span
          aria-hidden
          className={cn(
            'absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent',
            accentLine,
          )}
        />
        <div className="flex items-center gap-3 p-3 pr-4 sm:gap-4 sm:p-4">
          <ProductTile product={product} className="size-[68px] shrink-0 rounded-xl sm:size-[76px]" iconClassName="size-9 sm:size-10" />

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]',
                  accentSoft, accentText,
                )}
              >
                <span className="relative flex size-1.5">
                  <span
                    className={cn(
                      'radar-ping absolute inline-flex size-1.5 rounded-full',
                      accentText,
                    )}
                  />
                  <span className={cn('relative inline-flex size-1.5 rounded-full', accentBg)} />
                </span>
                Anlık düşüş
              </span>
              <span className="text-[11px] text-ink">{market.name}</span>
              <span
                className={cn(
                  'ml-auto inline-flex items-center gap-1 text-[11px] font-medium',
                  accentText,
                )}
              >
                {isUnverified ? <ShieldQuestion className="size-3" /> : isReal ? <Zap className="size-3" /> : <ShieldAlert className="size-3" />}
                {verdictMeta.label}
              </span>
            </div>

            <p className="line-clamp-1 text-[13px] font-medium text-foreground/90 sm:text-sm">{product.name}</p>

            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-xs text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
              <span className="inline-flex items-center gap-0.5 text-ink/80">
                <TrendingDown className="size-3.5" />
              </span>
              <span
                className={cn(
                  'font-mono text-lg font-semibold leading-none tracking-tight sm:text-xl',
                  accentText,
                )}
              >
                {formatTL(deal.price)}
              </span>
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold',
                  isUnverified ? 'bg-[#7fb8ff] text-black' : isReal ? 'bg-signal text-primary-foreground' : 'bg-warn text-black',
                )}
              >
                %{deal.discountPct}
              </span>
              <span className="ml-auto hidden items-center gap-1 text-[11px] text-ink transition-colors group-hover:text-foreground sm:inline-flex">
                Fiyat geçmişi <ArrowUpRight className="size-3" />
              </span>
            </div>
          </div>
        </div>

        {/* 1.9 sn'lik geri sayım çizgisi — hover'da durur */}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/5">
          <div
            key={deal.id}
            className={cn('flash-progress h-full', paused && 'is-paused', accentBg)}
            style={{ '--flash-ms': `${FLASH_MS}ms` } as React.CSSProperties}
          />
        </div>
      </button>
    </motion.div>
  )
}

