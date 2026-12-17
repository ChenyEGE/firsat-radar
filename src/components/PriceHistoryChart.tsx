import { useEffect, useMemo, useState } from 'react'
import { StockChart } from '@highcharts/react/Stock'
import type { ChartOptions } from '@highcharts/react/Stock'
import { AreaSeries } from '@highcharts/react/series/Area'
import type { Product } from '@/data/types'

const DAY = 86_400_000

interface PriceHistoryChartProps {
  product: Product
  rangeDays: 30 | 90 | 180
}

/**
 * Tarih bazlı fiyat geçmişi (Highcharts Stock).
 * Noktalar günlük kapanış fiyatlarıdır; kesikli çizgiler seçili aralığın
 * en düşük fiyatını ve medyanını gösterir.
 */
export function PriceHistoryChart({ product, rangeDays }: PriceHistoryChartProps) {
  // Dar ekranlarda grafik etiketleri çakışmasın: medyan etiketi gizlenir, y ekseni etiketleri sadeleşir
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const onChange = () => setNarrow(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const { data, low, median, lineColor } = useMemo(() => {
    const lastT = product.history[product.history.length - 1].t
    const cutoff = lastT - (rangeDays - 1) * DAY
    const filtered = product.history.filter((p) => p.t >= cutoff)
    const prices = filtered.map((p) => p.price)
    const sorted = [...prices].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const med = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
    const color = product.verdict === 'real' ? '#b8f24a' : product.verdict === 'unverified' ? '#7fb8ff' : '#ffb547'
    return {
      data: filtered.map((p) => [p.t, p.price] as [number, number]),
      low: Math.min(...prices),
      median: med,
      lineColor: color,
    }
  }, [product, rangeDays])

  const options: ChartOptions = {
    chart: {
      backgroundColor: 'transparent',
      height: narrow ? 300 : 340,
      spacing: narrow ? [14, 6, 6, 4] : [18, 10, 8, 8],
      animation: { duration: 450 },
    },
    lang: {
      thousandsSep: '.',
      decimalPoint: ',',
      shortMonths: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
      months: [
        'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
      ],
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
      lineColor: 'rgba(255,255,255,0.08)',
      tickColor: 'rgba(255,255,255,0.08)',
      tickLength: 4,
      crosshair: { width: 1, color: 'rgba(255,255,255,0.28)', dashStyle: 'Dash' },
      labels: {
        style: { color: '#8a94a2', fontSize: '11px' },
      },
      dateTimeLabelFormats: {
        day: '%e %b',
        week: '%e %b',
        month: '%b %y',
        year: '%Y',
      },
    },
    yAxis: {
      title: { text: undefined },
      gridLineColor: 'rgba(255,255,255,0.055)',
      tickAmount: 4,
      labels: {
        style: { color: '#8a94a2', fontSize: '11px' },
        align: 'left',
        x: 4,
        format: '{value:,.0f} ₺',
      },
      plotLines: [
        {
          value: low,
          color: 'rgba(255,255,255,0.45)',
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
            style: { color: '#c8d0da', fontSize: narrow ? '9px' : '10px', fontWeight: '500' },
          },
        },
        {
          value: median,
          color: 'rgba(138,148,162,0.55)',
          width: 1,
          dashStyle: 'Dot',
          zIndex: 2,
          label: {
            text: narrow ? '' : `Medyan ${new Intl.NumberFormat('tr-TR').format(Math.round(median))} ₺`,
            align: 'right',
            x: -8,
            y: -6,
            style: { color: '#8a94a2', fontSize: '10px', fontWeight: '500' },
          },
        },
      ],
    },
    tooltip: {
      backgroundColor: 'rgba(13,18,24,0.96)',
      borderColor: 'rgba(255,255,255,0.12)',
      borderRadius: 10,
      borderWidth: 1,
      padding: 12,
      shadow: false,
      useHTML: true,
      xDateFormat: '%d %B %Y',
      pointFormat:
        "<span style=\"color:#8a94a2;font-size:11px\">Günlük fiyat</span><br/><span style=\"color:#f1f4ef;font-size:15px;font-weight:600\">{point.y:,.0f} ₺</span>",
      style: { color: '#f1f4ef', fontSize: '12px' },
    },
    plotOptions: {
      area: {
        lineWidth: 2.4,
        fillOpacity: 0.1,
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
      key={`${product.id}-${rangeDays}-${narrow ? 'n' : 'w'}`}
      options={options}
      containerProps={{ style: { width: '100%', height: narrow ? '300px' : '340px' } }}
    >
      <AreaSeries name="Fiyat" data={data} color={lineColor} />
    </StockChart>
  )
}

