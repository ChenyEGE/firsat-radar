import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Baby,
  Check,
  ChevronRight,
  Clock,
  Columns2,
  Dumbbell,
  Grid2x2,
  Home,
  Lamp,
  LayoutGrid,
  Laptop,
  PawPrint,
  RefreshCw,
  Search,
  Shirt,
  ShoppingBasket,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag as TagIcon,
  TrendingDown,
  X,
  type LucideIcon,
} from 'lucide-react'
import { formatNumber, type ScanStatus, type Snapshot } from '@/data/types'
import type { GridCols } from '@/data/prefs'
import { MarketDealCard, type UnifiedDeal } from '@/components/MarketDealCard'
import { MASCOT_TIPS, Radcik } from '@/components/Radcik'
import { BottomSheet, Button, EmptyState, SectionHeader, Segmented } from '@/components/kit'
import { DealSkeleton, LoadingScreen } from '@/components/Intro'
import { cn } from '@/lib/utils'

/** Ana kategori ikonları (kategori adı → ikon) */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Elektronik: Smartphone,
  'Bilgisayar & Oyun': Laptop,
  'Ev & Yaşam': Home,
  'Moda & Aksesuar': Shirt,
  'Kozmetik & Bakım': Sparkles,
  'Spor & Outdoor': Dumbbell,
  Bebek: Baby,
  'Oyuncak & Hobi': Sparkles,
  Süpermarket: ShoppingBasket,
  'Evcil Hayvan': PawPrint,
  'Yapı Market & Oto': Lamp,
  'Kitap & Ofis': TagIcon,
  Diğer: TagIcon,
}

export function dealCategoryIcon(cat: string): LucideIcon {
  return CATEGORY_ICONS[cat] ?? TagIcon
}

export type SortKey = 'newDrop' | 'discount' | 'dropAmount' | 'price' | 'real'

export const SORT_OPTIONS: { key: SortKey; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'newDrop', label: 'En yeni düşenler', hint: 'Fiyatı en son düşenler üstte (bugün, dün, …)', icon: Clock },
  { key: 'discount', label: 'En yüksek indirim', hint: 'İndirim oranı yüksekten düşüğe (%)', icon: TrendingDown },
  { key: 'dropAmount', label: 'En çok düşen (TL)', hint: 'Fiyatı en çok düşenler üstte (₺)', icon: TrendingDown },
  { key: 'price', label: 'En düşük fiyat', hint: 'Ucuzdan pahalıya', icon: TagIcon },
  { key: 'real', label: 'Gerçek fırsatlar önce', hint: 'Gerçek fırsatlar üstte, şüpheliler altta', icon: Sparkles },
]

export const SORT_LABEL: Record<SortKey, string> = Object.fromEntries(SORT_OPTIONS.map((o) => [o.key, o.label])) as Record<
  SortKey,
  string
>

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
  /** Seçili ana kategoriler (çoklu seçim; boş = tümü) */
  categoryFilter: string[]
  /** Kategori seç/kaldır; 'all' seçimi temizler */
  onCategoryChange: (cat: string) => void
  categories: string[]
  categoryCounts: Record<string, number>
  sourceFilter: SourceFilter
  onSourceChange: (v: SourceFilter) => void
  counts: { all: number; akakce: number; epey: number }
  gridCols: GridCols
  onCycleGrid: () => void
  sort: SortKey
  onSortChange: (s: SortKey) => void
  hasActiveFilters: boolean
  onClearFilters: () => void
  visibleDeals: UnifiedDeal[]
  filteredCount: number
  savedMap: Set<string>
  onToggleFav: (key: string) => void
  onOpenDeal: (key: string) => void
  onLoadMore: () => void
  onOpenSettings: () => void
}

