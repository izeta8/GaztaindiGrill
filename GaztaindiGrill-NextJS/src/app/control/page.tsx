"use client"

import { Suspense, useEffect, useRef, useState } from 'react'
import { useMqtt } from '@/hooks/useMqtt'
import { useOfflineNotice } from '@/hooks/useOfflineNotice'
import { ConnectionStatus as ConnectionStatusEnum, GrillModes } from '@/types'
import { useRunningPrograms } from '@/contexts/RunningProgramsContext'
import { useGrillState } from '@/app/control/hooks/useGrillState'
import { useGrillCommands } from '@/app/control/hooks/useGrillCommands'
import { useCurrentMode } from '@/contexts/CurrentModeContext'
import { GlobalStatusDock } from '@/components/shared/GlobalStatusDock'
import GrillScene from '@/components/three/GrillScene'
import { ControlColumn } from './components/ControlColumn'
import { ProgramNowBar } from './components/ProgramNowBar'
import { ProgramPanel } from './components/ProgramPanel'
import { GrillPositionModal } from './components/GrillPositionModal'
import { Loader2 } from 'lucide-react'

// Picked by hand on a phone.
const IDLE_ZOOM = 1.11
const PROGRAM_ZOOM = 1.23

// How far a sideways swipe has to go to change view, and how far it moves before it counts as one.
const SWIPE_PX = 60
const SWIPE_LOCK_PX = 10

