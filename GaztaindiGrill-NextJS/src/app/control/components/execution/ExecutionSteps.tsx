import { Pencil } from "lucide-react";
import { getStepIcon, getStepDescription, formatDuration } from "@/utils";
import { RunningProgramStep } from "@/types";
import { useSecondsSince } from "@/app/control/hooks/useSecondsSince";
import type { StepNoticeText } from "@/app/control/hooks/useRunningStepNotices";

interface ExecutionStepsProps {
  steps: RunningProgramStep[];
  currentStepIndex: number;
  // By step index; null where the step will do what it says.
  notices: (StepNoticeText | null)[];
  // Absent when the grill is offline: nothing could be sent.
  onEdit?: (index: number) => void;
}

// Same precedence as the firmware: time only makes a wait step when nothing else is set.
export const isWaitStep = (step: RunningProgramStep) =>
  step.time != null && step.action == null && step.temperature == null && step.position == null && step.rotation == null;

export function WaitCountdown({ step, className = "text-[0.6875rem]" }: { step: RunningProgramStep; className?: string }) {
  const elapsed = useSecondsSince(step.stepStartUnix);
  if (elapsed === null) return null;

  return (
    <span className={`flex-shrink-0 ${className} font-bold tabular-nums text-blue-600`}>
      {formatDuration(Math.max(0, step.time! - elapsed))}
    </span>
  );
}

// A step under way has already started, except a wait, which the firmware re-reads every pass. An
// action has no value to change.
export const isEditable = (step: RunningProgramStep, index: number, currentStepIndex: number) =>
  step.action == null && (index > currentStepIndex || (index === currentStepIndex && isWaitStep(step)));

export function ExecutionSteps({ steps, currentStepIndex, notices, onEdit }: ExecutionStepsProps) {
  return (
    <div>
      <h4 className="text-[0.625rem] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">Sekuentzia</h4>
      <div className="space-y-1.5">
        {steps.map((step, index) => {
          const isPast = index < currentStepIndex;
          const isCurrent = index === currentStepIndex;
          const notice = notices[index];

          return (
            <div
              key={index}
              aria-current={isCurrent ? 'step' : undefined}
              className={`
                px-[10px] py-2.5 rounded-xl transition-all border
                ${isCurrent 
                  ? 'bg-blue-50 border-blue-200 shadow-sm' 
                  : isPast 
                    ? 'bg-white border-transparent opacity-40' 
                    : 'bg-white border-gray-50 text-gray-500'}
              `}
            >
              <div className="flex items-center gap-2.5">
                <span className={`
                  flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-xs font-black
                  ${isCurrent ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-400'}
                `}>
                  {index + 1}
                </span>
              
                <div className={`flex-shrink-0 ${isCurrent ? 'text-blue-500' : 'text-gray-400'}`}>
                  {getStepIcon(step)}
                </div>
              
                <span className={`text-sm font-semibold flex-grow ${isCurrent ? 'text-blue-900' : ''}`}>
                  {getStepDescription(step)}
                </span>

                {isCurrent && isWaitStep(step) && <WaitCountdown step={step} className="text-lg" />}

                {onEdit && isEditable(step, index, currentStepIndex) && (
                  <button
                    type="button"
                    onClick={() => onEdit(index)}
                    aria-label={`Editatu ${index + 1}. pausoa exekuzio honetan`}
                    className="flex-shrink-0 p-[8px] -my-[4px] -mr-[4px] rounded-full text-gray-500 hover:text-blue-600 hover:bg-blue-50 active:bg-blue-100 transition-colors"
                  >
                    <Pencil className="w-[18px] h-[18px]" />
                  </button>
                )}
              </div>
              {notice && (
                <p className={`mt-1 pl-[2.375rem] text-xs leading-snug ${notice.warning ? 'text-amber-700' : 'text-gray-500'}`}>{notice.text}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
