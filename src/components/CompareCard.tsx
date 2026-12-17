import { ArrowUpRight, AlertTriangle, CheckCircle2, Globe, Info, RefreshCw, Store, Tag } from 'lucide-react'
import { MARKETPLACES, formatDateTime, formatTL, type Product } from '@/data/types'
import { Button } from '@/components/ui/button'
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

  return (
    <div className="mt-5 min-w-0 overflow-hidden rounded-3xl border border-border bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <Globe className="size-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">Tüm satıcılar · en düşük fiyat</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink">
              Akakçe'deki satıcı listesi taranır; en düşük <strong className="font-medium text-foreground/80">kargo dahil toplam</strong>{' '}
              fiyatla karşılaştırılır.
              {compare?.updatedAt ? (
                <>
                  {' '}Son güncelleme: <span className="font-mono">{formatDateTime(compare.updatedAt)}</span>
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
            onClick={onRefresh}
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

      {best && bestTotal != null ? (
        <>
          <div
            className={cn(
              'mb-4 rounded-2xl border p-4',
              isCheaper ? 'border-warn/35 bg-warn/[0.06]' : 'border-signal/30 bg-signal/[0.04]',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isCheaper ? <AlertTriangle className="size-4 text-warn" /> : <CheckCircle2 className="size-4 text-signal" />}
                <span className={cn('font-medium', isCheaper ? 'text-warn' : 'text-signal')}>
                  {isCheaper ? 'Daha ucuza satan satıcı var' : 'En düşük fiyat sende'}
                </span>
              </div>
              <span className={cn('font-mono text-xl font-semibold', isCheaper ? 'text-warn' : 'text-signal')}>
                {formatTL(bestTotal)}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink">
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 font-medium text-amber-500">
                <Tag className="size-3" /> Akakçe
              </span>
              {best.seller && (
                <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 font-medium text-foreground/85">
                  <Store className="size-3" /> {best.seller}
                </span>
              )}
              {best.price !== bestTotal && (
                <span className="text-ink/70">
                  {formatTL(Number(best.price))} + {formatTL(Number(best.shipping || 0))} kargo
                </span>
              )}
              {compare?.akakce?.url && (
                <a
                  href={compare.akakce.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-foreground/80 underline decoration-border underline-offset-4 hover:text-foreground"
                >
                  Akakçe'de aç <ArrowUpRight className="size-3" />
                </a>
              )}
            </div>
            {compare?.akakce?.name && (
              <p className="mt-2 truncate text-[11px] text-ink/70">Eşleşen ürün: {compare.akakce.name}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-3 text-xs">
              <span className="text-ink/70">
                Bu sayfadaki fiyat: <span className="font-mono text-foreground/90">{formatTL(product.currentPrice)}</span>
              </span>
              {isCheaper ? (
                <span className="font-mono text-warn">
                  · {formatTL(diff)} (%{diffPct}) daha ucuz
                </span>
              ) : (
                <span className="font-mono text-signal">· şu an en iyi fiyat</span>
              )}
              {sellerCount ? (
                <span className="text-ink/70">
                  · Akakçe'de <span className="font-mono text-foreground/80">{sellerCount}</span> satıcı içinde en ucuz
                </span>
              ) : null}
            </div>
          </div>

          {sellers.length > 0 && (
            <>
              {/* Mobil: kompakt satıcı listesi */}
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:hidden">
                <div className="flex items-center justify-between gap-2 bg-surface-2 px-3 py-2 text-[10px] uppercase tracking-[0.08em] text-ink">
                  <span>Satıcı</span>
                  <span>Toplam (kargo dahil)</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium"
                    style={{ background: market.bg, color: market.color }}
                  >
                    {market.name} <span className="text-[9px] opacity-70">(bu sayfa)</span>
                  </span>
                  <span className={cn('font-mono text-sm tnum', !isCheaper && 'font-semibold text-signal')}>
                    {formatTL(product.currentPrice)}
                  </span>
                </div>
                {sellers.map((item, i) => {
                  const total = Number(item.total ?? item.price)
                  const isBest = i === 0
                  return (
                    <div
                      key={`${item.seller || item.site}-m-${i}`}
                      className={cn('flex items-center justify-between gap-2 px-3 py-2.5', isBest && 'bg-signal/[0.05]')}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium">
                          {item.seller || (item.site === 'cimri' ? 'Cimri' : 'Akakçe')}
                          {isBest && <span className="ml-1.5 text-[10px] font-semibold text-signal">en ucuz</span>}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-ink">
                          {formatTL(Number(item.price))}{' '}
                          {Number(item.shipping || 0) > 0 ? (
                            <span className="text-warn">+ {formatTL(Number(item.shipping))} kargo</span>
                          ) : (
                            <span className="text-signal">ücretsiz kargo</span>
                          )}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 font-mono text-sm tnum',
                          isBest ? 'font-semibold text-signal' : total < product.currentPrice ? 'text-warn' : 'text-ink',
                        )}
                      >
                        {formatTL(total)}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Masaüstü: tablo */}
              <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface sm:block">
                <table className="w-full text-sm">
                  <thead className="bg-surface-2 text-[11px] uppercase tracking-[0.08em] text-ink">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-medium">Satıcı</th>
                      <th className="px-3 py-2.5 text-right font-medium">Fiyat</th>
                      <th className="px-3 py-2.5 text-right font-medium">Kargo</th>
                      <th className="px-3 py-2.5 text-right font-medium">Toplam</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border">
                      <td className="px-3 py-2.5">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium"
                          style={{ background: market.bg, color: market.color }}
                        >
                          {market.name}
                        </span>
                        <span className="ml-1.5 text-[10px] text-ink">(bu sayfa)</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tnum">{formatTL(product.currentPrice)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs text-ink">—</td>
                      <td
                        className={cn(
                          'px-3 py-2.5 text-right font-mono tnum',
                          !isCheaper && 'font-semibold text-signal',
                        )}
                      >
                        {formatTL(product.currentPrice)}
                      </td>
                    </tr>
                    {sellers.map((item, i) => {
                      const total = Number(item.total ?? item.price)
                      const isBest = i === 0
                      return (
                        <tr key={`${item.seller || item.site}-${i}`} className={cn('border-t border-border', isBest && 'bg-signal/[0.05]')}>
                          <td className="px-3 py-2.5">
                            <span className="inline-flex max-w-[190px] items-center gap-1.5 truncate rounded-md px-2 py-1 text-xs font-medium">
                              {item.seller || (item.site === 'cimri' ? 'Cimri' : 'Akakçe')}
                            </span>
                            {isBest && <span className="ml-1 text-[10px] font-semibold text-signal">en ucuz</span>}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tnum">{formatTL(Number(item.price))}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs tnum">
                            {Number(item.shipping || 0) > 0 ? (
                              <span className="text-warn">+{formatTL(Number(item.shipping))}</span>
                            ) : (
                              <span className="text-signal">Ücretsiz</span>
                            )}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-2.5 text-right font-mono tnum',
                              isBest ? 'font-semibold text-signal' : total < product.currentPrice ? 'text-warn' : 'text-ink',
                            )}
                          >
                            {formatTL(total)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-surface-2 px-4 py-6 text-center">
          <p className="text-sm text-foreground/80">Bu ürün için güvenilir bir fiyat karşılaştırması bulunamadı.</p>
          <p className="mt-1 text-xs text-ink">
            {standalone
              ? 'Akakçe eşleşmesi ürün adı ve varyantına göre yapılır; emin olunamayan ürünlerde yanlış fiyat gösterilmez.'
              : '"Fiyatları sorgula" ile akakce.com üzerinden tüm satıcılar yeniden taranır.'}
          </p>
        </div>
      )}

      <p className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3.5 text-[11px] leading-relaxed text-ink">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        <span>
          Akakçe ürün sayfasındaki satıcı listesinden (Amazon Türkiye, n11, Hepsiburada, Pttavm, Pazarama...) fiyat +
          kargo çekilir; karşılaştırma <strong className="font-medium text-foreground/80">kargo dahil toplam</strong> üzerinden
          yapılır. Varyant (renk/beden) eşleşmesi ürün sayfasındaki renk seçenekleriyle doğrulanır; kılıf/filtre gibi
          aksesuarlar elenir. Daha ucuz satıcı varsa ürün otomatik "şüpheli indirim" sayılır.
        </span>
      </p>
    </div>
  )
}
