import { User, BarChart3, Info, MoveVertical } from "lucide-react";
import { RunningProgram } from "@/types";

interface ExecutionDetailsProps {
  runningProgram: RunningProgram;
}

export function ExecutionDetails({ runningProgram }: ExecutionDetailsProps) {
  const isRelative = runningProgram.referenceType === 'relative';

  return (
    <div className="@container mb-4 bg-gray-50/50 rounded-lg border border-gray-100 overflow-hidden">

      {/* Row 1: Author, Uses and Mode; one per row when a large font leaves no room for three */}
      <div className="grid grid-cols-1 @[19rem]:grid-cols-3 divide-y @[19rem]:divide-y-0 @[19rem]:divide-x divide-gray-100 border-b border-gray-100">
        <div className="flex items-center gap-2 px-[10px] py-2">
          <User className="h-3 w-3 text-gray-400 flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[0.5rem] font-bold text-gray-400 uppercase leading-none mb-1">Egilea</span>
            <span className="text-[0.625rem] font-bold text-gray-700 truncate">{runningProgram.creatorName ?? 'Sist.'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-[10px] py-2">
          <BarChart3 className="h-3 w-3 text-gray-400 flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[0.5rem] font-bold text-gray-400 uppercase leading-none mb-1">Erabilerak</span>
            <span className="text-[0.625rem] font-bold text-gray-700">{runningProgram.usageCount ?? 0}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-[10px] py-2">
          <MoveVertical className="h-3 w-3 text-gray-400 flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[0.5rem] font-bold text-gray-400 uppercase leading-none mb-1">Modua</span>
            <span className={`text-[0.625rem] font-bold truncate ${isRelative ? 'text-amber-600 dark:text-amber-400' : 'text-gray-700'}`}>
              {isRelative ? 'Erlatiboa' : 'Absolutua'}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Description */}
      <div className="px-[10px] py-2 flex items-start gap-2">
        <Info className="h-3 w-3 text-gray-400 mt-0.5 flex-shrink-0" />
        <div className="flex flex-col min-w-0">
          <span className="text-[0.5rem] font-bold text-gray-400 uppercase leading-none mb-1">Deskribapena</span>
          <p className="text-[0.625rem] font-bold text-gray-600 italic line-clamp-2 leading-relaxed">
            {runningProgram.description || 'Programa honek ez du deskribapenik.'}
          </p>
        </div>
      </div>
    </div>
  );
}
