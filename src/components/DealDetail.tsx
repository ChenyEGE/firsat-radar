import { useMemo, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  Clock,
  ExternalLink,
  Flame,
  Heart,
  Info,
  ShieldAlert,
  ShieldQuestion,
  Store,
  Tag,
  TrendingDown,
  Zap,
} from 'lucide-react'
import { formatTL, type Verdict } from '@/data/types'
import { MarketDealCard, trendHistory, VERDICT_VIEW, onImageError, type UnifiedDeal } from '@/components/MarketDealCard'
import { IconButton } from '@/components/kit'
import { Radcik, type RadcikPose } from '@/components/Radcik'
import { cn } from '@/lib/utils'

interface DealDetailProps {
  deal: UnifiedDeal
  saved: boolean
  onToggleSave: (key: string) => void
  onBack: () => void
  /** Benzer fırsatlar (aynı kategori) */
  related?: UnifiedDeal[]
  onOpenRelated?: (key: string) => void
}

const SOURCE = {
  akakce: { name: 'Akakçe', color: '#6a3fe0', soft: '#f0ebff', domain: 'akakce.com' },
  epey: { name: 'Epey', color: '#c2502c', soft: '#fdeee8', domain: 'epey.com' },
} as const

const RIBBON = {
  sepette: { bg: '#f0ebff', fg: '#6a3fe0' },
  discount: { bg: '#e3f4ec', fg: '#177a43' },
  red: { bg: '#ffe9e9', fg: '#c93a3a' },
  none: { bg: '#f1ece3', fg: '#4f4b44' },
} as const

const RANGES = [
  { days: 30, label: '1 Ay' },
  { days: 90, label: '3 Ay' },
  { days: 180, label: '6 Ay' },
] as const

const DAY = 86_400_000

function VerdictGlyph({ verdict, className }: { verdict: Verdict; className?: string }) {
  if (verdict === 'real') return <Zap className={className} />
  if (verdict === 'suspicious') return <ShieldAlert className={className} />
  return <ShieldQuestion className={className} />
}

/**
 * Uygulama içi fırsat ürünü detayı: Akakçe / Epey kartına dokununca açılır.
 * Gerçek fiyat geçmişi grafiği (kaynak siteden), karar kartı (gerçek fırsat / şüpheli indirim /
 * doğrulanmadı + şişirme riski + neden bu karar + metrikler) ve "Ürüne git" butonu.
 */
