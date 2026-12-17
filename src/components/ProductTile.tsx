import { useState } from 'react'
import {
  Armchair,
  Baby,
  Backpack,
  BatteryCharging,
  BedDouble,
  Bike,
  Blocks,
  BookOpen,
  Bot,
  Coffee,
  CookingPot,
  CupSoda,
  Droplets,
  Dumbbell,
  Footprints,
  Headphones,
  Lamp,
  Laptop,
  Package,
  Puzzle,
  Shirt,
  Smartphone,
  Speaker,
  Sparkles,
  SprayCan,
  Tent,
  Tv,
  Watch,
  Wind,
  Wine,
  type LucideIcon,
} from 'lucide-react'
import type { Product } from '@/data/types'
import { cn } from '@/lib/utils'

const ICONS: Record<string, LucideIcon> = {
  coffee: Coffee,
  headphones: Headphones,
  vacuum: Wind,
  blender: CupSoda,
  shoe: Footprints,
  dropper: Droplets,
  toy: Blocks,
  blocks: Blocks,
  pan: CookingPot,
  shirt: Shirt,
  earbuds: Headphones,
  baby: Baby,
  hair: Sparkles,
  robot: Bot,
  watch: Watch,
  glass: Wine,
  jacket: Armchair,
  smartphone: Smartphone,
  laptop: Laptop,
  tv: Tv,
  speaker: Speaker,
  battery: BatteryCharging,
  cup: Coffee,
  bed: BedDouble,
  lamp: Lamp,
  backpack: Backpack,
  bike: Bike,
  tent: Tent,
  dumbbell: Dumbbell,
  spray: SprayCan,
  puzzle: Puzzle,
  book: BookOpen,
  package: Package,
}

interface ProductTileProps {
  product: Product
  className?: string
  /** Görsel yüklenmezse gösterilecek ikon boyutu */
  iconClassName?: string
  /** Görselin object-fit değeri (kartlarda contain, detayda contain) */
  imageClassName?: string
  children?: React.ReactNode
}

/**
 * Ürün görseli: mağazadan çekilen gerçek fotoğraf (beyaz zeminli kağıt
 * görünümünde) veya yüklenemezse markalı gradyan + ikon yedeği.
 */
export function ProductTile({ product, className, iconClassName, imageClassName, children }: ProductTileProps) {
  const [broken, setBroken] = useState(false)
  const Icon = ICONS[product.icon] ?? Package
  const showImage = Boolean(product.image) && !broken



  return (
    <div
      className={cn(
        'relative isolate flex items-center justify-center overflow-hidden',
        showImage ? 'tile-soft bg-white' : 'tile-fallback',
        className,
      )}
      style={
        {
          '--tone-0': product.tone[0],
          '--tone-1': product.tone[1],
          ...(showImage
            ? {}
            : { background: `linear-gradient(140deg, ${product.tone[0]} 0%, ${product.tone[1]} 100%)` }),
        } as React.CSSProperties
      }
    >
      {showImage ? (
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className={cn(
            'relative size-full object-contain p-3 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.06]',
            imageClassName,
          )}
        />
      ) : (
        <>
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />
          <div
            aria-hidden
            className="absolute -right-10 -top-12 size-44 rounded-full blur-3xl"
            style={{ background: product.tone[1], opacity: 0.9 }}
          />
          <Icon
            aria-hidden
            strokeWidth={1.15}
            className={cn('relative size-16 text-white/90 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]', iconClassName)}
          />
        </>
      )}
      {children}
    </div>
  )
}
