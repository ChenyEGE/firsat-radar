import { useEffect, useMemo, useState } from 'react'
import { StockChart } from '@highcharts/react/Stock'
import type { ChartOptions } from '@highcharts/react/Stock'
import { AreaSeries } from '@highcharts/react/series/Area'
import type { Product } from '@/data/types'

const DAY = 86_400_000

interface PriceHistoryChartProps {
  product: Product
  rangeDays: 30 | 90 | 180
  /** Tema değişince grafik yeniden çizilir */
  theme?: string
}

/**
 * Tarih bazlı fiyat geçmişi (Highcharts Stock).
 * Renkler aktif temanın CSS değişkenlerinden okunur (açık/koyu tema uyumu).
 */
export function PriceHistoryChart({ product, rangeDays, theme }: PriceHistoryChartProps) {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const onChange = () => setNarrow(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const { data, low, median, lineColor, c } = useMemo(() => {
    const lastT = product.history[product.history.length - 1].t
    const cutoff = lastT - (rangeDays - 1) * DAY
    const filtered = product.history.filter((p) => p.t >= cutoff)
    const prices = filtered.map((p) => p.price)
    const sorted = [...prices].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const med = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
    const cs = getComputedStyle(document.documentElement)
    const read = (n: string, fb: string) => cs.getPropertyValue(n).trim() || fb
    const isDark = document.documentElement.classList.contains('dark')
    const colors = {
      line:
        product.verdict === 'real' ? read('--signal', '#b8f24a') : product.verdict === 'unverified' ? read('--info', '#7fb8ff') : read('--warn', '#ffb547'),
      ink: read('--ink', '#8a94a2'),
      foreground: read('--foreground', '#f1f4ef'),
      border: read('--border', 'rgba(255,255,255,0.1)'),
      grid: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(10,30,60,0.08)',
      crosshair: isDark ? 'rgba(255,255,255,0.3)' : 'rgba(10,30,60,0.25)',
      tooltipBg: read('--glass-strong', isDark ? 'rgba(13,18,24,0.96)' : 'rgba(255,255,255,0.96)'),
      lowLine: isDark ? 'rgba(255,255,255,0.45)' : 'rgba(10,30,60,0.4)',
      lowText: isDark ? '#c8d0da' : '#334155',
    }
    return {
      data: filtered.map((p) => [p.t, p.price] as [number, number]),
      low: Math.min(...prices),
      median: med,
      lineColor: colors.line,
      c: colors,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, rangeDays, theme])

  const options: ChartOptions = {
    chart: {
      backgroundColor: 'transparent',
      height: narrow ? 290 : 330,
      spacing: narrow ? [14, 6, 6, 4] : [18, 10, 8, 8],
      animation: { duration: 350 },
    },
    lang: {
      thousandsSep: '.',
      decimalPoint: ',',
      shortMonths: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
      months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
    },
    credits: { enabled: false },
    rangeSelector: { enabled: false },
    navigator: { enabled: false },
    scrollbar: { enabled: false },
    title: { text: undefined },
    subtitle: { text: undefined },
    colors: [lineColor],
    xAxis: {
      type: 'datetime',
      lineColor: 'transparent',
      tickColor: 'transparent',
      tickLength: 4,
      crosshair: { width: 1, color: c.crosshair, dashStyle: 'Dash' },
      labels: { style: { color: c.ink, fontSize: '11px' } },
      dateTimeLabelFormats: { day: '%e %b', week: '%e %b', month: '%b %y', year: '%Y' },
    },
    yAxis: {
      title: { text: undefined },
      gridLineColor: c.grid,
      tickAmount: 4,
      labels: {
        style: { color: c.ink, fontSize: '11px' },
        align: 'left',
        x: 4,
        format: '{value:,.0f} ₺',
      },
      plotLines: [
        {
          value: low,
          color: c.lowLine,
          width: 1,
          dashStyle: 'ShortDash',
          zIndex: 3,
          label: {
            text: narrow
              ? `Dip ${new Intl.NumberFormat('tr-TR').format(Math.round(low))} ₺`
              : `Dönem dibi ${new Intl.NumberFormat('tr-TR').format(Math.round(low))} ₺`,
            align: 'left',
            x: 8,
            y: -6,
            style: { color: c.lowText, fontSize: narrow ? '9px' : '10px', fontWeight: '500' },
          },
        },
        {
          value: median,
          color: c.ink,
          width: 1,
          dashStyle: 'Dot',
          zIndex: 2,
          label: {
            text: narrow ? '' : `Medyan ${new Intl.NumberFormat('tr-TR').format(Math.round(median))} ₺`,
            align: 'right',
            x: -8,
            y: -6,
            style: { color: c.ink, fontSize: '10px', fontWeight: '500' },
          },
        },
      ],
    },
    tooltip: {
      backgroundColor: c.tooltipBg,
      borderColor: c.border,
      borderRadius: 14,
      borderWidth: 1,
      padding: 12,
      shadow: false,
      useHTML: true,
      xDateFormat: '%d %B %Y',
      pointFormat:
        '<span style="color:' +
        c.ink +
        ';font-size:11px">Günlük fiyat</span><br/><span style="color:' +
        c.foreground +
        ';font-size:15px;font-weight:700">{point.y:,.0f} ₺</span>',
      style: { color: c.foreground, fontSize: '12px' },
    },
    plotOptions: {
      area: {
        lineWidth: 2.6,
        fillOpacity: 0.12,
        marker: {
          enabled: false,
          radius: 4,
          states: { hover: { enabled: true, radius: 4, fillColor: lineColor } },
        },
        states: { hover: { lineWidthPlus: 0 } },
        threshold: null,
      },
    },
  }

  return (
    <StockChart
      key={`${product.id}-${rangeDays}-${narrow ? 'n' : 'w'}-${theme || 'auto'}`}
      options={options}
      containerProps={{ style: { width: '100%', height: narrow ? '290px' : '330px' } }}
    >
      <AreaSeries name="Fiyat" data={data} color={lineColor} />
    </StockChart>
  )
}
