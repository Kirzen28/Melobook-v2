import React from 'react';
import { PlanningEventTypesConfig, PlanningLocation, PlanningRecurrenceFrequency, PlanningTeam, Setlist, Song } from '../../types';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../utils/motionPresets';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { PlanningRecurrenceDurationPreset, RECURRENCE_FREQUENCY_LABELS, buildDefaultPlanningEventTitle, formatPlanningDateFr, isValidIsoDate, normalizePlanningTimeFromEight, resolveLocationRehearsalDefaults, resolveTeamDefaultLocationPatch } from '../../utils/planningUtils';
import { AppSelect } from '../AppSelect';
import { LiveSetlistPlayer } from '../LiveSetlistPlayer';
import { PlanningEventTypeSelector, PlanningLocationSelector, PlanningTeamsMultiSelect, PlanningTimeSelect } from '../PlanningLogisticsControls';
import { SetlistAddSongsModal } from '../SetlistAddSongsModal';
import { DarkDateInput } from '../SetlistDatePickerModal';
import { SetlistPdfModal } from '../SetlistPdfModal';
import { SuperAdminEditBadgeButton } from '../SuperAdminEditBadgeButton';
import { PlanningTarget } from './planningManagerShared';
import { Calendar, Check, ChevronRight, Clock, ListMusic, Pencil, Plus, Repeat, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface PlanningEventModalsProps {
  activeTarget: PlanningTarget | null;
  addSongTargetSetlist: Setlist | null;
  applyTeamId: string;
  applyTeamMode: 'append' | 'replace';
  canManagePlanning: boolean;
  canManageSetlists: boolean;
  editSetDate: string;
  editSetName: string;
  editSetNotes: string;
  editingSetlist: Setlist | null;
  handleAddMultipleSongsToDrawerSetlist: (songIdsToAdd: string[]) => Promise<void>;
  handleApplyTeamToTarget: (target: PlanningTarget, team: PlanningTeam, mode: "append" | "replace") => Promise<void>;
  handleCreateNewSetlist: (e: React.FormEvent) => Promise<void>;
  handleCreateStandalonePlan: (e: React.FormEvent) => Promise<void>;
  handleNewPlanTeamsChange: (teamIds: string[]) => void;
  handleQuickCreateEventType: (newType: string) => Promise<void>;
  handleRemoveMultipleSongsFromDrawerSetlist: (songIdsToRemove: string[]) => Promise<void>;
  handleSaveEditSetlist: (e: React.FormEvent) => Promise<void>;
  handleSaveTargetAsTeam: (e: React.FormEvent) => Promise<void>;
  handleToggleSongInDrawerSetlist: (songId: string) => Promise<void>;
  isApplyModalOpen: boolean;
  isCreatePlanOpen: boolean;
  isCreateSetlistOpen: boolean;
  isLiveSetlistOpen: boolean;
  isSaveAsTeamOpen: boolean;
  isSavingRecurrence: boolean;
  isSuperAdmin: boolean;
  newPlanCallTime: string;
  newPlanCreateSetlist: boolean;
  newPlanDate: any;
  newPlanEventCategory: string;
  newPlanIsRecurring: boolean;
  newPlanLocation: string;
  newPlanLocationAddress: string;
  newPlanRecurrenceCustomUntil: string;
  newPlanRecurrenceDates: string[];
  newPlanRecurrenceDuration: PlanningRecurrenceDurationPreset;
  newPlanRecurrenceFreq: PlanningRecurrenceFrequency;
  newPlanRehearsalDrafts: Array<{ id: string; date: string; time: string; location: string; locationAddress: string }>;
  newPlanServiceTime: string;
  newPlanTeamIds: string[];
  newPlanTitle: string;
  newSetDate: any;
  newSetName: string;
  newSetNotes: string;
  openEventTypesModal: () => void;
  pdfModalSetlist: Setlist | null;
  planningEventTypesConfig: PlanningEventTypesConfig;
  planningLocations: PlanningLocation[];
  planningTeams: PlanningTeam[];
  saveAsTeamName: string;
  selectedSetlist: Setlist | null;
  setAddSongTargetSetlistId: React.Dispatch<React.SetStateAction<string | null>>;
  setApplyTeamId: React.Dispatch<React.SetStateAction<string>>;
  setApplyTeamMode: React.Dispatch<React.SetStateAction<'append' | 'replace'>>;
  setCreateSetlistTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditSetDate: React.Dispatch<React.SetStateAction<string>>;
  setEditSetName: React.Dispatch<React.SetStateAction<string>>;
  setEditSetNotes: React.Dispatch<React.SetStateAction<string>>;
  setEditingSetlist: React.Dispatch<React.SetStateAction<Setlist | null>>;
  setIsApplyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCreatePlanOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCreateSetlistOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLiveSetlistOpen: (open: boolean) => void;
  setIsLocationsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSaveAsTeamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNewPlanCallTime: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanCreateSetlist: React.Dispatch<React.SetStateAction<boolean>>;
  setNewPlanDate: any;
  setNewPlanEventCategory: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanIsRecurring: React.Dispatch<React.SetStateAction<boolean>>;
  setNewPlanLocation: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanLocationAddress: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanRecurrenceCustomUntil: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanRecurrenceDuration: React.Dispatch<React.SetStateAction<PlanningRecurrenceDurationPreset>>;
  setNewPlanRecurrenceFreq: React.Dispatch<React.SetStateAction<PlanningRecurrenceFrequency>>;
  setNewPlanRehearsalDrafts: React.Dispatch<React.SetStateAction<Array<{ id: string; date: string; time: string; location: string; locationAddress: string }>>>;
  setNewPlanServiceTime: React.Dispatch<React.SetStateAction<string>>;
  setNewPlanTitle: React.Dispatch<React.SetStateAction<string>>;
  setNewSetDate: any;
  setNewSetName: React.Dispatch<React.SetStateAction<string>>;
  setNewSetNotes: React.Dispatch<React.SetStateAction<string>>;
  setPdfModalSetlist: React.Dispatch<React.SetStateAction<Setlist | null>>;
  setSaveAsTeamName: React.Dispatch<React.SetStateAction<string>>;
  setShowCustomTitleInput: React.Dispatch<React.SetStateAction<boolean>>;
  setShowNewPlanRecurrenceSection: React.Dispatch<React.SetStateAction<boolean>>;
  setShowNewPlanRehearsalsSection: React.Dispatch<React.SetStateAction<boolean>>;
  showCustomTitleInput: boolean;
  showNewPlanRecurrenceSection: boolean;
  showNewPlanRehearsalsSection: boolean;
  songs: Song[];
  todayIso: string;
}

export const PlanningEventModals: React.FC<PlanningEventModalsProps> = ({
  activeTarget,
  addSongTargetSetlist,
  applyTeamId,
  applyTeamMode,
  canManagePlanning,
  canManageSetlists,
  editSetDate,
  editSetName,
  editSetNotes,
  editingSetlist,
  handleAddMultipleSongsToDrawerSetlist,
  handleApplyTeamToTarget,
  handleCreateNewSetlist,
  handleCreateStandalonePlan,
  handleNewPlanTeamsChange,
  handleQuickCreateEventType,
  handleRemoveMultipleSongsFromDrawerSetlist,
  handleSaveEditSetlist,
  handleSaveTargetAsTeam,
  handleToggleSongInDrawerSetlist,
  isApplyModalOpen,
  isCreatePlanOpen,
  isCreateSetlistOpen,
  isLiveSetlistOpen,
  isSaveAsTeamOpen,
  isSavingRecurrence,
  isSuperAdmin,
  newPlanCallTime,
  newPlanCreateSetlist,
  newPlanDate,
  newPlanEventCategory,
  newPlanIsRecurring,
  newPlanLocation,
  newPlanLocationAddress,
  newPlanRecurrenceCustomUntil,
  newPlanRecurrenceDates,
  newPlanRecurrenceDuration,
  newPlanRecurrenceFreq,
  newPlanRehearsalDrafts,
  newPlanServiceTime,
  newPlanTeamIds,
  newPlanTitle,
  newSetDate,
  newSetName,
  newSetNotes,
  openEventTypesModal,
  pdfModalSetlist,
  planningEventTypesConfig,
  planningLocations,
  planningTeams,
  saveAsTeamName,
  selectedSetlist,
  setAddSongTargetSetlistId,
  setApplyTeamId,
  setApplyTeamMode,
  setCreateSetlistTargetId,
  setEditSetDate,
  setEditSetName,
  setEditSetNotes,
  setEditingSetlist,
  setIsApplyModalOpen,
  setIsCreatePlanOpen,
  setIsCreateSetlistOpen,
  setIsLiveSetlistOpen,
  setIsLocationsModalOpen,
  setIsSaveAsTeamOpen,
  setNewPlanCallTime,
  setNewPlanCreateSetlist,
  setNewPlanDate,
  setNewPlanEventCategory,
  setNewPlanIsRecurring,
  setNewPlanLocation,
  setNewPlanLocationAddress,
  setNewPlanRecurrenceCustomUntil,
  setNewPlanRecurrenceDuration,
  setNewPlanRecurrenceFreq,
  setNewPlanRehearsalDrafts,
  setNewPlanServiceTime,
  setNewPlanTitle,
  setNewSetDate,
  setNewSetName,
  setNewSetNotes,
  setPdfModalSetlist,
  setSaveAsTeamName,
  setShowCustomTitleInput,
  setShowNewPlanRecurrenceSection,
  setShowNewPlanRehearsalsSection,
  showCustomTitleInput,
  showNewPlanRecurrenceSection,
  showNewPlanRehearsalsSection,
  songs,
  todayIso,
}) => {
  useEscapeKey(isCreatePlanOpen, () => setIsCreatePlanOpen(false));
  useEscapeKey(isApplyModalOpen, () => setIsApplyModalOpen(false));
  useEscapeKey(isSaveAsTeamOpen, () => setIsSaveAsTeamOpen(false));
  useEscapeKey(isCreateSetlistOpen, () => setIsCreateSetlistOpen(false));
  useEscapeKey(Boolean(editingSetlist), () => setEditingSetlist(null));
  return (
    <>
      {/* Create Planned Date Modal (Louange or Répétition) */}
      <AnimatePresence>
        {isCreatePlanOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Créer une date au planning"
            onClick={() => setIsCreatePlanOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222226] rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#222226] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                      Planifier
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-gray-400 truncate">
                      Définir l’événement, la date et les options d’équipe
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatePlanOpen(false)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateStandalonePlan} className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                  {(() => {
                    const autoLouangeTitlePreview = buildDefaultPlanningEventTitle({
                      eventCategory: newPlanEventCategory || planningEventTypesConfig.eventTypes[0] || 'Culte',
                      eventType: 'louange',
                      serviceTime: newPlanServiceTime,
                      callTime: newPlanCallTime
                    });
                    const addRehearsalDraft = () => {
                      const draftTeam = newPlanTeamIds[0]
                        ? planningTeams.find(t => t.id === newPlanTeamIds[0]) || null
                        : null;
                      const draftLocPatch = resolveTeamDefaultLocationPatch(
                        newPlanLocation,
                        newPlanLocationAddress,
                        draftTeam,
                        planningLocations
                      );
                      const rehDefaults = resolveLocationRehearsalDefaults(
                        draftLocPatch.location,
                        draftLocPatch.locationAddress,
                        planningLocations
                      );
                      setNewPlanRehearsalDrafts(prev => [
                        ...prev,
                        {
                          id: `draft_${Date.now()}_${prev.length}`,
                          date: newPlanDate || todayIso,
                          time: rehDefaults.time || '19:30',
                          location: rehDefaults.location,
                          locationAddress: rehDefaults.locationAddress
                        }
                      ]);
                    };
                    return (
                      <>
                        {/* Section 1 : Identité de l’événement */}
                        <div className="space-y-4">
                          <div
                            className={`grid gap-4 ${
                              planningTeams.length > 0 && !newPlanIsRecurring
                                ? 'grid-cols-1 sm:grid-cols-2'
                                : 'grid-cols-1'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 min-h-[20px] mb-1.5">
                                <label className="block text-xs font-medium text-slate-700 dark:text-gray-300">
                                  Type d’événement
                                </label>
                                {isSuperAdmin && (
                                  <SuperAdminEditBadgeButton
                                    isSuperAdmin={isSuperAdmin}
                                    onClick={openEventTypesModal}
                                    label="Admin Suprême · Gérer"
                                    title="Créer, modifier ou supprimer les types d’événements (Admin Suprême)"
                                  />
                                )}
                              </div>
                              <PlanningEventTypeSelector
                                value={newPlanEventCategory}
                                eventTypes={planningEventTypesConfig.eventTypes}
                                onChange={(nextCat) => {
                                  setNewPlanEventCategory(nextCat);
                                }}
                                onQuickCreateType={isSuperAdmin ? handleQuickCreateEventType : undefined}
                                isSuperAdmin={isSuperAdmin}
                                onOpenManageTypes={openEventTypesModal}
                              />
                            </div>

                            {planningTeams.length > 0 && !newPlanIsRecurring && (
                              <div>
                                <div className="flex items-center justify-between gap-2 min-h-[20px] mb-1.5">
                                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300">
                                    Équipe assignée
                                  </label>
                                </div>
                                <PlanningTeamsMultiSelect
                                  selectedIds={newPlanTeamIds}
                                  teams={planningTeams}
                                  emptyLabel="Aucune équipe"
                                  ariaLabel="Équipe assignée"
                                  onChange={handleNewPlanTeamsChange}
                                />
                              </div>
                            )}
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="text-xs font-medium text-slate-700 dark:text-gray-300">
                                Nom de l’événement
                              </span>
                              {!showCustomTitleInput && !newPlanTitle.trim() && (
                                <button
                                  type="button"
                                  onClick={() => setShowCustomTitleInput(true)}
                                  className="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Personnaliser</span>
                                </button>
                              )}
                            </div>

                            {showCustomTitleInput || Boolean(newPlanTitle.trim()) ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={newPlanTitle}
                                  onChange={(e) => setNewPlanTitle(e.target.value)}
                                  placeholder={autoLouangeTitlePreview}
                                  maxLength={200}
                                  autoFocus
                                  className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNewPlanTitle('');
                                    setShowCustomTitleInput(false);
                                  }}
                                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#333] bg-slate-100 dark:bg-[#1C1C22] text-xs font-medium text-slate-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#25252D] cursor-pointer whitespace-nowrap shrink-0"
                                  title="Réinitialiser"
                                >
                                  Réinitialiser
                                </button>
                              </div>
                            ) : (
                              <div className="px-3 py-2 rounded-md bg-slate-50 dark:bg-[#16161A] border border-slate-200/75 dark:border-[#242429] text-xs font-medium text-slate-700 dark:text-gray-200 truncate">
                                {autoLouangeTitlePreview}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Section 2 : Date, lieu & horaires */}
                        <div className="pt-5 border-t border-slate-200/80 dark:border-[#222226] space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                                Date *
                              </label>
                              <DarkDateInput value={newPlanDate} onChange={setNewPlanDate} />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                                Lieu
                              </label>
                              <PlanningLocationSelector
                                locationName={newPlanLocation}
                                locationAddress={newPlanLocationAddress}
                                locations={planningLocations}
                                onChange={(next) => {
                                  setNewPlanLocation(next.name);
                                  setNewPlanLocationAddress(next.address);
                                  if (next.location) {
                                    if (next.location.defaultCallTime) {
                                      setNewPlanCallTime(normalizePlanningTimeFromEight(next.location.defaultCallTime));
                                    }
                                    if (next.location.defaultServiceTime) {
                                      setNewPlanServiceTime(normalizePlanningTimeFromEight(next.location.defaultServiceTime));
                                    }
                                  }
                                }}
                                canManageLocations={canManagePlanning}
                                onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                                Balance
                              </label>
                              <PlanningTimeSelect
                                value={newPlanCallTime}
                                onChange={setNewPlanCallTime}
                                ariaLabel="Horaire de balance"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                                Service
                              </label>
                              <PlanningTimeSelect
                                value={newPlanServiceTime}
                                onChange={setNewPlanServiceTime}
                                ariaLabel="Horaire du service"
                              />
                            </div>
                          </div>

                          {canManageSetlists && (
                            <label className="pt-1 flex items-center gap-2.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={newPlanCreateSetlist}
                                onChange={(e) => setNewPlanCreateSetlist(e.target.checked)}
                                className="rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                              <span className="text-xs font-medium text-slate-800 dark:text-gray-200">
                                Créer une setlist de chants associée
                              </span>
                            </label>
                          )}
                        </div>

                        {/* Section 3 : Options avancées (repliées par défaut) */}
                        <div className="pt-2 border-t border-slate-200/80 dark:border-[#222226] divide-y divide-slate-200/75 dark:divide-[#222226]">
                          {/* Accordéon : Récurrence */}
                          <div>
                            <div className="py-3 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setShowNewPlanRecurrenceSection(v => !v)}
                                aria-expanded={showNewPlanRecurrenceSection}
                                className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                              >
                                <ChevronRight
                                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                                    showNewPlanRecurrenceSection ? 'rotate-90 text-slate-700 dark:text-gray-200' : ''
                                  }`}
                                />
                                <Repeat
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    newPlanIsRecurring
                                      ? 'text-blue-600 dark:text-blue-400'
                                      : 'text-slate-500 dark:text-gray-400'
                                  }`}
                                />
                                <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                                  Répéter cet événement
                                </span>
                              </button>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-xs text-slate-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
                                  {newPlanIsRecurring
                                    ? `${RECURRENCE_FREQUENCY_LABELS[newPlanRecurrenceFreq]} · ${newPlanRecurrenceDates.length} date${newPlanRecurrenceDates.length > 1 ? 's' : ''}`
                                    : 'Non'}
                                </span>
                                <input
                                  type="checkbox"
                                  aria-label="Activer la récurrence"
                                  checked={newPlanIsRecurring}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setNewPlanIsRecurring(checked);
                                    if (checked) setShowNewPlanRecurrenceSection(true);
                                  }}
                                  className="rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                              </div>
                            </div>

                            {showNewPlanRecurrenceSection && (
                              <div className="pb-4 pt-1 space-y-3">
                                {!newPlanIsRecurring ? (
                                  <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-slate-50 dark:bg-[#16161A] border border-slate-200/75 dark:border-[#242429]">
                                    <span className="text-xs text-slate-600 dark:text-gray-300">
                                      Planifier plusieurs occurrences automatiquement
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setNewPlanIsRecurring(true)}
                                      className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      Activer
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      <div>
                                        <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                          Fréquence
                                        </label>
                                        <AppSelect
                                          value={newPlanRecurrenceFreq}
                                          onChange={(val) =>
                                            setNewPlanRecurrenceFreq(val as PlanningRecurrenceFrequency)
                                          }
                                          ariaLabel="Fréquence"
                                          options={(Object.keys(RECURRENCE_FREQUENCY_LABELS) as PlanningRecurrenceFrequency[]).map(
                                            freq => ({
                                              value: freq,
                                              label: RECURRENCE_FREQUENCY_LABELS[freq]
                                            })
                                          )}
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                          Durée
                                        </label>
                                        <AppSelect
                                          value={newPlanRecurrenceDuration}
                                          onChange={(val) =>
                                            setNewPlanRecurrenceDuration(val as PlanningRecurrenceDurationPreset)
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

                                    {newPlanRecurrenceDuration === 'custom' && (
                                      <div>
                                        <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                          Date de fin *
                                        </label>
                                        <DarkDateInput
                                          value={newPlanRecurrenceCustomUntil}
                                          onChange={setNewPlanRecurrenceCustomUntil}
                                        />
                                      </div>
                                    )}

                                    <div className="text-xs text-slate-600 dark:text-gray-300 tabular-nums">
                                      {newPlanRecurrenceDates.length > 0 ? (
                                        <span>
                                          <strong className="text-slate-900 dark:text-white">
                                            {newPlanRecurrenceDates.length} date{newPlanRecurrenceDates.length > 1 ? 's' : ''}
                                          </strong>
                                          {' · '}
                                          du {formatPlanningDateFr(newPlanRecurrenceDates[0])} au{' '}
                                          {formatPlanningDateFr(newPlanRecurrenceDates[newPlanRecurrenceDates.length - 1])}
                                        </span>
                                      ) : (
                                        <span className="text-amber-700 dark:text-amber-400">
                                          Indiquez une date de fin postérieure à la date de départ.
                                        </span>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Accordéon 3 : Répétitions liées */}
                          {!newPlanIsRecurring && (
                            <div>
                              <button
                                type="button"
                                onClick={() => setShowNewPlanRehearsalsSection(v => !v)}
                                aria-expanded={showNewPlanRehearsalsSection}
                                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <ChevronRight
                                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                                      showNewPlanRehearsalsSection ? 'rotate-90 text-slate-700 dark:text-gray-200' : ''
                                    }`}
                                  />
                                  <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                                  <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                                    Répétitions liées
                                  </span>
                                </span>
                                <span className="text-xs text-slate-500 dark:text-gray-400 tabular-nums whitespace-nowrap shrink-0">
                                  {newPlanRehearsalDrafts.length === 0
                                    ? 'Aucune'
                                    : `${newPlanRehearsalDrafts.length} répétition${newPlanRehearsalDrafts.length > 1 ? 's' : ''}`}
                                </span>
                              </button>

                              {showNewPlanRehearsalsSection && (
                                <div className="pb-4 pt-1 space-y-3">
                                  {newPlanRehearsalDrafts.length > 0 && (
                                    <div className="divide-y divide-slate-200/70 dark:divide-[#222226]">
                                      {newPlanRehearsalDrafts.map((draft, idx) => (
                                        <div
                                          key={draft.id}
                                          className="py-3 first:pt-1 last:pb-1 space-y-2.5"
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-medium text-slate-700 dark:text-gray-300 tabular-nums">
                                              Répétition #{idx + 1}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setNewPlanRehearsalDrafts(prev => prev.filter(d => d.id !== draft.id))
                                              }
                                              className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                              title="Retirer"
                                              aria-label={`Retirer la répétition ${idx + 1}`}
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                            <DarkDateInput
                                              value={draft.date}
                                              onChange={(val) =>
                                                setNewPlanRehearsalDrafts(prev =>
                                                  prev.map(d => (d.id === draft.id ? { ...d, date: val } : d))
                                                )
                                              }
                                            />
                                            <PlanningLocationSelector
                                              compact
                                              locationName={draft.location}
                                              locationAddress={draft.locationAddress}
                                              locations={planningLocations}
                                              onChange={(next) =>
                                                setNewPlanRehearsalDrafts(prev =>
                                                  prev.map(d =>
                                                    d.id === draft.id
                                                      ? {
                                                          ...d,
                                                          location: next.name,
                                                          locationAddress: next.address,
                                                          time: next.location?.defaultRehearsalTime
                                                            ? normalizePlanningTimeFromEight(next.location.defaultRehearsalTime)
                                                            : d.time
                                                        }
                                                      : d
                                                  )
                                                )
                                              }
                                              canManageLocations={canManagePlanning}
                                              onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                                              selectClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                                              inputClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                            <PlanningTimeSelect
                                              value={draft.time}
                                              onChange={(val) =>
                                                setNewPlanRehearsalDrafts(prev =>
                                                  prev.map(d => (d.id === draft.id ? { ...d, time: val } : d))
                                                )
                                              }
                                              ariaLabel={`Horaire répétition ${idx + 1}`}
                                              className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                                            />
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={addRehearsalDraft}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#18181D] hover:bg-slate-50 dark:hover:bg-[#202026] text-xs font-medium text-slate-700 dark:text-gray-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Ajouter une répétition</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="shrink-0 px-6 py-3.5 border-t border-slate-200/80 dark:border-[#222226] bg-slate-50/80 dark:bg-[#141417] flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-gray-400 tabular-nums truncate">
                    {isValidIsoDate(newPlanDate)
                      ? `${formatPlanningDateFr(newPlanDate)}${newPlanServiceTime ? ` · ${newPlanServiceTime}` : ''}`
                      : 'Date requise'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsCreatePlanOpen(false)}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-300 hover:bg-slate-200/60 dark:hover:bg-[#222228] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={
                        isSavingRecurrence ||
                        !isValidIsoDate(newPlanDate) ||
                        (newPlanIsRecurring && newPlanRecurrenceDates.length === 0)
                      }
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isSavingRecurrence
                        ? 'Création...'
                        : newPlanIsRecurring && newPlanRecurrenceDates.length > 0
                          ? `Créer (${newPlanRecurrenceDates.length})`
                          : 'Créer'}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Apply Team Modal */}
      <AnimatePresence>
        {isApplyModalOpen && activeTarget && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Appliquer une équipe type"
            onClick={() => setIsApplyModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Appliquer un modèle
                </h3>
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <AppSelect
                  value={applyTeamId}
                  onChange={setApplyTeamId}
                  ariaLabel="Équipe à appliquer"
                  options={planningTeams.map(t => ({
                    value: t.id,
                    label: `${t.name} (${t.members.length})`
                  }))}
                />

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setApplyTeamMode('append')}
                    className={`flex-1 py-1.5 rounded-md border font-semibold cursor-pointer ${
                      applyTeamMode === 'append'
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    Compléter
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyTeamMode('replace')}
                    className={`flex-1 py-1.5 rounded-md border font-semibold cursor-pointer ${
                      applyTeamMode === 'replace'
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    Remplacer
                  </button>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setIsApplyModalOpen(false)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const team = planningTeams.find(t => t.id === applyTeamId);
                      if (team) {
                        await handleApplyTeamToTarget(activeTarget, team, applyTeamMode);
                      }
                      setIsApplyModalOpen(false);
                    }}
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    Appliquer
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save Lineup as Team Modal */}
      <AnimatePresence>
        {isSaveAsTeamOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Enregistrer comme équipe type"
            onClick={() => setIsSaveAsTeamOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Enregistrer le modèle
                </h3>
                <button
                  type="button"
                  onClick={() => setIsSaveAsTeamOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTargetAsTeam} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Nom *
                  </label>
                  <input
                    type="text"
                    value={saveAsTeamName}
                    onChange={(e) => setSaveAsTeamName(e.target.value)}
                    maxLength={120}
                    required
                    autoFocus
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setIsSaveAsTeamOpen(false)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!saveAsTeamName.trim()}
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>


      {addSongTargetSetlist && (
        <SetlistAddSongsModal
          isOpen={Boolean(addSongTargetSetlist)}
          onClose={() => setAddSongTargetSetlistId(null)}
          setlist={addSongTargetSetlist}
          songs={songs}
          onToggleSong={handleToggleSongInDrawerSetlist}
          onAddMultipleSongs={handleAddMultipleSongsToDrawerSetlist}
          onRemoveMultipleSongs={handleRemoveMultipleSongsFromDrawerSetlist}
        />
      )}

      {pdfModalSetlist && (
        <SetlistPdfModal
          setlist={pdfModalSetlist}
          songs={songs}
          onClose={() => setPdfModalSetlist(null)}
        />
      )}

      {isLiveSetlistOpen && selectedSetlist && (
        <LiveSetlistPlayer onClose={() => setIsLiveSetlistOpen(false)} />
      )}

      {/* Modal: Create Setlist */}
      <AnimatePresence>
        {isCreateSetlistOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Créer une setlist"
            onClick={() => {
              setCreateSetlistTargetId(null);
              setIsCreateSetlistOpen(false);
            }}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ListMusic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Nouvelle Setlist</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCreateSetlistTargetId(null);
                    setIsCreateSetlistOpen(false);
                  }}
                  className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleCreateNewSetlist} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Nom de l&apos;événement / Setlist *
                  </label>
                  <input
                    type="text"
                    placeholder="ex: Culte Dimanche 30 Août"
                    value={newSetName}
                    onChange={(e) => setNewSetName(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    autoFocus
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Date de l&apos;événement
                  </label>
                  <DarkDateInput value={newSetDate} onChange={setNewSetDate} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Notes pour la setlist
                  </label>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    placeholder="Consignes, transitions, thème du culte..."
                    value={newSetNotes}
                    onChange={(e) => setNewSetNotes(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-y"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateSetlistTargetId(null);
                      setIsCreateSetlistOpen(false);
                    }}
                    className="px-3.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!newSetName.trim()}
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
                  >
                    Créer la setlist
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Edit Setlist Metadata */}
      <AnimatePresence>
        {editingSetlist && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Modifier la setlist"
            onClick={() => setEditingSetlist(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-[#222224]">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Modifier les métadonnées de la setlist</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingSetlist(null)}
                  className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveEditSetlist} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Nom de la setlist *
                  </label>
                  <input
                    type="text"
                    value={editSetName}
                    onChange={(e) => setEditSetName(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    autoFocus
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Date de l&apos;événement
                  </label>
                  <DarkDateInput value={editSetDate} onChange={setEditSetDate} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Notes pour la setlist
                  </label>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    placeholder="Consignes, transitions, thème du culte..."
                    value={editSetNotes}
                    onChange={(e) => setEditSetNotes(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-y"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setEditingSetlist(null)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!editSetName.trim()}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Enregistrer</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
