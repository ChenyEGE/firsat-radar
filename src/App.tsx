import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Armchair,
  ArrowRight,
  Baby,
  Bell,
  BellRing,
  Blocks,
  BookOpen,
  ChevronRight,
  Clock,
  Columns2,
  Database,
  Dumbbell,
  Grid2x2,
  Heart,
  Home,
  Info,
  LayoutGrid,
  PawPrint,
  Radar,
  RefreshCw,
  Search,
  Settings,
  Shirt,
  ShoppingBasket,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  MARKETPLACES,
  categoryLabel,
  formatNumber,
  timeAgo,
  type Deal,
  type MarketplaceId,
  type Product,
  type Verdict,
} from '@/data/types'
import { getApiBase, setApiBase } from '@/data/api'
import {
  REFRESH_OPTIONS,
  THEME_OPTIONS,
  getFavs,
  getPrefs,
  saveFavs,
  savePrefs,
  getGridCols,
  setGridCols,
  type GridCols,
  type NotifyConfig,
  type Prefs,
  type ThemeKey,
} from '@/data/prefs'
import {
  hasNativeBridge,
  nativeVersion,
  notificationPermission,
  requestNotificationPermission,
  sendTestNotification,
  syncNativePrefs,
} from '@/data/notify'
import { useDayTheme } from '@/hooks/useDayTheme'
import { useDealRadar } from '@/hooks/useDealRadar'
import { FlashDeal } from '@/components/FlashDeal'
import { DealCard } from '@/components/DealCard'
import { HeroDeal, MiniDeal } from '@/components/HeroDeal'
import { ProductDetail } from '@/components/ProductDetail'
import { cn } from '@/lib/utils'

type VerdictFilter = 'all' | Verdict
type MarketFilter = 'all' | MarketplaceId
type SortKey = 'new' | 'discount' | 'price'
type Tab = 'radar' | 'saved' | 'alerts' | 'settings'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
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

const THEME_PREVIEW: Record<ThemeKey, { bg: string; dot: string }> = {
  morning: { bg: 'linear-gradient(160deg,#ff9d6c,#ffd9c4)', dot: '#ffffff' },
  day: { bg: 'linear-gradient(160deg,#7fbdf8,#d3e7fd)', dot: '#ffffff' },
  afternoon: { bg: 'linear-gradient(160deg,#ffb765,#ffe3bd)', dot: '#ffffff' },
  evening: { bg: 'linear-gradient(160deg,#6a5ae0,#f07aa8 60%,#ffb39a)', dot: '#ffffff' },
  night: { bg: 'linear-gradient(160deg,#070a1e,#2a2a6a)', dot: '#ffffff' },
}

const SORT_LABEL: Record<SortKey, string> = {
  new: 'En yeni',
  discount: 'En yüksek indirim',
  price: 'En düşük fiyat',
}

const TABS: { key: Tab; label: string; short: string; icon: LucideIcon }[] = [
  { key: 'radar', label: 'Fırsatlar', short: 'Fırsatlar', icon: Home },
  { key: 'saved', label: 'Kaydedilenler', short: 'Kaydedilen', icon: Heart },
  { key: 'alerts', label: 'Bildirimler', short: 'Bildirim', icon: Bell },
  { key: 'settings', label: 'Ayarlar', short: 'Ayarlar', icon: Settings },
]

function isPromo(name: string) {
  return /reklam|sponsorlu/i.test(name)
}

