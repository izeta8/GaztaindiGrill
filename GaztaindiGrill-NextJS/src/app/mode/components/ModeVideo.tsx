import { useState } from 'react'
import type { GrillMode } from '@/types'
import { withBasePath } from '@/constants/basePath'
import { cn } from '@/utils'

// Asks the frame itself, since a browser may play the WebM without its transparency.
function hasTransparentCorner(video: HTMLVideoElement) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const context = canvas.getContext('2d')
  if (!context) return false
  context.drawImage(video, 0, 0, 8, 8, 0, 0, 1, 1)
  return context.getImageData(0, 0, 1, 1).data[3] < 128
}

interface ModeVideoProps {
  mode: GrillMode
}

// The 3D model of /control, recorded moving the way each mode moves the racks: in single mode each
// rack on its own, starting at opposite ends; in dual mode both together. One 6 s loop at 60 fps,
// 720x594, seen from the front like /control. WebM keeps a transparent background; the MP4 is the
// same video on white for browsers without transparent WebM (Safari). Multiply blending makes any
// near-white left at the edges disappear into the card's colour, with either file. In dark, the
// transparent one gets the same white outline as the 3D model and the other a light card behind it.
export function ModeVideo({ mode }: ModeVideoProps) {
  const [isTransparent, setIsTransparent] = useState<boolean | null>(null)

  return (
    <div className={cn('w-full', isTransparent === false && 'overflow-hidden rounded-xl dark:bg-white')}>
      {/* Keeps only what is nearly opaque: the grill, without its shadow. See .mode-video. */}
      <svg className="absolute h-0 w-0" aria-hidden="true">
        <filter id="mode-video-solid" colorInterpolationFilters="sRGB">
          <feComponentTransfer>
            <feFuncA type="linear" slope="12" intercept="-11" />
          </feComponentTransfer>
        </filter>
      </svg>
      <video
        className="mode-video aspect-[720/594] w-full object-contain mix-blend-multiply dark:mix-blend-normal"
        data-transparent={isTransparent ?? undefined}
        onLoadedData={(event) => setIsTransparent(hasTransparentCorner(event.currentTarget))}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      >
        <source src={withBasePath(`/videos/mode-${mode}.webm`)} type='video/webm; codecs="vp9"' />
        <source src={withBasePath(`/videos/mode-${mode}.mp4`)} type="video/mp4" />
      </video>
    </div>
  )
}
