import type { ReactNode } from 'react'
import {
  ArrowRight,
  Armchair,
  Baby,
  Blocks,
  BookOpen,
  Columns2,
  Dumbbell,
  Grid2x2,
  LayoutGrid,
  PawPrint,
  RefreshCw,
  Search,
  Shirt,
  ShoppingBasket,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  MARKETPLACES,
  formatNumber,
  type Deal,
  type MarketplaceId,
  type Product,
  type ScanStatus,
  type Snapshot,
  type Verdict,
} from '@/data/types'
import type { GridCols } from '@/data/prefs'
import { DealCard } from '@/components/DealCard'
import { Button, EmptyState, SectionHeader, Segmented, Skeleton } from '@/components/kit'
import { cn } from '@/lib/utils'

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Elektronik: Smartphone,
  'Ev & Yaşam': Armchair,
  Moda: Shirt,
  Kozmetik: Sparkles,
  Spor: Dumbbell,
  Bebek: Baby,
  Oyuncak: Blocks,
  Süpermarket: ShoppingBasket,
  'Evcil Hayvan': PawPrint,
  'Kitap & Hobi': BookOpen,
}

export const SORT_LABEL: Record<SortKey, string> = {
  new: 'En yeni',
  discount: 'En yüksek indirim',
  price: 'En düşük fiyat',
}
export type SortKey = 'new' | 'discount' | 'price'
export type VerdictFilter = 'all' | Verdict
export type MarketFilter = 'all' | MarketplaceId

export interface RadarScreenProps {
  snapshot: Snapshot | null
  products: Product[]
  productMap: Map<string, Product>
  status: ScanStatus
  mode: 'remote' | 'server'
  loadError: string | null
  now: number
  dateLine: string
  dayInfo: { greeting: string; periodLabel: string }
  userName: string
  initial: string
  scanInfo: string | null
  refreshing: boolean
  autoLive: boolean
  refreshMsg: string | null
  onRefresh: () => void
  query: string
  onQueryChange: (v: string) => void
  categoryFilter: string
  onCategoryChange: (v: string) => void
  categories: string[]
  filteredCount: number
  gridDealsCount: number
  stats: { real: number; suspicious: number; unverified: number }
  gridCols: GridCols
  onCycleGrid: () => void
  sort: SortKey
  onCycleSort: () => void
  verdictFilter: VerdictFilter
  onVerdictChange: (v: VerdictFilter) => void
  marketFilter: MarketFilter
  onMarketChange: (v: MarketFilter) => void
  hasActiveFilters: boolean
  onClearFilters: () => void
  visibleDeals: Deal[]
  savedMap: Set<string>
  onToggleFav: (id: string) => void
  onOpenProduct: (id: string) => void
  onLoadMore: () => void
  onOpenSettings: () => void
}

