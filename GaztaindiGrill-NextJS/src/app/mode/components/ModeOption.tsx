import { Check, Loader2, UtensilsCrossed } from 'lucide-react'
import { cn } from '@/utils'
import type { GrillMode } from '@/types'
import { ModeVideo } from './ModeVideo'

export interface ModeOptionInfo {
  value: GrillMode
  label: string
  description: string
  useCase: string
}

interface ModeOptionProps {
  mode: ModeOptionInfo
  isCurrent: boolean
  // Applied, waiting for the grill to report the new mode.
  isChanging: boolean
  // Why the mode cannot be changed right now, short enough for the button. Null when it can.
  disabledReason: string | null
  onApply: () => void
  // With no grill to answer: the button still looks disabled, but a press calls this to say why.
  onBlocked?: () => void
}

// One mode as a big card with the same light border either way. The current one carries the
// "Orain" badge; the other one always has its button, disabled with the reason when it cannot be used.
export function ModeOption({ mode, isCurrent, isChanging, disabledReason, onApply, onBlocked }: ModeOptionProps) {
  const isDisabled = isChanging || disabledReason !== null

  return (
    <div
      className={cn(
        'flex flex-1 flex-col rounded-2xl border border-gray-200 px-[16px] py-3 md:p-5',
        isCurrent ? 'bg-blue-50/60 dark:bg-blue-500/10' : 'bg-card',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={cn('text-2xl font-semibold', isCurrent ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900')}>{mode.label}</h2>
        {isCurrent && (
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 dark:border-blue-500/30 bg-card px-3 py-0.5 text-sm text-blue-700 dark:text-blue-300">
            <Check className="h-4 w-4" aria-hidden="true" /> Orain
          </span>
        )}
      </div>

      {/* Always the card's full width, so large text makes the page scroll instead of shrinking the video */}
      <div className="my-1 flex flex-1 items-center">
        <ModeVideo mode={mode.value} />
      </div>

      <p className={cn('text-base', isCurrent ? 'text-blue-900 dark:text-blue-200' : 'text-slate-700')}>{mode.description}</p>
      <p className={cn('mt-1 inline-flex items-center gap-1.5 text-sm', isCurrent ? 'text-blue-800 dark:text-blue-300' : 'text-slate-500')}>
        <UtensilsCrossed className="h-4 w-4 shrink-0" aria-hidden="true" /> {mode.useCase}
      </p>

      {!isCurrent && (
        <button
          type="button"
          onClick={onBlocked ?? onApply}
          disabled={isDisabled && !onBlocked}
          aria-disabled={isDisabled}
          className={cn(
            'mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors',
            isDisabled
              ? 'cursor-not-allowed bg-gray-100 text-gray-500'
              : 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800',
          )}
        >
          {isChanging ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Aldatzen…
            </>
          ) : (
            disabledReason ?? 'Ezarri modu hau'
          )}
        </button>
      )}
    </div>
  )
}
