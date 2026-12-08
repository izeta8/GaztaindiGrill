"use client"

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Pause, SkipForward, X } from "lucide-react";
import { useRunningPrograms } from "@/contexts/RunningProgramsContext";
import { ExecutionDetails } from "./execution/ExecutionDetails";
import { ExecutionSteps } from "./execution/ExecutionSteps";
import { TemperatureHoldLine } from "./execution/TemperatureHoldLine";
import { StepModal, type StepFormState } from "@/app/programs/components/StepModal";
import { EMPTY_STEP_FORM, formToStep, stepToForm } from "@/app/programs/utils/stepForm";
import type { ProgramStep } from "@/types";
import { secondsSince } from "@/app/control/hooks/useSecondsSince";
import { useRunningStepNotices } from "@/app/control/hooks/useRunningStepNotices";

type EditStep = (index: number, step: ProgramStep) => void;

type ProgramSheetProps = {
  // The grill whose program is shown; null keeps the sheet closed.
  grillIndex: 0 | 1 | null;
  onClose: () => void;
  handleCancelPrograms: [(() => void), (() => void)];
  handleSkipSteps: [(() => void), (() => void)];
  handleEditSteps: [EditStep, EditStep];
  isConnected: boolean;
}

// How far down the sheet has to be dragged to close.
const CLOSE_DRAG_PX = 100;

export function ProgramSheet({ grillIndex, onClose, handleCancelPrograms, handleSkipSteps, handleEditSteps, isConnected }: ProgramSheetProps) {
  const { runningPrograms } = useRunningPrograms();
  const activeTab = grillIndex ?? 0;
  const runningProgram = grillIndex === null ? null : runningPrograms[grillIndex];

  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // The step being edited for this run, and its form.
  const [editingStep, setEditingStep] = useState<number | null>(null);
  const [stepForm, setStepForm] = useState<StepFormState>(EMPTY_STEP_FORM);
  // The wait under way opens with the time it has left; the firmware starts it again on save.
  const [editsWaitUnderWay, setEditsWaitUnderWay] = useState(false);

  const { notices, noticesFor } = useRunningStepNotices(activeTab, runningProgram ?? null);

  const isOpen = !!runningProgram;

  // The program may end while the sheet is open.
  useEffect(() => {
    if (grillIndex !== null && !runningProgram) onClose();
  }, [grillIndex, runningProgram, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    bodyRef.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'center' });
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [isOpen]);

  if (!runningProgram) return null;

  const currentStepIndex = runningProgram.currentStepIndex;
  const steps = runningProgram.steps;
  const programName = runningProgram.name || (runningProgram.programId ? `${runningProgram.programId}. programa` : 'Ezezaguna');
  const referenceType = runningProgram.referenceType ?? 'absolute';
  const canEdit = isConnected && runningProgram.isRunning;
  const canAct = isConnected && runningProgram.isRunning;

  const openEditStep = (index: number) => {
    const step = steps[index];
    const elapsed = index === currentStepIndex && step.time != null ? secondsSince(step.stepStartUnix) : null;
    setEditsWaitUnderWay(elapsed !== null);
    setStepForm(stepToForm(elapsed === null ? step : { time: Math.max(0, step.time! - elapsed) }));
    setEditingStep(index);
  };

  // The program with the value being typed in place, so the notice follows each keystroke.
  const edited = editingStep !== null ? formToStep(stepForm, referenceType) : null;
  const editNotice = editingStep !== null && edited && 'step' in edited
    ? noticesFor(steps.map((step, index) => index === editingStep ? edited.step : step))[editingStep]
    : null;

  const handleEditSubmit = () => {
    if (editingStep === null) return;
    const result = formToStep(stepForm, referenceType);
    if (!result) return;
    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    handleEditSteps[activeTab](editingStep, result.step);
    setEditingStep(null);
  };

  const onDragStart = (e: React.PointerEvent) => {
    dragStart.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, e.clientY - dragStart.current));
  };
  const onDragEnd = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (dragY > CLOSE_DRAG_PX) onClose();
    setDragY(0);
  };

  return (
    // The edit modal sits outside the sliding panel: a transformed parent would trap its fixed position.
    <div className="fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-labelledby="program-sheet-title">
      <div className="absolute inset-0 bg-black/40 animate-in fade-in duration-200" onClick={onClose} />

      <div
        className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-md max-h-[92dvh] flex flex-col bg-white rounded-t-3xl shadow-2xl animate-in slide-in-from-bottom duration-300"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, transition: dragY ? 'none' : undefined }}
      >
        {/* Handle and header: drag down to close */}
        <div
          className="touch-none cursor-grab px-[16px] pt-[8px] pb-[12px] border-b border-gray-100"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <div className="mx-auto mb-[8px] h-[5px] w-[44px] rounded-full bg-gray-300" />
          <div className="flex items-start gap-[8px]">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                {activeTab === 0 ? 'Ezkerreko parrilla' : 'Eskuineko parrilla'} · {currentStepIndex + 1} / {steps.length} pausoa
              </p>
              <h3 id="program-sheet-title" className="text-lg font-black text-gray-900 leading-tight uppercase">
                {programName}
              </h3>
            </div>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              aria-label="Itxi"
              className="flex-shrink-0 p-[10px] -mr-[6px] rounded-full bg-gray-100 text-gray-600 active:bg-gray-200"
            >
              <X className="w-[22px] h-[22px]" />
            </button>
          </div>
          {runningProgram.hold && (
            <TemperatureHoldLine hold={runningProgram.hold} grillIndex={activeTab} />
          )}
        </div>

        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-[16px] py-[12px]">
          <ExecutionDetails runningProgram={runningProgram} />
          <ExecutionSteps
            steps={steps}
            currentStepIndex={currentStepIndex}
            notices={notices}
            onEdit={canEdit ? openEditStep : undefined}
          />
        </div>

        <div className="flex flex-col gap-[8px] px-[16px] pt-[10px] pb-[16px] border-t border-gray-100">
          <Button
            onClick={() => handleSkipSteps[activeTab]()}
            disabled={!canAct}
            variant="secondary"
            className="w-full py-[14px] rounded-xl text-sm font-black uppercase tracking-wide active:scale-95 transition-all"
          >
            <SkipForward className="h-5 w-5 mr-2" /> Pausoa saltatu
          </Button>
          <Button
            onClick={() => {
              if (window.confirm(`${activeTab === 0 ? 'Ezkerreko' : 'Eskuineko'} parrillako programa bertan behera utzi?`)) {
                handleCancelPrograms[activeTab]();
              }
            }}
            disabled={!canAct}
            variant="danger"
            className="w-full py-[14px] rounded-xl text-sm font-black uppercase tracking-wide active:scale-95 transition-all"
          >
            <Pause className="h-5 w-5 mr-2" /> Programa bertan behera utzi
          </Button>
        </div>
      </div>

      <StepModal
        referenceType={referenceType}
        isOpen={editingStep !== null}
        onClose={() => setEditingStep(null)}
        stepForm={stepForm}
        setStepForm={setStepForm}
        onSubmit={handleEditSubmit}
        editingStep={editingStep}
        lockedType
        note={editsWaitUnderWay ? 'Itxaronaldi hau martxan dago jada: jartzen duzun denborarekin berriro hasiko da.' : undefined}
        notice={editNotice}
      />
    </div>
  );
}