/** Ana ekran üst başlığı (bant içinde): selamlama, arama, kategori karoları (çoklu seçim). */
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
    categoryCounts,
    onOpenSettings,
  } = props

  const [catOpen, setCatOpen] = useState(false)

  const scrollToList = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.getElementById('tum-firsatlar')?.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' })
  }

  // Tek satır kompakt çipler: en çok ürünü olan 4 kategori + seçili diğerleri; tam liste alttan açılan pencerede
  const topCats = categories.slice(0, 4)
  const chipCats = [...topCats, ...categoryFilter.filter((c) => !topCats.includes(c))]
  const allCount = Object.values(categoryCounts).reduce((a, b) => a + b, 0)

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

        {/* Kategori çipleri — tek satır, kompakt (çoklu seçim; tam liste pencerede) */}
        <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" role="group" aria-label="Kategoriler (birden fazla seçilebilir)">
          <SkyChip active={categoryFilter.length === 0} onClick={() => onCategoryChange('all')}>
            <LayoutGrid className="size-4 shrink-0" />
            Tümü
          </SkyChip>
          {chipCats.map((cat) => {
            const Icon = dealCategoryIcon(cat)
            const active = categoryFilter.includes(cat)
            return (
              <SkyChip key={cat} active={active} onClick={() => onCategoryChange(cat)}>
                {active ? <Check className="size-4 shrink-0" strokeWidth={3} /> : <Icon className="size-4 shrink-0" />}
                {cat}
              </SkyChip>
            )
          })}
          <button
            type="button"
            onClick={() => setCatOpen(true)}
            className="press ds-focus inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-coral px-3.5 text-[12.5px] font-bold leading-none text-coral-foreground shadow-[0_8px_16px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)]"
            aria-label={`Tüm kategorileri aç${categoryFilter.length ? ` (${categoryFilter.length} seçili)` : ''}`}
          >
            Kategoriler{categoryFilter.length > 0 ? ` · ${categoryFilter.length}` : ''}
            <ChevronRight className="size-4 shrink-0" strokeWidth={2.6} />
          </button>
        </div>

        {/* Kategoriler penceresi (çoklu seçim) */}
        <BottomSheet
          open={catOpen}
          onClose={() => setCatOpen(false)}
          wide
          title="Kategoriler"
          description="Birden fazla kategori seçebilirsin — seçtiklerinin ürünleri birlikte listelenir."
          footer={
            <>
              <Button size="sm" variant="outline" className="h-11 px-4" onClick={() => onCategoryChange('all')}>
                Tümünü temizle
              </Button>
              <Button size="sm" className="h-11 px-5" onClick={() => setCatOpen(false)}>
                Tamam{categoryFilter.length ? ` · ${formatNumber(categoryFilter.reduce((a, c) => a + (categoryCounts[c] || 0), 0))} ürün` : ''}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-2 pb-2">
            <button
              type="button"
              onClick={() => onCategoryChange('all')}
              aria-pressed={categoryFilter.length === 0}
              className={cn(
                'press ds-focus flex w-full items-center gap-2.5 rounded-[16px] p-2.5 text-left focus-visible:outline-none',
                categoryFilter.length === 0 ? 'bg-coral/10 ring-2 ring-coral' : 'bg-surface ring-1 ring-border',
              )}
            >
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', categoryFilter.length === 0 ? 'bg-coral text-coral-foreground' : 'bg-card text-ink ring-1 ring-border')}>
                <LayoutGrid className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold leading-tight text-foreground">Tüm kategoriler</span>
                <span className="text-[11px] text-ink">{formatNumber(allCount)} ürün</span>
              </span>
              {categoryFilter.length === 0 && <Check className="size-4 shrink-0 text-coral" strokeWidth={3} />}
            </button>
            {categories.map((cat) => {
              const active = categoryFilter.includes(cat)
              const Icon = dealCategoryIcon(cat)
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  aria-pressed={active}
                  className={cn(
                    'press ds-focus flex items-center gap-2.5 rounded-[16px] p-2.5 text-left focus-visible:outline-none',
                    active ? 'bg-coral/10 ring-2 ring-coral' : 'bg-surface ring-1 ring-border',
                  )}
                >
                  <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', active ? 'bg-coral text-coral-foreground' : 'bg-card text-ink ring-1 ring-border')}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold leading-tight text-foreground">{cat}</span>
                    <span className="text-[11.5px] text-ink">{formatNumber(categoryCounts[cat] || 0)} ürün</span>
                  </span>
                  {active && <Check className="size-4 shrink-0 text-coral" strokeWidth={3} />}
                </button>
              )
            })}
          </div>
        </BottomSheet>
      </header>
    </>
  )
}

