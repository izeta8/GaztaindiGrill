import type { ProgramStep } from "@/types"
import { Thermometer, MoveVertical, RotateCw, Clock, } from "lucide-react"
import { ReactNode } from "react"
import { formatSeconds } from "./parse"

export const parseSteps = (stepsJson: string): ProgramStep[] => {
  try {
    const parsed = JSON.parse(stepsJson)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

// The right grill has neither a rotor nor a thermocouple: the firmware refuses these programs there.
export const needsRotor = (steps: ProgramStep[]) =>
  steps.some((step) => step.rotation != null || step.action === 'flip')

export const needsSensor = (steps: ProgramStep[]) =>
  steps.some((step) => step.temperature != null)

export const getStepIcon = (step: ProgramStep) => {
  if (step.temperature != null) return (<Thermometer className="h-4 w-4 flex-shrink-0" />);
  if (step.position != null) return <MoveVertical className="h-4 w-4 flex-shrink-0" />;
  if (step.rotation != null) return <RotateCw className="h-4 w-4 flex-shrink-0" />;
  return <Clock className="h-4 w-4 flex-shrink-0" />; // Default or time-only steps
};


export const getStepDescription = (step: ProgramStep): ReactNode => {
  if (step.temperature != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium">Tenperatura:</span> {step.temperature}°C</div>
      </div>
    )
  }
  if (step.position != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium">Posizioa:</span> {step.position}</div>
      </div>
    )
  }
  if (step.rotation != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium">Inklinazioa:</span> {step.rotation}°</div>
      </div>
    )
  }
  if (step.time != null) {
    return (
      <div className="leading-tight">
        <div><span className="font-medium">Itxaronaldia:</span> {formatSeconds(step.time)}</div>
      </div>
    )
  }
  return <div className="leading-tight">Pauso ezezaguna</div>
}
