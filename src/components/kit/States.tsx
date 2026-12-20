import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** İskelet yükleme bloğu (parıltılı). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('ds-skeleton rounded-[16px]', className)} />
}

export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  /** Alt aksiyon (buton vb.) */
  action?: ReactNode
  className?: string
}

/** Boş durum: ikon halkası + başlık + açıklama + aksiyon. */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('ios-card animate-rise flex flex-col items-center rounded-[24px] px-6 py-10 text-center', className)}>
      {icon && (
        <div className="flex size-12 items-center justify-center rounded-full bg-coral/10 text-coral [&_svg]:size-5" aria-hidden>
          {icon}
        </div>
      )}
      <h3 className="mt-3 text-[14.5px] font-bold tracking-[-0.02em]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-ink">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export interface SectionHeaderProps {
  title: string
  /** Başlığın altındaki tek satır özet */
  caption?: string
  /** Sağdaki aksiyonlar (buton, çip) */
  actions?: ReactNode
  className?: string
}

/** Bölüm başlığı: sol başlık + özet, sağ aksiyonlar. */
export function SectionHeader({ title, caption, actions, className }: SectionHeaderProps) {
  return (
    <div className={cn('flex items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-[18px] font-bold leading-tight tracking-[-0.035em] text-foreground lg:text-[21px]">{title}</h2>
        {caption && <p className="mt-0.5 truncate text-[11.5px] text-ink">{caption}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  )
}

export interface StatTileProps {
  value: string
  label: string
  tone?: 'accent' | 'success' | 'warning' | 'info' | 'neutral'
  className?: string
}

/** Küçük istatistik karosu (sayı + etiket). */
export function StatTile({ value, label, tone = 'neutral', className }: StatTileProps) {
  const color = tone === 'neutral' ? 'var(--foreground)' : `var(--${tone === 'accent' ? 'coral' : tone === 'success' ? 'signal' : tone === 'warning' ? 'warn' : 'info'})`
  return (
    <div className={cn('ios-card rounded-[16px] px-2 py-2.5 text-center', className)}>
      <span className="block text-[17px] font-bold leading-none tracking-[-0.03em] tnum" style={{ color }}>
        {value}
      </span>
      <span className="mt-1 block truncate text-[10px] font-medium text-ink">{label}</span>
    </div>
  )
}
