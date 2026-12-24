"use client"

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ChevronLeft, Pause, SkipForward } from "lucide-react";
import { useRunningPrograms } from "@/contexts/RunningProgramsContext";
import { ExecutionDetails } from "./execution/ExecutionDetails";
import { ExecutionSteps } from "./execution/ExecutionSteps";
import { TemperatureHoldLine } from "./execution/TemperatureHoldLine";
import { StepModal, type StepFormState } from "@/app/programs/components/StepModal";
import { EMPTY_STEP_FORM, formToStep, stepToForm } from "@/app/programs/utils/stepForm";
import type { ProgramStep } from "@/types";
import { useOfflineNotice } from "@/hooks/useOfflineNotice";
import { secondsSince } from "@/app/control/hooks/useSecondsSince";
import { useRunningStepNotices } from "@/app/control/hooks/useRunningStepNotices";

type EditStep = (index: number, step: ProgramStep) => void;

type ProgramPanelProps = {
  grillIndex: 0 | 1;
  onGrillChange: (grillIndex: 0 | 1) => void;
  onBack: () => void;
  // Only the panel in view scrolls to the current step.
  isShown: boolean;
  handleCancelPrograms: [(() => void), (() => void)];
  handleSkipSteps: [(() => void), (() => void)];
  handleEditSteps: [EditStep, EditStep];
  isConnected: boolean;
}

export function ProgramPanel({ grillIndex, onGrillChange, onBack, isShown, handleCancelPrograms, handleSkipSteps, handleEditSteps, isConnected }: ProgramPanelProps) {
  const { runningPrograms } = useRunningPrograms();
  const warnOffline = useOfflineNotice();
  const runningProgram = runningPrograms[grillIndex];
  const both = !!runningPrograms[0] && !!runningPrograms[1];

  const bodyRef = useRef<HTMLDivElement>(null);

  // The step being edited for this run, and its form.
  const [editingStep, setEditingStep] = useState<number | null>(null);
  const [stepForm, setStepForm] = useState<StepFormState>(EMPTY_STEP_FORM);
  // The wait under way opens with the time it has left; the firmware starts it again on save.
  const [editsWaitUnderWay, setEditsWaitUnderWay] = useState(false);

  const { notices, noticesFor } = useRunningStepNotices(grillIndex, runningProgram ?? null);

  const currentStepIndex = runningProgram?.currentStepIndex;

  // Scrolls the list by hand: scrollIntoView would also scroll the sliding stage sideways.
  useEffect(() => {
    if (!isShown) return;
    const body = bodyRef.current;
    const current = body?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!body || !current) return;
    const offset = current.getBoundingClientRect().top - body.getBoundingClientRect().top;
    body.scrollTop += offset - (body.clientHeight - current.offsetHeight) / 2;
  }, [isShown, grillIndex, currentStepIndex]);

  if (!runningProgram) return null;

  const steps = runningProgram.steps;
  const programName = runningProgram.name || (runningProgram.programId ? `${runningProgram.programId}. programa` : 'Ezezaguna');
  const referenceType = runningProgram.referenceType ?? 'absolute';
  const canEdit = isConnected && runningProgram.isRunning;

  const openEditStep = (index: number) => {
    const step = steps[index];
    const elapsed = index === runningProgram.currentStepIndex && step.time != null ? secondsSince(step.stepStartUnix) : null;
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
    handleEditSteps[grillIndex](editingStep, result.step);
    setEditingStep(null);
  };

  return (
    <div className="h-full w-full max-w-md mx-auto flex flex-col">
      <div className="px-[4px] pb-[8px]">
        <div className="flex items-center gap-[8px]">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-[2px] -ml-[4px] pl-[4px] pr-[10px] py-[6px] rounded-full bg-card border border-gray-100 shadow-sm text-gray-700 text-sm font-bold active:bg-gray-100"
          >
            <ChevronLeft className="w-[20px] h-[20px]" /> Kontrola
          </button>
          <p className="flex-1 min-w-0 text-xs font-bold text-gray-400 uppercase tracking-wider">
            {grillIndex === 0 ? 'Ezkerreko parrilla' : 'Eskuineko parrilla'} · {runningProgram.currentStepIndex + 1} / {steps.length}
          </p>
          {both && (
            <div className="flex rounded-full bg-gray-100 p-[2px] text-xs font-bold uppercase">
              {([0, 1] as const).map((index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => onGrillChange(index)}
                  className={`px-[10px] py-[4px] rounded-full ${grillIndex === index ? 'bg-card dark:bg-gray-300 text-gray-900 shadow-sm' : 'text-gray-500'}`}
                >
                  {index === 0 ? 'Ezk' : 'Esk'}
                </button>
              ))}
            </div>
          )}
        </div>
        <h3 className="mt-[6px] text-lg font-black text-gray-900 leading-tight uppercase">{programName}</h3>
        {runningProgram.hold && (
          <TemperatureHoldLine hold={runningProgram.hold} grillIndex={grillIndex} />
        )}
      </div>

      {/* A scroll container does not inherit the stage's touch-action, so the sideways swipe needs it again. */}
      <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-[4px]">
        <ExecutionDetails runningProgram={runningProgram} />
        <ExecutionSteps
          steps={steps}
          currentStepIndex={runningProgram.currentStepIndex}
          notices={notices}
          onEdit={canEdit ? openEditStep : undefined}
        />
      </div>

      <div className="flex gap-[8px] px-[4px] pt-[8px]">
        <Button
          onClick={() => handleSkipSteps[grillIndex]()}
          disabled={!runningProgram.isRunning}
          onBlocked={isConnected ? undefined : warnOffline}
          variant="secondary"
          className="flex-1 py-[12px] rounded-xl text-sm font-black uppercase tracking-wide active:scale-95 transition-all"
        >
          <SkipForward className="h-5 w-5 mr-2 flex-shrink-0" /> Saltatu
        </Button>
        <Button
          onClick={() => {
            if (window.confirm(`${grillIndex === 0 ? 'Ezkerreko' : 'Eskuineko'} parrillako programa bertan behera utzi?`)) {
              handleCancelPrograms[grillIndex]();
            }
          }}
          disabled={!runningProgram.isRunning}
          onBlocked={isConnected ? undefined : warnOffline}
          variant="danger"
          className="flex-1 py-[12px] rounded-xl text-sm font-black uppercase tracking-wide active:scale-95 transition-all"
        >
          <Pause className="h-5 w-5 mr-2 flex-shrink-0" /> Ezeztatu
        </Button>
      </div>

      {/* The panel slides with a transform, which would trap the modal's fixed position. */}
      {createPortal(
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
        />,
        document.body
      )}
    </div>
  );
}
