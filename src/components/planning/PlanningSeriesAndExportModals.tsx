import React from 'react';
import { PlanningRecurrenceFrequency, UserProfile } from '../../types';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../utils/motionPresets';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { PlanningExportPeriodMode, PlanningExportScope } from '../../utils/planningExport';
import { PlanningRecurrenceDurationPreset, RECURRENCE_FREQUENCY_LABELS, countSlotsByPole, formatPlanningDateFr, formatPlanningDateLongFr, isValidIsoDate } from '../../utils/planningUtils';
import { AppSelect } from '../AppSelect';
import { DarkDateInput } from '../SetlistDatePickerModal';
import { PlanningTarget } from './planningManagerShared';
import { AlertTriangle, ChevronRight, Download, FileDown, Repeat, Share2, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface PlanningSeriesAndExportModalsProps {
  activeTarget: PlanningTarget | null;
  allSeriesTargets: PlanningTarget[];
  applyDetailsToSeriesScope: (scope: "this_only" | "this_and_following") => Promise<void>;
  applyRenameToSeriesScope: (nextTitle: string, scope: "this_only" | "all_series") => Promise<void>;
  canManagePlanning: boolean;
  canManageSetlists: boolean;
  currentUser: UserProfile | null;
  detailTitle: string;
  eventPickerDate: string | null;
  exportEndDate: any;
  exportPeriodMeta: any;
  exportPeriodMode: PlanningExportPeriodMode;
  exportRehearsalCount: number;
  exportScope: PlanningExportScope;
  exportStartDate: any;
  exportTargets: PlanningTarget[];
  followingSeriesTargets: PlanningTarget[];
  handleDeleteSeriesScope: (scope: "this_only" | "this_and_following") => Promise<void>;
  handleExportCsv: () => void;
  handleExportPdf: (share?: boolean) => void;
  handleMakeActiveTargetRecurring: (e: React.FormEvent) => Promise<void>;
  isExportModalOpen: boolean;
  isExportingPdf: boolean;
  isMakeRecurringOpen: boolean;
  isSavingRecurrence: boolean;
  isSeriesDeleteModalOpen: boolean;
  isSeriesEditScopeOpen: boolean;
  makeRecCandidateDates: string[];
  makeRecCreateSetlist: boolean;
  makeRecCustomUntil: string;
  makeRecDuration: PlanningRecurrenceDurationPreset;
  makeRecFreq: PlanningRecurrenceFrequency;
  makeRecUntil: string;
  pendingRename: { title: string } | null;
  planningConflicts: any;
  rehearsalsByDate: any;
  renameAllSeriesWithDetails: boolean;
  setEditingNoteDate: React.Dispatch<React.SetStateAction<string | null>>;
  setEventPickerDate: React.Dispatch<React.SetStateAction<string | null>>;
  setExportEndDate: any;
  setExportPeriodMode: React.Dispatch<React.SetStateAction<PlanningExportPeriodMode>>;
  setExportScope: React.Dispatch<React.SetStateAction<PlanningExportScope>>;
  setExportStartDate: any;
  setIsDayDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsExportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMakeRecurringOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSeriesDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSeriesEditScopeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMakeRecCreateSetlist: React.Dispatch<React.SetStateAction<boolean>>;
  setMakeRecCustomUntil: React.Dispatch<React.SetStateAction<string>>;
  setMakeRecDuration: React.Dispatch<React.SetStateAction<PlanningRecurrenceDurationPreset>>;
  setMakeRecFreq: React.Dispatch<React.SetStateAction<PlanningRecurrenceFrequency>>;
  setPendingRename: React.Dispatch<React.SetStateAction<{ title: string } | null>>;
  setRenameAllSeriesWithDetails: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedDate: React.Dispatch<React.SetStateAction<string>>;
  setSelectedPlanningTargetId: (id: string | null) => void;
  targetsByDate: any;
}

export const PlanningSeriesAndExportModals: React.FC<PlanningSeriesAndExportModalsProps> = ({
  activeTarget,
  allSeriesTargets,
  applyDetailsToSeriesScope,
  applyRenameToSeriesScope,
  canManagePlanning,
  canManageSetlists,
  currentUser,
  detailTitle,
  eventPickerDate,
  exportEndDate,
  exportPeriodMeta,
  exportPeriodMode,
  exportRehearsalCount,
  exportScope,
  exportStartDate,
  exportTargets,
  followingSeriesTargets,
  handleDeleteSeriesScope,
  handleExportCsv,
  handleExportPdf,
  handleMakeActiveTargetRecurring,
  isExportModalOpen,
  isExportingPdf,
  isMakeRecurringOpen,
  isSavingRecurrence,
  isSeriesDeleteModalOpen,
  isSeriesEditScopeOpen,
  makeRecCandidateDates,
  makeRecCreateSetlist,
  makeRecCustomUntil,
  makeRecDuration,
  makeRecFreq,
  makeRecUntil,
  pendingRename,
  planningConflicts,
  rehearsalsByDate,
  renameAllSeriesWithDetails,
  setEditingNoteDate,
  setEventPickerDate,
  setExportEndDate,
  setExportPeriodMode,
  setExportScope,
  setExportStartDate,
  setIsDayDrawerOpen,
  setIsExportModalOpen,
  setIsMakeRecurringOpen,
  setIsSeriesDeleteModalOpen,
  setIsSeriesEditScopeOpen,
  setMakeRecCreateSetlist,
  setMakeRecCustomUntil,
  setMakeRecDuration,
  setMakeRecFreq,
  setPendingRename,
  setRenameAllSeriesWithDetails,
  setSelectedDate,
  setSelectedPlanningTargetId,
  targetsByDate,
}) => {
  useEscapeKey(isExportModalOpen, () => setIsExportModalOpen(false));
  useEscapeKey(isMakeRecurringOpen && !isSavingRecurrence, () => setIsMakeRecurringOpen(false));
  useEscapeKey(isSeriesEditScopeOpen && !isSavingRecurrence, () => setIsSeriesEditScopeOpen(false));
  useEscapeKey(isSeriesDeleteModalOpen && !isSavingRecurrence, () => setIsSeriesDeleteModalOpen(false));
  useEscapeKey(Boolean(eventPickerDate), () => setEventPickerDate(null));
  return (
    <>
      {/* Export Planning Modal (PDF / CSV) */}
      <AnimatePresence>
        {isExportModalOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsExportModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#222224]">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Exporter le Planning</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  aria-label="Fermer"
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white p-1 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Period selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Période
                </div>
                <div className="grid grid-cols-3 gap-1 bg-[#F4F6F9] dark:bg-[#0A0A0B] p-1 rounded-lg border border-slate-200 dark:border-[#222224] text-xs font-semibold">
                  {(
                    [
                      { id: 'month', label: 'Mois affiché' },
                      { id: 'upcoming', label: 'À venir' },
                      { id: 'range', label: 'Plage libre' }
                    ] as Array<{ id: PlanningExportPeriodMode; label: string }>
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setExportPeriodMode(opt.id)}
                      className={`px-2 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                        exportPeriodMode === opt.id
                          ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#333]'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {exportPeriodMode === 'range' && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Du
                      </label>
                      <DarkDateInput value={exportStartDate} onChange={setExportStartDate} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Au
                      </label>
                      <DarkDateInput value={exportEndDate} onChange={setExportEndDate} />
                    </div>
                  </div>
                )}
              </div>

              {/* Scope selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Périmètre
                </div>
                <div className="grid grid-cols-2 gap-1 bg-[#F4F6F9] dark:bg-[#0A0A0B] p-1 rounded-lg border border-slate-200 dark:border-[#222224] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setExportScope('all')}
                    className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      exportScope === 'all'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#333]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Tout le groupe
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportScope('mine')}
                    className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      exportScope === 'mine'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#333]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Mes services
                  </button>
                </div>
              </div>

              {/* Live preview summary */}
              <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-lg px-3.5 py-2.5 space-y-1 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white capitalize truncate">
                  {exportPeriodMeta.label}
                </div>
                {exportTargets.length === 0 ? (
                  <div className="text-amber-700 dark:text-amber-400">
                    Aucun événement ou répétition sur cette période.
                  </div>
                ) : (
                  <div className="text-slate-600 dark:text-gray-400 tabular-nums">
                    {exportTargets.length} événement{exportTargets.length > 1 ? 's' : ''}
                    {' · '}
                    {exportRehearsalCount} répétition{exportRehearsalCount > 1 ? 's' : ''}
                    {' · '}
                    Horaires, équipe et chants inclus
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#222224] flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer mr-auto"
                >
                  Fermer
                </button>

                <button
                  type="button"
                  disabled={exportTargets.length === 0}
                  onClick={handleExportCsv}
                  className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    disabled={exportTargets.length === 0 || isExportingPdf}
                    onClick={() => handleExportPdf(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Partager</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={exportTargets.length === 0 || isExportingPdf}
                  onClick={() => handleExportPdf(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Convert Existing Louange Event to Recurring Modal */}
      <AnimatePresence>
        {isMakeRecurringOpen && activeTarget && activeTarget.eventType === 'louange' && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isSavingRecurrence && setIsMakeRecurringOpen(false)}
          >
            <motion.form
              {...MODAL_PANEL_MOTION}
              onSubmit={handleMakeActiveTargetRecurring}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Rendre cet événement récurrent</span>
                </h3>
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsMakeRecurringOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] space-y-1 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white truncate">
                  {activeTarget.title}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                  Départ : {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : '—'}
                  {activeTarget.assignment?.location ? ` · ${activeTarget.assignment.location}` : ''}
                  {activeTarget.assignment?.serviceTime ? ` · ${activeTarget.assignment.serviceTime}` : ''}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">
                  Les horaires, le lieu et les consignes seront repris. Les intégrants et les répétitions ne sont pas dupliqués.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Fréquence
                  </label>
                  <AppSelect
                    value={makeRecFreq}
                    onChange={(val) => setMakeRecFreq(val as PlanningRecurrenceFrequency)}
                    ariaLabel="Fréquence"
                    options={(Object.keys(RECURRENCE_FREQUENCY_LABELS) as PlanningRecurrenceFrequency[]).map(freq => ({
                      value: freq,
                      label: RECURRENCE_FREQUENCY_LABELS[freq]
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Durée
                  </label>
                  <AppSelect
                    value={makeRecDuration}
                    onChange={(val) =>
                      setMakeRecDuration(val as PlanningRecurrenceDurationPreset)
                    }
                    ariaLabel="Durée"
                    options={[
                      { value: '1m', label: 'Pendant 1 mois' },
                      { value: '3m', label: 'Pendant 3 mois' },
                      { value: '6m', label: 'Pendant 6 mois' },
                      { value: '1y', label: 'Pendant 1 an' },
                      { value: 'custom', label: 'Jusqu’à une date précise' }
                    ]}
                  />
                </div>
              </div>

              {makeRecDuration === 'custom' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Date de fin *
                  </label>
                  <DarkDateInput value={makeRecCustomUntil} onChange={setMakeRecCustomUntil} />
                </div>
              )}

              {canManageSetlists && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={makeRecCreateSetlist}
                    onChange={(e) => setMakeRecCreateSetlist(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Créer une setlist associée par date
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-gray-400">
                      Prépare une setlist vide sur chacune des nouvelles dates.
                    </span>
                  </span>
                </label>
              )}

              <div className="text-[11px] text-slate-600 dark:text-gray-300 tabular-nums">
                {!makeRecUntil || makeRecUntil <= activeTarget.date ? (
                  <span className="text-amber-700 dark:text-amber-400">
                    Indiquez une date de fin postérieure à cet événement.
                  </span>
                ) : (
                  <span>
                    <strong className="text-slate-900 dark:text-white">
                      {makeRecCandidateDates.dates.length} nouvelle{makeRecCandidateDates.dates.length > 1 ? 's' : ''} date
                      {makeRecCandidateDates.dates.length > 1 ? 's' : ''}
                    </strong>
                    {makeRecCandidateDates.dates.length > 0 &&
                      ` · jusqu’au ${formatPlanningDateFr(
                        makeRecCandidateDates.dates[makeRecCandidateDates.dates.length - 1]
                      )}`}
                    {makeRecCandidateDates.skippedCount > 0 &&
                      ` (${makeRecCandidateDates.skippedCount} déjà existante${makeRecCandidateDates.skippedCount > 1 ? 's' : ''} ignorée${makeRecCandidateDates.skippedCount > 1 ? 's' : ''})`}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsMakeRecurringOpen(false)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={
                    isSavingRecurrence || !makeRecUntil || makeRecUntil <= activeTarget.date
                  }
                  className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSavingRecurrence
                    ? 'Génération...'
                    : `Créer (${makeRecCandidateDates.dates.length})`}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Series Edit Scope Prompt Modal */}
      <AnimatePresence>
        {isSeriesEditScopeOpen && activeTarget && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isSavingRecurrence && setIsSeriesEditScopeOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Modifier l’événement récurrent</span>
                </h3>
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsSeriesEditScopeOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                Appliquer les modifications (sans modifier les équipes déjà assignées) à :
              </p>

              {detailTitle.trim() &&
                detailTitle.trim() !== activeTarget.title.trim() &&
                allSeriesTargets.length > followingSeriesTargets.length && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-gray-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={renameAllSeriesWithDetails}
                      onChange={(e) => setRenameAllSeriesWithDetails(e.target.checked)}
                      className="rounded border-slate-300 dark:border-[#3A3A44] text-blue-600 focus:ring-blue-500"
                    />
                    <span className="tabular-nums">
                      Appliquer aussi le nouveau nom à toute la série ({allSeriesTargets.length})
                    </span>
                  </label>
                )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => void applyDetailsToSeriesScope('this_only')}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A2A2E] hover:border-blue-500 bg-[#F8FAFC] dark:bg-[#16161A] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Cet événement uniquement
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : activeTarget.title}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => void applyDetailsToSeriesScope('this_and_following')}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-blue-500/40 hover:border-blue-500 bg-blue-50/70 dark:bg-blue-950/25 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-blue-800 dark:text-blue-300 tabular-nums">
                    Cet événement et les suivants ({followingSeriesTargets.length})
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                    À partir du {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : '—'}
                  </div>
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsSeriesEditScopeOpen(false)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Series Rename Scope Prompt Modal */}
      <AnimatePresence>
        {pendingRename && activeTarget && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isSavingRecurrence && setPendingRename(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Renommer l’événement récurrent</span>
                </h3>
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setPendingRename(null)}
                  aria-label="Fermer"
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                Appliquer le nom « <strong className="text-slate-900 dark:text-white">{pendingRename.title}</strong> » à :
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => void applyRenameToSeriesScope(pendingRename.title, 'this_only')}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A2A2E] hover:border-blue-500 bg-[#F8FAFC] dark:bg-[#16161A] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Cet événement uniquement
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : activeTarget.title}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => void applyRenameToSeriesScope(pendingRename.title, 'all_series')}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-blue-500/40 hover:border-blue-500 bg-blue-50/70 dark:bg-blue-950/25 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-blue-800 dark:text-blue-300 tabular-nums">
                    Toute la série ({allSeriesTargets.length})
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-gray-400">
                    Tous les événements de cette récurrence (et leurs setlists liées)
                  </div>
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setPendingRename(null)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Series Delete Scope Modal */}
      <AnimatePresence>
        {isSeriesDeleteModalOpen && activeTarget && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isSavingRecurrence && setIsSeriesDeleteModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Supprimer de la série</span>
                </h3>
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsSeriesDeleteModalOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                Les setlists et répétitions liées aux dates supprimées seront également retirées.
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => void handleDeleteSeriesScope('this_only')}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A2A2E] hover:border-rose-500 bg-[#F8FAFC] dark:bg-[#16161A] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Cet événement uniquement
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : activeTarget.title}
                  </div>
                </button>

                {followingSeriesTargets.length > 1 && (
                  <button
                    type="button"
                    disabled={isSavingRecurrence}
                    onClick={() => void handleDeleteSeriesScope('this_and_following')}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg border border-rose-500/40 hover:border-rose-500 bg-rose-50/70 dark:bg-rose-950/25 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                      Cet événement et les suivants ({followingSeriesTargets.length})
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                      À partir du {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : '—'}
                    </div>
                  </button>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSavingRecurrence}
                  onClick={() => setIsSeriesDeleteModalOpen(false)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Day Multi-Event Chooser Modal / Mobile Bottom Sheet */}
      <AnimatePresence>
        {eventPickerDate && isValidIsoDate(eventPickerDate) && (() => {
          const pickerDayTargets = targetsByDate.get(eventPickerDate) || [];
          const pickerDayRehearsals = rehearsalsByDate.get(eventPickerDate) || [];
          const pickerEvents = [
            ...pickerDayTargets.map(target => ({ target, isLinkedRehearsal: false })),
            ...pickerDayRehearsals
              .filter(r => !pickerDayTargets.some(t => t.id === r.id))
              .map(target => ({ target, isLinkedRehearsal: true }))
          ];
          if (pickerEvents.length === 0) return null;

          return (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setEventPickerDate(null)}
            >
              <motion.div
                {...MODAL_PANEL_MOTION}
                role="dialog"
                aria-modal="true"
                aria-label="Choisir un événement"
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-t-2xl sm:rounded-xl w-full sm:max-w-md max-h-[82vh] flex flex-col shadow-2xl overflow-hidden"
              >
                <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-[#2E2E36] mx-auto mt-2.5 shrink-0" />

                <div className="px-4 sm:px-5 pt-3.5 sm:pt-4 pb-3 border-b border-slate-200 dark:border-[#222226] flex items-start justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white capitalize truncate">
                      {formatPlanningDateLongFr(eventPickerDate)}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums">
                      {pickerEvents.length} événements · Choisir une fiche
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEventPickerDate(null)}
                    aria-label="Fermer"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3 sm:p-4 overflow-y-auto space-y-2">
                  {pickerEvents.map(({ target, isLinkedRehearsal }) => {
                    const counts = countSlotsByPole(target.slots);
                    const hasAny = target.slots.length > 0;
                    const iAmHere = Boolean(
                      currentUser?.uid && target.slots.some(s => s.uid === currentUser.uid)
                    );
                    const isRep = isLinkedRehearsal || target.eventType === 'repetition';
                    const timeBadge = isLinkedRehearsal
                      ? target.assignment?.rehearsalTime
                      : isRep
                      ? target.assignment?.serviceTime || target.assignment?.rehearsalTime
                      : target.assignment?.serviceTime;
                    const locationText = isLinkedRehearsal
                      ? target.assignment?.rehearsalLocation || target.assignment?.location
                      : isRep
                      ? target.assignment?.rehearsalLocation || target.assignment?.location
                      : target.assignment?.location;
                    const displayTitle = isLinkedRehearsal
                      ? `Répét. · ${target.title}`
                      : target.eventType === 'repetition'
                      ? `Répét. · ${target.parentTitle || target.title}`
                      : target.title;

                    return (
                      <button
                        key={`${isLinkedRehearsal ? 'reh_' : ''}${target.id}`}
                        type="button"
                        onClick={() => {
                          setEventPickerDate(null);
                          setSelectedDate(target.hasValidDate ? target.date : eventPickerDate);
                          setSelectedPlanningTargetId(target.id);
                          setEditingNoteDate(null);
                          setIsDayDrawerOpen(true);
                        }}
                        className={`w-full min-h-[52px] text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                          iAmHere
                            ? 'bg-blue-50/75 dark:bg-blue-950/35 border-blue-400/80 dark:border-blue-500/60 text-slate-900 dark:text-white hover:border-blue-500'
                            : isRep
                            ? 'bg-amber-50/90 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-700/50 text-amber-950 dark:text-amber-100 hover:border-amber-500/70'
                            : 'bg-[#F8FAFC] dark:bg-[#18181D] border-slate-200 dark:border-[#2A2A32] text-slate-900 dark:text-white hover:border-blue-500/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="text-sm font-semibold truncate">{displayTitle}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            {canManagePlanning && (planningConflicts.byTargetId.get(target.id)?.conflictCount || 0) > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-300 tabular-nums"
                                title={planningConflicts.byTargetId.get(target.id)?.summaryTooltip}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {planningConflicts.byTargetId.get(target.id)?.conflictCount}
                              </span>
                            )}
                            {iAmHere && (
                              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                Planifié
                              </span>
                            )}
                            {timeBadge && (
                              <span
                                className={`text-xs font-mono font-semibold tabular-nums ${
                                  isRep && !iAmHere
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-slate-600 dark:text-gray-300'
                                }`}
                              >
                                {timeBadge}
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </div>
                        </div>

                        <div
                          className={`text-xs truncate tabular-nums ${
                            isRep && !iAmHere
                              ? 'text-amber-800/80 dark:text-amber-300/80'
                              : 'text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          {[
                            hasAny ? `${counts.musique}M · ${counts.chant}C · ${counts.regie}R` : 'À compléter',
                            locationText || null
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </>
  );
};
