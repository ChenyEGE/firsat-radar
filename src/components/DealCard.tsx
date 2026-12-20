import { Clock, Heart, ShieldAlert, ShieldQuestion, Zap } from 'lucide-react'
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

/** Görünen ad: "Reklam - ", "Sponsorlu" gibi mağaza eklerini temizler */
export function cleanDisplayName(name: string) {
  return name
    .replace(/^\s*(reklam|sponsorlu)\s*[-–—•|:]*\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim() || name
}

const VERDICT_STYLE: Record<Deal['verdict'], { bg: string; fg: string; label: string; short: string }> = {
  real: { bg: 'var(--signal)', fg: '#ffffff', label: 'Gerçek fırsat', short: 'Gerçek' },
  suspicious: { bg: 'var(--warn)', fg: '#1f1400', label: 'Şüpheli indirim', short: 'Şüpheli' },
  unverified: { bg: 'var(--info)', fg: '#ffffff', label: 'Doğrulanmadı', short: 'Doğrulanmadı' },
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
        'press flex size-8 items-center justify-center rounded-full bg-white/85 backdrop-blur-md shadow-[0_4px_14px_-6px_rgba(20,20,50,0.45)] ring-1 ring-white/70',
        className,
      )}
    >
      <Heart className={cn('size-4 transition-colors', saved ? 'fill-coral text-coral' : 'text-[#2a2838]')} />
    </button>
  )
}

/** Görselin sol alt köşesindeki karar etiketi: indirim gerçek mi, şişirilmiş mi? */
function VerdictPill({ verdict, small, iconOnly }: { verdict: Deal['verdict']; small?: boolean; iconOnly?: boolean }) {
  const s = VERDICT_STYLE[verdict]
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 overflow-hidden whitespace-nowrap rounded-full font-bold leading-none shadow-[0_6px_16px_-8px_rgba(10,10,30,0.55)]',
        iconOnly ? 'size-[22px] justify-center' : small ? 'px-1.5 py-1 text-[9px]' : 'px-2 py-1.5 text-[11px]',
      )}
      style={{ background: s.bg, color: s.fg }}
      title={s.label}
      aria-label={s.label}
    >
      <VerdictIcon verdict={verdict} className={small || iconOnly ? 'size-2.5' : 'size-3'} />
      {!iconOnly && (small ? s.short : s.label)}
    </span>
  )
}

