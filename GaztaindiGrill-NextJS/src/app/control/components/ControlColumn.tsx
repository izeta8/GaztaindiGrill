"use client"

import { GrillState } from '@/types'
import { useGrillCommands } from '@/app/control/hooks/useGrillCommands'
import { ChevronUp, ChevronDown, CircleStop, RotateCw, RotateCcw } from 'lucide-react'
import { PAYLOAD_UP, PAYLOAD_DOWN, PAYLOAD_STOP, PAYLOAD_CLOCKWISE, PAYLOAD_COUNTER_CLOCKWISE } from '@/constants/mqtt'
import { ControlPad } from './ControlPad'

interface ControlColumnProps {
  label: string;
  isConnected: boolean;
  commands: ReturnType<typeof useGrillCommands>;
  grillState: GrillState;
  grillIndex: 0 | 1;
}

export function ControlColumn({ label, isConnected, commands, grillState, grillIndex }: ControlColumnProps) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-[16px]">{label}</span>

      <div className="relative">
        
        <div className="flex flex-col items-center gap-[32px]">
          
          {/* --- PADS DE CONTROL --- */}
          <div className="relative flex items-center justify-center gap-[12px]">
            {grillIndex === 0 && (
              <ControlPad
                onUp={() => commands.handleRotationCommand(PAYLOAD_COUNTER_CLOCKWISE)}
                onStop={() => commands.handleRotationCommand(PAYLOAD_STOP)}
                onDown={() => commands.handleRotationCommand(PAYLOAD_CLOCKWISE)}
                isConnected={isConnected}
                movement={grillState.rotation_movement}
                holdToMove
                icons={{ up: RotateCcw, stop: CircleStop, down: RotateCw }}
              />
            )}

            <ControlPad
              onUp={() => commands.handleDirectionCommand(PAYLOAD_UP)}
              onStop={() => commands.handleDirectionCommand(PAYLOAD_STOP)}
              onDown={() => commands.handleDirectionCommand(PAYLOAD_DOWN)}
              isConnected={isConnected}
              movement={grillState.movement}
              icons={{ up: ChevronUp, stop: CircleStop, down: ChevronDown }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
