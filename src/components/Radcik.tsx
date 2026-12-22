import { useId } from 'react'
import { cn } from '@/lib/utils'

export type RadcikPose = 'calm' | 'scan' | 'happy' | 'think'

/** Maskotun ipucu cümleleri (yükleme ekranı + ana ekran balonu aynı havuzu kullanır) */
export const MASCOT_TIPS: { icon: string; text: string }[] = [
  { icon: '☰', text: 'Kategori seçmek için “Kategoriler ›”e dokun; birden fazla seçebilirsin.' },
  { icon: '⇅', text: '“Sırala”ya basıp “En çok düşen (₺)” ile bugün en çok düşenleri görebilirsin.' },
  { icon: '♥', text: 'Karttaki kalbe dokun; fırsatı Kaydedilenler’de saklayayım.' },
  { icon: '◷', text: 'Kartta “12 dakika önce düştü” yazar — fiyatın en son ne zaman düştüğünü gösteririm.' },
  { icon: '◎', text: 'Ürüne dokun; gerçek fiyat geçmişini ve şişirme riskini göstereyim.' },
]

interface RadcikProps {
  /** Piksel cinsinden genişlik/yükseklik */
  size?: number
  pose?: RadcikPose
  className?: string
  /** false ise animasyonlar durur (statik ikon vb.) */
  animated?: boolean
}

/**
 * "Radarcık" — Fırsat Radarı'nın maskotu.
 * Coral yuvarlak gövde, krem yüz, radar anteni ve omzunda dönen radar rozeti.
 * Tek SVG bileşeni + CSS keyframe animasyonları (harici görsel/ağ gerektirmez).
 *
 * Duruşlar:
 *  - calm  : ana ekran ipuçları — göz kırpar, anten sallanır
 *  - scan  : açılış & yükleme — radar rozeti süpürür
 *  - happy : boş durum / kutlama — gözler gülümser, el sallar
 *  - think : "doğrulanmadı" — küçük gözler, kesikli radar halkası döner
 */
