import { useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronRight, Flame, Globe, Store, Tag } from 'lucide-react'
import {
  formatNumber,
  formatTL,
  type AkakceDiscount,
  type Campaign,
  type EpeyDeal,
} from '@/data/types'
import { BottomSheet, Button, Segmented } from '@/components/kit'

export interface CampaignsProps {
  campaigns: Campaign[]
  akakceDeals: AkakceDiscount[]
  epeyDeals: EpeyDeal[]
  epeyTotal: number
}

type SheetTab = 'akakce' | 'epey' | 'campaigns'

/** Akakçe fırsatı için rozet metni: son düşüşte "%13 düşüş", sepette "Sepette 250 TL ↓" */
function akakceBadge(d: AkakceDiscount) {
  if (d.tag === 'son') return d.dropRatio ? `%${d.dropRatio} düşüş` : ''
  return d.badge || (d.dropRatio ? `%${d.dropRatio} düşüş` : '')
}
function akakceMeta(d: AkakceDiscount) {
  const parts: string[] = []
  if (d.tag === 'son' && d.badge && !/^şimdi$/i.test(d.badge)) parts.push(d.badge)
  if (d.tag === 'sepette') parts.push('sepette indirim')
  if (d.brand) parts.push(d.brand)
  if (d.sellerCount) parts.push(`${d.sellerCount} satıcı`)
  return parts.join(' · ')
}

function SourceDot({ color }: { color: string }) {
  return <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: color }} />
}