/** Ana ekran — gökyüzü başlığı (selamlama, arama, kategoriler) + tüm fırsatlar listesi. */
export function RadarScreen(props: RadarScreenProps) {
  const {
    snapshot,
    products,
    productMap,
    status,
    mode,
    loadError,
    now,
    dateLine,
    dayInfo,
    userName,
    initial,
    scanInfo,
    refreshing,
    autoLive,
    refreshMsg,
    onRefresh,
    query,
    onQueryChange,
    categoryFilter,
    onCategoryChange,
    categories,
    filteredCount,
    gridDealsCount,
    stats,
    gridCols,
    onCycleGrid,
    sort,
    onCycleSort,
    verdictFilter,
    onVerdictChange,
    marketFilter,
    onMarketChange,
    hasActiveFilters,
    onClearFilters,
    visibleDeals,
    savedMap,
    onToggleFav,
    onOpenProduct,
    onLoadMore,
    onOpenSettings,
  } = props

  const scrollToList = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.getElementById('tum-firsatlar')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const GridIcon = gridCols === 1 ? LayoutGrid : gridCols === 2 ? Columns2 : Grid2x2
  const gridLabel = gridCols === 1 ? '1 sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'

  return (
    <>
      {/* ---------- Gökyüzü başlığı ---------- */}
      <header className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-6 lg:pt-7">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold capitalize tracking-[-0.005em]" style={{ color: 'var(--on-sky-soft)' }}>
              {dateLine} · {dayInfo.periodLabel}
            </p>
            <h1 className="mt-1 text-[25px] font-bold leading-[1.02] tracking-[-0.045em] sm:text-[32px] lg:text-[42px]" style={{ color: 'var(--on-sky)' }}>
              {dayInfo.greeting}, {userName}
            </h1>
            <p className="mt-1.5 text-[11.5px] font-medium lg:mt-2 lg:text-[12.5px]" style={{ color: 'var(--on-sky-soft)' }}>
              {refreshing && autoLive
                ? 'Tarama başlatıldı, sonuçlar birazdan geliyor…'
                : `${formatNumber(products.length)} ürün${scanInfo ? ` · ${scanInfo}` : ''}`}
            </p>
            {refreshMsg && (
              <p className="mt-1.5 inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-coral">{refreshMsg}</p>
            )}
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
          className="mt-3 flex h-12 max-w-[560px] items-center gap-2.5 rounded-full bg-white/95 pl-4 pr-1.5 shadow-[0_16px_36px_-22px_rgba(20,20,60,0.55)] ring-1 ring-white/70 backdrop-blur-xl lg:mt-4 lg:h-[52px]"
          role="search"
        >
          <Search className="size-4 shrink-0 text-[#1b1a24]" strokeWidth={2.2} aria-hidden />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Ürün, marka ya da kategori ara"
            aria-label="Fırsat ara"
            enterKeyHint="search"
            onKeyDown={(e) => e.key === 'Enter' && scrollToList()}
            className="h-full w-full min-w-0 bg-transparent text-[13.5px] font-semibold text-[#1b1a24] outline-none placeholder:font-medium placeholder:text-[#8b8798] lg:text-[14px]"
          />
          {query && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => onQueryChange('')}
              className="press ds-focus flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f1eff4] text-[#1b1a24]"
            >
              <X className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Aramayı göster"
            onClick={scrollToList}
            className="press ds-focus flex size-11 shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_8px_16px_-6px_color-mix(in_srgb,var(--coral)_80%,transparent)]"
          >
            <ArrowRight className="size-[18px]" strokeWidth={2.5} />
          </button>
        </div>

        {/* Kategori karoları */}
        <div className="no-scrollbar -mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" aria-label="Kategoriler">
          <CategoryTile icon={LayoutGrid} label="Tümü" active={categoryFilter === 'all'} onClick={() => onCategoryChange('all')} />
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat] ?? Sparkles
            return (
              <CategoryTile
                key={cat}
                icon={Icon}
                label={cat}
                active={categoryFilter === cat}
                onClick={() => onCategoryChange(categoryFilter === cat ? 'all' : cat)}
              />
            )
          })}
        </div>
      </header>

      {/* ---------- Liste ---------- */}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Fırsatlar yükleniyor">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="ios-card rounded-[20px] p-2">
                <Skeleton className="aspect-[4/3] w-full rounded-[15px]" />
                <div className="space-y-2 px-1 pb-1 pt-2.5">
                  <Skeleton className="h-3 w-[85%] rounded-full" />
                  <Skeleton className="h-3 w-[55%] rounded-full" />
                  <Skeleton className="mt-2 h-5 w-[40%] rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {snapshot && (
          <>
            <section id="tum-firsatlar" className="scroll-mt-20" aria-label="Tüm fırsatlar">
              <SectionHeader
                title="Tüm fırsatlar"
                caption={`${formatNumber(filteredCount)} fırsat · ${stats.real} gerçek · ${stats.suspicious} şüpheli`}
                actions={
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<GridIcon className="size-3.5" />}
                      onClick={onCycleGrid}
                      aria-label={`Görünümü değiştir (şu an: ${gridLabel})`}
                      title={gridLabel}
                    >
                      {gridLabel}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<SlidersHorizontal className="size-3.5" />}
                      onClick={onCycleSort}
                      aria-label={`Sıralamayı değiştir (şu an: ${SORT_LABEL[sort]})`}
                    >
                      <span className="hidden sm:inline">{SORT_LABEL[sort]}</span>
                    </Button>
                  </>
                }
              />

              {/* Karar filtresi */}
              <Segmented
                ariaLabel="Karar filtresi"
                className="-mx-4 mt-3.5 px-4 sm:mx-0 sm:px-0"
                value={verdictFilter}
                onChange={onVerdictChange}
                options={[
                  { value: 'all', label: <CountLabel count={products.length}>Tümü</CountLabel> },
                  { value: 'real', label: <CountLabel count={stats.real}>Gerçek</CountLabel>, color: 'var(--signal)' },
                  { value: 'suspicious', label: <CountLabel count={stats.suspicious}>Şüpheli</CountLabel>, color: 'var(--warn)' },
                  { value: 'unverified', label: <CountLabel count={stats.unverified}>Doğrulanmadı</CountLabel>, color: 'var(--info)' },
                ]}
              />

              {/* Pazar yeri çipleri */}
              <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Pazar yeri filtresi">
                <MarketChip active={marketFilter === 'all'} onClick={() => onMarketChange('all')}>
                  Tüm pazarlar
                </MarketChip>
                {Object.values(MARKETPLACES).map((m) => (
                  <MarketChip
                    key={m.id}
                    active={marketFilter === m.id}
                    color={m.color}
                    onClick={() => onMarketChange(marketFilter === m.id ? 'all' : m.id)}
                  >
                    {m.name}
                  </MarketChip>
                ))}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="press ds-focus mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-coral/10 px-3.5 py-1.5 text-[12px] font-bold text-coral"
                >
                  <X className="size-3.5" /> Filtreleri temizle
                </button>
              )}

              {filteredCount > 0 ? (
                <>
                  <div
                    className={cn(
                      'mt-3 grid',
                      gridCols === 1 && 'grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-3',
                      gridCols === 2 && 'grid-cols-2 gap-2.5 sm:gap-3.5',
                      gridCols === 4 && 'grid-cols-4 gap-1.5 sm:gap-2.5',
                    )}
                  >
                    {visibleDeals.map((deal) => {
                      const prod = productMap.get(deal.productId)
                      if (!prod) return null
                      return (
                        <DealCard
                          key={deal.id}
                          deal={deal}
                          product={prod}
                          now={now}
                          onOpen={onOpenProduct}
                          compact={gridCols === 4}
                          dense={gridCols === 2}
                          saved={savedMap.has(prod.id)}
                          onToggleSave={onToggleFav}
                        />
                      )
                    })}
                  </div>
                  {visibleDeals.length < gridDealsCount && (
                    <div className="mt-5 flex justify-center">
                      <Button variant="outline" size="sm" className="h-10 px-4" onClick={onLoadMore}>
                        Daha fazla göster · {formatNumber(gridDealsCount - visibleDeals.length)} kaldı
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

            <p className="mx-auto mt-10 max-w-xl text-center text-[11.5px] leading-relaxed text-ink/85">
              Ürün adları, fiyatlar ve bağlantılar Trendyol, Hepsiburada, Amazon TR, N11, Pazarama, MediaMarkt, DeFacto, PttAVM ve
              Teknosa arama sayfalarından taranır. Fiyatlar mağaza tarafında değişebilir. Bağlantılar satış ortaklığı içermez.
            </p>
          </>
        )}
      </main>
    </>
  )
}

function CountLabel({ count, children }: { count: number; children: ReactNode }) {
  return (
    <>
      {children}
      <span className="rounded-full bg-background/15 px-1.5 py-0.5 text-[10px] font-bold tnum">{formatNumber(count)}</span>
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
      className="sky-tile press ds-focus flex h-[62px] w-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-center lg:h-[68px] lg:w-[72px]"
    >
      <Icon className="size-[19px]" strokeWidth={2} />
      <span className="line-clamp-1 w-full text-[10px] font-semibold leading-none tracking-[-0.01em]">{label}</span>
    </button>
  )
}

function MarketChip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'press ds-focus inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold leading-none transition-colors',
        active ? 'bg-foreground text-background' : 'bg-card text-foreground ring-1 ring-border',
      )}
    >
      {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

