import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Bell,
  BellRing,
  ChevronRight,
  Clock,
  CloudSun,
  Database,
  History,
  Info,
  LayoutGrid,
  Columns2,
  Grid2x2,
  Moon,
  Radar,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldQuestion,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react'
import {
  MARKETPLACES,
  categoryLabel,
  formatNumber,
  timeAgo,
  type MarketplaceId,
  type Verdict,
} from '@/data/types'
import { getApiBase, setApiBase } from '@/data/api'
import {
  REFRESH_OPTIONS,
  THEME_OPTIONS,
  getPrefs,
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
import { ProductDetail } from '@/components/ProductDetail'
import { cn } from '@/lib/utils'

type VerdictFilter = 'all' | Verdict
type MarketFilter = 'all' | MarketplaceId
type SortKey = 'new' | 'discount' | 'price'
type Tab = 'radar' | 'alerts' | 'settings'

const PERIOD_ICONS: Record<ThemeKey, typeof Sun> = {
  morning: Sunrise,
  day: Sun,
  afternoon: CloudSun,
  evening: Sunset,
  night: Moon,
}

const THEME_PREVIEW: Record<ThemeKey, { bg: string; dot: string; text: string }> = {
  morning: { bg: 'linear-gradient(135deg,#ffd9b8,#ffe4ea)', dot: '#ff6b35', text: '#24150c' },
  day: { bg: 'linear-gradient(135deg,#c9e9ff,#e3dcff)', dot: '#007aff', text: '#0b1b2e' },
  afternoon: { bg: 'linear-gradient(135deg,#ffe0a3,#ffc9ad)', dot: '#e8590c', text: '#2a1b06' },
  evening: { bg: 'linear-gradient(135deg,#3a2160,#8a3f5a)', dot: '#ffa26b', text: '#fff3ea' },
  night: { bg: 'linear-gradient(135deg,#0b1220,#12203d)', dot: '#b8f24a', text: '#eaf1ff' },
}

const SORT_LABEL: Record<SortKey, string> = {
  new: 'En yeni',
  discount: 'İndirim',
  price: 'Fiyat',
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
    paused,
    setPaused,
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
  const [refreshing, setRefreshing] = useState(false)
  const [perm, setPerm] = useState(() => notificationPermission())
  const [testMsg, setTestMsg] = useState<string | null>(null)
  const [apiInput, setApiInput] = useState(() => getApiBase())
  const [nameInput, setNameInput] = useState(() => getPrefs().name)

  const PeriodIcon = PERIOD_ICONS[dayInfo.key]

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
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ productId?: string }>).detail?.productId
      if (id) {
        setTab('radar')
        setSelectedId(id)
      }
    }
    const onFocus = () => setPerm(notificationPermission())
    window.addEventListener('firsat:prefchange', onPref)
    window.addEventListener('firsat:open', onOpen)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('firsat:prefchange', onPref)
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
    const real = products.filter((p) => p.verdict === 'real').length
    const suspicious = products.filter((p) => p.verdict === 'suspicious').length
    const unverified = products.filter((p) => p.verdict === 'unverified').length
    const realDiscounts = products.filter((p) => p.verdict === 'real').map((p) => p.discountPct)
    const bestDiscount = realDiscounts.length ? Math.max(...realDiscounts) : 0
    return { real, suspicious, unverified, bestDiscount }
  }, [products])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products) set.add(categoryLabel(p.category))
    return [...set].sort((a, b) => a.localeCompare(b, 'tr'))
  }, [products])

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
        const hay = `${product.name} ${product.brand} ${product.query} ${product.hook} ${categoryLabel(product.category)}`.toLocaleLowerCase('tr-TR')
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

  const visibleDeals = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount])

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

  const scanSec =
    status.lastScanDurationMs > 0
      ? (status.lastScanDurationMs / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
      : null
  const scanInfo = status.lastScanAt
    ? `Son tarama ${timeAgo(status.lastScanAt, now.getTime())}${scanSec ? ` · ${scanSec} sn sürdü` : ''}`
    : null
  const dateLine = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const greeting = `${dayInfo.greeting}, ${prefs.name || 'Ceyhan'}`

  return (
    <div className="relative min-h-svh">
      {/* Anlık düşüş balonu */}
      <AnimatePresence>
        {active && activeProduct && !selectedProduct && (
          <FlashDeal
            key={active.id}
            deal={active}
            product={activeProduct}
            paused={paused}
            onPauseChange={setPaused}
            onOpen={openProduct}
          />
        )}
      </AnimatePresence>

      {selectedProduct ? (
        <ProductDetail product={selectedProduct} theme={theme} onBack={() => setSelectedId(null)} />
      ) : (
        <>
          {tab === 'radar' && (
            <main className="pb-32">
              {/* Selamlama başlığı */}
              <header className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold tracking-[-0.01em]">
                    <Radar className="size-4" style={{ color: 'var(--signal)' }} />
                    Fırsat Radarı
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink">
                      {embedded ? (
                        <Database className="size-3.5" style={{ color: 'var(--signal)' }} />
                      ) : (
                        <span className="relative flex size-2">
                          <span className="radar-ping absolute inline-flex size-2 rounded-full" style={{ color: 'var(--signal)' }} />
                          <span className="relative inline-flex size-2 rounded-full" style={{ background: 'var(--signal)' }} />
                        </span>
                      )}
                      {embedded ? 'Gömülü veri' : autoLive ? 'Otomatik canlı' : connected ? 'Canlı' : 'Bağlanıyor'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRefresh()}
                      disabled={refreshing}
                      aria-label="Yenile ve tara"
                      className="glass press flex size-9 items-center justify-center rounded-full disabled:opacity-60"
                    >
                      <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} style={{ color: 'var(--signal)' }} />
                    </button>
                  </div>
                </div>

                <div className="mt-7 flex items-start gap-4">
                  <div
                    className="glass animate-breathe flex size-14 shrink-0 items-center justify-center rounded-[20px]"
                    style={{ background: 'color-mix(in srgb, var(--signal) 16%, var(--glass))' }}
                  >
                    <PeriodIcon className="size-7" style={{ color: 'var(--signal)' }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium capitalize text-ink">
                      {dateLine} · {dayInfo.periodLabel}
                    </p>
                    <h1 className="mt-0.5 break-words text-[32px] font-bold leading-[1.04] tracking-[-0.04em] sm:text-[40px]">
                      {greeting}
                    </h1>
                    <p className="mt-1.5 text-[12px] text-ink">
                      {refreshing && autoLive
                        ? 'Tarama başlatıldı, sonuç bekleniyor…'
                        : `${products.length} ürün${scanInfo ? ` · ${scanInfo}` : ''}`}
                    </p>
                  </div>
                </div>
              </header>

              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
                {/* İstatistikler */}
                <div className="mt-6 grid grid-cols-4 gap-2">
                  <StatCell value={String(stats.real)} label="gerçek fırsat" color="var(--signal)" icon={<Zap className="size-3.5" />} />
                  <StatCell value={String(stats.suspicious)} label="şüpheli" color="var(--warn)" icon={<ShieldAlert className="size-3.5" />} />
                  <StatCell value={String(stats.unverified)} label="doğrulanmadı" color="var(--info)" icon={<ShieldQuestion className="size-3.5" />} />
                  <StatCell value={`%${stats.bestDiscount}`} label="en iyi indirim" color="var(--signal)" icon={<TrendingDown className="size-3.5" />} />
                </div>

                {/* Arama + sıralama */}
                <div className="mt-5 flex items-center gap-2">
                  <div className="glass relative flex h-11 min-w-0 flex-1 items-center rounded-full px-4">
                    <Search className="size-4 shrink-0 text-ink" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ürün, marka veya kategori ara"
                      aria-label="Fırsat ara"
                      className="h-full w-full min-w-0 bg-transparent pl-2.5 pr-7 text-[15px] outline-none placeholder:text-ink/80"
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Aramayı temizle"
                        onClick={() => setQuery('')}
                        className="absolute right-3 flex size-6 items-center justify-center rounded-full bg-surface-2 text-ink"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next: GridCols = gridCols === 1 ? 2 : gridCols === 2 ? 4 : 1
                      setGridCols(next)
                      setGridColsState(next)
                    }}
                    aria-label="Görünümü değiştir (tek sıra / 2 sütun / 4 sütun)"
                    title={gridCols === 1 ? 'Tek sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'}
                    className="glass press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
                  >
                    {gridCols === 1 ? <LayoutGrid className="size-3.5 text-ink" /> : gridCols === 2 ? <Columns2 className="size-3.5 text-ink" /> : <Grid2x2 className="size-3.5 text-ink" />}
                    <span className="hidden xs:inline sm:inline">{gridCols === 1 ? '1 sıra' : gridCols === 2 ? '2 sütun' : '4 sütun'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSort((s) => (s === 'new' ? 'discount' : s === 'discount' ? 'price' : 'new'))
                    }
                    aria-label="Sıralamayı değiştir"
                    className="glass press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
                  >
                    <SlidersHorizontal className="size-3.5 text-ink" />
                    {SORT_LABEL[sort]}
                  </button>
                </div>

                {/* Kategori çipleri */}
                <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                  <Chip active={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>
                    Tümü
                  </Chip>
                  {categories.map((cat) => (
                    <Chip key={cat} active={categoryFilter === cat} onClick={() => setCategoryFilter(cat)}>
                      {cat}
                    </Chip>
                  ))}
                </div>

                {/* Karar filtresi (segmented) */}
                <div className="ios-inset mt-3 grid grid-cols-4 gap-0.5 rounded-full p-1">
                  {(
                    [
                      { key: 'all', label: 'Tümü', color: 'var(--foreground)' },
                      { key: 'real', label: 'Gerçek', color: 'var(--signal)' },
                      { key: 'suspicious', label: 'Şüpheli', color: 'var(--warn)' },
                      { key: 'unverified', label: 'Doğrulanmadı', color: 'var(--info)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setVerdictFilter(item.key)}
                      className={cn(
                        'rounded-full py-2 text-[11px] font-semibold leading-none transition-all sm:text-[12px]',
                        verdictFilter === item.key ? 'bg-card shadow-sm' : 'text-ink',
                      )}
                      style={verdictFilter === item.key ? { color: item.color } : undefined}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Pazar yeri çipleri */}
                <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                  <MarketChip active={marketFilter === 'all'} onClick={() => setMarketFilter('all')}>
                    Tüm pazarlar
                  </MarketChip>
                  {Object.values(MARKETPLACES).map((m) => (
                    <MarketChip
                      key={m.id}
                      active={marketFilter === m.id}
                      color={m.color}
                      bg={m.bg}
                      onClick={() => setMarketFilter(m.id)}
                    >
                      {m.name}
                    </MarketChip>
                  ))}
                </div>

                {/* Son indirimler */}
                <div className="mt-6 flex items-end justify-between gap-3">
                  <h2 className="inline-flex items-center gap-2 text-[19px] font-bold tracking-[-0.02em]">
                    <History className="size-4.5" style={{ color: 'var(--signal)' }} /> Son indirimler
                  </h2>
                  <span className="text-[12px] text-ink">
                    {formatNumber(filtered.length)} fırsat
                  </span>
                </div>

                {status.fallback && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-3.5">
                    <div>
                      <p className="text-[13px] font-semibold text-warn">
                        {mode === 'remote' ? 'İnternet yok — gömülü veri gösteriliyor' : 'Sunucuya ulaşılamıyor — gömülü veri'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink">Bağlantı gelince otomatik canlıya döner.</p>
                    </div>
                    <button type="button" onClick={() => void handleRefresh()} className="glass press rounded-full px-3 py-1.5 text-[12px] font-semibold">
                      Dene
                    </button>
                  </div>
                )}

                {loadError && !snapshot && (
                  <div className="mt-3 rounded-2xl border border-hot/30 bg-hot/10 p-4 text-sm">
                    <p className="font-semibold text-hot">Veri yüklenemedi</p>
                    <p className="mt-1 text-[12px] text-ink">{loadError}</p>
                  </div>
                )}

                {!snapshot && !loadError && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="ios-card h-[330px] animate-pulse rounded-[28px]" />
                    ))}
                  </div>
                )}

                {snapshot && filtered.length > 0 && (
                  <>
                    <div
                      className={cn(
                        'mt-4 grid',
                        gridCols === 1 && 'gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
                        gridCols === 2 && 'gap-3 grid-cols-2 sm:gap-4',
                        gridCols === 4 && 'gap-1.5 grid-cols-4 sm:gap-3',
                      )}
                    >
                      {visibleDeals.map((deal) => {
                        const product = productMap.get(deal.productId)
                        if (!product) return null
                        return (
                          <DealCard key={deal.id} deal={deal} product={product} now={now.getTime()} onOpen={openProduct} compact={gridCols === 4} dense={gridCols === 2} />
                        )
                      })}
                    </div>
                    {visibleDeals.length < filtered.length && (
                      <div className="mt-6 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setVisibleCount((c) => c + 24)}
                          className="glass press rounded-full px-5 py-2.5 text-[13px] font-semibold"
                        >
                          Daha fazla göster · {filtered.length - visibleDeals.length} kaldı
                        </button>
                      </div>
                    )}
                  </>
                )}

                {snapshot && filtered.length === 0 && (
                  <div className="ios-group mt-4 flex flex-col items-center px-6 py-12 text-center">
                    <div className="glass flex size-14 items-center justify-center rounded-full">
                      <Search className="size-5 text-ink" />
                    </div>
                    <h3 className="mt-4 text-[16px] font-semibold">Bu filtrelerle fırsat yok</h3>
                    <p className="mt-1 max-w-xs text-[13px] text-ink">Aramayı kısalt ya da filtreleri gevşet.</p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="press mt-5 rounded-full px-5 py-2 text-[13px] font-semibold"
                      style={{ background: 'var(--signal)', color: 'var(--signal-foreground)' }}
                    >
                      Filtreleri temizle
                    </button>
                  </div>
                )}

                <p className="mx-auto mt-10 max-w-xl text-center text-[11px] leading-relaxed text-ink/80">
                  Ürün adları, fiyatlar ve bağlantılar Trendyol, Hepsiburada, Amazon TR ve N11 arama sayfalarından
                  taranır. Fiyatlar mağaza tarafında değişebilir. Bağlantılar satış ortaklığı içermez.
                </p>
              </div>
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

          {/* Alt tab bar (iOS yüzen cam) */}
          <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-4">
            <div className="glass-strong pointer-events-auto flex items-center gap-1 rounded-full p-1.5 shadow-[0_18px_44px_-14px_rgba(0,0,0,0.45)]">
              <TabButton icon={<Radar className="size-5" />} label="Fırsatlar" active={tab === 'radar'} onClick={() => setTab('radar')} />
              <TabButton icon={<Bell className="size-5" />} label="Bildirim" active={tab === 'alerts'} onClick={() => setTab('alerts')} />
              <TabButton icon={<Settings className="size-5" />} label="Ayarlar" active={tab === 'settings'} onClick={() => setTab('settings')} />
            </div>
          </nav>
        </>
      )}
    </div>
  )
}

