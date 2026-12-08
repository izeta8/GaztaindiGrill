"use client"

import { Suspense, useCallback, useState } from 'react'
import { useMqtt } from '@/hooks/useMqtt'
import { ConnectionStatus as ConnectionStatusEnum, GrillModes } from '@/types'
import { useRunningPrograms } from '@/contexts/RunningProgramsContext'
import { useGrillState } from '@/app/control/hooks/useGrillState'
import { useGrillCommands } from '@/app/control/hooks/useGrillCommands'
import { useCurrentMode } from '@/contexts/CurrentModeContext'
import { GlobalStatusDock } from '@/components/shared/GlobalStatusDock'
import GrillScene from '@/components/three/GrillScene'
import { ControlColumn } from './components/ControlColumn'
import { ProgramNowBar } from './components/ProgramNowBar'
import { ProgramSheet } from './components/ProgramSheet'
import { GrillPositionModal } from './components/GrillPositionModal'
import { Loader2 } from 'lucide-react'

// Picked by hand on a phone.
const IDLE_ZOOM = 1.11
const PROGRAM_ZOOM = 1.23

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
  // The program bar takes room at the bottom: the model gives up some of its headroom for it.
  const hasProgram = isAnyProgramRunning()

  const [selectedGrill, setSelectedGrill] = useState<0 | 1 | null>(null)
  const [sheetGrill, setSheetGrill] = useState<0 | 1 | null>(null)
  const closeSheet = useCallback(() => setSheetGrill(null), [])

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

        {/* Exactly the viewport minus the navbar (56px), so nothing scrolls; the dock's top is 62px up.
            The spacers share the height left over equally above the model, under it and, idle, under
            the pads. With a program the pads, the program bar and the dock are 32px apart instead. */}
        <section className={`min-h-[calc(100dvh-56px)] flex flex-col ${hasProgram ? 'pb-[94px]' : 'pb-[80px]'}`}>
          <div className="flex-1" />

          {/* Modelo 3D: takes the free height before the spacers do, up to 360px */}
          <GrillScene
            className={`w-full basis-0 grow-[1000] max-h-[360px] ${hasProgram ? 'min-h-[220px]' : 'min-h-[240px]'}`}
            modelHeight={hasProgram ? 280 : 340}
            zoom={hasProgram ? PROGRAM_ZOOM : IDLE_ZOOM}
            onGrillSelect={currentMode === undefined ? undefined : handleGrillSelect}
          />

          <div className="flex-1" />

          {/* Esperar a que se fetcheé el modo */}
          {currentMode === undefined && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 animate-in fade-in duration-700">
              <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
              <p className="text-sm font-medium text-gray-400 animate-pulse uppercase tracking-widest">Modua sinkronizatzen...</p>
            </div>
          )}

          {currentMode !== undefined && (
            <div className="flex justify-center items-start gap-[32px] sm:gap-[64px] animate-in fade-in slide-in-from-top-4 duration-500">
              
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

          {hasProgram ? <ProgramNowBar onOpen={setSheetGrill} /> : <div className="flex-1" />}
        </section>
      </div>

      <ProgramSheet
        grillIndex={sheetGrill}
        onClose={closeSheet}
        handleCancelPrograms={[commands0.handleCancelProgram, commands1.handleCancelProgram]}
        handleSkipSteps={[commands0.handleSkipStep, commands1.handleSkipStep]}
        handleEditSteps={[commands0.handleEditStep, commands1.handleEditStep]}
        isConnected={isConnected}
      />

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
