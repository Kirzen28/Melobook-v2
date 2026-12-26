import React from 'react';
import { AccessPermission, Group } from '../../types';
import { formatAccessSummary } from '../../utils/accessUtils';
import { DEFAULT_DASHBOARD_LAYOUT, DashboardBlockConfig, moveDashboardBlockByDelta } from '../../utils/dashboardUtils';
import { BLOCK_LABELS } from './dashboardShared';
import { ArrowDown, ArrowUp, Check, LayoutGrid, Music2, Play, Plus, RotateCcw } from 'lucide-react';

export interface DashboardHeaderAndOrganizerProps {
  blockLayout: DashboardBlockConfig[];
  canAccessRepertoire: boolean;
  canAccessStage: boolean;
  canManagePlanning: boolean;
  currentGroup: Group | null;
  effectiveAccesses: AccessPermission[];
  firstNameGreeting: any;
  isCustomizing: boolean;
  isRegieOnly: boolean;
  nextAssignment: any;
  openDashboardRehearsal: (setlistId: string, songIndex?: number) => void;
  recentParticipationCount: any;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setIsCustomizing: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRequestModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  updateLayout: (updater: (prev: DashboardBlockConfig[]) => DashboardBlockConfig[]) => void;
}

export const DashboardHeaderAndOrganizer: React.FC<DashboardHeaderAndOrganizerProps> = ({
  blockLayout,
  canAccessRepertoire,
  canAccessStage,
  canManagePlanning,
  currentGroup,
  effectiveAccesses,
  firstNameGreeting,
  isCustomizing,
  isRegieOnly,
  nextAssignment,
  openDashboardRehearsal,
  recentParticipationCount,
  setActiveTab,
  setIsCustomizing,
  setIsRequestModalOpen,
  updateLayout,
}) => {
  return (
    <>
      {/* Header éditorial & actions principales */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-400">
            <span>{currentGroup?.name || 'Mon espace musical'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatAccessSummary(effectiveAccesses)}</span>
            {recentParticipationCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{recentParticipationCount} participation(s) passée(s)</span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Bonjour, {firstNameGreeting}
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsCustomizing((v) => !v)}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isCustomizing
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200'
            }`}
          >
            {isCustomizing ? <Check className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />}
            <span>{isCustomizing ? 'Terminé' : 'Organiser'}</span>
          </button>

          {canManagePlanning && (
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Demander des dispos</span>
            </button>
          )}
          {nextAssignment?.setlist && (
            <button
              type="button"
              onClick={() => openDashboardRehearsal(nextAssignment.setlist!.id)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Lancer la répétition</span>
            </button>
          )}
          {!nextAssignment?.setlist && canAccessStage && !isRegieOnly && (
            <button
              type="button"
              onClick={() => setActiveTab(canAccessRepertoire ? 'repertoire' : 'stage')}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm transition-colors"
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Ouvrir le répertoire</span>
            </button>
          )}
        </div>
      </header>

      {/* Panneau d'organisation rapide (spécialement pratique sur mobile) */}
      {isCustomizing && (
        <section className="rounded-xl border border-blue-500/35 bg-blue-500/5 dark:bg-blue-950/20 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Personnaliser votre tableau de bord
              <span className="hidden lg:inline font-normal text-slate-600 dark:text-gray-400">
                {' '}— Glissez les blocs pour réorganiser ou étirez leurs coins pour ajuster la taille.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateLayout(() => DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b })))}
                className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Réinitialiser</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCustomizing(false)}
                className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
              >
                Terminé
              </button>
            </div>
          </div>

          {/* Liste compacte 1-tap sur mobile pour réorganiser sans scroller */}
          <div className="lg:hidden space-y-1.5">
            {blockLayout.map((cfg, idx) => (
              <div
                key={cfg.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242428]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono text-slate-400 dark:text-gray-500 w-4 shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {BLOCK_LABELS[cfg.id]}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => updateLayout((prev) => moveDashboardBlockByDelta(prev, cfg.id, -1))}
                    className="p-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] disabled:opacity-35 cursor-pointer"
                    aria-label={`Monter ${BLOCK_LABELS[cfg.id]}`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === blockLayout.length - 1}
                    onClick={() => updateLayout((prev) => moveDashboardBlockByDelta(prev, cfg.id, 1))}
                    className="p-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] disabled:opacity-35 cursor-pointer"
                    aria-label={`Descendre ${BLOCK_LABELS[cfg.id]}`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
};