export function Radcik({ size = 96, pose = 'calm', className, animated = true }: RadcikProps) {
  const uid = useId().replace(/:/g, '')
  const gradId = `rc-body-${uid}`
  const rootCls = cn('rc-root', animated && 'rc-anim', pose === 'scan' && 'rc-scan', className)
  const happy = pose === 'happy'
  const think = pose === 'think'
  const scanning = pose === 'scan'

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={rootCls}
      role="img"
      aria-label="Radarcık maskotu"
      data-pose={pose}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff6b4a" />
          <stop offset="1" stopColor="#e8452c" />
        </linearGradient>
      </defs>

      {/* gölge */}
      <ellipse cx="100" cy="180" rx="46" ry="8" fill="rgba(30,20,10,.12)" />

      {/* anten */}
      <g className="rc-antenna">
        <line x1="100" y1="46" x2="100" y2="22" stroke={think ? '#b86e00' : '#e8452c'} strokeWidth="6" strokeLinecap="round" />
        <circle cx="100" cy="18" r="9" fill="#ffd24a" stroke="#0f3d3e" strokeWidth="4" />
      </g>

      {/* gövde */}
      <rect x="34" y="46" width="132" height="116" rx="48" fill={`url(#${gradId})`} />
      {/* yüz plakası */}
      <rect x={think ? 56 : 52} y={think ? 72 : 68} width={think ? 88 : 96} height={think ? 56 : 64} rx={think ? 26 : 30} fill="#fff4e8" />

      {/* gözler */}
      {happy ? (
        <>
          <path className="rc-eye" d="M71 97 q9 -9 18 0" stroke="#1b2330" strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <path className="rc-eye" d="M111 97 q9 -9 18 0" stroke="#1b2330" strokeWidth="5.5" fill="none" strokeLinecap="round" />
        </>
      ) : think ? (
        <>
          <circle className="rc-eye" cx="82" cy="99" r="5" fill="#1b2330" />
          <circle className="rc-eye" cx="118" cy="99" r="5" fill="#1b2330" />
        </>
      ) : (
        <>
          <ellipse className="rc-eye" cx="80" cy="99" rx="8" ry="10" fill="#1b2330" />
          <ellipse className="rc-eye" cx="120" cy="99" rx="8" ry="10" fill="#1b2330" />
          <circle cx="83" cy="95" r="2.6" fill="#fff" />
          <circle cx="123" cy="95" r="2.6" fill="#fff" />
        </>
      )}

      {/* yanaklar */}
      {!think && (
        <>
          <ellipse cx={happy ? 68 : 66} cy={happy ? 112 : 116} rx={happy ? 8 : 7} ry={happy ? 5 : 4} fill="#ffb4a2" opacity=".88" />
          <ellipse cx={happy ? 132 : 134} cy={happy ? 112 : 116} rx={happy ? 8 : 7} ry={happy ? 5 : 4} fill="#ffb4a2" opacity=".88" />
        </>
      )}

      {/* ağız */}
      {happy ? (
        <path d="M80 113 q20 20 40 0" stroke="#1b2330" strokeWidth="5" fill="none" strokeLinecap="round" />
      ) : think ? (
        <path d="M90 118 q10 -6 20 0" stroke="#1b2330" strokeWidth="4" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M90 115 q10 9 20 0" stroke="#1b2330" strokeWidth="4" fill="none" strokeLinecap="round" />
      )}

      {/* omuzdaki radar rozeti */}
      <circle cx="164" cy="72" r="17" fill="#0f3d3e" />
      <circle cx="164" cy="72" r="9" fill="#7fe0c8" />
      {scanning && (
        <g className="rc-sweep" style={{ transformOrigin: '164px 72px' }}>
          <path d="M164 72 L164 56 A16 16 0 0 1 178 64 Z" fill="rgba(255,255,255,.6)" />
        </g>
      )}
      {think && (
        <g className="rc-sweep" style={{ transformOrigin: '164px 72px' }}>
          <circle cx="164" cy="72" r="12" fill="none" stroke="#7fe0c8" strokeWidth="2.4" strokeDasharray="4 5" />
        </g>
      )}

      {/* ayaklar */}
      <ellipse cx="74" cy="165" rx="15" ry="8" fill="#0f3d3e" />
      <ellipse cx="126" cy="165" rx="15" ry="8" fill="#0f3d3e" />

      {/* el (sevincinde sallanır) */}
      {happy && (
        <g className="rc-hand" style={{ transformOrigin: '40px 120px' }}>
          <ellipse cx="28" cy="98" rx="11" ry="9" fill="#e8452c" />
        </g>
      )}
    </svg>
  )
}

/** Radarcık'ın konuşma balonu (kart üstü ipucu, boş durum, yükleme). */
export function MascotBubble({
  children,
  side = 'left',
  className,
}: {
  children: React.ReactNode
  /** Balonun kuyruğu maskotun hangi tarafında: 'left' = balon solda, maskot sağda */
  side?: 'left' | 'right'
  className?: string
}) {
  return (
    <span
      data-side={side}
      className={cn(
        'relative inline-block rounded-[16px] border border-border bg-card px-3.5 py-2.5 text-left text-[12.5px] font-semibold leading-snug text-foreground shadow-[var(--shadow-card)]',
        side === 'left' ? 'rounded-br-[4px]' : 'rounded-bl-[4px]',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Maskot + balon: yatay ikili (ipucu, boş durum). */
export function MascotSay({
  pose = 'calm',
  size = 64,
  side = 'right',
  children,
  className,
}: {
  pose?: RadcikPose
  size?: number
  side?: 'right' | 'left'
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-end gap-2', side === 'left' && 'flex-row-reverse', className)}>
      <MascotBubble>{children}</MascotBubble>
      <Radcik pose={pose} size={size} className="shrink-0" />
    </div>
  )
}
