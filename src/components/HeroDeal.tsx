import { ArrowRight, ArrowUpRight, Flame, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
import { MARKETPLACES, categoryLabel, formatTL, timeAgo, type Deal, type Product } from '@/data/types'
import { ProductTile } from '@/components/ProductTile'
import { FavButton, verdictColor } from '@/components/DealCard'

interface HeroDealProps {
  deal: Deal
  product: Product
  now: number
  onOpen: (productId: string) => void
  saved: boolean
  onToggleSave: (productId: string) => void
}

function VerdictIcon({ verdict, className }: { verdict: Deal['verdict']; className?: string }) {
  if (verdict === 'unverified') return <ShieldQuestion className={className} />
  if (verdict === 'real') return <Zap className={className} />
  return <ShieldAlert className={className} />
}

const VERDICT_LABEL: Record<Deal['verdict'], string> = {
  real: 'Gerçek fırsat',
  suspicious: 'Şüpheli indirim',
  unverified: 'Doğrulanmadı',
}

/** Günün en iyi fırsatı: büyük görsel kart + yüzen fiyat hapı (mobil ve web) */
export function HeroDeal({ deal, product, now, onOpen, saved, onToggleSave }: HeroDealProps) {
  const market = MARKETPLACES[product.marketplace]
  const vColor = verdictColor(deal.verdict)

  return (
    <div className="animate-rise relative">
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        aria-label={`${product.name} — günün fırsatı, detayları aç`}
        className="ios-card press group block w-full overflow-hidden rounded-[32px] p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 lg:grid lg:grid-cols-[1.18fr_1fr] lg:gap-0 lg:p-3"
      >
        <div className="relative min-w-0">
          <ProductTile
            product={product}
            className="aspect-square w-full rounded-[24px] lg:aspect-[4/3] lg:h-auto lg:min-h-0 lg:rounded-[26px]"
            iconClassName="size-20"
            imageClassName="p-6 sm:p-10 lg:p-12"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/88 px-3 py-1.5 text-[12px] font-bold leading-none text-[#1b1a24] shadow-[0_6px_18px_-8px_rgba(20,20,60,0.5)] backdrop-blur-md">
            <Flame className="size-3.5 fill-coral text-coral" />
            Günün fırsatı
          </span>
          {deal.live && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/88 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-coral backdrop-blur-md">
              <span className="size-1.5 rounded-full bg-coral" /> yeni düştü
            </span>
          )}

          {/* Yüzen fiyat hapı (mobil) */}
          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-2.5 rounded-full bg-white/92 py-1.5 pl-4 pr-1.5 shadow-[0_16px_36px_-14px_rgba(25,20,60,0.55)] ring-1 ring-white/70 backdrop-blur-md lg:hidden">
            <div className="leading-none">
              <span className="block text-[10px] font-medium text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
              <span className="mt-0.5 block text-[19px] font-bold tracking-[-0.035em] text-[#1b1a24] tnum">{formatTL(deal.price)}</span>
            </div>
            <span className="flex size-10 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_8px_18px_-6px_color-mix(in_srgb,var(--coral)_75%,transparent)] transition-transform duration-300 group-hover:scale-105">
              <ArrowUpRight className="size-[18px]" strokeWidth={2.4} />
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col px-2.5 pb-2 pt-4 lg:justify-center lg:px-8 lg:py-6">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: market.color }}>
              <span className="size-2 rounded-full" style={{ background: market.color }} />
              {market.name}
            </span>
            <span className="text-ink/50">·</span>
            <span className="text-ink">{categoryLabel(product.category)}</span>
            <span className="text-ink/50">·</span>
            <span className="text-ink">{timeAgo(deal.at, now)}</span>
          </div>

          <h2 className="mt-2 line-clamp-2 text-balance text-[21px] font-bold leading-[1.14] tracking-[-0.035em] text-foreground lg:line-clamp-3 lg:text-[30px] lg:leading-[1.1]">
            {product.name}
          </h2>

          <p className="mt-1.5 line-clamp-1 text-[12.5px] text-ink lg:mt-3 lg:line-clamp-2 lg:text-[14px]">{product.hook}</p>

          {/* Web: büyük fiyat + mercan buton */}
          <div className="mt-5 hidden items-center gap-4 lg:flex">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-[42px] font-bold leading-none tracking-[-0.045em] tnum">{formatTL(deal.price)}</span>
                <span className="text-[16px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-coral px-2.5 py-1 text-[12px] font-bold leading-none text-coral-foreground">
                  %{deal.discountPct} indirim
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold leading-none"
                  style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 12%, transparent)` }}
                >
                  <VerdictIcon verdict={deal.verdict} className="size-3.5" />
                  {VERDICT_LABEL[deal.verdict]}
                </span>
              </div>
            </div>
            <span className="ml-auto flex size-14 shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_12px_26px_-10px_color-mix(in_srgb,var(--coral)_80%,transparent)] transition-transform duration-300 group-hover:scale-105">
              <ArrowRight className="size-6" strokeWidth={2.3} />
            </span>
          </div>

          {/* Mobil: karar etiketi */}
          <div className="mt-3 flex items-center gap-2 lg:hidden">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none"
              style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 12%, transparent)` }}
            >
              <VerdictIcon verdict={deal.verdict} className="size-3" />
              {VERDICT_LABEL[deal.verdict]}
            </span>
            <span className="rounded-full bg-coral/10 px-2.5 py-1 text-[11px] font-bold leading-none text-coral">
              %{deal.discountPct} indirim
            </span>
          </div>
        </div>
      </button>

      <FavButton
        saved={saved}
        onToggle={() => onToggleSave(product.id)}
        productName={product.name}
        className="absolute left-auto right-5 top-5 size-9 lg:right-6 lg:top-6"
      />
    </div>
  )
}