export function DealDetail({ deal, saved, onToggleSave, onBack, related = [], onOpenRelated }: DealDetailProps) {
  const src = SOURCE[deal.source]
  const ribbon = RIBBON[deal.badgeKind]
  const insight = deal.insight
  const verdict: Verdict = insight?.verdict ?? 'unverified'
  const vv = VERDICT_VIEW[verdict]
  const [range, setRange] = useState<(typeof RANGES)[number]['days']>(90)

  // Tüm noktalar (gerçek geçmiş varsa gerçek, yoksa geçici eğri)
  const allPoints = useMemo(() => trendHistory(deal), [deal])
  const realHistory = Boolean(insight?.history && insight.history.length >= 4)
  const lastT = allPoints.length ? allPoints[allPoints.length - 1].t : Date.now()

  const chart = useMemo(() => {
    const cutoff = lastT - (range - 1) * DAY
    const pts = allPoints.filter((p) => p.t >= cutoff)
    const data = pts.length >= 2 ? pts : allPoints
    if (data.length < 2) return null
    const w = 600
    const h = 210
    const padX = 10
    const padY = 16
    const prices = data.map((p) => p.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    const span = max - min || 1
    const ratio = (p: number) => padY + (1 - (p - min) / span) * (h - padY * 2)
    const coords = data.map((p, i) => ({
      x: padX + (i / (data.length - 1)) * (w - padX * 2),
      y: ratio(p.price),
    }))
    // Düz çizgi yerine yumuşak eğri
    let line = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1]
      const cur = coords[i]
      const cx = (prev.x + cur.x) / 2
      line += ` C${cx.toFixed(1)},${prev.y.toFixed(1)} ${cx.toFixed(1)},${cur.y.toFixed(1)} ${cur.x.toFixed(1)},${cur.y.toFixed(1)}`
    }
    const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`
    const lowIdx = prices.indexOf(min)
    const highIdx = prices.indexOf(max)
    return {
      w,
      h,
      line,
      area,
      min,
      max,
      points: data.length,
      last: coords[coords.length - 1],
      low: { x: coords[lowIdx].x, y: coords[lowIdx].y },
      high: { x: coords[highIdx].x, y: coords[highIdx].y },
      startPrice: prices[0],
      startT: data[0].t,
      endT: data[data.length - 1].t,
    }
  }, [allPoints, range, lastT])

  const drop = deal.dropRatio > 0
  const oldPrice = insight?.peak20 && insight.peak20 > (deal.price ?? 0) ? insight.peak20 : drop && deal.price ? deal.price / (1 - Math.min(0.9, deal.dropRatio / 100)) : null

  const riskLabel = !insight
    ? 'Henüz ölçülmedi'
    : verdict === 'unverified'
      ? 'Yeterli veri yok'
      : insight.fakeScore >= 55
        ? 'Yüksek risk'
        : insight.fakeScore >= 42
          ? 'Orta risk'
          : insight.fakeScore >= 20
            ? 'Düşük risk'
            : 'Çok düşük risk'

  const reason = !insight
    ? 'Bu ürünün fiyat geçmişi henüz çekilmedi. Bir sonraki güncellemede kaynak sitedeki gerçek fiyat geçmişi buraya gelecek.'
    : verdict === 'unverified'
      ? `Kaynak sitede bu ürün için yeterli gerçek fiyat kaydı yok (${insight.points} kayıt / ${insight.spanDays} gün). Karar için en az birkaç haftalık gerçek fiyat geçmişi gerekir.`
      : verdict === 'real'
        ? `Güncel fiyat son 90 günün en düşük seviyesi olan ${formatTL(insight.low90)} civarında. Son 20 günde fiyat ${formatTL(insight.peak20)} seviyesine çıkarılıp indirim gösterilmemiş; yani fiyat gerçekten 90 gün dibinde.`
        : `${
            insight.aboveLowPct > 3
              ? `Güncel fiyat son 90 günün en düşüğünün (${formatTL(insight.low90)}) %${insight.aboveLowPct} üzerinde. `
              : ''
          }${
            insight.peak20 > insight.median90 * 1.05
              ? `İndirimden önce fiyat ${formatTL(insight.peak20)} seviyesine çıkarılmış (90 gün medyanı ${formatTL(insight.median90)}); indirim büyük ölçüde şişirilmiş referans fiyattan geliyor.`
              : 'Fiyat son dönemde daha düşük seviyelerde görüldüğü için bu indirim gerçek fırsat değil.'
          }`

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className="relative min-h-svh overflow-x-clip pb-16"
    >
      <div className="sky h-[240px] lg:h-[340px]" aria-hidden />

      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 lg:px-6">
        {/* Üst bar */}
        <div className="flex items-center justify-between gap-2 py-3 lg:py-4">
          <button
            type="button"
            onClick={onBack}
            className="press ds-focus inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/90 py-1.5 pl-1.5 pr-4 text-[12.5px] font-bold text-[#1b1a24] shadow-[0_8px_18px_-12px_rgba(20,20,60,0.55)] ring-1 ring-white/70 backdrop-blur-md"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-[#f1eff4]">
              <ArrowLeft className="size-4" strokeWidth={2.4} />
            </span>
            Fırsatlar
          </button>
          <div className="flex items-center gap-1.5">
            <span className="sky-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold" style={{ color: 'var(--on-sky)' }}>
              <span className="size-2 rounded-full" style={{ background: src.color }} />
              {src.name}
            </span>
            <IconButton
              size="md"
              variant={saved ? 'accent' : 'outline'}
              label={saved ? 'Kaydedildi, kaldır' : 'Kaydet'}
              onClick={() => onToggleSave(deal.key)}
              aria-pressed={saved}
              icon={<Heart className={cn('size-[18px]', saved && 'fill-current')} />}
            />
          </div>
        </div>

        {/* Üst: görsel + fiyat / ürüne git */}
        <div className="animate-rise grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <div className="ios-card min-w-0 overflow-hidden rounded-[24px] p-2">
            <div className="relative">
              <div className="tile-soft flex aspect-square w-full items-center justify-center overflow-hidden rounded-[18px] bg-white">
                {deal.image ? (
                  <img src={deal.image} alt={deal.name} referrerPolicy="no-referrer" onError={onImageError} className="size-full object-contain p-6 sm:p-10" />
                ) : (
                  <Flame className="size-16 text-coral" />
                )}
              </div>
              <span
                className="absolute left-2.5 top-2.5 rounded-r-full px-2.5 py-1.5 text-[12px] font-extrabold leading-none"
                style={{ background: ribbon.bg, color: ribbon.fg }}
              >
                {deal.badge || src.name}
              </span>
              <span
                className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold leading-none text-white"
                style={{ background: src.color }}
              >
                {src.name}
              </span>
            </div>

            <div className="px-1.5 pb-1.5 pt-3">
              <p className="text-[12px] font-semibold text-ink">
                {deal.category}
                {deal.brand ? ` · ${deal.brand}` : ''}
              </p>
              <h1 className="mt-1 break-words text-balance text-[20px] font-bold leading-[1.15] tracking-[-0.03em] md:text-[24px]">{deal.name}</h1>

              <div className="mt-3 flex flex-wrap items-end gap-x-2.5 gap-y-1">
                <span className="text-[32px] font-extrabold leading-none tracking-[-0.04em] tnum md:text-[36px]">
                  {deal.price != null ? formatTL(deal.price) : '—'}
                </span>
                {oldPrice != null && oldPrice > (deal.price ?? 0) * 1.005 && (
                  <span className="pb-0.5 text-[14px] text-ink line-through tnum" title="Son 20 gündeki en yüksek fiyat">
                    {formatTL(oldPrice)}
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-stretch gap-2">
                <a
                  href={deal.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="press ds-focus inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-coral px-4 text-[14px] font-bold text-coral-foreground shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)]"
                >
                  Ürüne git · {src.domain} <ArrowUpRight className="size-4" strokeWidth={2.5} />
                </a>
                <IconButton
                  size="lg"
                  variant="outline"
                  label={saved ? 'Kaydedilenlerden çıkar' : 'Kaydet'}
                  onClick={() => onToggleSave(deal.key)}
                  icon={<Heart className={cn('size-5', saved && 'fill-coral text-coral')} />}
                />
              </div>
              <p className="mt-2.5 flex items-start gap-2 text-[11.5px] leading-relaxed text-ink">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Fiyat ve stok bilgisi {src.name} üzerinden gelir; satın alma işlemini site üzerinde tamamlarsın.
              </p>
            </div>
          </div>

          {/* Karar kartı: gerçek fırsat mı, şişirilmiş mi? */}
          <div
            className="ios-card min-w-0 rounded-[24px] p-4 lg:p-5"
            style={{ borderColor: `color-mix(in srgb, ${vv.color} 35%, transparent)` }}
          >
            <div className="flex items-start gap-2.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px]" style={{ color: vv.color, background: vv.soft }}>
                <VerdictGlyph verdict={verdict} className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink">Fiyat kararı</p>
                <h2 className="mt-0.5 text-[20px] font-extrabold leading-tight tracking-[-0.03em]" style={{ color: vv.color }}>
                  {vv.label}
                </h2>
              </div>
              <span className="ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tnum" style={{ color: vv.color, background: vv.soft }}>
                {insight ? `${insight.fakeScore}/100` : '—'}
              </span>
            </div>

            {/* Şişirme riski */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-ink">Şişirme riski</span>
                <span className="font-bold" style={{ color: vv.color }}>
                  {riskLabel}
                </span>
              </div>
              <div className="flex gap-1" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={insight?.fakeScore ?? 0} aria-label="Şişirme riski">
                {Array.from({ length: 5 }).map((_, i) => {
                  const active = Boolean(insight) && verdict !== 'unverified' && (insight?.fakeScore ?? 0) >= (i + 1) * 20
                  return <span key={i} className="h-2 flex-1 rounded-full transition-colors" style={{ background: active ? vv.color : 'var(--surface-2)' }} />
                })}
              </div>
              {insight && verdict !== 'unverified' && (
                <p className="mt-1.5 text-[11px] text-ink">
                  42 puan üzeri “şüpheli indirim” sayılır. {insight.fakeScore >= 42 ? 'Bu ürün eşiğin üzerinde.' : 'Bu ürün eşiğin altında.'}
                </p>
              )}
            </div>

            <p className="mt-3 rounded-[14px] px-3 py-2.5 text-[12.5px] font-bold leading-snug" style={{ color: vv.color, background: vv.soft }}>
              {(insight?.hook || 'Karar için fiyat geçmişi bekleniyor') + (insight && verdict === 'real' && deal.price != null ? ` · ${formatTL(deal.price)}` : '')}
            </p>

            {/* Radarcık'ın karar yorumu */}
            <div className="mt-3.5 flex items-center gap-2 rounded-[16px] bg-surface p-2 pr-3">
              <Radcik
                pose={(!insight ? 'scan' : verdict === 'real' ? 'happy' : 'think') as RadcikPose}
                size={52}
                className="shrink-0"
              />
              <p className="min-w-0 text-[12px] font-semibold leading-snug text-foreground">
                <span className="mr-1 text-coral">Radarcık:</span>
                {!insight
                  ? 'Fiyat geçmişini çekiyorum, birazdan kararı söyleyeceğim…'
                  : verdict === 'real'
                    ? 'Bu fiyat son 90 günün dibinde — bence gerçek fırsat, kaçırma!'
                    : verdict === 'unverified'
                      ? 'Yeterli fiyat geçmişi yok; biraz daha tarama lazım. Emin olmadan alma.'
                      : 'Acele etme; fiyat şişirilmiş ya da başka yerde daha ucuz olabilir.'}
              </p>
            </div>

            <h3 className="mt-4 text-[13.5px] font-bold tracking-[-0.01em]">Neden bu karar?</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/85">{reason}</p>

            <dl className="mt-3.5 grid grid-cols-2 gap-2 text-sm">
              <InfoTile label="90 gün dibi" value={insight ? formatTL(insight.low90) : '—'} tone={verdict === 'real' ? 'success' : undefined} />
              <InfoTile label="90 gün medyanı" value={insight ? formatTL(insight.median90) : '—'} />
              <InfoTile label="180 gün dibi" value={insight ? formatTL(insight.low180) : '—'} />
              <InfoTile label="30 gün ortalaması" value={insight ? formatTL(insight.avg30) : '—'} />
              <InfoTile label="İndirim öncesi zirve (20 gün)" value={insight ? formatTL(insight.peak20) : '—'} tone={verdict === 'suspicious' ? 'warn' : undefined} />
              <InfoTile
                label="Güncel fiyatın dibe uzaklığı"
                value={insight ? (insight.aboveLowPct <= 0 ? 'Dipte' : `%${insight.aboveLowPct} üstünde`) : '—'}
                tone={insight && insight.aboveLowPct > 3 ? 'warn' : insight ? 'success' : undefined}
              />
            </dl>

            <p className="mt-3 flex items-start gap-2 rounded-[14px] bg-surface p-3 text-[11px] leading-relaxed text-ink">
              <Info className="mt-0.5 size-3.5 shrink-0 text-coral" />
              Karar, {src.name} ürün sayfasındaki gerçek fiyat geçmişinden ({insight ? `${insight.points} kayıt · ${insight.spanDays} gün` : 'henüz veri yok'}) hesaplanır:
              güncel fiyatın 90 gün dibine uzaklığı ve son 20 gündeki zirvenin 90 gün medyanına oranı. Tahmini seri kullanılmaz.
            </p>
          </div>
        </div>

        {/* Fiyat geçmişi (gerçek) */}
        <div className="ios-card mt-3.5 rounded-[24px] p-4 lg:mt-4 lg:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold tracking-[-0.02em]">Fiyat geçmişi</h2>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink">
                {realHistory
                  ? `${src.name} ürün sayfasındaki gerçek en düşük fiyat kayıtları · ${chart?.points ?? 0} nokta`
                  : 'Kaynak siteden henüz gerçek fiyat geçmişi çekilmedi — aşağıdaki eğri geçicidir.'}
              </p>
            </div>
            <div className="inline-flex self-start rounded-full bg-surface p-0.5" role="tablist" aria-label="Zaman aralığı">
              {RANGES.map((r) => (
                <button
                  key={r.days}
                  type="button"
                  role="tab"
                  aria-selected={range === r.days}
                  onClick={() => setRange(r.days)}
                  className={cn(
                    'press ds-focus min-h-9 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors',
                    range === r.days ? 'bg-coral text-coral-foreground shadow-sm' : 'text-ink hover:text-foreground',
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {chart ? (
            <>
              <div className="mt-3">
                <svg viewBox={`0 0 ${chart.w} ${chart.h}`} className="h-[210px] w-full sm:h-[260px]" preserveAspectRatio="none" role="img" aria-label="Gerçek fiyat geçmişi grafiği">
                  <defs>
                    <linearGradient id="dealTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={vv.color} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={vv.color} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75].map((r) => (
                    <line key={r} x1="0" x2={chart.w} y1={chart.h * r} y2={chart.h * r} stroke="var(--border)" strokeWidth="1" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
                  ))}
                  {/* 90 gün dibi referans çizgisi */}
                  {insight && (
                    <line
                      x1="0"
                      x2={chart.w}
                      y1={16 + (1 - (Math.min(Math.max(insight.low90, chart.min), chart.max) - chart.min) / (chart.max - chart.min || 1)) * (chart.h - 32)}
                      y2={16 + (1 - (Math.min(Math.max(insight.low90, chart.min), chart.max) - chart.min) / (chart.max - chart.min || 1)) * (chart.h - 32)}
                      stroke="var(--signal)"
                      strokeWidth="1.5"
                      strokeDasharray="6 5"
                      opacity="0.65"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <path d={chart.area} fill="url(#dealTrendFill)" />
                  <path d={chart.line} fill="none" stroke={vv.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <circle cx={chart.last.x} cy={chart.last.y} r="5" fill={vv.color} />
                  <circle cx={chart.last.x} cy={chart.last.y} r="9" fill={vv.color} opacity="0.2" />
                </svg>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-[12px] font-semibold text-ink">
                <span>
                  Dönem başı <span className="text-foreground tnum">{formatTL(chart.startPrice)}</span> → bugün{' '}
                  <span className="text-foreground tnum">{formatTL(deal.price ?? 0)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span>
                    En düşük <span className="text-signal tnum">{formatTL(chart.min)}</span>
                  </span>
                  <span>
                    En yüksek <span className="text-foreground tnum">{formatTL(chart.max)}</span>
                  </span>
                  {insight && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-4 rounded-full bg-signal opacity-70" /> 90 gün dibi
                    </span>
                  )}
                </span>
              </div>
            </>
          ) : (
            <p className="mt-4 rounded-[16px] bg-surface px-4 py-6 text-center text-[12.5px] text-ink">Bu ürün için fiyat geçmişi bulunamadı.</p>
          )}
        </div>

        {/* Fırsat bilgisi */}
        <div className="ios-card mt-3.5 rounded-[24px] p-4 lg:p-5">
          <h2 className="text-[16px] font-bold tracking-[-0.02em]">Fırsat bilgisi</h2>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <InfoTile label="Kaynak" value={src.name} icon={<ExternalLink className="size-3.5" />} />
            <InfoTile label="Kategori" value={deal.category} icon={<Tag className="size-3.5" />} />
            <InfoTile label="Satıcı" value={deal.sellerCount > 0 ? `${deal.sellerCount} satıcı` : '—'} icon={<Store className="size-3.5" />} />
            <InfoTile label="Teklif" value={deal.offerText ? deal.offerText.replace(/^\+/, '') : '—'} icon={<Tag className="size-3.5" />} />
            {deal.timeText && <InfoTile label="Düşüş zamanı" value={deal.timeText} icon={<Clock className="size-3.5" />} />}
            {drop && <InfoTile label="30 gün tipik fiyatına göre indirim" value={`%${deal.dropRatio}`} icon={<TrendingDown className="size-3.5" />} tone="success" />}
            {oldPrice != null && oldPrice > (deal.price ?? 0) * 1.005 && (
              <InfoTile label="Önceki fiyat" value={formatTL(oldPrice)} icon={<CalendarClock className="size-3.5" />} />
            )}
          </dl>
        </div>

        {saved && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-signal/10 px-3.5 py-1.5 text-[12px] font-bold text-signal">
            <Check className="size-3.5" /> Kaydedilenler'de saklanıyor
          </p>
        )}

        {/* Benzer fırsatlar */}
        {related.length > 0 && onOpenRelated && (
          <section className="mt-8" aria-label="Benzer fırsatlar">
            <h2 className="text-[18px] font-bold leading-tight tracking-[-0.03em]">Benzer fırsatlar</h2>
            <p className="mt-0.5 text-[12px] text-ink">{deal.category} kategorisinden diğer fırsat ürünleri</p>
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
              {related.map((r) => (
                <div key={r.key} className="w-[170px] shrink-0 lg:w-auto">
                  <MarketDealCard deal={r} saved={false} onToggleSave={onToggleSave} onOpen={onOpenRelated} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </motion.div>
  )
}

function InfoTile({
  label,
  value,
  icon,
  wide,
  tone,
}: {
  label: string
  value: string
  icon?: ReactNode
  wide?: boolean
  tone?: 'success' | 'warn'
}) {
  return (
    <div className={cn('min-w-0 rounded-[14px] bg-surface px-3 py-2.5', wide && 'col-span-2')}>
      <dt className="flex items-center gap-1.5 truncate text-[10.5px] font-medium text-ink">
        {icon}
        <span className="truncate">{label}</span>
      </dt>
      <dd className={cn('mt-1 truncate text-[14px] font-bold leading-tight tracking-[-0.01em]', tone === 'success' && 'text-signal', tone === 'warn' && 'text-warn')}>
        {value}
      </dd>
    </div>
  )
}
