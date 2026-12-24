"use client";

import React, { useEffect } from "react";
import { useMqtt } from "@/hooks/useMqtt";
import { useCurrentMode } from "@/contexts/CurrentModeContext";
import { useRunningPrograms } from "@/contexts/RunningProgramsContext";
import { 
  Flame, Hand, Smartphone, Heater, 
  ArrowDownUp, ArrowsUpFromLine, Loader2
} from "lucide-react";
import { ConnectionStatus, GrillModes } from "@/types";
import { cn } from "@/utils";
import { COLORS } from "@/constants";

export const GlobalStatusDock = () => {
  const { espConnectionStatus, clientConnectionStatus } = useMqtt();
  const { currentMode } = useCurrentMode();
  const { runningPrograms } = useRunningPrograms();

  const isGrillRunning = (idx: 0 | 1) => runningPrograms[idx]?.isRunning;

  return (
    <div className="fixed bottom-[20px] left-1/2 -translate-x-1/2 z-[100] w-fit">
      <div className="flex items-center gap-[12px] px-[16px] py-[8px] bg-card/70 backdrop-blur-md border border-white/20 dark:border-white/10 shadow-lg rounded-full ring-1 ring-black/5 dark:ring-white/10">
        
        {/* Conectividad */}
        <div className="flex gap-[12px]">
          <StatusDot status={clientConnectionStatus} icon={<Smartphone className="w-[16px] h-[16px] text-white" />} title="Aplikazioa" />
          <StatusDot status={espConnectionStatus} icon={<Heater className="w-[16px] h-[16px] text-white" />} title="Parrilla" />
        </div>

        <div className="h-[16px] w-px bg-gray-500 dark:bg-gray-300 mx-[4px]" />

        {/* Modo */}
        <div
          className="flex items-center"
          title={currentMode ? `Modua: ${currentMode === GrillModes.Dual ? 'Batera' : 'Banaka'}` : "Modua eskuratzen..."}
        >
          {!currentMode ? (
            <Loader2 className="w-[20px] h-[20px] text-gray-400 animate-spin" />
          ) : currentMode === GrillModes.Dual ? (
            <ArrowsUpFromLine className={`w-[20px] h-[20px] text-${COLORS.SINGLE_MODE}-600`} />
          ) : (
            <ArrowDownUp className={`w-[20px] h-[20px] text-${COLORS.DUAL_MODE}-600`} />
          )}
        </div>

        <div className="h-[16px] w-px bg-gray-500 dark:bg-gray-300 mx-[4px]" />

        {/* Programas Ejecutando */}
        <div className="flex items-center gap-[8px]">
          <GrillIndicator side="Ezk" isRunning={isGrillRunning(0)} />
          <GrillIndicator side="Esk" isRunning={isGrillRunning(1)} />
        </div>
      </div>
    </div>
  );
};

// Componente para los puntos de estado tipo "notificación"
const StatusDot = ({ status, icon, title }: { status: ConnectionStatus, icon: React.ReactNode, title: string }) => {
  const colors = {
    [ConnectionStatus.Online]: "bg-green-500",
    [ConnectionStatus.Connecting]: "bg-yellow-500 animate-pulse",
    [ConnectionStatus.Offline]: "bg-red-500",
  };

  return (
    <div className={cn("relative p-[4px] rounded-full shadow-sm", colors[status])} title={title}>
      {icon}
    </div>
  );
};

// Indicador minimalista para cada parrilla
const GrillIndicator = ({ side, isRunning }: { side: string, isRunning?: boolean }) => (
  <div className="flex items-center gap-[4px]">
    <span className="text-[12px] font-bold text-gray-500">{side}</span>
    {isRunning ? (
      <Flame className="w-[16px] h-[16px] text-orange-500 animate-pulse" />
    ) : (
      <Hand className="w-[16px] h-[16px] text-gray-800" />
    )}
  </div>
);