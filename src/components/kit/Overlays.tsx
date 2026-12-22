import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children?: ReactNode
  /** Alt kısımda sabit kalan aksiyonlar */
  footer?: ReactNode
  /** Daha geniş panel (uzun liste pencereleri için) */
  wide?: boolean
}

/**
 * Alttan açılan sayfa: karartma + yukarı kayan panel, Escape / karartmaya dokunma ile kapanır.
 * Görsel olarak WebView içinde çalışır; gövde kaydırması açıkken kilitlenir.
 */
export function BottomSheet({ open, onClose, title, description, children, footer, wide }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Kapat"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 cursor-default bg-[var(--scrim)] backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`animate-sheet-up ds-focus relative flex max-h-[86svh] w-full ${wide ? 'max-w-[640px]' : 'max-w-[560px]'} flex-col rounded-t-[28px] bg-card shadow-[var(--shadow-sheet)] outline-none ring-1 ring-border`}
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink/30" aria-hidden />
        <div className="flex items-start gap-3 px-5 pb-2 pt-3">
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-[18px] font-bold leading-tight tracking-[-0.03em]">{title}</h2>}
            {description && <p className="mt-1 text-[12.5px] leading-relaxed text-ink">{description}</p>}
          </div>
          <button
            type="button"
            aria-label="Kapat"
            onClick={onClose}
            className="press ds-focus -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-surface"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-border px-5 pb-4 pt-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Çıkış onayı gibi basit onay penceresi (BottomSheet üzerine kurulu). */
export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Onayla',
  cancelLabel = 'Vazgeç',
  danger,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      description={message}
      footer={
        <>
          <button type="button" onClick={onClose} className="press ds-focus h-11 rounded-full px-5 text-[13px] font-bold text-ink hover:bg-surface">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              'press ds-focus h-11 rounded-full px-6 text-[13px] font-bold',
              danger ? 'bg-hot text-hot-foreground' : 'bg-coral text-coral-foreground',
            )}
          >
            {confirmLabel}
          </button>
        </>
      }
    />
  )
}

/** Kısa süreli alt bildirim (toast). */
export function Toast({ message, onDone, ms = 2600 }: { message: string | null; onDone: () => void; ms?: number }) {
  const [shown, setShown] = useState<string | null>(message)
  useEffect(() => {
    setShown(message)
    if (!message) return
    const t = setTimeout(() => {
      setShown(null)
      onDone()
    }, ms)
    return () => clearTimeout(t)
  }, [message, ms, onDone])

  if (!shown) return null
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex justify-center px-4 lg:bottom-8">
      <div className="animate-toast-in pointer-events-auto rounded-full bg-foreground px-4 py-2.5 text-[12.5px] font-semibold text-background shadow-[var(--shadow-float)]" role="status" aria-live="polite">
        {shown}
      </div>
    </div>,
    document.body,
  )
}
