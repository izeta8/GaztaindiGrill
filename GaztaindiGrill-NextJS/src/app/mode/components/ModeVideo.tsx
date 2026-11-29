import type { GrillMode } from '@/types'
import { withBasePath } from '@/constants/basePath'

interface ModeVideoProps {
  mode: GrillMode
}

// The 3D model of /control, recorded moving the way each mode moves the racks: in single mode each
// rack on its own, starting at opposite ends; in dual mode both together. One 6 s loop at 60 fps,
// 720x594, seen from the front like /control. WebM keeps a transparent background; the MP4 is the
// same video on white for browsers without transparent WebM (Safari). Multiply blending makes any
// near-white left at the edges disappear into the card's colour, with either file.
// The poster is the first frame; without one, Chrome on Android shows a grey box with a play icon
// until the video loads.
export function ModeVideo({ mode }: ModeVideoProps) {
  return (
    <video
      className="absolute inset-0 h-full w-full object-contain mix-blend-multiply"
      poster={withBasePath(`/videos/mode-${mode}.webp`)}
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
  )
}
