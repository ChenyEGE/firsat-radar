import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellRing,
  ChartLine,
  CircleAlert,
  Clock,
  ExternalLink,
  History,
  Info,
  ShieldAlert,
  ShieldQuestion,
  TrendingDown,
  TrendingUp,
  Zap,
  Tag,
  Globe,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react'
import {
  MARKETPLACES,
  VERDICT_META,
  categoryLabel,
  formatDate,
  formatDateTime,
  formatTL,
  type Product,
} from '@/data/types'
import { getMode } from '@/data/api'
import { PriceHistoryChart } from '@/components/PriceHistoryChart'
import { ProductTile } from '@/components/ProductTile'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ProductDetailProps {
  product: Product
  onBack: () => void
  theme?: string
}

const RANGES = [
  { days: 30 as const, label: '30 gün' },
  { days: 90 as const, label: '90 gün' },
  { days: 180 as const, label: '180 gün' },
]

export function ProductDetail({ product, onBack, theme }: ProductDetailProps) {
  const [range, setRange] = useState<30 | 90 | 180>(90)
  const [alarmOn, setAlarmOn] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [compareError, setCompareError] = useState<string | null>(null)
  // Otomatik canlı modda yenileme butonu yok (veri GitHub Actions tarafından güncellenir)
  const standalone = getMode() === 'remote'
  const compare = product.priceCompare

  const refreshCompare = async () => {
    if (standalone) {
      setCompareError('Bağımsız modda canlı fiyat sorgusu yapılamaz; gömülü veri gösteriliyor.')
      return
    }
    setComparing(true)
    setCompareError(null)
    try {
      const res = await fetch(`/api/compare/${encodeURIComponent(product.id)}`, { method: 'POST' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      window.dispatchEvent(new CustomEvent('firsat:refresh'))
    } catch (err) {
      setCompareError(String((err as Error)?.message || err))
    } finally {
      setComparing(false)
    }
  }
  const market = MARKETPLACES[product.marketplace]
  const category = { name: categoryLabel(product.category) }
  const isReal = product.verdict === 'real'
  const isUnverified = product.verdict === 'unverified'
  const verdictMeta = VERDICT_META[product.verdict]
  const vText = isUnverified ? 'text-[#7fb8ff]' : isReal ? 'text-signal' : 'text-warn'
  const vBorder = isUnverified ? 'border-[#7fb8ff]/25 bg-[#7fb8ff]/[0.045]' : isReal ? 'border-signal/25 bg-signal/[0.045]' : 'border-warn/25 bg-warn/[0.045]'
  const vIconBg = isUnverified ? 'bg-[#7fb8ff]/15 text-[#7fb8ff]' : isReal ? 'bg-signal/15 text-signal' : 'bg-warn/15 text-warn'
  const vBadge = isUnverified ? 'bg-[#7fb8ff] text-black' : isReal ? 'bg-signal text-primary-foreground' : 'bg-warn text-black'
  const vBorderChip = isUnverified ? 'border-[#7fb8ff]/30 bg-black/40 text-[#7fb8ff]' : isReal ? 'border-signal/30 bg-black/40 text-signal' : 'border-warn/30 bg-black/40 text-warn'

  const changes = useMemo(() => {
    const rows: { t: number; price: number; delta: number; pct: number }[] = []
    for (let i = product.history.length - 1; i > 0 && rows.length < 10; i--) {
      const cur = product.history[i]
      const prev = product.history[i - 1]
      if (cur.price !== prev.price) {
        rows.push({
          t: cur.t,
          price: cur.price,
          delta: cur.price - prev.price,
          pct: ((cur.price - prev.price) / prev.price) * 100,
        })
      }
    }
    return rows
  }, [product.history])

  const metrics = useMemo(() => {
    const prices = product.history.map((p) => p.price)
    const last10 = prices.slice(-10)
    const last20BeforeToday = prices.slice(-21, -1)
    return {
      low10: Math.min(...last10),
      recentPeak: Math.max(...last20BeforeToday),
    }
  }, [product.history])

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="mx-auto w-full min-w-0 max-w-6xl overflow-x-clip px-4 pb-28 sm:px-6"
    >
      <div className="sticky top-0 z-30 -mx-4 mb-4 flex items-center justify-between bg-gradient-to-b from-background/90 to-transparent px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="glass press inline-flex items-center gap-1 rounded-full py-2 pl-2 pr-3.5 text-[13px] font-semibold text-foreground"
        >
          <ArrowLeft className="size-4" /> Fırsatlar
        </button>
        <span className="hidden font-mono text-[11px] text-ink/70 sm:inline">#{product.id}</span>
      </div>

      {/* Üst: ürün + fiyat kararı */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <div className="min-w-0 overflow-hidden rounded-3xl border border-border bg-card">
          <div className="relative">
            <ProductTile product={product} className="h-52 w-full sm:h-64" iconClassName="size-24" imageClassName="p-4 sm:p-6" />
            <span
              className={cn(
                'absolute left-4 top-4 rounded-xl px-3 py-1.5 font-mono text-lg font-bold leading-none shadow-xl',
                vBadge,
              )}
            >
              %{product.discountPct} indirim
            </span>
            <span
              className={cn(
                'absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] backdrop-blur-md',
                vBorderChip,
              )}
            >
              {isUnverified ? <ShieldQuestion className="size-3.5" /> : isReal ? <Zap className="size-3.5" /> : <ShieldAlert className="size-3.5" />}
              {verdictMeta.label}
            </span>
          </div>
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-ink">
              <span
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
                style={{ color: market.color, background: market.bg }}
              >
                <span className="size-1.5 rounded-full" style={{ background: market.color }} />
                {market.name}
              </span>
              <span className="rounded-md bg-surface px-2 py-1">{category.name}</span>
              <span className="rounded-md bg-surface px-2 py-1">{product.brand}</span>
              <span className="ml-auto inline-flex items-center gap-1">
                <Clock className="size-3" /> {formatDate(product.appearsAt, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <h1 className="break-words text-balance text-xl font-semibold leading-tight tracking-tight sm:text-2xl md:text-[28px]">
              {product.name}
            </h1>
            <p className="mt-2 text-sm text-ink">{product.hook}</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className={cn('min-w-0 rounded-2xl border p-4 sm:p-6', vBorder)}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink">Güncel fiyat</p>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className={cn(
                      'font-mono text-[34px] font-semibold leading-none tracking-tight sm:text-[40px]',
                      vText,
                    )}
                  >
                    {formatTL(product.currentPrice)}
                  </span>
                  <span className="text-sm text-ink line-through tnum">{formatTL(product.oldPrice)}</span>
                </div>
                <p className="mt-2 text-xs text-ink">
                  Referans fiyat {formatTL(product.oldPrice)} · 90 gün dibi{' '}
                  <span className="font-mono text-foreground/80">{formatTL(product.low90)}</span>
                </p>
              </div>
              <div
                className={cn(
                  'flex size-12 shrink-0 items-center justify-center rounded-2xl',
                  vIconBg,
                )}
              >
                {isUnverified ? <ShieldQuestion className="size-6" /> : isReal ? <Zap className="size-6" /> : <ShieldAlert className="size-6" />}
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="text-ink">Şişirme riski</span>
                <span className={cn('font-mono font-semibold', vText)}>
                  {isUnverified ? '—' : `${product.fakeScore}/100`}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: isUnverified ? '0%' : `${Math.max(4, product.fakeScore)}%` }}
                  transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
                  className={cn('h-full rounded-full', isReal ? 'bg-signal' : isUnverified ? 'bg-[#7fb8ff]' : 'bg-warn')}
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink">
                {isUnverified
                  ? 'Bu ürünün geçmişi henüz tek taramadan oluşuyor (geçmişin geri kalanı tahmini seri). Bir sonraki tarama veya akakce.com/cimri.com karşılaştırması sonrası karar verilecek.'
                  : isReal
                    ? 'Fiyat son 90 günün dibinde; öncesinde şişirme izi yok.'
                    : 'İndirimden önce fiyat yapay olarak yükseltilmiş görünüyor.'}
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button
                asChild
                className="h-10 flex-1 gap-2 bg-signal text-primary-foreground hover:bg-signal/90"
              >
                <a href={product.url} target="_blank" rel="noopener noreferrer nofollow sponsored">
                  Ürün sayfasını aç <ArrowUpRight className="size-4" />
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={() => setAlarmOn((v) => !v)}
                className={cn(
                  'h-10 flex-1 gap-2 border-border bg-transparent hover:bg-surface',
                  alarmOn && 'border-signal/50 text-signal hover:text-signal',
                )}
              >
                {alarmOn ? <BellRing className="size-4" /> : <Bell className="size-4" />}
                {alarmOn ? 'Alarm kuruldu' : 'Fiyat alarmı kur'}
              </Button>
            </div>
            {alarmOn && (
              <p className="mt-2.5 text-[11px] text-signal/90">
                {formatTL(product.currentPrice)} altına düşünce bildirim gönderilecek. (Demo — alarm yalnızca bu ekranda tutulur)
              </p>
            )}
            <p className="mt-3 truncate font-mono text-[10px] text-ink/70" title={product.url}>
              {product.url}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-ink">
              <Info className="mt-0.5 size-4 shrink-0 text-ink/70" />
              <p>
                Karar, komisyona değil fiyat geçmişine dayanır. Bağlantılar satış ortaklığı (affiliate)
                içerebilir; bu, gösterilen fiyatı veya kararı etkilemez.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Orta: fiyat geçmişi grafiği */}
      <div className="mt-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-semibold tracking-tight">
              <ChartLine className="size-4 text-signal" /> Tarih bazlı fiyat geçmişi
            </h2>
            <p className="mt-1 text-xs text-ink">
              Son {range} gün · kesikli çizgiler dönem dibi ve medyanı gösterir ·{' '}
              {product.hasRealHistory
                ? 'gerçek tarama kayıtları'
                : 'gerçek kayıtlar her taramada birikir; geçmişin kalanı ilk taramada tahminidir'}
            </p>
          </div>
          <div className="inline-flex self-start rounded-xl border border-border bg-surface-2 p-1" role="tablist" aria-label="Zaman aralığı">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                role="tab"
                aria-selected={range === r.days}
                onClick={() => setRange(r.days)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  range === r.days
                    ? 'bg-white/[0.09] text-foreground'
                    : 'text-ink hover:text-foreground',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <PriceHistoryChart product={product} rangeDays={range} theme={theme} />
      </div>

      {/* Alt: değişim günlüğü + analiz */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold tracking-tight">
            <History className="size-4 text-signal" /> Fiyat değişim günlüğü
          </h2>
          <p className="mt-1 text-xs text-ink">Son fiyat hareketleri, en yeniden eskiye</p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="bg-surface text-[11px] uppercase tracking-[0.1em] text-ink">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tarih</th>
                  <th className="px-4 py-2.5 text-right font-medium">Fiyat</th>
                  <th className="px-4 py-2.5 text-right font-medium">Değişim</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((row) => (
                  <tr key={row.t} className="border-t border-border">
                    <td className="px-4 py-2.5 text-ink">{formatDate(row.t, { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td className="px-4 py-2.5 text-right font-mono tnum">{formatTL(row.price)}</td>
                    <td
                      className={cn(
                        'px-4 py-2.5 text-right font-mono text-xs tnum',
                        row.delta < 0 ? 'text-signal' : 'text-hot',
                      )}
                    >
                      <span className="inline-flex items-center gap-1">
                        {row.delta < 0 ? <TrendingDown className="size-3.5" /> : <TrendingUp className="size-3.5" />}
                        {row.delta < 0 ? '−' : '+'}
                        {formatTL(Math.abs(row.delta))} (%{Math.abs(row.pct).toFixed(1)})
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold tracking-tight">
            {isUnverified ? <ShieldQuestion className="size-4 text-[#7fb8ff]" /> : isReal ? <Zap className="size-4 text-signal" /> : <CircleAlert className="size-4 text-warn" />}
            Neden bu karar?
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-foreground/85">
            {isUnverified ? (
              <>
                Bu ürün için henüz yalnızca bir gerçek tarama kaydı var; geçmişin geri kalanı tahmini seri.
                Bu yüzden "gerçek fırsat" ya da "şüpheli" demek için erken. İki durum kararı netleştirir:
                ürünün bir sonraki taramada ikinci gerçek fiyatı, ya da aşağıdaki akakce.com / cimri.com
                karşılaştırması.
              </>
            ) : isReal ? (
              <>
                Güncel fiyat, son 90 günün en düşük seviyesi olan{' '}
                <span className="font-mono text-signal">{formatTL(product.low90)}</span> civarında. İndirimden
                hemen önceki 20 günde belirgin bir fiyat şişirmesi yok; yani{' '}
                <span className="font-mono">{formatTL(product.oldPrice)}</span> üzerinden yapılan{' '}
                <span className="font-mono text-signal">%{product.discountPct}</span> indirim büyük ölçüde gerçek.
                Akakce.com / cimri.com karşılaştırmasında daha ucuz fiyat yok.
              </>
            ) : (
              <>
                "İndirimli" fiyat, son 90 günün en düşük fiyatının{' '}
                <span className="font-mono text-warn">%{Math.max(1, product.aboveLowPct)}</span> üzerinde
                {product.priceCompare?.best &&
                product.priceCompare.best.price < product.currentPrice ? (
                  <>
                    ; ayrıca <span className="font-mono text-warn">{product.priceCompare.best.site}.com</span>'da{' '}
                    <span className="font-mono text-warn">{formatTL(product.priceCompare.best.price)}</span> gibi
                    daha düşük bir fiyat bulundu
                  </>
                ) : (
                  <>
                    . Satıcı indirimden kısa süre önce fiyatı{' '}
                    <span className="font-mono text-warn">{formatTL(metrics.recentPeak)}</span> seviyesine çıkarmış;
                    gösterilen <span className="font-mono text-warn">%{product.discountPct}</span> indirim büyük
                    ölçüde bu şişirilmiş referans fiyattan geliyor
                  </>
                )}
                . Almak için acele etme.
              </>
            )}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Metric label="90 gün dibi" value={formatTL(product.low90)} accent={isReal} />
            {product.priceCompare?.best && (
              <Metric label={`${product.priceCompare.best.site}.com en düşük`} value={formatTL(product.priceCompare.best.price)} accent={false} danger={product.priceCompare.best.price < product.currentPrice} />
            )}
            <Metric label="90 gün medyanı" value={formatTL(product.median90)} />
            <Metric label="180 gün dibi" value={formatTL(product.low180)} />
            <Metric label="30 gün ortalaması" value={formatTL(product.avg30)} />
            <Metric label="10 gün dibi (referans)" value={formatTL(metrics.low10)} />
            <Metric label="İndirim öncesi zirve" value={formatTL(metrics.recentPeak)} accent={!isReal} />
          </dl>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border bg-surface-2 p-3.5 text-[11px] leading-relaxed text-ink">
            <ExternalLink className="mt-0.5 size-3.5 shrink-0" />
            <p>
              Şişirme riski; güncel fiyatın 90 gün dibine ve medyanına uzaklığı ile indirim öncesi zirvenin
              medyana oranından hesaplanır. 42 puan üzeri "şüpheli" sayılır. Fiyatlar ve bağlantılar canlı
              taramadan gelir; ürün ilk kez görüldüğünde geçmişin geri kalanı tahminle doldurulur ve her
              taramada gerçek kayıtlarla güncellenir.
            </p>
          </div>
        </div>
      </div>

      {/* Fiyat karşılaştırma: akakce.com & cimri.com */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1], delay: 0.1 }}
        className="mt-5 min-w-0 overflow-hidden rounded-3xl border border-border bg-card p-4 sm:p-6"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
              <Globe className="size-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">En düşük fiyat karşılaştırması</h2>
              <p className="mt-0.5 text-xs text-ink">
                akakce.com ve cimri.com'daki en düşük fiyatla karşılaştır
                {compare?.updatedAt ? (
                  <>
                    {' · Son güncelleme: '}
                    <span className="font-mono">{formatDateTime(compare.updatedAt)}</span>
                  </>
                ) : (
                  ' · Henüz sorgulanmadı'
                )}
              </p>
            </div>
          </div>
          {!standalone && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshCompare()}
              disabled={comparing}
              className="h-8 shrink-0 gap-1.5 border-border bg-transparent text-xs hover:bg-surface"
            >
              <RefreshCw className={cn('size-3.5', comparing && 'animate-spin')} />
              {comparing ? 'Sorgulanıyor…' : compare ? 'Yenile' : 'Fiyatları sorgula'}
            </Button>
          )}
        </div>

        {compareError && (
          <p className="mb-3 rounded-xl border border-hot/30 bg-hot/[0.06] px-3 py-2 text-xs text-hot">
            Karşılaştırma alınamadı: {compareError}
          </p>
        )}

        {compare?.best ? (
          <>
            <div
              className={cn(
                'mb-4 rounded-2xl border p-4',
                compare.best.price < product.currentPrice
                  ? 'border-warn/35 bg-warn/[0.06]'
                  : 'border-signal/30 bg-signal/[0.04]',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {compare.best.price < product.currentPrice ? (
                    <AlertTriangle className="size-4 text-warn" />
                  ) : (
                    <CheckCircle2 className="size-4 text-signal" />
                  )}
                  <span
                    className={cn(
                      'font-medium',
                      compare.best.price < product.currentPrice ? 'text-warn' : 'text-signal',
                    )}
                  >
                    {compare.best.price < product.currentPrice
                      ? 'Daha düşük fiyat bulundu'
                      : 'En düşük fiyat sende'}
                  </span>
                </div>
                <span
                  className={cn(
                    'font-mono text-xl font-semibold',
                    compare.best.price < product.currentPrice ? 'text-warn' : 'text-signal',
                  )}
                >
                  {formatTL(compare.best.price)}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink">
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium"
                  style={{
                    background: compare.best.site === 'akakce' ? 'rgba(255,181,71,0.15)' : 'rgba(0,122,255,0.15)',
                    color: compare.best.site === 'akakce' ? '#ffb547' : '#007aff',
                  }}
                >
                  <Tag className="size-3" /> {compare.best.site}.com
                </span>
                {compare.best.url && (
                  <a
                    href={compare.best.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-foreground/80 underline decoration-white/20 underline-offset-4 hover:text-foreground"
                  >
                    Ürüne git <ArrowUpRight className="size-3" />
                  </a>
                )}
                {compare.best.name && (
                  <span className="min-w-0 max-w-full flex-1 truncate text-ink/70 sm:max-w-sm">{compare.best.name}</span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-3 text-xs">
                <span className="text-ink/70">
                  Bu ürünün fiyatı: <span className="font-mono text-foreground/90">{formatTL(product.currentPrice)}</span>
                </span>
                {compare.best.price < product.currentPrice ? (
                  <span className="font-mono text-warn">
                    · {formatTL(product.currentPrice - compare.best.price)} (%{Math.round(((product.currentPrice - compare.best.price) / product.currentPrice) * 100)}) daha ucuz
                  </span>
                ) : (
                  <span className="font-mono text-signal">· şu an en iyi fiyat</span>
                )}
              </div>
            </div>

            {compare.all && compare.all.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                <table className="w-full min-w-[300px] text-sm">
                  <thead className="bg-surface text-[11px] uppercase tracking-[0.1em] text-ink">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Kaynak</th>
                      <th className="px-4 py-2.5 text-right font-medium">En düşük fiyat</th>
                      <th className="px-4 py-2.5 text-right font-medium">Fark</th>
                      <th className="hidden px-4 py-2.5 text-left font-medium sm:table-cell">Eşleşen ürün</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border bg-signal/[0.03]">
                      <td className="px-4 py-2.5">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
                          style={{ background: market.bg, color: market.color }}
                        >
                          {market.name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tnum">{formatTL(product.currentPrice)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tnum text-ink">—</td>
                      <td className="hidden px-4 py-2.5 text-left text-xs text-ink sm:table-cell">Bu sayfa</td>
                    </tr>
                    {compare.all.map((item) => (
                      <tr key={item.site} className="border-t border-border">
                        <td className="px-4 py-2.5">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
                            style={{
                              background: item.site === 'akakce' ? 'rgba(255,181,71,0.15)' : 'rgba(0,122,255,0.15)',
                              color: item.site === 'akakce' ? '#ffb547' : '#007aff',
                            }}
                          >
                            <Globe className="size-3" /> {item.site}.com
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tnum">{formatTL(item.price)}</td>
                        <td
                          className={cn(
                            'px-4 py-2.5 text-right font-mono text-xs tnum',
                            item.price < product.currentPrice ? 'text-warn' : 'text-ink',
                          )}
                        >
                          {item.price < product.currentPrice ? '−' : item.price > product.currentPrice ? '+' : '±'}
                          {formatTL(Math.abs(item.price - product.currentPrice))}
                        </td>
                        <td className="hidden max-w-[260px] truncate px-4 py-2.5 text-left text-xs text-ink/70 sm:table-cell">
                          {item.name || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-surface-2 px-4 py-6 text-center">
            <p className="text-sm text-foreground/80">Bu ürün için henüz fiyat karşılaştırması yok.</p>
            <p className="mt-1 text-xs text-ink">
              {standalone
                ? 'Gömülü veri güncellendiğinde akakce.com / cimri.com karşılaştırması burada görünecek.'
                : '"Fiyatları sorgula" ile akakce.com ve cimri.com\'dan en düşük fiyatı çek.'}
            </p>
          </div>
        )}

        <p className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3.5 text-[11px] leading-relaxed text-ink">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Veriler akakce.com ve cimri.com arama sayfalarından çekilir; mağaza sayfalarındaki kampanya/kupon
            fiyatları dahil olmayabilir. "Gerçek fırsat" kararı, bu karşılaştırmada daha ucuz fiyat bulunursa
            otomatik olarak "şüpheli"ye döner.
          </span>
        </p>
      </motion.div>
    </motion.div>
  )
}

function Metric({ label, value, accent, danger }: { label: string; value: string; accent?: boolean; danger?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2.5">
      <dt className="text-[11px] text-ink">{label}</dt>
      <dd className={cn('mt-0.5 font-mono text-sm font-medium tnum', accent && 'text-signal', danger && 'text-warn')}>{value}</dd>
    </div>
  )
}

