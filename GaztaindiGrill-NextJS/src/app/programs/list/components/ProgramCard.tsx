"use client"

import { BarChart3, Eye, FlameKindling, MoveVertical, Pencil, Play, Tag, Trash2, User } from "lucide-react"
import { Button } from "@/components/ui/Button"
import type { Program } from "@/types"
import { cn } from "@/utils"
import { useState } from "react"
import { Modal } from "@/components/ui/Modal"
import { toast } from "sonner"
import { useRunningPrograms } from "@/contexts/RunningProgramsContext"
import { useOfflineNotice } from "@/hooks/useOfflineNotice"
import { withBasePath } from '@/constants/basePath'

interface Props {
  program: Program
  categoryName: string
  stepsCount: number
  isConnected: boolean
  onViewSteps: (program: Program) => void
  onExecute: (program: Program) => void
  onEdit: (program: Program) => void
  onDeleted: (programId: number) => void
}

export function ProgramCard({ program: p, categoryName, stepsCount, isConnected, onViewSteps, onExecute, onEdit, onDeleted }: Props) {
  const { runningPrograms, isProgramRunning } = useRunningPrograms()
  const warnOffline = useOfflineNotice()
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmChecked, setConfirmChecked] = useState(false)

  const grill0State = runningPrograms[0]
  const grill1State = runningPrograms[1]
  const isAnyGrillFree = !grill0State || !grill1State
  const { isRunning: isThisProgramRunning, grillIndex } = isProgramRunning(p.id)
  const canExecute = isConnected && !isThisProgramRunning && isAnyGrillFree
  const disabledReason = !isConnected ? 'Konexiorik gabe' : !isAnyGrillFree ? 'Okupatuta' : null
  const isRelative = p.referenceType === 'relative'

  const confirmDelete = async () => {
    if (!p?.id) {
      setIsDeleteOpen(false)
      return
    }
    try {
      setDeleting(true)
      const res = await fetch(withBasePath(`/api/programs/${p.id}`), {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Ezin izan da programa ezabatu')
      toast.success(`"${p.name}" programa ezabatu da`)
      onDeleted(p.id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Errorea programa ezabatzean'
      toast.error(msg)
    } finally {
      setDeleting(false)
      setIsDeleteOpen(false)
      setConfirmChecked(false)
    }
  }

  const iconTileClass = cn(
    'flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-lg',
    isThisProgramRunning ? 'bg-card text-blue-600 dark:text-blue-400' : 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400',
  )

  return (
    <article
      className={cn(
        'flex h-full flex-col justify-between rounded-2xl border p-[16px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors',
        isThisProgramRunning
          ? 'border-blue-200 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-500/10'
          : 'border-gray-200/90 bg-card hover:border-blue-200/80 dark:hover:border-blue-500/40',
      )}
    >
      <div>
        {/* Title + ID on the left, quiet edit/delete icon buttons on the right */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2
              className={cn(
                'text-base font-semibold leading-snug break-words',
                isThisProgramRunning ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900',
              )}
            >
              {p.name}
            </h2>
            <span className="shrink-0 text-xs font-medium text-slate-400 tabular-nums">#{p.id}</span>
          </div>

          {/* Icon-only buttons stay in px so they never blow up with a large phone font. */}
          <div className="flex shrink-0 items-center gap-0.5 -mt-1 -mr-1">
            <button
              type="button"
              onClick={() => onEdit(p)}
              aria-label={`Editatu ${p.name}`}
              title="Editatu"
              className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-600 dark:hover:text-blue-400 active:bg-blue-100 dark:active:bg-blue-500/25"
            >
              <Pencil className="h-[15px] w-[15px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              aria-label={`Ezabatu ${p.name}`}
              title="Ezabatu"
              className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 active:bg-red-100 dark:active:bg-red-500/25"
            >
              <Trash2 className="h-[15px] w-[15px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Optional description */}
        {p.description?.trim() && (
          <p
            className={cn(
              'mt-1.5 text-sm leading-relaxed line-clamp-2',
              isThisProgramRunning ? 'text-blue-900/80 dark:text-blue-200/80' : 'text-slate-600',
            )}
          >
            {p.description}
          </p>
        )}

        {/* Structured metadata on the card surface without an inset fill */}
        <div
          className={cn(
            'mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-y py-3',
            isThisProgramRunning ? 'border-blue-200/60 dark:border-blue-500/30' : 'border-gray-100',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={iconTileClass}>
              <Tag className="h-[14px] w-[14px]" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Kategoria
              </span>
              <span className="mt-1 truncate text-xs font-semibold text-slate-800">
                {categoryName}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2.5">
            <span className={iconTileClass}>
              <MoveVertical className="h-[14px] w-[14px]" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Modua
              </span>
              <span className="mt-1 truncate text-xs font-semibold text-slate-800">
                {isRelative ? 'Erlatiboa' : 'Absolutua'}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2.5">
            <span className={iconTileClass}>
              <User className="h-[14px] w-[14px]" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Egilea
              </span>
              <span className="mt-1 truncate text-xs font-semibold text-slate-800">
                {p.userName}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2.5">
            <span className={iconTileClass}>
              <BarChart3 className="h-[14px] w-[14px]" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Erabilerak
              </span>
              <span className="mt-1 text-xs font-semibold text-slate-800 tabular-nums">
                {p.usageCount ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact single-row footer: steps on the left, compact run button on the right */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onViewSteps(p)}
          aria-label={`Ikusi ${p.name} programaren pausoak`}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-50/80 dark:bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors hover:bg-blue-100 dark:hover:bg-blue-500/25 active:bg-blue-200/70 dark:active:bg-blue-500/35"
        >
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{stepsCount === 1 ? 'Pauso 1' : `${stepsCount} pauso`}</span>
        </button>

        {isThisProgramRunning ? (
          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-card px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <FlameKindling className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{grillIndex === 0 ? 'Ezkerrekoan' : 'Eskuinekoan'}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => (isConnected ? onExecute(p) : warnOffline())}
            disabled={isConnected && !canExecute}
            aria-disabled={!canExecute}
            aria-label={`Abiarazi ${p.name}`}
            className={cn(
              'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
              canExecute
                ? 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800'
                : 'cursor-not-allowed bg-slate-100 text-slate-500',
            )}
          >
            {canExecute ? (
              <>
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                <span>Abiarazi</span>
              </>
            ) : (
              <span>{disabledReason}</span>
            )}
          </button>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Modal isOpen={isDeleteOpen} onClose={() => (deleting ? null : setIsDeleteOpen(false))}>
        <div className="p-5">
          <h2 id="delete-program-title" className="mb-2 text-lg font-semibold text-slate-900">
            Ezabatzea baieztatu
          </h2>
          <p className="mb-4 text-sm text-slate-600">
            Ziur zaude <span className="font-medium text-slate-900">{p.name}</span> programa ezabatu nahi duzula?
            {` `}{stepsCount === 1 ? (
              <>Pauso <span className="font-medium text-slate-900">1</span> du.</>
            ) : (
              <><span className="font-medium text-slate-900">{stepsCount}</span> pauso ditu.</>
            )} Ekintza hau ezin da desegin.
          </p>
          <label className="mb-5 flex select-none items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
              checked={confirmChecked}
              onChange={(e) => setConfirmChecked(e.target.checked)}
              disabled={deleting}
              aria-label="Ezabatzea baieztatu"
            />
            <span>Ulertzen dut ekintza hau atzeraezina dela.</span>
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="min-h-[44px] rounded-xl px-4"
              onClick={() => setIsDeleteOpen(false)}
              disabled={deleting}
            >
              Utzi
            </Button>
            <Button
              variant="danger"
              size="sm"
              className="min-h-[44px] rounded-xl px-4"
              onClick={confirmDelete}
              disabled={deleting || !confirmChecked}
              ariaLabel={`Baieztatu ${p.name} ezabatzea`}
            >
              {deleting ? 'Ezabatzen...' : 'Ezabatu'}
            </Button>
          </div>
        </div>
      </Modal>
    </article>
  )
}
