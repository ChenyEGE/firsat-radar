import { useEffect, useState, type ReactNode } from 'react'
import { MASCOT_TIPS, Radcik } from '@/components/Radcik'

/**
 * Açılış animasyonu: uygulama ilk açıldığında kısa süre görünen markalı perde.
 * Koyu yeşil zeminde dönen radar ışınları, genişleyen halkalar ve Radarcık (tarıyor duruşu).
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
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 overflow-hidden transition-opacity duration-400"
      style={{
        background: 'linear-gradient(165deg,#0f3d3e 0%,#134b4b 55%,#0c3031 100%)',
        opacity: phase === 'out' ? 0 : 1,
        pointerEvents: phase === 'out' ? 'none' : 'auto',
      }}
      role="status"
      aria-label={`${appName} açılıyor`}
    >
      <span className="rc-rays-el" aria-hidden />
      <span className="rc-ring-el" aria-hidden />
      <span className="rc-ring-el" style={{ animationDelay: '0.8s' }} aria-hidden />
      <span className="rc-ring-el" style={{ animationDelay: '1.6s' }} aria-hidden />
      <div className="rc-pop relative z-10">
        <Radcik pose="scan" size={172} />
      </div>
      <div className="relative z-10 px-8 text-center">
        <p className="rc-rise rc-rise-1 text-[34px] font-extrabold leading-none tracking-[-0.045em] text-white">{appName}</p>
        <p className="rc-rise rc-rise-2 mt-3 text-[15px] font-medium text-white/80">Gerçek indirimleri bul · sahte indirimleri gör</p>
      </div>
      <div className="rc-rise rc-rise-2 absolute bottom-12 flex items-center gap-1.5" aria-hidden>
        <span className="loading-dot bg-white" />
        <span className="loading-dot bg-white" />
        <span className="loading-dot bg-white" />
      </div>
    </div>
  )
}

/** Yüklenme ekranı: tarayan Radarcık + dönüşümlü ipucu + mesaj. */
export function LoadingScreen({ title = 'Fırsatlar taranıyor…', hint }: { title?: string; hint?: string }) {
  const [tip, setTip] = useState(() => Math.floor(Math.random() * MASCOT_TIPS.length))
  useEffect(() => {
    const id = setInterval(() => setTip((i) => (i + 1) % MASCOT_TIPS.length), 3400)
    return () => clearInterval(id)
  }, [])
  const t = MASCOT_TIPS[tip]

  return (
    <div className="animate-fade-in flex flex-col items-center justify-center px-2 pt-10 text-center lg:pt-16" role="status" aria-live="polite">
      <div className="relative flex items-center justify-center">
        <span className="pointer-events-none absolute inline-block rounded-full border-2 border-coral/25" style={{ width: 120, height: 120, animation: 'rc-ring 2.4s ease-out infinite' }} />
        <Radcik pose="scan" size={150} />
      </div>
      <p className="mt-5 text-[20px] font-bold tracking-[-0.02em] text-foreground">{title}</p>
      {hint && <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-ink">{hint}</p>}
      <div className="mt-4 flex w-full max-w-[330px] items-center gap-2.5 rounded-[18px] border border-border bg-card px-3.5 py-3 text-left shadow-[var(--shadow-card)]" aria-live="polite">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-coral/10 text-[14px] font-bold text-coral">{t.icon}</span>
        <span className="text-[12px] font-semibold leading-snug text-foreground">
          <span className="text-coral">İpucu: </span>
          {t.text}
        </span>
      </div>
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