function GrillControlContent() {
  const { espConnectionStatus, clientConnectionStatus } = useMqtt()
  const warnOffline = useOfflineNotice()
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

  // While a program runs the pads and the program panel share the room under the model.
  const [showProgram, setShowProgram] = useState(false)
  const [panelGrill, setPanelGrill] = useState<0 | 1>(0)
  const running0 = !!runningPrograms[0]
  const running1 = !!runningPrograms[1]
  const wasRunning = useRef([false, false])

  // A program that starts slides its panel in; once none runs, the pads come back.
  useEffect(() => {
    const running = [running0, running1]
    const started = running.findIndex((now, index) => now && !wasRunning.current[index])
    wasRunning.current = running
    if (started !== -1) {
      setPanelGrill(started as 0 | 1)
      setShowProgram(true)
    }
    if (!running0 && !running1) setShowProgram(false)
  }, [running0, running1])

  const shownGrill: 0 | 1 = runningPrograms[panelGrill] ? panelGrill : panelGrill === 0 ? 1 : 0

  const swipe = useRef<{ x: number; y: number; locked: boolean } | null>(null)
  const swiped = useRef(false)
  const [dragX, setDragX] = useState(0)

  // Not from the hold-to-move pads: they already move the motor while pressed.
  const onSwipeStart = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.touch-none')) return
    swipe.current = { x: e.clientX, y: e.clientY, locked: false }
    swiped.current = false
  }
  const onSwipeMove = (e: React.PointerEvent) => {
    const start = swipe.current
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (!start.locked) {
      if (Math.abs(dy) > SWIPE_LOCK_PX) swipe.current = null
      else if (Math.abs(dx) > SWIPE_LOCK_PX) {
        start.locked = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      return
    }
    setDragX(showProgram ? Math.max(0, dx) : Math.min(0, dx))
  }
  const onSwipeEnd = () => {
    const start = swipe.current
    swipe.current = null
    if (!start?.locked) return
    swiped.current = true
    if (Math.abs(dragX) > SWIPE_PX) setShowProgram(!showProgram)
    setDragX(0)
  }
  // A swipe that ends on the program bar must not also tap it.
  const onSwipeClick = (e: React.MouseEvent) => {
    if (!swiped.current) return
    swiped.current = false
    e.stopPropagation()
  }

  const paneStyle = (offset: number) => ({
    transform: `translateX(calc(${offset}% + ${dragX}px))`,
    transition: dragX ? 'none' : undefined,
  })

  const handleGrillSelect = (index: 0 | 1) => {
    // In dual mode both grills move together through grill 0.
    const target = isDualMode ? 0 : index
    if (!isConnected) {
      warnOffline()
      return
    }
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

  const pads = (
    <div className="flex justify-center items-start gap-[32px] sm:gap-[64px] animate-in fade-in slide-in-from-top-4 duration-500">
      {isDualMode ? (
        <ControlColumn
          label="Parrillak batera"
          isConnected={isConnected}
          commands={commands0}
          grillState={state0}
          grillIndex={0}
        />
      ) : (
        <>
          <ControlColumn
            label="Ezkerrekoa"
            isConnected={isConnected}
            commands={commands0}
            grillState={state0}
            grillIndex={0}
          />

          <ControlColumn
            label="Eskuinekoa"
            isConnected={isConnected}
            commands={commands1}
            grillState={state1}
            grillIndex={1}
          />
        </>
      )}
    </div>
  )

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
            Idle, spacers share the height left over equally above the model, under it and under the
            pads. With a program the stage under the model takes it, 32px above the dock. */}
        <section className={`min-h-[calc(100dvh-56px)] flex flex-col ${hasProgram ? 'pb-[94px]' : 'pb-[80px]'}`}>
          {(!hasProgram || showProgram) && <div className="flex-1" />}

          {/* Modelo 3D: takes the free height before the spacers do, up to 360px. With the program
              panel in view the stage is only as tall as its steps, and the model shrinks to 180px for them. */}
          <GrillScene
            className={`w-full basis-0 grow-[1000] max-h-[360px] ${showProgram ? 'min-h-[180px]' : hasProgram ? 'min-h-[220px]' : 'min-h-[240px]'}`}
            modelHeight={hasProgram ? 280 : 340}
            zoom={hasProgram ? PROGRAM_ZOOM : IDLE_ZOOM}
            onGrillSelect={currentMode === undefined ? undefined : handleGrillSelect}
          />

          {!hasProgram && <div className="flex-1" />}

          {/* Esperar a que se fetcheé el modo */}
          {currentMode === undefined && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 animate-in fade-in duration-700">
              <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
              <p className="text-sm font-medium text-gray-400 animate-pulse uppercase tracking-widest">Modua sinkronizatzen...</p>
            </div>
          )}

          {currentMode !== undefined && !hasProgram && pads}

          {/* The pads and the program panel swap sideways, by swipe or with the bar and "Kontrola". */}
          {currentMode !== undefined && hasProgram && (
            <div
              className={`relative ${showProgram ? 'min-h-0' : 'grow'} flex overflow-hidden touch-pan-y select-none mt-[12px]`}
              onPointerDown={onSwipeStart}
              onPointerMove={onSwipeMove}
              onPointerUp={onSwipeEnd}
              onPointerCancel={onSwipeEnd}
              onClickCapture={onSwipeClick}
            >
              {/* The pane in view is in flow and sizes the stage; the other one only overlays it. */}
              <div
                className={`${showProgram ? 'absolute inset-0' : 'w-full flex-shrink-0'} flex flex-col transition-transform duration-300`}
                style={paneStyle(showProgram ? -100 : 0)}
                aria-hidden={showProgram}
                inert={showProgram}
              >
                <div className="flex-1" />
                {pads}
                <div className="flex-1 min-h-[24px]" />
                <ProgramNowBar onOpen={(index) => { setPanelGrill(index); setShowProgram(true) }} />
              </div>

              <div
                className={`${showProgram ? 'w-full flex-shrink-0' : 'absolute inset-0'} transition-transform duration-300`}
                style={paneStyle(showProgram ? 0 : 100)}
                aria-hidden={!showProgram}
                inert={!showProgram}
              >
                <ProgramPanel
                  grillIndex={shownGrill}
                  onGrillChange={setPanelGrill}
                  onBack={() => setShowProgram(false)}
                  isShown={showProgram}
                  handleCancelPrograms={[commands0.handleCancelProgram, commands1.handleCancelProgram]}
                  handleSkipSteps={[commands0.handleSkipStep, commands1.handleSkipStep]}
                  handleEditSteps={[commands0.handleEditStep, commands1.handleEditStep]}
                  isConnected={isConnected}
                />
              </div>
            </div>
          )}

          {!hasProgram && <div className="flex-1" />}
        </section>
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