/** Yatay kaydırılan "senin için seçilenler" mini kartı */
export function MiniDeal({
  deal,
  product,
  onOpen,
  saved,
  onToggleSave,
}: {
  deal: Deal
  product: Product
  onOpen: (productId: string) => void
  saved: boolean
  onToggleSave: (productId: string) => void
}) {
  const market = MARKETPLACES[product.marketplace]
  return (
    <div className="relative w-[156px] shrink-0 sm:w-[176px]">
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className="ios-card press group block w-full overflow-hidden rounded-[24px] p-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
      >
        <div className="relative">
          <ProductTile
            product={product}
            className="aspect-square w-full rounded-[19px]"
            iconClassName="size-10"
            imageClassName="p-3"
          />
          <span className="absolute left-2 top-2 rounded-full bg-coral px-2 py-1 text-[11px] font-bold leading-none text-coral-foreground">
            %{deal.discountPct}
          </span>
          <span className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-white/92 text-[#1b1a24] shadow-[0_8px_18px_-8px_rgba(20,20,60,0.55)] ring-1 ring-white/70 transition-transform duration-300 group-hover:scale-105">
            <ArrowUpRight className="size-4" strokeWidth={2.4} />
          </span>
        </div>
        <div className="px-1.5 pb-1.5 pt-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-ink">
            <span className="size-1.5 rounded-full" style={{ background: market.color }} />
            <span className="truncate font-medium">{market.name}</span>
            <span className="ml-auto inline-flex items-center gap-0.5 font-semibold" style={{ color: verdictColor(deal.verdict) }}>
              <VerdictIcon verdict={deal.verdict} className="size-2.5" />
            </span>
          </div>
          <h3 className="mt-1 line-clamp-2 min-h-[2.4em] text-[12.5px] font-semibold leading-[1.22] tracking-[-0.015em] text-foreground">
            {product.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-[16px] font-bold leading-none tracking-[-0.035em] tnum">{formatTL(deal.price)}</span>
            <span className="text-[10.5px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
          </div>
        </div>
      </button>
      <FavButton
        saved={saved}
        onToggle={() => onToggleSave(product.id)}
        productName={product.name}
        className="absolute right-3 top-3 size-7 [&_svg]:size-3.5"
      />
    </div>
  )
}
