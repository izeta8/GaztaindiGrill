"use client"

import { ChevronUp, Flame } from "lucide-react";
import { useRunningPrograms } from "@/contexts/RunningProgramsContext";
import { getStepIcon, getStepDescription } from "@/utils";
import type { RunningProgram } from "@/types";
import { useSecondsSince } from "@/app/control/hooks/useSecondsSince";
import { isWaitStep, WaitCountdown } from "./execution/ExecutionSteps";

interface ProgramNowBarProps {
  onOpen: (grillIndex: 0 | 1) => void;
}

// One row per running program, always in sight above the dock; tapping it opens the program sheet.
export function ProgramNowBar({ onOpen }: ProgramNowBarProps) {
  const { runningPrograms } = useRunningPrograms();
  const both = !!runningPrograms[0] && !!runningPrograms[1];

  return (
    <div className="sticky bottom-[94px] z-10 mt-[32px] flex flex-col gap-[8px] w-full max-w-md mx-auto">
      {([0, 1] as const).map((index) => {
        const program = runningPrograms[index];
        if (!program) return null;
        return (
          <NowBarRow
            key={index}
            program={program}
            label={both ? (index === 0 ? 'Ezk' : 'Esk') : null}
            onOpen={() => onOpen(index)}
          />
        );
      })}
    </div>
  );
}

function NowBarRow({ program, label, onOpen }: { program: RunningProgram; label: string | null; onOpen: () => void }) {
  const index = Math.max(0, program.currentStepIndex);
  const total = program.steps.length;
  const step = program.steps[index];
  const name = program.name || `${program.programId}. programa`;

  // A wait also fills the bar while it counts down.
  const elapsed = useSecondsSince(step && isWaitStep(step) ? step.stepStartUnix : undefined);
  const withinStep = elapsed !== null && step?.time ? Math.min(1, elapsed / step.time) : 0;
  const progress = total > 0 ? ((index + withinStep) / total) * 100 : 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${name}: xehetasunak ireki`}
      className="w-full text-left bg-white rounded-2xl border border-gray-200 shadow-lg overflow-hidden active:scale-[0.98] transition-transform"
    >
      <div className="flex items-center gap-[8px] px-[12px] pt-[8px]">
        <Flame className="h-4 w-4 text-orange-500 animate-pulse flex-shrink-0" />
        {label && <span className="text-xs font-bold text-gray-400 uppercase">{label}</span>}
        <span className="flex-1 min-w-0 truncate text-sm font-black text-gray-900 uppercase">{name}</span>
        <span className="text-xs font-bold text-gray-400 tabular-nums">{index + 1}/{total}</span>
        <ChevronUp className="h-5 w-5 text-gray-400 flex-shrink-0" />
      </div>

      {step && (
        <div className="flex items-center gap-[8px] px-[12px] pt-[4px] pb-[8px] text-blue-700">
          {getStepIcon(step)}
          <span className="flex-1 min-w-0 text-sm font-semibold">{getStepDescription(step)}</span>
          {isWaitStep(step) && <WaitCountdown step={step} className="text-base" />}
        </div>
      )}

      <div className="h-[4px] bg-blue-100">
        <div className="h-full bg-blue-500 transition-[width] duration-1000 ease-linear" style={{ width: `${progress}%` }} />
      </div>
    </button>
  );
}
