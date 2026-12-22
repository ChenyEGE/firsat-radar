import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  Bell,
  BellRing,
  ChevronRight,
  Clock,
  Database,
  Heart,
  Home,
  Info,
  Radar,
  RefreshCw,
  Settings,
  Sparkles,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { formatNumber, productToDeal } from '@/data/types'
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
import { ProductDetail } from '@/components/ProductDetail'
import { DealDetail } from '@/components/DealDetail'
import { DealCard } from '@/components/DealCard'
import { RadarHeader, RadarList, type SortKey as RadarSortKey, type SourceFilter } from '@/screens/RadarScreen'
import { MarketDealCard, fromAkakce, fromEpey, type UnifiedDeal } from '@/components/MarketDealCard'
import { IntroSplash } from '@/components/Intro'
import { Radcik } from '@/components/Radcik'
import { Button, Switch } from '@/components/kit'
import { cn } from '@/lib/utils'

type SortKey = RadarSortKey
type Tab = 'radar' | 'saved' | 'alerts' | 'settings'

const THEME_PREVIEW: Record<ThemeKey, { bg: string; dot: string }> = {
  morning: { bg: 'linear-gradient(160deg,#9c3f1d,#b9502a)', dot: '#ffffff' },
  day: { bg: 'linear-gradient(160deg,#0f3d3e,#134b4b)', dot: '#ffffff' },
  afternoon: { bg: 'linear-gradient(160deg,#6f4608,#8a5a0e)', dot: '#ffffff' },
  evening: { bg: 'linear-gradient(160deg,#33265e,#46337a)', dot: '#ffffff' },
  night: { bg: 'linear-gradient(160deg,#0a2224,#182b30)', dot: '#ffffff' },
}

const TABS: { key: Tab; label: string; short: string; icon: LucideIcon }[] = [
  { key: 'radar', label: 'Fırsatlar', short: 'Fırsatlar', icon: Home },
  { key: 'saved', label: 'Kaydedilenler', short: 'Kaydedilen', icon: Heart },
  { key: 'alerts', label: 'Bildirimler', short: 'Bildirim', icon: Bell },
  { key: 'settings', label: 'Ayarlar', short: 'Ayarlar', icon: Settings },
]

