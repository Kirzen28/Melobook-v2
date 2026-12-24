import React from 'react';
import { DashboardBlockHeight, DashboardBlockWidth } from '../../utils/dashboardUtils';
import { HEIGHT_LABELS, WIDTH_LABELS } from './dashboardShared';
import { GripVertical } from 'lucide-react';

export interface DashboardBlockCustomizeBarProps {
  effectiveHeight: DashboardBlockHeight;
  effectiveWidth: DashboardBlockWidth;
  index: number;
  isCustomizing: boolean;
}

export const DashboardBlockCustomizeBar: React.FC<DashboardBlockCustomizeBarProps> = ({
  effectiveHeight,
  effectiveWidth,
  index,
  isCustomizing,
}) => {
    if (!isCustomizing) return null;

    return (
      <div className="hidden lg:flex mb-3 pb-2.5 border-b border-dashed border-blue-500/30 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[11px] font-semibold cursor-grab active:cursor-grabbing"
            title="Glisser pour déplacer"
          >
            <GripVertical className="w-3.5 h-3.5" />
            <span className="tabular-nums">#{index + 1}</span>
          </span>
          <span className="text-[11px] text-slate-500 dark:text-gray-400">
            Glisser pour déplacer · Étirer un coin pour redimensionner
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {WIDTH_LABELS[effectiveWidth]} · {HEIGHT_LABELS[effectiveHeight]}
          </span>
        </div>
      </div>
    );
};