/** Yatay kaydırılan fırsat ürünü kartı (Akakçe / Epey) */
function DealRowCard({
  name,
  price,
  image,
  url,
  badge,
  badgeTone,
  meta,
  source,
}: {
  name: string
  price: number | null
  image: string
  url: string
  badge?: string
  badgeTone?: string
  meta?: string
  source: 'akakce' | 'epey'
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="ios-card press ds-focus flex w-[212px] shrink-0 items-center gap-2.5 rounded-[16px] p-2 focus-visible:outline-none lg:w-auto"
    >
      <span className="tile-soft flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-white">
        {image ? (
          <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1" />
        ) : (
          <Flame className="size-5 text-coral" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[12px] font-semibold leading-[1.2] text-foreground">{name}</span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          {price != null && <span className="text-[15px] font-bold leading-none text-foreground tnum">{formatTL(price)}</span>}
          {badge && (
            <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none" style={{ color: badgeTone || 'var(--signal)', background: 'color-mix(in srgb, currentColor 12%, transparent)' }}>
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-ink">
          <SourceDot color={source === 'akakce' ? '#f59e0b' : '#2f6fdb'} />
          <span className="truncate">{source === 'akakce' ? 'Akakçe' : 'Epey'}{meta ? ` · ${meta}` : ''}</span>
        </span>
      </span>
    </a>
  )
}

/** Alt sayfadaki tam liste satırı */
function DealListRow({
  name,
  price,
  image,
  url,
  badge,
  badgeTone,
  meta,
  source,
}: {
  name: string
  price: number | null
  image: string
  url: string
  badge?: string
  badgeTone?: string
  meta?: string
  source: 'akakce' | 'epey'
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="press ds-focus flex items-center gap-3 rounded-[18px] bg-surface p-2 focus-visible:outline-none"
    >
      <span className="tile-soft flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white">
        {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1.5" /> : <Flame className="size-5 text-coral" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[13px] font-bold leading-[1.22] text-foreground">{name}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-ink">
          <SourceDot color={source === 'akakce' ? '#f59e0b' : '#2f6fdb'} />
          <span className="font-semibold text-foreground/80">{source === 'akakce' ? 'Akakçe' : 'Epey'}</span>
          {meta && <span className="truncate">· {meta}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right">
        {price != null && <span className="block text-[15px] font-bold leading-none text-foreground tnum">{formatTL(price)}</span>}
        {badge ? (
          <span className="mt-1 inline-block rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none" style={{ color: badgeTone || 'var(--signal)', background: 'color-mix(in srgb, currentColor 12%, transparent)' }}>
            {badge}
          </span>
        ) : (
          <ArrowUpRight className="ml-auto mt-1.5 size-3.5 text-coral" />
        )}
      </span>
    </a>
  )
}

/**
 * "Fırsat Ürünleri" — Akakçe (son yakalanan indirimler + sepette indirimle en ucuz) ve
 * Epey (fırsat ürünler) listelerinden güncel fırsat ürünleri.
 */
export function CampaignsSection({ campaigns, akakceDeals, epeyDeals, epeyTotal }: CampaignsProps) {
  const [open, setOpen] = useState(false)
  const [sheetTab, setSheetTab] = useState<SheetTab>('akakce')
  const total = akakceDeals.length + epeyDeals.length
  if (total === 0 && campaigns.length === 0) return null

  const openSheet = (t: SheetTab) => {
    setSheetTab(t)
    setOpen(true)
  }
  const firstTab: SheetTab = akakceDeals.length ? 'akakce' : epeyDeals.length ? 'epey' : 'campaigns'
  const epeyLabel = epeyTotal && epeyTotal > epeyDeals.length ? `${formatNumber(epeyDeals.length)} / ${formatNumber(epeyTotal)}` : formatNumber(epeyDeals.length)

  return (
    <section className="mb-6" aria-label="Fırsat ürünleri">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[21px] font-bold leading-tight tracking-[-0.03em] text-foreground lg:text-[25px]">Fırsat Ürünleri</h2>
          <p className="mt-1 truncate text-[13px] text-ink">
            Akakçe {formatNumber(akakceDeals.length)} · Epey {epeyLabel} fırsat ürünü
          </p>
        </div>
        <Button size="sm" variant="outline" className="h-10 px-4 text-[13px]" trailing={<ChevronRight className="size-4" />} onClick={() => openSheet(firstTab)}>
          Tümü
        </Button>
      </div>

      {/* Akakçe fırsat ürünleri */}
      {akakceDeals.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 flex items-center gap-2">
            <SourceDot color="#f59e0b" />
            <h3 className="text-[14px] font-bold tracking-[-0.015em] text-foreground">Akakçe'de fırsat ürünler</h3>
            <span className="text-[11.5px] text-ink">son düşüşler · sepette indirim</span>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {akakceDeals.slice(0, 8).map((d) => (
              <DealRowCard
                key={d.id}
                source="akakce"
                name={d.name}
                price={d.price}
                image={d.image}
                url={d.url}
                badge={akakceBadge(d)}
                badgeTone={d.tag === 'son' ? 'var(--signal)' : d.badgeTone}
                meta={akakceMeta(d) || undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* Epey fırsat ürünleri */}
      {epeyDeals.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-2">
            <SourceDot color="#2f6fdb" />
            <h3 className="text-[14px] font-bold tracking-[-0.015em] text-foreground">Epey'de fırsat ürünler</h3>
            <span className="text-[11.5px] text-ink">{epeyTotal ? `${formatNumber(epeyTotal)} ürün` : ''}</span>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {epeyDeals.slice(0, 8).map((d) => (
              <DealRowCard
                key={d.id}
                source="epey"
                name={d.name}
                price={d.price}
                image={d.image}
                url={d.url}
                meta={d.category || undefined}
                badge={d.offerCount ? `${d.offerCount} fiyat` : undefined}
                badgeTone="var(--info)"
              />
            ))}
          </div>
        </div>
      )}

      {/* Tüm liste (alt sayfa) */}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Fırsat Ürünleri"
        description="Akakçe ve Epey'den canlı çekilen fırsat ürünler"
      >
        <Segmented
          ariaLabel="Fırsat kaynağı"
          value={sheetTab}
          onChange={setSheetTab}
          className="mb-3"
          options={[
            { value: 'akakce', label: `Akakçe (${akakceDeals.length})` },
            { value: 'epey', label: `Epey (${epeyDeals.length})` },
            { value: 'campaigns', label: `Kampanyalar (${campaigns.length})` },
          ]}
        />

        {sheetTab === 'akakce' && (
          <div className="space-y-2 pb-2">
            {akakceDeals.length === 0 && <p className="py-6 text-center text-[13px] text-ink">Akakçe fırsat ürünü bulunamadı.</p>}
            {akakceDeals.map((d) => (
              <DealListRow
                key={d.id}
                source="akakce"
                name={d.name}
                price={d.price}
                image={d.image}
                url={d.url}
                badge={akakceBadge(d)}
                badgeTone={d.tag === 'son' ? 'var(--signal)' : d.badgeTone}
                meta={akakceMeta(d) || undefined}
              />
            ))}
          </div>
        )}

        {sheetTab === 'epey' && (
          <div className="space-y-2 pb-2">
            {epeyDeals.length === 0 && <p className="py-6 text-center text-[13px] text-ink">Epey fırsat listesi henüz çekilmedi.</p>}
            {epeyDeals.map((d) => (
              <DealListRow
                key={d.id}
                source="epey"
                name={d.name}
                price={d.price}
                image={d.image}
                url={d.url}
                meta={[d.category, d.sitesText].filter(Boolean).join(' · ') || undefined}
                badge={d.offerCount ? `${d.offerCount} fiyat` : undefined}
                badgeTone="var(--info)"
              />
            ))}
          </div>
        )}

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
      </BottomSheet>
    </section>
  )
}

