import type { PricePoint, Verdict } from '@/data/types'

interface SparklineProps {
  history: PricePoint[]
  verdict: Verdict
  className?: string
  width?: number
  height?: number
}

/** Son 30 günün fiyat seyri — kart içi mini grafik */
export function Sparkline({ history, verdict, className, width = 112, height = 36 }: SparklineProps) {
  const data = history.slice(-30)
  const prices = data.map((p) => p.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const span = max - min || 1
  const pad = 3
  const stepX = (width - pad * 2) / (data.length - 1)
  const points = data
    .map((p, i) => {
      const x = pad + i * stepX
      const y = pad + (1 - (p.price - min) / span) * (height - pad * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  const color = verdict === 'real' ? '#b8f24a' : verdict === 'unverified' ? '#7fb8ff' : '#ffb547'
  const lastX = width - pad
  const lastY = pad + (1 - (prices[prices.length - 1] - min) / span) * (height - pad * 2)

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden
      role="presentation"
    >
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
      <circle cx={lastX} cy={lastY} r="2.6" fill={color} />
    </svg>
  )
}

