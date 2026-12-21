import { ArrowUpRight, Clock, Flame } from 'lucide-react'
import { formatTL, type AkakceDiscount, type EpeyDeal } from '@/data/types'
import { FavButton } from '@/components/DealCard'
import { cn } from '@/lib/utils'

/**
 * Birleşik fırsat ürünü: Akakçe (son yakalanan indirimler + sepette indirimle en ucuz) ve
 * Epey (fırsat ürünler) aynı listede, sitelerin kendi kart düzenlerine göre gösterilir.
 *
 * Akakçe kartı (akakce.com "Sepette İndirimle En Ucuz" / ana sayfa HPL yapısı):
 *   görsel → sol üstte şerit rozet ("Sepette 200 TL ↓" mor, "8.871 TL kaçtı!" kırmızı)
 *   → başlık (gri) → "En Ucuz" → mor fiyat + sağda "+22 FİYAT" → marka/satıcı.
 * Epey kartı (epey.com "Fırsat Ürünler" tablo hücresi):
 *   krem ince çerçeve, ortalanmış görsel → kategori → ad → siyah kalın fiyat → "7 site, 8 fiyat".
 */
export interface UnifiedDeal {
  key: string
  source: 'akakce' | 'epey'
  name: string
  price: number | null
  image: string
  url: string
  /** Şerit rozet metni: "Sepette 200 TL ↓", "%13 düşüş", "8.871 TL kaçtı!" */
  badge: string
  /** 'discount' = yeşil düşüş, 'red' = "kaçtı", 'sepette' = mor sepette indirim */
  badgeKind: 'discount' | 'sepette' | 'red' | 'none'
  category: string
  brand: string
  sellerCount: number
  /** "+22 FİYAT" (Akakçe) / "7 site, 8 fiyat" (Epey) */
  offerText: string
  /** "3sa önce" gibi zaman rozeti (Akakçe son düşüşler) */
  timeText: string
  dropRatio: number
}

export function fromAkakce(d: AkakceDiscount): UnifiedDeal {
  const isSon = d.tag === 'son'
  let badge = ''
  let badgeKind: UnifiedDeal['badgeKind'] = 'none'
  if (d.badge && /kaçtı/i.test(d.badge)) {
    badge = d.badge
    badgeKind = 'red'
  } else if (isSon) {
    badge = d.dropRatio ? `%${d.dropRatio} düşüş` : ''
    badgeKind = d.dropRatio ? 'discount' : 'none'
  } else {
    badge = d.badge || (d.dropRatio ? `%${d.dropRatio} düşüş` : '')
    badgeKind = d.badge ? 'sepette' : d.dropRatio ? 'discount' : 'none'
  }
  return {
    key: d.id,
    source: 'akakce',
    name: d.name,
    price: d.price,
    image: d.image,
    url: d.url,
    badge,
    badgeKind,
    category: d.category || 'Diğer',
    brand: d.brand || '',
    sellerCount: d.sellerCount || 0,
    offerText: d.sellerCount ? `+${d.sellerCount} FİYAT` : '',
    timeText: isSon && d.badge && !/^şimdi$/i.test(d.badge) ? d.badge : '',
    dropRatio: d.dropRatio || 0,
  }
}

export function fromEpey(d: EpeyDeal): UnifiedDeal {
  return {
    key: d.id,
    source: 'epey',
    name: d.name,
    price: d.price,
    image: d.image,
    url: d.url,
    badge: '',
    badgeKind: 'none',
    category: d.category || 'Diğer',
    brand: '',
    sellerCount: d.sellerCount || 0,
    offerText: d.sitesText || (d.offerCount ? `${d.sellerCount ?? 0} site, ${d.offerCount} fiyat` : ''),
    timeText: '',
    dropRatio: 0,
  }
}

const RIBBON: Record<UnifiedDeal['badgeKind'], { bg: string; fg: string }> = {
  sepette: { bg: '#f0ebff', fg: '#754bed' },
  discount: { bg: '#e3f4ec', fg: '#1f8a4c' },
  red: { bg: '#ffe9e9', fg: '#d64545' },
  none: { bg: '#f1ece3', fg: '#5c5a55' },
}

/** Akakçe fiyatı: "1.499,00 TL" — kuruş kısmı küçük yazılır (site görünümü) */
function AkakcePrice({ price }: { price: number }) {
  const hasKurus = Math.round(price * 100) % 100 !== 0
  const whole = new Intl.NumberFormat('tr-TR').format(Math.floor(price))
  const cents = String(Math.round((price % 1) * 100)).padStart(2, '0')
  return (
    <span className="inline-flex items-baseline font-extrabold leading-none text-[#754bed]">
      <span className="text-[19px] tracking-[-0.02em] tnum">{whole}</span>
      {hasKurus && <span className="text-[12px] tnum">,{cents}</span>}
      <span className="ml-0.5 text-[11.5px] font-bold">TL</span>
    </span>
  )
}

export interface MarketDealCardProps {
  deal: UnifiedDeal
  saved: boolean
  onToggleSave: (key: string) => void
  /** 4 sütun: yalnız görsel + fiyat */
  compact?: boolean
}

