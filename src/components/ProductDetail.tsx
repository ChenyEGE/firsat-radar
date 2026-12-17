import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellRing,
  ChartLine,
  Clock,
  History,
  Info,
  ShieldAlert,
  ShieldQuestion,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react'
import {
  MARKETPLACES,
  VERDICT_META,
  categoryLabel,
  formatDate,
  formatTL,
  type Product,
} from '@/data/types'
import { getMode } from '@/data/api'
import { PriceHistoryChart } from '@/components/PriceHistoryChart'
import { CompareCard } from '@/components/CompareCard'
import { ProductTile } from '@/components/ProductTile'
import { FavButton } from '@/components/DealCard'
import { cn } from '@/lib/utils'

interface ProductDetailProps {
  product: Product
  onBack: () => void
  theme?: string
  saved?: boolean
  onToggleSave?: (productId: string) => void
}

const RANGES = [
  { days: 30 as const, label: '30 gün' },
  { days: 90 as const, label: '90 gün' },
  { days: 180 as const, label: '180 gün' },
]

const VERDICT_COLOR = {
  real: 'var(--signal)',
  suspicious: 'var(--warn)',
  unverified: 'var(--info)',
} as const

export function ProductDetail({ product, onBack, theme, saved, onToggleSave }: ProductDetailProps) {
  const [range, setRange] = useState<30 | 90 | 180>(90)
  const [alarmOn, setAlarmOn] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [compareError, setCompareError] = useState<string | null>(null)
  // Otomatik canlı modda yenileme butonu yok (veri GitHub Actions tarafından güncellenir)
  const standalone = getMode() === 'remote'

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
  const vColor = VERDICT_COLOR[product.verdict]
  const VerdictIcon = isUnverified ? ShieldQuestion : isReal ? Zap : ShieldAlert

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

  const bestTotal = product.priceCompare?.best ? Number(product.priceCompare.best.total ?? product.priceCompare.best.price) : null
  const cheaperElsewhere = bestTotal != null && bestTotal < product.currentPrice * 0.99

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="relative min-h-svh overflow-x-clip pb-16"
    >
      <div className="sky h-[300px] md:h-[420px]" aria-hidden>
        <span className="sky-stars" />
        <span className="sky-cloud left-[-8%] top-[10%] h-[70px] w-[240px] opacity-60" />
        <span className="sky-cloud right-[-6%] top-[34%] h-[90px] w-[300px] opacity-45" style={{ animationDelay: '-11s' }} />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 md:px-6">
        {/* Üst bar */}
        <div className="flex items-center justify-between gap-2 py-4 md:py-5">
          <button
            type="button"
            onClick={onBack}
            className="press inline-flex items-center gap-1.5 rounded-full bg-white/85 py-2.5 pl-2.5 pr-4 text-[13px] font-bold text-[#1b1a24] shadow-[0_10px_24px_-14px_rgba(20,20,60,0.55)] ring-1 ring-white/70 backdrop-blur-md"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-[#f1eff4]">
              <ArrowLeft className="size-4" strokeWidth={2.4} />
            </span>
            Fırsatlar
          </button>
          <div className="flex items-center gap-2">
            <span className="sky-glass hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold sm:inline-flex" style={{ color: 'var(--on-sky)' }}>
              <VerdictIcon className="size-3.5" />
              {verdictMeta.label}
            </span>
            {onToggleSave && (
              <FavButton
                saved={Boolean(saved)}
                onToggle={() => onToggleSave(product.id)}
                productName={product.name}
                className="size-10 [&_svg]:size-[18px]"
              />
            )}
          </div>
        </div>

        {/* Üst: görsel kartı + karar kartı */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] lg:gap-5">
          <div className="animate-rise ios-card min-w-0 overflow-hidden rounded-[32px] p-2.5">
            <div className="relative">
              <ProductTile
                product={product}
                className="aspect-[4/3] w-full rounded-[24px] lg:aspect-[5/4]"
                iconClassName="size-24"
                imageClassName="p-6 sm:p-10"
              />
              <span className="absolute left-3 top-3 rounded-full bg-coral px-3 py-1.5 text-[13px] font-bold leading-none text-coral-foreground shadow-[0_8px_20px_-8px_color-mix(in_srgb,var(--coral)_80%,transparent)]">
                %{product.discountPct} indirim
              </span>
              {product.hasRealHistory && (
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/88 px-2.5 py-1 text-[10.5px] font-bold text-[#1b1a24] backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-signal" /> gerçek tarama geçmişi
                </span>
              )}
            </div>

            <div className="px-2 pb-2 pt-4 md:px-3.5 md:pb-3.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: market.color }}>
                  <span className="size-2 rounded-full" style={{ background: market.color }} />
                  {market.name}
                </span>
                <span className="text-ink/50">·</span>
                <span className="text-ink">{category.name}</span>
                {product.brand && (
                  <>
                    <span className="text-ink/50">·</span>
                    <span className="text-ink">{product.brand}</span>
                  </>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-ink">
                  <Clock className="size-3" /> {formatDate(product.appearsAt, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <h1 className="mt-2 break-words text-balance text-[22px] font-bold leading-[1.12] tracking-[-0.035em] md:text-[27px]">
                {product.name}
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{product.hook}</p>

              <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="text-[40px] font-bold leading-none tracking-[-0.045em] tnum md:text-[46px]">{formatTL(product.currentPrice)}</span>
                <span className="pb-1 text-[15px] text-ink line-through tnum">{formatTL(product.oldPrice)}</span>
                <span className="mb-1 ml-auto rounded-full px-2.5 py-1 text-[12px] font-bold leading-none" style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 12%, transparent)` }}>
                  %{product.discountPct} · {verdictMeta.short}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <a
                  href={product.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow sponsored"
                  className="press inline-flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[14px] font-bold text-background"
                >
                  Ürün sayfasını aç <ArrowUpRight className="size-4" strokeWidth={2.5} />
                </a>
                <button
                  type="button"
                  onClick={() => setAlarmOn((v) => !v)}
                  aria-label={alarmOn ? 'Fiyat alarmını kaldır' : 'Fiyat alarmı kur'}
                  aria-pressed={alarmOn}
                  className={cn(
                    'press flex size-[52px] shrink-0 items-center justify-center rounded-full transition-colors',
                    alarmOn ? 'bg-signal text-signal-foreground' : 'bg-coral text-coral-foreground',
                  )}
                >
                  {alarmOn ? <BellRing className="size-5" /> : <Bell className="size-5" />}
                </button>
              </div>
              {alarmOn && (
                <p className="mt-2.5 rounded-2xl bg-signal/10 px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-signal">
                  {formatTL(product.currentPrice)} altına düşünce bildirim gönderilecek. (Demo — alarm yalnızca bu ekranda tutulur)
                </p>
              )}
              <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ink/85">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Karar komisyona değil fiyat geçmişine dayanır. Bağlantılar satış ortaklığı içerebilir; bu, gösterilen fiyatı veya kararı etkilemez.
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {/* Karar kartı */}
            <div className="ios-card animate-rise min-w-0 rounded-[28px] p-5 md:p-6">
              <div className="flex items-start gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-[16px]" style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 13%, transparent)` }}>
                  <VerdictIcon className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">Fiyat kararı</p>
                  <h2 className="mt-0.5 text-[22px] font-bold leading-tight tracking-[-0.03em]" style={{ color: vColor }}>
                    {verdictMeta.label}
                  </h2>
                </div>
                <span className="ml-auto rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-ink tnum">
                  {isUnverified ? '—' : `${product.fakeScore}/100`}
                </span>
              </div>

              {cheaperElsewhere && bestTotal != null && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-[20px] bg-warn/10 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-warn">Daha ucuz satıcı</p>
                    <p className="truncate text-[13.5px] font-bold">{product.priceCompare?.best?.seller || 'Akakçe'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[20px] font-bold leading-none text-warn tnum">{formatTL(bestTotal)}</p>
                    <p className="mt-1 text-[10.5px] text-ink">kargo dahil</p>
                  </div>
                </div>
              )}

              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-ink">Şişirme riski</span>
                  <span className="font-bold" style={{ color: vColor }}>
                    {isUnverified ? 'Henüz ölçülmedi' : product.fakeScore >= 42 ? 'Yüksek risk' : product.fakeScore >= 20 ? 'Orta risk' : 'Düşük risk'}
                  </span>
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: 5 }).map((_, i) => {
                    const active = !isUnverified && product.fakeScore >= (i + 1) * 20
                    return (
                      <span
                        key={i}
                        className="h-2 flex-1 rounded-full transition-colors"
                        style={{ background: active ? vColor : 'var(--surface-2)' }}
                      />
                    )
                  })}
                </div>
              </div>

              <p className="mt-4 text-[13px] leading-relaxed text-ink">
                {isUnverified
                  ? 'Bu ürünün geçmişi henüz tek taramadan oluşuyor. Bir sonraki tarama veya Akakçe karşılaştırması sonrası karar verilecek.'
                  : isReal
                    ? 'Fiyat son 90 günün dibinde; öncesinde şişirme izi yok. Akakçe’deki satıcılar arasında daha ucuzu görünmüyor.'
                    : 'İndirimden önce fiyat yapay olarak yükseltilmiş ya da başka satıcıda daha ucuz görünüyor.'}
              </p>

              <dl className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
                <Metric label="90 gün dibi" value={formatTL(product.low90)} accent={isReal} />
                <Metric label="90 gün medyanı" value={formatTL(product.median90)} />
                <Metric label="180 gün dibi" value={formatTL(product.low180)} />
                <Metric label="30 gün ortalaması" value={formatTL(product.avg30)} />
              </dl>
            </div>

            {/* Neden bu karar */}
            <div className="ios-card min-w-0 rounded-[28px] p-5 md:p-6">
              <h2 className="inline-flex items-center gap-2 text-[18px] font-bold tracking-[-0.03em]">
                <span className="flex size-8 items-center justify-center rounded-[11px]" style={{ color: vColor, background: `color-mix(in srgb, ${vColor} 13%, transparent)` }}>
                  <VerdictIcon className="size-4" />
                </span>
                Neden bu karar?
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-foreground/85">
                {isUnverified ? (
                  <>
                    Bu ürün için henüz yalnızca bir gerçek tarama kaydı var; geçmişin geri kalanı tahmini seri. Bu yüzden
                    "gerçek fırsat" ya da "şüpheli" demek için erken. İki durum kararı netleştirir: ürünün bir sonraki
                    taramada ikinci gerçek fiyatı, ya da aşağıdaki Akakçe karşılaştırması.
                  </>
                ) : isReal ? (
                  <>
                    Güncel fiyat, son 90 günün en düşük seviyesi olan <span className="font-semibold text-signal tnum">{formatTL(product.low90)}</span>{' '}
                    civarında. İndirimden hemen önceki 20 günde belirgin bir fiyat şişirmesi yok; yani{' '}
                    <span className="font-semibold tnum">{formatTL(product.oldPrice)}</span> üzerinden yapılan{' '}
                    <span className="font-semibold text-signal tnum">%{product.discountPct}</span> indirim büyük ölçüde gerçek.
                  </>
                ) : (
                  <>
                    "İndirimli" fiyat, son 90 günün en düşük fiyatının <span className="font-semibold text-warn tnum">%{Math.max(1, product.aboveLowPct)}</span>{' '}
                    üzerinde
                    {cheaperElsewhere && bestTotal != null ? (
                      <>
                        ; ayrıca Akakçe'de <span className="font-semibold text-warn">{product.priceCompare?.best?.seller || 'başka bir satıcı'}</span>{' '}
                        <span className="font-semibold text-warn tnum">{formatTL(bestTotal)}</span> (kargo dahil) gibi daha düşük bir fiyat bulundu
                      </>
                    ) : (
                      <>
                        . Satıcı indirimden kısa süre önce fiyatı <span className="font-semibold text-warn tnum">{formatTL(metrics.recentPeak)}</span>{' '}
                        seviyesine çıkarmış; gösterilen <span className="font-semibold text-warn tnum">%{product.discountPct}</span> indirim büyük
                        ölçüde bu şişirilmiş referans fiyattan geliyor
                      </>
                    )}
                    . Almak için acele etme.
                  </>
                )}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
                <Metric label="10 gün dibi (referans)" value={formatTL(metrics.low10)} />
                <Metric label="İndirim öncesi zirve" value={formatTL(metrics.recentPeak)} accent={!isReal} />
                {bestTotal != null && (
                  <Metric
                    label={`Akakçe en düşük${product.priceCompare?.best?.seller ? ' · ' + product.priceCompare.best.seller : ''}`}
                    value={formatTL(bestTotal)}
                    danger={cheaperElsewhere}
                    wide
                  />
                )}
              </dl>
              <p className="mt-4 flex items-start gap-2 rounded-[18px] bg-surface p-3.5 text-[11px] leading-relaxed text-ink">
                <Info className="mt-0.5 size-3.5 shrink-0 text-coral" />
                Şişirme riski; güncel fiyatın 90 gün dibine ve medyanına uzaklığı ile indirim öncesi zirvenin medyana oranından
                hesaplanır. 42 puan üzeri "şüpheli" sayılır. Fiyatlar canlı taramadan gelir; geçmiş her taramada gerçek
                kayıtlarla güncellenir.
              </p>
            </div>
          </div>
        </div>

        {/* Fiyat geçmişi */}
        <div className="ios-card mt-4 rounded-[28px] p-4 md:mt-5 md:p-6">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="inline-flex items-center gap-2 text-[18px] font-bold tracking-[-0.03em] md:text-[20px]">
                <span className="flex size-8 items-center justify-center rounded-[11px] bg-coral/10 text-coral">
                  <ChartLine className="size-4" />
                </span>
                Tarih bazlı fiyat geçmişi
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-ink">
                Son {range} gün · kesikli çizgiler dönem dibi ve medyanı gösterir ·{' '}
                {product.hasRealHistory ? 'gerçek tarama kayıtları' : 'gerçek kayıtlar her taramada birikir; geçmişin kalanı ilk taramada tahminidir'}
              </p>
            </div>
            <div className="inline-flex self-start rounded-full bg-surface p-1" role="tablist" aria-label="Zaman aralığı">
              {RANGES.map((r) => (
                <button
                  key={r.days}
                  type="button"
                  role="tab"
                  aria-selected={range === r.days}
                  onClick={() => setRange(r.days)}
                  className={cn(
                    'press rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors',
                    range === r.days ? 'bg-coral text-coral-foreground shadow-sm' : 'text-ink hover:text-foreground',
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <PriceHistoryChart product={product} rangeDays={range} theme={theme} />
        </div>

        {/* Satıcı karşılaştırması */}
        <div className="mt-4 md:mt-5">
          <CompareCard product={product} standalone={standalone} comparing={comparing} compareError={compareError} onRefresh={() => void refreshCompare()} />
        </div>

        {/* Fiyat değişim günlüğü */}
        <div className="ios-card mt-4 min-w-0 rounded-[28px] p-4 md:mt-5 md:p-6">
          <h2 className="inline-flex items-center gap-2 text-[18px] font-bold tracking-[-0.03em]">
            <span className="flex size-8 items-center justify-center rounded-[11px] bg-coral/10 text-coral">
              <History className="size-4" />
            </span>
            Fiyat değişim günlüğü
          </h2>
          <p className="mt-1 text-[12px] text-ink">Son fiyat hareketleri, en yeniden eskiye</p>
          {changes.length > 0 ? (
            <div className="mt-4 overflow-hidden rounded-[22px] bg-surface">
              {changes.map((row, i) => (
                <div key={row.t} className={cn('flex items-center justify-between gap-3 px-4 py-3', i > 0 && 'border-t border-border/60')}>
                  <span className="text-[12.5px] font-medium text-ink">{formatDate(row.t, { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                  <span className="ml-auto text-[14px] font-bold tnum">{formatTL(row.price)}</span>
                  <span className={cn('inline-flex w-[118px] shrink-0 items-center justify-end gap-1 text-[12px] font-bold tnum', row.delta < 0 ? 'text-signal' : 'text-hot')}>
                    {row.delta < 0 ? <TrendingDown className="size-3.5" /> : <TrendingUp className="size-3.5" />}
                    {row.delta < 0 ? '−' : '+'}
                    {formatTL(Math.abs(row.delta))} (%{Math.abs(row.pct).toFixed(1)})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-[22px] bg-surface px-4 py-6 text-center text-[12.5px] text-ink">
              Henüz kayıtlı bir fiyat değişimi yok. Ürün fiyatı değiştikçe burada listelenir.
            </p>
          )}
        </div>
      </div>
    </motion.div>
  )
}

function Metric({ label, value, accent, danger, wide }: { label: string; value: string; accent?: boolean; danger?: boolean; wide?: boolean }) {
  return (
    <div className={cn('rounded-[18px] bg-surface px-3.5 py-3', wide && 'col-span-2')}>
      <dt className="truncate text-[11px] font-medium text-ink">{label}</dt>
      <dd className={cn('mt-1 text-[16px] font-bold leading-none tracking-[-0.02em] tnum', accent && 'text-signal', danger && 'text-warn')}>{value}</dd>
    </div>
  )
}
