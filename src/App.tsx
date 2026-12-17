import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  ArrowUpRight,
  ChartLine,
  Clock,
  History,
  Radar,
  Radio,
  RefreshCw,
  Database,
  Search,
  Settings,
  ShieldAlert,
  ShieldQuestion,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react'
import {
  MARKETPLACES,
  categoryLabel,
  timeAgo,
  type Deal,
  type MarketplaceId,
  type Verdict,
} from '@/data/types'
import { getApiBase, setApiBase } from '@/data/api'
import { REFRESH_OPTIONS, getRefreshMinutes, setRefreshMinutes } from '@/data/prefs'
import { useDealRadar } from '@/hooks/useDealRadar'
import { FlashDeal } from '@/components/FlashDeal'
import { DealCard } from '@/components/DealCard'
import { ProductDetail } from '@/components/ProductDetail'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

type VerdictFilter = 'all' | Verdict
type MarketFilter = 'all' | MarketplaceId
type SortKey = 'new' | 'discount' | 'price'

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
    refresh,
    triggerScan,
  } = useDealRadar()
  // embedded: internet/veri yokken APK'ya gömülü veri gösteriliyor (fallback)
  const embedded = Boolean(status.standalone || status.fallback)
  // autoLive: APK'nın varsayılanı — GitHub Actions'ın yayınladığı canlı veri otomatik çekilir
  const autoLive = mode === 'remote' && !embedded
  // Tarama işini uygulama değil uzak yayıncı yapıyorsa buton yalnızca veriyi tazeler
  const passiveRefresh = embedded || autoLive

  const [now, setNow] = useState(() => Date.now())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all')
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [sort, setSort] = useState<SortKey>('new')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(48)
  const [showSettings, setShowSettings] = useState(false)
  const [apiInput, setApiInput] = useState(() => getApiBase())
  const [refreshMin, setRefreshMinState] = useState(() => getRefreshMinutes())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])

  // Filtreler değişince listeyi baştan göster
  useEffect(() => {
    setVisibleCount(48)
  }, [query, verdictFilter, marketFilter, categoryFilter, sort])

  const stats = useMemo(() => {
    const real = products.filter((p) => p.verdict === 'real').length
    const suspicious = products.filter((p) => p.verdict === 'suspicious').length
    const unverified = products.filter((p) => p.verdict === 'unverified').length
    const realDiscounts = products.filter((p) => p.verdict === 'real').map((p) => p.discountPct)
    const bestDiscount = realDiscounts.length ? Math.max(...realDiscounts) : 0
    return { real, suspicious, unverified, bestDiscount }
  }, [products])

  // Kategoriler veriden türetilir (sınırsız): sunucu yeni kategori eklerse otomatik görünür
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

  const hasFilters =
    verdictFilter !== 'all' || marketFilter !== 'all' || categoryFilter !== 'all' || query.trim() !== ''
  const clock = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now)

  // Tarama süresi saniye cinsinden gösterilir (tarama sırasında bar/ilerleme gösterilmez)
  const scanSec =
    status.lastScanDurationMs > 0
      ? (status.lastScanDurationMs / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
      : null
  const scanInfo = status.lastScanAt
    ? `Son tarama ${timeAgo(status.lastScanAt, now)}${scanSec ? ` · ${scanSec} sn sürdü` : ''}`
    : null

  return (
    <div className="relative min-h-svh">
      {/* Flash bildirim katmanı */}
      <AnimatePresence>
        {active && activeProduct && (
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

      {/* Üst bar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="relative flex size-9 items-center justify-center rounded-xl border border-signal/30 bg-signal/10 text-signal">
              <Radar className="size-5" />
              <span className="radar-ping absolute right-1.5 top-1.5 size-1.5 rounded-full bg-signal text-signal" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold leading-none tracking-tight">
                Fırsat Radarı
              </span>
              <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-ink">
                fiyat geçmişi radarı
              </span>
            </span>
          </button>

          <nav className="ml-6 hidden items-center gap-1 text-sm md:flex">
            <a
              href="#son-indirimler"
              onClick={() => setSelectedId(null)}
              className="rounded-lg px-3 py-1.5 text-ink transition-colors hover:bg-white/5 hover:text-foreground"
            >
              Son indirimler
            </a>
            <a
              href="#nasil-calisir"
              className="rounded-lg px-3 py-1.5 text-ink transition-colors hover:bg-white/5 hover:text-foreground"
            >
              Nasıl çalışır?
            </a>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span
              className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-ink lg:inline-flex"
              title={scanInfo ? `${scanInfo} · aralık ${refreshMin} dk` : undefined}
            >
              {embedded ? (
                <Database className="size-3.5 text-signal" />
              ) : (
                <Radio className={cn('size-3.5', connected ? 'text-signal' : 'text-ink')} />
              )}
              <span className="relative flex size-1.5">
                {connected && (
                  <span className="radar-ping absolute inline-flex size-1.5 rounded-full text-signal" />
                )}
                <span
                  className={cn(
                    'relative inline-flex size-1.5 rounded-full',
                    connected ? 'bg-signal' : 'bg-ink',
                  )}
                />
              </span>
              {embedded ? 'Gömülü veri' : autoLive ? 'Otomatik canlı' : connected ? 'Canlı tarama' : 'Bağlanıyor…'}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!connected}
              onClick={() => void triggerScan()}
              className="h-8 gap-1.5 border-white/10 bg-white/[0.03] text-xs text-foreground hover:bg-white/[0.07]"
            >
              <RefreshCw className="size-3.5 text-signal" />
              <span className="hidden sm:inline">{passiveRefresh ? 'Yenile' : 'Şimdi tara'}</span>
              <span className="sm:hidden">{passiveRefresh ? 'Yenile' : 'Tara'}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ayarlar"
              onClick={() => {
                setApiInput(getApiBase())
                setRefreshMinState(getRefreshMinutes())
                setShowSettings(true)
              }}
              className="size-8 text-ink hover:bg-white/[0.06] hover:text-foreground"
            >
              <Settings className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Sunucu adresi ayarı (APK / uzak sunucu için) */}
      {showSettings && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Sunucu ayarları"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0f1318] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-base font-semibold">
                <Settings className="size-4 text-signal" /> Ayarlar
              </h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setShowSettings(false)}
                className="flex size-8 items-center justify-center rounded-lg text-ink hover:bg-white/5 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink">
              {embedded ? (
                <>
                  Şu an <strong className="text-foreground/85">gömülü veri</strong> gösteriliyor (internet yok).
                  Bağlantı gelince uygulama kendiliğinden otomatik canlı moda döner. Ürünler ve fiyat geçmişi
                  APK'nın içindeki son taramadan gelir; mağaza bağlantıları internetle açılır.
                </>
              ) : autoLive ? (
                <>
                  Uygulama <strong className="text-foreground/85">otomatik canlı modda</strong>: hiçbir ayar
                  yapmana gerek yok. Tarama GitHub'da otomatik yapılır ve sonuçlar buraya yayınlanır; yeni
                  düşüşler flash bildirim olarak belirir. İnternet yoksa gömülü veriye düşer.
                </>
              ) : (
                <>
                  Canlı tarama sunucusuna bağlısın. Sunucu adresini değiştirebilir veya alanı boşaltıp
                  otomatik canlı moda dönebilirsin.
                </>
              )}
            </p>

            {/* Tarama / yenileme aralığı */}
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-black/20 p-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink">Otomatik tarama aralığı</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {REFRESH_OPTIONS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setRefreshMinState(min)}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                      refreshMin === min
                        ? 'border-signal/50 bg-signal/15 text-signal'
                        : 'border-white/[0.08] bg-white/[0.02] text-ink hover:text-foreground',
                    )}
                  >
                    {min} dk
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink">
                Uygulama yeni fiyatları ve düşüşleri bu aralıkla kontrol eder; en son taramanın kaç saniye
                sürdüğü listede görünür. Sunucu tarafı 5 dakikada bir çalışır.
              </p>
            </div>

            <p className="mt-4 text-[11px] text-ink/80">
              Gelişmiş — kendi sunucun (isteğe bağlı): <code className="rounded bg-black/40 px-1">http://192.168.1.20:8787/api</code>{' '}
              · boş bırakırsan otomatik canlı mod kullanılır.
            </p>
            <Input
              value={apiInput}
              onChange={(e) => setApiInput(e.target.value)}
              placeholder="Boş = otomatik canlı mod"
              aria-label="API adresi"
              className="mt-2 h-10 border-white/10 bg-black/30 font-mono text-xs"
            />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setApiInput(getApiBase())
                  setRefreshMinState(getRefreshMinutes())
                  setShowSettings(false)
                }}
              >
                Vazgeç
              </Button>
              {getApiBase() && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRefreshMinutes(refreshMin)
                    setApiBase('')
                    setApiInput('')
                    setShowSettings(false)
                  }}
                  className="border-white/10 bg-transparent"
                >
                  Otomatik canlıya dön
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => {
                  setRefreshMinutes(refreshMin)
                  setApiBase(apiInput)
                  setShowSettings(false)
                }}
                className="bg-signal text-primary-foreground hover:bg-signal/90"
              >
                {apiInput.trim() ? 'Kaydet ve bağlan' : 'Kaydet'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedProduct ? (
        <main className="pt-6">
          <ProductDetail product={selectedProduct} onBack={() => setSelectedId(null)} />
        </main>
      ) : (
        <main>
          {/* Hero */}
          <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
            <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink">
                  <span className="size-1.5 rounded-full bg-signal" />
                  {embedded
                    ? 'Gömülü veri · anlık fiyat düşüşü radarı'
                    : autoLive
                      ? 'Otomatik canlı · anlık fiyat düşüşü radarı'
                      : 'Anlık fiyat düşüşü radarı'}
                </p>
                <h1 className="mt-5 break-words text-balance text-[30px] font-semibold leading-[1.06] tracking-[-0.03em] sm:text-5xl lg:text-[56px]">
                  İndirim mi, şişirme mi?
                  <span className="block text-ink/85">Fiyat geçmişi karar verir.</span>
                </h1>
                <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink">
                  Trendyol, Hepsiburada, Amazon TR ve N11'deki gerçek ürünler taranır. Düşüş yakalandığında
                  ekranda bir anlık bildirim belirir; kaçsa bile her fırsat aşağıda kalır. Ürüne tıklayınca
                  eski fiyatını tarih tarih görür, tek tıkla tam o ürünün mağaza sayfasına gidersin.
                </p>
                <div className="mt-5 flex flex-wrap gap-2 text-[11px] text-ink">
                  {categories.slice(0, 10).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat === categoryFilter ? 'all' : cat)}
                      className={cn(
                        'rounded-full border px-2.5 py-1 transition-colors',
                        categoryFilter === cat
                          ? 'border-signal/50 bg-signal/15 text-signal'
                          : 'border-white/[0.07] bg-white/[0.02] hover:text-foreground',
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                  {categories.length > 10 && (
                    <span className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      +{categories.length - 10} kategori
                    </span>
                  )}
                  <span className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1 text-ink/70">
                    {status.queries.length} arama · {categories.length} kategori
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4">
                <StatTile
                  icon={<Zap className="size-4 text-signal" />}
                  value={String(stats.real)}
                  label="gerçek fırsat"
                  hint="90 gün dibinde"
                />
                <StatTile
                  icon={<ShieldAlert className="size-4 text-warn" />}
                  value={String(stats.suspicious)}
                  label="şüpheli indirim"
                  hint="şişirme veya başka yerde daha ucuz"
                />
                <StatTile
                  icon={<ShieldQuestion className="size-4 text-[#7fb8ff]" />}
                  value={String(stats.unverified)}
                  label="doğrulanmadı"
                  hint="ikinci tarama bekleniyor"
                />
                <StatTile
                  icon={<TrendingDown className="size-4 text-signal" />}
                  value={`%${stats.bestDiscount}`}
                  label="en iyi indirim"
                  hint="gerçek fırsatlarda"
                />
              </div>
            </div>
          </section>

          {/* Son İndirimler */}
          <section id="son-indirimler" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pb-14 sm:px-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
                  <History className="size-5 text-signal" /> Son indirimler
                </h2>
                <p className="mt-1 text-sm text-ink">
                  {filtered.length} fırsat · {products.length} ürün
                  {embedded ? ' · gömülü veri' : autoLive ? ' · otomatik canlı' : ''}
                  {scanInfo ? ` · ${scanInfo}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-ink">
                <Clock className="size-3.5" />
                <span className="font-mono">{clock}</span>
              </div>
            </div>

            {/* Canlı sunucuya ulaşılamadığında gömülü veri uyarısı */}
            {status.fallback && (
              <div className="mb-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-warn/30 bg-warn/[0.06] p-4 sm:flex-row sm:items-center">
                <div className="text-sm">
                  <p className="font-medium text-warn">
                    {mode === 'remote'
                      ? 'İnternet yok — gömülü veri gösteriliyor'
                      : 'Canlı sunucuya ulaşılamıyor — gömülü veri gösteriliyor'}
                  </p>
                  <p className="mt-0.5 text-xs text-ink">
                    {mode === 'remote'
                      ? 'İnternet bağlantısı gelince uygulama kendiliğinden otomatik canlı veriye döner ve yeni düşüşlerde bildirim gösterir.'
                      : 'Bağlantı geri geldiğinde (aynı Wi-Fi / sunucu açıkken) uygulama otomatik olarak canlı moda geçer.'}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void refresh()} className="gap-1.5 border-white/10 bg-transparent">
                  <RefreshCw className="size-3.5" /> Yeniden dene
                </Button>
              </div>
            )}

            {/* Tarama durumu / hata */}
            {loadError && !snapshot && (
              <div className="mb-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-hot/30 bg-hot/[0.06] p-4 sm:flex-row sm:items-center">
                <div className="text-sm">
                  <p className="font-medium text-hot">
                    {embedded ? 'Gömülü veri yüklenemedi' : 'Tarama sunucusuna bağlanılamadı'}
                  </p>
                  <p className="mt-0.5 text-xs text-ink">
                    {embedded ? (
                      'Uygulama verisi okunamadı. Uygulamayı yeniden başlatmayı veya yeniden yüklemeyi dene.'
                    ) : (
                      <>
                        API çalışmıyor olabilir. Terminalde <code className="rounded bg-black/40 px-1">npm run server</code>{' '}
                        komutunu başlat ya da ayarlardan bağımsız moda dön.
                      </>
                    )}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void refresh()} className="gap-1.5 border-white/10 bg-transparent">
                  <RefreshCw className="size-3.5" /> Tekrar dene
                </Button>
              </div>
            )}

            {/* İskelet yükleme */}
            {!snapshot && !loadError && (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[380px] animate-pulse rounded-2xl border border-white/[0.06] bg-card/60" />
                ))}
              </div>
            )}

            {snapshot && (
              <>
                {/* Filtre çubuğu */}
                <div className="mb-6 flex min-w-0 flex-col gap-3 rounded-2xl border border-white/[0.07] bg-card/70 p-3 sm:p-4 lg:flex-row lg:items-center">
                  <div className="relative min-w-0 flex-1 lg:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ürün, marka veya kategori ara…"
                      aria-label="Fırsat ara"
                      className="h-10 border-white/[0.08] bg-black/25 pl-9 text-sm placeholder:text-ink/70 focus-visible:border-signal/50 focus-visible:ring-signal/20 sm:h-9"
                    />
                  </div>

                  <div className="flex max-w-full items-center gap-1 self-start overflow-x-auto rounded-xl border border-white/[0.08] bg-black/25 p-1 lg:self-auto" role="tablist" aria-label="Karar filtresi">
                    {(
                      [
                        { key: 'all', label: 'Tümü' },
                        { key: 'real', label: 'Gerçek fırsat' },
                        { key: 'suspicious', label: 'Şüpheli' },
                        { key: 'unverified', label: 'Doğrulanmadı' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        role="tab"
                        aria-selected={verdictFilter === item.key}
                        onClick={() => setVerdictFilter(item.key)}
                        className={cn(
                          'shrink-0 whitespace-nowrap rounded-lg px-2.5 py-2 text-[11px] font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-xs',
                          verdictFilter === item.key
                            ? item.key === 'suspicious'
                              ? 'bg-warn/15 text-warn'
                              : item.key === 'unverified'
                                ? 'bg-[#7fb8ff]/15 text-[#7fb8ff]'
                                : 'bg-signal/15 text-signal'
                            : 'text-ink hover:text-foreground',
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid min-w-0 grid-cols-2 items-center gap-2 lg:flex lg:flex-1 lg:flex-wrap lg:justify-end">
                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                      <SelectTrigger
                        aria-label="Kategori"
                        className="col-span-2 h-10 w-full min-w-0 border-white/[0.08] bg-black/25 text-xs focus-visible:border-signal/50 sm:h-9 lg:col-span-1 lg:w-[170px]"
                      >
                        <SelectValue placeholder="Kategori" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tüm kategoriler</SelectItem>
                        {categories.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={marketFilter} onValueChange={(v) => setMarketFilter(v as MarketFilter)}>
                      <SelectTrigger
                        aria-label="Pazar yeri"
                        className="h-10 w-full min-w-0 border-white/[0.08] bg-black/25 text-xs focus-visible:border-signal/50 sm:h-9 lg:w-[148px]"
                      >
                        <SelectValue placeholder="Pazar yeri" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tüm pazar yerleri</SelectItem>
                        {Object.values(MARKETPLACES).map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                      <SelectTrigger
                        aria-label="Sıralama"
                        className="h-10 w-full min-w-0 border-white/[0.08] bg-black/25 text-xs focus-visible:border-signal/50 sm:h-9 lg:w-[150px]"
                      >
                        <SlidersHorizontal className="size-3.5 text-ink" />
                        <SelectValue placeholder="Sırala" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new">En yeni</SelectItem>
                        <SelectItem value="discount">En yüksek indirim</SelectItem>
                        <SelectItem value="price">En düşük fiyat</SelectItem>
                      </SelectContent>
                    </Select>

                    {hasFilters && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={clearFilters}
                        className="col-span-2 h-9 gap-1.5 px-2.5 text-xs text-ink hover:bg-white/5 hover:text-foreground lg:col-span-1"
                      >
                        <X className="size-3.5" /> Temizle
                      </Button>
                    )}
                  </div>
                </div>

                {filtered.length > 0 ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {visibleDeals.map((deal) => {
                        const product = productMap.get(deal.productId)
                        if (!product) return null
                        return (
                          <DealCard key={deal.id} deal={deal} product={product} now={now} onOpen={openProduct} />
                        )
                      })}
                    </div>
                    {visibleDeals.length < filtered.length && (
                      <div className="mt-7 flex justify-center">
                        <Button
                          variant="outline"
                          onClick={() => setVisibleCount((c) => c + 48)}
                          className="gap-1.5 border-white/10 bg-white/[0.03]"
                        >
                          Daha fazla göster · {filtered.length - visibleDeals.length} ürün kaldı
                        </Button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-card/50 px-6 py-16 text-center">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-white/[0.04] text-ink">
                      <Search className="size-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold">Bu filtrelerle fırsat bulunamadı</h3>
                    <p className="mt-1 max-w-sm text-sm text-ink">
                      Arama kelimesini kısalt veya pazar yeri / karar filtresini gevşet.
                    </p>
                    <Button variant="outline" size="sm" onClick={clearFilters} className="mt-5 border-white/10 bg-transparent">
                      Filtreleri temizle
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Nasıl çalışır */}
          <section id="nasil-calisir" className="border-t border-white/[0.06] bg-black/15">
            <div className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
              <div className="mb-8 max-w-2xl">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-signal">Radarın mantığı</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Üç adımda gerçek fiyat kararı
                </h2>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <HowCard
                  index="01"
                  icon={<Radar className="size-5" />}
                  title="Gerçekten tara"
                  text="Tarama motoru 4 pazar yerinde 35 arama (10+ kategori) yapar; ürün adı, güncel fiyat, görsel ve ürünün kendi sayfa bağlantısını toplar. Kategori listesi sınırsızdır: sunucuya yeni arama eklemek yeni kategori ekler. Tarama birkaç saniye sürer; sıklığı Ayarlar'dan seçilir."
                />
                <HowCard
                  index="02"
                  icon={<ChartLine className="size-5" />}
                  title="Geçmişe bak"
                  text="Her ürün için fiyat serisi saklanır. Detay ekranında tarih bazlı grafik, dönem dibi, medyan ve son fiyat hareketlerini görürsün. Yeni ürünlerde geçmiş tahminle başlar, her taramada gerçek kayıtlarla dolar."
                />
                <HowCard
                  index="03"
                  icon={<ShieldAlert className="size-5" />}
                  title="Şişirmeyi ayıkla"
                  text="İndirimden hemen önce fiyat yükseltilmişse skor bunu yakalar. Güncel fiyat 90 gün dibindeyse 'gerçek fırsat', üzerindeyse 'şüpheli indirim' damgası alır."
                />
              </div>

              <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.07] bg-card/60 p-5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-signal/10 text-signal">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium">Fiyat düşünce ne oluyor?</p>
                    <p className="mt-0.5 text-xs text-ink">
                      Tarama sırasında bir ürünün fiyatı önceki kayda göre düşerse ekranda anlık bildirim
                      belirir (üzerine gelince durur). Bildirim kaçsa bile fırsat "Son indirimler" listesinde
                      kalır.
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" className="shrink-0 gap-1.5 border-white/10 bg-transparent">
                  <a href="#son-indirimler">
                    Listeye dön <ArrowUpRight className="size-4" />
                  </a>
                </Button>
              </div>
            </div>
          </section>

          <footer className="border-t border-white/[0.06]">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-ink sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="inline-flex items-center gap-2">
                <Radar className="size-4 text-signal" />
                <span className="font-medium text-foreground/80">Fırsat Radarı</span> · otomatik canlı veri
              </p>
              <p className="max-w-xl leading-relaxed">
                Ürün adları, fiyatlar, görseller ve bağlantılar Trendyol, Hepsiburada, Amazon TR ve N11 arama
                sayfalarından taranır; fiyat değişebilir. Geçmiş grafiğindeki noktalar her taramada birikir,
                yeni görülen ürünlerde ilk seri tahminidir. Bağlantılar satış ortaklığı içermez.
              </p>
            </div>
          </footer>
        </main>
      )}
    </div>
  )
}

function StatTile({
  icon,
  value,
  label,
  hint,
}: {
  icon: React.ReactNode
  value: string
  label: string
  hint: string
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-card/70 p-3.5 sm:p-4">
      <div className="flex items-center justify-between">
        <span className="flex size-8 items-center justify-center rounded-lg bg-white/[0.04]">{icon}</span>
      </div>
      <p className="mt-3 font-mono text-2xl font-semibold leading-none tracking-tight sm:text-[28px]">{value}</p>
      <p className="mt-1.5 text-[11px] font-medium text-foreground/80">{label}</p>
      <p className="mt-0.5 hidden text-[10px] text-ink sm:block">{hint}</p>
    </div>
  )
}

function HowCard({
  index,
  icon,
  title,
  text,
}: {
  index: string
  icon: React.ReactNode
  title: string
  text: string
}) {
  return (
    <div className="group rounded-2xl border border-white/[0.07] bg-card/70 p-5 transition-colors hover:border-white/15">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-xl bg-signal/10 text-signal">
          {icon}
        </span>
        <span className="font-mono text-xs text-ink/60">{index}</span>
      </div>
      <h3 className="mt-4 text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink">{text}</p>
    </div>
  )
}

export type { Deal }