export function MarketDealCard({ deal, saved, onToggleSave, compact }: MarketDealCardProps) {
  const ribbon = RIBBON[deal.badgeKind]
  const isEpey = deal.source === 'epey'

  if (compact) {
    return (
      <div className="relative">
        <a
          href={deal.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'press ds-focus group flex w-full flex-col overflow-hidden rounded-[14px] bg-white p-1 text-left focus-visible:outline-none',
            isEpey ? 'ring-1 ring-[#f0e8c8]' : 'ring-1 ring-black/[0.06]',
          )}
        >
          <div className="relative">
            <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[10px] bg-white">
              {deal.image ? (
                <img src={deal.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1" />
              ) : (
                <Flame className="size-6 text-coral" />
              )}
            </div>
            {deal.badge && (
              <span
                className="absolute left-0 top-1.5 max-w-[92%] truncate rounded-r-full px-1.5 py-0.5 text-[9px] font-extrabold leading-none"
                style={{ background: ribbon.bg, color: ribbon.fg }}
              >
                {deal.badge}
              </span>
            )}
          </div>
          <div className="px-0.5 pt-1">
            <span className="block truncate text-[12.5px] font-extrabold leading-none text-foreground tnum">
              {deal.price != null ? formatTL(deal.price) : '—'}
            </span>
            <span className="mt-0.5 block truncate text-[9px] font-bold" style={{ color: isEpey ? '#d96142' : '#754bed' }}>
              {isEpey ? 'epey' : 'akakçe'}
            </span>
          </div>
        </a>
        <FavButton
          saved={saved}
          onToggle={() => onToggleSave(deal.key)}
          productName={deal.name}
          className="absolute right-1.5 top-1.5 size-6 [&_svg]:size-3"
        />
      </div>
    )
  }

  // ---------- Akakçe kartı ----------
  if (!isEpey) {
    return (
      <div className="relative">
        <a
          href={deal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="press ds-focus group flex w-full flex-col overflow-hidden rounded-[14px] bg-white p-2.5 text-left shadow-[0_8px_20px_-16px_rgba(40,35,20,0.4)] ring-1 ring-black/[0.06] focus-visible:outline-none"
        >
          <div className="relative">
            <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[10px] bg-white">
              {deal.image ? (
                <img
                  src={deal.image}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="size-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.04]"
                />
              ) : (
                <Flame className="size-8 text-coral" />
              )}
            </div>
            {deal.badge ? (
              <span
                className="absolute left-0 top-2 inline-flex max-w-[88%] items-center truncate rounded-r-full px-2 py-1 text-[11px] font-extrabold leading-none"
                style={{ background: ribbon.bg, color: ribbon.fg }}
              >
                {deal.badge}
              </span>
            ) : (
              <span className="absolute left-0 top-2 rounded-r-full bg-[#fff4dc] px-2 py-1 text-[10.5px] font-extrabold leading-none text-[#a86200]">akakçe</span>
            )}
          </div>

          <div className="flex flex-1 flex-col px-0.5 pt-2">
            <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] font-medium leading-[1.25] text-[#627285]">{deal.name}</h3>
            <p className="mt-0.5 text-[11px] font-extrabold tracking-[0.01em] text-[#2f3640]">En Ucuz</p>
            <div className="mt-1.5 flex items-end justify-between gap-1.5">
              {deal.price != null ? <AkakcePrice price={deal.price} /> : <span className="text-[13px] font-bold text-ink">—</span>}
              {deal.offerText && <span className="pb-0.5 shrink-0 text-[10px] font-bold text-[#1675d5]">{deal.offerText}</span>}
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-ink">
              {deal.brand && <span className="truncate font-semibold text-foreground/80">{deal.brand}</span>}
              {deal.brand && deal.sellerCount > 0 && <span className="text-ink/40">·</span>}
              {deal.sellerCount > 0 && <span className="shrink-0">{deal.sellerCount} satıcı</span>}
              {deal.timeText && (
                <span className="ml-auto inline-flex shrink-0 items-center gap-1">
                  <Clock className="size-3" /> {deal.timeText}
                </span>
              )}
            </div>
          </div>
        </a>
        <FavButton
          saved={saved}
          onToggle={() => onToggleSave(deal.key)}
          productName={deal.name}
          className="absolute right-3 top-3 size-8 [&_svg]:size-3.5"
        />
      </div>
    )
  }

  // ---------- Epey kartı ----------
  return (
    <div className="relative">
      <a
        href={deal.url}
        target="_blank"
        rel="noopener noreferrer"
        className="press ds-focus group flex w-full flex-col overflow-hidden rounded-[12px] border border-[#f0e8c8] bg-white p-2.5 text-left shadow-[0_8px_20px_-18px_rgba(60,50,20,0.35)] focus-visible:outline-none"
      >
        <div className="relative">
          <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden bg-white">
            {deal.image ? (
              <img
                src={deal.image}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="size-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.04]"
              />
            ) : (
              <Flame className="size-8 text-coral" />
            )}
          </div>
          <span className="absolute left-0 top-1.5 rounded-r-full bg-[#fdeee8] px-2 py-0.5 text-[10px] font-extrabold leading-none text-[#d96142]">epey</span>
        </div>

        <div className="flex flex-1 flex-col px-0.5 pt-2.5">
          <p className="truncate text-[11.5px] text-ink">{deal.category}</p>
          <h3 className="mt-0.5 line-clamp-2 min-h-[2.5em] text-[14px] font-semibold leading-[1.25] text-foreground">{deal.name}</h3>
          <div className="mt-1.5 flex items-baseline justify-between gap-1.5">
            <span className="text-[17px] font-extrabold leading-none tracking-[-0.02em] text-foreground tnum">
              {deal.price != null ? formatTL(deal.price) : '—'}
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-[#d96142]" />
          </div>
          {deal.offerText && <p className="mt-1 text-[11.5px] text-ink">{deal.offerText}</p>}
        </div>
      </a>
      <FavButton
        saved={saved}
        onToggle={() => onToggleSave(deal.key)}
        productName={deal.name}
        className="absolute right-3 top-3 size-8 [&_svg]:size-3.5"
      />
    </div>
  )
}
