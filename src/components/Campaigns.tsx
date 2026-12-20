import { useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronRight, Flame, Globe, Store, Tag, TrendingDown } from 'lucide-react'
import {
  formatNumber,
  formatTL,
  type AkakceDiscount,
  type Campaign,
  type EpeyDeal,
} from '@/data/types'
import { Badge, BottomSheet, Button, Segmented } from '@/components/kit'

export interface CampaignsProps {
  campaigns: Campaign[]
  akakceDiscounts: AkakceDiscount[]
  epeyDeals: EpeyDeal[]
  epeyTotal: number
}

type SheetTab = 'campaigns' | 'epey' | 'discounts'

/**
 * Akakçe api6 + Epey'den çekilen güncel kampanya/fırsat bölümü.
 * - Üstte yatay kaydırılan kampanya kartları (Akakçe) + Epey fırsat ürünleri
 * - "Tümünü gör" → alt sayfa (BottomSheet): tüm kampanyalar, Epey listesi, son düşenler
 */
export function CampaignsSection({ campaigns, akakceDiscounts, epeyDeals, epeyTotal }: CampaignsProps) {
  const [open, setOpen] = useState(false)
  const [sheetTab, setSheetTab] = useState<SheetTab>('campaigns')
  const totalCount = campaigns.length + epeyDeals.length + akakceDiscounts.length
  if (totalCount === 0) return null
  const firstTab: SheetTab = campaigns.length ? 'campaigns' : epeyDeals.length ? 'epey' : 'discounts'
  const openSheet = (t: SheetTab) => {
    setSheetTab(t)
    setOpen(true)
  }

  return (
    <section className="mb-6" aria-label="Güncel kampanyalar">
      {/* Kampanyalar (Akakçe) */}
      {campaigns.length > 0 && (
        <>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[21px] font-bold leading-tight tracking-[-0.03em] text-foreground lg:text-[25px]">Güncel Kampanyalar</h2>
              <p className="mt-1 truncate text-[13px] text-ink">
                Akakçe'de {campaigns.length} aktif kampanya{epeyDeals.length ? ` · Epey'de ${formatNumber(epeyTotal || epeyDeals.length)} fırsat ürünü` : ''}
              </p>
            </div>
            <Button size="sm" variant="outline" className="h-10 px-4 text-[13px]" trailing={<ChevronRight className="size-4" />} onClick={() => openSheet(firstTab)}>
              Tümü
            </Button>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {campaigns.slice(0, 12).map((c) => (
              <a
                key={c.id}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ios-card press ds-focus group relative block w-[228px] shrink-0 overflow-hidden rounded-[20px] text-left focus-visible:outline-none lg:w-auto"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#f1ece3]">
                  <img
                    src={c.imageDesktop || c.image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement
                      const fb = c.image
                      if (fb && img.src !== fb) {
                        img.src = fb
                        return
                      }
                      img.style.display = 'none'
                    }}
                  />
                  {c.vendorLogo && (
                    <span className="absolute left-2 top-2 flex size-9 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 shadow-sm ring-1 ring-black/5">
                      <img src={c.vendorLogo} alt="" className="size-full object-contain" referrerPolicy="no-referrer" loading="lazy" />
                    </span>
                  )}
                  {c.dateRange && (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[11px] font-bold leading-none text-[#1b2330] shadow-sm">
                      <CalendarDays className="size-3" /> {c.dateRange.split(' - ')[1] || c.dateRange}
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <h3 className="line-clamp-2 min-h-[2.5em] text-[14px] font-bold leading-[1.25] tracking-[-0.015em] text-foreground">{c.title}</h3>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1 text-[12px] font-semibold text-ink">
                      <Store className="size-3.5 shrink-0" />
                      <span className="truncate">{c.storeName || 'Akakçe'}</span>
                    </span>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground">
                      <ArrowUpRight className="size-4" strokeWidth={2.5} />
                    </span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </>
      )}

      {/* Epey fırsat ürünleri */}
      {epeyDeals.length > 0 && (
        <div className="mt-2">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold leading-tight tracking-[-0.025em] text-foreground">Epey'de Fırsat Ürünler</h2>
            </div>
            <button
              type="button"
              onClick={() => openSheet('epey')}
              className="press ds-focus inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-bold text-coral"
            >
              Tümü <ChevronRight className="size-3.5" />
            </button>
          </div>
          <div className="no-scrollbar -mx-4 mt-2 flex gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {epeyDeals.slice(0, 6).map((d) => (
              <a
                key={d.id}
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ios-card press ds-focus flex w-[200px] shrink-0 items-center gap-2.5 rounded-[16px] p-2 focus-visible:outline-none lg:w-auto"
              >
                <span className="tile-soft flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-white">
                  {d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1" /> : <Flame className="size-5 text-coral" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[12px] font-semibold leading-[1.2] text-foreground">{d.name}</span>
                  <span className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-[15px] font-bold leading-none text-foreground tnum">{formatTL(d.price)}</span>
                    {d.category && <span className="truncate text-[10.5px] text-ink">{d.category}</span>}
                  </span>
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Tüm liste (alt sayfa) */}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Güncel Kampanyalar"
        description="Akakçe ve Epey'den canlı çekilen kampanya ve fırsatlar"
      >
        <Segmented
          ariaLabel="Kampanya kaynağı"
          value={sheetTab}
          onChange={setSheetTab}
          className="mb-3"
          options={[
            { value: 'campaigns', label: `Kampanyalar ${campaigns.length ? `(${campaigns.length})` : ''}` },
            { value: 'epey', label: `Epey ${epeyDeals.length ? `(${epeyDeals.length})` : ''}` },
            { value: 'discounts', label: `Son düşenler ${akakceDiscounts.length ? `(${akakceDiscounts.length})` : ''}` },
          ]}
        />
        {sheetTab === 'campaigns' && (
          <div className="space-y-2.5 pb-2">
            {campaigns.length === 0 && <p className="py-6 text-center text-[13px] text-ink">Şu an aktif kampanya yok.</p>}
            {campaigns.map((c) => (
              <a
                key={c.id}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="press ds-focus flex items-center gap-3 rounded-[18px] bg-surface p-2.5 focus-visible:outline-none"
              >
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white p-2 ring-1 ring-border">
                  {c.vendorLogo ? <img src={c.vendorLogo} alt="" className="size-full object-contain" loading="lazy" referrerPolicy="no-referrer" /> : <Tag className="size-5 text-coral" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-bold leading-[1.25] text-foreground">{c.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink">
                    <span className="inline-flex items-center gap-1 font-semibold text-foreground/80">
                      <Store className="size-3" /> {c.storeName || 'Akakçe'}
                    </span>
                    {c.dateRange && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="size-3" /> {c.dateRange}
                      </span>
                    )}
                    {c.external && (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="size-3" /> harici site
                      </span>
                    )}
                  </span>
                </span>
                <ArrowUpRight className="size-4 shrink-0 text-coral" />
              </a>
            ))}
          </div>
        )}
        {sheetTab === 'epey' && (
          <div className="space-y-2 pb-2">
            {epeyDeals.length === 0 && <p className="py-6 text-center text-[13px] text-ink">Epey fırsat listesi henüz çekilmedi.</p>}
            {epeyDeals.map((d) => (
              <a
                key={d.id}
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="press ds-focus flex items-center gap-3 rounded-[18px] bg-surface p-2 focus-visible:outline-none"
              >
                <span className="tile-soft flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white">
                  {d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1.5" /> : <Flame className="size-5 text-coral" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] font-bold leading-[1.22] text-foreground">{d.name}</span>
                  <span className="mt-1 flex items-center gap-2 text-[11.5px] text-ink">
                    {d.category && <Badge tone="neutral" soft size="sm" className="px-2 py-0.5 text-[10.5px]">{d.category}</Badge>}
                    {d.sitesText && <span className="truncate">{d.sitesText}</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-bold leading-none text-foreground tnum">{formatTL(d.price)}</span>
                  <ArrowUpRight className="ml-auto mt-1.5 size-3.5 text-coral" />
                </span>
              </a>
            ))}
          </div>
        )}
        {sheetTab === 'discounts' && (
          <div className="space-y-2 pb-2">
            {akakceDiscounts.length === 0 && <p className="py-6 text-center text-[13px] text-ink">Son düşen ürün bulunamadı.</p>}
            {akakceDiscounts.map((d) => (
              <a
                key={d.id}
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="press ds-focus flex items-center gap-3 rounded-[18px] bg-surface p-2 focus-visible:outline-none"
              >
                <span className="tile-soft flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white">
                  {d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1.5" /> : <TrendingDown className="size-5 text-signal" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] font-bold leading-[1.22] text-foreground">{d.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink">
                    {d.brand && <span className="font-semibold text-foreground/80">{d.brand}</span>}
                    {d.badge && <span className="rounded-full bg-signal/10 px-2 py-0.5 text-[10.5px] font-bold text-signal">{d.badge}</span>}
                    {d.sellerCount > 0 && <span>{d.sellerCount} satıcı</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {d.price != null && <span className="block text-[15px] font-bold leading-none text-foreground tnum">{formatTL(d.price)}</span>}
                  {d.dropRatio > 0 && <span className="mt-1 block text-[11px] font-bold text-signal">%{d.dropRatio} düşüş</span>}
                </span>
              </a>
            ))}
          </div>
        )}
      </BottomSheet>
    </section>
  )
}
