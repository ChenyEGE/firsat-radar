import type { InputHTMLAttributes, ReactNode } from 'react'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Sol taraftaki ikon */
  leading?: ReactNode
  /** Sağ taraftaki aksiyon (temizle, gönder…) */
  trailing?: ReactNode
  invalid?: boolean
}

/** Metin alanı: yumuşak köşeli, odakta vurgu halkası. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { leading, trailing, invalid, className, ...rest },
  ref,
) {
  return (
    <div
      className={cn(
        'flex h-11 items-center gap-2 rounded-full bg-surface px-4 ring-1 ring-border transition-shadow focus-within:ring-2',
        invalid ? 'ring-hot/60 focus-within:ring-hot' : 'focus-within:ring-coral/60',
        className,
      )}
    >
      {leading && <span className="inline-flex shrink-0 items-center text-ink [&_svg]:size-4">{leading}</span>}
      <input
        ref={ref}
        className="h-full w-full min-w-0 bg-transparent text-[14px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-ink/80"
        {...rest}
      />
      {trailing}
    </div>
  )
})