// ---------------- küçük parçalar ----------------

function StatCell({ value, label, color, icon }: { value: string; label: string; color: string; icon: React.ReactNode }) {
  return (
    <div className="glass min-w-0 rounded-[20px] px-2 py-2.5 text-center">
      <span className="inline-flex items-center justify-center gap-1" style={{ color }}>
        {icon}
        <span className="text-[19px] font-bold leading-none tracking-[-0.03em] sm:text-[22px]">{value}</span>
      </span>
      <p className="mt-1 truncate text-[10px] font-medium text-ink sm:text-[11px]">{label}</p>
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'glass press shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors',
        active ? 'border-transparent' : 'text-ink hover:text-foreground',
      )}
      style={active ? { background: 'var(--signal)', color: 'var(--signal-foreground)' } : undefined}
    >
      {children}
    </button>
  )
}

function MarketChip({
  active,
  onClick,
  children,
  color,
  bg,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  color?: string
  bg?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'press shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors',
        active ? '' : 'border-border bg-surface text-ink hover:text-foreground',
      )}
      style={active ? { borderColor: color || 'var(--signal)', color: color || 'var(--signal)', background: bg || 'color-mix(in srgb, var(--signal) 12%, transparent)' } : undefined}
    >
      {children}
    </button>
  )
}

