import type { HTMLAttributes, ReactNode } from 'react'
import { TONE, type ToneKey } from '@/theme/tokens'
import { cn } from '@/lib/utils'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ToneKey
  /** Dolgulu (koyu zemin) yerine tonlu açık zemin */
  soft?: boolean
  size?: 'sm' | 'md'
  icon?: ReactNode
  children?: ReactNode
}

/** Küçük durum/etiket hapı. Renk tonu merkezi TONE tablosundan gelir. */
export function Badge({ tone = 'neutral', soft, size = 'md', icon, className, children, ...rest }: BadgeProps) {
  const t = TONE[tone]
  return (
    <span
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1 overflow-hidden whitespace-nowrap rounded-full font-bold leading-none [&_svg]:shrink-0',
        size === 'sm' ? 'px-1.5 py-1 text-[10px] [&_svg]:size-2.5' : 'px-2.5 py-1.5 text-[11px] [&_svg]:size-3',
        soft && 'shadow-none',
        className,
      )}
      style={soft ? { background: t.soft, color: t.bg } : { background: t.bg, color: t.fg }}
      {...rest}
    >
      {icon}
      {children}
    </span>
  )
}
