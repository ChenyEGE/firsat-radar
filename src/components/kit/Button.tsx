import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'accent' | 'dark' | 'outline' | 'ghost' | 'soft' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  /** Mercan birincil eylem */
  accent:
    'bg-coral text-coral-foreground shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--coral)_85%,transparent)] hover:brightness-[1.04] active:brightness-95',
  /** Siyah birincil eylem (ürün sayfasını aç) */
  dark: 'bg-foreground text-background hover:opacity-90',
  /** İnce çerçeveli ikincil eylem */
  outline: 'bg-card text-foreground ring-1 ring-border hover:bg-surface',
  /** Yalnızca metin/ikon */
  ghost: 'bg-transparent text-foreground hover:bg-surface',
  /** Tonlu, yumuşak zemin (çipler, etiketler) */
  soft: 'bg-surface text-foreground hover:bg-surface-2',
  danger: 'bg-hot text-hot-foreground hover:brightness-105',
}

// Dokunma hedefi: sm görsel olarak 36px, tıklanabilir alan ::after ile 44px'e çıkar (.ds-hit)
const SIZES: Record<Size, string> = {
  sm: 'ds-hit h-9 gap-1.5 px-3.5 text-[12px]',
  md: 'h-11 gap-2 px-4 text-[13px]',
  lg: 'h-12 gap-2 px-5 text-[14px]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  /** Sol tarafa ikon */
  icon?: ReactNode
  /** Sağ tarafa ikon */
  trailing?: ReactNode
  /** Tam genişlik */
  block?: boolean
  /** İşlem sürerken dönen gösterge + devre dışı */
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'accent', size = 'md', icon, trailing, block, loading, className, children, type = 'button', disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'press ds-focus inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full font-bold leading-none transition-[filter,background,opacity] disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="inline-flex size-4 shrink-0 animate-spin items-center justify-center rounded-full border-2 border-current border-t-transparent" aria-hidden />
      ) : (
        icon && <span className="inline-flex shrink-0 items-center [&_svg]:size-4">{icon}</span>
      )}
      {children}
      {trailing && <span className="inline-flex shrink-0 items-center [&_svg]:size-4">{trailing}</span>}
    </button>
  )
})

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
  /** Erişilebilirlik için zorunlu etiket */
  label: string
  icon: ReactNode
}

const ICON_SIZES = {
  sm: 'size-9 [&_svg]:size-4',
  md: 'size-11 [&_svg]:size-[18px]',
  lg: 'size-12 [&_svg]:size-5',
} as const

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { variant = 'soft', size = 'md', label, icon, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'press ds-focus inline-flex shrink-0 items-center justify-center rounded-full transition-[filter,background,opacity] disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        ICON_SIZES[size],
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  )
})
