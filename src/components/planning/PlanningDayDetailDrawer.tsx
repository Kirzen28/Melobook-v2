import React from 'react';
import { NotificationType, PlanningAssignment, PlanningAvailability, PlanningAvailabilityStatus, PlanningEventTypesConfig, PlanningLocation, PlanningMoment, PlanningPole, PlanningRecurrenceFrequency, PlanningTeam, Setlist, Song, UserProfile } from '../../types';
import { UserAvatar } from '../../utils/avatarPresets';
import { formatMemberDisplayName, resolveMemberDisplayNameByUid } from '../../utils/memberNameUtils';
import { MODAL_BACKDROP_MOTION, STAGE_EASE } from '../../utils/motionPresets';
import { AVAILABILITY_STATUS_META, PLANNING_POLE_ORDER, PlanningRecurrenceDurationPreset, RECURRENCE_FREQUENCY_LABELS, buildDefaultPlanningEventTitle, formatPlanningDateFr, formatPlanningDateLongFr, isValidIsoDate, normalizePlanningTimeFromEight, resolveDerouleSetlistEntries, resolveLocationRehearsalDefaults, resolvePlanningLocationAddress, resolveTeamDefaultLocationPatch, sanitizeDerouleSetlistMoments } from '../../utils/planningUtils';
import { PlanningDerouleSetlistsEditor, PlanningDirectionsLink, PlanningEventTypeSelector, PlanningLeadMemberSelect, PlanningLocationSelector, PlanningTeamsMultiSelect, PlanningTimeSelect } from '../PlanningLogisticsControls';
import { DarkDateInput } from '../SetlistDatePickerModal';
import { CalendarScope, POLE_ICONS, PlanningTarget } from './planningManagerShared';
import { AlertTriangle, ArrowUpRight, Ban, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Edit3, HelpCircle, Layers, ListMusic, Lock, MapPin, MoreHorizontal, Pencil, Plus, Repeat, Sliders, Sparkles, Trash2, UserCheck, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface PlanningDayDetailDrawerProps {
  activeTarget: PlanningTarget | null;
  addingPole: PlanningPole | null;
  allUsers: UserProfile[];
  assignedRolesByUidForActiveTarget: Map<string, string[]>;
  assignedTeamForActiveTarget: PlanningTeam | null;
  assignedTeamInfoForActiveTarget: any;
  assignedTeamLabelForActiveTarget: string;
  assignedTeamMembersForDetailDate: UserProfile[];
  assignedTeamsForActiveTarget: PlanningTeam[];
  availByUidForDetailDate: Map<string, PlanningAvailability>;
  availCountsForDetailDate: any;
  availabilitiesForDetailDate: PlanningAvailability[];
  canAccessStage: boolean;
  canEditRegieCatalog: boolean;
  canManagePlanning: boolean;
  canManageSetlists: boolean;
  confirmDeletePlanId: string | null;
  confirmDeleteRehearsalId: string | null;
  currentUser: UserProfile | null;
  deletePlanningAssignment: (id: string) => Promise<void>;
  deletePlanningAvailability: (id: string) => Promise<void>;
  deleteSetlist: (id: string) => Promise<void>;
  detailCallTime: string;
  detailEventCategory: string;
  detailLocation: string;
  detailLocationAddress: string;
  detailNotes: string;
  detailServiceTime: string;
  detailTitle: string;
  drawerDerouleTabRef: React.RefObject<HTMLButtonElement>;
  drawerMenuRef: React.RefObject<HTMLDivElement>;
  drawerTab: 'team' | 'deroule';
  drawerTeamTabRef: React.RefObject<HTMLButtonElement>;
  editRehDate: string;
  editRehLocation: string;
  editRehLocationAddress: string;
  editRehNotes: string;
  editRehTime: string;
  editingRehearsalId: string | null;
  editingSlotId: string | null;
  editingSlotRole: string;
  effectiveCalendarScope: CalendarScope;
  eventSwitcherRef: React.RefObject<HTMLDivElement>;
  filteredMembersForSlotAdd: UserProfile[];
  focusedDerouleSetlistId: string | null;
  handleAssignTeamsToActiveTarget: (teamIds: string[]) => Promise<void>;
  handleBackToInstrumentStep: () => void;
  handleConfirmAddSlot: (e: React.FormEvent) => Promise<void>;
  handleCreateLinkedRehearsal: (e: React.FormEvent) => Promise<void>;
  handleDeleteLinkedRehearsal: (rehearsalId: string) => Promise<void>;
  handleDeleteSetlistFromDeroule: (st: Setlist) => Promise<void>;
  handleDuplicateSetlist: (st: Setlist) => Promise<void>;
  handleLaunchLive: (st: Setlist, startIndex?: number) => void;
  handleOpenEditSetlistModal: (st: Setlist) => void;
  handleQuickAssignSlotMember: (user: UserProfile) => Promise<void>;
  handleQuickCreateEventType: (newType: string) => Promise<void>;
  handleRemoveSlot: (slotId: string) => Promise<void>;
  handleSaveDerouleForActiveTarget: (nextEntries: PlanningMoment[]) => Promise<void>;
  handleSaveDetails: (e: React.FormEvent) => Promise<void>;
  handleSaveEditedRehearsal: (e: React.FormEvent, rehearsalTarget: PlanningTarget) => Promise<void>;
  handleSaveSlotRole: (slotId: string) => Promise<void>;
  handleSelectSlotInstrument: (label: string) => void;
  handleShowAllMembersWithoutSkill: () => void;
  handleToggleMemberAvailabilityStatus: (user: UserProfile, status: PlanningAvailabilityStatus, existing?: PlanningAvailability) => Promise<void>;
  inlineRehDate: any;
  inlineRehLocation: string;
  inlineRehLocationAddress: string;
  inlineRehNotes: string;
  inlineRehTime: string;
  isAddingRehearsalInline: boolean;
  isDrawerMenuOpen: boolean;
  isDrawerVisible: boolean;
  isEditingDetails: boolean;
  isEventSwitcherOpen: boolean;
  isGuest: boolean;
  isSavingRecurrence: boolean;
  isSuperAdmin: boolean;
  jumpToPlanningTarget: (target: PlanningTarget) => void;
  openCreateDateModal: (dateStr: string, options?: { defaultServiceTime?: string; }) => void;
  openEventTypesModal: () => void;
  openInlineAddForPole: (pole: PlanningPole) => void;
  otherEventsByUidForActiveDate: any;
  planningAssignments: PlanningAssignment[];
  planningConflicts: any;
  planningEventTypesConfig: PlanningEventTypesConfig;
  planningLocations: PlanningLocation[];
  planningTeams: PlanningTeam[];
  poleMetaMap: any;
  rehearsalsByParentId: any;
  rehearsalsForSelectedDate: PlanningAssignment[];
  renderPersonalAvailabilityEditor: (dateStr: string) => any;
  selectedDate: string;
  selectedSkillAvailableCount: number;
  selectedSlotInstrument: string;
  setAddSongTargetSetlistId: React.Dispatch<React.SetStateAction<string | null>>;
  setAddingPole: React.Dispatch<React.SetStateAction<PlanningPole | null>>;
  setApplyTeamId: React.Dispatch<React.SetStateAction<string>>;
  setApplyTeamMode: React.Dispatch<React.SetStateAction<'append' | 'replace'>>;
  setCalendarScope: React.Dispatch<React.SetStateAction<CalendarScope>>;
  setConfirmDeletePlanId: React.Dispatch<React.SetStateAction<string | null>>;
  setConfirmDeleteRehearsalId: React.Dispatch<React.SetStateAction<string | null>>;
  setCreateSetlistTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  setDetailCallTime: React.Dispatch<React.SetStateAction<string>>;
  setDetailEventCategory: React.Dispatch<React.SetStateAction<string>>;
  setDetailLocation: React.Dispatch<React.SetStateAction<string>>;
  setDetailLocationAddress: React.Dispatch<React.SetStateAction<string>>;
  setDetailNotes: React.Dispatch<React.SetStateAction<string>>;
  setDetailServiceTime: React.Dispatch<React.SetStateAction<string>>;
  setDetailTitle: React.Dispatch<React.SetStateAction<string>>;
  setDrawerTab: React.Dispatch<React.SetStateAction<'team' | 'deroule'>>;
  setEditRehDate: React.Dispatch<React.SetStateAction<string>>;
  setEditRehLocation: React.Dispatch<React.SetStateAction<string>>;
  setEditRehLocationAddress: React.Dispatch<React.SetStateAction<string>>;
  setEditRehNotes: React.Dispatch<React.SetStateAction<string>>;
  setEditRehTime: React.Dispatch<React.SetStateAction<string>>;
  setEditingRehearsalId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingSlotId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingSlotRole: React.Dispatch<React.SetStateAction<string>>;
  setFocusedDerouleSetlistId: React.Dispatch<React.SetStateAction<string | null>>;
  setInlineRehDate: any;
  setInlineRehLocation: React.Dispatch<React.SetStateAction<string>>;
  setInlineRehLocationAddress: React.Dispatch<React.SetStateAction<string>>;
  setInlineRehNotes: React.Dispatch<React.SetStateAction<string>>;
  setInlineRehTime: React.Dispatch<React.SetStateAction<string>>;
  setIsAddingRehearsalInline: React.Dispatch<React.SetStateAction<boolean>>;
  setIsApplyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCreateSetlistOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsDayDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsDrawerMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsEditingDetails: React.Dispatch<React.SetStateAction<boolean>>;
  setIsEventSwitcherOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLinkExistingSetlistOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLocationsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMakeRecurringOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRegieSkillsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSaveAsTeamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSeriesDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLinkSetlistSearch: React.Dispatch<React.SetStateAction<string>>;
  setMakeRecCreateSetlist: React.Dispatch<React.SetStateAction<boolean>>;
  setMakeRecCustomUntil: React.Dispatch<React.SetStateAction<string>>;
  setMakeRecDuration: React.Dispatch<React.SetStateAction<PlanningRecurrenceDurationPreset>>;
  setMakeRecFreq: React.Dispatch<React.SetStateAction<PlanningRecurrenceFrequency>>;
  setNewSetDate: any;
  setNewSetName: React.Dispatch<React.SetStateAction<string>>;
  setNewSetNotes: React.Dispatch<React.SetStateAction<string>>;
  setPdfModalSetlist: React.Dispatch<React.SetStateAction<Setlist | null>>;
  setSaveAsTeamName: React.Dispatch<React.SetStateAction<string>>;
  setSelectedPlanningTargetId: (id: string | null) => void;
  setShowAllMembersForInstrument: React.Dispatch<React.SetStateAction<boolean>>;
  setShowDateAvailPanel: React.Dispatch<React.SetStateAction<boolean>>;
  setShowExtraInstrumentChoices: React.Dispatch<React.SetStateAction<boolean>>;
  setShowOtherTeamsMembers: React.Dispatch<React.SetStateAction<boolean>>;
  setSlotCustomName: React.Dispatch<React.SetStateAction<string>>;
  setSlotExternalMode: React.Dispatch<React.SetStateAction<boolean>>;
  setSlotRoleLabel: React.Dispatch<React.SetStateAction<string>>;
  setlists: Setlist[];
  setlistsById: Map<string, Setlist>;
  showAllMembersForInstrument: boolean;
  showDateAvailPanel: boolean;
  showExtraInstrumentChoices: boolean;
  showNotification: (
    messageOrOptions: string | { title?: string; message: string; type?: NotificationType; duration?: number },
    type?: NotificationType,
    duration?: number
  ) => void;
  showOtherTeamsMembers: boolean;
  slotCustomName: string;
  slotExternalMode: boolean;
  slotRoleLabel: string;
  slotSkillChoiceGroups: any;
  songsById: Map<string, Song>;
  sortedMembersForDetailDate: UserProfile[];
  syncDetailDraftsFromTarget: (target: PlanningTarget) => void;
  targetsById: any;
  targetsForSelectedDate: PlanningTarget[];
  todayIso: string;
  toggleMyAvailabilityStatus: (dateStr: string, status: PlanningAvailabilityStatus) => Promise<void>;
  updateSetlist: (id: string, setlistData: Partial<Setlist>, options?: { silent?: boolean }) => Promise<void>;
  usersByUid: Map<string, UserProfile>;
  visibleMembersForSlotAdd: UserProfile[];
  visibleSkillChoices: any;
}

export const PlanningDayDetailDrawer: React.FC<PlanningDayDetailDrawerProps> = ({
  activeTarget,
  addingPole,
  allUsers,
  assignedRolesByUidForActiveTarget,
  assignedTeamForActiveTarget,
  assignedTeamInfoForActiveTarget,
  assignedTeamLabelForActiveTarget,
  assignedTeamMembersForDetailDate,
  assignedTeamsForActiveTarget,
  availByUidForDetailDate,
  availCountsForDetailDate,
  availabilitiesForDetailDate,
  canAccessStage,
  canEditRegieCatalog,
  canManagePlanning,
  canManageSetlists,
  confirmDeletePlanId,
  confirmDeleteRehearsalId,
  currentUser,
  deletePlanningAssignment,
  deletePlanningAvailability,
  deleteSetlist,
  detailCallTime,
  detailEventCategory,
  detailLocation,
  detailLocationAddress,
  detailNotes,
  detailServiceTime,
  detailTitle,
  drawerDerouleTabRef,
  drawerMenuRef,
  drawerTab,
  drawerTeamTabRef,
  editRehDate,
  editRehLocation,
  editRehLocationAddress,
  editRehNotes,
  editRehTime,
  editingRehearsalId,
  editingSlotId,
  editingSlotRole,
  effectiveCalendarScope,
  eventSwitcherRef,
  filteredMembersForSlotAdd,
  focusedDerouleSetlistId,
  handleAssignTeamsToActiveTarget,
  handleBackToInstrumentStep,
  handleConfirmAddSlot,
  handleCreateLinkedRehearsal,
  handleDeleteLinkedRehearsal,
  handleDeleteSetlistFromDeroule,
  handleDuplicateSetlist,
  handleLaunchLive,
  handleOpenEditSetlistModal,
  handleQuickAssignSlotMember,
  handleQuickCreateEventType,
  handleRemoveSlot,
  handleSaveDerouleForActiveTarget,
  handleSaveDetails,
  handleSaveEditedRehearsal,
  handleSaveSlotRole,
  handleSelectSlotInstrument,
  handleShowAllMembersWithoutSkill,
  handleToggleMemberAvailabilityStatus,
  inlineRehDate,
  inlineRehLocation,
  inlineRehLocationAddress,
  inlineRehNotes,
  inlineRehTime,
  isAddingRehearsalInline,
  isDrawerMenuOpen,
  isDrawerVisible,
  isEditingDetails,
  isEventSwitcherOpen,
  isGuest,
  isSavingRecurrence,
  isSuperAdmin,
  jumpToPlanningTarget,
  openCreateDateModal,
  openEventTypesModal,
  openInlineAddForPole,
  otherEventsByUidForActiveDate,
  planningAssignments,
  planningConflicts,
  planningEventTypesConfig,
  planningLocations,
  planningTeams,
  poleMetaMap,
  rehearsalsByParentId,
  rehearsalsForSelectedDate,
  renderPersonalAvailabilityEditor,
  selectedDate,
  selectedSkillAvailableCount,
  selectedSlotInstrument,
  setAddSongTargetSetlistId,
  setAddingPole,
  setApplyTeamId,
  setApplyTeamMode,
  setCalendarScope,
  setConfirmDeletePlanId,
  setConfirmDeleteRehearsalId,
  setCreateSetlistTargetId,
  setDetailCallTime,
  setDetailEventCategory,
  setDetailLocation,
  setDetailLocationAddress,
  setDetailNotes,
  setDetailServiceTime,
  setDetailTitle,
  setDrawerTab,
  setEditRehDate,
  setEditRehLocation,
  setEditRehLocationAddress,
  setEditRehNotes,
  setEditRehTime,
  setEditingRehearsalId,
  setEditingSlotId,
  setEditingSlotRole,
  setFocusedDerouleSetlistId,
  setInlineRehDate,
  setInlineRehLocation,
  setInlineRehLocationAddress,
  setInlineRehNotes,
  setInlineRehTime,
  setIsAddingRehearsalInline,
  setIsApplyModalOpen,
  setIsCreateSetlistOpen,
  setIsDayDrawerOpen,
  setIsDrawerMenuOpen,
  setIsEditingDetails,
  setIsEventSwitcherOpen,
  setIsLinkExistingSetlistOpen,
  setIsLocationsModalOpen,
  setIsMakeRecurringOpen,
  setIsRegieSkillsModalOpen,
  setIsSaveAsTeamOpen,
  setIsSeriesDeleteModalOpen,
  setLinkSetlistSearch,
  setMakeRecCreateSetlist,
  setMakeRecCustomUntil,
  setMakeRecDuration,
  setMakeRecFreq,
  setNewSetDate,
  setNewSetName,
  setNewSetNotes,
  setPdfModalSetlist,
  setSaveAsTeamName,
  setSelectedPlanningTargetId,
  setShowAllMembersForInstrument,
  setShowDateAvailPanel,
  setShowExtraInstrumentChoices,
  setShowOtherTeamsMembers,
  setSlotCustomName,
  setSlotExternalMode,
  setSlotRoleLabel,
  setlists,
  setlistsById,
  showAllMembersForInstrument,
  showDateAvailPanel,
  showExtraInstrumentChoices,
  showNotification,
  showOtherTeamsMembers,
  slotCustomName,
  slotExternalMode,
  slotRoleLabel,
  slotSkillChoiceGroups,
  songsById,
  sortedMembersForDetailDate,
  syncDetailDraftsFromTarget,
  targetsById,
  targetsForSelectedDate,
  todayIso,
  toggleMyAvailabilityStatus,
  updateSetlist,
  usersByUid,
  visibleMembersForSlotAdd,
  visibleSkillChoices,
}) => {
  return (
      <AnimatePresence>
        {isDrawerVisible && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[45] bg-black/50 backdrop-blur-[1px] flex justify-end"
            onClick={() => setIsDayDrawerOpen(false)}
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Détails du planning"
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ duration: 0.2, ease: STAGE_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:w-[540px] max-w-full h-full bg-white dark:bg-[#111112] border-l border-slate-200 dark:border-[#222224] shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Sticky Drawer Header */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/80 dark:border-[#222226] flex items-start justify-between gap-4 shrink-0 bg-white dark:bg-[#111112]">
                <div className="min-w-0 flex-1 space-y-1.5">
                  {activeTarget &&
                  targetsForSelectedDate.length > 1 &&
                  targetsForSelectedDate.some(t => t.id === activeTarget.id) ? (
                    <div ref={eventSwitcherRef} className="relative">
                      <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerMenuOpen(false);
                            setIsEventSwitcherOpen(v => !v);
                          }}
                          aria-haspopup="listbox"
                          aria-expanded={isEventSwitcherOpen}
                          aria-label="Changer d'événement pour cette date"
                          title="Changer d'événement"
                          className="group inline-flex items-center gap-1.5 max-w-full -mx-1.5 px-1.5 py-0.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#1C1C22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 transition-colors cursor-pointer"
                        >
                          <span className="truncate capitalize">{activeTarget.title}</span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-gray-200 transition-transform duration-150 ${
                              isEventSwitcherOpen ? 'rotate-180 text-slate-700 dark:text-gray-200' : ''
                            }`}
                          />
                        </button>
                      </h2>

                      {isEventSwitcherOpen && (
                        <div
                          role="listbox"
                          aria-label="Événements de cette date"
                          className="absolute left-0 top-full mt-1.5 w-72 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-[#16161A] border border-slate-200 dark:border-[#2A2A32] shadow-xl py-1.5 z-30"
                        >
                          {targetsForSelectedDate.map(t => {
                            const isSelected = activeTarget.id === t.id;
                            const eventTime =
                              t.assignment?.serviceTime ||
                              t.assignment?.rehearsalTime ||
                              t.assignment?.callTime ||
                              '';
                            return (
                              <button
                                key={`${t.eventType}_${t.id}`}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setSelectedPlanningTargetId(t.id);
                                  setIsEventSwitcherOpen(false);
                                }}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-slate-100/90 dark:bg-[#22222A] text-slate-900 dark:text-white font-semibold'
                                    : 'text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-[#1E1E25] font-medium'
                                }`}
                              >
                                <span className="min-w-0 flex items-center gap-1.5 truncate">
                                  <span className="truncate capitalize">{t.title}</span>
                                  {eventTime && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-400 dark:text-gray-500 shrink-0">
                                        ·
                                      </span>
                                      <span className="tabular-nums text-slate-500 dark:text-gray-400 shrink-0 font-normal">
                                        {eventTime}
                                      </span>
                                    </>
                                  )}
                                </span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate capitalize">
                      {activeTarget
                        ? activeTarget.title
                        : formatPlanningDateLongFr(selectedDate)}
                    </h2>
                  )}

                  {activeTarget ? (() => {
                      const callTime = activeTarget.eventType !== 'repetition' ? activeTarget.assignment?.callTime : undefined;
                      const serviceTime = activeTarget.assignment?.serviceTime || activeTarget.assignment?.rehearsalTime;
                      const headerLoc = activeTarget.assignment?.location || activeTarget.assignment?.rehearsalLocation;
                      const headerAddr = headerLoc
                        ? resolvePlanningLocationAddress(headerLoc, activeTarget.assignment?.locationAddress, planningLocations)
                        : null;
                      const teamLabel = assignedTeamLabelForActiveTarget;
                      const isRecurring = activeTarget.eventType === 'louange' && Boolean(activeTarget.assignment?.recurrenceId);
                      const headerSetlistsCount = resolveDerouleSetlistEntries({
                        assignment:
                          activeTarget.eventType === 'repetition' && activeTarget.parentTargetId
                            ? targetsById.get(activeTarget.parentTargetId)?.assignment
                            : activeTarget.assignment,
                        primarySetlist: activeTarget.setlist,
                        setlistsById
                      }).length;
                      const canEditHeaderSetlist = canManageSetlists && !activeTarget.isReadOnlyLinkedRehearsal;

                      return (
                        <div className="text-xs text-slate-500 dark:text-gray-400 space-y-1 tabular-nums leading-relaxed">
                          {/* Ligne 1 : Événement, setlists et date */}
                          <div className="flex items-center gap-x-2 flex-wrap">
                            <span
                              className={`font-semibold ${
                                activeTarget.eventType === 'repetition'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-blue-600 dark:text-blue-400'
                              }`}
                            >
                              {activeTarget.eventType === 'repetition'
                                ? 'Répétition'
                                : activeTarget.assignment?.eventCategory || 'Culte'}
                            </span>
                            {headerSetlistsCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-slate-600 dark:text-gray-300">
                                  {headerSetlistsCount} {headerSetlistsCount > 1 ? 'setlists' : 'setlist'}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="capitalize font-medium text-slate-700 dark:text-gray-200">
                              {activeTarget.hasValidDate
                                ? formatPlanningDateLongFr(activeTarget.date)
                                : `Sans date (${todayIso})`}
                            </span>
                          </div>

                          {/* Ligne 2 : Horaires */}
                          {(callTime || serviceTime) && (
                            <div className="flex items-center gap-x-2 flex-wrap">
                              <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-500" />
                              {callTime && (
                                <span className="text-slate-700 dark:text-gray-200">
                                  Balance <span className="font-medium">{callTime}</span>
                                </span>
                              )}
                              {callTime && serviceTime && <span aria-hidden="true">·</span>}
                              {serviceTime && (
                                <span className="text-slate-700 dark:text-gray-200">
                                  {activeTarget.eventType === 'repetition' ? 'Horaire ' : 'Service '}
                                  <span className="font-medium">{serviceTime}</span>
                                </span>
                              )}
                            </div>
                          )}

                          {/* Ligne 3 : Lieu */}
                          {headerLoc && (
                            <div className="flex items-center gap-x-2 flex-wrap">
                              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-gray-200 min-w-0">
                                <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-500" />
                                <span className="truncate font-medium">{headerLoc}</span>
                              </span>
                              {headerAddr && <PlanningDirectionsLink destination={headerAddr} compact />}
                            </div>
                          )}

                          {/* Ligne 4 : Équipe et récurrence */}
                          {(teamLabel || isRecurring) && (
                            <div className="flex items-center gap-x-2 flex-wrap">
                              {teamLabel && (
                                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-gray-300">
                                  <Users className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-500" />
                                  <span>
                                    {assignedTeamInfoForActiveTarget.names.length > 1 ? 'Équipes' : 'Équipe'} {teamLabel}
                                  </span>
                                </span>
                              )}
                              {teamLabel && isRecurring && <span aria-hidden="true">·</span>}
                              {isRecurring && (
                                <span className="inline-flex items-center gap-1 text-slate-600 dark:text-gray-300">
                                  <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  <span>
                                    {activeTarget.assignment?.recurrenceFrequency
                                      ? RECURRENCE_FREQUENCY_LABELS[activeTarget.assignment.recurrenceFrequency]
                                      : 'Récurrent'}
                                  </span>
                                </span>
                              )}
                            </div>
                          )}

                          {/* Ligne 5 : Direction de la setlist (quand une seule setlist est associée) */}
                          {activeTarget.setlist && headerSetlistsCount <= 1 && (
                            <div className="flex items-center gap-x-1.5 flex-wrap pt-0.5">
                              <UserCheck className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-500" />
                              <span className="text-slate-600 dark:text-gray-400 shrink-0">
                                Direction :
                              </span>
                              {canEditHeaderSetlist ? (
                                <PlanningLeadMemberSelect
                                  valueUid={activeTarget.setlist.directorUid}
                                  valueName={activeTarget.setlist.directorName}
                                  users={allUsers}
                                  availabilitiesForDate={availabilitiesForDetailDate}
                                  emptyLabel="Aucune direction assignée"
                                  ariaLabel="Direction de la setlist"
                                  className="max-w-[220px] bg-slate-100/80 dark:bg-[#1C1C22] hover:bg-slate-200/70 dark:hover:bg-[#24242D] border border-slate-200/80 dark:border-[#2C2C36] rounded-md px-2 py-0.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer transition-colors"
                                  onChange={(next) =>
                                    void updateSetlist(activeTarget.setlist!.id, {
                                      directorUid: next.uid,
                                      directorName: next.name
                                    })
                                  }
                                />
                              ) : (
                                <span className="font-medium text-slate-700 dark:text-gray-200 truncate">
                                  {activeTarget.setlist.directorName?.trim() || 'Non définie'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })() : (
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        {effectiveCalendarScope === 'mine'
                          ? 'Aucun service affecté ce jour'
                          : 'Aucun service prévu ce jour'}
                      </div>
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0">

                  {activeTarget &&
                    canManagePlanning &&
                    !activeTarget.isReadOnlyLinkedRehearsal && (() => {
                      const canShowTeamActions = planningTeams.length > 0;
                      const canSavePreset = activeTarget.slots.some(s => s.uid);
                      const canMakeRecurring =
                        activeTarget.eventType === 'louange' &&
                        !activeTarget.assignment?.recurrenceId &&
                        activeTarget.hasValidDate;
                      const canDeleteSeries = Boolean(activeTarget.assignment?.recurrenceId);
                      const canDeleteSingle = Boolean(
                        !canDeleteSeries &&
                          (activeTarget.assignment || (activeTarget.setlist && canManageSetlists))
                      );
                      const headerLinkedRehearsals =
                        activeTarget.eventType === 'louange'
                          ? rehearsalsByParentId.get(activeTarget.id) || []
                          : [];

                      return (
                        <>
                          <div ref={drawerMenuRef} className="relative">
                            <button
                              type="button"
                              onClick={() => {
                                setIsEventSwitcherOpen(false);
                                setConfirmDeletePlanId(null);
                                setIsDrawerMenuOpen(v => !v);
                              }}
                              aria-expanded={isDrawerMenuOpen}
                              aria-haspopup="menu"
                              aria-label="Plus d'actions"
                              title="Plus d'actions"
                              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                                isDrawerMenuOpen
                                  ? 'bg-slate-100 dark:bg-[#22222B] border-slate-300 dark:border-[#3A3A48] text-slate-900 dark:text-white'
                                  : 'bg-slate-50/80 dark:bg-[#18181E] border-slate-200/80 dark:border-[#2C2C38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222B]'
                              }`}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isDrawerMenuOpen && (
                              <div
                                role="menu"
                                aria-label="Actions sur l'événement"
                                className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-white dark:bg-[#16161A] border border-slate-200 dark:border-[#2A2A32] shadow-xl py-1.5 z-30"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    syncDetailDraftsFromTarget(activeTarget);
                                    setIsDrawerMenuOpen(false);
                                    setIsEditingDetails(true);
                                  }}
                                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                                  <span>Modifier les détails</span>
                                </button>

                                {canShowTeamActions && (
                                  <div className="px-3 py-2 space-y-1.5">
                                    <span className="block text-[11px] font-medium text-slate-500 dark:text-gray-400">
                                      Équipe assignée
                                    </span>
                                    <PlanningTeamsMultiSelect
                                      selectedIds={assignedTeamInfoForActiveTarget.ids}
                                      teams={planningTeams}
                                      emptyLabel="Toutes les équipes"
                                      ariaLabel="Équipe assignée"
                                      dropdownAlign="right"
                                      triggerClassName="w-full px-2.5 py-1.5 rounded-lg bg-[#F4F6F9] dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2E2E38] text-xs font-medium text-slate-800 dark:text-gray-200 cursor-pointer focus:outline-none focus:border-blue-500"
                                      onChange={(nextIds) => {
                                        void handleAssignTeamsToActiveTarget(nextIds);
                                      }}
                                    />
                                  </div>
                                )}

                                  {canShowTeamActions && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setApplyTeamId(assignedTeamForActiveTarget?.id || planningTeams[0]?.id || '');
                                        setApplyTeamMode(activeTarget.slots.length === 0 ? 'replace' : 'append');
                                        setIsDrawerMenuOpen(false);
                                        setIsApplyModalOpen(true);
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                      <span>Appliquer un modèle</span>
                                    </button>
                                  )}

                                  {canSavePreset && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setSaveAsTeamName(activeTarget.title);
                                        setIsDrawerMenuOpen(false);
                                        setIsSaveAsTeamOpen(true);
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                      <span>Enregistrer comme modèle</span>
                                    </button>
                                  )}

                                  {canMakeRecurring && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setMakeRecFreq('weekly');
                                        setMakeRecDuration('3m');
                                        setMakeRecCustomUntil('');
                                        setMakeRecCreateSetlist(Boolean(activeTarget.setlist || canManageSetlists));
                                        setIsDrawerMenuOpen(false);
                                        setIsMakeRecurringOpen(true);
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                      <span>Rendre récurrent</span>
                                    </button>
                                  )}

                                  {(canDeleteSeries || canDeleteSingle) && (
                                    <div className="mt-1 pt-1 border-t border-slate-200/80 dark:border-[#24242C]">
                                      {canDeleteSeries ? (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setIsDrawerMenuOpen(false);
                                            setIsSeriesDeleteModalOpen(true);
                                          }}
                                          className="w-full px-3 py-2 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                          <span>Supprimer la série…</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={async () => {
                                            if (confirmDeletePlanId === activeTarget.id) {
                                              const linkedRehearsalIds = new Set(
                                                headerLinkedRehearsals
                                                  .map(r => r.assignment?.id)
                                                  .filter((id): id is string => Boolean(id))
                                              );
                                              const attachedSetlistIds = new Set<string>();
                                              if (activeTarget.setlist?.id) {
                                                attachedSetlistIds.add(activeTarget.setlist.id);
                                              }
                                              for (const entry of sanitizeDerouleSetlistMoments(activeTarget.assignment?.moments)) {
                                                if (entry.setlistId) attachedSetlistIds.add(entry.setlistId);
                                              }

                                              if (activeTarget.assignment?.id) {
                                                await deletePlanningAssignment(activeTarget.assignment.id);
                                              }

                                              if (canManageSetlists && attachedSetlistIds.size > 0) {
                                                for (const stId of attachedSetlistIds) {
                                                  const isUsedElsewhere = planningAssignments.some(
                                                    a =>
                                                      a.id !== activeTarget.assignment?.id &&
                                                      !linkedRehearsalIds.has(a.id) &&
                                                      (a.setlistId === stId ||
                                                        sanitizeDerouleSetlistMoments(a.moments).some(
                                                          m => m.setlistId === stId
                                                        ))
                                                  );
                                                  if (isUsedElsewhere) continue;
                                                  const st = setlistsById.get(stId);
                                                  if (!st) continue;
                                                  const isEmptySetlist =
                                                    st.songIds.length === 0 && !st.notes?.trim();
                                                  if (isEmptySetlist) {
                                                    await deleteSetlist(st.id);
                                                  } else if (
                                                    st.date &&
                                                    (!activeTarget.hasValidDate || st.date === activeTarget.date)
                                                  ) {
                                                    // Keep non-empty setlists in library while removing date so deleted event does not reappear
                                                    await updateSetlist(st.id, { date: '' }, { silent: true });
                                                  }
                                                }
                                              }

                                              setConfirmDeletePlanId(null);
                                              setIsDrawerMenuOpen(false);
                                              setIsDayDrawerOpen(false);
                                              setSelectedPlanningTargetId(null);
                                              showNotification('Événement supprimé.', 'success');
                                            } else {
                                              setConfirmDeletePlanId(activeTarget.id);
                                            }
                                          }}
                                          className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors ${
                                            confirmDeletePlanId === activeTarget.id
                                              ? 'bg-rose-600 text-white font-semibold'
                                              : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                          }`}
                                        >
                                          {confirmDeletePlanId === activeTarget.id ? (
                                            <>
                                              <Check className="w-3.5 h-3.5 shrink-0" />
                                              <span>
                                                {headerLinkedRehearsals.length > 0
                                                  ? `Confirmer (+${headerLinkedRehearsals.length} répét.)`
                                                  : 'Confirmer la suppression'}
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                              <span>Supprimer l’événement</span>
                                            </>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                        </>
                      );
                    })()}

                  <button
                    type="button"
                    onClick={() => setIsDayDrawerOpen(false)}
                    aria-label="Fermer le panneau"
                    className="p-2.5 sm:p-2 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-6">
                {!activeTarget ? (
                  <div className="space-y-6">
                    <div className="py-4 space-y-3 border-b border-slate-200/80 dark:border-[#222226]">
                      <p className="text-xs text-slate-500 dark:text-gray-400">
                        {effectiveCalendarScope === 'mine'
                          ? 'Vous n’êtes affecté à aucun service pour cette date.'
                          : 'Aucun service planifié pour cette date.'}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        {effectiveCalendarScope === 'mine' && (
                          <button
                            type="button"
                            onClick={() => setCalendarScope('all')}
                            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#1C1C22] hover:border-blue-500/50 text-slate-700 dark:text-gray-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Voir tout le planning
                          </button>
                        )}
                        {(canManagePlanning || canManageSetlists) && (
                          <button
                            type="button"
                            onClick={() => openCreateDateModal(selectedDate)}
                            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Planifier</span>
                          </button>
                        )}
                      </div>
                    </div>

                        {currentUser && !isGuest && isValidIsoDate(selectedDate) && (
                          <div>
                            {renderPersonalAvailabilityEditor(selectedDate)}
                          </div>
                        )}

                        {rehearsalsForSelectedDate.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                              Répétitions prévues ce jour
                            </div>
                            <div className="divide-y divide-slate-200/80 dark:divide-[#222226]">
                              {rehearsalsForSelectedDate.map(t => (
                                <button
                                  key={`drawer_reh_${t.id}`}
                                  type="button"
                                  onClick={() => setSelectedPlanningTargetId(t.id)}
                                  className="w-full text-left text-xs py-2.5 flex items-center justify-between gap-2 cursor-pointer group transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 truncate">
                                      {t.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums truncate">
                                      {[
                                        t.assignment?.rehearsalTime ? `Horaire ${t.assignment.rehearsalTime}` : null,
                                        t.assignment?.rehearsalLocation || null,
                                        t.hasValidDate ? `Service le ${formatPlanningDateFr(t.date)}` : null
                                      ]
                                        .filter(Boolean)
                                        .join(' · ') || 'Voir l’événement'}
                                    </div>
                                  </div>
                                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (() => {
                      const isReadOnlyRehearsal = activeTarget.isReadOnlyLinkedRehearsal;
                      const canEditActiveTarget = canManagePlanning && !isReadOnlyRehearsal;
                      const canEditActiveSetlist = canManageSetlists && !isReadOnlyRehearsal;
                      const parentLouangeTarget = activeTarget.parentTargetId
                        ? targetsById.get(activeTarget.parentTargetId)
                        : undefined;
                      const linkedRehearsals =
                        activeTarget.eventType === 'louange'
                          ? rehearsalsByParentId.get(activeTarget.id) || []
                          : [];
                      const activeTargetDerouleEntries = resolveDerouleSetlistEntries({
                        assignment: isReadOnlyRehearsal ? parentLouangeTarget?.assignment : activeTarget.assignment,
                        primarySetlist: isReadOnlyRehearsal ? parentLouangeTarget?.setlist : activeTarget.setlist,
                        setlistsById
                      });

                      return (
                      <>
                        {isReadOnlyRehearsal && (
                          <div className="rounded-lg bg-amber-50/75 dark:bg-amber-950/25 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  Synchronisé avec : {activeTarget.parentTitle || 'Louange'}
                                </span>
                              </div>
                              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/75">
                                Lecture seule depuis la répétition.
                              </p>
                            </div>
                            {parentLouangeTarget && (
                              <button
                                type="button"
                                onClick={() => jumpToPlanningTarget(parentLouangeTarget)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                              >
                                <span>Ouvrir la Louange</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        {canEditActiveTarget && isEditingDetails && (() => {
                          const currentAutoTitle = buildDefaultPlanningEventTitle({
                            eventCategory:
                              activeTarget.eventType === 'repetition'
                                ? null
                                : detailEventCategory.trim() || activeTarget.assignment?.eventCategory || null,
                            eventType: activeTarget.eventType,
                            serviceTime: detailServiceTime,
                            callTime: detailCallTime
                          });

                          const syncAutoTitleOnMetaChange = (
                            nextCategory: string,
                            nextServiceTime: string,
                            nextCallTime: string
                          ) => {
                            const prevAuto = buildDefaultPlanningEventTitle({
                              eventCategory:
                                activeTarget.eventType === 'repetition'
                                  ? null
                                  : detailEventCategory.trim() || activeTarget.assignment?.eventCategory || null,
                              eventType: activeTarget.eventType,
                              serviceTime: detailServiceTime,
                              callTime: detailCallTime
                            });
                            if (detailTitle.trim() === prevAuto) {
                              setDetailTitle(
                                buildDefaultPlanningEventTitle({
                                  eventCategory:
                                    activeTarget.eventType === 'repetition' ? null : nextCategory.trim() || null,
                                  eventType: activeTarget.eventType,
                                  serviceTime: nextServiceTime,
                                  callTime: nextCallTime
                                })
                              );
                            }
                          };

                          return (
                          <form
                            onSubmit={handleSaveDetails}
                            className="pb-5 border-b border-slate-200/80 dark:border-[#222226] space-y-3"
                          >
                            {activeTarget.eventType !== 'repetition' ? (
                              <div className="space-y-3">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                    Événement
                                  </label>
                                  <PlanningEventTypeSelector
                                    value={detailEventCategory}
                                    eventTypes={planningEventTypesConfig.eventTypes}
                                    onChange={(nextCat) => {
                                      syncAutoTitleOnMetaChange(nextCat, detailServiceTime, detailCallTime);
                                      setDetailEventCategory(nextCat);
                                    }}
                                    onQuickCreateType={isSuperAdmin ? handleQuickCreateEventType : undefined}
                                    isSuperAdmin={isSuperAdmin}
                                    onOpenManageTypes={openEventTypesModal}
                                    allowEmpty={true}
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                    Nom de l’événement <span className="text-slate-400 dark:text-gray-500 font-normal">(optionnel)</span>
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={200}
                                    value={detailTitle}
                                    onChange={(e) => setDetailTitle(e.target.value)}
                                    placeholder={currentAutoTitle}
                                    className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                  />
                                  {!detailTitle.trim() && (
                                    <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                      Par défaut : <span className="font-medium text-slate-700 dark:text-gray-200">{currentAutoTitle}</span>
                                    </p>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                  Nom de l’événement <span className="text-slate-400 dark:text-gray-500 font-normal">(optionnel)</span>
                                </label>
                                <input
                                  type="text"
                                  maxLength={200}
                                  value={detailTitle}
                                  onChange={(e) => setDetailTitle(e.target.value)}
                                  placeholder={currentAutoTitle}
                                  className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            )}
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                Lieu
                              </label>
                              <PlanningLocationSelector
                                locationName={detailLocation}
                                locationAddress={detailLocationAddress}
                                locations={planningLocations}
                                onChange={(next) => {
                                  setDetailLocation(next.name);
                                  setDetailLocationAddress(next.address);
                                  if (next.location) {
                                    if (activeTarget.eventType === 'repetition') {
                                      if (next.location.defaultRehearsalTime) {
                                        const nextTime = normalizePlanningTimeFromEight(next.location.defaultRehearsalTime);
                                        syncAutoTitleOnMetaChange(detailEventCategory, nextTime, detailCallTime);
                                        setDetailServiceTime(nextTime);
                                      }
                                    } else {
                                      const nextCall = next.location.defaultCallTime
                                        ? normalizePlanningTimeFromEight(next.location.defaultCallTime)
                                        : detailCallTime;
                                      const nextSrv = next.location.defaultServiceTime
                                        ? normalizePlanningTimeFromEight(next.location.defaultServiceTime)
                                        : detailServiceTime;
                                      syncAutoTitleOnMetaChange(detailEventCategory, nextSrv, nextCall);
                                      if (next.location.defaultCallTime) setDetailCallTime(nextCall);
                                      if (next.location.defaultServiceTime) setDetailServiceTime(nextSrv);
                                    }
                                  }
                                }}
                                canManageLocations={canManagePlanning}
                                onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                                selectClassName="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                                inputClassName="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                              />
                            </div>
                            <div className={`grid gap-2.5 ${activeTarget.eventType !== 'repetition' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                              {activeTarget.eventType !== 'repetition' && (
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                    Balance
                                  </label>
                                  <PlanningTimeSelect
                                    value={detailCallTime}
                                    onChange={(nextCall) => {
                                      syncAutoTitleOnMetaChange(detailEventCategory, detailServiceTime, nextCall);
                                      setDetailCallTime(nextCall);
                                    }}
                                    ariaLabel="Horaire de balance"
                                    className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                                  />
                                </div>
                              )}
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                  {activeTarget.eventType === 'repetition' ? 'Horaire' : 'Service'}
                                </label>
                                <PlanningTimeSelect
                                  value={detailServiceTime}
                                  onChange={(nextSrv) => {
                                    syncAutoTitleOnMetaChange(detailEventCategory, nextSrv, detailCallTime);
                                    setDetailServiceTime(nextSrv);
                                  }}
                                  ariaLabel={activeTarget.eventType === 'repetition' ? 'Horaire' : 'Horaire du service'}
                                  className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                Consignes
                              </label>
                              <textarea
                                rows={2}
                                maxLength={1000}
                                value={detailNotes}
                                onChange={(e) => setDetailNotes(e.target.value)}
                                className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                              />
                            </div>

                            {(() => {
                              const conflict = planningConflicts.byTargetId.get(activeTarget.id);
                              const unavailableCount = conflict?.unavailableUids?.size || 0;
                              const doubleBookedCount = conflict?.doubleBookedByUid?.size || 0;
                              if (unavailableCount === 0 && doubleBookedCount === 0) return null;
                              const parts: string[] = [];
                              if (unavailableCount > 0) parts.push(`${unavailableCount} indisponible${unavailableCount > 1 ? 's' : ''}`);
                              if (doubleBookedCount > 0) parts.push(`${doubleBookedCount} double-planifié${doubleBookedCount > 1 ? 's' : ''}`);
                              return (
                                <div className="flex items-center gap-2 px-2.5 py-2 rounded-md border border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px]">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span>Attention avant enregistrement : <strong>{parts.join(' · ')}</strong>.</span>
                                </div>
                              );
                            })()}

                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isSavingRecurrence}
                                onClick={() => {
                                  syncDetailDraftsFromTarget(activeTarget);
                                  setIsEditingDetails(false);
                                }}
                                className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1C1C22] disabled:opacity-40 cursor-pointer"
                              >
                                Annuler
                              </button>
                              <button
                                type="submit"
                                disabled={isSavingRecurrence}
                                className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white cursor-pointer"
                              >
                                Enregistrer
                              </button>
                            </div>
                          </form>
                          );
                        })()}

                        {/* Drawer Tabs: Équipe vs Déroulé */}
                        <div
                          role="tablist"
                          aria-label="Vues de l'événement"
                          onKeyDown={(e) => {
                            const order: Array<'team' | 'deroule'> = ['team', 'deroule'];
                            const refs = {
                              team: drawerTeamTabRef,
                              deroule: drawerDerouleTabRef
                            };
                            const curIdx = order.indexOf(drawerTab);
                            let nextTab: 'team' | 'deroule' | null = null;
                            if (e.key === 'ArrowRight') {
                              nextTab = order[(curIdx + 1) % order.length];
                            } else if (e.key === 'ArrowLeft') {
                              nextTab = order[(curIdx - 1 + order.length) % order.length];
                            } else if (e.key === 'Home') {
                              nextTab = order[0];
                            } else if (e.key === 'End') {
                              nextTab = order[order.length - 1];
                            }
                            if (nextTab) {
                              e.preventDefault();
                              setDrawerTab(nextTab);
                              refs[nextTab].current?.focus();
                            }
                          }}
                          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-slate-100/90 dark:bg-[#131318]"
                        >
                          <button
                            ref={drawerTeamTabRef}
                            type="button"
                            role="tab"
                            id="planning-drawer-tab-team"
                            aria-selected={drawerTab === 'team'}
                            tabIndex={drawerTab === 'team' ? 0 : -1}
                            onClick={() => setDrawerTab('team')}
                            className={`group w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                              drawerTab === 'team'
                                ? 'bg-blue-50/90 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/40 text-blue-900 dark:text-blue-100 shadow-xs'
                                : 'border-transparent text-slate-600 dark:text-gray-400 hover:bg-white/60 dark:hover:bg-[#1C1C23] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Users
                              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                drawerTab === 'team'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-400 dark:text-gray-500 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                              }`}
                            />
                            <span className="truncate">Équipe</span>
                            {canManagePlanning && (() => {
                              const conflict = planningConflicts.byTargetId.get(activeTarget.id);
                              const total = (conflict?.unavailableUids?.size || 0) + (conflict?.doubleBookedByUid?.size || 0);
                              if (total === 0) return null;
                              return (
                                <span
                                  title={conflict?.summaryTooltip || 'Conflits détectés'}
                                  className="px-1.5 py-0.5 rounded-md bg-rose-500/15 dark:bg-rose-500/25 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-[10px] font-bold tabular-nums leading-none shrink-0"
                                >
                                  {total}
                                </span>
                              );
                            })()}
                          </button>

                          <button
                            ref={drawerDerouleTabRef}
                            type="button"
                            role="tab"
                            id="planning-drawer-tab-deroule"
                            aria-selected={drawerTab === 'deroule'}
                            tabIndex={drawerTab === 'deroule' ? 0 : -1}
                            onClick={() => setDrawerTab('deroule')}
                            className={`group w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              drawerTab === 'deroule'
                                ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/40 text-indigo-950 dark:text-indigo-100 shadow-xs'
                                : 'border-transparent text-slate-600 dark:text-gray-400 hover:bg-white/60 dark:hover:bg-[#1C1C23] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <ListMusic
                              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                drawerTab === 'deroule'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-400 dark:text-gray-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                              }`}
                            />
                            <span>{activeTargetDerouleEntries.length > 1 ? 'Setlists' : 'Setlist'}</span>
                            {activeTargetDerouleEntries.length > 0 && (
                              <span
                                className={`text-[11px] font-mono tabular-nums transition-colors ${
                                  drawerTab === 'deroule'
                                    ? 'text-indigo-700 dark:text-indigo-300'
                                    : 'text-slate-500 dark:text-gray-400'
                                }`}
                              >
                                {activeTargetDerouleEntries.length}
                              </span>
                            )}
                          </button>
                        </div>

                        <div
                          role="tabpanel"
                          aria-labelledby="planning-drawer-tab-team"
                          hidden={drawerTab !== 'team'}
                        >
                          <div className="divide-y divide-slate-200/80 dark:divide-[#222226]">
                            {canManagePlanning && (() => {
                              const conflict = planningConflicts.byTargetId.get(activeTarget.id);
                              const unavailableCount = conflict?.unavailableUids?.size || 0;
                              const doubleBookedCount = conflict?.doubleBookedByUid?.size || 0;
                              if (unavailableCount === 0 && doubleBookedCount === 0) return null;
                              const parts: string[] = [];
                              if (unavailableCount > 0) parts.push(`${unavailableCount} indisponible${unavailableCount > 1 ? 's' : ''}`);
                              if (doubleBookedCount > 0) parts.push(`${doubleBookedCount} double-planifié${doubleBookedCount > 1 ? 's' : ''}`);
                              return (
                                <div className="pb-3 pt-1">
                                  <div
                                    role="status"
                                    title={conflict?.summaryTooltip}
                                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs"
                                  >
                                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <span>Conflits sur cet événement : <strong>{parts.join(' · ')}</strong></span>
                                  </div>
                                </div>
                              );
                            })()}
                            {/* Availability card: personal response + team summary */}
                            {(() => {
                              const myAvail =
                                activeTarget.hasValidDate && currentUser && !isGuest
                                  ? availByUidForDetailDate.get(currentUser.uid)
                                  : undefined;
                              const myStatus = myAvail?.status;
                              const myStatusMeta = myStatus ? AVAILABILITY_STATUS_META[myStatus] : null;
                              const canShowPersonalAvail = Boolean(
                                activeTarget.hasValidDate && currentUser && !isGuest
                              );

                              return (
                                <div className="pb-5">
                                  <div className="rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-[#F8FAFC] dark:bg-[#16161B] divide-y divide-slate-200/80 dark:divide-[#24242C] overflow-hidden">
                                    {canShowPersonalAvail && (
                                      <div className="p-3.5 sm:p-4 space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="min-w-0 flex items-center gap-1.5 text-xs flex-wrap">
                                            <UserCheck
                                              className={`w-3.5 h-3.5 shrink-0 ${
                                                myStatus === 'available'
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : myStatus === 'maybe'
                                                  ? 'text-amber-600 dark:text-amber-400'
                                                  : myStatus === 'unavailable'
                                                  ? 'text-slate-500 dark:text-zinc-400'
                                                  : 'text-slate-400 dark:text-gray-500'
                                              }`}
                                            />
                                            <span className="font-semibold text-slate-900 dark:text-white">
                                              Ma disponibilité
                                            </span>
                                            <span aria-hidden="true" className="text-slate-400 dark:text-gray-500">
                                              ·
                                            </span>
                                            <span
                                              className={
                                                myStatusMeta
                                                  ? `font-semibold ${myStatusMeta.textClass}`
                                                  : 'font-medium text-slate-500 dark:text-gray-400'
                                              }
                                            >
                                              {myStatusMeta ? myStatusMeta.label : 'Non renseignée'}
                                            </span>
                                          </div>

                                          {myAvail && (
                                            <button
                                              type="button"
                                              onClick={() => void deletePlanningAvailability(myAvail.id)}
                                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                              aria-label="Effacer ma disponibilité"
                                              title="Effacer ma réponse"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>

                                        <div className="grid grid-cols-3 gap-2">
                                          {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(status => {
                                            const meta = AVAILABILITY_STATUS_META[status];
                                            const isActive = myStatus === status;
                                            const StatusIcon =
                                              status === 'available'
                                                ? Check
                                                : status === 'maybe'
                                                ? HelpCircle
                                                : Ban;
                                            return (
                                              <button
                                                key={status}
                                                type="button"
                                                aria-pressed={isActive}
                                                title={
                                                  isActive
                                                    ? `Retirer le statut ${meta.label}`
                                                    : `Marquer ${meta.label}`
                                                }
                                                onClick={() =>
                                                  void toggleMyAvailabilityStatus(activeTarget.date, status)
                                                }
                                                className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                                  isActive
                                                    ? meta.activeButtonClass
                                                    : 'bg-white dark:bg-[#1C1C22] border-slate-200/90 dark:border-[#2C2C36] text-slate-700 dark:text-gray-300 hover:border-slate-300 dark:hover:border-[#3E3E4A] hover:bg-white/95 dark:hover:bg-[#22222A]'
                                                }`}
                                              >
                                                <StatusIcon className="w-4 h-4 shrink-0" />
                                                <span>{meta.label}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    <div className="p-3.5 sm:p-4 space-y-3">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0 flex items-center gap-1.5 text-xs">
                                          <Users className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 shrink-0" />
                                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                                            Disponibilités de l’équipe
                                          </span>
                                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                                            ({sortedMembersForDetailDate.length})
                                          </span>
                                        </div>

                                        <button
                                          type="button"
                                          aria-expanded={showDateAvailPanel}
                                          onClick={() => setShowDateAvailPanel(v => !v)}
                                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md px-1.5 py-0.5"
                                        >
                                          <span>{showDateAvailPanel ? 'Masquer' : 'Voir la liste'}</span>
                                          <ChevronDown
                                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                              showDateAvailPanel ? 'rotate-180' : ''
                                            }`}
                                          />
                                        </button>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => setShowDateAvailPanel(v => !v)}
                                        aria-expanded={showDateAvailPanel}
                                        aria-label={
                                          showDateAvailPanel
                                            ? 'Masquer le détail des disponibilités'
                                            : 'Afficher le détail des disponibilités'
                                        }
                                        className="w-full grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-[#26262F] rounded-lg bg-white/85 dark:bg-[#1C1C22]/90 hover:bg-white dark:hover:bg-[#202028] transition-colors cursor-pointer text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                      >
                                        <div className="px-2 py-2.5 space-y-0.5">
                                          <div className="text-base font-bold font-mono tabular-nums leading-none text-emerald-700 dark:text-emerald-400">
                                            {availCountsForDetailDate.available}
                                          </div>
                                          <div className="text-[11px] font-medium text-slate-600 dark:text-gray-400 whitespace-nowrap">
                                            Disponibles
                                          </div>
                                        </div>
                                        <div className="px-2 py-2.5 space-y-0.5">
                                          <div className="text-base font-bold font-mono tabular-nums leading-none text-amber-700 dark:text-amber-400">
                                            {availCountsForDetailDate.maybe}
                                          </div>
                                          <div className="text-[11px] font-medium text-slate-600 dark:text-gray-400 whitespace-nowrap">
                                            Incertains
                                          </div>
                                        </div>
                                        <div className="px-2 py-2.5 space-y-0.5">
                                          <div className="text-base font-bold font-mono tabular-nums leading-none text-slate-600 dark:text-zinc-400">
                                            {availCountsForDetailDate.unavailable}
                                          </div>
                                          <div className="text-[11px] font-medium text-slate-600 dark:text-gray-400 whitespace-nowrap">
                                            Absents
                                          </div>
                                        </div>
                                      </button>

                                      <AnimatePresence initial={false}>
                                        {showDateAvailPanel && (
                                          <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.16, ease: STAGE_EASE }}
                                            className="overflow-hidden"
                                          >
                                            <div className="pt-2 border-t border-slate-200/80 dark:border-[#24242C] divide-y divide-slate-200/60 dark:divide-[#22222A] max-h-72 overflow-y-auto pr-1">
                                              {sortedMembersForDetailDate.length === 0 ? (
                                                <div className="py-3 text-xs text-slate-500 dark:text-gray-400 text-center">
                                                  Aucun membre disponible dans cette vue.
                                                </div>
                                              ) : (
                                                sortedMembersForDetailDate.map(({ user, availability }) => {
                                                  const statusMeta = availability
                                                    ? AVAILABILITY_STATUS_META[availability.status]
                                                    : null;
                                                  const canEditMemberAvail =
                                                    activeTarget.hasValidDate &&
                                                    (canManagePlanning ||
                                                      Boolean(currentUser?.uid && user.uid === currentUser.uid));
                                                  return (
                                                    <div
                                                      key={user.uid}
                                                      className="flex items-center justify-between gap-2 py-2 text-xs"
                                                    >
                                                      <div className="min-w-0">
                                                        <div className="font-medium text-slate-900 dark:text-white truncate">
                                                          {formatMemberDisplayName(user, user.email || 'Membre')}
                                                        </div>
                                                        {availability?.note && (
                                                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                                            {availability.note}
                                                          </div>
                                                        )}
                                                      </div>
                                                      {canEditMemberAvail ? (
                                                        <div className="inline-flex items-center gap-1 shrink-0">
                                                          {(
                                                            ['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]
                                                          ).map(status => {
                                                            const meta = AVAILABILITY_STATUS_META[status];
                                                            const isActive = availability?.status === status;
                                                            return (
                                                              <button
                                                                key={status}
                                                                type="button"
                                                                onClick={() =>
                                                                  void handleToggleMemberAvailabilityStatus(
                                                                    user,
                                                                    status,
                                                                    availability
                                                                  )
                                                                }
                                                                aria-pressed={isActive}
                                                                title={
                                                                  isActive
                                                                    ? `Retirer le statut ${meta.shortLabel}`
                                                                    : `Marquer ${meta.shortLabel}`
                                                                }
                                                                className={`px-2 py-1 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                                                                  isActive
                                                                    ? meta.activeButtonClass
                                                                    : 'bg-white dark:bg-[#1C1C22] border-slate-200 dark:border-[#2A2A30] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                                                }`}
                                                              >
                                                                {status === 'unavailable' && (
                                                                  <Ban className="w-2.5 h-2.5 shrink-0" />
                                                                )}
                                                                <span>{meta.shortLabel}</span>
                                                              </button>
                                                            );
                                                          })}
                                                        </div>
                                                      ) : availability?.status === 'unavailable' ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                                                          <Ban className="w-3 h-3" />
                                                          <span>Absent</span>
                                                        </span>
                                                      ) : (
                                                        <span
                                                          className={`text-[11px] font-semibold shrink-0 ${
                                                            statusMeta
                                                              ? statusMeta.textClass
                                                              : 'text-slate-400 dark:text-gray-500'
                                                          }`}
                                                        >
                                                          {statusMeta ? statusMeta.shortLabel : '—'}
                                                        </span>
                                                      )}
                                                    </div>
                                                  );
                                                })
                                              )}
                                            </div>
                                          </motion.div>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Notes */}
                            {activeTarget.assignment?.notes && (
                              <div className="py-5">
                                <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                                  {activeTarget.assignment.notes}
                                </p>
                              </div>
                            )}

                            {/* Linked Rehearsals inside Louange */}
                            {activeTarget.eventType === 'louange' &&
                              (linkedRehearsals.length > 0 ||
                                canManagePlanning ||
                                Boolean(activeTarget.assignment?.rehearsalDate)) && (
                              <div className="py-4 first:pt-0">
                                <div className="rounded-xl border border-amber-300/75 dark:border-amber-700/45 bg-amber-50/55 dark:bg-amber-950/15 p-3.5 sm:p-4 space-y-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="text-xs font-semibold text-amber-950 dark:text-amber-100 tabular-nums flex items-center gap-2">
                                      <Repeat className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                      <span>Répétitions</span>
                                      <span className="font-mono text-amber-700/80 dark:text-amber-300/80">
                                        {linkedRehearsals.length}
                                      </span>
                                    </div>
                                    {canManagePlanning && !isAddingRehearsalInline && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const rehLocPatch = resolveTeamDefaultLocationPatch(
                                            activeTarget.assignment?.location,
                                            activeTarget.assignment?.locationAddress,
                                            assignedTeamForActiveTarget,
                                            planningLocations
                                          );
                                          const rehDefaults = resolveLocationRehearsalDefaults(
                                            rehLocPatch.location,
                                            rehLocPatch.locationAddress,
                                            planningLocations
                                          );
                                          setInlineRehDate(activeTarget.hasValidDate ? activeTarget.date : todayIso);
                                          setInlineRehTime(rehDefaults.time || '19:30');
                                          setInlineRehLocation(rehDefaults.location);
                                          setInlineRehLocationAddress(rehDefaults.locationAddress);
                                          setInlineRehNotes('');
                                          setEditingRehearsalId(null);
                                          setIsAddingRehearsalInline(true);
                                        }}
                                        aria-label="Ajouter une répétition"
                                        title="Ajouter une répétition"
                                        className="p-1.5 rounded-lg bg-white/90 dark:bg-[#1B1B22] border border-amber-300/80 dark:border-amber-700/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  {linkedRehearsals.length === 0 && !isAddingRehearsalInline ? (
                                    activeTarget.assignment?.rehearsalDate ? (() => {
                                      const legacyLoc = activeTarget.assignment.rehearsalLocation;
                                      const legacyAddr = resolvePlanningLocationAddress(legacyLoc, null, planningLocations);
                                      return (
                                        <div className="text-xs text-slate-600 dark:text-gray-300 flex items-center justify-between gap-2 flex-wrap tabular-nums">
                                          <span className="capitalize">
                                            {[
                                              formatPlanningDateFr(activeTarget.assignment.rehearsalDate),
                                              activeTarget.assignment.rehearsalTime || null,
                                              legacyLoc || null
                                            ]
                                              .filter(Boolean)
                                              .join(' · ')}
                                          </span>
                                          {legacyAddr && <PlanningDirectionsLink destination={legacyAddr} compact />}
                                        </div>
                                      );
                                    })() : (
                                      <p className="text-xs text-amber-900/65 dark:text-amber-200/70">
                                        Aucune répétition planifiée.
                                      </p>
                                    )
                                  ) : (
                                    <div className="divide-y divide-amber-200/70 dark:divide-amber-800/35">
                                    {linkedRehearsals.map(rep => {
                                      const isEditingThisRep = editingRehearsalId === rep.id;
                                      const repTime = rep.assignment?.serviceTime || rep.assignment?.rehearsalTime;
                                      const repLoc = rep.assignment?.location || rep.assignment?.rehearsalLocation;
                                      const repAddr = resolvePlanningLocationAddress(
                                        repLoc,
                                        rep.assignment?.locationAddress,
                                        planningLocations
                                      );
                                      const repNotes = rep.assignment?.notes;

                                      if (isEditingThisRep && canManagePlanning) {
                                        return (
                                          <form
                                            key={rep.id}
                                            onSubmit={(e) => handleSaveEditedRehearsal(e, rep)}
                                            className="py-3 space-y-2.5"
                                          >
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                              <div>
                                                <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                                  Date *
                                                </label>
                                                <DarkDateInput value={editRehDate} onChange={setEditRehDate} />
                                              </div>
                                              <div>
                                                <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                                  Horaire
                                                </label>
                                                <PlanningTimeSelect
                                                  value={editRehTime}
                                                  onChange={setEditRehTime}
                                                  ariaLabel="Horaire de répétition"
                                                  className="w-full bg-[#F4F6F9] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                                                />
                                              </div>
                                            </div>
                                            <div>
                                              <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                                Lieu
                                              </label>
                                              <PlanningLocationSelector
                                                compact
                                                locationName={editRehLocation}
                                                locationAddress={editRehLocationAddress}
                                                locations={planningLocations}
                                                onChange={(next) => {
                                                  setEditRehLocation(next.name);
                                                  setEditRehLocationAddress(next.address);
                                                  if (next.location?.defaultRehearsalTime) {
                                                    setEditRehTime(normalizePlanningTimeFromEight(next.location.defaultRehearsalTime));
                                                  }
                                                }}
                                                canManageLocations={canManagePlanning}
                                                onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                                              />
                                            </div>
                                            <input
                                              type="text"
                                              value={editRehNotes}
                                              onChange={(e) => setEditRehNotes(e.target.value)}
                                              placeholder="Consignes (optionnel)"
                                              maxLength={500}
                                              className="w-full bg-[#F4F6F9] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                            <div className="flex items-center justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => setEditingRehearsalId(null)}
                                                className="px-2.5 py-1 rounded text-[11px] text-slate-600 dark:text-gray-400 cursor-pointer"
                                              >
                                                Annuler
                                              </button>
                                              <button
                                                type="submit"
                                                disabled={!isValidIsoDate(editRehDate)}
                                                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-50 cursor-pointer"
                                              >
                                                Enregistrer
                                              </button>
                                            </div>
                                          </form>
                                        );
                                      }

                                      return (
                                        <div
                                          key={rep.id}
                                          className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2 text-xs"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => jumpToPlanningTarget(rep)}
                                            className="min-w-0 flex-1 text-left group cursor-pointer"
                                            title="Ouvrir la fiche de cette répétition"
                                          >
                                            <div className="font-semibold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 capitalize tabular-nums truncate">
                                              {rep.hasValidDate ? formatPlanningDateFr(rep.date) : 'Date non définie'}
                                              {repTime ? ` · ${repTime}` : ''}
                                            </div>
                                            {(repLoc || repAddr || repNotes) && (
                                              <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                                {[repLoc, repAddr, repNotes].filter(Boolean).join(' · ')}
                                              </div>
                                            )}
                                          </button>

                                          <div className="flex items-center gap-1 shrink-0">
                                            {repAddr && <PlanningDirectionsLink destination={repAddr} compact />}
                                            <button
                                              type="button"
                                              onClick={() => jumpToPlanningTarget(rep)}
                                              className="p-1.5 rounded text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                                              title="Ouvrir la fiche Répétition"
                                            >
                                              <ArrowUpRight className="w-3.5 h-3.5" />
                                            </button>
                                            {canManagePlanning && (
                                              <>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingRehearsalId(rep.id);
                                                    setEditRehDate(rep.date || todayIso);
                                                    setEditRehTime(normalizePlanningTimeFromEight(repTime));
                                                    setEditRehLocation(repLoc || '');
                                                    setEditRehLocationAddress(repAddr || '');
                                                    setEditRehNotes(repNotes || '');
                                                    setIsAddingRehearsalInline(false);
                                                  }}
                                                  className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                  title="Modifier cette répétition"
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    if (confirmDeleteRehearsalId === rep.id) {
                                                      void handleDeleteLinkedRehearsal(rep.id);
                                                    } else {
                                                      setConfirmDeleteRehearsalId(rep.id);
                                                    }
                                                  }}
                                                  className={`p-1.5 rounded cursor-pointer ${
                                                    confirmDeleteRehearsalId === rep.id
                                                      ? 'bg-rose-600 text-white'
                                                      : 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'
                                                  }`}
                                                  title={
                                                    confirmDeleteRehearsalId === rep.id
                                                      ? 'Confirmer la suppression'
                                                      : 'Supprimer cette répétition'
                                                  }
                                                >
                                                  {confirmDeleteRehearsalId === rep.id ? (
                                                    <Check className="w-3 h-3" />
                                                  ) : (
                                                    <Trash2 className="w-3 h-3" />
                                                  )}
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {isAddingRehearsalInline && canManagePlanning && (
                                  <form
                                    onSubmit={handleCreateLinkedRehearsal}
                                    className="pt-3 border-t border-slate-200/80 dark:border-[#222226] space-y-2.5"
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                          Date *
                                        </label>
                                        <DarkDateInput value={inlineRehDate} onChange={setInlineRehDate} />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                          Horaire
                                        </label>
                                        <PlanningTimeSelect
                                          value={inlineRehTime}
                                          onChange={setInlineRehTime}
                                          ariaLabel="Horaire de répétition"
                                          className="w-full bg-[#F4F6F9] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                                        />
                                      </div>
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-medium text-slate-500 dark:text-gray-400 mb-0.5">
                                        Lieu
                                      </label>
                                      <PlanningLocationSelector
                                        compact
                                        locationName={inlineRehLocation}
                                        locationAddress={inlineRehLocationAddress}
                                        locations={planningLocations}
                                        onChange={(next) => {
                                          setInlineRehLocation(next.name);
                                          setInlineRehLocationAddress(next.address);
                                          if (next.location?.defaultRehearsalTime) {
                                            setInlineRehTime(normalizePlanningTimeFromEight(next.location.defaultRehearsalTime));
                                          }
                                        }}
                                        canManageLocations={canManagePlanning}
                                        onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                                      />
                                    </div>
                                    <input
                                      type="text"
                                      value={inlineRehNotes}
                                      onChange={(e) => setInlineRehNotes(e.target.value)}
                                      placeholder="Consignes (optionnel)"
                                      maxLength={500}
                                      className="w-full bg-[#F4F6F9] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setIsAddingRehearsalInline(false)}
                                        className="px-2.5 py-1 rounded text-[11px] text-slate-600 dark:text-gray-400 cursor-pointer"
                                      >
                                        Annuler
                                      </button>
                                      <button
                                        type="submit"
                                        disabled={!isValidIsoDate(inlineRehDate)}
                                        className="px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-50 cursor-pointer"
                                      >
                                        Créer la répétition
                                      </button>
                                    </div>
                                  </form>
                                )}
                                </div>
                              </div>
                            )}

                            {/* 3 Pôles Open Sections inside Drawer */}
                            {PLANNING_POLE_ORDER.map(pole => {
                              const meta = poleMetaMap[pole];
                              const PoleIcon = POLE_ICONS[pole];
                              const poleSlots = activeTarget.slots.filter(s => s.pole === pole);
                              const isAddingHere = addingPole === pole;
                              const shortHeading =
                                pole === 'musique' ? 'Musiciens' : pole === 'chant' ? 'Vocaliste' : 'Régie';

                              return (
                                <div key={pole} className="py-5 last:pb-2 space-y-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <PoleIcon className={`w-4 h-4 ${meta.accentText}`} />
                                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                        {shortHeading}
                                      </h3>
                                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-gray-500">
                                        {poleSlots.length}
                                      </span>
                                    </div>

                                    {canEditActiveTarget && !isAddingHere && (
                                      <button
                                        type="button"
                                        onClick={() => openInlineAddForPole(pole)}
                                        className="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                        aria-label={`Ajouter en ${shortHeading}`}
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Ajouter</span>
                                      </button>
                                    )}
                                  </div>

                                  {isAddingHere && canEditActiveTarget && (() => {
                                    const isMemberStepActive =
                                      !slotExternalMode &&
                                      (selectedSlotInstrument.trim().length > 0 || showAllMembersForInstrument);

                                    return (
                                      <form
                                        onSubmit={handleConfirmAddSlot}
                                        className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-[#17171B] space-y-2.5"
                                      >
                                        {slotExternalMode ? (
                                          <>
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                                                Invité externe
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => setSlotExternalMode(false)}
                                                className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                                              >
                                                Membre
                                              </button>
                                            </div>
                                            <div className="space-y-2">
                                              <input
                                                type="text"
                                                value={slotCustomName}
                                                onChange={(e) => setSlotCustomName(e.target.value)}
                                                placeholder="Nom complet..."
                                                maxLength={120}
                                                required
                                                className="w-full bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#2C2C34] rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                              />
                                              <input
                                                type="text"
                                                value={slotRoleLabel}
                                                onChange={(e) => setSlotRoleLabel(e.target.value)}
                                                placeholder="Poste / Instrument"
                                                maxLength={80}
                                                className="w-full bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#2C2C34] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                                              />
                                            </div>
                                            <div className="flex items-center justify-end gap-2 pt-0.5">
                                              <button
                                                type="button"
                                                onClick={() => setAddingPole(null)}
                                                className="px-2.5 py-1.5 rounded-md text-xs text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                              >
                                                Annuler
                                              </button>
                                              <button
                                                type="submit"
                                                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                                              >
                                                Valider
                                              </button>
                                            </div>
                                          </>
                                        ) : (
                                          <div className="overflow-hidden">
                                            {assignedTeamsForActiveTarget.length > 0 && (
                                              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 dark:border-[#23232B] flex-wrap">
                                                <span className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                                                  {assignedTeamsForActiveTarget.length > 1 ? 'Équipes : ' : 'Équipe : '}
                                                  <strong className="font-semibold text-slate-900 dark:text-white">
                                                    {assignedTeamLabelForActiveTarget}
                                                  </strong>
                                                </span>
                                                <div
                                                  role="group"
                                                  aria-label="Filtrer par équipe"
                                                  className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/75 dark:bg-[#1E1E24]"
                                                >
                                                  <button
                                                    type="button"
                                                    onClick={() => setShowOtherTeamsMembers(false)}
                                                    aria-pressed={!showOtherTeamsMembers}
                                                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                                      !showOtherTeamsMembers
                                                        ? 'bg-blue-600 text-white shadow-xs'
                                                        : 'text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                                                    }`}
                                                  >
                                                    {assignedTeamsForActiveTarget.length > 1 ? 'Équipes assignées' : 'Équipe assignée'} ({assignedTeamMembersForDetailDate.length})
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setShowOtherTeamsMembers(true)}
                                                    aria-pressed={showOtherTeamsMembers}
                                                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                                      showOtherTeamsMembers
                                                        ? 'bg-blue-600 text-white shadow-xs'
                                                        : 'text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                                                    }`}
                                                  >
                                                    Toutes les équipes ({sortedMembersForDetailDate.length})
                                                  </button>
                                                </div>
                                              </div>
                                            )}
                                            <AnimatePresence mode="wait" initial={false}>
                                              {!isMemberStepActive ? (
                                                <motion.div
                                                  key="step-instruments"
                                                  initial={{ opacity: 0, x: -20 }}
                                                  animate={{ opacity: 1, x: 0 }}
                                                  exit={{ opacity: 0, x: -20 }}
                                                  transition={{ duration: 0.15, ease: STAGE_EASE }}
                                                  className="space-y-2.5"
                                                >
                                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                                                      {pole === 'musique'
                                                        ? 'Choisir un instrument'
                                                        : pole === 'chant'
                                                          ? 'Choisir une voix'
                                                          : 'Choisir un poste'}
                                                    </span>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                      {pole === 'regie' && canEditRegieCatalog && (
                                                        <button
                                                          type="button"
                                                          onClick={() => setIsRegieSkillsModalOpen(true)}
                                                          title="Personnaliser la liste des postes Régie"
                                                          aria-label="Personnaliser la liste des postes Régie"
                                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-500/40 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                                        >
                                                          <Sliders className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                                                          <span>Gérer</span>
                                                        </button>
                                                      )}
                                                      <button
                                                        type="button"
                                                        onClick={() => setSlotExternalMode(true)}
                                                        className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1E1E24] border border-slate-200 dark:border-[#2E2E36] text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                                                      >
                                                        Invité
                                                      </button>
                                                    </div>
                                                  </div>

                                                  <div className="space-y-2">
                                                    <div
                                                      role="listbox"
                                                      aria-label={`Choix ${shortHeading}`}
                                                      className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5"
                                                    >
                                                      {visibleSkillChoices.map((choice) => {
                                                        const hasAvailable = choice.availableCount > 0;
                                                        return (
                                                          <button
                                                            key={choice.label}
                                                            type="button"
                                                            role="option"
                                                            aria-selected={false}
                                                            onClick={() => handleSelectSlotInstrument(choice.label)}
                                                            className="min-h-[50px] px-2.5 py-2 rounded-lg text-left flex flex-col justify-between gap-1 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 bg-white dark:bg-[#1E1E24] hover:bg-blue-50/70 dark:hover:bg-[#25252E]"
                                                          >
                                                            <span className="flex items-center justify-between gap-1.5 w-full min-w-0">
                                                              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                                                {choice.label}
                                                              </span>
                                                              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-gray-600 shrink-0" />
                                                            </span>
                                                            <span className="flex items-baseline gap-1 tabular-nums">
                                                              <span
                                                                className={
                                                                  hasAvailable
                                                                    ? 'text-xs font-bold text-emerald-700 dark:text-emerald-400'
                                                                    : 'text-[11px] font-medium text-slate-400 dark:text-gray-500'
                                                                }
                                                              >
                                                                {choice.availableCount}
                                                              </span>
                                                              <span
                                                                className={
                                                                  hasAvailable
                                                                    ? 'text-[11px] font-medium text-emerald-700/90 dark:text-emerald-400/90'
                                                                    : 'text-[11px] text-slate-400 dark:text-gray-500'
                                                                }
                                                              >
                                                                dispo
                                                              </span>
                                                            </span>
                                                          </button>
                                                        );
                                                      })}

                                                      {visibleSkillChoices.length === 0 && (
                                                        <div className="col-span-2 px-3 py-4 text-center text-xs text-slate-500 dark:text-gray-400">
                                                          {pole === 'musique'
                                                            ? 'Aucun instrument disponible.'
                                                            : pole === 'chant'
                                                              ? 'Aucune voix disponible.'
                                                              : 'Aucun poste Régie disponible.'}
                                                        </div>
                                                      )}
                                                    </div>

                                                    <div className="pt-1.5 border-t border-slate-200/80 dark:border-[#23232B] flex items-center justify-between gap-2 flex-wrap">
                                                      {(pole === 'musique' || pole === 'chant') &&
                                                        slotSkillChoiceGroups.extraChoices.length > 0 ? (
                                                        <button
                                                          type="button"
                                                          onClick={() => setShowExtraInstrumentChoices(v => !v)}
                                                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                                                        >
                                                          {pole === 'chant'
                                                            ? showExtraInstrumentChoices
                                                              ? 'Masquer les tessitures'
                                                              : `Tessitures (${slotSkillChoiceGroups.extraChoices.length})`
                                                            : showExtraInstrumentChoices
                                                              ? 'Masquer les autres instruments'
                                                              : `Autres instruments (${slotSkillChoiceGroups.extraChoices.length})`}
                                                        </button>
                                                      ) : (
                                                        <span />
                                                      )}
                                                      <button
                                                        type="button"
                                                        onClick={handleShowAllMembersWithoutSkill}
                                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer tabular-nums"
                                                      >
                                                        {assignedTeamsForActiveTarget.length > 0 && !showOtherTeamsMembers
                                                          ? `Voir ${assignedTeamsForActiveTarget.length > 1 ? 'les équipes' : 'l’équipe'} (${filteredMembersForSlotAdd.length})`
                                                          : `Voir toute l’équipe (${filteredMembersForSlotAdd.length})`}
                                                      </button>
                                                    </div>
                                                  </div>

                                                  <div className="flex items-center justify-end pt-0.5">
                                                    <button
                                                      type="button"
                                                      onClick={() => setAddingPole(null)}
                                                      className="px-2.5 py-1 rounded-md text-xs text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                    >
                                                      Annuler
                                                    </button>
                                                  </div>
                                                </motion.div>
                                              ) : (
                                                <motion.div
                                                  key="step-members"
                                                  initial={{ opacity: 0, x: 20 }}
                                                  animate={{ opacity: 1, x: 0 }}
                                                  exit={{ opacity: 0, x: 20 }}
                                                  transition={{ duration: 0.15, ease: STAGE_EASE }}
                                                  className="space-y-2.5"
                                                >
                                                  {/* Step 2 Header: Back Button + Instrument Title + Voir tous */}
                                                  <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                      <button
                                                        type="button"
                                                        onClick={handleBackToInstrumentStep}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#222228] hover:bg-slate-100 dark:hover:bg-[#2A2A32] text-[11px] font-semibold text-slate-700 dark:text-gray-200 shrink-0 cursor-pointer"
                                                      >
                                                        <ChevronLeft className="w-3.5 h-3.5" />
                                                        <span>Retour</span>
                                                      </button>
                                                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                        {selectedSlotInstrument ||
                                                          (assignedTeamsForActiveTarget.length > 0 && !showOtherTeamsMembers
                                                            ? assignedTeamLabelForActiveTarget
                                                            : 'Toutes les équipes')}
                                                      </span>
                                                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                                        · {selectedSkillAvailableCount} dispo
                                                      </span>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => setShowAllMembersForInstrument(v => !v)}
                                                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                                        showAllMembersForInstrument
                                                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                                          : 'bg-white dark:bg-[#222228] text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#2A2A32]'
                                                      }`}
                                                    >
                                                      {showAllMembersForInstrument
                                                        ? 'Dispo + profil'
                                                        : `Voir tous (${filteredMembersForSlotAdd.length})`}
                                                    </button>
                                                  </div>

                                                  {/* Streamlined 1-Click Member List */}
                                                  <div
                                                    role="listbox"
                                                    aria-label="Choix des membres"
                                                    className="rounded-lg bg-white dark:bg-[#111112] overflow-hidden"
                                                  >
                                                    {visibleMembersForSlotAdd.length === 0 ? (
                                                      <div className="px-3 py-5 text-center space-y-2.5">
                                                        <p className="text-xs text-slate-500 dark:text-gray-400">
                                                          {filteredMembersForSlotAdd.length === 0
                                                            ? assignedTeamsForActiveTarget.length > 0 && !showOtherTeamsMembers
                                                              ? `Aucun membre dans « ${assignedTeamLabelForActiveTarget} ».`
                                                              : 'Aucun membre dans ce groupe.'
                                                            : selectedSlotInstrument
                                                              ? assignedTeamsForActiveTarget.length > 0 && !showOtherTeamsMembers
                                                                ? `Aucun membre disponible dans « ${assignedTeamLabelForActiveTarget} » pour « ${selectedSlotInstrument} ».`
                                                                : `Aucun membre disponible pour « ${selectedSlotInstrument} ».`
                                                              : 'Aucun membre disponible.'}
                                                        </p>
                                                        <div className="flex items-center justify-center gap-2 flex-wrap">
                                                          {!showAllMembersForInstrument && filteredMembersForSlotAdd.length > 0 && (
                                                            <button
                                                              type="button"
                                                              onClick={() => setShowAllMembersForInstrument(true)}
                                                              className="px-3 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C24] text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-slate-200 dark:hover:bg-[#25252F] cursor-pointer"
                                                            >
                                                              Voir tous ({filteredMembersForSlotAdd.length})
                                                            </button>
                                                          )}
                                                          {assignedTeamsForActiveTarget.length > 0 && !showOtherTeamsMembers && (
                                                            <button
                                                              type="button"
                                                              onClick={() => setShowOtherTeamsMembers(true)}
                                                              className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer tabular-nums"
                                                            >
                                                              Voir les autres équipes ({sortedMembersForDetailDate.length})
                                                            </button>
                                                          )}
                                                        </div>
                                                      </div>
                                                    ) : (
                                                      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1D1D23]">
                                                        {visibleMembersForSlotAdd.map(({ user, availability }) => {
                                                          const availMeta = availability
                                                            ? AVAILABILITY_STATUS_META[availability.status]
                                                            : null;
                                                          const isAbsent = availability?.status === 'unavailable';
                                                          const canMarkAbsent =
                                                            activeTarget.hasValidDate &&
                                                            (canManagePlanning || Boolean(currentUser?.uid && user.uid === currentUser.uid));
                                                          const assignedRoles = assignedRolesByUidForActiveTarget.get(user.uid) || [];
                                                          const isAlreadyAssigned = assignedRoles.length > 0;

                                                          return (
                                                            <div
                                                              key={user.uid}
                                                              role="option"
                                                              aria-selected={false}
                                                              className={`flex items-center gap-1.5 ${
                                                                isAbsent ? 'bg-slate-100/75 dark:bg-zinc-900/60' : ''
                                                              }`}
                                                            >
                                                              <button
                                                                type="button"
                                                                onClick={() => void handleQuickAssignSlotMember(user)}
                                                                className="flex-1 min-w-0 px-2.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-blue-50/70 dark:hover:bg-blue-950/25 transition-colors duration-150 cursor-pointer group focus-visible:outline-none focus-visible:bg-blue-50/80 dark:focus-visible:bg-blue-950/35"
                                                              >
                                                                <UserAvatar
                                                                  displayName={formatMemberDisplayName(user, user.email || 'Membre')}
                                                                  sizeClass="w-7 h-7 text-[10px]"
                                                                  iconClass="w-3.5 h-3.5"
                                                                />
                                                                <span className="min-w-0 flex-1 flex items-center gap-1.5">
                                                                  <span
                                                                    className={`text-xs font-semibold truncate ${
                                                                      isAbsent
                                                                        ? 'text-slate-500 dark:text-zinc-400'
                                                                        : 'text-slate-900 dark:text-white'
                                                                    }`}
                                                                  >
                                                                    {formatMemberDisplayName(user, user.email || 'Membre')}
                                                                  </span>
                                                                  {pole === 'chant' && user.vocalProfile?.voiceType && (
                                                                    <span className="text-[10px] font-medium text-purple-600 dark:text-purple-400 shrink-0 truncate max-w-[96px]">
                                                                      · {user.vocalProfile.voiceType}
                                                                    </span>
                                                                  )}
                                                                  {isAlreadyAssigned && (
                                                                    <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400 shrink-0 truncate max-w-[110px]">
                                                                      · Déjà assigné
                                                                    </span>
                                                                  )}
                                                                  {!isAlreadyAssigned && (otherEventsByUidForActiveDate.get(user.uid)?.length || 0) > 0 && (
                                                                    <span
                                                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-semibold text-amber-800 dark:text-amber-300 shrink-0 truncate max-w-[140px]"
                                                                      title={`Déjà planifié sur : ${(otherEventsByUidForActiveDate.get(user.uid) || []).join(', ')}`}
                                                                    >
                                                                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                                                      <span className="truncate">
                                                                        Aussi sur {otherEventsByUidForActiveDate.get(user.uid)![0]}
                                                                      </span>
                                                                    </span>
                                                                  )}
                                                                </span>
                                                                <span className="shrink-0 flex items-center gap-1.5">
                                                                  {isAbsent ? (
                                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                                                                      <Ban className="w-2.5 h-2.5" />
                                                                      <span>Absent</span>
                                                                    </span>
                                                                  ) : (
                                                                    <span
                                                                      className={`text-[11px] font-semibold tabular-nums ${
                                                                        availMeta
                                                                          ? availMeta.textClass
                                                                          : 'text-slate-400 dark:text-gray-500'
                                                                      }`}
                                                                    >
                                                                      {availMeta ? availMeta.shortLabel : '—'}
                                                                    </span>
                                                                  )}
                                                                  <Plus className="w-3.5 h-3.5 text-slate-300 dark:text-gray-600 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                                                                </span>
                                                              </button>

                                                              {canMarkAbsent && (
                                                                <button
                                                                  type="button"
                                                                  onClick={() =>
                                                                    void handleToggleMemberAvailabilityStatus(user, 'unavailable', availability)
                                                                  }
                                                                  aria-pressed={isAbsent}
                                                                  title={isAbsent ? 'Retirer le statut Absent' : 'Marquer comme absent'}
                                                                  className={`mr-2 px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                                                                    isAbsent
                                                                      ? 'bg-slate-600 dark:bg-zinc-600 text-white border-slate-500 dark:border-zinc-500 hover:bg-slate-500'
                                                                      : 'bg-white dark:bg-[#1B1B22] border-slate-200 dark:border-[#2E2E38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                                                  }`}
                                                                >
                                                                  <Ban className="w-3 h-3" />
                                                                  <span>Absent</span>
                                                                </button>
                                                              )}
                                                            </div>
                                                          );
                                                        })}
                                                      </div>
                                                    )}
                                                  </div>

                                                  <div className="flex items-center justify-end">
                                                    <button
                                                      type="button"
                                                      onClick={() => setAddingPole(null)}
                                                      className="px-2.5 py-1 rounded-md text-xs text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                    >
                                                      Annuler
                                                    </button>
                                                  </div>
                                                </motion.div>
                                              )}
                                            </AnimatePresence>
                                          </div>
                                        )}
                                      </form>
                                    );
                                  })()}

                                  {poleSlots.length === 0 ? (
                                    <div className="text-xs text-slate-400 dark:text-gray-500 py-0.5">
                                      Aucun membre assigné
                                    </div>
                                  ) : (
                                    <div className="divide-y divide-slate-100 dark:divide-[#1D1D23]">
                                      {poleSlots.map(slot => {
                                        const avail = slot.uid ? availByUidForDetailDate.get(slot.uid) : undefined;
                                        const availMeta = avail ? AVAILABILITY_STATUS_META[avail.status] : null;
                                        const isUnavailable = avail?.status === 'unavailable';
                                        const doubleBookedTitles = slot.uid
                                          ? planningConflicts.byTargetId.get(activeTarget.id)?.doubleBookedByUid.get(slot.uid) || []
                                          : [];
                                        const isDoubleBooked = doubleBookedTitles.length > 0;
                                        const isMe = Boolean(slot.uid && currentUser?.uid && slot.uid === currentUser.uid);

                                        return (
                                          <div
                                            key={slot.id}
                                            className={`py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2 ${
                                              isUnavailable
                                                ? 'bg-rose-50/70 dark:bg-rose-950/20 -mx-2 px-2 rounded-md'
                                                : isDoubleBooked
                                                ? 'bg-amber-50/75 dark:bg-amber-950/20 -mx-2 px-2 rounded-md'
                                                : ''
                                            }`}
                                          >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                              <UserAvatar
                                                displayName={resolveMemberDisplayNameByUid(
                                                  slot.uid,
                                                  usersByUid,
                                                  slot.memberName,
                                                  slot.memberName
                                                )}
                                                sizeClass="w-7 h-7 text-[10px]"
                                                iconClass="w-3.5 h-3.5"
                                              />
                                              <div className="min-w-0">
                                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                                  {resolveMemberDisplayNameByUid(
                                                    slot.uid,
                                                    usersByUid,
                                                    slot.memberName,
                                                    slot.memberName
                                                  )}
                                                  {isMe && (
                                                    <span className="ml-1 font-semibold text-blue-600 dark:text-blue-400">
                                                      (Moi)
                                                    </span>
                                                  )}
                                                </div>

                                                {editingSlotId === slot.id ? (
                                                  <div className="flex items-center gap-1 mt-0.5">
                                                    <input
                                                      type="text"
                                                      value={editingSlotRole}
                                                      onChange={(e) => setEditingSlotRole(e.target.value)}
                                                      onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                          e.preventDefault();
                                                          handleSaveSlotRole(slot.id);
                                                        } else if (e.key === 'Escape') {
                                                          setEditingSlotId(null);
                                                        }
                                                      }}
                                                      maxLength={80}
                                                      autoFocus
                                                      className="w-32 bg-white dark:bg-[#111112] border border-blue-500 rounded px-1.5 py-0.5 text-[11px] text-slate-900 dark:text-white focus:outline-none"
                                                    />
                                                    <button
                                                      type="button"
                                                      onClick={() => handleSaveSlotRole(slot.id)}
                                                      className="text-emerald-600 dark:text-emerald-400 cursor-pointer"
                                                    >
                                                      <Check className="w-3.5 h-3.5" />
                                                    </button>
                                                  </div>
                                                ) : (
                                                  <div className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5 flex-wrap">
                                                    <span className="truncate">{slot.roleLabel}</span>
                                                    {activeTarget.hasValidDate && isUnavailable && (
                                                      <>
                                                        <span aria-hidden="true">·</span>
                                                        <span className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-400 font-semibold">
                                                          <AlertTriangle className="w-3 h-3" />
                                                          Absent
                                                        </span>
                                                      </>
                                                    )}
                                                    {activeTarget.hasValidDate && !isUnavailable && availMeta && (
                                                      <>
                                                        <span aria-hidden="true">·</span>
                                                        <span className={`font-medium ${availMeta.textClass}`}>
                                                          {availMeta.shortLabel}
                                                        </span>
                                                      </>
                                                    )}
                                                    {activeTarget.hasValidDate && isDoubleBooked && (
                                                      <span
                                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                                                        title={`Déjà planifié le même jour sur : ${doubleBookedTitles.join(', ')}`}
                                                      >
                                                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                                        <span className="truncate max-w-[140px]">
                                                          Conflit · {doubleBookedTitles.join(', ')}
                                                        </span>
                                                      </span>
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                            </div>

                                            {canEditActiveTarget && (
                                              <div className="flex items-center gap-0.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingSlotId(slot.id);
                                                    setEditingSlotRole(slot.roleLabel);
                                                  }}
                                                  className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                  title="Modifier le poste"
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleRemoveSlot(slot.id)}
                                                  className="p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                                  title="Retirer"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div
                          role="tabpanel"
                          aria-labelledby="planning-drawer-tab-deroule"
                          hidden={drawerTab !== 'deroule'}
                        >
                          <PlanningDerouleSetlistsEditor
                            entries={activeTargetDerouleEntries}
                            canEdit={canEditActiveTarget}
                            canEditSetlists={canEditActiveSetlist}
                            canAccessStage={canAccessStage}
                            readOnly={isReadOnlyRehearsal}
                            resetKey={activeTarget.id}
                            focusedSetlistId={focusedDerouleSetlistId}
                            onClearFocusedSetlist={() => setFocusedDerouleSetlistId(null)}
                            setlists={setlists}
                            songsById={songsById}
                            onChange={(nextEntries) => void handleSaveDerouleForActiveTarget(nextEntries)}
                            onCreateSetlist={
                              canEditActiveTarget && canEditActiveSetlist
                                ? () => {
                                    setCreateSetlistTargetId(activeTarget.id);
                                    setNewSetDate(activeTarget.hasValidDate ? activeTarget.date : selectedDate);
                                    setNewSetName(activeTarget.title || '');
                                    setNewSetNotes('');
                                    setIsCreateSetlistOpen(true);
                                  }
                                : undefined
                            }
                            onLinkSetlist={
                              canEditActiveTarget && setlists.length > 0
                                ? () => {
                                    setLinkSetlistSearch('');
                                    setIsLinkExistingSetlistOpen(true);
                                  }
                                : undefined
                            }
                            onLaunchLive={handleLaunchLive}
                            onOpenAddSongs={
                              canEditActiveSetlist
                                ? (targetSt) => {
                                    setAddSongTargetSetlistId(targetSt.id);
                                  }
                                : undefined
                            }
                            onOpenShareSetlist={(st) => setPdfModalSetlist(st)}
                            onEditSetlist={canEditActiveSetlist ? handleOpenEditSetlistModal : undefined}
                            onDuplicateSetlist={canEditActiveSetlist ? handleDuplicateSetlist : undefined}
                            onDeleteSetlist={canEditActiveSetlist ? handleDeleteSetlistFromDeroule : undefined}
                          />
                        </div>
                      </>
                      );
                    })()}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
  );
};
