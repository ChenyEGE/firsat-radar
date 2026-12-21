import type { ReactNode } from 'react'
import {
  ArrowRight,
  Baby,
  BatteryCharging,
  Cable,
  Columns2,
  CookingPot,
  Footprints,
  Grid2x2,
  Headphones,
  Lamp,
  LayoutGrid,
  Laptop,
  Monitor,
  Plug,
  PlugZap,
  RefreshCw,
  Search,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  TrendingDown,
  Speaker,
  Sparkles,
  Tag as TagIcon,
  Tent,
  Tv,
  Utensils,
  Watch,
  X,
  type LucideIcon,
} from 'lucide-react'
import { formatNumber, type ScanStatus, type Snapshot } from '@/data/types'
import type { GridCols } from '@/data/prefs'
import { MarketDealCard, VERDICT_VIEW, type UnifiedDeal } from '@/components/MarketDealCard'
import { Button, EmptyState, SectionHeader, Segmented } from '@/components/kit'
import { DealSkeleton, LoadingScreen } from '@/components/Intro'
import { cn } from '@/lib/utils'

/** Fırsat ürünü kategorileri için ikon (bilinmeyenlerde etiket ikonu) */
const DEAL_CATEGORY_ICONS: Record<string, LucideIcon> = {
  Televizyon: Tv,
  Kulaklık: Headphones,
  'Bluetooth Kulaklık': Headphones,
  'Cep Telefonu': Smartphone,
  Laptop: Laptop,
  Tablet: Smartphone,
  'Kol Saati': Watch,
  Saat: Watch,
  Ayakkabı: Footprints,
  'Spor Ayakkabı': Footprints,
  Mont: Shirt,
  Ceket: Shirt,
  Gömlek: Shirt,
  'Bebek Arabası': Baby,
  'Bebek Bezi': Baby,
  'Bebek Maması': Baby,
  Parfüm: Sparkles,
  Ruj: Sparkles,
  'Saç Düzleştirici': Sparkles,
  'Robot Süpürge': Sparkles,
  'Kahve Makinesi': Sparkles,
  Batarya: BatteryCharging,
  'Şarj Kablosu': Cable,
  'Şarj Aleti': PlugZap,
  Dönüştürücü: Plug,
  'Tencere ve Tava': CookingPot,
  Bıçak: Utensils,
  'Ses Sistemi': Speaker,
  Çadır: Tent,
  Monitör: Monitor,
  Lamba: Lamp,
  PowerBank: BatteryCharging,
  'Klavye ve Mouse': Laptop,
  Mouse: Laptop,
  Klavye: Laptop,
}

export function dealCategoryIcon(cat: string): LucideIcon {
  return DEAL_CATEGORY_ICONS[cat] ?? TagIcon
}

export const SORT_LABEL: Record<SortKey, string> = {
  new: 'En yeni',
  discount: 'En yüksek indirim',
  price: 'En düşük fiyat',
}
export type SortKey = 'new' | 'discount' | 'price'
export type SourceFilter = 'all' | 'akakce' | 'epey'

export interface RadarScreenProps {
  snapshot: Snapshot | null
  status: ScanStatus
  mode: 'remote' | 'server'
  loadError: string | null
  dateLine: string
  dayInfo: { greeting: string; periodLabel: string }
  userName: string
  initial: string
  countLabel: string
  refreshing: boolean
  autoLive: boolean
  refreshMsg: string | null
  onRefresh: () => void
  query: string
  onQueryChange: (v: string) => void
  categoryFilter: string
  onCategoryChange: (v: string) => void
  categories: string[]
  sourceFilter: SourceFilter
  onSourceChange: (v: SourceFilter) => void
  counts: { all: number; akakce: number; epey: number }
  gridCols: GridCols
  onCycleGrid: () => void
  sort: SortKey
  onCycleSort: () => void
  hasActiveFilters: boolean
  onClearFilters: () => void
  visibleDeals: UnifiedDeal[]
  /** Son 48 saatte fiyatı düşen fırsat ürünleri (ana ekran şeridi) */
  recentDeals?: UnifiedDeal[]
  filteredCount: number
  savedMap: Set<string>
  onToggleFav: (key: string) => void
  onOpenDeal: (key: string) => void
  onLoadMore: () => void
  onOpenSettings: () => void
}

