import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  /** Sağ tarafta ek içerik */
  children?: ReactNode
}

/**
 * Açma/kapama anahtarı. Görsel 51×31, tıklanabilir alan 44 px yüksekliğinde.
 * Stil `.ios-switch` sınıfından (index.css) gelir, renk var(--coral).
 */
export function Switch({ checked, onChange, label, disabled, children }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="press ds-focus -my-1.5 inline-flex min-h-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
    >
      <span className="ios-switch block" data-on={checked} />
      {children}
    </button>
  )
}

export interface SegmentedProps<T extends string> {
  value: T
  onChange: (next: T) => void
  options: { value: T; label: ReactNode; color?: string }[]
  ariaLabel: string
  className?: string
}

/** Parçalı seçici (Tümü / Gerçek / Şüpheli / Doğrulanmadı). */
export function Segmented<T extends string>({ value, onChange, options, ariaLabel, className }: SegmentedProps<T>) {
  return (
    <div className={cn('no-scrollbar flex gap-1.5 overflow-x-auto', className)} role="tablist" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'press ds-focus inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold leading-none transition-colors',
              active ? 'bg-foreground text-background' : 'bg-card text-foreground ring-1 ring-border',
            )}
            style={!active && o.color ? { color: o.color } : undefined}
          >
            {o.color && <span className="size-1.5 rounded-full" style={{ background: o.color }} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
