"use client"

import React, { createContext, Suspense, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stage, Center, ContactShadows, Html } from '@react-three/drei'
import { withBasePath } from '@/constants/basePath'
import { useTheme } from '@/contexts/ThemeContext'
import { GrillFloorShadow } from './GrillFloorShadow'
import { GrillOutline } from './GrillOutline'

// What a scene asks the shared canvas to show while it holds it.
export interface GrillSlotProps {
  cameraPosition: [number, number, number]
  controls: boolean
  content: React.ReactNode
  // Keeps the model at this height in pixels however tall the slot is, centred with the rest
  // as margin. Without it the model scales with the slot.
  modelHeight?: number
  // Draws the model this many times larger, but never past MAX_MODEL_FILL of the slot.
  zoom?: number
}

interface Slot {
  id: string
  element: HTMLDivElement
  props: GrillSlotProps
}

interface SlotRegistry {
  upsert: (slot: Slot) => void
  remove: (id: string) => void
}

const CAMERA = { position: [0, 6.2, 9] as [number, number, number], fov: 23 }

const SlotContext = createContext<SlotRegistry | null>(null)

export function useGrillCanvasSlots() {
  const registry = useContext(SlotContext)
  if (!registry) throw new Error('useGrillCanvasSlots must be used inside SharedGrillCanvasProvider')
  return registry
}

function Loader() {
  return (
    <Html center>
      <div className="flex flex-col items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 dark:border-blue-400 mb-2"></div>
        <p className="text-blue-600 font-medium dark:text-blue-400 whitespace-nowrap">Parrilla kargatzen...</p>
      </div>
    </Html>
  )
}

// The camera outlives the slots, so each one starts it again from its own place.
function CameraReset({ position }: { position: [number, number, number] }) {
  const camera = useThree((state) => state.camera)
  const [x, y, z] = position
  useLayoutEffect(() => {
    camera.position.set(x, y, z)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
  }, [camera, x, y, z])
  return null
}

// Share of the slot the model may take at most: the rest stays as margin for the labels above
// the towers and for the shadow when the grill is turned.
const MAX_MODEL_SHARE = 0.86
// With an extra zoom: the shadow and the labels still fit, just.
const MAX_MODEL_FILL = 0.96
// The same for the width: past this the grill's own sides, not just its shadow, reach the edges.
const MAX_ZOOMED_HEIGHT_PER_WIDTH = 0.94
// Less in dark, so the white line down the sides fits too.
const MAX_OUTLINED_HEIGHT_PER_WIDTH = 0.9

// Where the camera looks. The base of the grill by default; with a fixed model height, the middle
// of the grill with its labels and shadow, so the model sits centred in a tall slot.
const ORBIT_TARGET_Y = 0.1
const CENTRED_TARGET_Y = 0.17

// The model with its shadow is about this much wider than tall: on a narrow slot its height is
// capped by the width, so the sides are not cut.
const MODEL_HEIGHT_PER_WIDTH = 0.88

// Zoom scales the drawing without moving the camera, so orbit and framing stay as they are.
function ModelHeight({ height, zoom = 1, hasOutline }: { height?: number; zoom?: number; hasOutline: boolean }) {
  const camera = useThree((state) => state.camera)
  const slotWidth = useThree((state) => state.size.width)
  const slotHeight = useThree((state) => state.size.height)
  useLayoutEffect(() => {
    const wanted = height ? Math.min(height, slotWidth * MODEL_HEIGHT_PER_WIDTH) : 0
    const share = wanted && slotHeight > 0 ? Math.min(MAX_MODEL_SHARE, wanted / slotHeight) : 1
    const heightPerWidth = hasOutline ? MAX_OUTLINED_HEIGHT_PER_WIDTH : MAX_ZOOMED_HEIGHT_PER_WIDTH
    camera.zoom = zoom === 1 ? share : Math.min(MAX_MODEL_FILL, (slotWidth * heightPerWidth) / slotHeight, share * zoom)
    camera.updateProjectionMatrix()
  }, [camera, height, zoom, hasOutline, slotWidth, slotHeight])
  return null
}

// Frames to draw in a new slot before showing it: the modal's framing settles over the first few.
const REVEAL_AFTER_FRAMES = 4