/** Ana ekran üst başlığı (bant içinde): selamlama, arama, kategori karoları. */
export function RadarHeader(props: RadarScreenProps) {
  const {
    dateLine,
    dayInfo,
    userName,
    initial,
    countLabel,
    refreshing,
    autoLive,
    refreshMsg,
    query,
    onQueryChange,
    categoryFilter,
    onCategoryChange,
    categories,
    onOpenSettings,
  } = props

  const scrollToList = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.getElementById('tum-firsatlar')?.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' })
  }

  return (
    <>
      <header className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-6 lg:pt-7">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold capitalize tracking-[-0.005em]" style={{ color: 'var(--on-sky-soft)' }}>
              {dateLine} · {dayInfo.periodLabel}
            </p>
            <h1 className="mt-1.5 text-[31px] font-extrabold leading-[1.04] tracking-[-0.04em] sm:text-[38px] lg:text-[48px]" style={{ color: 'var(--on-sky)' }}>
              {dayInfo.greeting}, {userName}
            </h1>
            <p className="mt-2 text-[13.5px] font-medium lg:mt-2.5 lg:text-[15px]" style={{ color: 'var(--on-sky-soft)' }}>
              {refreshing && autoLive ? 'Fırsatlar tazeleniyor, sonuçlar birazdan geliyor…' : countLabel}
            </p>
            {refreshMsg && <p className="mt-2 inline-flex rounded-full bg-white/90 px-3.5 py-1.5 text-[13px] font-semibold text-coral">{refreshMsg}</p>}
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Profil ve ayarlar"
            className="press ds-focus relative hidden size-10 shrink-0 items-center justify-center rounded-full bg-white/85 text-[15px] font-bold text-coral shadow-[0_8px_18px_-10px_rgba(20,20,60,0.55)] ring-2 ring-white/70 sm:flex"
          >
            {initial}
            <span className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-white bg-coral" />
          </button>
        </div>

        {/* Arama hapı */}
        <div
          className="mt-4 flex h-[58px] max-w-[600px] items-center gap-3 rounded-full bg-white pl-5 pr-2 shadow-[0_16px_36px_-20px_rgba(0,0,0,0.55)] lg:mt-5 lg:h-[62px]"
          role="search"
        >
          <Search className="size-5 shrink-0 text-[#1b1a24]" strokeWidth={2.4} aria-hidden />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Ürün, marka ya da kategori ara"
            aria-label="Fırsat ara"
            enterKeyHint="search"
            onKeyDown={(e) => e.key === 'Enter' && scrollToList()}
            className="h-full w-full min-w-0 bg-transparent text-[16px] font-semibold text-[#1b1a24] outline-none placeholder:font-medium placeholder:text-[#6f6b66] lg:text-[17px]"
          />
          {query && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => onQueryChange('')}
              className="press ds-focus flex size-10 shrink-0 items-center justify-center rounded-full bg-[#efeae0] text-[#1b1a24]"
            >
              <X className="size-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Aramayı göster"
            onClick={scrollToList}
            className="press ds-focus flex size-12 shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_8px_16px_-6px_color-mix(in_srgb,var(--coral)_80%,transparent)]"
          >
            <ArrowRight className="size-[22px]" strokeWidth={2.6} />
          </button>
        </div>

        {/* Kategori karoları */}
        <div className="no-scrollbar -mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" aria-label="Kategoriler">
          <CategoryTile icon={LayoutGrid} label="Tümü" active={categoryFilter === 'all'} onClick={() => onCategoryChange('all')} />
          {categories.map((cat) => (
            <CategoryTile
              key={cat}
              icon={dealCategoryIcon(cat)}
              label={cat}
              active={categoryFilter === cat}
              onClick={() => onCategoryChange(categoryFilter === cat ? 'all' : cat)}
            />
          ))}
        </div>
      </header>
    </>
  )
}