/** "Tüm fırsatlar" — Akakçe ve Epey fırsat ürünleri tek listede; sıralama popup ile seçilir. */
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
    onSortChange,
    categoryFilter,
    onCategoryChange,
    hasActiveFilters,
    onClearFilters,
    visibleDeals,
    filteredCount,
    savedMap,
    onToggleFav,
    onOpenDeal,
    onLoadMore,
  } = props

  const [sortOpen, setSortOpen] = useState(false)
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
          <MascotTipBar />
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
                    onClick={() => setSortOpen(true)}
                    aria-label={`Sıralamayı değiştir (şu an: ${SORT_LABEL[sort]})`}
                  >
                    Sırala<span className="hidden md:inline">: {SORT_LABEL[sort]}</span>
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
                { value: 'akakce', label: <CountLabel count={counts.akakce}>Akakçe</CountLabel>, color: '#6a3fe0' },
                { value: 'epey', label: <CountLabel count={counts.epey}>Epey</CountLabel>, color: '#c2502c' },
              ]}
            />

            {(categoryFilter.length > 0 || hasActiveFilters) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {categoryFilter.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(cat)}
                    className="press ds-focus inline-flex items-center gap-1.5 rounded-full bg-coral/10 px-3 py-1.5 text-[12px] font-bold text-coral"
                    aria-label={`${cat} kategorisini kaldır`}
                  >
                    {cat} <X className="size-3.5" />
                  </button>
                ))}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="press ds-focus inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-[12px] font-bold text-ink ring-1 ring-border"
                  >
                    <X className="size-3.5" /> Filtreleri temizle
                  </button>
                )}
              </div>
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

          {/* Sıralama seçimi (popup) */}
          <BottomSheet
            open={sortOpen}
            onClose={() => setSortOpen(false)}
            title="Sıralama"
            description="Fırsat ürünleri nasıl sıralansın?"
          >
            <div className="space-y-2 pb-2" role="radiogroup" aria-label="Sıralama seçenekleri">
              {SORT_OPTIONS.map((o) => {
                const active = sort === o.key
                const Icon = o.icon
                return (
                  <button
                    key={o.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      onSortChange(o.key)
                      setSortOpen(false)
                    }}
                    className={cn(
                      'press ds-focus flex w-full items-center gap-3 rounded-[18px] p-3 text-left focus-visible:outline-none',
                      active ? 'bg-coral/10 ring-2 ring-coral' : 'bg-surface',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-full',
                        active ? 'bg-coral text-coral-foreground' : 'bg-card text-ink ring-1 ring-border',
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-[15px] font-bold leading-tight', active ? 'text-coral' : 'text-foreground')}>{o.label}</span>
                      <span className="mt-0.5 block text-[12px] text-ink">{o.hint}</span>
                    </span>
                    {active && <Check className="size-5 shrink-0 text-coral" strokeWidth={3} />}
                  </button>
                )
              })}
            </div>
          </BottomSheet>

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

/** Ana ekran maskot ipucu: Radarcık tek satırda bir ipucu fısıldar; X ile kalıcı kapatılır. */
function MascotTipBar() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('firsat.mascotTip') === 'off'
    } catch {
      return false
    }
  })
  const [idx, setIdx] = useState(0)
  useEffect(() => {
    if (hidden) return
    const rot = setInterval(() => setIdx((i) => (i + 1) % MASCOT_TIPS.length), 7000)
    // Bu oturumda 24 sn sonra kendiliğinden gizlenir (kalıcı kapatma değil)
    const stop = setTimeout(() => setHidden(true), 24_000)
    return () => {
      clearInterval(rot)
      clearTimeout(stop)
    }
  }, [hidden])
  if (hidden) return null
  const tip = MASCOT_TIPS[idx % MASCOT_TIPS.length]
  const dismiss = () => {
    try {
      localStorage.setItem('firsat.mascotTip', 'off')
    } catch {
      /* ignore */
    }
    setHidden(true)
  }
  return (
    <div className="animate-rise mb-3 flex items-center gap-2 rounded-[18px] border border-border bg-card py-1.5 pl-1.5 pr-2 shadow-[var(--shadow-card)]">
      <Radcik pose="calm" size={46} className="shrink-0" />
      <p key={idx} className="animate-fade-in min-w-0 flex-1 text-[12px] font-semibold leading-snug text-foreground">
        <span className="mr-1 text-coral">Radarcık:</span>
        {tip.text}
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="İpucunu kapat"
        className="press ds-focus flex size-9 shrink-0 items-center justify-center rounded-full text-ink hover:bg-surface"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

function SkyChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'press ds-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-bold leading-none transition-colors',
        active
          ? 'border-transparent bg-white text-coral shadow-[0_8px_16px_-8px_rgba(0,0,0,0.45)]'
          : 'border-white/20 bg-white/[0.13] text-white hover:bg-white/20',
      )}
    >
      {children}
    </button>
  )
}

