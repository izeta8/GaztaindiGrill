"use client"

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useMqtt } from '@/hooks/useMqtt'
import { useOfflineNotice } from '@/hooks/useOfflineNotice'
import { ModeOption, type ModeOptionInfo } from './components/ModeOption'
import type { GrillMode } from '@/types'
import { TOPICS } from '@/constants/mqtt'
import { ConnectionStatus as ConnectionStatusEnum, GrillModes } from '@/types'
import { useRunningPrograms } from '@/contexts/RunningProgramsContext'
import { useCurrentMode } from '@/contexts/CurrentModeContext'
import { GlobalStatusDock } from '@/components/shared/GlobalStatusDock'

const MODES: ModeOptionInfo[] = [
  {
    value: GrillModes.Single,
    label: 'Banaka',
    description: 'Parrilla bakoitza bere aldetik mugitzen da.',
    useCase: 'Ohikoa: gauza bat parrilla bakoitzean',
  },
  {
    value: GrillModes.Dual,
    label: 'Batera',
    description: 'Biak batera mugitzen dira, altuera berean.',
    useCase: 'Burruntzientzat',
  },
]

// How long to wait for the grill to report the new mode before giving up.
const CHANGE_TIMEOUT_MS = 10_000

export default function ModePage() {
  const { sendCommand, espConnectionStatus, clientConnectionStatus } = useMqtt()
  const warnOffline = useOfflineNotice()
  const { isAnyProgramRunning } = useRunningPrograms()
  const { currentMode } = useCurrentMode()

  const [changingTo, setChangingTo] = useState<GrillMode | null>(null)

  const isConnected = espConnectionStatus === ConnectionStatusEnum.Online && clientConnectionStatus === ConnectionStatusEnum.Online
  const isRunning = isAnyProgramRunning()
  // Shown on the disabled button, so it stays short.
  const disabledReason = !isConnected ? 'Konexiorik gabe' : isRunning ? 'Programa martxan dago' : null

  // The change is done once the grill reports the new mode.
  useEffect(() => {
    if (changingTo && currentMode === changingTo) setChangingTo(null)
  }, [changingTo, currentMode])

  useEffect(() => {
    if (!changingTo) return
    const timer = setTimeout(() => {
      setChangingTo(null)
      toast.error('Parrillak ez du modua aldatu. Saiatu berriro.')
    }, CHANGE_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [changingTo])

  const handleApply = async (mode: GrillMode) => {
    if (disabledReason) return
    setChangingTo(mode)
    try {
      await sendCommand(`grill/${TOPICS.MODE.REQUEST_MODE_CHANGE}`, mode)
    } catch (error) {
      setChangingTo(null)
      toast.error('Ezin izan da modua aldatu.')
      console.error('Mode change error:', error)
    }
  }

  return (
    <div className="bg-gray-50 px-[12px] sm:px-4 font-sans">
      <GlobalStatusDock />

      {/* The viewport minus the navbar (56px): the cards share the height. The bottom padding keeps the dock clear. */}
      <section className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-3xl flex-col pt-4 pb-[80px]">
        <h1 className="mb-3 text-2xl font-semibold text-slate-900">Parrillen modua</h1>

        {currentMode === undefined ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" aria-hidden="true" />
            <p className="text-base">Modua kargatzen…</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-3 md:flex-row">
            {MODES.map((mode) => (
              <ModeOption
                key={mode.value}
                mode={mode}
                isCurrent={currentMode === mode.value}
                isChanging={changingTo === mode.value}
                disabledReason={disabledReason}
                onApply={() => handleApply(mode.value)}
                onBlocked={isConnected ? undefined : warnOffline}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
