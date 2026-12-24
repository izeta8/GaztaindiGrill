import { Button } from '@/components/ui/Button';
import { useOfflineNotice } from '@/hooks/useOfflineNotice';
import { GrillDirection, GrillRotation } from '@/types';
import { PAYLOAD_UP, PAYLOAD_DOWN, PAYLOAD_STOP, PAYLOAD_CLOCKWISE, PAYLOAD_COUNTER_CLOCKWISE } from '@/constants/mqtt';

interface ControlPadProps {
  onUp: () => void;
  onStop: () => void;
  onDown: () => void;
  isConnected: boolean;
  movement: GrillDirection | GrillRotation; // Supports both types
  // Press-and-hold: up/down move while held and stop on release, instead of toggling with
  // separate clicks. Off by default, so vertical movement keeps its existing click behavior.
  holdToMove?: boolean;
  icons: {
    up: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    stop: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    down: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  };
}

export function ControlPad({ onUp, onStop, onDown, isConnected, movement, holdToMove = false, icons }: ControlPadProps) {
  const warnOffline = useOfflineNotice();
  const onBlocked = isConnected ? undefined : warnOffline;

  const IconUp = icons.up;
  const IconStop = icons.stop;
  const IconDown = icons.down;

  const isUpActive = movement === PAYLOAD_UP || movement === PAYLOAD_COUNTER_CLOCKWISE;
  const isDownActive = movement === PAYLOAD_DOWN || movement === PAYLOAD_CLOCKWISE;
  const isStopActive = movement === PAYLOAD_STOP;

  // Pointer capture routes the release to this button even if the pointer left it first (a
  // finger or mouse dragged off while held), so the motor always gets its stop.
  const holdHandlers = (action: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      action();
    },
    onPointerUp: onStop,
    onPointerCancel: onStop,
  });

  const upHandlers = holdToMove ? holdHandlers(onUp) : { onClick: onUp };
  const downHandlers = holdToMove ? holdHandlers(onDown) : { onClick: onDown };

  return (
    <div className="bg-card p-[8px] rounded-2xl shadow-sm border border-gray-100 flex flex-col gap-[6px] w-[64px]">
      <Button
        {...upHandlers}
        onBlocked={onBlocked}
        className={`w-full h-[48px] px-[0px] rounded-xl transition-all group p-[0px] border-none ${holdToMove ? 'touch-none' : ''} ${
          isUpActive
            ? 'bg-gray-700 text-white dark:text-gray-50 hover:bg-gray-600 shadow-lg scale-[1.02]'
            : 'bg-slate-50 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-black dark:text-gray-900'
        }`}
      >
        <IconUp className={`h-[20px] w-[20px] group-active:scale-125 transition-transform ${isUpActive ? 'text-white dark:text-gray-50' : 'text-black dark:text-gray-900'}`} />
      </Button>

      <Button
        onClick={onStop}
        onBlocked={onBlocked}
        variant="secondary"
        className={`w-full h-[48px] px-[0px] rounded-xl border-none transition-all p-[0px] ${
          isStopActive
            ? 'bg-gray-700 text-white dark:text-gray-50 shadow-lg'
            : 'bg-slate-100 text-black dark:text-gray-900'
        }`}
      >
        <IconStop className={`h-[20px] w-[20px] transition-colors ${isStopActive ? 'text-white dark:text-gray-50' : 'text-black dark:text-gray-900'}`} />
      </Button>

      <Button
        {...downHandlers}
        onBlocked={onBlocked}
        className={`w-full h-[48px] px-[0px] rounded-xl transition-all group p-[0px] border-none ${holdToMove ? 'touch-none' : ''} ${
          isDownActive
            ? 'bg-gray-700 text-white dark:text-gray-50 hover:bg-gray-600 shadow-lg scale-[1.02]'
            : 'bg-slate-50 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-black dark:text-gray-900'
        }`}
      >
        <IconDown className={`h-[20px] w-[20px] group-active:scale-125 transition-transform ${isDownActive ? 'text-white dark:text-gray-50' : 'text-black dark:text-gray-900'}`} />
      </Button>
    </div>
  );
}