export default function App() {
  const { snapshot, productMap, status, connected, loadError, mode, active, triggerScan } = useDealRadar()
  const { now, dayInfo, theme } = useDayTheme()

  const embedded = Boolean(status.standalone || status.fallback)
  const autoLive = mode === 'remote' && !embedded

  const [prefs, setPrefsState] = useState<Prefs>(() => getPrefs())
  const [tab, setTab] = useState<Tab>('radar')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedDealKey, setSelectedDealKey] = useState<string | null>(null)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  // Çoklu kategori seçimi: boş = tümü
  const [categoryFilter, setCategoryFilter] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>('newDrop')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(24)
  const [gridCols, setGridColsState] = useState<GridCols>(() => getGridCols())
  const [favs, setFavs] = useState<string[]>(() => getFavs())
  const [refreshing, setRefreshing] = useState(false)
  const [perm, setPerm] = useState(() => notificationPermission())
  const [testMsg, setTestMsg] = useState<string | null>(null)
  const [apiInput, setApiInput] = useState(() => getApiBase())
  const [nameInput, setNameInput] = useState(() => getPrefs().name)
  const [appNameInput, setAppNameInput] = useState(() => getPrefs().appName)

  // İlk açılışta web tercihlerini native tarafa (SharedPreferences) kopyala
  useEffect(() => {
    syncNativePrefs(getPrefs())
  }, [])

  const appName = prefs.appName || 'Fırsat Radarı'

  // Sekme başlığı da seçilen uygulama adını izler
  useEffect(() => {
    document.title = `${appName} — Anlık indirimler ve gerçek fiyat geçmişi`
  }, [appName])

  useEffect(() => {
    const onPref = () => {
      const p = getPrefs()
      setPrefsState(p)
      setNameInput(p.name)
      setAppNameInput(p.appName)
    }
    const onFav = () => setFavs(getFavs())
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ productId?: string }>).detail?.productId
      if (!id) return
      setTab('radar')
      // Akakçe/Epey fırsat ürünü ise uygulama içi Fırsat Detayı, pazar yeri ürünü ise Ürün Detayı açılır
      if (id.startsWith('akakce:') || id.startsWith('epey:')) {
        setSelectedDealKey(id)
        setSelectedId(null)
      } else {
        setSelectedId(id)
        setSelectedDealKey(null)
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
  }, [query, sourceFilter, categoryFilter, sort, tab])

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

  const [refreshMsg, setRefreshMsg] = useState<string | null>(null)

  const handleRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    setRefreshMsg(null)
    try {
      const res = (await triggerScan()) as { started?: boolean } | undefined
      if (res && res.started === false) {
        setRefreshMsg('Tarama başlatılamadı — bağlantını kontrol edip biraz sonra tekrar dene.')
        setTimeout(() => setRefreshMsg(null), 6000)
      }
    } finally {
      setRefreshing(false)
      setPerm(notificationPermission())
    }
  }

  // Akakçe + Epey fırsat ürünleri → tek liste ("Tüm fırsatlar")
  const unifiedDeals = useMemo<UnifiedDeal[]>(() => {
    const ak = snapshot?.akakceDeals?.length ? snapshot.akakceDeals : snapshot?.akakceDiscounts || []
    const ep = snapshot?.epeyDeals || []
    // Akakçe ve Epey ürünlerini harmanla (A, E, E, A, E, E…) — ilk ekranda iki kaynak da görünsün
    const akList = ak.map(fromAkakce)
    const epList = ep.map(fromEpey)
    const out: UnifiedDeal[] = []
    let ai = 0
    let ei = 0
    while (ai < akList.length || ei < epList.length) {
      if (ai < akList.length) out.push(akList[ai++])
      for (let k = 0; k < 2 && ei < epList.length; k++) out.push(epList[ei++])
    }
    return out
  }, [snapshot])

  const counts = useMemo(() => {
    let akakce = 0
    let epey = 0
    for (const d of unifiedDeals) {
      if (d.source === 'akakce') akakce++
      else epey++
    }
    return { all: akakce + epey, akakce, epey }
  }, [unifiedDeals])

  // Kategori karoları / çipleri: tüm ana kategoriler (ürün sayısına göre)
  const dealCategories = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of unifiedDeals) m.set(d.category, (m.get(d.category) || 0) + 1)
    return [...m.entries()]
      .filter(([c, n]) => c !== 'Diğer' || n > 0)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'tr'))
      .map(([c]) => c)
  }, [unifiedDeals])

  const dealCategoryCounts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const d of unifiedDeals) m[d.category] = (m[d.category] || 0) + 1
    return m
  }, [unifiedDeals])

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    const list = unifiedDeals.filter((d) => {
      if (sourceFilter !== 'all' && d.source !== sourceFilter) return false
      if (categoryFilter.length > 0 && !categoryFilter.includes(d.category)) return false
      if (q) {
        const hay = `${d.name} ${d.brand} ${d.subCategory} ${d.category} ${d.source === 'akakce' ? 'akakce akakçe' : 'epey'}`.toLocaleLowerCase('tr-TR')
        if (!hay.includes(q)) return false
      }
      return true
    })
    const arr = [...list]
    const dropTl = (d: UnifiedDeal) => Math.max(0, (d.insight?.peak30 ?? d.price ?? 0) - (d.price ?? 0))
    if (sort === 'price') arr.sort((x, y) => (x.price ?? Number.MAX_SAFE_INTEGER) - (y.price ?? Number.MAX_SAFE_INTEGER))
    else if (sort === 'discount') arr.sort((x, y) => y.dropRatio - x.dropRatio)
    else if (sort === 'dropAmount') arr.sort((x, y) => dropTl(y) - dropTl(x))
    else if (sort === 'real')
      arr.sort((x, y) => {
        const rank = (d: UnifiedDeal) => (d.insight?.verdict === 'real' ? 2 : d.insight?.verdict === 'unverified' ? 1 : 0)
        return rank(y) - rank(x) || y.dropRatio - x.dropRatio
      })
    else
      arr.sort((x, y) => {
        // En yeni düşenler: son düşüş zamanı → eklenme zamanı → indirim oranı
        const t = (b: UnifiedDeal, a: UnifiedDeal) => (b.insight?.droppedAt || 0) - (a.insight?.droppedAt || 0)
        const dt = (y.insight?.droppedAt || 0) - (x.insight?.droppedAt || 0)
        if (dt !== 0) return dt
        const lt = (y.listedAt || 0) - (x.listedAt || 0)
        if (lt !== 0) return lt
        void t
        return y.dropRatio - x.dropRatio
      })
    return arr
  }, [unifiedDeals, sourceFilter, categoryFilter, query, sort])

  const visibleDeals = useMemo(() => filteredDeals.slice(0, visibleCount), [filteredDeals, visibleCount])

  const dealByKey = useMemo(() => new Map(unifiedDeals.map((d) => [d.key, d])), [unifiedDeals])
  const savedDeals = useMemo(() => favs.map((id) => dealByKey.get(id)).filter((d): d is UnifiedDeal => Boolean(d)), [favs, dealByKey])
  // Pazar yeri ürünlerinden kaydedilenler (bildirim/ürün detayı üzerinden) ayrıca gösterilir
  const savedMarketDeals = useMemo(
    () =>
      favs
        .map((id) => productMap.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((product) => ({ deal: productToDeal(product), product })),
    [favs, productMap],
  )
  const savedMap = useMemo(() => new Set(favs), [favs])

  const activeProduct = active ? productMap.get(active.productId) : undefined
  const selectedProduct = selectedId ? productMap.get(selectedId) : undefined
  const selectedDeal = selectedDealKey ? dealByKey.get(selectedDealKey) : undefined

  const openProduct = (productId: string) => {
    setSelectedDealKey(null)
    setSelectedId(productId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openDeal = (key: string) => {
    setSelectedId(null)
    setSelectedDealKey(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const relatedDeals = useMemo(() => {
    if (!selectedDeal) return []
    return unifiedDeals.filter((d) => d.key !== selectedDeal.key && d.category === selectedDeal.category).slice(0, 4)
  }, [selectedDeal, unifiedDeals])

  const clearFilters = () => {
    setSourceFilter('all')
    setCategoryFilter([])
    setQuery('')
    setSort('newDrop')
  }

  const toggleCategory = (cat: string) => {
    if (cat === 'all') {
      setCategoryFilter([])
      return
    }
    setCategoryFilter((cur) => (cur.includes(cat) ? cur.filter((c) => c !== cat) : [...cur, cat]))
  }

  const changeTab = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  // Donanım/yazılım geri tuşu: detay → ana sayfa, sekme → Fırsatlar, ana sayfada → çıkış onayı
  useEffect(() => {
    const w = window as unknown as { firsatHandleBack?: () => string }
    w.firsatHandleBack = () => {
      if (selectedDealKey) {
        setSelectedDealKey(null)
        window.scrollTo({ top: 0 })
        return 'handled'
      }
      if (selectedId) {
        setSelectedId(null)
        window.scrollTo({ top: 0 })
        return 'handled'
      }
      if (tab !== 'radar') {
        setTab('radar')
        window.scrollTo({ top: 0 })
        return 'handled'
      }
      return 'exit'
    }
    return () => {
      delete w.firsatHandleBack
    }
  }, [selectedId, selectedDealKey, tab])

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
    <button type="button" onClick={() => changeTab('radar')} className="press ds-focus ds-hit inline-flex min-h-11 min-w-0 items-center gap-2" aria-label={`${appName} ana sayfa`}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-white text-coral shadow-[0_8px_18px_-8px_rgba(0,0,0,0.45)]">
        <Radar className="size-[22px]" strokeWidth={2.4} />
      </span>
      <span className="truncate text-[21px] font-extrabold leading-none tracking-[-0.045em] text-white lg:text-[24px]">{appName}</span>
    </button>
  )

  // Üst bant (başlık) sabit yükseklikte: içerik banttan taşmaz, alt kısım kağıt zemin üzerinde kalır
  const radarProps = {
    snapshot,
    status,
    mode,
    loadError,
    dateLine,
    dayInfo,
    userName,
    initial,
    countLabel: `${formatNumber(counts.all)} fırsat ürünü${counts.all ? ` · Akakçe ${formatNumber(counts.akakce)} · Epey ${formatNumber(counts.epey)}` : ''}`,
    refreshing,
    autoLive,
    refreshMsg,
    onRefresh: () => void handleRefresh(),
    query,
    onQueryChange: setQuery,
    categoryFilter,
    onCategoryChange: toggleCategory,
    categories: dealCategories,
    categoryCounts: dealCategoryCounts,
    sourceFilter,
    onSourceChange: setSourceFilter,
    counts,
    gridCols,
    onCycleGrid: () => {
      const next: GridCols = gridCols === 1 ? 2 : gridCols === 2 ? 4 : 1
      setGridCols(next)
      setGridColsState(next)
    },
    sort,
    onSortChange: setSort,
    hasActiveFilters: Boolean(query || sourceFilter !== 'all' || categoryFilter.length > 0 || sort !== 'newDrop'),
    onClearFilters: clearFilters,
    visibleDeals,
    filteredCount: filteredDeals.length,
    savedMap,
    onToggleFav: toggleFav,
    onOpenDeal: openDeal,
    onLoadMore: () => setVisibleCount((c) => c + 24),
    onOpenSettings: () => changeTab('settings'),
  }

  const skyHeight = tab === 'radar' ? 'h-[316px] max-lg:landscape:h-[248px] lg:h-[368px]' : 'h-[172px] max-lg:landscape:h-[140px] lg:h-[190px]'

  return (
    <div className="relative min-h-svh">
      <IntroSplash appName={appName} />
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
      ) : selectedDeal ? (
        <DealDetail
          deal={selectedDeal}
          saved={savedMap.has(selectedDeal.key)}
          onToggleSave={toggleFav}
          onBack={() => {
            setSelectedDealKey(null)
            window.scrollTo({ top: 0 })
          }}
          related={relatedDeals}
          onOpenRelated={openDeal}
        />
      ) : (
        <>
          {/* Gökyüzü */}
          <div className={cn('sky', skyHeight)} aria-hidden />

          <div className="relative z-10">
            {/* Üst gezinme */}
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 lg:px-6 lg:pt-5">
              {brand}
              <nav className="sky-glass hidden items-center gap-0.5 rounded-full p-1 lg:flex" aria-label="Ana gezinme">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => changeTab(t.key)}
                    aria-current={tab === t.key ? 'page' : undefined}
                    className={cn(
                      'press rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold leading-none transition-colors',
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
                  className="press ds-focus ds-hit inline-flex size-10 items-center justify-center gap-1.5 rounded-full bg-coral text-[12.5px] font-bold text-coral-foreground shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)] disabled:opacity-70 lg:h-10 lg:w-auto lg:pl-4 lg:pr-3"
                >
                  <RefreshCw className={cn('size-[15px]', refreshing && 'animate-spin')} strokeWidth={2.4} />
                  <span className="hidden lg:inline">{refreshing ? 'Taranıyor…' : 'Yenile'}</span>
                </button>
              </div>
            </div>

            {tab === 'radar' && (
              <div className={cn('relative', skyHeight)}>
                <RadarHeader {...radarProps} />
              </div>
            )}

            {/* Bant bitti: içerik kağıt zemin üzerinde */}
            <div className={cn('animate-screen-in relative', tab === 'radar' && '-mt-6')}>
              {tab === 'radar' && <RadarList {...radarProps} />}
            </div>

            {tab === 'saved' && (
              <main className="animate-screen-in mx-auto w-full max-w-6xl px-4 pb-32 pt-1 lg:px-6 lg:pb-16 lg:pt-2">
                <SkyTitle title="Kaydedilenler" subtitle="Beğendiğin fırsat ürünlerini kalp ile sakla, fiyatı düşünce burada bul." />
                {savedDeals.length + savedMarketDeals.length > 0 ? (
                  <>
                    {savedDeals.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-4">
                        {savedDeals.map((deal) => (
                          <MarketDealCard key={deal.key} deal={deal} saved onToggleSave={toggleFav} onOpen={openDeal} />
                        ))}
                      </div>
                    )}
                    {savedMarketDeals.length > 0 && (
                      <div className="mt-5">
                        {savedDeals.length > 0 && <h3 className="mb-3 text-[15px] font-bold tracking-[-0.02em]">Pazar yerlerinden kaydedilenler</h3>}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-3">
                          {savedMarketDeals.map(({ deal, product }) => (
                            <DealCard key={deal.id} deal={deal} product={product} now={now.getTime()} onOpen={openProduct} saved onToggleSave={toggleFav} />
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="ios-card animate-rise mt-4 flex flex-col items-center rounded-[24px] px-6 pb-8 pt-6 text-center">
                    <div className="relative flex items-end gap-2">
                      <span className="mb-3 inline-block rounded-[16px] rounded-br-[4px] border border-border bg-surface px-3.5 py-2.5 text-left text-[12.5px] font-semibold leading-snug text-foreground">
                        Kaydettiğin bir şey yok — kartlardaki <span className="text-coral">kalbe</span> dokun, ben tutayım!
                      </span>
                      <Radcik pose="happy" size={82} className="shrink-0" />
                    </div>
                    <h3 className="mt-4 text-[17px] font-bold tracking-[-0.02em]">Henüz kaydettiğin bir şey yok</h3>
                    <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink">Beğendiğin fırsat ürünlerini kalp ile sakla; fiyatı düşünce burada bulursun.</p>
                    <Button size="sm" className="mt-4" trailing={<ArrowRight className="size-3.5" strokeWidth={2.5} />} onClick={() => changeTab('radar')}>
                      Fırsatlara göz at
                    </Button>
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
                appNameInput={appNameInput}
                setAppNameInput={setAppNameInput}
                onSaveAppName={() => updatePrefs({ appName: appNameInput.trim() || 'Fırsat Radarı' })}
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
          <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(12px,var(--safe-bottom))] lg:hidden" aria-label="Alt gezinme">
            <div className="glass-strong pointer-events-auto flex items-center gap-0 rounded-full px-1.5 py-1.5">
              <DockItem icon={Home} label="Fırsatlar" active={tab === 'radar'} onClick={() => changeTab('radar')} />
              <DockItem icon={Heart} label="Kaydedilen" active={tab === 'saved'} onClick={() => changeTab('saved')} badge={favs.length || undefined} />
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Yenile ve tara"
                className="press ds-focus mx-1 -mt-6 flex size-[54px] shrink-0 items-center justify-center rounded-full bg-coral text-coral-foreground shadow-[0_12px_24px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)] ring-4 ring-[color:var(--glass-strong)] disabled:opacity-80"
              >
                <RefreshCw className={cn('size-[23px]', refreshing && 'animate-spin')} strokeWidth={2.5} />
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
        'press ds-focus relative flex min-h-12 w-[62px] flex-col items-center justify-center gap-1 rounded-full py-1 text-[10.5px] font-bold leading-none transition-colors',
        active ? 'text-coral' : 'text-ink',
      )}
    >
      <span className="relative">
        <Icon className="size-[23px]" strokeWidth={active ? 2.5 : 2.1} fill={active && Icon === Heart ? 'currentColor' : 'none'} />
        {badge ? (
          <span className="absolute -right-2 -top-1.5 min-w-[14px] rounded-full bg-coral px-1 py-0.5 text-center text-[8px] font-bold leading-none text-white">{badge}</span>
        ) : null}
      </span>
      {label}
    </button>
  )
}

function SkyTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="pt-1">
      <h1 className="text-[25px] font-bold leading-[1.04] tracking-[-0.04em] lg:text-[34px]" style={{ color: 'var(--on-sky)' }}>
        {title}
      </h1>
      <p className="mt-1 max-w-xl text-[11.5px] font-medium lg:text-[12.5px]" style={{ color: 'var(--on-sky-soft)' }}>
        {subtitle}
      </p>
    </header>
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
    <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-2 lg:px-6 lg:pb-16 lg:pt-4">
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
            <Switch checked={n.enabled} onChange={(v) => onChange({ enabled: v })} label="Arka plan bildirimleri" />
          </SettingRow>
          <p className="border-t border-border pt-3 text-[12px] leading-relaxed text-ink">
            Akakçe ve Epey fırsat ürünleri GitHub'da ~2 dakikada bir tazelenir. Telefon arka planda {prefs.refreshMin} dakika
            aralıkla kontrol eder; aşağıdaki eşikleri geçen <strong className="font-semibold text-foreground">yeni</strong> fiyat
            düşüşleri için bildirim gönderir. Aynı düşüş için tekrar bildirim atılmaz. İlk kurulumda geçmiş düşüşler bildirilmez.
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
              <Switch checked={n.onlyReal} onChange={(v) => onChange({ onlyReal: v })} label="Sadece gerçek fırsatlar" />
            </SettingRow>
            <div className="border-t border-border">
              <SettingRow icon={<BellRing className="size-5" />} title="Özel bildirim sesi" subtitle="Fırsat Radarı’na özel iki tonlu “Fırsat” sesi çalar">
                <Switch checked={n.sound} onChange={(v) => onChange({ sound: v })} label="Özel bildirim sesi" />
              </SettingRow>
            </div>
            <div className="border-t border-border">
              <SettingRow icon={<Sparkles className="size-5" />} title="Ada bildirimi" subtitle="Yeni düşüş anında ekranın üstünde Dynamic Island tarzı siyah hap">
                <Switch checked={n.island} onChange={(v) => onChange({ island: v })} label="Ada bildirimi" />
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
                ? 'Akakçe/Epey’de yeni bir fiyat düşüşü gibi telefon bildirimini ve sesini hemen dene.'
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
  appNameInput,
  setAppNameInput,
  onSaveAppName,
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
  appNameInput: string
  setAppNameInput: (v: string) => void
  onSaveAppName: () => void
  onRefreshChange: (min: number) => void
  onThemeChange: (mode: 'auto' | ThemeKey) => void
  onSaveName: () => void
  onSaveApi: () => void
  onAutoLive: () => void
}) {
  const version = nativeVersion() || '1.1.0'
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-2 lg:px-6 lg:pb-16 lg:pt-4">
      <SkyTitle title="Ayarlar" subtitle="Sana göre kişiselleştir." />
      <div className="mt-5 space-y-4">
        {/* Uygulama adı */}
        <div className="ios-card rounded-[26px] p-4">
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink">Uygulama adı</p>
          <p className="mt-2 text-[14px] leading-relaxed text-ink">
            Üst başlıkta ve açılışta görünen ad. İstediğin ismi yazabilirsin.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={appNameInput}
              onChange={(e) => setAppNameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSaveAppName()}
              placeholder="Örn. Fırsat Avcısı"
              aria-label="Uygulama adı"
              maxLength={24}
              className="ios-inset h-12 min-w-0 flex-1 rounded-full px-4 text-[16px] font-semibold outline-none placeholder:text-ink/60 focus:border-coral"
            />
            <button type="button" onClick={onSaveAppName} className="press ds-focus h-12 shrink-0 rounded-full bg-coral px-6 text-[14px] font-bold text-coral-foreground">
              Kaydet
            </button>
          </div>
        </div>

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
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Tema (günün saatine göre)</p>
            <span className="text-[11px] text-ink">Şu an: {dayLabel} · {currentGreeting}</span>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink">
            Otomatik seçildiğinde üst bandın rengi ve selamlama günün saatine göre değişir: sabah kiremit, gündüz koyu yeşil, öğleden sonra kehribar, akşam mor, gece koyu tema.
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
              <span className="flex size-11 items-center justify-center rounded-[15px] bg-card ring-1 ring-border">
                <Radcik size={38} animated={false} pose="happy" />
              </span>
              <div>
                <p className="text-[14.5px] font-bold">Fırsat Radarı</p>
                <p className="text-[11.5px] text-ink">Sürüm {version}{hasNativeBridge() ? ' · Android' : ' · Web'}</p>
              </div>
            </div>
            <ChevronRight className="size-4 text-ink" />
          </div>
          <p className="mt-3 border-t border-border pt-3 text-[11.5px] leading-relaxed text-ink">
            Fırsat ürünleri Akakçe (son yakalanan indirimler, sepette indirimle en ucuz) ve Epey (fırsat ürünler)
            listelerinden ~15 dakikada bir canlı çekilir. Pazar yerleri ayrıca taranır; “Yenile” hemen tazeler.
          </p>
        </div>
      </div>
    </main>
  )
}
