"use client"

import { Clock, Edit2, Trash2, ArrowUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { ProgramStep } from '@/types'
import { getStepDescription, getStepIcon } from '@/utils'

export type StepsListProps = {
  steps: ProgramStep[]
  onMove: (index: number, direction: 'up' | 'down') => void
  onEdit: (index: number) => void
  onDelete: (index: number) => void
}

export function StepsList({ steps, onMove, onEdit, onDelete }: StepsListProps) {
  if (steps.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <Clock className="h-12 w-12 mx-auto mb-3 text-gray-300" />
        <p>Ez dago pausorik gehituta</p>
        <p className="text-sm">Sakatu &quot;Pausoa gehitu&quot; hasteko</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {steps.map((step, index) => (
        <div
          key={index}
          className="flex items-center gap-[10px] p-[12px] border border-gray-200 rounded-lg bg-gray-50"
        >
          <div className="flex shrink-0 items-center gap-2 text-gray-600">
            <span className="font-medium text-sm">#{index + 1}</span>
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-[8px]">
            <span className="max-[360px]:hidden">{getStepIcon(step)}</span>
            <span className="min-w-0 text-sm font-medium">
              {getStepDescription(step)}
            </span>
          </div>

          <div className="grid shrink-0 grid-cols-2 items-center gap-[4px]">
            <Button
              onClick={() => onMove(index, 'up')}
              variant="secondary"
              size="sm"
              disabled={index === 0}
              className="h-[36px] w-[36px] !p-0"
              ariaLabel={`Mugitu ${index + 1}. pausoa gora`}
            >
              <ArrowUp className="h-[14px] w-[14px]" />
            </Button>

            <Button
              onClick={() => onMove(index, 'down')}
              variant="secondary"
              size="sm"
              disabled={index === steps.length - 1}
              className="h-[36px] w-[36px] !p-0 rotate-180"
              ariaLabel={`Mugitu ${index + 1}. pausoa behera`}
            >
              <ArrowUp className="h-[14px] w-[14px]" />
            </Button>

            <Button
              onClick={() => onEdit(index)}
              variant="secondary"
              size="sm"
              className="h-[36px] w-[36px] !p-0"
              ariaLabel={`Editatu ${index + 1}. pausoa`}
            >
              <Edit2 className="h-[14px] w-[14px]" />
            </Button>

            <Button
              onClick={() => onDelete(index)}
              variant="danger"
              size="sm"
              className="h-[36px] w-[36px] !p-0"
              ariaLabel={`Ezabatu ${index + 1}. pausoa`}
            >
              <Trash2 className="h-[14px] w-[14px]" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}