import { Thermometer } from "lucide-react";
import { useGrillState } from "@/app/control/hooks/useGrillState";
import type { TemperatureHold } from "@/types";

interface TemperatureHoldLineProps {
  hold: TemperatureHold;
  grillIndex: 0 | 1;
}

// A state line rather than toasts: the firmware re-sends it whenever it changes, and a toast per
// change would pile up over a long cook.
export function TemperatureHoldLine({ hold, grillIndex }: TemperatureHoldLineProps) {
  const { temperature: current } = useGrillState(grillIndex);
  const target = `${hold.temperature}°C`;

  const lines: Record<TemperatureHold['status'], { text: string; warning: boolean }> = {
    reaching: { text: `${target} bilatzen`, warning: false },
    holding: { text: `${hold.temperature} ±${hold.band}°C mantentzen`, warning: false },
    fire_too_weak: { text: 'Su ahula: parrilla gutxienekoan', warning: true },
    fire_too_strong: { text: 'Su indartsuegia: parrilla gehienekoan', warning: true },
    not_reached: { text: `Ez da ${target} tenperaturara iritsi`, warning: true },
    sensor_failed: { text: 'Termoparea irakurketarik gabe', warning: true },
  };
  const { text, warning } = lines[hold.status];

  return (
    <div
      className={`inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full text-[0.6875rem] font-bold ${
        warning ? 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400'
      }`}
    >
      <Thermometer className="h-3.5 w-3.5" />
      <span>{text}</span>
      {current !== null && <span className="font-medium opacity-70">· orain {current}°C</span>}
    </div>
  );
}
