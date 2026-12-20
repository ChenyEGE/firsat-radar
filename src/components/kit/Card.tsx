import type { HTMLAttributes, LiHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Padding = 'none' | 'sm' | 'md' | 'lg'

const PADDING: Record<Padding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
}

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Yarı saydam cam yüzey (üst bar, yüzen parçalar) */
  glass?: boolean
  /** Tıklanabilir kart: basılma + hover kalkma efekti */
  interactive?: boolean
  padding?: Padding
  as?: 'div' | 'section' | 'article' | 'li'
  children?: ReactNode
}

/** Yüzey kartı: 1px ince kenarlık, yumuşak köşe, hafif gölge. */
export function Card({ glass, interactive, padding = 'none', as = 'div', className, children, ...rest }: CardProps) {
  const cls = cn(
    glass ? 'ds-glass' : 'ios-card',
    'relative min-w-0 rounded-[20px]',
    interactive && 'press ds-focus cursor-pointer text-left hover:-translate-y-0.5 focus-visible:outline-none',
    PADDING[padding],
    className,
  )
  if (as === 'li') return <li className={cls} {...(rest as LiHTMLAttributes<HTMLLIElement>)}>{children}</li>
  if (as === 'section') return <section className={cls} {...rest}>{children}</section>
  if (as === 'article') return <article className={cls} {...rest}>{children}</article>
  return <div className={cls} {...rest}>{children}</div>
}
