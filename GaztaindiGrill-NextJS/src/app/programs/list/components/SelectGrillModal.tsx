"use client"

import { Modal } from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import type { Program } from "@/types"
import { Loader } from "lucide-react"
import { useRunningPrograms } from "@/contexts/RunningProgramsContext"
import { useSimulatedGrill } from "@/app/control/hooks/useRunningStepNotices"
import { needsRotor, needsSensor, parseSteps, planSimulation, stepNotice } from "@/utils"

interface Props {
  isOpen: boolean
  onClose: () => void
  onSelect: (side: 0 | 1) => void
  program: Program | null
  loading?: boolean
}

function WarningLine() {
  return (
    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
      Pauso batzuek ez dute idatzitakoa egingo. Ikusi xehetasunak Kontrola atalean, programaren exekuzioan.
    </p>
  )
}

export function SelectGrillModal({ isOpen, onClose, onSelect, program, loading = false }: Props) {
  const { runningPrograms } = useRunningPrograms()

  const leftGrillState = runningPrograms[0]
  const rightGrillState = runningPrograms[1]

  const isGrill0Busy = !!leftGrillState
  const isGrill1Busy = !!rightGrillState

  const steps = program ? parseSteps(program.stepsJson) : []
  const grill1Lacks: string[] = []
  if (needsRotor(steps)) grill1Lacks.push('Parrilla honek ez du errotorerik: programak biraketak ditu')
  if (needsSensor(steps)) grill1Lacks.push('Parrilla honek ez du termoparerik: programak tenperatura-pausoak ditu')
  const isGrill1Blocked = grill1Lacks.length > 0

  // Whether a step will not do what it says from where that grill is now. The steps themselves
  // are listed on /control once the program runs.
  const grill0 = useSimulatedGrill(0)
  const grill1 = useSimulatedGrill(1)
  const hasWarning = ({ pose, hasRotor }: typeof grill0) => {
    if (!program || !pose) return false
    return planSimulation(steps, program.referenceType, pose, { hasRotor })
      .some((simulated) => stepNotice(simulated)?.warning)
  }
  const warns0 = !loading && !isGrill0Busy && hasWarning(grill0)
  const warns1 = !loading && !isGrill1Busy && !isGrill1Blocked && hasWarning(grill1)

  const leftGrillButtonText = () => {
    if (loading) return <span className="inline-flex items-center gap-2"><Loader className="h-4 w-4 animate-spin" /> Konektatzen...</span>
    if (isGrill0Busy) return <span className="truncate" title={leftGrillState?.name || `${leftGrillState.programId}. programa`}>Okupatuta: {leftGrillState.name || `Programa: ${leftGrillState?.programId}`}</span>
    return 'Ezkerrekoa'
  }

  const rightGrillButtonText = () => {
    if (loading) return <span className="inline-flex items-center gap-2"><Loader className="h-4 w-4 animate-spin" /> Konektatzen...</span>
    if (isGrill1Busy) return <span className="truncate" title={rightGrillState.name || `${rightGrillState?.programId}. programa`}>Okupatuta: {rightGrillState.name || `Programa: ${rightGrillState.programId}`}</span>
    return 'Eskuinekoa'
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-5">
        <h3 className="mb-2 text-lg font-semibold text-slate-900">Parrilla aukeratu</h3>
        <p className="mb-4 text-sm text-slate-600">
          {program ? (
            <>Zein parrillatan exekutatu nahi duzu &quot;{program.name}&quot;?</>
          ) : (
            'Zein parrillatan exekutatu nahi duzu programa?'
          )}
        </p>
        {/* Always 50/50 so left and right match the physical grills; each column keeps its own warning below. */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <Button
              onClick={() => onSelect(0)}
              size="sm"
              className="min-h-[44px] w-full rounded-xl px-2.5"
              disabled={loading || isGrill0Busy}
              variant={isGrill0Busy ? "secondary" : "primary"}
            >
              {leftGrillButtonText()}
            </Button>
            {warns0 && <WarningLine />}
          </div>
          <div className="min-w-0">
            <Button
              onClick={() => onSelect(1)}
              size="sm"
              className="min-h-[44px] w-full rounded-xl px-2.5"
              disabled={loading || isGrill1Busy || isGrill1Blocked}
              variant={isGrill1Busy || isGrill1Blocked ? "secondary" : "primary"}
            >
              {rightGrillButtonText()}
            </Button>
            {warns1 && <WarningLine />}
            {!loading && !isGrill1Busy && grill1Lacks.map((reason) => (
              <p key={reason} className="mt-2 text-xs text-slate-500">{reason}</p>
            ))}
          </div>
        </div>
        <div className="mt-6 flex gap-3">
          <Button onClick={onClose} variant="secondary" className="min-h-[44px] flex-1 rounded-xl" disabled={loading}>Utzi</Button>
        </div>
      </div>
    </Modal>
  )
}
