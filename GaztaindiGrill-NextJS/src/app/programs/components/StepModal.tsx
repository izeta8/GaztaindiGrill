"use client"

import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import type { Dispatch, SetStateAction } from 'react'
import { ReferenceType, type ProgramStep } from '@/types'
import type { GrillPose } from '@/utils'
import { StepPreview } from './StepPreview'

// Close enough to a full turn to be flat again. The firmware refuses 360 and above.
export const ROTATION_WRAPS_AT = 356

export type StepType = 'temperature' | 'position' | 'rotation' | 'wait' | ''

export type StepFormState = {
  type: StepType
  time: string
  temperature: string
  position: string
  rotation: string
}

type StepModalProps = {
  referenceType: ReferenceType
  isOpen: boolean
  onClose: () => void
  stepForm: StepFormState
  setStepForm: Dispatch<SetStateAction<StepFormState>>
  onSubmit: () => void
  editingStep: number | null
  // Without both, no 3D preview: e.g. editing a step of a program already running.
  previousSteps?: ProgramStep[]
  simulationStart?: GrillPose
  // The step keeps its type: only its value may change.
  lockedType?: boolean
  // Shown under the fields, e.g. that a wait already under way counts from now.
  note?: string
  // How the value typed will really run, when there is no preview to show it.
  notice?: { text: string; warning: boolean } | null
}

// The step being typed, once it is a number the preview can place.
const draftStep = (stepForm: StepFormState): ProgramStep | null => {
  const typed = stepForm.type === 'position' ? stepForm.position : stepForm.rotation
  const value = Number(typed)
  if (typed === '' || typed === '-' || Number.isNaN(value)) return null
  return stepForm.type === 'position' ? { position: value } : { rotation: value }
}

export function StepModal({
  referenceType,
  isOpen,
  onClose,
  stepForm,
  setStepForm,
  onSubmit,
  editingStep,
  previousSteps,
  simulationStart,
  lockedType = false,
  note,
  notice
}: StepModalProps) {
  const showsPreview = (stepForm.type === 'position' || stepForm.type === 'rotation') && previousSteps && simulationStart

  const totalSeconds = Number(stepForm.time)
  const hasTime = !Number.isNaN(totalSeconds) && stepForm.time !== ''
  const minutesStr = hasTime ? String(Math.floor(totalSeconds / 60)) : ''
  const secondsStr = hasTime ? String(totalSeconds % 60) : ''

  const onMinutesChange = (value: string) => {
    const minutes = value === '' ? 0 : Math.max(0, Math.floor(Number(value)))
    const currentSeconds = hasTime ? (totalSeconds % 60) : 0
    const newTotal = minutes * 60 + currentSeconds
    setStepForm(prev => ({ ...prev, time: String(newTotal) }))
  }

  const onSecondsChange = (value: string) => {
    let secs = value === '' ? 0 : Math.floor(Number(value))
    if (Number.isNaN(secs)) secs = 0
    secs = Math.max(0, Math.min(59, secs))
    const currentMinutes = hasTime ? Math.floor(totalSeconds / 60) : 0
    const newTotal = currentMinutes * 60 + secs
    setStepForm(prev => ({ ...prev, time: String(newTotal) }))
  }

  const onPositionChange = (value: string) => {
    if (value === '' || value === '-') {
      setStepForm(prev => ({ ...prev, position: value }))
      return
    }
    const n = Number(value)
    if (Number.isNaN(n)) return
    const minVal = referenceType === 'relative' ? -100 : 0
    const clamped = Math.max(minVal, Math.min(100, Math.floor(n)))
    setStepForm(prev => ({ ...prev, position: String(clamped) }))
  }

  const onRotationChange = (value: string) => {
    const n = Number(value)
    if (Number.isNaN(n)) {
      setStepForm(prev => ({ ...prev, rotation: '' }))
      return
    }
    const degrees = Math.max(0, Math.floor(n))
    setStepForm(prev => ({ ...prev, rotation: String(degrees >= ROTATION_WRAPS_AT ? 0 : degrees) }))
  }

  const onPreviewDrag = (value: number) => {
    if (stepForm.type === 'position') onPositionChange(String(value))
    else onRotationChange(String(((value % 360) + 360) % 360))
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4" id="step-modal-title">
          {editingStep !== null ? 'Pausoa editatu' : 'Pauso berria gehitu'}
        </h3>

        <div className="space-y-4">
          <Select
            label="Pauso mota"
            value={stepForm.type}
            onChange={(value) => setStepForm(prev => ({ ...prev, type: value as StepType }))}
            disabled={lockedType}
            options={[
              { value: 'temperature', label: 'Tenperatura' },
              { value: 'position', label: 'Posizioa' },
              { value: 'rotation', label: 'Biraketa' },
              { value: 'wait', label: 'Itxaronaldia' }
            ]}
            required
          />

          {stepForm.type === 'temperature' && (
            <>
              <Input
                label="Tenperatura (°C)"
                type="number"
                value={stepForm.temperature}
                onChange={(value) => setStepForm(prev => ({ ...prev, temperature: value }))}
                placeholder="300"
                min={0}
                max={500}
                required
              />
            </>
          )}

          {stepForm.type === 'position' && (
            <>
              <Input
                label={referenceType === 'relative' ? "Posizio erlatiboa (%)" : "Posizioa (%)"}
                type="number"
                value={stepForm.position}
                onChange={onPositionChange}
                placeholder={referenceType === 'relative' ? "-20" : "80"}
                min={referenceType === 'relative' ? -100 : 0}
                max={100}
                required
              />
            </>
          )}

          {stepForm.type === 'rotation' && (
            <>
              <Input
                label="Biraketa (°)"
                type="number"
                value={stepForm.rotation}
                onChange={onRotationChange}
                placeholder="45"
                min={0}
                max={ROTATION_WRAPS_AT - 1}
                required
              />
            </>
          )}

          {stepForm.type === 'wait' && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Minutuak"
                type="number"
                value={minutesStr}
                onChange={onMinutesChange}
                placeholder="2"
                min={0}
                required
              />
              <Input
                label="Segundoak"
                type="number"
                value={secondsStr}
                onChange={onSecondsChange}
                placeholder="30"
                min={0}
                max={59}
                required
              />
            </div>
          )}

          {note && <p className="text-xs text-gray-500">{note}</p>}
          {notice && <p className={`text-xs ${notice.warning ? 'text-amber-700 dark:text-amber-300' : 'text-gray-500'}`}>{notice.text}</p>}

          {showsPreview && (
            <StepPreview
              kind={stepForm.type === 'position' ? 'position' : 'rotation'}
              onDrag={onPreviewDrag}
              previousSteps={previousSteps}
              step={draftStep(stepForm)}
              referenceType={referenceType}
              start={simulationStart}
            />
          )}
        </div>

        <div className="flex gap-3 mt-6">
          <Button
            onClick={onClose}
            variant="secondary"
            className="flex-1"
          >
            Utzi
          </Button>
          <Button
            onClick={onSubmit}
            className="flex-1"
            disabled={
              !stepForm.type ||
              (stepForm.type === 'temperature' && !stepForm.temperature) ||
              (stepForm.type === 'position' && !stepForm.position) ||
              (stepForm.type === 'rotation' && !stepForm.rotation) ||
              (stepForm.type === 'wait' && !stepForm.time)
            }
          >
            {editingStep !== null ? 'Eguneratu' : 'Gehitu'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}