// The canvas is hidden when it moves, since it still shows the last slot's frame stretched to the
// new size. It fades back in once it has drawn a few frames at the size of the slot it is in.
function RevealWhenReady({ host, slot }: { host: HTMLDivElement; slot: HTMLDivElement }) {
  const frames = useRef(0)
  useFrame((state) => {
    if (frames.current > REVEAL_AFTER_FRAMES) return
    const rect = slot.getBoundingClientRect()
    if (Math.abs(state.size.width - rect.width) > 1 || Math.abs(state.size.height - rect.height) > 1) return
    frames.current += 1
    if (frames.current > REVEAL_AFTER_FRAMES) host.style.opacity = '1'
  })
  return null
}

// One WebGL context for every GrillScene. A new <Canvas> per scene compiled the shaders and built
// the environment again each time, which is what made the modal slow to open and to close. The
// canvas lives in a detached element that React never removes, so it can be moved into whichever
// slot mounted last: the modal stacks on top of the page and hands the canvas back when it closes.
export function SharedGrillCanvasProvider({ children }: { children: React.ReactNode }) {
  const [slots, setSlots] = useState<Slot[]>([])
  // Created on the client only: the static export prerenders this with no document.
  const [host] = useState(() => {
    if (typeof document === 'undefined') return null
    const element = document.createElement('div')
    // Absolute, so it fills a slot sized by flex too, where a percentage height resolves to nothing.
    element.style.position = 'absolute'
    element.style.inset = '0'
    element.style.transition = 'opacity 150ms ease-out'
    return element
  })
  const [hasStarted, setHasStarted] = useState(false)
  // In dark the almost black grill gets a white outline, and a white shadow on the floor.
  const isDark = useTheme().theme === 'dark'

  const registry = useMemo<SlotRegistry>(() => ({
    upsert: (slot) => setSlots((current) => {
      const index = current.findIndex((s) => s.id === slot.id)
      if (index === -1) return [...current, slot]
      const next = [...current]
      next[index] = slot
      return next
    }),
    remove: (id) => setSlots((current) => current.filter((s) => s.id !== id)),
  }), [])

  const active = slots.at(-1)

  useLayoutEffect(() => {
    if (!active || !host) return
    if (host.parentElement !== active.element) {
      // Not on the very first slot, where the loader has to stay visible while the model loads.
      if (host.parentElement) host.style.opacity = '0'
      active.element.appendChild(host)
    }
    setHasStarted(true)
  }, [active, host])

  return (
    <SlotContext.Provider value={registry}>
      {children}
      {host && hasStarted && createPortal(
        <Canvas
          // Nothing to draw with no slot mounted, e.g. away from /control.
          frameloop={active ? 'always' : 'never'}
          shadows
          // Resized on every frame, so the model follows a slot whose height animates.
          resize={{ scroll: false, debounce: 0 }}
          camera={CAMERA}
          gl={{ antialias: true, alpha: true }}
        >
          <Suspense fallback={<Loader />}>
            <Stage
              // Served locally: the "city" preset fetches this file from a CDN at runtime, and without it the model never loads.
              environment={{ files: withBasePath('/hdri/potsdamer_platz_256.hdr') }}
              intensity={0.5}
              adjustCamera={false}
              shadows={isDark ? false : 'contact'}
            >
              {active && (
                // Keyed by slot so the model, its camera framing and the controls start clean.
                <React.Fragment key={active.id}>
                  <CameraReset position={active.props.cameraPosition} />
                  <ModelHeight height={active.props.modelHeight} zoom={active.props.zoom} hasOutline={isDark} />
                  <RevealWhenReady host={host} slot={active.element} />
                  <Center top>
                    {active.props.content}
                  </Center>
                  {/* Center top leaves the bottom of the grill at height 0. */}
                  {isDark && <GrillFloorShadow />}
                </React.Fragment>
              )}
            </Stage>

            {active?.props.controls && (
              <OrbitControls
                key={active.id}
                enablePan={false}
                minPolarAngle={Math.PI / 2.2}
                maxPolarAngle={Math.PI / 2}
                minAzimuthAngle={-Math.PI / 12}
                maxAzimuthAngle={Math.PI / 6}
                enableZoom={true}
                autoRotate={false}
                target={[0, active.props.modelHeight ? CENTRED_TARGET_Y : ORBIT_TARGET_Y, 0]}
              />
            )}

            {isDark ? <GrillOutline /> : (
              <ContactShadows
                position={[0, -1.5, 0]}
                opacity={0.4}
                scale={10}
                blur={2}
                far={4.5}
              />
            )}
          </Suspense>
        </Canvas>,
        host,
      )}
    </SlotContext.Provider>
  )
}