export default function App() {
  const {
    snapshot,
    products,
    productMap,
    feed,
    status,
    connected,
    loadError,
    mode,
    active,
    triggerScan,
  } = useDealRadar()
  const { now, dayInfo, theme } = useDayTheme()

  const embedded = Boolean(status.standalone || status.fallback)
  const autoLive = mode === 'remote' && !embedded

  const [prefs, setPrefsState] = useState<Prefs>(() => getPrefs())
  const [tab, setTab] = useState<Tab>('radar')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all')
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [sort, setSort] = useState<SortKey>('new')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(24)
  const [gridCols, setGridColsState] = useState<GridCols>(() => getGridCols())
  const [favs, setFavs] = useState<string[]>(() => getFavs())
  const [refreshing, setRefreshing] = useState(false)
  const [perm, setPerm] = useState(() => notificationPermission())
  const [testMsg, setTestMsg] = useState<string | null>(null)
  const [apiInput, setApiInput] = useState(() => getApiBase())
  const [nameInput, setNameInput] = useState(() => getPrefs().name)

  // İlk açılışta web tercihlerini native tarafa (SharedPreferences) kopyala
  useEffect(() => {
    syncNativePrefs(getPrefs())
  }, [])

  useEffect(() => {
    const onPref = () => {
      const p = getPrefs()
      setPrefsState(p)
      setNameInput(p.name)
    }
    const onFav = () => setFavs(getFavs())
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ productId?: string }>).detail?.productId
      if (id) {
        setTab('radar')
        setSelectedId(id)
      }
    }
    const onFocus = () => setPerm(notificationPermission())
    window.addEventListener('firsat:prefchange', onPref)
    window.addEventListener('firsat:favchange', onFav)
    window.addEventListener('firsat:open', onOpen)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('firsat:prefchange', onPref)
      window.removeEventListener('firsat:favchange', onFav)
      window.removeEventListener('firsat:open', onOpen)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])

  useEffect(() => {
    setVisibleCount(24)
  }, [query, verdictFilter, marketFilter, categoryFilter, sort, tab])

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    const next = savePrefs(patch)
    setPrefsState(next)
  }, [])

  const updateNotify = useCallback(
    (patch: Partial<NotifyConfig>) => {
      updatePrefs({ notify: { ...getPrefs().notify, ...patch } })
    },
    [updatePrefs],
  )

  const toggleFav = useCallback((productId: string) => {
    const cur = getFavs()
    const next = cur.includes(productId) ? cur.filter((id) => id !== productId) : [productId, ...cur]
    saveFavs(next)
    setFavs(next)
  }, [])

  const handleRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await triggerScan()
    } finally {
      setRefreshing(false)
      setPerm(notificationPermission())
    }
  }

  const stats = useMemo(() => {
    let real = 0
    let suspicious = 0
    let unverified = 0
    let bestDiscount = 0
    for (const p of products) {
      if (p.verdict === 'real') {
        real++
        if (p.discountPct > bestDiscount) bestDiscount = p.discountPct
      } else if (p.verdict === 'suspicious') suspicious++
      else unverified++
    }
    return { real, suspicious, unverified, bestDiscount }
  }, [products])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products) set.add(categoryLabel(p.category))
    return [...set].sort((a, b) => a.localeCompare(b, 'tr'))
  }, [products])

  /** Tüm fırsatlar + ürün eşleşmeleri */
  const allDeals = useMemo(() => {
    const out: { deal: Deal; product: Product }[] = []
    for (const deal of feed) {
      const product = productMap.get(deal.productId)
      if (product && deal.discountPct > 0) out.push({ deal, product })
    }
    return out
  }, [feed, productMap])

  // Hero ve "senin için" şeridi kategori/pazar/karar filtresine uyar, aramadan etkilenmez
  const highlights = useMemo(() => {
    const base = allDeals.filter(({ deal, product }) => {
      if (verdictFilter !== 'all' && deal.verdict !== verdictFilter) return false
      if (marketFilter !== 'all' && product.marketplace !== marketFilter) return false
      if (categoryFilter !== 'all' && categoryLabel(product.category) !== categoryFilter) return false
      return true
    })
    const pickable = base.filter(
      ({ deal, product }) =>
        product.image &&
        product.name.length > 16 &&
        product.name.length < 64 &&
        !isPromo(product.name) &&
        product.oldPrice > product.currentPrice * 1.15 &&
        product.currentPrice >= 150 &&
        deal.discountPct >= 15,
    )
    const ranked = pickable
      .map((x) => ({
        x,
        score:
          (x.deal.verdict === 'real' ? 120 : x.deal.verdict === 'unverified' ? 30 : -40) +
          Math.min(x.deal.discountPct, 70) +
          (x.product.currentPrice >= 400 ? 18 : 0) +
          (x.product.category === 'Moda' || x.product.category === 'Kozmetik' ? -14 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .map((v) => v.x)
    const hero = ranked[0] ?? null
    const featured = ranked
      .slice(1)
      .filter((x) => hero && x.product.name !== hero.product.name && x.product.category !== hero.product.category)
      .slice(0, 10)
    return { hero, featured }
  }, [allDeals, verdictFilter, marketFilter, categoryFilter])

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    const list = feed.filter((deal) => {
      const product = productMap.get(deal.productId)
      if (!product) return false
      if (deal.discountPct <= 0) return false
      if (verdictFilter !== 'all' && deal.verdict !== verdictFilter) return false
      if (marketFilter !== 'all' && product.marketplace !== marketFilter) return false
      if (categoryFilter !== 'all' && categoryLabel(product.category) !== categoryFilter) return false
      if (q) {
        const hay = `${product.name} ${product.brand} ${product.query} ${product.hook} ${categoryLabel(product.category)} ${MARKETPLACES[product.marketplace]?.name ?? ''}`.toLocaleLowerCase('tr-TR')
        if (!hay.includes(q)) return false
      }
      return true
    })
    return [...list].sort((a, b) => {
      if (sort === 'discount') return b.discountPct - a.discountPct
      if (sort === 'price') return a.price - b.price
      return b.at - a.at
    })
  }, [feed, productMap, verdictFilter, marketFilter, categoryFilter, query, sort])

  const defaultView = !query.trim() && verdictFilter === 'all' && marketFilter === 'all' && categoryFilter === 'all' && sort === 'new'
  const gridDeals = useMemo(() => {
    if (!defaultView) return filtered
    const skip = new Set<string>()
    if (highlights.hero) skip.add(highlights.hero.deal.id)
    for (const f of highlights.featured) skip.add(f.deal.id)
    return filtered.filter((d) => !skip.has(d.id))
  }, [filtered, defaultView, highlights])

  const visibleDeals = useMemo(() => gridDeals.slice(0, visibleCount), [gridDeals, visibleCount])

  const savedDeals = useMemo(() => {
    const out: { deal: Deal; product: Product }[] = []
    for (const id of favs) {
      const product = productMap.get(id)
      if (!product) continue
      const deal = feed.find((d) => d.productId === id) ?? null
      if (deal) out.push({ deal, product })
    }
    return out
  }, [favs, productMap, feed])
  const savedMap = useMemo(() => new Set(favs), [favs])

  const activeProduct = active ? productMap.get(active.productId) : undefined
  const selectedProduct = selectedId ? productMap.get(selectedId) : undefined

  const openProduct = (productId: string) => {
    setSelectedId(productId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const clearFilters = () => {
    setVerdictFilter('all')
    setMarketFilter('all')
    setCategoryFilter('all')
    setQuery('')
    setSort('new')
  }

  const changeTab = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  const scanSec =
    status.lastScanDurationMs > 0
      ? (status.lastScanDurationMs / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
      : null
  const scanInfo = status.lastScanAt
    ? `son tarama ${timeAgo(status.lastScanAt, now.getTime())}${scanSec ? ` · ${scanSec} sn` : ''}`
    : null
  const dateLine = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const userName = prefs.name || 'Ceyhan'
  const initial = userName.trim().charAt(0).toLocaleUpperCase('tr-TR') || 'F'

  const statusPill = (
    <span className="sky-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold leading-none" style={{ color: 'var(--on-sky)' }}>
      {embedded ? (
        <Database className="size-3.5" />
      ) : (
        <span className="relative flex size-2">
          <span className="radar-ping absolute inline-flex size-2 rounded-full" style={{ color: 'var(--coral)' }} />
          <span className="relative inline-flex size-2 rounded-full" style={{ background: 'var(--coral)' }} />
        </span>
      )}
      {embedded ? 'Gömülü veri' : autoLive ? 'Canlı' : connected ? 'Canlı' : 'Bağlanıyor'}
    </span>
  )

  const brand = (
    <button type="button" onClick={() => changeTab('radar')} className="press inline-flex items-center gap-2" aria-label="Fırsat Radarı ana sayfa">
      <span className="flex size-9 items-center justify-center rounded-[13px] bg-coral text-coral-foreground shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)]">
        <Radar className="size-5" strokeWidth={2.3} />
      </span>
      <span className="text-[20px] font-bold leading-none tracking-[-0.045em] text-coral md:text-[22px]">fırsat radarı</span>
    </button>
  )

  const skyHeight = tab === 'radar' ? 'h-[410px] md:h-[560px]' : 'h-[190px] md:h-[210px]'

  return (
    <div className="relative min-h-svh">
      {/* Anlık düşüş balonu */}
      <AnimatePresence>
        {active && activeProduct && !selectedProduct && (
          <FlashDeal key={active.id} deal={active} product={activeProduct} onOpen={openProduct} island={prefs.notify.island} />
        )}
      </AnimatePresence>

      {selectedProduct ? (
        <ProductDetail
          product={selectedProduct}
          theme={theme}
          onBack={() => setSelectedId(null)}
          saved={savedMap.has(selectedProduct.id)}
          onToggleSave={toggleFav}
        />
      ) : (
        <>
          {/* Gökyüzü */}
          <div className={cn('sky', skyHeight)} aria-hidden>
            <span className="sky-stars" />
            <span className="sky-cloud left-[-6%] top-[14%] h-[70px] w-[230px] opacity-70" />
            <span className="sky-cloud right-[-8%] top-[36%] h-[96px] w-[300px] opacity-50" style={{ animationDelay: '-9s' }} />
            <span className="sky-cloud left-[30%] top-[4%] h-[46px] w-[150px] opacity-40" style={{ animationDelay: '-16s' }} />
          </div>

          <div className="relative z-10">
            {/* Üst gezinme */}
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 pt-5 md:px-6 md:pt-6">
              {brand}
              <nav className="sky-glass hidden items-center gap-1 rounded-full p-1 md:flex" aria-label="Ana gezinme">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => changeTab(t.key)}
                    aria-current={tab === t.key ? 'page' : undefined}
                    className={cn(
                      'press rounded-full px-4 py-2 text-[13px] font-semibold leading-none transition-colors',
                      tab === t.key ? 'bg-white text-[#1b1a24] shadow-[0_6px_16px_-8px_rgba(20,20,60,0.45)]' : 'hover:bg-white/25',
                    )}
                    style={tab === t.key ? undefined : { color: 'var(--on-sky)' }}
                  >
                    {t.label}
                    {t.key === 'saved' && favs.length > 0 && (
                      <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold text-white">{favs.length}</span>
                    )}
                  </button>
                ))}
              </nav>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex">{statusPill}</span>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing}
                  aria-label="Yenile ve tara"
                  className="press inline-flex h-10 items-center gap-2 rounded-full bg-coral pl-4 pr-3 text-[13px] font-bold text-coral-foreground shadow-[0_10px_22px_-10px_color-mix(in_srgb,var(--coral)_85%,transparent)] disabled:opacity-70 md:h-11 md:pl-5 md:pr-4"
                >
                  <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} strokeWidth={2.4} />
                  <span className="hidden md:inline">{refreshing ? 'Taranıyor…' : 'Yenile'}</span>
                </button>
              </div>
            </div>

            {tab === 'radar' && (
              <>
                {/* Selamlama + arama + kategoriler */}
                <header className="mx-auto w-full max-w-6xl px-5 pt-6 md:px-6 md:pt-10">
                  <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold capitalize tracking-[-0.005em]" style={{ color: 'var(--on-sky-soft)' }}>
                        {dateLine} · {dayInfo.periodLabel}
                      </p>
                      <h1 className="mt-1.5 text-[34px] font-bold leading-[0.98] tracking-[-0.045em] sm:text-[42px] md:text-[58px]" style={{ color: 'var(--on-sky)' }}>
                        {dayInfo.greeting},
                        <br />
                        {userName}
                      </h1>
                      <p className="mt-2.5 text-[12.5px] font-medium md:mt-3 md:text-[14px]" style={{ color: 'var(--on-sky-soft)' }}>
                        {refreshing && autoLive
                          ? 'Tarama başlatıldı, sonuçlar birazdan geliyor…'
                          : `${formatNumber(products.length)} ürün${scanInfo ? ` · ${scanInfo}` : ''}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => changeTab('settings')}
                      aria-label="Profil ve ayarlar"
                      className="press relative hidden size-12 shrink-0 items-center justify-center rounded-full bg-white/85 text-[17px] font-bold text-coral shadow-[0_10px_24px_-12px_rgba(20,20,60,0.55)] ring-2 ring-white/70 sm:flex md:size-14 md:text-[19px]"
                    >
                      {initial}
                      <span className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-white bg-coral" />
                    </button>
                  </div>

                  {/* Arama hapı */}
                  <div className="relative mt-5 max-w-[640px] md:mt-7">
                    <div className="flex h-[58px] items-center gap-3 rounded-full bg-white/95 pl-4 pr-1.5 shadow-[0_22px_48px_-24px_rgba(20,20,60,0.6)] ring-1 ring-white/70 backdrop-blur-xl md:h-[66px] md:pl-5 md:pr-2">
                      <Search className="size-[19px] shrink-0 text-[#1b1a24]" strokeWidth={2.2} />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Ürün, marka ya da kategori ara"
                        aria-label="Fırsat ara"
                        className="h-full w-full min-w-0 bg-transparent text-[15px] font-semibold text-[#1b1a24] outline-none placeholder:font-medium placeholder:text-[#8b8798] md:text-[16px]"
                      />
                      {query && (
                        <button
                          type="button"
                          aria-label="Aramayı temizle"
                          onClick={() => setQuery('')}
                          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f1eff4] text-[#1b1a24]"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Aramayı göster"
                        onClick={() => {
                          ;(document.activeElement as HTMLElement | null)?.blur()
                          document.getElementById('tum-firsatlar')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                        className="press flex size-[46px] shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_10px_22px_-8px_color-mix(in_srgb,var(--coral)_80%,transparent)] md:size-[52px]"
                      >
                        <ArrowRight className="size-5" strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>

                  {/* Kategori karoları */}
                  <div className="no-scrollbar -mx-5 mt-5 flex gap-2.5 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
                    <CategoryTile icon={LayoutGrid} label="Tümü" active={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')} />
                    {categories.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat] ?? Sparkles
                      return (
                        <CategoryTile
                          key={cat}
                          icon={Icon}
                          label={cat}
                          active={categoryFilter === cat}
                          onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
                        />
                      )
                    })}
                  </div>
                </header>

                <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 md:px-6 md:pb-16 md:pt-8">
                  {status.fallback && (
                    <div className="ios-card mb-4 flex items-center justify-between gap-3 rounded-[24px] border-warn/30 bg-warn/10 p-3.5">
                      <div>
                        <p className="text-[13px] font-semibold text-warn">
                          {mode === 'remote' ? 'İnternet yok — gömülü veri gösteriliyor' : 'Sunucuya ulaşılamıyor — gömülü veri'}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-ink">Bağlantı gelince otomatik canlıya döner.</p>
                      </div>
                      <button type="button" onClick={() => void handleRefresh()} className="press rounded-full bg-coral px-4 py-2 text-[12px] font-bold text-coral-foreground">
                        Dene
                      </button>
                    </div>
                  )}

                  {loadError && !snapshot && (
                    <div className="ios-card rounded-[24px] border-hot/30 bg-hot/10 p-4 text-sm">
                      <p className="font-semibold text-hot">Veri yüklenemedi</p>
                      <p className="mt-1 text-[12px] text-ink">{loadError}</p>
                    </div>
                  )}

                  {!snapshot && !loadError && (
                    <div className="space-y-5">
                      <div className="ios-card h-[330px] animate-pulse rounded-[32px] md:h-[460px]" />
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className="ios-card h-[200px] animate-pulse rounded-[24px] md:h-[280px]" />
                        ))}
                      </div>
                    </div>
                  )}

                  {snapshot && (
                    <>
                      {highlights.hero && (
                        <section aria-label="Günün fırsatı">
                          <HeroDeal
                            deal={highlights.hero.deal}
                            product={highlights.hero.product}
                            now={now.getTime()}
                            onOpen={openProduct}
                            saved={savedMap.has(highlights.hero.product.id)}
                            onToggleSave={toggleFav}
                          />
                        </section>
                      )}

                      {highlights.featured.length > 0 && (
                        <section className="mt-7 md:mt-10" aria-label="Senin için seçilenler">
                          <SectionHead
                            title="Senin için seçilenler"
                            hint="En yüksek indirimli gerçek fırsatlar"
                            right={
                              <button
                                type="button"
                                onClick={() => {
                                  setSort('discount')
                                  document.getElementById('tum-firsatlar')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                }}
                                className="press inline-flex items-center gap-1 rounded-full bg-card px-3.5 py-2 text-[12px] font-bold text-foreground shadow-[var(--shadow-card)] ring-1 ring-border"
                              >
                                Tümünü gör <ArrowRight className="size-3.5" strokeWidth={2.5} />
                              </button>
                            }
                          />
                          <div className="no-scrollbar -mx-4 mt-3.5 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-5 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
                            {highlights.featured.map(({ deal, product }) => (
                              <MiniDeal
                                key={deal.id}
                                deal={deal}
                                product={product}
                                onOpen={openProduct}
                                saved={savedMap.has(product.id)}
                                onToggleSave={toggleFav}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Tüm fırsatlar */}
                      <section id="tum-firsatlar" className="mt-8 scroll-mt-24 md:mt-12" aria-label="Tüm fırsatlar">
                        <SectionHead
                          title="Tüm fırsatlar"
                          hint={`${formatNumber(filtered.length)} fırsat · ${stats.real} gerçek · ${stats.suspicious} şüpheli`}
                          right={
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const next: GridCols = gridCols === 1 ? 2 : gridCols === 2 ? 4 : 1
                                  setGridCols(next)
                                  setGridColsState(next)
                                }}
                                aria-label="Görünümü değiştir (tek sıra / 2 sütun / 4 sütun)"
                                title={gridCols === 1 ? 'Tek sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'}
                                className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-[12px] font-bold text-foreground shadow-[var(--shadow-card)] ring-1 ring-border"
                              >
                                {gridCols === 1 ? <LayoutGrid className="size-4" /> : gridCols === 2 ? <Columns2 className="size-4" /> : <Grid2x2 className="size-4" />}
                                <span>{gridCols === 1 ? '1 sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSort((s) => (s === 'new' ? 'discount' : s === 'discount' ? 'price' : 'new'))}
                                aria-label="Sıralamayı değiştir"
                                className="press hidden h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-[12px] font-bold text-foreground shadow-[var(--shadow-card)] ring-1 ring-border sm:inline-flex"
                              >
                                <SlidersHorizontal className="size-4" />
                                {SORT_LABEL[sort]}
                              </button>
                            </div>
                          }
                        />

                        {/* Karar filtresi */}
                        <div className="no-scrollbar -mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                          <SegChip active={verdictFilter === 'all'} onClick={() => setVerdictFilter('all')} count={products.length}>
                            Tümü
                          </SegChip>
                          <SegChip active={verdictFilter === 'real'} onClick={() => setVerdictFilter('real')} count={stats.real} color="var(--signal)">
                            Gerçek
                          </SegChip>
                          <SegChip active={verdictFilter === 'suspicious'} onClick={() => setVerdictFilter('suspicious')} count={stats.suspicious} color="var(--warn)">
                            Şüpheli
                          </SegChip>
                          <SegChip active={verdictFilter === 'unverified'} onClick={() => setVerdictFilter('unverified')} count={stats.unverified} color="var(--info)">
                            Doğrulanmadı
                          </SegChip>
                        </div>

                        {/* Pazar yeri çipleri */}
                        <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                          <MarketChip active={marketFilter === 'all'} onClick={() => setMarketFilter('all')}>
                            Tüm pazarlar
                          </MarketChip>
                          {Object.values(MARKETPLACES).map((m) => (
                            <MarketChip
                              key={m.id}
                              active={marketFilter === m.id}
                              color={m.color}
                              onClick={() => setMarketFilter(marketFilter === m.id ? 'all' : m.id)}
                            >
                              {m.name}
                            </MarketChip>
                          ))}
                        </div>

                        {(query || verdictFilter !== 'all' || marketFilter !== 'all' || categoryFilter !== 'all' || sort !== 'new') && (
                          <button type="button" onClick={clearFilters} className="press mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-coral/10 px-3 py-1.5 text-[12px] font-bold text-coral">
                            <X className="size-3.5" /> Filtreleri temizle
                          </button>
                        )}

                        {filtered.length > 0 ? (
                          <>
                            <div
                              className={cn(
                                'mt-4 grid',
                                gridCols === 1 && 'grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3',
                                gridCols === 2 && 'grid-cols-2 gap-3 sm:gap-4',
                                gridCols === 4 && 'grid-cols-4 gap-2 sm:gap-3',
                              )}
                            >
                              {visibleDeals.map((deal) => {
                                const { product } = allDeals.find((x) => x.deal.id === deal.id) ?? {}
                                const prod = product ?? productMap.get(deal.productId)
                                if (!prod) return null
                                return (
                                  <DealCard
                                    key={deal.id}
                                    deal={deal}
                                    product={prod}
                                    now={now.getTime()}
                                    onOpen={openProduct}
                                    compact={gridCols === 4}
                                    dense={gridCols === 2}
                                    saved={savedMap.has(prod.id)}
                                    onToggleSave={toggleFav}
                                  />
                                )
                              })}
                            </div>
                            {visibleDeals.length < gridDeals.length && (
                              <div className="mt-7 flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => setVisibleCount((c) => c + 24)}
                                  className="press rounded-full bg-card px-6 py-3 text-[13px] font-bold text-foreground shadow-[var(--shadow-card)] ring-1 ring-border"
                                >
                                  Daha fazla göster · {formatNumber(gridDeals.length - visibleDeals.length)} kaldı
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="ios-card mt-4 flex flex-col items-center rounded-[28px] px-6 py-12 text-center">
                            <div className="flex size-14 items-center justify-center rounded-full bg-coral/10 text-coral">
                              <Search className="size-6" />
                            </div>
                            <h3 className="mt-4 text-[16px] font-bold">Bu filtrelerle fırsat yok</h3>
                            <p className="mt-1 max-w-xs text-[13px] text-ink">Aramayı kısalt ya da filtreleri gevşet.</p>
                            <button
                              type="button"
                              onClick={clearFilters}
                              className="press mt-5 rounded-full bg-coral px-5 py-2.5 text-[13px] font-bold text-coral-foreground"
                            >
                              Filtreleri temizle
                            </button>
                          </div>
                        )}
                      </section>

                      <p className="mx-auto mt-10 max-w-xl text-center text-[11.5px] leading-relaxed text-ink/85">
                        Ürün adları, fiyatlar ve bağlantılar Trendyol, Hepsiburada, Amazon TR, N11, Pazarama, MediaMarkt,
                        DeFacto, PttAVM ve Teknosa arama sayfalarından taranır. Fiyatlar mağaza tarafında değişebilir.
                        Bağlantılar satış ortaklığı içermez.
                      </p>
                    </>
                  )}
                </main>
              </>
            )}

            {tab === 'saved' && (
              <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-2 md:px-6 md:pb-16 md:pt-4">
                <SkyTitle title="Kaydedilenler" subtitle="Beğendiğin fırsatları kalp ile sakla, fiyatı düşünce burada bul." />
                {savedDeals.length > 0 ? (
                  <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                    {savedDeals.map(({ deal, product }) => (
                      <DealCard
                        key={deal.id}
                        deal={deal}
                        product={product}
                        now={now.getTime()}
                        onOpen={openProduct}
                        saved
                        onToggleSave={toggleFav}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="ios-card mt-5 flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
                    <div className="flex size-16 items-center justify-center rounded-full bg-coral/10 text-coral">
                      <Heart className="size-7" />
                    </div>
                    <h3 className="mt-4 text-[17px] font-bold">Henüz kaydettiğin bir şey yok</h3>
                    <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink">
                      Kartlardaki kalbe dokun; ürünler burada, güncel fiyatlarıyla seni bekler.
                    </p>
                    <button
                      type="button"
                      onClick={() => changeTab('radar')}
                      className="press mt-5 inline-flex items-center gap-1.5 rounded-full bg-coral px-5 py-2.5 text-[13px] font-bold text-coral-foreground"
                    >
                      Fırsatlara göz at <ArrowRight className="size-4" strokeWidth={2.5} />
                    </button>
                  </div>
                )}
              </main>
            )}

            {tab === 'alerts' && (
              <AlertsTab
                prefs={prefs}
                perm={perm}
                testMsg={testMsg}
                onTest={() => {
                  const ok = sendTestNotification(prefs.notify)
                  setTestMsg(
                    ok
                      ? 'Test bildirimi gönderildi.'
                      : 'Tarayıcıda bildirim izni yok veya desteklenmiyor. Telefonda (APK) sistem bildirimi olarak gelir.',
                  )
                  setTimeout(() => setTestMsg(null), 4200)
                  setTimeout(() => setPerm(notificationPermission()), 800)
                }}
                onRequestPermission={() => {
                  requestNotificationPermission()
                  setTimeout(() => setPerm(notificationPermission()), 900)
                }}
                onChange={updateNotify}
              />
            )}

            {tab === 'settings' && (
              <SettingsTab
                prefs={prefs}
                theme={theme}
                dayLabel={dayInfo.periodLabel}
                currentGreeting={dayInfo.greeting}
                embedded={embedded}
                autoLive={autoLive}
                apiInput={apiInput}
                setApiInput={setApiInput}
                nameInput={nameInput}
                setNameInput={setNameInput}
                onRefreshChange={(min) => updatePrefs({ refreshMin: min })}
                onThemeChange={(m) => updatePrefs({ themeMode: m })}
                onSaveName={() => updatePrefs({ name: nameInput.trim() || 'Ceyhan' })}
                onSaveApi={() => {
                  setApiBase(apiInput)
                }}
                onAutoLive={() => {
                  setApiInput('')
                  setApiBase('')
                }}
              />
            )}
          </div>

          {/* Mobil: yüzen alt bar (ortada yükselen mercan tarama butonu) */}
          <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-4 md:hidden" aria-label="Alt gezinme">
            <div className="glass-strong pointer-events-auto flex items-center gap-0.5 rounded-full px-2 py-2">
              <DockItem icon={Home} label="Fırsatlar" active={tab === 'radar'} onClick={() => changeTab('radar')} />
              <DockItem icon={Heart} label="Kaydedilen" active={tab === 'saved'} onClick={() => changeTab('saved')} badge={favs.length || undefined} />
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Yenile ve tara"
                className="press mx-1.5 -mt-8 flex size-[58px] shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_14px_28px_-10px_color-mix(in_srgb,var(--coral)_85%,transparent)] ring-[5px] ring-[color:var(--glass-strong)] disabled:opacity-80"
              >
                <RefreshCw className={cn('size-6', refreshing && 'animate-spin')} strokeWidth={2.4} />
              </button>
              <DockItem icon={Bell} label="Bildirim" active={tab === 'alerts'} onClick={() => changeTab('alerts')} />
              <DockItem icon={Settings} label="Ayarlar" active={tab === 'settings'} onClick={() => changeTab('settings')} />
            </div>
          </nav>
        </>
      )}
    </div>
  )
}

// ---------------- gökyüzü başlığı ve küçük parçalar ----------------

function CategoryTile({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active}
      aria-pressed={active}
      className="sky-tile press flex h-[78px] w-[80px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[22px] px-1.5 text-center md:h-[84px] md:w-[88px]"
    >
      <Icon className="size-[22px]" strokeWidth={2} />
      <span className="line-clamp-1 w-full text-[11px] font-semibold leading-none tracking-[-0.01em]">{label}</span>
    </button>
  )
}

function SectionHead({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[21px] font-bold leading-tight tracking-[-0.035em] text-foreground md:text-[25px]">{title}</h2>
        {hint && <p className="mt-0.5 truncate text-[12px] text-ink">{hint}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

function SegChip({ active, onClick, children, count, color }: { active: boolean; onClick: () => void; children: React.ReactNode; count?: number; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-semibold leading-none transition-colors',
        active ? 'bg-foreground text-background' : 'bg-card text-foreground ring-1 ring-border',
      )}
      style={active ? undefined : color ? { color } : undefined}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
      {typeof count === 'number' && (
        <span className={cn('rounded-full px-1.5 py-0.5 text-[10.5px] font-bold', active ? 'bg-background/20' : 'bg-surface text-ink')}>{formatNumber(count)}</span>
      )}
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
        'press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-semibold leading-none transition-colors',
        active ? 'bg-foreground text-background' : 'bg-card text-foreground ring-1 ring-border',
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

function DockItem({
  icon: Icon,
  label,
  active,
  onClick,
  badge,
}: {
  icon: LucideIcon
  label: string
  active: boolean
  onClick: () => void
  badge?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'press relative flex w-[62px] flex-col items-center gap-1 rounded-full py-1.5 text-[9.5px] font-semibold leading-none transition-colors',
        active ? 'text-coral' : 'text-ink',
      )}
    >
      <span className="relative">
        <Icon className="size-[21px]" strokeWidth={active ? 2.4 : 2} fill={active && Icon === Heart ? 'currentColor' : 'none'} />
        {badge ? (
          <span className="absolute -right-2 -top-1.5 min-w-[15px] rounded-full bg-coral px-1 py-0.5 text-center text-[8.5px] font-bold leading-none text-white">{badge}</span>
        ) : null}
      </span>
      {label}
    </button>
  )
}

function SkyTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="pt-1">
      <h1 className="text-[32px] font-bold leading-[1.02] tracking-[-0.04em] md:text-[46px]" style={{ color: 'var(--on-sky)' }}>
        {title}
      </h1>
      <p className="mt-1.5 max-w-xl text-[13px] font-medium md:text-[14px]" style={{ color: 'var(--on-sky-soft)' }}>
        {subtitle}
      </p>
    </header>
  )
}

function IosSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="press shrink-0 rounded-full">
      <span className="ios-switch block" data-on={on} />
    </button>
  )
}

function SettingRow({
  icon,
  title,
  subtitle,
  children,
}: {
  icon?: React.ReactNode
  title: string
  subtitle?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      {icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-coral/10 text-coral">{icon}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-semibold leading-snug">{title}</p>
        {subtitle && <p className="mt-0.5 text-[12px] leading-snug text-ink">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

function CardTitle({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="inline-flex items-center gap-2 text-[16px] font-bold tracking-[-0.02em]">
      {icon && <span className="text-coral">{icon}</span>}
      {children}
    </h2>
  )
}

function AlertsTab({
  prefs,
  perm,
  testMsg,
  onTest,
  onRequestPermission,
  onChange,
}: {
  prefs: Prefs
  perm: string
  testMsg: string | null
  onTest: () => void
  onRequestPermission: () => void
  onChange: (patch: Partial<NotifyConfig>) => void
}) {
  const n = prefs.notify
  const native = hasNativeBridge()
  const granted = perm === 'granted'
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-2 md:px-6 md:pb-16 md:pt-4">
      <SkyTitle title="Bildirimler" subtitle="Uygulamayı kullanmadığın zamanlarda da yeni fırsatları kaçırma." />
      <div className="mt-5 space-y-4">
        {!granted && (
          <div className="ios-card flex items-center gap-3 rounded-[24px] p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-warn/15 text-warn">
              <Bell className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-bold">Bildirim izni kapalı</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink">
                {perm === 'unsupported'
                  ? 'Bu tarayıcı bildirim desteklemiyor; telefon bildirimleri APK’da çalışır.'
                  : 'Telefonun Ayarlar > Uygulamalar > Fırsat Radarı > Bildirimler bölümünden açabilirsin.'}
              </p>
            </div>
            {perm !== 'unsupported' && (
              <button type="button" onClick={onRequestPermission} className="press shrink-0 rounded-full bg-coral px-4 py-2.5 text-[12px] font-bold text-coral-foreground">
                İzin ver
              </button>
            )}
          </div>
        )}

        <div className="ios-card rounded-[26px] p-4">
          <SettingRow icon={<BellRing className="size-5" />} title="Arka plan bildirimleri" subtitle="Uygulama kapalıyken de çalışır">
            <IosSwitch on={n.enabled} onChange={(v) => onChange({ enabled: v })} label="Arka plan bildirimleri" />
          </SettingRow>
          <p className="border-t border-border pt-3 text-[12px] leading-relaxed text-ink">
            Sunucu verisi GitHub'da ~2 dakikada bir taranıp güncellenir. Telefon arka planda {prefs.refreshMin} dakika aralıkla
            kontrol eder; aşağıdaki eşikleri geçen <strong className="font-semibold text-foreground">yeni</strong> fiyat
            düşüşleri için bildirim gönderir. İlk kurulumda geçmiş fırsatlar için bildirim atılmaz.
          </p>
        </div>

        <div className={cn('ios-card rounded-[26px] p-4', !n.enabled && 'opacity-50')}>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Bildirim eşikleri</p>

          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[14.5px] font-semibold">En az indirim</span>
              <span className="text-[15px] font-bold text-coral">%{n.minDiscount} ve üzeri</span>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              step={5}
              value={n.minDiscount}
              disabled={!n.enabled}
              onChange={(e) => onChange({ minDiscount: Number(e.target.value) })}
              className="ios-range mt-2"
              style={{ '--pct': `${(n.minDiscount / 80) * 100}%` } as React.CSSProperties}
              aria-label="En az indirim yüzdesi"
            />
            <div className="flex justify-between text-[10px] text-ink">
              <span>%0</span>
              <span>%20</span>
              <span>%40</span>
              <span>%60</span>
              <span>%80</span>
            </div>
          </div>

          <div className="mt-5 border-t border-border pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[14.5px] font-semibold">En az düşüş</span>
              <span className="text-[15px] font-bold text-coral">{n.minDrop === 0 ? 'Fark etmez' : `${n.minDrop} ₺ ve üzeri`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              step={25}
              value={n.minDrop}
              disabled={!n.enabled}
              onChange={(e) => onChange({ minDrop: Number(e.target.value) })}
              className="ios-range mt-2"
              style={{ '--pct': `${(n.minDrop / 1000) * 100}%` } as React.CSSProperties}
              aria-label="En az düşüş tutarı"
            />
            <div className="flex justify-between text-[10px] text-ink">
              <span>0</span>
              <span>250 ₺</span>
              <span>500 ₺</span>
              <span>750 ₺</span>
              <span>1.000 ₺</span>
            </div>
          </div>

          <div className="mt-4 border-t border-border">
            <SettingRow icon={<Zap className="size-5" />} title="Sadece gerçek fırsatlar" subtitle="Şüpheli / doğrulanmamış indirimlerde bildirim gelmez">
              <IosSwitch on={n.onlyReal} onChange={(v) => onChange({ onlyReal: v })} label="Sadece gerçek fırsatlar" />
            </SettingRow>
            <div className="border-t border-border">
              <SettingRow icon={<BellRing className="size-5" />} title="Özel bildirim sesi" subtitle="Fırsat Radarı’na özel iki tonlu “Fırsat” sesi çalar">
                <IosSwitch on={n.sound} onChange={(v) => onChange({ sound: v })} label="Özel bildirim sesi" />
              </SettingRow>
            </div>
            <div className="border-t border-border">
              <SettingRow icon={<Sparkles className="size-5" />} title="Ada bildirimi" subtitle="Yeni düşüş anında ekranın üstünde Dynamic Island tarzı siyah hap">
                <IosSwitch on={n.island} onChange={(v) => onChange({ island: v })} label="Ada bildirimi" />
              </SettingRow>
            </div>
          </div>

          <div className="ios-inset mt-1 rounded-2xl p-3.5 text-[12px] leading-relaxed text-ink">
            <Info className="mr-1.5 inline size-3.5 align-[-2px] text-coral" />
            Örnek: %{n.minDiscount} ve üzeri indirimli{n.minDrop > 0 ? `, en az ${n.minDrop} ₺ düşen` : ''}{' '}
            {n.onlyReal ? 'gerçek fırsat olarak doğrulanmış' : 'tüm'} ürünlerde bildirim alırsın.
          </div>
        </div>

        <div className="ios-card flex flex-wrap items-center gap-3 rounded-[26px] p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold">Test bildirimi</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink">
              {native
                ? 'Telefon bildirimini ve bildirim sesini hemen dene.'
                : 'APK’da sistem bildirimi olarak gelir; tarayıcıda izin varsa masaüstü bildirimi dener.'}
            </p>
          </div>
          <button type="button" onClick={onTest} className="press shrink-0 rounded-full bg-coral px-5 py-2.5 text-[12.5px] font-bold text-coral-foreground">
            Bildirim gönder
          </button>
          {testMsg && <p className="w-full text-[12px] text-ink">{testMsg}</p>}
        </div>
      </div>
    </main>
  )
}

function SettingsTab({
  prefs,
  theme,
  dayLabel,
  currentGreeting,
  embedded,
  autoLive,
  apiInput,
  setApiInput,
  nameInput,
  setNameInput,
  onRefreshChange,
  onThemeChange,
  onSaveName,
  onSaveApi,
  onAutoLive,
}: {
  prefs: Prefs
  theme: ThemeKey
  dayLabel: string
  currentGreeting: string
  embedded: boolean
  autoLive: boolean
  apiInput: string
  setApiInput: (v: string) => void
  nameInput: string
  setNameInput: (v: string) => void
  onRefreshChange: (min: number) => void
  onThemeChange: (mode: 'auto' | ThemeKey) => void
  onSaveName: () => void
  onSaveApi: () => void
  onAutoLive: () => void
}) {
  const version = nativeVersion() || '1.1.0'
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-2 md:px-6 md:pb-16 md:pt-4">
      <SkyTitle title="Ayarlar" subtitle="Sana göre kişiselleştir." />
      <div className="mt-5 space-y-4">
        {/* İsim */}
        <div className="ios-card rounded-[26px] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Selamlama</p>
          <p className="mt-2 text-[13px] leading-relaxed text-ink">
            Sana <strong className="font-semibold text-foreground">{currentGreeting}, {nameInput || 'Ceyhan'}</strong> diye sesleniyoruz.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSaveName()}
              placeholder="Adın"
              aria-label="Adın"
              maxLength={24}
              className="ios-inset h-11 min-w-0 flex-1 rounded-full px-4 text-[15px] font-medium outline-none placeholder:text-ink/70 focus:border-coral"
            />
            <button type="button" onClick={onSaveName} className="press h-11 shrink-0 rounded-full bg-coral px-5 text-[13px] font-bold text-coral-foreground">
              Kaydet
            </button>
          </div>
        </div>

        {/* Tema */}
        <div className="ios-card rounded-[26px] p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Gökyüzü teması</p>
            <span className="text-[11px] text-ink">Şu an: {dayLabel} · {currentGreeting}</span>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink">
            Otomatik seçildiğinde gökyüzü ve selamlama günün saatine göre değişir: sabah şeftali gün doğumu, gündüz mavi
            gökyüzü, öğleden sonra altın ışık, akşam gün batımı, gece yıldızlı koyu tema.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onThemeChange('auto')}
              className={cn(
                'press flex items-center gap-2.5 rounded-[20px] border p-2.5 text-left',
                prefs.themeMode === 'auto' ? 'border-coral bg-coral/[0.06]' : 'border-border bg-surface',
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px]" style={{ background: THEME_PREVIEW[theme].bg, color: THEME_PREVIEW[theme].dot }}>
                <Clock className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-bold leading-tight">Otomatik</span>
                <span className="block text-[11px] text-ink">Saate göre</span>
              </span>
            </button>
            {THEME_OPTIONS.map((t) => {
              const pv = THEME_PREVIEW[t.key]
              const active = prefs.themeMode === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onThemeChange(t.key)}
                  className={cn(
                    'press flex items-center gap-2.5 rounded-[20px] border p-2.5 text-left',
                    active ? 'border-coral bg-coral/[0.06]' : 'border-border bg-surface',
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] text-[12px] font-bold" style={{ background: pv.bg, color: pv.dot }}>
                    Aa
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-bold leading-tight">{t.label}</span>
                    <span className="block truncate text-[11px] text-ink">{t.greeting}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Yenileme aralığı */}
        <div className="ios-card rounded-[26px] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Otomatik kontrol aralığı</p>
          <p className="mt-2 text-[12px] leading-relaxed text-ink">
            Uygulama yeni düşüşleri ve fiyatları bu sıklıkta kontrol eder; arka plan bildirimleri de bu aralıkla yoklar.
          </p>
          <div className="ios-inset mt-3 grid grid-cols-3 gap-1.5 rounded-[22px] p-1.5 sm:grid-cols-6">
            {REFRESH_OPTIONS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => onRefreshChange(min)}
                className={cn(
                  'press rounded-full py-2 text-[12.5px] font-bold transition-all',
                  prefs.refreshMin === min ? 'bg-coral text-coral-foreground shadow-sm' : 'text-ink',
                )}
              >
                {min} dk
              </button>
            ))}
          </div>
        </div>

        {/* Veri kaynağı */}
        <div className="ios-card rounded-[26px] p-4">
          <CardTitle icon={<Database className="size-4" />}>Veri kaynağı</CardTitle>
          <p className="mt-2 text-[12px] leading-relaxed text-ink">
            {embedded
              ? 'Şu an gömülü veri gösteriliyor (internet yok). Bağlantı gelince otomatik canlıya döner.'
              : autoLive
                ? "Otomatik canlı: veriler GitHub'da ~2 dakikada bir taranıp yayınlanır; Yenile taramayı hemen başlatır. Hiçbir ayar gerekmez."
                : 'Kendi sunucuna bağlısın. Alanı boşaltırsan otomatik canlı moda dönersin.'}
          </p>
          <div className="mt-3 flex gap-2">
            <input
              value={apiInput}
              onChange={(e) => setApiInput(e.target.value)}
              placeholder="Boş = otomatik canlı mod"
              aria-label="Sunucu adresi"
              className="ios-inset h-11 min-w-0 flex-1 rounded-full px-4 font-mono text-[11px] outline-none placeholder:font-sans placeholder:text-ink/70 focus:border-coral"
            />
            <button type="button" onClick={onSaveApi} className="press h-11 shrink-0 rounded-full bg-foreground px-4 text-[12.5px] font-bold text-background">
              Kaydet
            </button>
          </div>
          {apiInput && (
            <button type="button" onClick={onAutoLive} className="press mt-2 text-[12px] font-bold text-coral">
              Otomatik canlıya dön
            </button>
          )}
          <p className="mt-2 text-[11px] text-ink/80">Gelişmiş: kendi sunucun için örn. http://192.168.1.20:8787/api</p>
        </div>

        {/* Hakkında */}
        <div className="ios-card rounded-[26px] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-[15px] bg-coral text-coral-foreground">
                <Radar className="size-5" />
              </span>
              <div>
                <p className="text-[14.5px] font-bold">Fırsat Radarı</p>
                <p className="text-[11.5px] text-ink">Sürüm {version}{hasNativeBridge() ? ' · Android' : ' · Web'}</p>
              </div>
            </div>
            <ChevronRight className="size-4 text-ink" />
          </div>
          <p className="mt-3 border-t border-border pt-3 text-[11.5px] leading-relaxed text-ink">
            9 pazar yerinin fiyatları taranır; geçmiş grafiği her taramada gerçek kayıtlarla büyür. “Gerçek fırsat” kararı
            fiyat geçmişine ve Akakçe’deki tüm satıcıların kargo dahil fiyat karşılaştırmasına dayanır.
          </p>
        </div>
      </div>
    </main>
  )
}
