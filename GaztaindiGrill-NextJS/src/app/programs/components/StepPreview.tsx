"use client"

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { MoveVertical } from 'lucide-react'
import SimulatorScene from '@/components/three/SimulatorScene'
import type { ProgramStep, ReferenceType } from '@/types'
import { planSimulation, stepNotice, type GrillPose } from '@/utils'

// Pixels of vertical drag per percent or per degree.
const DRAG_PX_PER_UNIT = { position: 2, rotation: 1 }

type StepPreviewProps = {
  kind: 'position' | 'rotation'
  // The steps that run before this one, which decide where it starts.
  previousSteps: ProgramStep[]
  // Null while the value being typed is not a valid step yet.
  step: ProgramStep | null
  referenceType: ReferenceType
  start: GrillPose
  // A drag up or down on the scene proposes a new value for the step.
  onDrag: (value: number) => void
}

// Where the left grill ends up once this step has run after the ones before it.
export function StepPreview({ kind, previousSteps, step, referenceType, start, onDrag }: StepPreviewProps) {
  const plan = useMemo(
    () => planSimulation(step ? [...previousSteps, step] : previousSteps, referenceType, start),
    [previousSteps, step, referenceType, start]
  )
  const simulated = step ? plan[plan.length - 1] : undefined
  const pose = plan.length > 0 ? plan[plan.length - 1].end : start
  const notice = simulated ? stepNotice(simulated) : null

  const poseRef = useRef(pose)
  poseRef.current = pose
  const getPose = useCallback(() => poseRef.current, [])

  // With nothing typed yet, the drag starts from where the steps before leave the grill.
  const typed = kind === 'position' ? step?.position : step?.rotation
  const dragStartValue = typed ?? (
    kind === 'rotation'
      ? Math.round(pose.rotation) % 360
      : referenceType === 'relative' ? 0 : Math.round(pose.position)
  )
  const latest = useRef({ kind, dragStartValue, onDrag })
  latest.current = { kind, dragStartValue, onDrag }

  // Native listeners: the shared canvas belongs to another React tree, so React's
  // pointer props on this div never see events that start on it.
  const areaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    let drag: { pointerId: number; y: number; value: number; last: number } | null = null

    const onDown = (e: PointerEvent) => {
      const value = latest.current.dragStartValue
      drag = { pointerId: e.pointerId, y: e.clientY, value, last: value }
      area.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!drag || drag.pointerId !== e.pointerId) return
      const value = drag.value + Math.round((drag.y - e.clientY) / DRAG_PX_PER_UNIT[latest.current.kind])
      if (value === drag.last) return
      drag.last = value
      latest.current.onDrag(value)
    }
    const onEnd = (e: PointerEvent) => {
      if (drag?.pointerId === e.pointerId) drag = null
    }

    area.addEventListener('pointerdown', onDown)
    area.addEventListener('pointermove', onMove)
    area.addEventListener('pointerup', onEnd)
    area.addEventListener('pointercancel', onEnd)
    return () => {
      area.removeEventListener('pointerdown', onDown)
      area.removeEventListener('pointermove', onMove)
      area.removeEventListener('pointerup', onEnd)
      area.removeEventListener('pointercancel', onEnd)
    }
  }, [])

  return (
    <div className="space-y-2">
      <div ref={areaRef} className="relative touch-none select-none cursor-ns-resize">
        <SimulatorScene className="w-full h-[240px]" getPose={getPose} />
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-xl bg-card/90 border border-gray-200 shadow-sm px-3 h-10 text-base font-semibold text-gray-900 whitespace-nowrap">
          <MoveVertical className="h-[16px] w-[16px] text-gray-500" aria-hidden="true" />
          {Math.round(pose.position)}% · {Math.round(pose.rotation) % 360}°
        </div>
      </div>
      {notice && <p className={`text-xs ${notice.warning ? 'text-amber-700 dark:text-amber-300' : 'text-gray-500'}`}>{notice.text}</p>}
    </div>
  )
}