/** "Tüm fırsatlar" — Akakçe ve Epey fırsat ürünleri tek listede (sitelerin kart düzeniyle). */
export function RadarList(props: RadarScreenProps) {
  const {
    snapshot,
    status,
    mode,
    loadError,
    refreshing,
    onRefresh,
    sourceFilter,
    onSourceChange,
    counts,
    gridCols,
    onCycleGrid,
    sort,
    onCycleSort,
    categoryFilter,
    onCategoryChange,
    hasActiveFilters,
    onClearFilters,
    visibleDeals,
    recentDeals = [],
    filteredCount,
    savedMap,
    onToggleFav,
    onOpenDeal,
    onLoadMore,
  } = props

  const GridIcon = gridCols === 1 ? LayoutGrid : gridCols === 2 ? Columns2 : Grid2x2
  const gridLabel = gridCols === 1 ? '1 sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 lg:px-6 lg:pb-16 lg:pt-6">
      {status.fallback && (
        <div className="ios-card mb-4 flex items-center justify-between gap-3 rounded-[20px] border-warn/30 bg-warn/10 p-3.5" role="alert">
          <div>
            <p className="text-[13px] font-semibold text-warn">
              {mode === 'remote' ? 'İnternet yok — gömülü veri gösteriliyor' : 'Sunucuya ulaşılamıyor — gömülü veri'}
            </p>
            <p className="mt-0.5 text-[11px] text-ink">Bağlantı gelince otomatik canlıya döner.</p>
          </div>
          <Button size="sm" onClick={onRefresh} loading={refreshing}>
            Dene
          </Button>
        </div>
      )}

      {loadError && !snapshot && (
        <div className="ios-card rounded-[20px] border-hot/30 bg-hot/10 p-4" role="alert">
          <p className="text-[13.5px] font-bold text-hot">Veri yüklenemedi</p>
          <p className="mt-1 text-[12px] text-ink">{loadError}</p>
          <Button size="sm" variant="outline" className="mt-3" icon={<RefreshCw className="size-3.5" />} onClick={onRefresh}>
            Tekrar dene
          </Button>
        </div>
      )}

      {!snapshot && !loadError && (
        <div aria-busy="true" aria-label="Fırsatlar yükleniyor">
          <LoadingScreen title="Fırsatlar hazırlanıyor…" hint="Akakçe ve Epey fırsat ürünleri getiriliyor. Bu birkaç saniye sürebilir." />
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <DealSkeleton key={i} compact />
            ))}
          </div>
        </div>
      )}

      {snapshot && (
        <>
          {recentDeals.length > 0 && (
            <section className="mb-6" aria-label="Son indirimler">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-[18px] font-bold leading-tight tracking-[-0.035em] text-foreground lg:text-[21px]">
                    <TrendingDown className="size-[18px] text-coral" />
                    Son indirimler
                  </h2>
                  <p className="mt-0.5 truncate text-[11.5px] text-ink">Son 48 saatte fiyatı düşen fırsat ürünleri · en çok düşen önce</p>
                </div>
                <span className="shrink-0 rounded-full bg-coral/10 px-2.5 py-1 text-[11.5px] font-bold text-coral">{recentDeals.length} ürün</span>
              </div>
              <div className="no-scrollbar -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
                {recentDeals.map((deal) => {
                  const v = deal.insight ? VERDICT_VIEW[deal.insight.verdict] : null
                  const todayStart = new Date().setHours(0, 0, 0, 0)
                  const when = deal.droppedAt ? (deal.droppedAt >= todayStart ? 'Bugün' : 'Dün') : ''
                  const pct = deal.insight?.lastDropPct ? '%' + deal.insight.lastDropPct : ''
                  return (
                    <div key={deal.key} className="w-[172px] shrink-0 lg:w-auto">
                      {when && (
                        <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#ffe9e9] px-2.5 py-1 text-[11px] font-extrabold leading-none text-[#c93a3a]">
                            <TrendingDown className="size-3.5 shrink-0" /> {pct} düştü
                          </span>
                          <span className="text-[11px] font-bold text-ink">{when}</span>
                          {v && (
                            <span className="ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none" style={{ color: v.color, background: v.soft }}>
                              {v.short}
                            </span>
                          )}
                        </div>
                      )}
                      <MarketDealCard deal={deal} saved={savedMap.has(deal.key)} onToggleSave={onToggleFav} onOpen={onOpenDeal} />
                    </div>
                  )
                })}
              </div>
            </section>
          )}
          <section id="tum-firsatlar" className="scroll-mt-20" aria-label="Tüm fırsatlar">
            <SectionHeader
              title="Tüm fırsatlar"
              caption={`${formatNumber(filteredCount)} fırsat ürünü · Akakçe ${formatNumber(counts.akakce)} · Epey ${formatNumber(counts.epey)}`}
              actions={
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 px-4 text-[13px]"
                    icon={<GridIcon className="size-4" />}
                    onClick={onCycleGrid}
                    aria-label={`Görünümü değiştir (şu an: ${gridLabel})`}
                    title={gridLabel}
                  >
                    {gridLabel}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 px-4 text-[13px]"
                    icon={<SlidersHorizontal className="size-4" />}
                    onClick={onCycleSort}
                    aria-label={`Sıralamayı değiştir (şu an: ${SORT_LABEL[sort]})`}
                  >
                    <span className="hidden sm:inline">{SORT_LABEL[sort]}</span>
                  </Button>
                </>
              }
            />

            {/* Kaynak filtresi: Tümü / Akakçe / Epey */}
            <Segmented
              ariaLabel="Kaynak filtresi"
              className="-mx-4 mt-3.5 px-4 sm:mx-0 sm:px-0"
              value={sourceFilter}
              onChange={onSourceChange}
              options={[
                { value: 'all', label: <CountLabel count={counts.all}>Tümü</CountLabel> },
                { value: 'akakce', label: <CountLabel count={counts.akakce}>Akakçe</CountLabel>, color: '#c98a00' },
                { value: 'epey', label: <CountLabel count={counts.epey}>Epey</CountLabel>, color: '#d96142' },
              ]}
            />

            {/* Kategori çipleri */}
            {props.categories.length > 0 && (
              <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Kategori filtresi">
                <MarketChip active={categoryFilter === 'all'} onClick={() => onCategoryChange('all')}>
                  Tüm kategoriler
                </MarketChip>
                {props.categories.map((cat) => (
                  <MarketChip key={cat} active={categoryFilter === cat} onClick={() => onCategoryChange(categoryFilter === cat ? 'all' : cat)}>
                    {cat}
                  </MarketChip>
                ))}
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="press ds-focus mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-coral/10 px-3.5 py-1.5 text-[12px] font-bold text-coral"
              >
                <X className="size-3.5" /> Filtreleri temizle
              </button>
            )}

            {visibleDeals.length > 0 ? (
              <>
                <div
                  className={cn(
                    'mt-3 grid',
                    gridCols === 1 && 'grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-3',
                    gridCols === 2 && 'grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-4',
                    gridCols === 4 && 'grid-cols-4 gap-1.5 sm:gap-2.5',
                  )}
                >
                  {visibleDeals.map((deal) => (
                    <MarketDealCard
                      key={deal.key}
                      deal={deal}
                      saved={savedMap.has(deal.key)}
                      onToggleSave={onToggleFav}
                      onOpen={onOpenDeal}
                      compact={gridCols === 4}
                      large={gridCols === 1}
                    />
                  ))}
                </div>
                {visibleDeals.length < filteredCount && (
                  <div className="mt-5 flex justify-center">
                    <Button variant="outline" size="sm" className="h-10 px-4" onClick={onLoadMore}>
                      Daha fazla göster · {formatNumber(filteredCount - visibleDeals.length)} kaldı
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                className="mt-3"
                icon={<Search />}
                title="Bu filtrelerle fırsat yok"
                description="Aramayı kısalt ya da filtreleri gevşet."
                action={
                  <Button size="sm" onClick={onClearFilters}>
                    Filtreleri temizle
                  </Button>
                }
              />
            )}
          </section>

          <p className="mx-auto mt-10 max-w-xl text-center text-[12.5px] leading-relaxed text-ink/85">
            Fırsat ürünleri Akakçe (son yakalanan indirimler, sepette indirimle en ucuz) ve Epey (fırsat ürünler) listelerinden
            alınır. Gerçek/şüpheli kararı, ürünün kaynak sitedeki fiyat geçmişinden hesaplanır. Bağlantılar satış ortaklığı içermez.
          </p>
        </>
      )}
    </main>
  )
}

function CountLabel({ count, children }: { count: number; children: ReactNode }) {
  return (
    <>
      {children}
      <span className="rounded-full bg-background/15 px-2 py-0.5 text-[12px] font-bold tnum">{formatNumber(count)}</span>
    </>
  )
}

function CategoryTile({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      data-active={active}
      className="sky-tile press ds-focus flex h-[74px] w-[78px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 text-center lg:h-[80px] lg:w-[84px]"
    >
      <Icon className="size-[24px]" strokeWidth={2.1} />
      <span className="line-clamp-1 w-full text-[11.5px] font-bold leading-none tracking-[-0.01em]">{label}</span>
    </button>
  )
}

function MarketChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'press ds-focus inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-bold leading-none transition-colors',
        active ? 'bg-foreground text-background' : 'bg-card text-foreground ring-1 ring-border',
      )}
    >
      {children}
    </button>
  )
}