function TabButton({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'press flex min-w-[84px] flex-col items-center gap-0.5 rounded-full px-4 py-2 text-[10px] font-semibold leading-none transition-colors',
        active ? '' : 'text-ink hover:text-foreground',
      )}
      style={active ? { background: 'var(--signal)', color: 'var(--signal-foreground)' } : undefined}
    >
      {icon}
      {label}
    </button>
  )
}

function PageHeader({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <header className="mx-auto w-full max-w-3xl px-4 pt-7 sm:px-6">
      <div className="flex items-start gap-4">
        <div
          className="glass flex size-13 shrink-0 items-center justify-center rounded-[20px] p-3"
          style={{ background: 'color-mix(in srgb, var(--signal) 16%, var(--glass))', color: 'var(--signal)' }}
        >
          {icon}
        </div>
        <div>
          <h1 className="text-[30px] font-bold leading-tight tracking-[-0.035em]">{title}</h1>
          <p className="mt-0.5 text-[13px] text-ink">{subtitle}</p>
        </div>
      </div>
    </header>
  )
}

function IosSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="press shrink-0 rounded-full"
    >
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
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-[12px]"
          style={{ background: 'color-mix(in srgb, var(--signal) 14%, transparent)', color: 'var(--signal)' }}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-snug">{title}</p>
        {subtitle && <p className="mt-0.5 text-[12px] leading-snug text-ink">{subtitle}</p>}
      </div>
      {children}
    </div>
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
    <main className="mx-auto w-full max-w-3xl pb-32">
      <PageHeader
        icon={<BellRing className="size-6" />}
        title="Bildirimler"
        subtitle="Uygulamayı kullanmadığın zamanlarda da yeni fırsatları kaçırma"
      />
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pt-6 sm:px-6">
        {!granted && (
          <div className="ios-group flex items-center gap-3 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warn/15 text-warn">
              <Bell className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold">Bildirim izni kapalı</p>
              <p className="mt-0.5 text-[12px] text-ink">
                {perm === 'unsupported'
                  ? 'Bu tarayıcı bildirim desteklemiyor; telefon bildirimleri APK’da çalışır.'
                  : 'Telefonun Ayarlar > Uygulamalar > Fırsat Radarı > Bildirimler bölümünden açabilirsin.'}
              </p>
            </div>
            {perm !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="press shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold"
                style={{ background: 'var(--signal)', color: 'var(--signal-foreground)' }}
              >
                İzin ver
              </button>
            )}
          </div>
        )}

        <div className="ios-group p-4">
          <SettingRow
            icon={<BellRing className="size-4.5" />}
            title="Arka plan bildirimleri"
            subtitle="Uygulama kapalıyken de çalışır"
          >
            <IosSwitch on={n.enabled} onChange={(v) => onChange({ enabled: v })} label="Arka plan bildirimleri" />
          </SettingRow>
          <p className="border-t border-border pt-3 text-[12px] leading-relaxed text-ink">
            Sunucu verisi GitHub'da ~2 dakikada bir taranıp güncellenir. Telefon arka planda {prefs.refreshMin} dakika aralıkla
            kontrol eder; aşağıdaki eşikleri geçen <strong className="font-semibold text-foreground">yeni</strong> fiyat
            düşüşleri için bildirim gönderir. İlk kurulumda geçmiş fırsatlar için bildirim atılmaz.
          </p>
        </div>

        <div className={cn('ios-group p-4', !n.enabled && 'opacity-50')}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">Bildirim eşikleri</p>

          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] font-semibold">En az indirim</span>
              <span className="text-[15px] font-bold" style={{ color: 'var(--signal)' }}>
                %{n.minDiscount} ve üzeri
              </span>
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
              <span className="text-[14px] font-semibold">En az düşüş</span>
              <span className="text-[15px] font-bold" style={{ color: 'var(--signal)' }}>
                {n.minDrop === 0 ? 'Fark etmez' : `${n.minDrop} ₺ ve üzeri`}
              </span>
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

          <div className="mt-5 border-t border-border">
            <SettingRow
              icon={<Zap className="size-4.5" />}
              title="Sadece gerçek fırsatlar"
              subtitle="Şüpheli / doğrulanmamış indirimlerde bildirim gelmez"
            >
              <IosSwitch on={n.onlyReal} onChange={(v) => onChange({ onlyReal: v })} label="Sadece gerçek fırsatlar" />
            </SettingRow>
          </div>

          <div className="ios-inset mt-2 rounded-2xl p-3 text-[12px] leading-relaxed text-ink">
            <Info className="mr-1.5 inline size-3.5 align-[-2px]" />
            Örnek: %{n.minDiscount} ve üzeri indirimli
            {n.minDrop > 0 ? `, en az ${n.minDrop} ₺ düşen` : ''}{' '}
            {n.onlyReal ? 'gerçek fırsat olarak doğrulanmış' : 'tüm'} ürünlerde bildirim alırsın.
          </div>
        </div>

        <div className="ios-group flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">Test bildirimi</p>
            <p className="mt-0.5 text-[12px] text-ink">
              {native
                ? 'Telefon bildirimini hemen dene.'
                : 'APK’da sistem bildirimi olarak gelir; tarayıcıda izin varsa masaüstü bildirimi dener.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onTest}
            className="press shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold"
            style={{ background: 'var(--signal)', color: 'var(--signal-foreground)' }}
          >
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
    <main className="mx-auto w-full max-w-3xl pb-32">
      <PageHeader icon={<Settings className="size-6" />} title="Ayarlar" subtitle="Sana göre kişiselleştir" />
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pt-6 sm:px-6">
        {/* İsim */}
        <div className="ios-group p-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">Selamlama</p>
          <p className="mt-2 text-[13px] text-ink">
            Sana <strong className="font-semibold text-foreground">{currentGreeting}, {nameInput || 'Ceyhan'}</strong> diye
            sesleniyoruz.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSaveName()}
              placeholder="Adın"
              aria-label="Adın"
              maxLength={24}
              className="glass h-11 min-w-0 flex-1 rounded-full px-4 text-[15px] font-medium outline-none placeholder:text-ink/70"
            />
            <button
              type="button"
              onClick={onSaveName}
              className="press h-11 shrink-0 rounded-full px-5 text-[13px] font-semibold"
              style={{ background: 'var(--signal)', color: 'var(--signal-foreground)' }}
            >
              Kaydet
            </button>
          </div>
        </div>

        {/* Tema */}
        <div className="ios-group p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">Günün teması</p>
            <span className="text-[11px] text-ink">Şu an: {dayLabel} · {currentGreeting}</span>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink">
            Otomatik seçildiğinde arayüz ve selamlama günün saatine göre değişir: sabah gün doğumu, gündüz berrak
            gökyüzü, öğleden sonra altın ışık, akşam alacakaranlık, gece yıldızlı koyu tema.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onThemeChange('auto')}
              className={cn(
                'press flex items-center gap-2.5 rounded-2xl border p-2.5 text-left',
                prefs.themeMode === 'auto' ? 'border-transparent' : 'border-border bg-surface-2',
              )}
              style={prefs.themeMode === 'auto' ? { borderColor: 'var(--signal)', background: 'color-mix(in srgb, var(--signal) 10%, transparent)' } : undefined}
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ background: THEME_PREVIEW[theme].bg, color: THEME_PREVIEW[theme].dot }}>
                <Clock className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold leading-tight">Otomatik</span>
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
                    'press flex items-center gap-2.5 rounded-2xl border p-2.5 text-left',
                    active ? 'border-transparent' : 'border-border bg-surface-2',
                  )}
                  style={active ? { borderColor: 'var(--signal)', background: 'color-mix(in srgb, var(--signal) 10%, transparent)' } : undefined}
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold"
                    style={{ background: pv.bg, color: pv.dot, boxShadow: `inset 0 0 0 1px ${pv.text}14` }}
                  >
                    Aa
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold leading-tight">{t.label}</span>
                    <span className="block truncate text-[11px] text-ink">{t.greeting}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Yenileme aralığı */}
        <div className="ios-group p-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">Otomatik kontrol aralığı</p>
          <p className="mt-2 text-[12px] text-ink">
            Uygulama yeni düşüşleri ve fiyatları bu sıklıkta kontrol eder; arka plan bildirimleri de bu aralıkla
            yoklar.
          </p>
          <div className="ios-inset mt-3 grid grid-cols-5 gap-0.5 rounded-full p-1">
            {REFRESH_OPTIONS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => onRefreshChange(min)}
                className={cn(
                  'press rounded-full py-2 text-[12px] font-semibold transition-all',
                  prefs.refreshMin === min ? 'bg-card shadow-sm' : 'text-ink',
                )}
                style={prefs.refreshMin === min ? { color: 'var(--signal)' } : undefined}
              >
                {min} dk
              </button>
            ))}
          </div>
        </div>

        {/* Veri kaynağı */}
        <div className="ios-group p-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">Veri kaynağı</p>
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
              className="glass h-10 min-w-0 flex-1 rounded-full px-4 font-mono text-[11px] outline-none placeholder:font-sans placeholder:text-ink/70"
            />
            <button type="button" onClick={onSaveApi} className="glass press h-10 shrink-0 rounded-full px-4 text-[12px] font-semibold">
              Kaydet
            </button>
          </div>
          {apiInput && (
            <button type="button" onClick={onAutoLive} className="press mt-2 text-[12px] font-semibold" style={{ color: 'var(--signal)' }}>
              Otomatik canlıya dön
            </button>
          )}
          <p className="mt-2 text-[11px] text-ink/80">
            Gelişmiş: kendi sunucun için örn. http://192.168.1.20:8787/api
          </p>
        </div>

        {/* Hakkında */}
        <div className="ios-group p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span
                className="flex size-10 items-center justify-center rounded-[14px]"
                style={{ background: 'color-mix(in srgb, var(--signal) 16%, transparent)', color: 'var(--signal)' }}
              >
                <Radar className="size-5" />
              </span>
              <div>
                <p className="text-[14px] font-semibold">Fırsat Radarı</p>
                <p className="text-[11px] text-ink">Sürüm {version}{hasNativeBridge() ? ' · Android' : ' · Web'}</p>
              </div>
            </div>
            <ChevronRight className="size-4 text-ink" />
          </div>
          <p className="mt-3 border-t border-border pt-3 text-[11px] leading-relaxed text-ink/85">
            Trendyol, Hepsiburada, Amazon TR ve N11 fiyatları taranır; geçmiş grafiği her taramada gerçek kayıtlarla
            büyür. “Gerçek fırsat” kararı fiyat geçmişine ve akakce.com karşılaştırmasına dayanır.
          </p>
        </div>
      </div>
    </main>
  )
}
