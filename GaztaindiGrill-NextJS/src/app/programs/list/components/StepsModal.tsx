"use client"

import { Clock, MoveVertical, RotateCw, Target, Thermometer } from "lucide-react"
import { Modal } from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import type { Program, ProgramStep } from "@/types"
import { formatSeconds } from "@/utils"
import type { ReactNode } from "react"

interface Props {
  isOpen: boolean
  onClose: () => void
  program: Program | null
  steps: ProgramStep[]
}

const getStepIcon = (step: ProgramStep) => {
  if (step.action) return <Target className="h-5 w-5 shrink-0 text-slate-500" />
  if (step.temperature != null) return <Thermometer className="h-5 w-5 shrink-0 text-slate-500" />
  if (step.position != null) return <MoveVertical className="h-5 w-5 shrink-0 text-slate-500" />
  if (step.rotation != null) return <RotateCw className="h-5 w-5 shrink-0 text-slate-500" />
  return <Clock className="h-5 w-5 shrink-0 text-slate-500" />
}

const getStepDescription = (step: ProgramStep): ReactNode => {
  if (step.action) {
    const actionLabels: Record<string, string> = {
      rotate_90: '90° biratu',
      rotate_180: '180° biratu',
      move_up: 'Gora igo',
      move_down: 'Behera jaitsi',
      reset_position: 'Posizioa berrezarri',
    }
    return (
      <div className="leading-tight">
        <div><span className="font-medium text-slate-900">Ekintza:</span> {actionLabels[step.action] ?? step.action}</div>
      </div>
    )
  }
  if (step.temperature != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium text-slate-900">Tenperatura:</span> {step.temperature}°C</div>
      </div>
    )
  }
  if (step.position != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium text-slate-900">Posizioa:</span> {step.position}</div>
      </div>
    )
  }
  if (step.rotation != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium text-slate-900">Inklinazioa:</span> {step.rotation}°</div>
      </div>
    )
  }
  if (step.time != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium text-slate-900">Itxaronaldia:</span> {formatSeconds(step.time)}</div>
      </div>
    )
  }
  return <div className="leading-tight">Pauso ezezaguna</div>
}

export function StepsModal({ isOpen, onClose, program, steps }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6">
        <h3 className="mb-4 text-lg font-semibold text-slate-900 break-words">
          {program ? `Pausoak: ${program.name}` : 'Programaren pausoak'}
        </h3>

        {steps.length === 0 ? (
          <div className="py-8 text-center text-slate-500">
            <Clock className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            Programa honek ez du pausorik
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-2 overflow-auto pr-1">
            {steps.map((step, index) => (
              <div key={index} className="flex items-center gap-3 rounded-xl border border-gray-200/90 bg-card p-3">
                <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-500/15 text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {index + 1}
                </span>
                {getStepIcon(step)}
                <div className="min-w-0 text-sm text-slate-700">{getStepDescription(step)}</div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6">
          <Button onClick={onClose} className="min-h-[44px] w-full rounded-xl">Itxi</Button>
        </div>
      </div>
    </Modal>
  )
}
