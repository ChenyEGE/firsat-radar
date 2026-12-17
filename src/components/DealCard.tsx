import { ArrowUpRight, Clock, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import {
  MARKETPLACES,
  VERDICT_META,
  categoryLabel,
  formatTL,
  timeAgo,
  type Deal,
  type Product,
} from '@/data/types'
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
  const category = { name: categoryLabel(product.category) }
  const isReal = deal.verdict === 'real'
  const isUnverified = deal.verdict === 'unverified'
  const verdictMeta = VERDICT_META[deal.verdict]

  return (
    <button
      type="button"
      onClick={() => onOpen(product.id)}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-card/85 text-left transition-all duration-300 hover:-translate-y-1 hover:border-white/15 hover:bg-card hover:shadow-[0_22px_50px_-24px_rgba(0,0,0,0.9)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/70',
        deal.live && 'animate-ticker-in',
      )}
    >
      <div className="relative">
        <ProductTile product={product} className="aspect-[4/3] w-full" iconClassName="size-14" imageClassName="p-2.5" />

        {/* indirim rozeti */}
        <span
          className={cn(
            'absolute left-3 top-3 rounded-lg px-2 py-1 font-mono text-sm font-bold leading-none shadow-lg backdrop-blur',
            isUnverified ? 'bg-[#7fb8ff] text-black' : isReal ? 'bg-signal text-primary-foreground' : 'bg-warn text-black',
          )}
        >
          %{deal.discountPct}
        </span>

        {/* karar rozeti */}
        <span
          className={cn(
            'absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] backdrop-blur-md',
            isUnverified
              ? 'border-[#7fb8ff]/30 bg-black/55 text-[#7fb8ff]'
              : isReal
                ? 'border-signal/30 bg-black/55 text-signal'
                : 'border-warn/30 bg-black/55 text-warn',
          )}
        >
          {isUnverified ? <ShieldQuestion className="size-3" /> : isReal ? <Zap className="size-3" /> : <ShieldAlert className="size-3" />}
          {verdictMeta.label}
        </span>

        {deal.live && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-signal backdrop-blur">
            <span className="size-1.5 rounded-full bg-signal" /> yeni
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center gap-2 text-[11px] text-ink">
          <span
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium"
            style={{ color: market.color, background: market.bg }}
          >
            <span className="size-1.5 rounded-full" style={{ background: market.color }} />
            {market.name}
          </span>
          <span>{category.name}</span>
          <span className="ml-auto inline-flex items-center gap-1">
            <Clock className="size-3" />
            {timeAgo(deal.at, now)}
          </span>
        </div>

        <h3 className="line-clamp-2 min-h-[2.6em] text-[15px] font-medium leading-[1.3] text-foreground/95">
          {product.name}
        </h3>

        <div className="mt-auto flex items-end justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span
                className={cn(
                  'font-mono text-[22px] font-semibold leading-none tracking-tight',
                  isUnverified ? 'text-[#7fb8ff]' : isReal ? 'text-signal' : 'text-warn',
                )}
              >
                {formatTL(deal.price)}
              </span>
              <span className="text-xs text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
            </div>
            <p className="mt-1.5 text-[11px] text-ink">{product.hook}</p>
          </div>
          <Sparkline history={product.history} verdict={deal.verdict} className="shrink-0" />
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
          <span className={cn(isUnverified ? 'text-[#7fb8ff]/90' : isReal ? 'text-signal/90' : 'text-warn/90')}>
            {isUnverified
              ? 'Doğrulama bekleniyor'
              : isReal
                ? product.aboveLowPct <= 0
                  ? '90 günün en düşük fiyatı'
                  : '90 gün dibine yakın'
                : `90 gün dibinin %${Math.max(1, product.aboveLowPct)} üzerinde`}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-foreground/70 transition-colors group-hover:text-foreground">
            Geçmişi gör <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </button>
  )
}

