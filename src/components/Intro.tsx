import { useEffect, useState, type ReactNode } from 'react'
import { Radar } from 'lucide-react'

/** Radar ikonu + dönen tarama süpürmesi (açılış ve yüklenme ekranlarında ortak) */
export function RadarGlyph({ size = 96, tone = 'accent' }: { size?: number; tone?: 'accent' | 'light' }) {
  const fg = tone === 'light' ? '#ffffff' : 'var(--coral)'
  const bg = tone === 'light' ? 'rgba(255,255,255,0.14)' : 'color-mix(in srgb, var(--coral) 14%, transparent)'
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <span className="intro-ring absolute inset-0 rounded-full border-2" style={{ borderColor: fg, opacity: 0.5 }} />
      <span className="intro-ring absolute inset-0 rounded-full border-2" style={{ borderColor: fg, animationDelay: '0.6s', opacity: 0.4 }} />
      <span className="intro-ring absolute inset-0 rounded-full border-2" style={{ borderColor: fg, animationDelay: '1.2s', opacity: 0.3 }} />
      <span
        className="relative flex items-center justify-center rounded-[30%] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.45)]"
        style={{ width: size * 0.72, height: size * 0.72, background: bg, border: `1.5px solid ${fg}55` }}
      >
        <Radar style={{ width: size * 0.42, height: size * 0.42, color: fg }} strokeWidth={2.2} />
        <span
          className="radar-spin absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${fg}66 40deg, transparent 90deg)`,
            maskImage: 'radial-gradient(circle, transparent 18%, #000 70%)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 18%, #000 70%)',
          }}
        />
      </span>
    </span>
  )
}

/**
 * Açılış animasyonu: uygulama ilk açıldığında kısa süre görünen markalı perde.
 * ~1,7 sn sonra yumuşakça kaybolur; oturum boyunca bir kez oynar.
 */
export function IntroSplash({ appName }: { appName: string }) {
  const [phase, setPhase] = useState<'in' | 'out' | 'done'>('in')

  useEffect(() => {
    const out = setTimeout(() => setPhase('out'), 1500)
    const done = setTimeout(() => setPhase('done'), 1900)
    return () => {
      clearTimeout(out)
      clearTimeout(done)
    }
  }, [])

  if (phase === 'done') return null

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 transition-opacity duration-400"
      style={{ background: 'var(--sky)', opacity: phase === 'out' ? 0 : 1, pointerEvents: phase === 'out' ? 'none' : 'auto' }}
      role="status"
      aria-label={`${appName} açılıyor`}
    >
      <div className="intro-logo">
        <RadarGlyph size={128} tone="light" />
      </div>
      <div className="px-8 text-center">
        <p className="intro-text text-[34px] font-extrabold leading-none tracking-[-0.045em] text-white">{appName}</p>
        <p className="intro-sub mt-3 text-[15px] font-medium text-white/80">Gerçek indirimleri bul · sahte indirimleri gör</p>
      </div>
      <div className="intro-sub absolute bottom-12 flex items-center gap-1.5" aria-hidden>
        <span className="loading-dot bg-white" />
        <span className="loading-dot bg-white" />
        <span className="loading-dot bg-white" />
      </div>
    </div>
  )
}

/** Yüklenme ekranı: veri gelene kadar dönen radar + büyük yazılı mesaj. */
export function LoadingScreen({ title = 'Fırsatlar hazırlanıyor…', hint }: { title?: string; hint?: string }) {
  return (
    <div className="animate-fade-in flex flex-col items-center justify-center px-6 py-16 text-center" role="status" aria-live="polite">
      <RadarGlyph size={112} />
      <p className="mt-6 text-[20px] font-bold tracking-[-0.02em] text-foreground">{title}</p>
      {hint && <p className="mt-2 max-w-xs text-[14px] leading-relaxed text-ink">{hint}</p>}
      <div className="mt-4 flex items-center gap-1.5" aria-hidden>
        <span className="loading-dot" />
        <span className="loading-dot" />
        <span className="loading-dot" />
      </div>
    </div>
  )
}

/** Kart iskeleti: yüklenirken gerçek kartın yerini tutar. */
export function DealSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="ios-card rounded-[20px] p-2" aria-hidden>
      <div className="ds-skeleton w-full rounded-[15px]" style={{ aspectRatio: compact ? '1 / 1' : '4 / 3' }} />
      <div className="space-y-2 px-1 pb-1 pt-2.5">
        <div className="ds-skeleton h-3.5 w-[88%] rounded-full" />
        <div className="ds-skeleton h-3.5 w-[60%] rounded-full" />
        <div className="ds-skeleton mt-2 h-6 w-[45%] rounded-full" />
        <div className="ds-skeleton h-3 w-[70%] rounded-full" />
      </div>
    </div>
  )
}

export function IntroGate({ appName, children }: { appName: string; children: ReactNode }) {
  return (
    <>
      <IntroSplash appName={appName} />
      {children}
    </>
  )
}