export function DealCard({ deal, product, now, onOpen, compact, dense, saved, onToggleSave }: DealCardProps) {
  const market = MARKETPLACES[product.marketplace]
  const ago = timeAgo(deal.at, now)
  const title = cleanDisplayName(product.name)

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
            <span className="absolute bottom-1.5 left-1.5">
              <VerdictPill verdict={deal.verdict} iconOnly />
            </span>
          </div>
          <div className="min-w-0 px-0.5 pb-0.5 pt-1.5">
            <h3 className="line-clamp-2 min-h-[2.3em] text-[10.5px] font-semibold leading-[1.16] tracking-[-0.01em] text-foreground">
              {title}
            </h3>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1">
              <span className="text-[13px] font-bold leading-none tracking-[-0.02em]">{formatTL(deal.price)}</span>
              <span className="text-[9px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[9px] text-ink">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: market.color }} />
              <span className="truncate">{market.name}</span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
                <Clock className="size-2.5" />
                {ago.replace(' önce', '')}
              </span>
            </div>
          </div>
        </button>
        {onToggleSave && (
          <FavButton
            saved={Boolean(saved)}
            onToggle={() => onToggleSave(product.id)}
            productName={title}
            className="absolute right-2.5 top-2.5 size-6 [&_svg]:size-3"
          />
        )}
      </div>
    )
  }

  // 1 sıra görünüm: mobilde yatay kompakt kart (görsel solda), sm+ dikey kart
  if (!dense) {
    return (
      <div className={cn('group relative', deal.live && 'animate-ticker-in')}>
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="ios-card press flex w-full items-stretch gap-0 overflow-hidden rounded-[20px] p-1.5 text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 sm:flex-col sm:rounded-[22px]"
        >
          <div className="relative w-[116px] shrink-0 sm:w-full">
            <ProductTile
              product={product}
              className="aspect-square h-full w-full rounded-[15px] sm:aspect-[4/3] sm:h-auto sm:rounded-[17px]"
              iconClassName="size-8 sm:size-11"
              imageClassName="p-2 sm:p-3"
            />
            <span className="absolute left-1.5 top-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold leading-none text-coral-foreground sm:left-2 sm:top-2 sm:px-2 sm:py-1 sm:text-[11.5px]">
              %{deal.discountPct}
            </span>
            <span className="absolute bottom-1.5 left-1.5 sm:hidden">
              <VerdictPill verdict={deal.verdict} small />
            </span>
            <span className="absolute bottom-2 left-2 hidden sm:inline-flex">
              <VerdictPill verdict={deal.verdict} />
            </span>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-center pb-1 pl-2.5 pr-9 pt-1 sm:px-1 sm:pb-0.5 sm:pt-2.5">
            <h3 className="line-clamp-2 text-[12.5px] font-semibold leading-[1.24] tracking-[-0.015em] text-foreground sm:min-h-[2.4em] sm:text-[13px]">
              {title}
            </h3>

            <div className="mt-1.5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="text-[17px] font-bold leading-none tracking-[-0.035em] text-foreground sm:text-[19px]">
                    {formatTL(deal.price)}
                  </span>
                  <span className="text-[10.5px] text-ink line-through tnum sm:text-[11px]">{formatTL(deal.oldPrice)}</span>
                </div>
              </div>
              <Sparkline history={product.history} verdict={deal.verdict} className="shrink-0 origin-right scale-90" />
            </div>

            <div className="mt-1.5 flex items-center gap-1 text-[10.5px] text-ink">
              <span className="inline-flex min-w-0 items-center gap-1 font-semibold" style={{ color: market.color }}>
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: market.color }} />
                <span className="truncate">{market.name}</span>
              </span>
              <span className="hidden shrink-0 text-ink/45 sm:inline">·</span>
              <span className="hidden truncate sm:inline">{categoryLabel(product.category)}</span>
              <Clock className="ml-auto size-2.5 shrink-0 sm:ml-0" />
              <span className="shrink-0">{ago}</span>
              {deal.live && (
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-coral/10 px-1.5 py-0.5 text-[9px] font-bold leading-none text-coral">
                  <span className="size-1.5 rounded-full bg-coral" /> yeni
                </span>
              )}
            </div>
          </div>
        </button>
        {onToggleSave && (
          <FavButton
            saved={Boolean(saved)}
            onToggle={() => onToggleSave(product.id)}
            productName={title}
            className="absolute right-2.5 top-2.5 size-7 [&_svg]:size-3.5 sm:right-3 sm:top-3 sm:size-8 sm:[&_svg]:size-4"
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
        className="ios-card press flex w-full flex-col overflow-hidden rounded-[18px] p-1.5 text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
      >
        <div className="relative">
          <ProductTile
            product={product}
            className="aspect-square w-full rounded-[14px]"
            iconClassName="size-8"
            imageClassName="p-1.5"
          />
          <span className="absolute left-1.5 top-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold leading-none text-coral-foreground">
            %{deal.discountPct}
          </span>
          <span className="absolute bottom-1.5 left-1.5">
            <VerdictPill verdict={deal.verdict} small />
          </span>
        </div>

        <div className="flex flex-1 flex-col px-1 pt-2 pb-0.5">
          <h3 className="line-clamp-2 min-h-[2.4em] text-[11.5px] font-semibold leading-[1.22] tracking-[-0.015em] text-foreground">
            {title}
          </h3>

          <div className="mt-1.5 flex items-end justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className="text-[15px] font-bold leading-none tracking-[-0.035em] text-foreground">{formatTL(deal.price)}</span>
              <span className="text-[10px] text-ink line-through tnum">{formatTL(deal.oldPrice)}</span>
            </div>
          </div>

          <div className="mt-1.5 flex items-center gap-1 text-[9.5px] text-ink">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: market.color }} />
            <span className="truncate">{market.name}</span>
            <span className="text-ink/40">·</span>
            <Clock className="size-2.5 shrink-0" />
            <span className="shrink-0">{ago.replace(' önce', '')}</span>
            {deal.live && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-coral" aria-label="yeni düştü" />}
          </div>
        </div>
      </button>
      {onToggleSave && (
        <FavButton
          saved={Boolean(saved)}
          onToggle={() => onToggleSave(product.id)}
          productName={title}
          className="absolute right-2.5 top-2.5 size-7 [&_svg]:size-3.5"
        />
      )}
    </div>
  )
}
