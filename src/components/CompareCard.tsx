import { ArrowUpRight, CheckCircle2, Globe, Info, RefreshCw, Store, TriangleAlert } from 'lucide-react'
import { MARKETPLACES, formatDateTime, formatTL, type Product } from '@/data/types'
import { cn } from '@/lib/utils'

interface CompareCardProps {
  product: Product
  standalone: boolean
  comparing: boolean
  compareError: string | null
  onRefresh: () => void
}

/** Akakçe tüm satıcılar karşılaştırması: en düşük fiyat + satıcı listesi (kargo dahil toplam) */
export function CompareCard({ product, standalone, comparing, compareError, onRefresh }: CompareCardProps) {
  const compare = product.priceCompare
  const best = compare?.best
  const bestTotal = best ? Number(best.total ?? best.price) : null
  const isCheaper = bestTotal != null && bestTotal < product.currentPrice * 0.99
  const diff = bestTotal != null ? product.currentPrice - bestTotal : 0
  const diffPct = bestTotal ? Math.round((diff / product.currentPrice) * 100) : 0
  const market = MARKETPLACES[product.marketplace]
  const sellers = (compare?.all || []).slice().sort((a, b) => Number(a.total ?? a.price) - Number(b.total ?? b.price))
  const sellerCount = compare?.akakce?.sellerCount
  const accent = isCheaper ? 'var(--warn)' : 'var(--signal)'
  const rows = [
    {
      key: 'current',
      name: market.name,
      hint: 'bu sayfa',
      color: market.color,
      price: product.currentPrice,
      shipping: 0,
      total: product.currentPrice,
      isCurrent: true,
      isBest: false,
    },
    ...sellers.map((item, i) => ({
      key: `${item.seller || item.site}-${i}`,
      name: item.seller || (item.site === 'cimri' ? 'Cimri' : 'Akakçe'),
      hint: '',
      color: item.site === 'cimri' ? '#e5484d' : '#f59e0b',
      price: Number(item.price),
      shipping: Number(item.shipping || 0),
      total: Number(item.total ?? item.price),
      isCurrent: false,
      isBest: i === 0,
    })),
  ]
  if (bestTotal != null) {
    // En iyi satıcı, bu sayfadan (mevcut satıcı) daha ucuzsa "en ucuz" işaretini koru
    const anyBest = rows.some((r) => r.isBest)
    if (!anyBest) {
      for (const r of rows) {
        if (r.total === bestTotal && !r.isCurrent) {
          r.isBest = true
          break
        }
      }
    }
  }

  return (
    <section className="ios-card min-w-0 overflow-hidden rounded-[24px] p-3.5 lg:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[13px] bg-coral/10 text-coral">
            <Globe className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-[-0.03em] lg:text-[16.5px]">Tüm satıcılar · en düşük fiyat</h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink">
              Akakçe'deki satıcı listesi taranır; en düşük <strong className="font-semibold text-foreground/85">kargo dahil toplam</strong>{' '}
              fiyatla karşılaştırılır.
              {compare?.updatedAt ? <> Son güncelleme: {formatDateTime(compare.updatedAt)}</> : ' · Henüz sorgulanmadı'}
            </p>
          </div>
        </div>
        {!standalone && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={comparing}
            className="press inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-full bg-foreground px-3.5 text-[11px] font-bold text-background disabled:opacity-60"
          >
            <RefreshCw className={cn('size-3.5', comparing && 'animate-spin')} />
            {comparing ? 'Sorgulanıyor…' : compare ? 'Yenile' : 'Fiyatları sorgula'}
          </button>
        )}
      </div>

      {compareError && (
        <p className="mb-3 rounded-2xl border border-hot/30 bg-hot/[0.06] px-3.5 py-2.5 text-[12px] text-hot">
          Karşılaştırma alınamadı: {compareError}
        </p>
      )}

      {best && bestTotal != null ? (
        <>
          <div
            className="mb-3 rounded-[18px] p-3.5"
            style={{ background: `color-mix(in srgb, ${accent} 9%, transparent)` }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isCheaper ? <TriangleAlert className="size-4" style={{ color: accent }} /> : <CheckCircle2 className="size-4" style={{ color: accent }} />}
                <span className="text-[12.5px] font-bold" style={{ color: accent }}>
                  {isCheaper ? 'Daha ucuza satan satıcı var' : 'En düşük fiyat sende'}
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-600">Akakçe</span>
              </div>
              <span className="text-[20px] font-bold leading-none tracking-[-0.04em] tnum" style={{ color: accent }}>
                {formatTL(isCheaper ? bestTotal : product.currentPrice)}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink">
              {!isCheaper ? (
                <span>
                  Akakçe'deki en düşük: <span className="font-semibold text-foreground tnum">{formatTL(bestTotal)}</span>
                  {best.seller ? ` · ${best.seller}` : ''}
                </span>
              ) : (
                <>
                  {best.seller && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 font-semibold text-foreground/90 ring-1 ring-border">
                      <Store className="size-3.5" /> {best.seller}
                    </span>
                  )}
                  {best.price !== bestTotal && (
                    <span>
                      {formatTL(Number(best.price))} + {formatTL(Number(best.shipping || 0))} kargo
                    </span>
                  )}
                </>
              )}
              {compare?.akakce?.url && (
                <a
                  href={compare.akakce.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-coral underline-offset-4 hover:underline"
                >
                  Akakçe'de aç <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </div>
            {compare?.akakce?.name && <p className="mt-2 truncate text-[11px] text-ink/80">Eşleşen ürün: {compare.akakce.name}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/70 pt-3 text-[12px]">
              <span className="text-ink">
                Bu sayfadaki fiyat: <span className="font-semibold text-foreground tnum">{formatTL(product.currentPrice)}</span>
              </span>
              {isCheaper ? (
                <span className="font-bold" style={{ color: accent }}>
                  · {formatTL(diff)} (%{diffPct}) daha ucuz
                </span>
              ) : (
                <span className="font-bold text-signal">· şu an en iyi fiyat</span>
              )}
              {sellerCount ? (
                <span className="text-ink">
                  · Akakçe'de <span className="font-semibold text-foreground tnum">{sellerCount}</span> satıcı içinde en ucuz
                </span>
              ) : null}
            </div>
          </div>

          {rows.length > 1 && (
            <div className="overflow-hidden rounded-[18px] bg-surface">
              <div className="flex items-center justify-between px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink">
                <span>Satıcı</span>
                <span>Toplam (kargo dahil)</span>
              </div>
              {rows.map((r) => (
                <div
                  key={r.key}
                  className={cn(
                    'flex items-center justify-between gap-3 border-t border-border/60 px-3.5 py-2.5',
                    r.isBest && 'bg-signal/[0.07]',
                    r.isCurrent && 'bg-card',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                        r.isBest ? 'bg-signal text-signal-foreground' : 'bg-card text-ink ring-1 ring-border',
                      )}
                    >
                      {r.isBest ? <CheckCircle2 className="size-4" /> : <span className="size-2 rounded-full" style={{ background: r.color }} />}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-[12.5px] font-semibold">
                        {r.name}
                        {r.isCurrent && <span className="rounded-full bg-coral/10 px-1.5 py-0.5 text-[9.5px] font-bold text-coral">bu sayfa</span>}
                        {r.isBest && <span className="rounded-full bg-signal/15 px-1.5 py-0.5 text-[9.5px] font-bold text-signal">en ucuz</span>}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink">
                        {formatTL(r.price)}{' '}
                        {r.shipping > 0 ? <span className="text-warn">+ {formatTL(r.shipping)} kargo</span> : <span className="text-signal/90">ücretsiz kargo</span>}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 text-[13.5px] font-bold tnum',
                      r.isBest ? 'text-signal' : r.total < product.currentPrice ? 'text-warn' : 'text-foreground',
                    )}
                  >
                    {formatTL(r.total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-[18px] border border-dashed border-border bg-surface px-4 py-6 text-center">
          <p className="text-[14px] font-semibold text-foreground/85">Bu ürün için güvenilir bir fiyat karşılaştırması bulunamadı.</p>
          <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-ink">
            {standalone
              ? 'Akakçe eşleşmesi ürün adı ve varyantına göre yapılır; emin olunamayan ürünlerde yanlış fiyat gösterilmez.'
              : '"Fiyatları sorgula" ile akakce.com üzerinden tüm satıcılar yeniden taranır.'}
          </p>
        </div>
      )}

      <p className="mt-3 flex items-start gap-2 rounded-[18px] bg-surface p-3.5 text-[11px] leading-relaxed text-ink">
        <Info className="mt-0.5 size-3.5 shrink-0 text-coral" />
        <span>
          Akakçe ürün sayfasındaki satıcı listesinden (Amazon Türkiye, n11, Hepsiburada, Pttavm, Pazarama...) fiyat +
          kargo çekilir; karşılaştırma <strong className="font-semibold text-foreground/85">kargo dahil toplam</strong> üzerinden
          yapılır. Varyant (renk/beden) eşleşmesi ürün sayfasındaki renk seçenekleriyle doğrulanır; kılıf/filtre gibi
          aksesuarlar elenir. Daha ucuz satıcı varsa ürün otomatik "şüpheli indirim" sayılır.
        </span>
      </p>
    </section>
  )
}
