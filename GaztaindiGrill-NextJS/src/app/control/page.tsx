"use client"

import { Suspense, useState } from 'react'
import { useMqtt } from '@/hooks/useMqtt'
import { ConnectionStatus as ConnectionStatusEnum, GrillModes } from '@/types'
import { useRunningPrograms } from '@/contexts/RunningProgramsContext'
import { useGrillState } from '@/app/control/hooks/useGrillState'
import { useGrillCommands } from '@/app/control/hooks/useGrillCommands'
import { useCurrentMode } from '@/contexts/CurrentModeContext'
import { GlobalStatusDock } from '@/components/shared/GlobalStatusDock'
import GrillScene from '@/components/three/GrillScene'
import { ControlColumn } from './components/ControlColumn'
import { ProgramExecutionStatus } from './components/ProgramExecutionStatus'
import { GrillPositionModal } from './components/GrillPositionModal'
import { Loader2 } from 'lucide-react'

function GrillControlContent() {
  const { espConnectionStatus, clientConnectionStatus } = useMqtt()
  const { runningPrograms, isAnyProgramRunning } = useRunningPrograms()
  const { currentMode } = useCurrentMode()
  const isConnected = espConnectionStatus === ConnectionStatusEnum.Online && clientConnectionStatus === ConnectionStatusEnum.Online

  const state0 = useGrillState(0)
  const state1 = useGrillState(1)

  const commands0 = useGrillCommands(0)
  const commands1 = useGrillCommands(1)

  const isDualMode = currentMode === GrillModes.Dual

  const [selectedGrill, setSelectedGrill] = useState<0 | 1 | null>(null)

  const handleGrillSelect = (index: 0 | 1) => {
    // In dual mode both grills move together through grill 0.
    const target = isDualMode ? 0 : index
    if (!isConnected) return
    setSelectedGrill(target)
  }

  const handleMoveGrill = (index: 0 | 1, position: number, rotation?: number) => {
    // Only the left grill can tilt, and then both values travel as one manoeuvre. A height alone
    // goes as set_position, which the firmware also takes while a program runs; set_pose it refuses.
    if (index === 0 && rotation !== undefined && rotation !== state0.rotation) {
      commands0.handleSetPose(position, rotation)
      return
    }
    const commands = index === 0 ? commands0 : commands1
    commands.handleSetPosition(String(position))
  }

  return (
    <div className="bg-gray-50 px-[8px] sm:px-2 font-sans">
      <div className="max-w-4xl mx-auto">

        {/* Dock */}
        <GlobalStatusDock />

        {/* Cabecera */}
        {/* <PageHeader
          pageTitle="Parrillen kontrola"
          pageDescription="Sentsoreen eta eragingailuen jarraipena denbora errealean"
        /> */}

        {/* Exactly the viewport minus the navbar (56px), so nothing scrolls until a program runs.
            The bottom padding keeps the controls clear of the dock. */}
        <section className="min-h-[calc(100dvh-56px)] flex flex-col justify-center pt-4 pb-[80px]">
          {/* Modelo 3D: takes the height left over and draws the model centred in it, the same size on every screen */}
          <GrillScene
            className="w-full flex-1 min-h-[260px] max-h-[440px]"
            modelHeight={320}
            onGrillSelect={currentMode === undefined ? undefined : handleGrillSelect}
          />

          {/* Esperar a que se fetcheé el modo */}
          {currentMode === undefined && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 animate-in fade-in duration-700">
              <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
              <p className="text-sm font-medium text-gray-400 animate-pulse uppercase tracking-widest">Modua sinkronizatzen...</p>
            </div>
          )}

          {currentMode !== undefined && (
            <div className="flex justify-center items-start gap-[32px] sm:gap-[64px] mt-[24px] animate-in fade-in slide-in-from-top-4 duration-500">
              
              {isDualMode ? (
                <ControlColumn
                  label="Parrillak batera"
                  isConnected={isConnected}
                  isRunning={isAnyProgramRunning()}
                  commands={commands0}
                  grillState={state0}
                  grillIndex={0}
                />
              ) : (
                <>
                  <ControlColumn
                    label="Ezkerrekoa"
                    isConnected={isConnected}
                    isRunning={!!runningPrograms[0]}
                    commands={commands0}
                    grillState={state0}
                    grillIndex={0}
                  />

                  <ControlColumn
                    label="Eskuinekoa"
                    isConnected={isConnected}
                    isRunning={!!runningPrograms[1]}
                    commands={commands1}
                    grillState={state1}
                    grillIndex={1}
                  />
                </>
              )}

            </div>
          )}
        </section>

        {/* Ejecucion de programas */}
        {isAnyProgramRunning() && (
          <div className="pb-[80px]">
          <ProgramExecutionStatus
            handleCancelPrograms={[commands0.handleCancelProgram, commands1.handleCancelProgram]}
            handleSkipSteps={[commands0.handleSkipStep, commands1.handleSkipStep]}
            handleEditSteps={[commands0.handleEditStep, commands1.handleEditStep]}
            isConnected={isConnected}
          />
          </div>
        )}
      </div>

      <GrillPositionModal
        grillIndex={selectedGrill}
        isLocked={!isConnected}
        onClose={() => setSelectedGrill(null)}
        onMove={handleMoveGrill}
      />
    </div>
  )
}

export default function GrillControlPage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100dvh-56px)] bg-gray-50 flex items-center justify-center italic text-gray-400">Sistemak sinkronizatzen...</div>}>
      <GrillControlContent />
    </Suspense>
  )
}
