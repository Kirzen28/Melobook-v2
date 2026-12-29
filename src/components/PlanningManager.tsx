import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Bell, Calendar, Check, ChevronDown, Copy, Edit3, HelpCircle, MessageCircle, Trash2, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AccessPermission, PlanningAssignment, PlanningAvailability, PlanningAvailabilityStatus, PlanningMoment, PlanningPole, PlanningRecurrenceFrequency, PlanningSlot, PlanningTeam, PlanningTeamMember, Setlist, Song, UserProfile } from '../types';
import { AVAILABILITY_STATUS_META, DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS, PlanningRecurrenceDurationPreset, appendSetlistToDerouleMoments, buildAssignedRolesByUid, buildDefaultPlanningEventTitle, buildDerouleSetlistEntry, buildLinkedRehearsalSyncPatch, buildPlanningPoleMetaMap, computeRecurrenceEndDate, countAvailableMembers, countAvailableMembersForSkill, extractPoleSkillOptions, extractPoleTessituraOptions, filterMembersForChosenSkill, findLegacyRehearsalsToMigrate, findLinkedRehearsalAssignments, findPlanningLocationByName, findSeriesTargetsToAffect, formatLinkedRehearsalTitle, formatPlanningDateFr, generateRecurringDates, getAssignmentForSetlist, getNextAvailabilityStatus, getTodayIsoDate, groupRehearsalsByDate, isSkillLabelMatch, isValidIsoDate, mergeTeamMembersIntoSlots, normalizePlanningEventType, normalizePlanningTimeFromEight, resolveAssignmentTeams, resolveDerouleSetlistEntries, resolveLocationRehearsalDefaults, resolveMembersForTeamScope, resolvePlanningLocationAddress, resolvePrimarySetlistFromDeroule, resolveTeamDefaultLocationPatch, sanitizeDerouleSetlistMoments, sortMembersByAvailability, suggestRoleLabelForMemberInPole } from '../utils/planningUtils';
import { isStandardTessitura } from '../utils/vocalRangeUtils';
import { isSetlistSeparatorId } from '../utils/setlistUtils';
import {
  PlanningExportPeriodMode,
  PlanningExportScope,
  filterPlanningTargetsForExport,
  generatePlanningCsv,
  generatePlanningPdf
} from '../utils/planningExport';
import { PlanningEventTypesModal, PlanningLocationsModal } from './PlanningLogisticsControls';
import { MemberSkillsModal } from './MemberSkillsModal';
import { AppMultiSelectGroup, AppMultiSelectOption } from './AppMultiSelect';
import { AvailabilityRequestModal } from './AvailabilityRequestModal';
import { isMemberTargetedByAvailabilityRequest } from '../utils/dashboardUtils';
import { buildWhatsAppHref } from '../utils/memberPhoneUtils';
import { buildPlanningConflicts } from '../utils/planningConflicts';
import {
  compareMembersByFirstName,
  formatMemberDisplayName,
  resolveMemberDisplayNameByUid
} from '../utils/memberNameUtils';
import {
  ACCESS_DEFINITIONS,
  ACCESS_ORDER,
  formatAccessSummary,
  resolveMemberAccesses
} from '../utils/accessUtils';
import { includesAllTokensIgnoreAccents } from '../utils/songSearchUtils';
import { MEMBER_GROUP_COLORS, buildPlanningTeamsByUid, countActiveMembersInTeam, matchesAnyAccessFilter, matchesAnySkillFilter, matchesAnyTeamFilter, normalizeMemberGroupColor } from '../utils/memberGroupsUtils';
import {
  readScopedStoragePref,
  resolvePlanningScopePref,
  resolvePlanningSubTabPref,
  writeScopedStoragePref,
} from '../utils/viewPrefsUtils';
import { CalendarScope, MONTH_NAMES_FR, PlanningSubTab, PlanningTarget, formatIsoYmd } from './planning/planningManagerShared';
import { PlanningCalendarSection } from './planning/PlanningCalendarSection';
import { PlanningAvailabilityMatrix } from './planning/PlanningAvailabilityMatrix';
import { PlanningDayDetailDrawer } from './planning/PlanningDayDetailDrawer';
import { PlanningEventModals } from './planning/PlanningEventModals';
import { PlanningSeriesAndExportModals } from './planning/PlanningSeriesAndExportModals';

export const PlanningManager: React.FC = () => {
  const {
    currentUser,
    isSuperAdmin,
    isGuest,
    currentGroup,
    allUsers,
    memberSkillsConfig,
    planningEventTypesConfig,
    savePlanningEventTypesConfig,
    resetPlanningEventTypesConfig,
    songs,
    setlists,
    selectedSetlist,
    planningTeams,
    planningLocations,
    planningAvailabilities,
    planningAssignments,
    availabilityRequests,
    deleteAvailabilityRequest,
    selectedPlanningTargetId,
    setSelectedPlanningTargetId,
    canManagePlanning,
    canManageSetlists,
    canManageGroups,
    canAccessStage,
    setSelectedSetlist,
    setSelectedSong,
    setActiveSetlistIndex,
    isLiveSetlistOpen,
    setIsLiveSetlistOpen,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    createPlanningTeam,
    createPlanningLocation,
    updatePlanningLocation,
    deletePlanningLocation,
    setPlanningAvailability,
    deletePlanningAvailability,
    savePlanningAssignment,
    deletePlanningAssignment,
    linkSetlistToAssignment,
    unlinkSetlistFromAssignment,
    showNotification
  } = useApp();

  const poleMetaMap = useMemo(
    () => buildPlanningPoleMetaMap(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );
  const canEditRegieCatalog = Boolean(
    currentGroup && (isSuperAdmin || canManageGroups || currentGroup.ownerId === currentUser?.uid)
  );
  const [isRegieSkillsModalOpen, setIsRegieSkillsModalOpen] = useState(false);

  const todayIso = getTodayIsoDate();
  const [todayY, todayM] = useMemo(() => {
    const parts = todayIso.split('-').map(Number);
    return [parts[0], parts[1] - 1];
  }, [todayIso]);

  const canFilterMyServices = Boolean(currentUser && !isGuest);
  const prefUid = !isGuest ? currentUser?.uid || null : null;
  const [subTab, setSubTab] = useState<PlanningSubTab>(() =>
    resolvePlanningSubTabPref(readScopedStoragePref('melobook_planning_subtab', prefUid), canManagePlanning)
  );
  const [calendarScope, setCalendarScope] = useState<CalendarScope>(() =>
    canFilterMyServices
      ? resolvePlanningScopePref(readScopedStoragePref('melobook_planning_scope', prefUid))
      : 'all'
  );
  const effectiveCalendarScope: CalendarScope = canFilterMyServices ? calendarScope : 'all';
  const loadedPrefsScopeRef = useRef<string>(
    `${prefUid || 'guest'}:${canManagePlanning ? '1' : '0'}:${canFilterMyServices ? '1' : '0'}`
  );
  useEffect(() => {
    const scope = `${prefUid || 'guest'}:${canManagePlanning ? '1' : '0'}:${canFilterMyServices ? '1' : '0'}`;
    if (loadedPrefsScopeRef.current !== scope) {
      loadedPrefsScopeRef.current = scope;
      setSubTab(resolvePlanningSubTabPref(readScopedStoragePref('melobook_planning_subtab', prefUid), canManagePlanning));
      setCalendarScope(
        canFilterMyServices
          ? resolvePlanningScopePref(readScopedStoragePref('melobook_planning_scope', prefUid))
          : 'all'
      );
      return;
    }
    if (canManagePlanning) {
      writeScopedStoragePref('melobook_planning_subtab', prefUid, subTab);
    }
    if (canFilterMyServices) {
      writeScopedStoragePref('melobook_planning_scope', prefUid, calendarScope);
    }
  }, [prefUid, canManagePlanning, canFilterMyServices, subTab, calendarScope]);

  const [calYear, setCalYear] = useState<number>(todayY);
  const [calMonth, setCalMonth] = useState<number>(todayM);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [isDayDrawerOpen, setIsDayDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'team' | 'deroule'>('team');
  const [addSongTargetSetlistId, setAddSongTargetSetlistId] = useState<string | null>(null);
  const [focusedDerouleSetlistId, setFocusedDerouleSetlistId] = useState<string | null>(null);
  const [pdfModalSetlist, setPdfModalSetlist] = useState<Setlist | null>(null);

  // Create / Edit setlist modals
  const [isCreateSetlistOpen, setIsCreateSetlistOpen] = useState(false);
  const [newSetName, setNewSetName] = useState('');
  const [newSetDate, setNewSetDate] = useState(todayIso);
  const [newSetNotes, setNewSetNotes] = useState('');
  const [editingSetlist, setEditingSetlist] = useState<Setlist | null>(null);
  const [editSetName, setEditSetName] = useState('');
  const [editSetDate, setEditSetDate] = useState('');
  const [editSetNotes, setEditSetNotes] = useState('');
  const [createSetlistTargetId, setCreateSetlistTargetId] = useState<string | null>(null);
  const [isLinkExistingSetlistOpen, setIsLinkExistingSetlistOpen] = useState(false);
  const [linkSetlistSearch, setLinkSetlistSearch] = useState('');
  const drawerTeamTabRef = useRef<HTMLButtonElement>(null);
  const drawerDerouleTabRef = useRef<HTMLButtonElement>(null);
  const [isDrawerMenuOpen, setIsDrawerMenuOpen] = useState(false);
  const drawerMenuRef = useRef<HTMLDivElement>(null);
  const [isEventSwitcherOpen, setIsEventSwitcherOpen] = useState(false);
  const eventSwitcherRef = useRef<HTMLDivElement>(null);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(todayY);
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const [isCalendarMenuOpen, setIsCalendarMenuOpen] = useState(false);
  const calendarMenuRef = useRef<HTMLDivElement>(null);
  const [eventPickerDate, setEventPickerDate] = useState<string | null>(null);

  // Logistics & title editing
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [detailEventCategory, setDetailEventCategory] = useState('');
  const [detailTitle, setDetailTitle] = useState('');
  const [detailCallTime, setDetailCallTime] = useState('');
  const [detailServiceTime, setDetailServiceTime] = useState('');
  const [detailLocation, setDetailLocation] = useState('');
  const [detailLocationAddress, setDetailLocationAddress] = useState('');
  const [detailNotes, setDetailNotes] = useState('');

  // Linked multi-rehearsal inline management inside Louange drawer
  const [isAddingRehearsalInline, setIsAddingRehearsalInline] = useState(false);
  const [inlineRehDate, setInlineRehDate] = useState(todayIso);
  const [inlineRehTime, setInlineRehTime] = useState('19:30');
  const [inlineRehLocation, setInlineRehLocation] = useState('');
  const [inlineRehLocationAddress, setInlineRehLocationAddress] = useState('');
  const [inlineRehNotes, setInlineRehNotes] = useState('');
  const [editingRehearsalId, setEditingRehearsalId] = useState<string | null>(null);
  const [editRehDate, setEditRehDate] = useState('');
  const [editRehTime, setEditRehTime] = useState('');
  const [editRehLocation, setEditRehLocation] = useState('');
  const [editRehLocationAddress, setEditRehLocationAddress] = useState('');
  const [editRehNotes, setEditRehNotes] = useState('');
  const [confirmDeleteRehearsalId, setConfirmDeleteRehearsalId] = useState<string | null>(null);

  // Locations library & Event Types quick-manage modals
  const [isLocationsModalOpen, setIsLocationsModalOpen] = useState(false);
  const [isEventTypesModalOpen, setIsEventTypesModalOpen] = useState(false);

  // Inline slot add per pôle
  const [addingPole, setAddingPole] = useState<PlanningPole | null>(null);
  const [slotCustomName, setSlotCustomName] = useState<string>('');
  const [slotRoleLabel, setSlotRoleLabel] = useState<string>('');
  const [slotExternalMode, setSlotExternalMode] = useState<boolean>(false);
  const [selectedSlotInstrument, setSelectedSlotInstrument] = useState<string>('');
  const [showAllMembersForInstrument, setShowAllMembersForInstrument] = useState<boolean>(false);
  const [showExtraInstrumentChoices, setShowExtraInstrumentChoices] = useState<boolean>(false);
  const [showOtherTeamsMembers, setShowOtherTeamsMembers] = useState<boolean>(false);

  // Inline slot role edit
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editingSlotRole, setEditingSlotRole] = useState<string>('');

  // Apply / Save team modals
  const [applyTeamId, setApplyTeamId] = useState<string>('');
  const [applyTeamMode, setApplyTeamMode] = useState<'append' | 'replace'>('append');
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isSaveAsTeamOpen, setIsSaveAsTeamOpen] = useState(false);
  const [saveAsTeamName, setSaveAsTeamName] = useState('');

  // Create planned date modal
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [newPlanEventCategory, setNewPlanEventCategory] = useState<string>(
    () => planningEventTypesConfig.eventTypes[0] || 'Culte'
  );
  const [newPlanDerouleEntries, setNewPlanDerouleEntries] = useState<PlanningMoment[]>([]);
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [showCustomTitleInput, setShowCustomTitleInput] = useState(false);
  const [newPlanDate, setNewPlanDate] = useState(todayIso);
  const [newPlanCallTime, setNewPlanCallTime] = useState('08:30');
  const [newPlanServiceTime, setNewPlanServiceTime] = useState('10:00');
  const [newPlanLocation, setNewPlanLocation] = useState('');
  const [newPlanLocationAddress, setNewPlanLocationAddress] = useState('');
  const [newPlanTeamIds, setNewPlanTeamIds] = useState<string[]>([]);
  const [newPlanNotes, setNewPlanNotes] = useState('');
  const [newPlanCreateSetlist, setNewPlanCreateSetlist] = useState(true);
  const [newPlanRehearsalDrafts, setNewPlanRehearsalDrafts] = useState<
    Array<{ id: string; date: string; time: string; location: string; locationAddress: string }>
  >([]);
  const [newPlanIsRecurring, setNewPlanIsRecurring] = useState(false);
  const [newPlanRecurrenceFreq, setNewPlanRecurrenceFreq] = useState<PlanningRecurrenceFrequency>('weekly');
  const [newPlanRecurrenceDuration, setNewPlanRecurrenceDuration] = useState<PlanningRecurrenceDurationPreset>('3m');
  const [newPlanRecurrenceCustomUntil, setNewPlanRecurrenceCustomUntil] = useState('');
  const [showNewPlanDerouleSection, setShowNewPlanDerouleSection] = useState(false);
  const [showNewPlanRecurrenceSection, setShowNewPlanRecurrenceSection] = useState(false);
  const [showNewPlanRehearsalsSection, setShowNewPlanRehearsalsSection] = useState(false);

  // Existing-event recurrence conversion & series edit/delete scope modals
  const [isMakeRecurringOpen, setIsMakeRecurringOpen] = useState(false);
  const [makeRecFreq, setMakeRecFreq] = useState<PlanningRecurrenceFrequency>('weekly');
  const [makeRecDuration, setMakeRecDuration] = useState<PlanningRecurrenceDurationPreset>('3m');
  const [makeRecCustomUntil, setMakeRecCustomUntil] = useState('');
  const [makeRecCreateSetlist, setMakeRecCreateSetlist] = useState(true);
  const [isSavingRecurrence, setIsSavingRecurrence] = useState(false);
  const [isSeriesEditScopeOpen, setIsSeriesEditScopeOpen] = useState(false);
  const [renameAllSeriesWithDetails, setRenameAllSeriesWithDetails] = useState(false);
  const [pendingRename, setPendingRename] = useState<{ title: string } | null>(null);
  const [isSeriesDeleteModalOpen, setIsSeriesDeleteModalOpen] = useState(false);

  // Export planning modal state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportPeriodMode, setExportPeriodMode] = useState<PlanningExportPeriodMode>('month');
  const [exportScope, setExportScope] = useState<PlanningExportScope>('all');
  const [exportStartDate, setExportStartDate] = useState(todayIso);
  const [exportEndDate, setExportEndDate] = useState(todayIso);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Date availability drawer inside planning view
  const [showDateAvailPanel, setShowDateAvailPanel] = useState(false);
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);
  const migratedLegacyRehearsalIdsRef = useRef<Set<string>>(new Set());

  // Availabilities note editor state
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [editingNoteDate, setEditingNoteDate] = useState<string | null>(null);

  // Availability Matrix filter state
  const [matrixSearchQuery, setMatrixSearchQuery] = useState('');
  const [matrixAccessFilters, setMatrixAccessFilters] = useState<AccessPermission[]>([]);
  const [matrixSkillFilters, setMatrixSkillFilters] = useState<string[]>([]);
  const [matrixTeamFilters, setMatrixTeamFilters] = useState<string[]>([]);

  // Availability request trigger & tracking panel state
  const [isAvailRequestModalOpen, setIsAvailRequestModalOpen] = useState(false);
  const [isRequestsPanelOpen, setIsRequestsPanelOpen] = useState(false);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);

  useEffect(() => {
    if (subTab === 'matrix' && !canManagePlanning) {
      setSubTab('planning');
    }
  }, [subTab, canManagePlanning]);

  useEffect(() => {
    if (matrixTeamFilters.length === 0) return;
    const validIds = new Set(planningTeams.map(t => t.id));
    const pruned = matrixTeamFilters.filter(id => validIds.has(id));
    if (pruned.length !== matrixTeamFilters.length) {
      setMatrixTeamFilters(pruned);
    }
  }, [matrixTeamFilters, planningTeams]);

  // Close month picker on outside click / Escape
  useEffect(() => {
    if (!isMonthPickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-app-select-portal="true"]')) return;
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setIsMonthPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMonthPickerOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isMonthPickerOpen]);

  // Close calendar overflow menu on outside click / Escape
  useEffect(() => {
    if (!isCalendarMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (calendarMenuRef.current && !calendarMenuRef.current.contains(e.target as Node)) {
        setIsCalendarMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCalendarMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isCalendarMenuOpen]);

  // Close drawer overflow menu on outside click / Escape
  useEffect(() => {
    if (!isDrawerMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (drawerMenuRef.current && !drawerMenuRef.current.contains(e.target as Node)) {
        setIsDrawerMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isDrawerMenuOpen]);

  // Close drawer title event switcher on outside click / Escape
  useEffect(() => {
    if (!isEventSwitcherOpen) return;
    const onDown = (e: MouseEvent) => {
      if (eventSwitcherRef.current && !eventSwitcherRef.current.contains(e.target as Node)) {
        setIsEventSwitcherOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEventSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isEventSwitcherOpen]);

  // Close off-canvas drawer on Escape when no secondary modal or inline edit is open
  useEffect(() => {
    if (!isDayDrawerOpen) return;
    const hasOverlayOrInlineEdit =
      isDrawerMenuOpen ||
      isEventSwitcherOpen ||
      isCreatePlanOpen ||
      isApplyModalOpen ||
      isSaveAsTeamOpen ||
      isMonthPickerOpen ||
      Boolean(eventPickerDate) ||
      Boolean(addSongTargetSetlistId) ||
      Boolean(pdfModalSetlist) ||
      isCreateSetlistOpen ||
      isLinkExistingSetlistOpen ||
      Boolean(editingSetlist) ||
      isLiveSetlistOpen ||
      isExportModalOpen ||
      isLocationsModalOpen ||
      isEventTypesModalOpen ||
      Boolean(pendingRename) ||
      isSeriesEditScopeOpen ||
      Boolean(editingSlotId) ||
      Boolean(editingNoteDate);
    if (hasOverlayOrInlineEdit) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDayDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isDayDrawerOpen,
    isDrawerMenuOpen,
    isEventSwitcherOpen,
    isCreatePlanOpen,
    isApplyModalOpen,
    isSaveAsTeamOpen,
    isMonthPickerOpen,
    eventPickerDate,
    addSongTargetSetlistId,
    pdfModalSetlist,
    isCreateSetlistOpen,
    isLinkExistingSetlistOpen,
    editingSetlist,
    isLiveSetlistOpen,
    isExportModalOpen,
    isLocationsModalOpen,
    isEventTypesModalOpen,
    pendingRename,
    isSeriesEditScopeOpen,
    editingSlotId,
    editingNoteDate
  ]);

  useEffect(() => {
    if (!eventPickerDate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEventPickerDate(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [eventPickerDate]);

  const isDrawerVisible =
    isDayDrawerOpen &&
    !isLiveSetlistOpen &&
    subTab === 'planning';

  // Lock background page scroll while the off-canvas drawer is visible to prevent double scrollbars on mobile
  useEffect(() => {
    if (!isDrawerVisible) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [isDrawerVisible]);

  useEffect(() => {
    if (!isDayDrawerOpen) {
      setIsEditingDetails(false);
    }
  }, [isDayDrawerOpen]);

  useEffect(() => {
    if (!isExportModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExportModalOpen]);

  useEffect(() => {
    if (!pendingRename && !isSeriesEditScopeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isSavingRecurrence) return;
      if (pendingRename) setPendingRename(null);
      else if (isSeriesEditScopeOpen) setIsSeriesEditScopeOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingRename, isSeriesEditScopeOpen, isSavingRecurrence]);

  const existingSongIdsSet = useMemo(() => new Set(songs.map(s => s.id)), [songs]);
  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);
  const setlistsById = useMemo(() => new Map(setlists.map(s => [s.id, s])), [setlists]);
  const addSongTargetSetlist = useMemo(
    () => (addSongTargetSetlistId ? setlistsById.get(addSongTargetSetlistId) || null : null),
    [addSongTargetSetlistId, setlistsById]
  );

  const handleLaunchLive = (st: Setlist, startIndex = 0) => {
    const liveSetlist = setlists.find(s => s.id === st.id) || st;
    const validSongs = liveSetlist.songIds
      .map(id => songsById.get(id))
      .filter((s): s is Song => Boolean(s));
    const safeIndex = validSongs.length > 0
      ? Math.max(0, Math.min(startIndex, validSongs.length - 1))
      : 0;
    setSelectedSetlist(liveSetlist);
    setActiveSetlistIndex(safeIndex);
    if (validSongs[safeIndex]) {
      setSelectedSong(validSongs[safeIndex]);
    }
    setIsLiveSetlistOpen(true);
  };

  const handleToggleSongInDrawerSetlist = async (songId: string) => {
    const st = addSongTargetSetlist;
    if (!st) return;
    const validIds = st.songIds.filter(id => isSetlistSeparatorId(id) || existingSongIdsSet.has(id) || id === songId);
    const newSongIds = validIds.includes(songId)
      ? validIds.filter(id => id !== songId)
      : [...validIds, songId];
    await updateSetlist(st.id, { songIds: newSongIds });
  };

  const handleAddMultipleSongsToDrawerSetlist = async (songIdsToAdd: string[]) => {
    const st = addSongTargetSetlist;
    if (!st) return;
    const addSet = new Set(songIdsToAdd);
    const newIds = st.songIds.filter(id => isSetlistSeparatorId(id) || existingSongIdsSet.has(id) || addSet.has(id));
    const existing = new Set(newIds);
    songIdsToAdd.forEach(id => {
      if (!existing.has(id)) {
        newIds.push(id);
        existing.add(id);
      }
    });
    await updateSetlist(st.id, { songIds: newIds });
  };

  const handleRemoveMultipleSongsFromDrawerSetlist = async (songIdsToRemove: string[]) => {
    const st = addSongTargetSetlist;
    if (!st) return;
    const removeSet = new Set(songIdsToRemove);
    const newIds = st.songIds.filter(id => !removeSet.has(id) && (isSetlistSeparatorId(id) || existingSongIdsSet.has(id)));
    await updateSetlist(st.id, { songIds: newIds });
  };

  const handleOpenEditSetlistModal = (st: Setlist) => {
    setEditingSetlist(st);
    setEditSetName(st.name || '');
    setEditSetDate(st.date || todayIso);
    setEditSetNotes(st.notes || '');
  };

  const handleSaveEditSetlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSetlist || !editSetName.trim()) return;
    const trimmedName = editSetName.trim();
    const trimmedNotes = editSetNotes.trim().slice(0, 5000);
    await updateSetlist(editingSetlist.id, {
      name: trimmedName,
      date: editSetDate,
      notes: trimmedNotes
    });
    if (selectedSetlist?.id === editingSetlist.id) {
      setSelectedSetlist({
        ...selectedSetlist,
        name: trimmedName,
        date: editSetDate,
        notes: trimmedNotes
      });
    }
    if (isValidIsoDate(editSetDate)) {
      const [y, m] = editSetDate.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(editSetDate);
    }
    setEditingSetlist(null);
  };

  const handleCreateNewSetlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSetName.trim()) return;
    const trimmedName = newSetName.trim();
    const trimmedNotes = newSetNotes.trim().slice(0, 5000);
    const newId = await createSetlist({
      name: trimmedName,
      date: newSetDate,
      songIds: [],
      notes: trimmedNotes,
      targetDuration: 25
    });
    if (newId) {
      const target = createSetlistTargetId ? targetsById.get(createSetlistTargetId) : undefined;
      if (target) {
        const currentEntries = resolveDerouleSetlistEntries({
          assignment: target.assignment,
          primarySetlist: target.setlist,
          setlistsById
        });
        const nextEntries = appendSetlistToDerouleMoments(currentEntries, {
          id: newId,
          name: trimmedName
        });
        const primary = resolvePrimarySetlistFromDeroule(nextEntries);
        await persistSlotsForTarget(
          target,
          target.slots,
          {
            moments: nextEntries,
            setlistId: primary.setlistId,
            setlistName: primary.setlistName
          },
          { silent: true }
        );
        setSelectedPlanningTargetId(primary.setlistId || target.assignment?.id || target.id);
      } else {
        setSelectedPlanningTargetId(newId);
      }
      if (isValidIsoDate(newSetDate) && !target) {
        const [y, m] = newSetDate.split('-').map(Number);
        setCalYear(y);
        setCalMonth(m - 1);
        setSelectedDate(newSetDate);
      }
      setFocusedDerouleSetlistId(newId);
      setDrawerTab('deroule');
      setIsDayDrawerOpen(true);
    }
    setCreateSetlistTargetId(null);
    setNewSetName('');
    setNewSetNotes('');
    setIsCreateSetlistOpen(false);
  };

  const handleDuplicateSetlist = async (st: Setlist) => {
    const newId = await createSetlist({
      name: `${st.name} (copie)`,
      date: st.date || todayIso,
      songIds: [...st.songIds],
      songOverrides: st.songOverrides ? JSON.parse(JSON.stringify(st.songOverrides)) : undefined,
      notes: st.notes || '',
      targetDuration: st.targetDuration || 20,
      directorUid: st.directorUid ?? null,
      directorName: st.directorName ?? null
    });
    if (newId) {
      if (activeTarget && canManagePlanning && !activeTarget.isReadOnlyLinkedRehearsal) {
        const currentEntries = resolveDerouleSetlistEntries({
          assignment: activeTarget.assignment,
          primarySetlist: activeTarget.setlist,
          setlistsById
        });
        const nextEntries = appendSetlistToDerouleMoments(currentEntries, {
          id: newId,
          name: `${st.name} (copie)`
        });
        const primary = resolvePrimarySetlistFromDeroule(nextEntries);
        await persistSlotsForTarget(
          activeTarget,
          activeTarget.slots,
          {
            moments: nextEntries,
            setlistId: primary.setlistId,
            setlistName: primary.setlistName
          },
          { silent: true }
        );
        setFocusedDerouleSetlistId(newId);
      } else {
        setSelectedPlanningTargetId(newId);
        setFocusedDerouleSetlistId(newId);
      }
      setDrawerTab('deroule');
      showNotification('Setlist dupliquée.', 'success');
    }
  };

  const handleDeleteSetlistFromDeroule = async (st: Setlist) => {
    const fallbackAssignmentId = activeTarget?.assignment?.id || null;
    await deleteSetlist(st.id);
    if (selectedSetlist?.id === st.id) {
      setSelectedSetlist(null);
    }
    if (selectedPlanningTargetId === st.id) {
      setSelectedPlanningTargetId(fallbackAssignmentId);
    }
  };

  // Unified targets: Louange (setlists + louange planningAssignments) & Répétitions (linked or standalone)
  const { allTargets, targetsById, targetsByDerouleSetlistId, rehearsalsByParentId } = useMemo(() => {
    const setlistIds = new Set(setlists.map(s => s.id));
    const setlistIdsInAnyDeroule = new Set<string>();
    for (const pa of planningAssignments) {
      if (normalizePlanningEventType(pa.eventType) === 'repetition') continue;
      if (pa.setlistId) setlistIdsInAnyDeroule.add(pa.setlistId);
      for (const entry of sanitizeDerouleSetlistMoments(pa.moments)) {
        if (entry.setlistId) setlistIdsInAnyDeroule.add(entry.setlistId);
      }
    }
    const louanges: PlanningTarget[] = [];
    const claimedAssignmentIds = new Set<string>();

    for (const st of setlists) {
      const assignment = getAssignmentForSetlist(planningAssignments, st.id);
      if (!assignment && setlistIdsInAnyDeroule.has(st.id)) continue;
      const rawDate = assignment?.date || st.date || '';
      const hasValidDate = isValidIsoDate(rawDate);
      // Standalone draft setlists without an event or date stay in the Setlists tab instead of cluttering Planning's undated strip
      if (!assignment && !hasValidDate) continue;
      if (assignment) claimedAssignmentIds.add(assignment.id);
      louanges.push({
        id: st.id,
        title: st.name,
        date: hasValidDate ? rawDate : '',
        hasValidDate,
        eventType: 'louange',
        parentAssignmentId: null,
        parentTargetId: null,
        parentTitle: null,
        isReadOnlyLinkedRehearsal: false,
        setlist: st,
        assignment,
        slots: assignment?.slots || []
      });
    }

    for (const pa of planningAssignments) {
      if (normalizePlanningEventType(pa.eventType) === 'repetition') continue;
      if (claimedAssignmentIds.has(pa.id)) continue;
      const hasValidDate = isValidIsoDate(pa.date);
      louanges.push({
        id: pa.id,
        title: pa.title,
        date: hasValidDate ? pa.date : '',
        hasValidDate,
        eventType: 'louange',
        parentAssignmentId: null,
        parentTargetId: null,
        parentTitle: null,
        isReadOnlyLinkedRehearsal: false,
        assignment: pa,
        slots: pa.slots || []
      });
    }

    const louangeLookup = new Map<string, PlanningTarget>();
    const byDerouleSetlist = new Map<string, PlanningTarget>();
    for (const lt of louanges) {
      louangeLookup.set(lt.id, lt);
      if (lt.assignment?.id) louangeLookup.set(lt.assignment.id, lt);
      if (lt.setlist?.id) {
        louangeLookup.set(lt.setlist.id, lt);
        byDerouleSetlist.set(lt.setlist.id, lt);
      }
      for (const entry of sanitizeDerouleSetlistMoments(lt.assignment?.moments)) {
        if (entry.setlistId && !byDerouleSetlist.has(entry.setlistId)) {
          byDerouleSetlist.set(entry.setlistId, lt);
        }
      }
    }

    const rehearsals: PlanningTarget[] = [];
    const byParent = new Map<string, PlanningTarget[]>();

    for (const pa of planningAssignments) {
      if (normalizePlanningEventType(pa.eventType) !== 'repetition') continue;
      const hasValidDate = isValidIsoDate(pa.date);
      const parentTarget = pa.parentAssignmentId ? louangeLookup.get(pa.parentAssignmentId) : undefined;
      const resolvedSetlist =
        parentTarget?.setlist || (pa.setlistId ? setlistsById.get(pa.setlistId) : undefined);
      const resolvedSlots = parentTarget ? parentTarget.slots : (pa.slots || []);
      const resolvedTitle = parentTarget ? formatLinkedRehearsalTitle(parentTarget.title) : pa.title;
      const isReadOnlyLinkedRehearsal = Boolean(pa.parentAssignmentId && parentTarget);

      const repTarget: PlanningTarget = {
        id: pa.id,
        title: resolvedTitle,
        date: hasValidDate ? pa.date : '',
        hasValidDate,
        eventType: 'repetition',
        parentAssignmentId: pa.parentAssignmentId ?? null,
        parentTargetId: parentTarget?.id ?? null,
        parentTitle: parentTarget?.title ?? null,
        isReadOnlyLinkedRehearsal,
        setlist: resolvedSetlist,
        assignment: pa,
        slots: resolvedSlots
      };
      rehearsals.push(repTarget);

      if (parentTarget) {
        const list = byParent.get(parentTarget.id) || [];
        list.push(repTarget);
        byParent.set(parentTarget.id, list);
      }
    }

    for (const list of byParent.values()) {
      list.sort((a, b) => {
        if (a.hasValidDate && b.hasValidDate) return a.date.localeCompare(b.date);
        return a.title.localeCompare(b.title, 'fr');
      });
    }

    const sortTargets = (a: PlanningTarget, b: PlanningTarget) => {
      if (a.hasValidDate && b.hasValidDate) {
        const cmp = a.date.localeCompare(b.date);
        if (cmp !== 0) return cmp;
        if (a.eventType !== b.eventType) return a.eventType === 'louange' ? -1 : 1;
        return a.title.localeCompare(b.title, 'fr');
      }
      if (a.hasValidDate) return -1;
      if (b.hasValidDate) return 1;
      return a.title.localeCompare(b.title, 'fr');
    };

    const sortedLouanges = [...louanges].sort(sortTargets);
    const combined = [...sortedLouanges, ...rehearsals].sort(sortTargets);
    const byId = new Map(combined.map(t => [t.id, t]));

    return {
      allTargets: combined,
      louangeTargets: sortedLouanges,
      targetsById: byId,
      targetsByDerouleSetlistId: byDerouleSetlist,
      rehearsalsByParentId: byParent
    };
  }, [setlists, setlistsById, planningAssignments]);

  // One-time auto-migration of legacy rehearsalDate field into linked 'repetition' events
  useEffect(() => {
    if (!canManagePlanning || planningAssignments.length === 0) return;
    const legacyParents = findLegacyRehearsalsToMigrate(planningAssignments).filter(
      p => !migratedLegacyRehearsalIdsRef.current.has(p.id)
    );
    if (legacyParents.length === 0) return;

    legacyParents.forEach(p => migratedLegacyRehearsalIdsRef.current.add(p.id));
    let cancelled = false;

    const runMigration = async () => {
      for (const parent of legacyParents) {
        if (cancelled) return;
        const syncPatch = buildLinkedRehearsalSyncPatch(parent);
        const repId = `rep_${parent.id}_${parent.rehearsalDate}`;
        await savePlanningAssignment(
          {
            id: repId,
            eventType: 'repetition',
            parentAssignmentId: parent.id,
            date: parent.rehearsalDate!,
            serviceTime: parent.rehearsalTime || undefined,
            location: parent.rehearsalLocation || undefined,
            ...syncPatch
          },
          { silent: true }
        );
        await savePlanningAssignment(
          {
            ...parent,
            rehearsalDate: '',
            rehearsalTime: '',
            rehearsalLocation: ''
          },
          { silent: true }
        );
      }
    };

    void runMigration();
    return () => {
      cancelled = true;
    };
  }, [canManagePlanning, planningAssignments, savePlanningAssignment]);

  const activeYearMonth = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;

  const exportTargets = useMemo(
    () =>
      filterPlanningTargetsForExport(allTargets, {
        periodMode: exportPeriodMode,
        scope: exportScope,
        currentUid: currentUser?.uid,
        yearMonth: activeYearMonth,
        todayIso,
        startDate: exportStartDate,
        endDate: exportEndDate
      }),
    [
      allTargets,
      exportPeriodMode,
      exportScope,
      currentUser?.uid,
      activeYearMonth,
      todayIso,
      exportStartDate,
      exportEndDate
    ]
  );

  const exportRehearsalCount = useMemo(
    () =>
      exportTargets.filter(
        t => t.eventType === 'repetition' || isValidIsoDate(t.assignment?.rehearsalDate)
      ).length,
    [exportTargets]
  );

  const exportPeriodMeta = useMemo(() => {
    const scopeSuffix = exportScope === 'mine' ? ' (Mes services)' : '';
    if (exportPeriodMode === 'month') {
      return {
        label: `${MONTH_NAMES_FR[calMonth]} ${calYear}${scopeSuffix}`,
        slug: activeYearMonth
      };
    }
    if (exportPeriodMode === 'upcoming') {
      return {
        label: `À venir à partir du ${formatPlanningDateFr(todayIso)}${scopeSuffix}`,
        slug: `avenir-${todayIso}`
      };
    }
    const startLabel = isValidIsoDate(exportStartDate) ? formatPlanningDateFr(exportStartDate) : '...';
    const endLabel = isValidIsoDate(exportEndDate) ? formatPlanningDateFr(exportEndDate) : '...';
    return {
      label: `Du ${startLabel} au ${endLabel}${scopeSuffix}`,
      slug: `${exportStartDate || 'debut'}_${exportEndDate || 'fin'}`
    };
  }, [exportPeriodMode, exportScope, calMonth, calYear, activeYearMonth, todayIso, exportStartDate, exportEndDate]);

  const openExportModal = () => {
    setExportScope('all');
    setExportPeriodMode('month');
    const monthStart = `${activeYearMonth}-01`;
    const lastDay = new Date(calYear, calMonth + 1, 0).getDate();
    const monthEnd = formatIsoYmd(calYear, calMonth, lastDay);
    setExportStartDate(monthStart);
    setExportEndDate(monthEnd);
    setIsExportModalOpen(true);
  };

  const usersByUid = useMemo(() => new Map(allUsers.map(u => [u.uid, u])), [allUsers]);

  const sortedUsersByFirstName = useMemo(
    () => [...allUsers].sort(compareMembersByFirstName),
    [allUsers]
  );

  const handleExportCsv = () => {
    if (exportTargets.length === 0) return;
    const { csvContent, fileName } = generatePlanningCsv(
      exportTargets,
      songsById,
      currentGroup?.name || 'Groupe',
      exportPeriodMeta.slug,
      usersByUid
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification('Planning exporté en CSV.', 'success');
  };

  const handleExportPdf = (share = false) => {
    if (exportTargets.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const { doc, blob, fileName } = generatePlanningPdf({
        items: exportTargets,
        songsById,
        poleMetaMap,
        groupName: currentGroup?.name || 'Groupe',
        periodLabel: exportPeriodMeta.label,
        periodSlug: exportPeriodMeta.slug,
        usersByUid
      });
      if (share && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], fileName, { type: 'application/pdf' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          navigator
            .share({
              title: `Planning - ${currentGroup?.name || 'Groupe'}`,
              text: exportPeriodMeta.label,
              files: [file]
            })
            .catch(() => {
              doc.save(fileName);
            });
          return;
        }
      }
      doc.save(fileName);
      showNotification('Planning exporté en PDF.', 'success');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const visibleTargets = useMemo(() => {
    if (effectiveCalendarScope !== 'mine' || !currentUser?.uid) return allTargets;
    return allTargets.filter(t => t.slots.some(s => s.uid === currentUser.uid));
  }, [allTargets, effectiveCalendarScope, currentUser?.uid]);

  const { targetsByDate, undatedTargets, rehearsalsByDate } = useMemo(() => {
    const byDate = new Map<string, PlanningTarget[]>();
    const undated: PlanningTarget[] = [];
    for (const t of visibleTargets) {
      if (!t.hasValidDate) {
        undated.push(t);
        continue;
      }
      const arr = byDate.get(t.date) || [];
      arr.push(t);
      byDate.set(t.date, arr);
    }
    return {
      targetsByDate: byDate,
      undatedTargets: undated,
      rehearsalsByDate: groupRehearsalsByDate(visibleTargets)
    };
  }, [visibleTargets]);

  // Deep-link from SetlistManager / SetlistsView: jump calendar to target's month & date and open drawer
  useEffect(() => {
    if (!selectedPlanningTargetId) return;
    const found =
      allTargets.find(
        t =>
          t.id === selectedPlanningTargetId ||
          t.assignment?.id === selectedPlanningTargetId ||
          t.setlist?.id === selectedPlanningTargetId
      ) || targetsByDerouleSetlistId.get(selectedPlanningTargetId);
    if (!found) return;
    setSubTab('planning');
    setCalendarScope(prev => {
      if (prev === 'mine' && currentUser?.uid && !found.slots.some(s => s.uid === currentUser.uid)) {
        return 'all';
      }
      return prev;
    });
    if (found.hasValidDate) {
      const [y, m] = found.date.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(found.date);
    }
    if (targetsByDerouleSetlistId.has(selectedPlanningTargetId)) {
      setFocusedDerouleSetlistId(selectedPlanningTargetId);
    }
    setIsDayDrawerOpen(true);
  }, [selectedPlanningTargetId, allTargets, targetsByDerouleSetlistId, currentUser?.uid]);

  const targetsForSelectedDate = useMemo(
    () => targetsByDate.get(selectedDate) || [],
    [targetsByDate, selectedDate]
  );

  const rehearsalsForSelectedDate = useMemo(
    () => rehearsalsByDate.get(selectedDate) || [],
    [rehearsalsByDate, selectedDate]
  );

  // Active target for the detail panel:
  // If selectedPlanningTargetId matches an undated target or a target on selectedDate, use it; otherwise first event of selectedDate.
  const activeTarget = useMemo(() => {
    if (selectedPlanningTargetId) {
      const exact =
        allTargets.find(
          t =>
            t.id === selectedPlanningTargetId ||
            t.assignment?.id === selectedPlanningTargetId ||
            t.setlist?.id === selectedPlanningTargetId
        ) || targetsByDerouleSetlistId.get(selectedPlanningTargetId);
      if (exact && (!exact.hasValidDate || exact.date === selectedDate)) {
        return exact;
      }
    }
    return targetsForSelectedDate[0] || null;
  }, [selectedPlanningTargetId, allTargets, targetsByDerouleSetlistId, selectedDate, targetsForSelectedDate]);

  const followingSeriesTargets = useMemo(
    () => (activeTarget ? findSeriesTargetsToAffect(allTargets, activeTarget, 'this_and_following') : []),
    [allTargets, activeTarget]
  );

  const allSeriesTargets = useMemo(
    () => (activeTarget ? findSeriesTargetsToAffect(allTargets, activeTarget, 'all_series') : []),
    [allTargets, activeTarget]
  );

  const newPlanRecurrenceUntil = useMemo(
    () =>
      newPlanIsRecurring
        ? computeRecurrenceEndDate(newPlanDate, newPlanRecurrenceDuration, newPlanRecurrenceCustomUntil)
        : '',
    [newPlanIsRecurring, newPlanDate, newPlanRecurrenceDuration, newPlanRecurrenceCustomUntil]
  );

  const newPlanRecurrenceDates = useMemo(
    () =>
      newPlanIsRecurring && newPlanRecurrenceUntil
        ? generateRecurringDates(newPlanDate, newPlanRecurrenceFreq, newPlanRecurrenceUntil, {
            includeStart: true
          })
        : [],
    [newPlanIsRecurring, newPlanDate, newPlanRecurrenceFreq, newPlanRecurrenceUntil]
  );

  const makeRecUntil = useMemo(
    () =>
      activeTarget?.hasValidDate
        ? computeRecurrenceEndDate(activeTarget.date, makeRecDuration, makeRecCustomUntil)
        : '',
    [activeTarget?.hasValidDate, activeTarget?.date, makeRecDuration, makeRecCustomUntil]
  );

  const makeRecCandidateDates = useMemo(() => {
    if (!activeTarget?.hasValidDate || !makeRecUntil) return { dates: [] as string[], skippedCount: 0 };
    const generated = generateRecurringDates(activeTarget.date, makeRecFreq, makeRecUntil, {
      includeStart: false
    });
    const normalizedTitle = activeTarget.title.trim().toLowerCase();
    const existingDates = new Set(
      allTargets
        .filter(
          t =>
            t.eventType === 'louange' &&
            t.hasValidDate &&
            t.title.trim().toLowerCase() === normalizedTitle
        )
        .map(t => t.date)
    );
    const dates = generated.filter(d => !existingDates.has(d));
    return { dates, skippedCount: generated.length - dates.length };
  }, [activeTarget, makeRecFreq, makeRecUntil, allTargets]);

  const syncDetailDraftsFromTarget = (target: PlanningTarget) => {
    setDetailEventCategory(target.assignment?.eventCategory || '');
    setDetailTitle(target.title);
    setDetailCallTime(normalizePlanningTimeFromEight(target.assignment?.callTime));
    setDetailServiceTime(normalizePlanningTimeFromEight(target.assignment?.serviceTime));
    setDetailLocation(target.assignment?.location || '');
    setDetailLocationAddress(
      target.assignment?.locationAddress ||
        resolvePlanningLocationAddress(target.assignment?.location, null, planningLocations) ||
        ''
    );
    setDetailNotes(target.assignment?.notes || '');
  };

  // Reset drawer sub-menus and inline editors only when switching events
  useEffect(() => {
    setIsDrawerMenuOpen(false);
    setIsEventSwitcherOpen(false);
    setIsEditingDetails(false);
    setAddingPole(null);
    setShowOtherTeamsMembers(false);
    setEditingSlotId(null);
    setConfirmDeletePlanId(null);
    setIsAddingRehearsalInline(false);
    setEditingRehearsalId(null);
    setConfirmDeleteRehearsalId(null);
    setIsMakeRecurringOpen(false);
    setIsSeriesEditScopeOpen(false);
    setPendingRename(null);
    setRenameAllSeriesWithDetails(false);
    setIsSeriesDeleteModalOpen(false);
  }, [activeTarget?.id]);

  // Sync logistics & title draft when activeTarget metadata changes
  useEffect(() => {
    if (!activeTarget) return;
    syncDetailDraftsFromTarget(activeTarget);
  }, [
    activeTarget?.id,
    activeTarget?.title,
    activeTarget?.assignment?.eventCategory,
    activeTarget?.assignment?.teamPresetId,
    activeTarget?.assignment?.teamPresetIds?.join(','),
    activeTarget?.assignment?.callTime,
    activeTarget?.assignment?.serviceTime,
    activeTarget?.assignment?.location,
    activeTarget?.assignment?.locationAddress,
    activeTarget?.assignment?.notes
  ]);

  // Calendar grid matrix (Monday-first)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    let startDow = firstDay.getDay() - 1;
    if (startDow === -1) startDow = 6;
    const prevLast = new Date(calYear, calMonth, 0).getDate();

    const cells: Array<{
      dayNumber: number;
      dateStr: string;
      isCurrentMonth: boolean;
      isWeekend: boolean;
    }> = [];

    for (let i = startDow - 1; i >= 0; i--) {
      const d = prevLast - i;
      const m = calMonth === 0 ? 11 : calMonth - 1;
      const y = calMonth === 0 ? calYear - 1 : calYear;
      const dow = new Date(y, m, d).getDay();
      cells.push({
        dayNumber: d,
        dateStr: formatIsoYmd(y, m, d),
        isCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6
      });
    }

    for (let d = 1; d <= totalDays; d++) {
      const dow = new Date(calYear, calMonth, d).getDay();
      cells.push({
        dayNumber: d,
        dateStr: formatIsoYmd(calYear, calMonth, d),
        isCurrentMonth: true,
        isWeekend: dow === 0 || dow === 6
      });
    }

    const rem = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= rem; d++) {
      const m = calMonth === 11 ? 0 : calMonth + 1;
      const y = calMonth === 11 ? calYear + 1 : calYear;
      const dow = new Date(y, m, d).getDay();
      cells.push({
        dayNumber: d,
        dateStr: formatIsoYmd(y, m, d),
        isCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6
      });
    }

    return cells;
  }, [calYear, calMonth]);

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    const end = Math.max(todayY + 10, calYear + 4);
    for (let y = 2020; y <= end; y++) list.push(y);
    return list;
  }, [todayY, calYear]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear(y => y - 1);
    } else {
      setCalMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear(y => y + 1);
    } else {
      setCalMonth(m => m + 1);
    }
  };

  const handleGoToday = () => {
    setCalYear(todayY);
    setCalMonth(todayM);
    setSelectedDate(todayIso);
    setEditingNoteDate(null);
  };

  const handleSelectDate = (dateStr: string, options?: { openDrawer?: boolean }) => {
    setSelectedDate(dateStr);
    const dayTargets = targetsByDate.get(dateStr) || [];
    setSelectedPlanningTargetId(dayTargets[0]?.id || null);
    setEditingNoteDate(null);
    if (options?.openDrawer ?? true) {
      setIsDayDrawerOpen(true);
    }
  };

  // Availabilities for the selected date (or activeTarget date)
  const detailDate = activeTarget?.hasValidDate ? activeTarget.date : selectedDate;
  const availabilitiesForDetailDate = useMemo(
    () => planningAvailabilities.filter(a => a.date === detailDate),
    [planningAvailabilities, detailDate]
  );

  const availByUidForDetailDate = useMemo(() => {
    const map = new Map<string, PlanningAvailability>();
    for (const av of availabilitiesForDetailDate) map.set(av.uid, av);
    return map;
  }, [availabilitiesForDetailDate]);

  const sortedMembersForDetailDate = useMemo(
    () => sortMembersByAvailability(allUsers, availabilitiesForDetailDate),
    [allUsers, availabilitiesForDetailDate]
  );

  const assignedTeamInfoForActiveTarget = useMemo(
    () => resolveAssignmentTeams(activeTarget?.assignment, planningTeams),
    [activeTarget?.assignment, planningTeams]
  );

  const assignedTeamsForActiveTarget = assignedTeamInfoForActiveTarget.teams;
  const assignedTeamForActiveTarget = assignedTeamsForActiveTarget[0] || null;
  const assignedTeamLabelForActiveTarget = assignedTeamInfoForActiveTarget.label;

  const assignedTeamMembersForDetailDate = useMemo(
    () => resolveMembersForTeamScope(sortedMembersForDetailDate, assignedTeamsForActiveTarget, false),
    [sortedMembersForDetailDate, assignedTeamsForActiveTarget]
  );

  const filteredMembersForSlotAdd = useMemo(
    () =>
      resolveMembersForTeamScope(
        sortedMembersForDetailDate,
        assignedTeamsForActiveTarget,
        showOtherTeamsMembers
      ),
    [sortedMembersForDetailDate, assignedTeamsForActiveTarget, showOtherTeamsMembers]
  );

  const slotSkillChoiceGroups = useMemo(() => {
    if (!addingPole) {
      return { defaultChoices: [] as Array<{ label: string; availableCount: number }>, extraChoices: [] as Array<{ label: string; availableCount: number }> };
    }

    const toChoice = (label: string) => ({
      label,
      availableCount: countAvailableMembersForSkill({
        members: filteredMembersForSlotAdd,
        pole: addingPole,
        skillLabel: label
      })
    });

    if (addingPole === 'musique') {
      const defaultChoices = DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS.map(toChoice);
      const seenExtra = new Set<string>();
      const extraLabels: string[] = [];
      const candidatePool = [
        ...poleMetaMap.musique.suggestedRoles,
        ...extractPoleSkillOptions(filteredMembersForSlotAdd, 'musique')
      ];
      for (const raw of candidatePool) {
        const clean = raw.trim();
        if (!clean) continue;
        const coveredByDefault = DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS.some(
          def => isSkillLabelMatch(clean, def) || isSkillLabelMatch(def, clean)
        );
        if (coveredByDefault) continue;
        const key = clean.toLowerCase();
        if (seenExtra.has(key)) continue;
        seenExtra.add(key);
        extraLabels.push(clean);
      }
      return {
        defaultChoices,
        extraChoices: extraLabels.map(toChoice)
      };
    }

    if (addingPole === 'chant') {
      const seenRoles = new Set<string>();
      const roleLabels: string[] = [];
      for (const raw of [
        ...poleMetaMap.chant.suggestedRoles,
        ...extractPoleSkillOptions(filteredMembersForSlotAdd, 'chant')
      ]) {
        const clean = raw.trim();
        if (!clean || isStandardTessitura(clean)) continue;
        const key = clean.toLowerCase();
        if (seenRoles.has(key)) continue;
        seenRoles.add(key);
        roleLabels.push(clean);
      }
      const tessituraLabels = extractPoleTessituraOptions(filteredMembersForSlotAdd);
      return {
        defaultChoices: roleLabels.map(toChoice),
        extraChoices: tessituraLabels.map(toChoice)
      };
    }

    const seen = new Set<string>();
    const labels: string[] = [];
    for (const raw of [
      ...poleMetaMap[addingPole].suggestedRoles,
      ...extractPoleSkillOptions(filteredMembersForSlotAdd, addingPole)
    ]) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      labels.push(clean);
    }
    return {
      defaultChoices: labels.map(toChoice),
      extraChoices: [] as Array<{ label: string; availableCount: number }>
    };
  }, [addingPole, filteredMembersForSlotAdd, poleMetaMap]);

  const visibleSkillChoices = useMemo(
    () =>
      showExtraInstrumentChoices
        ? [...slotSkillChoiceGroups.defaultChoices, ...slotSkillChoiceGroups.extraChoices]
        : slotSkillChoiceGroups.defaultChoices,
    [slotSkillChoiceGroups, showExtraInstrumentChoices]
  );

  const assignedRolesByUidForActiveTarget = useMemo(
    () => buildAssignedRolesByUid(activeTarget?.slots || []),
    [activeTarget?.slots]
  );

  const visibleMembersForSlotAdd = useMemo(
    () =>
      filterMembersForChosenSkill({
        members: filteredMembersForSlotAdd,
        pole: addingPole || 'musique',
        skillLabel: selectedSlotInstrument,
        showAllMembers: showAllMembersForInstrument,
        availabilityFilter: 'all',
        query: ''
      }),
    [filteredMembersForSlotAdd, addingPole, selectedSlotInstrument, showAllMembersForInstrument]
  );

  const availableSlotMembersCount = useMemo(
    () => countAvailableMembers(filteredMembersForSlotAdd),
    [filteredMembersForSlotAdd]
  );

  const selectedSkillAvailableCount = useMemo(() => {
    if (!addingPole) return availableSlotMembersCount;
    return selectedSlotInstrument.trim()
      ? countAvailableMembersForSkill({
          members: filteredMembersForSlotAdd,
          pole: addingPole,
          skillLabel: selectedSlotInstrument
        })
      : availableSlotMembersCount;
  }, [addingPole, selectedSlotInstrument, filteredMembersForSlotAdd, availableSlotMembersCount]);

  const availCountsForDetailDate = useMemo(() => {
    let available = 0;
    let maybe = 0;
    let unavailable = 0;
    for (const { availability } of sortedMembersForDetailDate) {
      if (availability?.status === 'available') available++;
      else if (availability?.status === 'maybe') maybe++;
      else if (availability?.status === 'unavailable') unavailable++;
    }
    return { available, maybe, unavailable };
  }, [sortedMembersForDetailDate]);

  const myAvailByDate = useMemo(() => {
    const map = new Map<string, PlanningAvailability>();
    if (!currentUser?.uid) return map;
    for (const av of planningAvailabilities) {
      if (av.uid === currentUser.uid) map.set(av.date, av);
    }
    return map;
  }, [planningAvailabilities, currentUser?.uid]);

  const teamMatrixDates = useMemo(() => {
    const set = new Set<string>();
    for (const t of allTargets) {
      if (t.hasValidDate && t.date >= todayIso) set.add(t.date);
    }
    for (const av of planningAvailabilities) {
      if (av.date >= todayIso) set.add(av.date);
    }
    return Array.from(set).sort().slice(0, 12);
  }, [allTargets, planningAvailabilities, todayIso]);

  const activeUserUids = useMemo(() => new Set(allUsers.map(u => u.uid)), [allUsers]);
  const planningTeamsByUid = useMemo(() => buildPlanningTeamsByUid(planningTeams), [planningTeams]);

  const availabilitiesByDateUid = useMemo(() => {
    const map = new Map<string, PlanningAvailability>();
    for (const av of planningAvailabilities) {
      map.set(`${av.date}::${av.uid}`, av);
    }
    return map;
  }, [planningAvailabilities]);

  const planningConflicts = useMemo(
    () =>
      buildPlanningConflicts(
        allTargets.map(t => ({
          id: t.id,
          title: t.title,
          date: t.date,
          hasValidDate: t.hasValidDate,
          parentTargetId: t.parentTargetId,
          parentAssignmentId: t.parentAssignmentId,
          assignmentId: t.assignment?.id ?? null,
          slots: t.slots
        })),
        availabilitiesByDateUid,
        (uid, fallback) => resolveMemberDisplayNameByUid(uid, usersByUid, fallback, fallback || 'Membre')
      ),
    [allTargets, availabilitiesByDateUid, usersByUid]
  );

  // Other same-day events where each member is already scheduled (for the add-member picker)
  const otherEventsByUidForActiveDate = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!activeTarget?.hasValidDate) return map;
    const activeAssignId = activeTarget.assignment?.id ?? null;
    for (const t of allTargets) {
      if (!t.hasValidDate || t.date !== activeTarget.date || t.id === activeTarget.id) continue;
      const isLinked = Boolean(
        (activeTarget.parentTargetId && activeTarget.parentTargetId === t.id) ||
        (t.parentTargetId && t.parentTargetId === activeTarget.id) ||
        (activeTarget.parentAssignmentId && t.assignment?.id && activeTarget.parentAssignmentId === t.assignment.id) ||
        (t.parentAssignmentId && activeAssignId && t.parentAssignmentId === activeAssignId) ||
        (activeTarget.parentAssignmentId && t.parentAssignmentId && activeTarget.parentAssignmentId === t.parentAssignmentId)
      );
      if (isLinked) continue;
      const seen = new Set<string>();
      for (const s of t.slots) {
        if (!s.uid || seen.has(s.uid)) continue;
        seen.add(s.uid);
        const list = map.get(s.uid);
        if (list) list.push(t.title);
        else map.set(s.uid, [t.title]);
      }
    }
    return map;
  }, [allTargets, activeTarget]);

  const { matrixAvailableInstruments, matrixAvailableVocalRoles, matrixAvailableTessituras, matrixAvailableRegieRoles } = useMemo(() => {
    const instSet = new Set<string>();
    const vocalRoleSet = new Set<string>();
    const tessituraSet = new Set<string>();
    const regieSet = new Set<string>();
    for (const u of allUsers) {
      for (const inst of u.instruments || []) {
        if (inst.trim()) instSet.add(inst.trim());
      }
      for (const v of u.vocalRoles || []) {
        if (v.trim() && !isStandardTessitura(v)) vocalRoleSet.add(v.trim());
      }
      for (const r of u.regieRoles || []) {
        if (r.trim()) regieSet.add(r.trim());
      }
      const vt = u.vocalProfile?.voiceType?.trim();
      if (vt) tessituraSet.add(vt);
    }
    return {
      matrixAvailableInstruments: Array.from(instSet).sort((a, b) => a.localeCompare(b, 'fr')),
      matrixAvailableVocalRoles: Array.from(vocalRoleSet).sort((a, b) => a.localeCompare(b, 'fr')),
      matrixAvailableTessituras: Array.from(tessituraSet).sort((a, b) => a.localeCompare(b, 'fr')),
      matrixAvailableRegieRoles: Array.from(regieSet).sort((a, b) => a.localeCompare(b, 'fr'))
    };
  }, [allUsers]);

  const matrixAccessCounts = useMemo(() => {
    const counts: Record<'all' | AccessPermission, number> = {
      all: allUsers.length,
      admin: 0,
      membre: 0,
      regie: 0
    };
    for (const u of allUsers) {
      const accs = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
      for (const key of ACCESS_ORDER) {
        if (accs.includes(key)) counts[key] += 1;
      }
    }
    return counts;
  }, [allUsers, currentGroup]);

  const matrixSkillGroups = useMemo<AppMultiSelectGroup[]>(() => {
    const groups: AppMultiSelectGroup[] = [];
    if (matrixAvailableInstruments.length > 0) {
      groups.push({
        label: 'Instruments',
        options: matrixAvailableInstruments.map(value => ({ value, label: value, accent: 'blue' }))
      });
    }
    if (matrixAvailableVocalRoles.length > 0) {
      groups.push({
        label: 'Rôles vocaux',
        options: matrixAvailableVocalRoles.map(value => ({ value, label: value, accent: 'blue' }))
      });
    }
    if (matrixAvailableTessituras.length > 0) {
      groups.push({
        label: 'Tessitures',
        options: matrixAvailableTessituras.map(value => ({ value, label: value, accent: 'purple' }))
      });
    }
    if (matrixAvailableRegieRoles.length > 0) {
      groups.push({
        label: 'Régie',
        options: matrixAvailableRegieRoles.map(value => ({ value, label: value, accent: 'cyan' }))
      });
    }
    return groups;
  }, [
    matrixAvailableInstruments,
    matrixAvailableVocalRoles,
    matrixAvailableTessituras,
    matrixAvailableRegieRoles
  ]);

  const matrixTeamOptions = useMemo<AppMultiSelectOption[]>(
    () =>
      planningTeams.map(team => ({
        value: team.id,
        label: team.name,
        count: countActiveMembersInTeam(team, activeUserUids),
        dotClass: MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)].dotClass,
        accent: 'blue'
      })),
    [planningTeams, activeUserUids]
  );

  const matrixAccessOptions = useMemo<AppMultiSelectOption[]>(
    () =>
      ACCESS_ORDER.map(acc => ({
        value: acc,
        label: ACCESS_DEFINITIONS[acc].shortLabel,
        count: matrixAccessCounts[acc],
        accent: 'blue'
      })),
    [matrixAccessCounts]
  );

  // Pre-fill dates for availability request modal from the visible calendar month
  const currentMonthPrefillInfo = useMemo(() => {
    const allMonthDates = Array.from(
      new Set(
        allTargets
          .filter(t => t.hasValidDate && t.date.startsWith(activeYearMonth))
          .map(t => t.date)
      )
    ).sort();
    const upcomingMonthDates = allMonthDates.filter(d => d >= todayIso);
    const chosen = (upcomingMonthDates.length > 0 ? upcomingMonthDates : allMonthDates).slice(0, 62);
    const monthLabel = `${MONTH_NAMES_FR[calMonth]} ${calYear}`;
    return {
      dates: chosen,
      title: `Disponibilités — ${monthLabel}`,
      note:
        chosen.length > 0
          ? `${chosen.length} date${chosen.length > 1 ? 's' : ''} de ${monthLabel}`
          : `Aucune date planifiée en ${monthLabel}`
    };
  }, [allTargets, activeYearMonth, todayIso, calMonth, calYear]);

  // Response tracking summaries for each availability request
  const availabilityRequestSummaries = useMemo(() => {
    return availabilityRequests
      .map(req => {
        const reqDates: string[] = Array.isArray(req.dates)
          ? Array.from(new Set<string>(req.dates.filter((d): d is string => typeof d === 'string' && isValidIsoDate(d)))).sort()
          : [];
        const hasFutureDate = reqDates.some(d => d >= todayIso);
        const targeted = sortedUsersByFirstName.filter(u =>
          isMemberTargetedByAvailabilityRequest(req, u.uid, planningTeams)
        );
        const pendingMembers: Array<{
          user: UserProfile;
          answered: number;
          total: number;
          missingDates: string[];
        }> = [];
        let completeCount = 0;
        let partialCount = 0;
        let missingCount = 0;

        for (const user of targeted) {
          let answered = 0;
          const missingDates: string[] = [];
          for (const d of reqDates) {
            if (availabilitiesByDateUid.has(`${d}::${user.uid}`)) {
              answered += 1;
            } else {
              missingDates.push(d);
            }
          }
          if (reqDates.length > 0 && answered >= reqDates.length) {
            completeCount += 1;
          } else {
            if (answered > 0) partialCount += 1;
            else missingCount += 1;
            pendingMembers.push({ user, answered, total: reqDates.length, missingDates });
          }
        }

        const totalMembers = targeted.length;
        const completionPct = totalMembers > 0 ? Math.round((completeCount / totalMembers) * 100) : 0;
        const scopeLabel =
          req.targetScope === 'all'
            ? 'Tous les membres'
            : req.targetScope === 'teams'
              ? `${(req.targetTeamIds || []).length} équipe${(req.targetTeamIds || []).length > 1 ? 's' : ''}`
              : `${(req.targetUids || []).length} membre${(req.targetUids || []).length > 1 ? 's' : ''}`;

        return {
          req,
          reqDates,
          hasFutureDate,
          totalMembers,
          completeCount,
          partialCount,
          missingCount,
          completionPct,
          pendingMembers,
          scopeLabel
        };
      })
      .sort((a, b) => {
        if (a.hasFutureDate !== b.hasFutureDate) return a.hasFutureDate ? -1 : 1;
        return (b.req.createdAt || '').localeCompare(a.req.createdAt || '');
      });
  }, [availabilityRequests, todayIso, sortedUsersByFirstName, planningTeams, availabilitiesByDateUid]);

  const activeRequestsCount = useMemo(
    () => availabilityRequestSummaries.filter(s => s.hasFutureDate).length,
    [availabilityRequestSummaries]
  );

  const handleCopyPendingReminder = async (summary: (typeof availabilityRequestSummaries)[number]) => {
    const datesText = summary.reqDates.map(d => formatPlanningDateFr(d)).join(', ');
    const namesText = summary.pendingMembers
      .map(p => formatMemberDisplayName(p.user))
      .join(', ');
    const lines = [
      `Rappel : ${summary.req.title}`,
      datesText ? `Dates : ${datesText}` : '',
      summary.req.dueDate ? `Réponse souhaitée avant le ${formatPlanningDateFr(summary.req.dueDate)}` : '',
      namesText ? `En attente (${summary.pendingMembers.length}) : ${namesText}` : ''
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showNotification({
        title: 'Relance copiée',
        message: `${summary.pendingMembers.length} membre${summary.pendingMembers.length > 1 ? 's' : ''} en attente.`,
        type: 'success'
      });
    } catch {
      showNotification({
        title: 'Copie impossible',
        message: 'Le presse-papiers n’est pas disponible sur ce navigateur.',
        type: 'error'
      });
    }
  };

  const filteredMatrixUsers = useMemo(() => {
    const q = matrixSearchQuery.trim();
    return sortedUsersByFirstName.filter(u => {
      const accs = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
      if (!matchesAnyAccessFilter(accs, matrixAccessFilters)) {
        return false;
      }
      const allSkills = [
        ...(u.instruments || []),
        ...(u.vocalRoles || []),
        ...(u.regieRoles || []),
        ...(u.vocalProfile?.voiceType ? [u.vocalProfile.voiceType] : [])
      ];
      if (!matchesAnySkillFilter(allSkills, matrixSkillFilters)) {
        return false;
      }
      const uTeams = planningTeamsByUid.get(u.uid) || [];
      if (
        !matchesAnyTeamFilter(
          uTeams.map(t => t.id),
          matrixTeamFilters
        )
      ) {
        return false;
      }
      if (q) {
        const formattedName = formatMemberDisplayName(u, '');
        const haystack = [
          formattedName,
          u.firstName,
          u.lastName,
          u.displayName,
          u.email,
          ...(u.instruments || []),
          ...(u.vocalRoles || []),
          ...(u.regieRoles || []),
          u.vocalProfile?.voiceType || '',
          ...uTeams.map(t => t.name),
          formatAccessSummary(accs)
        ].join(' ');
        if (!includesAllTokensIgnoreAccents(haystack, q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    sortedUsersByFirstName,
    currentGroup,
    matrixAccessFilters,
    matrixSkillFilters,
    matrixTeamFilters,
    matrixSearchQuery,
    planningTeamsByUid
  ]);

  const hasActiveMatrixFilter = Boolean(
    matrixAccessFilters.length > 0 ||
      matrixSkillFilters.length > 0 ||
      matrixTeamFilters.length > 0 ||
      matrixSearchQuery.trim()
  );

  const resetAllMatrixFilters = () => {
    setMatrixAccessFilters([]);
    setMatrixSkillFilters([]);
    setMatrixTeamFilters([]);
    setMatrixSearchQuery('');
  };

  const matrixTeamSections = useMemo(() => {
    const filteredUsersMap = new Map<string, UserProfile>(
      filteredMatrixUsers.map(u => [u.uid, u])
    );
    const sections: Array<{
      id: string;
      title: string;
      dotClass?: string;
      members: UserProfile[];
    }> = [];

    const teamsToShow =
      matrixTeamFilters.length > 0
        ? planningTeams.filter(t => matrixTeamFilters.includes(t.id))
        : planningTeams;

    for (const team of teamsToShow) {
      const seen = new Set<string>();
      const members: UserProfile[] = [];
      for (const tm of team.members || []) {
        if (seen.has(tm.uid)) continue;
        seen.add(tm.uid);
        const u = filteredUsersMap.get(tm.uid);
        if (u) members.push(u);
      }
      members.sort(compareMembersByFirstName);
      if (members.length > 0) {
        const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
        sections.push({
          id: team.id,
          title: team.name,
          dotClass: colorMeta.dotClass,
          members
        });
      }
    }

    if (matrixTeamFilters.length === 0) {
      const noTeamMembers = filteredMatrixUsers.filter(
        u => (planningTeamsByUid.get(u.uid) || []).length === 0
      );
      if (noTeamMembers.length > 0) {
        sections.push({
          id: '__no_team__',
          title: 'Sans équipe',
          members: noTeamMembers
        });
      }
    }

    return sections;
  }, [filteredMatrixUsers, matrixTeamFilters, planningTeams, planningTeamsByUid]);

  // Persist helper
  const persistSlotsForTarget = async (
    target: PlanningTarget,
    nextSlots: PlanningSlot[],
    extra?: Partial<
      Pick<
        PlanningAssignment,
        | 'title'
        | 'eventCategory'
        | 'callTime'
        | 'serviceTime'
        | 'location'
        | 'locationAddress'
        | 'rehearsalDate'
        | 'rehearsalTime'
        | 'rehearsalLocation'
        | 'notes'
        | 'teamPresetId'
        | 'teamPresetName'
        | 'teamPresetIds'
        | 'teamPresetNames'
        | 'recurrenceId'
        | 'recurrenceFrequency'
        | 'recurrenceUntil'
        | 'moments'
        | 'setlistId'
        | 'setlistName'
      >
    >,
    options?: { silent?: boolean }
  ) => {
    const validDate = target.hasValidDate ? target.date : todayIso;
    const resolvedTitle = extra?.title !== undefined ? extra.title : target.title;
    const resolvedMoments =
      extra?.moments !== undefined
        ? sanitizeDerouleSetlistMoments(extra.moments)
        : target.assignment?.moments;
    const resolvedSetlistId =
      extra?.setlistId !== undefined
        ? extra.setlistId
        : (target.setlist?.id ?? target.assignment?.setlistId ?? null);
    const resolvedSetlistName =
      extra?.setlistName !== undefined
        ? extra.setlistName
        : target.setlist
          ? (extra?.title !== undefined ? resolvedTitle : target.setlist.name)
          : (target.assignment?.setlistName ?? resolvedTitle);

    await savePlanningAssignment(
      {
        id: target.assignment?.id || target.id,
        eventType: target.eventType,
        eventCategory:
          extra?.eventCategory !== undefined
            ? extra.eventCategory
            : (target.assignment?.eventCategory ?? null),
        parentAssignmentId: target.parentAssignmentId ?? target.assignment?.parentAssignmentId ?? null,
        setlistId: resolvedSetlistId,
        setlistName: resolvedSetlistName,
        date: validDate,
        title: resolvedTitle,
        callTime: extra?.callTime !== undefined ? extra.callTime : target.assignment?.callTime,
        serviceTime: extra?.serviceTime !== undefined ? extra.serviceTime : target.assignment?.serviceTime,
        location: extra?.location !== undefined ? extra.location : target.assignment?.location,
        locationAddress:
          extra?.locationAddress !== undefined
            ? extra.locationAddress
            : target.assignment?.locationAddress,
        rehearsalDate: extra?.rehearsalDate !== undefined ? extra.rehearsalDate : target.assignment?.rehearsalDate,
        rehearsalTime: extra?.rehearsalTime !== undefined ? extra.rehearsalTime : target.assignment?.rehearsalTime,
        rehearsalLocation: extra?.rehearsalLocation !== undefined ? extra.rehearsalLocation : target.assignment?.rehearsalLocation,
        teamPresetId: extra?.teamPresetId !== undefined ? extra.teamPresetId : target.assignment?.teamPresetId ?? null,
        teamPresetName: extra?.teamPresetName !== undefined ? extra.teamPresetName : target.assignment?.teamPresetName ?? null,
        teamPresetIds: extra?.teamPresetIds !== undefined ? extra.teamPresetIds : target.assignment?.teamPresetIds ?? null,
        teamPresetNames: extra?.teamPresetNames !== undefined ? extra.teamPresetNames : target.assignment?.teamPresetNames ?? null,
        recurrenceId: extra?.recurrenceId !== undefined ? extra.recurrenceId : target.assignment?.recurrenceId ?? null,
        recurrenceFrequency:
          extra?.recurrenceFrequency !== undefined
            ? extra.recurrenceFrequency
            : target.assignment?.recurrenceFrequency ?? null,
        recurrenceUntil:
          extra?.recurrenceUntil !== undefined
            ? extra.recurrenceUntil
            : target.assignment?.recurrenceUntil ?? null,
        notes: extra?.notes !== undefined ? extra.notes : target.assignment?.notes,
        ...(resolvedMoments !== undefined ? { moments: resolvedMoments } : {}),
        slots: nextSlots
      },
      options
    );
  };

  const handleSaveDerouleForActiveTarget = async (nextEntries: PlanningMoment[]) => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal) return;
    const sanitized = sanitizeDerouleSetlistMoments(nextEntries);
    const primary = resolvePrimarySetlistFromDeroule(sanitized);
    await persistSlotsForTarget(
      activeTarget,
      activeTarget.slots,
      {
        moments: sanitized,
        setlistId: primary.setlistId,
        setlistName: primary.setlistName
      },
      { silent: true }
    );
    const nextStableTargetId = primary.setlistId || activeTarget.assignment?.id || activeTarget.id;
    if (selectedPlanningTargetId && selectedPlanningTargetId !== nextStableTargetId) {
      setSelectedPlanningTargetId(nextStableTargetId);
    }
  };

  const renameSingleTarget = async (target: PlanningTarget, nextTitle: string) => {
    if (target.setlist) {
      await updateSetlist(target.setlist.id, { name: nextTitle }, { silent: true });
    }
    if (!target.setlist || target.assignment) {
      await persistSlotsForTarget(target, target.slots, { title: nextTitle }, { silent: true });
    }
  };

  const applyRenameToSeriesScope = async (
    nextTitle: string,
    scope: 'this_only' | 'all_series'
  ) => {
    const cleanTitle = nextTitle.trim().slice(0, 200);
    if (
      !activeTarget ||
      !cleanTitle ||
      !canManagePlanning ||
      activeTarget.isReadOnlyLinkedRehearsal ||
      isSavingRecurrence
    ) {
      return;
    }
    const targets = findSeriesTargetsToAffect(allTargets, activeTarget, scope);
    setIsSavingRecurrence(true);
    try {
      for (const target of targets) {
        await renameSingleTarget(target, cleanTitle);
      }
      setPendingRename(null);
      setIsEditingDetails(false);
      showNotification(
        targets.length > 1
          ? `${targets.length} événement(s) de la série renommés.`
          : 'Nom de l’événement mis à jour.',
        'success'
      );
    } finally {
      setIsSavingRecurrence(false);
    }
  };

  const getLogisticsChanged = () => {
    if (!activeTarget) return false;
    const curCategory = (activeTarget.assignment?.eventCategory || '').trim();
    const curCallTime = normalizePlanningTimeFromEight(activeTarget.assignment?.callTime);
    const curServiceTime = normalizePlanningTimeFromEight(activeTarget.assignment?.serviceTime);
    const curLocation = (activeTarget.assignment?.location || '').trim();
    const curLocationAddress = (
      activeTarget.assignment?.locationAddress ||
      resolvePlanningLocationAddress(activeTarget.assignment?.location, null, planningLocations) ||
      ''
    ).trim();
    const curNotes = (activeTarget.assignment?.notes || '').trim();
    return (
      (activeTarget.eventType !== 'repetition' && detailEventCategory.trim() !== curCategory) ||
      detailCallTime.trim() !== curCallTime ||
      detailServiceTime.trim() !== curServiceTime ||
      detailLocation.trim() !== curLocation ||
      detailLocationAddress.trim() !== curLocationAddress ||
      detailNotes.trim() !== curNotes
    );
  };

  const resolveDetailDraftTitle = () => {
    if (!activeTarget) return '';
    const resolvedCategory =
      activeTarget.eventType === 'repetition' ? null : detailEventCategory.trim() || null;
    const fallbackTitle = buildDefaultPlanningEventTitle({
      eventCategory: resolvedCategory,
      eventType: activeTarget.eventType,
      serviceTime: detailServiceTime,
      callTime: detailCallTime
    });
    return (detailTitle.trim() || fallbackTitle).slice(0, 200);
  };

  const applyDetailsToSeriesScope = async (scope: 'this_only' | 'this_and_following') => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal || isSavingRecurrence) return;
    const cleanTitle = resolveDetailDraftTitle();
    if (!cleanTitle) return;
    const resolvedCategory =
      activeTarget.eventType === 'repetition' ? null : detailEventCategory.trim() || null;
    const titleChanged = cleanTitle !== activeTarget.title.trim();
    const patch = {
      ...(activeTarget.eventType !== 'repetition' ? { eventCategory: resolvedCategory } : {}),
      callTime: detailCallTime.trim(),
      serviceTime: detailServiceTime.trim(),
      location: detailLocation.trim(),
      locationAddress: detailLocationAddress.trim(),
      notes: detailNotes.trim()
    };

    if (scope === 'this_only') {
      setIsSavingRecurrence(true);
      try {
        if (titleChanged && activeTarget.setlist) {
          await updateSetlist(activeTarget.setlist.id, { name: cleanTitle }, { silent: true });
        }
        await persistSlotsForTarget(
          activeTarget,
          activeTarget.slots,
          { ...patch, ...(titleChanged ? { title: cleanTitle } : {}) },
          { silent: true }
        );
        setIsSeriesEditScopeOpen(false);
        setIsEditingDetails(false);
        showNotification(titleChanged ? 'Événement mis à jour.' : 'Détails enregistrés.', 'success');
      } finally {
        setIsSavingRecurrence(false);
      }
      return;
    }

    const targets = findSeriesTargetsToAffect(allTargets, activeTarget, 'this_and_following');
    const renameAll = titleChanged && renameAllSeriesWithDetails;
    const fullSeriesTargets = renameAll
      ? findSeriesTargetsToAffect(allTargets, activeTarget, 'all_series')
      : [];
    const followingIdSet = new Set(targets.map(t => t.id));

    setIsSavingRecurrence(true);
    try {
      for (const target of targets) {
        if (titleChanged && target.setlist) {
          await updateSetlist(target.setlist.id, { name: cleanTitle }, { silent: true });
        }
        await persistSlotsForTarget(
          target,
          target.slots,
          { ...patch, ...(titleChanged ? { title: cleanTitle } : {}) },
          { silent: true }
        );
      }
      if (renameAll) {
        for (const target of fullSeriesTargets) {
          if (!followingIdSet.has(target.id)) {
            await renameSingleTarget(target, cleanTitle);
          }
        }
      }
      setIsSeriesEditScopeOpen(false);
      setIsEditingDetails(false);
      showNotification(`${targets.length} événement(s) de la série mis à jour.`, 'success');
    } finally {
      setIsSavingRecurrence(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal) return;
    const cleanTitle = resolveDetailDraftTitle();
    if (!cleanTitle) return;
    const titleChanged = cleanTitle !== activeTarget.title.trim();
    const logisticsChanged = getLogisticsChanged();

    if (activeTarget.eventType === 'louange' && activeTarget.assignment?.recurrenceId) {
      if (titleChanged && !logisticsChanged) {
        if (allSeriesTargets.length > 1) {
          setPendingRename({ title: cleanTitle });
          return;
        }
        await applyRenameToSeriesScope(cleanTitle, 'this_only');
        return;
      }
      if (followingSeriesTargets.length > 1) {
        setRenameAllSeriesWithDetails(false);
        setIsSeriesEditScopeOpen(true);
        return;
      }
    }
    await applyDetailsToSeriesScope('this_only');
  };

  const handleMakeActiveTargetRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !activeTarget ||
      activeTarget.eventType !== 'louange' ||
      !activeTarget.hasValidDate ||
      !canManagePlanning ||
      isSavingRecurrence
    ) {
      return;
    }
    const until = makeRecUntil;
    if (!until || until <= activeTarget.date) {
      showNotification('Choisissez une date de fin postérieure à cet événement.', 'error');
      return;
    }

    const { dates } = makeRecCandidateDates;
    const recurrenceId =
      activeTarget.assignment?.recurrenceId ||
      `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    setIsSavingRecurrence(true);
    try {
      await persistSlotsForTarget(
        activeTarget,
        activeTarget.slots,
        {
          recurrenceId,
          recurrenceFrequency: makeRecFreq,
          recurrenceUntil: until
        },
        { silent: true }
      );

      const shouldCreateSetlist = makeRecCreateSetlist && canManageSetlists;
      const sourceNotes = activeTarget.assignment?.notes?.trim() || '';

      for (const occDate of dates) {
        const createdSetlistId = shouldCreateSetlist
          ? await createSetlist({
              name: activeTarget.title,
              date: occDate,
              songIds: [],
              notes: sourceNotes.slice(0, 5000),
              targetDuration: 25
            })
          : '';
        const occMoments = createdSetlistId
          ? [buildDerouleSetlistEntry({ id: createdSetlistId, name: activeTarget.title }, 0)]
          : [];
        await savePlanningAssignment(
          {
            eventType: 'louange',
            eventCategory: activeTarget.assignment?.eventCategory ?? null,
            parentAssignmentId: null,
            setlistId: createdSetlistId || null,
            setlistName: createdSetlistId ? activeTarget.title : null,
            date: occDate,
            title: activeTarget.title,
            callTime: activeTarget.assignment?.callTime || undefined,
            serviceTime: activeTarget.assignment?.serviceTime || undefined,
            location: activeTarget.assignment?.location || undefined,
            locationAddress: activeTarget.assignment?.locationAddress || undefined,
            teamPresetId: null,
            teamPresetName: null,
            teamPresetIds: null,
            teamPresetNames: null,
            recurrenceId,
            recurrenceFrequency: makeRecFreq,
            recurrenceUntil: until,
            notes: sourceNotes || undefined,
            moments: occMoments,
            slots: []
          },
          { silent: true }
        );
      }

      setIsMakeRecurringOpen(false);
      showNotification(
        dates.length > 0
          ? `Série créée : ${dates.length} nouvelle(s) date(s) ajoutée(s) sans intégrants ni répétitions.`
          : 'Paramètres de récurrence enregistrés sur cet événement.',
        'success'
      );
    } finally {
      setIsSavingRecurrence(false);
    }
  };

  const handleDeleteSeriesScope = async (scope: 'this_only' | 'this_and_following') => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal || isSavingRecurrence) return;
    const targets = findSeriesTargetsToAffect(allTargets, activeTarget, scope);
    if (targets.length === 0) return;

    setIsSavingRecurrence(true);
    try {
      for (const t of targets) {
        if (t.assignment?.id) {
          await deletePlanningAssignment(t.assignment.id);
        }
        if (t.setlist?.id && canManageSetlists) {
          await deleteSetlist(t.setlist.id);
        }
      }
      setIsSeriesDeleteModalOpen(false);
      setConfirmDeletePlanId(null);
      setSelectedPlanningTargetId(null);
      showNotification(
        targets.length > 1
          ? `${targets.length} événement(s) de la série supprimé(s).`
          : 'Événement supprimé.',
        'info'
      );
    } finally {
      setIsSavingRecurrence(false);
    }
  };

  const ensureParentLouangeAssignmentId = async (target: PlanningTarget): Promise<string> => {
    if (target.assignment?.id) return target.assignment.id;
    const validDate = target.hasValidDate ? target.date : todayIso;
    return await savePlanningAssignment(
      {
        id: target.id,
        eventType: 'louange',
        parentAssignmentId: null,
        setlistId: target.setlist?.id ?? null,
        setlistName: target.setlist?.name ?? target.title,
        date: validDate,
        title: target.title,
        slots: target.slots
      },
      { silent: true }
    );
  };

  const jumpToPlanningTarget = (target: PlanningTarget) => {
    if (target.hasValidDate) {
      const [y, m] = target.date.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(target.date);
    }
    setSelectedPlanningTargetId(target.id);
    setDrawerTab('team');
    setIsDayDrawerOpen(true);
  };

  const handleCreateLinkedRehearsal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget || activeTarget.eventType !== 'louange' || !canManagePlanning) return;
    if (!isValidIsoDate(inlineRehDate)) return;

    const parentId = await ensureParentLouangeAssignmentId(activeTarget);
    const syncPatch = buildLinkedRehearsalSyncPatch({
      title: activeTarget.title,
      setlistId: activeTarget.setlist?.id ?? activeTarget.assignment?.setlistId ?? null,
      setlistName: activeTarget.setlist?.name ?? activeTarget.assignment?.setlistName ?? null,
      teamPresetId: activeTarget.assignment?.teamPresetId ?? null,
      teamPresetName: activeTarget.assignment?.teamPresetName ?? null,
      teamPresetIds: activeTarget.assignment?.teamPresetIds ?? null,
      teamPresetNames: activeTarget.assignment?.teamPresetNames ?? null,
      slots: activeTarget.slots
    });

    await savePlanningAssignment(
      {
        eventType: 'repetition',
        parentAssignmentId: parentId,
        date: inlineRehDate.trim(),
        serviceTime: inlineRehTime.trim() || undefined,
        location: inlineRehLocation.trim() || undefined,
        locationAddress: inlineRehLocationAddress.trim() || undefined,
        notes: inlineRehNotes.trim() || undefined,
        ...syncPatch
      },
      { silent: true }
    );

    setIsAddingRehearsalInline(false);
    setInlineRehTime('19:30');
    setInlineRehLocation('');
    setInlineRehLocationAddress('');
    setInlineRehNotes('');
    showNotification('Répétition créée et synchronisée.', 'success');
  };

  const handleSaveEditedRehearsal = async (e: React.FormEvent, rehearsalTarget: PlanningTarget) => {
    e.preventDefault();
    if (!canManagePlanning || !rehearsalTarget.assignment || !isValidIsoDate(editRehDate)) return;
    await savePlanningAssignment(
      {
        ...rehearsalTarget.assignment,
        date: editRehDate.trim(),
        serviceTime: editRehTime.trim(),
        location: editRehLocation.trim(),
        locationAddress: editRehLocationAddress.trim(),
        notes: editRehNotes.trim()
      },
      { silent: true }
    );
    setEditingRehearsalId(null);
    showNotification('Répétition mise à jour.', 'success');
  };

  const handleDeleteLinkedRehearsal = async (rehearsalId: string) => {
    if (!canManagePlanning) return;
    await deletePlanningAssignment(rehearsalId);
    setConfirmDeleteRehearsalId(null);
  };

  const openInlineAddForPole = (pole: PlanningPole) => {
    setAddingPole(pole);
    setSlotExternalMode(false);
    setSlotCustomName('');
    setSelectedSlotInstrument('');
    setSlotRoleLabel('');
    setShowAllMembersForInstrument(false);
    setShowExtraInstrumentChoices(false);
    setShowOtherTeamsMembers(false);
  };

  const handleSelectSlotInstrument = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    setSelectedSlotInstrument(clean);
    setSlotRoleLabel(clean);
    setShowAllMembersForInstrument(false);
  };

  const handleShowAllMembersWithoutSkill = () => {
    setSelectedSlotInstrument('');
    setShowAllMembersForInstrument(true);
  };

  const handleBackToInstrumentStep = () => {
    setSelectedSlotInstrument('');
    setShowAllMembersForInstrument(false);
    setSlotRoleLabel('');
  };

  const handleQuickAssignSlotMember = async (user: UserProfile) => {
    if (!activeTarget || !addingPole || !canManagePlanning) return;
    const memberName = formatMemberDisplayName(user, user.email || 'Membre');
    const roleLabel =
      selectedSlotInstrument.trim() ||
      slotRoleLabel.trim() ||
      suggestRoleLabelForMemberInPole(user, addingPole, poleMetaMap[addingPole].suggestedRoles) ||
      poleMetaMap[addingPole].suggestedRoles[0] ||
      'Autre';

    const newSlot: PlanningSlot = {
      id: `slot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      uid: user.uid,
      memberName,
      pole: addingPole,
      roleLabel,
      status: 'assigned'
    };

    await persistSlotsForTarget(activeTarget, [...activeTarget.slots, newSlot]);
    setAddingPole(null);
    setSlotCustomName('');
    showNotification(`${memberName} affecté (${roleLabel}).`, 'success');
  };

  const handleConfirmAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget || !addingPole || !canManagePlanning || !slotExternalMode) return;

    const memberName = slotCustomName.trim();
    if (!memberName) return;

    const roleLabel =
      slotRoleLabel.trim() ||
      selectedSlotInstrument.trim() ||
      poleMetaMap[addingPole].suggestedRoles[0] ||
      'Autre';
    const newSlot: PlanningSlot = {
      id: `slot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      uid: null,
      memberName,
      pole: addingPole,
      roleLabel,
      status: 'assigned'
    };

    await persistSlotsForTarget(activeTarget, [...activeTarget.slots, newSlot]);
    setAddingPole(null);
    setSlotCustomName('');
    showNotification(`${memberName} affecté (${roleLabel}).`, 'success');
  };

  const handleRemoveSlot = async (slotId: string) => {
    if (!activeTarget || !canManagePlanning) return;
    await persistSlotsForTarget(activeTarget, activeTarget.slots.filter(s => s.id !== slotId));
  };

  const handleSaveSlotRole = async (slotId: string) => {
    if (!activeTarget || !canManagePlanning) return;
    const trimmed = editingSlotRole.trim();
    if (!trimmed) {
      setEditingSlotId(null);
      return;
    }
    await persistSlotsForTarget(
      activeTarget,
      activeTarget.slots.map(s => (s.id === slotId ? { ...s, roleLabel: trimmed } : s))
    );
    setEditingSlotId(null);
  };

  const fillEmptyLocationOnLinkedRehearsals = async (
    target: PlanningTarget,
    team: PlanningTeam | null
  ) => {
    if (!team || !team.defaultLocation?.trim()) return;
    const linked = findLinkedRehearsalAssignments(planningAssignments, [
      target.id,
      target.assignment?.id,
      target.setlist?.id
    ]);
    for (const child of linked) {
      const patch = resolveTeamDefaultLocationPatch(
        child.location,
        child.locationAddress,
        team,
        planningLocations
      );
      if (!patch.applied) continue;
      await savePlanningAssignment(
        {
          ...child,
          location: patch.location,
          locationAddress: patch.locationAddress || null
        },
        { silent: true }
      );
    }
  };

  const handleApplyTeamToTarget = async (
    target: PlanningTarget,
    team: PlanningTeam,
    mode: 'append' | 'replace'
  ) => {
    if (!canManagePlanning) return;
    const merged = mergeTeamMembersIntoSlots(target.slots, team.members, mode);
    const locPatch = resolveTeamDefaultLocationPatch(
      target.assignment?.location,
      target.assignment?.locationAddress,
      team,
      planningLocations
    );
    const currentTeamInfo = resolveAssignmentTeams(target.assignment, planningTeams);
    const nextIds =
      mode === 'replace'
        ? [team.id]
        : currentTeamInfo.ids.includes(team.id)
          ? currentTeamInfo.ids
          : [...currentTeamInfo.ids, team.id];
    const nextNames =
      mode === 'replace'
        ? [team.name]
        : nextIds
            .map((id, idx) => planningTeams.find(t => t.id === id)?.name || (id === team.id ? team.name : currentTeamInfo.names[idx] || ''))
            .filter(Boolean);
    await persistSlotsForTarget(target, merged, {
      teamPresetId: nextIds[0] ?? team.id,
      teamPresetName: nextNames[0] ?? team.name,
      teamPresetIds: nextIds,
      teamPresetNames: nextNames,
      ...(locPatch.applied
        ? { location: locPatch.location, locationAddress: locPatch.locationAddress || null }
        : {})
    });
    await fillEmptyLocationOnLinkedRehearsals(target, team);
    setShowOtherTeamsMembers(false);
    showNotification(`Équipe « ${team.name} » appliquée.`, 'success');
  };

  const handleAssignTeamsToActiveTarget = async (teamIds: string[]) => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal) return;
    const teamsById = new Map(planningTeams.map(t => [t.id, t]));
    const selectedTeams = teamIds
      .map(id => teamsById.get(id))
      .filter((t): t is PlanningTeam => Boolean(t));
    const primaryTeam = selectedTeams[0] || null;
    const locPatch = resolveTeamDefaultLocationPatch(
      activeTarget.assignment?.location,
      activeTarget.assignment?.locationAddress,
      primaryTeam,
      planningLocations
    );
    await persistSlotsForTarget(activeTarget, activeTarget.slots, {
      teamPresetId: primaryTeam ? primaryTeam.id : null,
      teamPresetName: primaryTeam ? primaryTeam.name : null,
      teamPresetIds: selectedTeams.length > 0 ? selectedTeams.map(t => t.id) : null,
      teamPresetNames: selectedTeams.length > 0 ? selectedTeams.map(t => t.name) : null,
      ...(locPatch.applied
        ? { location: locPatch.location, locationAddress: locPatch.locationAddress || null }
        : {})
    });
    await fillEmptyLocationOnLinkedRehearsals(activeTarget, primaryTeam);
    setShowOtherTeamsMembers(false);
    showNotification(
      selectedTeams.length === 0
        ? 'Équipes retirées de l’événement.'
        : selectedTeams.length === 1
          ? `Équipe « ${selectedTeams[0].name} » assignée.`
          : `${selectedTeams.length} équipes assignées.`,
      'success'
    );
  };

  const handleSaveTargetAsTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget || !canManagePlanning) return;
    const trimmed = saveAsTeamName.trim();
    if (!trimmed) return;
    const members: PlanningTeamMember[] = activeTarget.slots
      .filter(s => Boolean(s.uid))
      .map(s => ({
        uid: s.uid!,
        displayName: resolveMemberDisplayNameByUid(s.uid, usersByUid, s.memberName, 'Membre'),
        pole: s.pole,
        roleLabel: s.roleLabel
      }));
    if (members.length === 0) {
      showNotification('Affectez au moins un membre du groupe.', 'info');
      return;
    }
    await createPlanningTeam({
      name: trimmed,
      description: activeTarget.title,
      members
    });
    setIsSaveAsTeamOpen(false);
    setSaveAsTeamName('');
  };

  const openEventTypesModal = () => {
    if (!isSuperAdmin) return;
    setIsEventTypesModalOpen(true);
  };

  const handleQuickCreateEventType = async (newType: string) => {
    const trimmed = newType.trim().slice(0, 80);
    if (!isSuperAdmin || !trimmed) return;
    if (planningEventTypesConfig.eventTypes.some(t => t.toLowerCase() === trimmed.toLowerCase())) return;
    await savePlanningEventTypesConfig([...planningEventTypesConfig.eventTypes, trimmed]);
  };

  const openCreateDateModal = (
    dateStr: string,
    options?: { defaultServiceTime?: string }
  ) => {
    const customTime = options?.defaultServiceTime?.trim() || '';
    const initialCategory = planningEventTypesConfig.eventTypes[0] || 'Culte';
    setNewPlanEventCategory(initialCategory);
    setNewPlanDerouleEntries([]);
    setNewPlanTitle('');
    setShowCustomTitleInput(false);
    setNewPlanDate(isValidIsoDate(dateStr) ? dateStr : todayIso);
    setNewPlanCallTime(customTime ? '' : '08:30');
    setNewPlanServiceTime(customTime || '10:00');
    setNewPlanLocation('');
    setNewPlanLocationAddress('');
    setNewPlanTeamIds([]);
    setNewPlanNotes('');
    setNewPlanCreateSetlist(true);
    setNewPlanRehearsalDrafts([]);
    setNewPlanIsRecurring(false);
    setNewPlanRecurrenceFreq('weekly');
    setNewPlanRecurrenceDuration('3m');
    setNewPlanRecurrenceCustomUntil('');
    setShowNewPlanDerouleSection(false);
    setShowNewPlanRecurrenceSection(false);
    setShowNewPlanRehearsalsSection(false);
    setIsCreatePlanOpen(true);
  };

  const handleNewPlanTeamsChange = (teamIds: string[]) => {
    setNewPlanTeamIds(teamIds);
    const primaryTeam = teamIds[0] ? planningTeams.find(t => t.id === teamIds[0]) || null : null;
    const locPatch = resolveTeamDefaultLocationPatch(
      newPlanLocation,
      newPlanLocationAddress,
      primaryTeam,
      planningLocations
    );
    if (locPatch.applied) {
      setNewPlanLocation(locPatch.location);
      setNewPlanLocationAddress(locPatch.locationAddress);
      const matchedLoc = findPlanningLocationByName(locPatch.location, planningLocations);
      if (matchedLoc) {
        if (matchedLoc.defaultCallTime) setNewPlanCallTime(normalizePlanningTimeFromEight(matchedLoc.defaultCallTime));
        if (matchedLoc.defaultServiceTime) setNewPlanServiceTime(normalizePlanningTimeFromEight(matchedLoc.defaultServiceTime));
      }
      setNewPlanRehearsalDrafts(prev =>
        prev.map(draft => {
          const draftPatch = resolveTeamDefaultLocationPatch(
            draft.location,
            draft.locationAddress,
            primaryTeam,
            planningLocations
          );
          if (!draftPatch.applied) return draft;
          const rehDefaults = resolveLocationRehearsalDefaults(
            draftPatch.location,
            draftPatch.locationAddress,
            planningLocations
          );
          return {
            ...draft,
            location: rehDefaults.location,
            locationAddress: rehDefaults.locationAddress,
            time: rehDefaults.time || draft.time
          };
        })
      );
    }
  };

  const handleCreateStandalonePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePlanning || !isValidIsoDate(newPlanDate)) return;

    const teamsById = new Map(planningTeams.map(t => [t.id, t]));
    const selectedNewTeams = newPlanTeamIds
      .map(id => teamsById.get(id))
      .filter((t): t is PlanningTeam => Boolean(t));
    const primaryNewTeam = selectedNewTeams[0] || null;

    if (isSavingRecurrence) return;
    const resolvedCategory =
      newPlanEventCategory.trim() || planningEventTypesConfig.eventTypes[0] || 'Culte';
    const autoDefaultTitle = buildDefaultPlanningEventTitle({
      eventCategory: resolvedCategory,
      eventType: 'louange',
      serviceTime: newPlanServiceTime,
      callTime: newPlanCallTime
    });
    const title = (newPlanTitle.trim() || autoDefaultTitle).slice(0, 200);
    const louangeLocPatch = resolveTeamDefaultLocationPatch(
      newPlanLocation,
      newPlanLocationAddress,
      primaryNewTeam,
      planningLocations
    );
    const shouldCreateSetlist = newPlanCreateSetlist && canManageSetlists;

    if (newPlanIsRecurring) {
      const until = newPlanRecurrenceUntil;
      const dates = newPlanRecurrenceDates;
      if (!until || dates.length === 0) {
        showNotification('Choisissez une date de fin valide pour la récurrence.', 'error');
        return;
      }

      const recurrenceId = `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      let firstTargetId = '';

      setIsSavingRecurrence(true);
      try {
        for (const occDate of dates) {
          const createdSetlistId = shouldCreateSetlist
            ? await createSetlist({
                name: title,
                date: occDate,
                songIds: [],
                notes: newPlanNotes.trim().slice(0, 5000),
                targetDuration: 25
              })
            : '';
          const occMoments = sanitizeDerouleSetlistMoments(
            createdSetlistId
              ? [buildDerouleSetlistEntry({ id: createdSetlistId, name: title }, 0), ...newPlanDerouleEntries]
              : newPlanDerouleEntries
          );
          const occPrimary = resolvePrimarySetlistFromDeroule(occMoments);
          const createdId = await savePlanningAssignment(
            {
              eventType: 'louange',
              eventCategory: resolvedCategory,
              parentAssignmentId: null,
              setlistId: occPrimary.setlistId,
              setlistName: occPrimary.setlistName,
              date: occDate,
              title,
              callTime: newPlanCallTime.trim() || undefined,
              serviceTime: newPlanServiceTime.trim() || undefined,
              location: louangeLocPatch.location || undefined,
              locationAddress: louangeLocPatch.locationAddress || undefined,
              teamPresetId: null,
              teamPresetName: null,
              teamPresetIds: null,
              teamPresetNames: null,
              recurrenceId,
              recurrenceFrequency: newPlanRecurrenceFreq,
              recurrenceUntil: until,
              notes: newPlanNotes.trim() || undefined,
              moments: occMoments,
              slots: []
            },
            { silent: true }
          );
          if (!firstTargetId) {
            firstTargetId = occPrimary.setlistId || createdId;
          }
        }

        const firstDate = dates[0];
        const [y, m] = firstDate.split('-').map(Number);
        setCalYear(y);
        setCalMonth(m - 1);
        setSelectedDate(firstDate);
        if (firstTargetId) setSelectedPlanningTargetId(firstTargetId);
        setIsCreatePlanOpen(false);
        setIsDayDrawerOpen(true);
        setNewPlanRehearsalDrafts([]);
        setNewPlanIsRecurring(false);
        showNotification(
          `${dates.length} événement(s) récurrent(s) créé(s)${shouldCreateSetlist ? ' avec setlists' : ''}.`,
          'success'
        );
      } finally {
        setIsSavingRecurrence(false);
      }
      return;
    }

    const createdSetlistId = shouldCreateSetlist
      ? await createSetlist({
          name: title,
          date: newPlanDate,
          songIds: [],
          notes: newPlanNotes.trim().slice(0, 5000),
          targetDuration: 25
        })
      : '';
    const preparedMoments = sanitizeDerouleSetlistMoments(
      createdSetlistId
        ? [buildDerouleSetlistEntry({ id: createdSetlistId, name: title }, 0), ...newPlanDerouleEntries]
        : newPlanDerouleEntries
    );
    const primarySetlist = resolvePrimarySetlistFromDeroule(preparedMoments);
    const linkedSetlistId = primarySetlist.setlistId;
    const linkedSetlistName = primarySetlist.setlistName;

    const createdId = await savePlanningAssignment(
      {
        eventType: 'louange',
        eventCategory: resolvedCategory,
        parentAssignmentId: null,
        setlistId: linkedSetlistId,
        setlistName: linkedSetlistName,
        date: newPlanDate,
        title,
        callTime: newPlanCallTime.trim() || undefined,
        serviceTime: newPlanServiceTime.trim() || undefined,
        location: louangeLocPatch.location || undefined,
        locationAddress: louangeLocPatch.locationAddress || undefined,
        teamPresetId: primaryNewTeam?.id ?? null,
        teamPresetName: primaryNewTeam?.name ?? null,
        teamPresetIds: selectedNewTeams.length > 0 ? selectedNewTeams.map(t => t.id) : null,
        teamPresetNames: selectedNewTeams.length > 0 ? selectedNewTeams.map(t => t.name) : null,
        notes: newPlanNotes.trim() || undefined,
        moments: preparedMoments,
        slots: []
      },
      { silent: true }
    );

    const validRehearsals = newPlanRehearsalDrafts.filter(d => isValidIsoDate(d.date));
    for (const draft of validRehearsals) {
      const draftLocPatch = resolveTeamDefaultLocationPatch(
        draft.location || louangeLocPatch.location,
        draft.locationAddress || louangeLocPatch.locationAddress,
        primaryNewTeam,
        planningLocations
      );
      await savePlanningAssignment(
        {
          eventType: 'repetition',
          parentAssignmentId: createdId,
          setlistId: linkedSetlistId,
          setlistName: linkedSetlistName,
          date: draft.date,
          title: formatLinkedRehearsalTitle(title),
          serviceTime: draft.time.trim() || undefined,
          location: draftLocPatch.location || undefined,
          locationAddress: draftLocPatch.locationAddress || undefined,
          teamPresetId: primaryNewTeam?.id ?? null,
          teamPresetName: primaryNewTeam?.name ?? null,
          teamPresetIds: selectedNewTeams.length > 0 ? selectedNewTeams.map(t => t.id) : null,
          teamPresetNames: selectedNewTeams.length > 0 ? selectedNewTeams.map(t => t.name) : null,
          slots: []
        },
        { silent: true }
      );
    }

    const [y, m] = newPlanDate.split('-').map(Number);
    setCalYear(y);
    setCalMonth(m - 1);
    setSelectedDate(newPlanDate);
    setSelectedPlanningTargetId(createdSetlistId || createdId);
    setIsCreatePlanOpen(false);
    setIsDayDrawerOpen(true);
    setNewPlanRehearsalDrafts([]);
    showNotification(
      validRehearsals.length > 0
        ? `Louange « ${title} »${createdSetlistId ? ', setlist' : ''} et ${validRehearsals.length} répétition(s) créées.`
        : createdSetlistId
          ? `Louange « ${title} » et sa setlist créées.`
          : `Louange « ${title} » enregistrée.`,
      'success'
    );
  };

  const cycleMyAvailability = async (dateStr: string) => {
    if (!currentUser || isGuest || !isValidIsoDate(dateStr)) return;
    const existing = myAvailByDate.get(dateStr);
    const nextStatus = getNextAvailabilityStatus(existing?.status);
    if (!nextStatus) {
      if (existing) await deletePlanningAvailability(existing.id);
      return;
    }
    await setPlanningAvailability({
      date: dateStr,
      status: nextStatus,
      preferredPoles: existing?.preferredPoles,
      note: existing?.note
    });
  };

  const toggleMyAvailabilityStatus = async (dateStr: string, status: PlanningAvailabilityStatus) => {
    if (!currentUser || isGuest || !isValidIsoDate(dateStr)) return;
    const existing = myAvailByDate.get(dateStr);
    if (existing?.status === status) {
      await deletePlanningAvailability(existing.id);
      return;
    }
    await setPlanningAvailability({
      date: dateStr,
      status,
      preferredPoles: existing?.preferredPoles,
      note: existing?.note
    });
  };

  const renderPersonalAvailabilityEditor = (dateStr: string) => {
    if (!currentUser || isGuest || !isValidIsoDate(dateStr)) return null;
    const av = myAvailByDate.get(dateStr);
    const currentStatus = av?.status;
    const currentStatusMeta = currentStatus ? AVAILABILITY_STATUS_META[currentStatus] : null;
    const isEditingNote = editingNoteDate === dateStr;

    const cardThemeClass =
      currentStatus === 'available'
        ? 'border-emerald-300/80 dark:border-emerald-700/45 bg-emerald-50/55 dark:bg-emerald-950/15'
        : currentStatus === 'maybe'
        ? 'border-amber-300/80 dark:border-amber-700/45 bg-amber-50/55 dark:bg-amber-950/15'
        : currentStatus === 'unavailable'
        ? 'border-slate-300/90 dark:border-zinc-700/60 bg-slate-100/75 dark:bg-zinc-900/45'
        : 'border-slate-200 dark:border-[#26262E] bg-[#F8FAFC] dark:bg-[#16161B]';

    const dividerThemeClass =
      currentStatus === 'available'
        ? 'border-emerald-200/70 dark:border-emerald-800/35'
        : currentStatus === 'maybe'
        ? 'border-amber-200/70 dark:border-amber-800/35'
        : currentStatus === 'unavailable'
        ? 'border-slate-200/90 dark:border-zinc-800'
        : 'border-slate-200/80 dark:border-[#24242C]';

    const headerIconClass =
      currentStatus === 'available'
        ? 'text-emerald-600 dark:text-emerald-400'
        : currentStatus === 'maybe'
        ? 'text-amber-600 dark:text-amber-400'
        : currentStatus === 'unavailable'
        ? 'text-slate-500 dark:text-zinc-400'
        : 'text-slate-500 dark:text-gray-400';

    return (
      <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3.5 transition-colors ${cardThemeClass}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-1.5 text-xs flex-wrap">
            <UserCheck className={`w-3.5 h-3.5 shrink-0 ${headerIconClass}`} />
            <span className="font-semibold text-slate-900 dark:text-white">
              Ma disponibilité
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-gray-500">·</span>
            <span
              className={
                currentStatusMeta
                  ? `font-semibold ${currentStatusMeta.textClass}`
                  : 'font-medium text-slate-500 dark:text-gray-400'
              }
            >
              {currentStatusMeta ? currentStatusMeta.label : 'Non renseignée'}
            </span>
          </div>

          {av && (
            <button
              type="button"
              onClick={() => void deletePlanningAvailability(av.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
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
            const active = currentStatus === status;
            const StatusIcon =
              status === 'available' ? Check : status === 'maybe' ? HelpCircle : Ban;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => void toggleMyAvailabilityStatus(dateStr, status)}
                className={`min-h-[44px] px-2 py-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? meta.activeButtonClass
                    : 'bg-white/85 dark:bg-[#1C1C22] border-slate-200/90 dark:border-[#2C2C36] text-slate-700 dark:text-gray-300 hover:border-slate-300 dark:hover:border-[#3E3E4A] hover:bg-white dark:hover:bg-[#22222A]'
                }`}
              >
                <StatusIcon className="w-4 h-4 shrink-0" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className={`pt-3 border-t space-y-2.5 text-xs ${dividerThemeClass}`}>
          {isEditingNote ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await setPlanningAvailability({
                  date: dateStr,
                  status: av?.status || 'available',
                  preferredPoles: av?.preferredPoles,
                  note: noteDraft.trim() || undefined
                });
                setEditingNoteDate(null);
              }}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditingNoteDate(null);
                }}
                placeholder="Précision, horaire..."
                maxLength={300}
                autoFocus
                className="flex-1 bg-white dark:bg-[#1C1C1E] border border-blue-500 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                OK
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingNoteDate(dateStr);
                setNoteDraft(av?.note || '');
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/75 dark:bg-[#1C1C22]/80 border border-slate-200/80 dark:border-[#2A2A32] hover:border-blue-500/40 text-xs text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">
                {av?.note ? `Note : « ${av.note} »` : 'Ajouter une précision / horaire...'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const handleToggleMemberAvailabilityStatus = async (
    user: UserProfile,
    status: PlanningAvailabilityStatus,
    existing?: PlanningAvailability
  ) => {
    if (!detailDate || !isValidIsoDate(detailDate)) return;
    const canEditThisMember = canManagePlanning || Boolean(currentUser?.uid && user.uid === currentUser.uid);
    if (!canEditThisMember) return;

    if (existing?.status === status) {
      await deletePlanningAvailability(existing.id);
      return;
    }

    await setPlanningAvailability({
      date: detailDate,
      status,
      preferredPoles: existing?.preferredPoles,
      note: existing?.note,
      targetUid: user.uid,
      targetDisplayName: formatMemberDisplayName(user, user.email || 'Membre')
    });
  };

  const handleSetMatrixMemberAvailability = async (
    user: UserProfile,
    date: string,
    status: PlanningAvailabilityStatus | null,
    existing?: PlanningAvailability
  ) => {
    if (!date || !isValidIsoDate(date)) return;
    const canEditThisMember = canManagePlanning || Boolean(currentUser?.uid && user.uid === currentUser.uid);
    if (!canEditThisMember) return;

    if (status === null) {
      if (existing) {
        await deletePlanningAvailability(existing.id);
      }
      return;
    }

    await setPlanningAvailability({
      date,
      status,
      preferredPoles: existing?.preferredPoles,
      note: existing?.note,
      targetUid: user.uid,
      targetDisplayName: formatMemberDisplayName(user, user.email || 'Membre')
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 text-slate-900 dark:text-[#E0E0E0]">
      {/* Concise Sub-tabs & Availability Request Controls */}
      {canManagePlanning && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAvailRequestModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shadow-xs"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Demander disponibilités</span>
              </button>

              {availabilityRequestSummaries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsRequestsPanelOpen(prev => {
                      const next = !prev;
                      if (next && !expandedRequestId && availabilityRequestSummaries[0]) {
                        setExpandedRequestId(availabilityRequestSummaries[0].req.id);
                      }
                      return next;
                    });
                  }}
                  aria-expanded={isRequestsPanelOpen}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    isRequestsPanelOpen
                      ? 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-blue-500 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200 hover:border-slate-300 dark:hover:border-[#3A3A46]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Suivi ({activeRequestsCount > 0 ? activeRequestsCount : availabilityRequestSummaries.length})
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-gray-400 transition-transform duration-150 ${
                      isRequestsPanelOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-[#111112] p-1 rounded-lg border border-slate-200 dark:border-[#222224] self-start sm:self-auto max-w-full overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => {
                  setSubTab('planning');
                  setIsDayDrawerOpen(false);
                }}
                className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  subTab === 'planning'
                    ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border-slate-300 dark:border-[#333]'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-[#18181B]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Calendrier</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSubTab('matrix');
                  setIsDayDrawerOpen(false);
                }}
                className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  subTab === 'matrix'
                    ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border-slate-300 dark:border-[#333]'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-[#18181B]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Matrice</span>
              </button>
            </div>
          </div>

          {isRequestsPanelOpen && availabilityRequestSummaries.length > 0 && (
            <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#1E1E24]">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Demandes de disponibilités ({availabilityRequestSummaries.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRequestsPanelOpen(false)}
                  className="px-2 py-1 rounded-md bg-[#F4F6F9] dark:bg-[#18181C] border border-slate-200 dark:border-[#2A2A32] text-[11px] font-semibold text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Masquer
                </button>
              </div>

              <div className="space-y-2">
                {availabilityRequestSummaries.map(summary => {
                  const isExpanded = expandedRequestId === summary.req.id;
                  const isConfirmDelete = confirmDeleteReqId === summary.req.id;
                  return (
                    <div
                      key={summary.req.id}
                      className={`rounded-lg border transition-colors ${
                        summary.hasFutureDate
                          ? 'bg-[#F8FAFC] dark:bg-[#151519] border-slate-200 dark:border-[#26262E]'
                          : 'bg-slate-50/70 dark:bg-[#131316] border-slate-200/80 dark:border-[#202026] opacity-85'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRequestId(prev => (prev === summary.req.id ? null : summary.req.id))
                        }
                        className="w-full px-3 py-2.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {summary.req.title}
                            </span>
                            {!summary.hasFutureDate && (
                              <span className="text-[10px] font-semibold text-slate-500 dark:text-gray-400">
                                Passée
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                            <span>{summary.scopeLabel}</span>
                            <span>·</span>
                            <span>
                              {summary.reqDates.length} date{summary.reqDates.length > 1 ? 's' : ''}
                            </span>
                            {summary.req.dueDate && (
                              <>
                                <span>·</span>
                                <span>Échéance {formatPlanningDateFr(summary.req.dueDate)}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-2 min-w-[120px]">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-[#27272F] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                                style={{ width: `${summary.completionPct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 dark:text-gray-200">
                              {summary.completeCount}/{summary.totalMembers}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 border-t border-slate-200/80 dark:border-[#22222A] space-y-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {summary.reqDates.map(d => (
                              <span
                                key={`${summary.req.id}-${d}`}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1B1B21] border border-slate-200 dark:border-[#2C2C36] text-[11px] font-medium text-slate-700 dark:text-gray-300 tabular-nums"
                              >
                                {formatPlanningDateFr(d)}
                              </span>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-nums">
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {summary.completeCount} complet{summary.completeCount > 1 ? 's' : ''}
                            </span>
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              {summary.partialCount} partiel{summary.partialCount > 1 ? 's' : ''}
                            </span>
                            <span className="text-slate-600 dark:text-gray-400 font-semibold">
                              {summary.missingCount} sans réponse
                            </span>
                          </div>

                          {summary.pendingMembers.length > 0 && (
                            <div className="space-y-1.5">
                              {(() => {
                                const withoutPhoneCount = summary.pendingMembers.filter(
                                  p => !buildWhatsAppHref(p.user.phone)
                                ).length;
                                return (
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                                      En attente ({summary.pendingMembers.length}) :
                                    </div>
                                    {withoutPhoneCount > 0 && (
                                      <span className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                                        {withoutPhoneCount} sans téléphone renseigné
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                {summary.pendingMembers.map(({ user, answered, total, missingDates }) => {
                                  const displayName = formatMemberDisplayName(user);
                                  const firstName = (user.firstName || '').trim() || displayName.split(' ')[0] || '';
                                  const greeting = firstName ? `Salut ${firstName},` : 'Bonjour,';
                                  const missingDatesText = missingDates
                                    .map(d => formatPlanningDateFr(d))
                                    .join(', ');
                                  const waMessage = [
                                    `${greeting} petit rappel pour « ${summary.req.title} ».`,
                                    missingDatesText
                                      ? `Peux-tu renseigner tes disponibilités pour : ${missingDatesText} ?`
                                      : '',
                                    summary.req.dueDate
                                      ? `Idéalement avant le ${formatPlanningDateFr(summary.req.dueDate)}.`
                                      : '',
                                    'Merci !'
                                  ]
                                    .filter(Boolean)
                                    .join(' ');
                                  const waHref = buildWhatsAppHref(user.phone, waMessage);

                                  return (
                                    <span
                                      key={`${summary.req.id}-pending-${user.uid}`}
                                      className="px-2 py-1 rounded-md bg-white dark:bg-[#1B1B21] border border-slate-200 dark:border-[#2C2C36] text-[11px] text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5"
                                    >
                                      <span className="truncate max-w-[140px]">{displayName}</span>
                                      <span className="font-mono tabular-nums text-[10px] text-amber-600 dark:text-amber-400">
                                        {answered}/{total}
                                      </span>
                                      {waHref && (
                                        <a
                                          href={waHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={`Relancer ${displayName} sur WhatsApp`}
                                          aria-label={`Relancer ${displayName} sur WhatsApp`}
                                          className="ml-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 transition-colors shrink-0"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          <span>WhatsApp</span>
                                        </a>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            {summary.pendingMembers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleCopyPendingReminder(summary)}
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1B1B21] border border-slate-300 dark:border-[#32323D] hover:border-blue-500/60 text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>Copier la relance</span>
                              </button>
                            )}

                            {isConfirmDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteAvailabilityRequest(summary.req.id);
                                    setConfirmDeleteReqId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                                >
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReqId(null)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1B1B21] border border-slate-300 dark:border-[#32323D] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReqId(summary.req.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1B1B21] border border-slate-300 dark:border-[#32323D] hover:border-rose-500/60 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-semibold text-slate-700 dark:text-gray-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Supprimer</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 1: CALENDRIER ==================== */}
      {subTab === 'planning' && (
        <PlanningCalendarSection
          activeTarget={activeTarget}
          calMonth={calMonth}
          calYear={calYear}
          calendarCells={calendarCells}
          calendarMenuRef={calendarMenuRef}
          canFilterMyServices={canFilterMyServices}
          canManagePlanning={canManagePlanning}
          canManageSetlists={canManageSetlists}
          currentUser={currentUser}
          cycleMyAvailability={cycleMyAvailability}
          effectiveCalendarScope={effectiveCalendarScope}
          handleGoToday={handleGoToday}
          handleNextMonth={handleNextMonth}
          handlePrevMonth={handlePrevMonth}
          handleSelectDate={handleSelectDate}
          isCalendarMenuOpen={isCalendarMenuOpen}
          isGuest={isGuest}
          isMonthPickerOpen={isMonthPickerOpen}
          monthPickerRef={monthPickerRef}
          myAvailByDate={myAvailByDate}
          openCreateDateModal={openCreateDateModal}
          openExportModal={openExportModal}
          pickerYear={pickerYear}
          planningConflicts={planningConflicts}
          rehearsalsByDate={rehearsalsByDate}
          selectedDate={selectedDate}
          setCalMonth={setCalMonth}
          setCalYear={setCalYear}
          setCalendarScope={setCalendarScope}
          setEditingNoteDate={setEditingNoteDate}
          setEventPickerDate={setEventPickerDate}
          setIsCalendarMenuOpen={setIsCalendarMenuOpen}
          setIsDayDrawerOpen={setIsDayDrawerOpen}
          setIsLocationsModalOpen={setIsLocationsModalOpen}
          setIsMonthPickerOpen={setIsMonthPickerOpen}
          setPickerYear={setPickerYear}
          setSelectedDate={setSelectedDate}
          setSelectedPlanningTargetId={setSelectedPlanningTargetId}
          targetsByDate={targetsByDate}
          todayIso={todayIso}
          todayM={todayM}
          todayY={todayY}
          undatedTargets={undatedTargets}
          yearOptions={yearOptions}
        />
      )}

      {/* ==================== SUB-TAB 2: MATRICE DISPONIBILITÉS (RESPONSABLES) ==================== */}
      <PlanningAvailabilityMatrix
        allUsers={allUsers}
        availabilitiesByDateUid={availabilitiesByDateUid}
        canManagePlanning={canManagePlanning}
        currentUserUid={currentUser?.uid}
        filteredMatrixUsers={filteredMatrixUsers}
        hasActiveMatrixFilter={hasActiveMatrixFilter}
        matrixAccessCounts={matrixAccessCounts}
        matrixAccessFilters={matrixAccessFilters}
        matrixAccessOptions={matrixAccessOptions}
        matrixSearchQuery={matrixSearchQuery}
        matrixSkillFilters={matrixSkillFilters}
        matrixSkillGroups={matrixSkillGroups}
        matrixTeamFilters={matrixTeamFilters}
        matrixTeamOptions={matrixTeamOptions}
        matrixTeamSections={matrixTeamSections}
        onSetMemberAvailability={handleSetMatrixMemberAvailability}
        planningTeams={planningTeams}
        resetAllMatrixFilters={resetAllMatrixFilters}
        setMatrixAccessFilters={setMatrixAccessFilters}
        setMatrixSearchQuery={setMatrixSearchQuery}
        setMatrixSkillFilters={setMatrixSkillFilters}
        setMatrixTeamFilters={setMatrixTeamFilters}
        subTab={subTab}
        teamMatrixDates={teamMatrixDates}
      />

      {/* ==================== OFF-CANVAS DAY DETAIL DRAWER ==================== */}
      <PlanningDayDetailDrawer
        activeTarget={activeTarget}
        addingPole={addingPole}
        allUsers={allUsers}
        assignedRolesByUidForActiveTarget={assignedRolesByUidForActiveTarget}
        assignedTeamForActiveTarget={assignedTeamForActiveTarget}
        assignedTeamInfoForActiveTarget={assignedTeamInfoForActiveTarget}
        assignedTeamLabelForActiveTarget={assignedTeamLabelForActiveTarget}
        assignedTeamMembersForDetailDate={assignedTeamMembersForDetailDate}
        assignedTeamsForActiveTarget={assignedTeamsForActiveTarget}
        availByUidForDetailDate={availByUidForDetailDate}
        availCountsForDetailDate={availCountsForDetailDate}
        availabilitiesForDetailDate={availabilitiesForDetailDate}
        canAccessStage={canAccessStage}
        canEditRegieCatalog={canEditRegieCatalog}
        canManagePlanning={canManagePlanning}
        canManageSetlists={canManageSetlists}
        confirmDeletePlanId={confirmDeletePlanId}
        confirmDeleteRehearsalId={confirmDeleteRehearsalId}
        currentUser={currentUser}
        deletePlanningAssignment={deletePlanningAssignment}
        deletePlanningAvailability={deletePlanningAvailability}
        deleteSetlist={deleteSetlist}
        detailCallTime={detailCallTime}
        detailEventCategory={detailEventCategory}
        detailLocation={detailLocation}
        detailLocationAddress={detailLocationAddress}
        detailNotes={detailNotes}
        detailServiceTime={detailServiceTime}
        detailTitle={detailTitle}
        drawerDerouleTabRef={drawerDerouleTabRef}
        drawerMenuRef={drawerMenuRef}
        drawerTab={drawerTab}
        drawerTeamTabRef={drawerTeamTabRef}
        editRehDate={editRehDate}
        editRehLocation={editRehLocation}
        editRehLocationAddress={editRehLocationAddress}
        editRehNotes={editRehNotes}
        editRehTime={editRehTime}
        editingRehearsalId={editingRehearsalId}
        editingSlotId={editingSlotId}
        editingSlotRole={editingSlotRole}
        effectiveCalendarScope={effectiveCalendarScope}
        eventSwitcherRef={eventSwitcherRef}
        filteredMembersForSlotAdd={filteredMembersForSlotAdd}
        focusedDerouleSetlistId={focusedDerouleSetlistId}
        handleAssignTeamsToActiveTarget={handleAssignTeamsToActiveTarget}
        handleBackToInstrumentStep={handleBackToInstrumentStep}
        handleConfirmAddSlot={handleConfirmAddSlot}
        handleCreateLinkedRehearsal={handleCreateLinkedRehearsal}
        handleDeleteLinkedRehearsal={handleDeleteLinkedRehearsal}
        handleDeleteSetlistFromDeroule={handleDeleteSetlistFromDeroule}
        handleDuplicateSetlist={handleDuplicateSetlist}
        handleLaunchLive={handleLaunchLive}
        handleOpenEditSetlistModal={handleOpenEditSetlistModal}
        handleQuickAssignSlotMember={handleQuickAssignSlotMember}
        handleQuickCreateEventType={handleQuickCreateEventType}
        handleRemoveSlot={handleRemoveSlot}
        handleSaveDerouleForActiveTarget={handleSaveDerouleForActiveTarget}
        handleSaveDetails={handleSaveDetails}
        handleSaveEditedRehearsal={handleSaveEditedRehearsal}
        handleSaveSlotRole={handleSaveSlotRole}
        handleSelectSlotInstrument={handleSelectSlotInstrument}
        handleShowAllMembersWithoutSkill={handleShowAllMembersWithoutSkill}
        handleToggleMemberAvailabilityStatus={handleToggleMemberAvailabilityStatus}
        inlineRehDate={inlineRehDate}
        inlineRehLocation={inlineRehLocation}
        inlineRehLocationAddress={inlineRehLocationAddress}
        inlineRehNotes={inlineRehNotes}
        inlineRehTime={inlineRehTime}
        isAddingRehearsalInline={isAddingRehearsalInline}
        isDrawerMenuOpen={isDrawerMenuOpen}
        isDrawerVisible={isDrawerVisible}
        isEditingDetails={isEditingDetails}
        isEventSwitcherOpen={isEventSwitcherOpen}
        isGuest={isGuest}
        isSavingRecurrence={isSavingRecurrence}
        isSuperAdmin={isSuperAdmin}
        jumpToPlanningTarget={jumpToPlanningTarget}
        openCreateDateModal={openCreateDateModal}
        openEventTypesModal={openEventTypesModal}
        openInlineAddForPole={openInlineAddForPole}
        otherEventsByUidForActiveDate={otherEventsByUidForActiveDate}
        planningAssignments={planningAssignments}
        planningConflicts={planningConflicts}
        planningEventTypesConfig={planningEventTypesConfig}
        planningLocations={planningLocations}
        planningTeams={planningTeams}
        poleMetaMap={poleMetaMap}
        rehearsalsByParentId={rehearsalsByParentId}
        rehearsalsForSelectedDate={rehearsalsForSelectedDate}
        renderPersonalAvailabilityEditor={renderPersonalAvailabilityEditor}
        selectedDate={selectedDate}
        selectedSkillAvailableCount={selectedSkillAvailableCount}
        selectedSlotInstrument={selectedSlotInstrument}
        setAddSongTargetSetlistId={setAddSongTargetSetlistId}
        setAddingPole={setAddingPole}
        setApplyTeamId={setApplyTeamId}
        setApplyTeamMode={setApplyTeamMode}
        setCalendarScope={setCalendarScope}
        setConfirmDeletePlanId={setConfirmDeletePlanId}
        setConfirmDeleteRehearsalId={setConfirmDeleteRehearsalId}
        setCreateSetlistTargetId={setCreateSetlistTargetId}
        setDetailCallTime={setDetailCallTime}
        setDetailEventCategory={setDetailEventCategory}
        setDetailLocation={setDetailLocation}
        setDetailLocationAddress={setDetailLocationAddress}
        setDetailNotes={setDetailNotes}
        setDetailServiceTime={setDetailServiceTime}
        setDetailTitle={setDetailTitle}
        setDrawerTab={setDrawerTab}
        setEditRehDate={setEditRehDate}
        setEditRehLocation={setEditRehLocation}
        setEditRehLocationAddress={setEditRehLocationAddress}
        setEditRehNotes={setEditRehNotes}
        setEditRehTime={setEditRehTime}
        setEditingRehearsalId={setEditingRehearsalId}
        setEditingSlotId={setEditingSlotId}
        setEditingSlotRole={setEditingSlotRole}
        setFocusedDerouleSetlistId={setFocusedDerouleSetlistId}
        setInlineRehDate={setInlineRehDate}
        setInlineRehLocation={setInlineRehLocation}
        setInlineRehLocationAddress={setInlineRehLocationAddress}
        setInlineRehNotes={setInlineRehNotes}
        setInlineRehTime={setInlineRehTime}
        setIsAddingRehearsalInline={setIsAddingRehearsalInline}
        setIsApplyModalOpen={setIsApplyModalOpen}
        setIsCreateSetlistOpen={setIsCreateSetlistOpen}
        setIsDayDrawerOpen={setIsDayDrawerOpen}
        setIsDrawerMenuOpen={setIsDrawerMenuOpen}
        setIsEditingDetails={setIsEditingDetails}
        setIsEventSwitcherOpen={setIsEventSwitcherOpen}
        setIsLinkExistingSetlistOpen={setIsLinkExistingSetlistOpen}
        setIsLocationsModalOpen={setIsLocationsModalOpen}
        setIsMakeRecurringOpen={setIsMakeRecurringOpen}
        setIsRegieSkillsModalOpen={setIsRegieSkillsModalOpen}
        setIsSaveAsTeamOpen={setIsSaveAsTeamOpen}
        setIsSeriesDeleteModalOpen={setIsSeriesDeleteModalOpen}
        setLinkSetlistSearch={setLinkSetlistSearch}
        setMakeRecCreateSetlist={setMakeRecCreateSetlist}
        setMakeRecCustomUntil={setMakeRecCustomUntil}
        setMakeRecDuration={setMakeRecDuration}
        setMakeRecFreq={setMakeRecFreq}
        setNewSetDate={setNewSetDate}
        setNewSetName={setNewSetName}
        setNewSetNotes={setNewSetNotes}
        setPdfModalSetlist={setPdfModalSetlist}
        setSaveAsTeamName={setSaveAsTeamName}
        setSelectedPlanningTargetId={setSelectedPlanningTargetId}
        setShowAllMembersForInstrument={setShowAllMembersForInstrument}
        setShowDateAvailPanel={setShowDateAvailPanel}
        setShowExtraInstrumentChoices={setShowExtraInstrumentChoices}
        setShowOtherTeamsMembers={setShowOtherTeamsMembers}
        setSlotCustomName={setSlotCustomName}
        setSlotExternalMode={setSlotExternalMode}
        setSlotRoleLabel={setSlotRoleLabel}
        setlists={setlists}
        setlistsById={setlistsById}
        showAllMembersForInstrument={showAllMembersForInstrument}
        showDateAvailPanel={showDateAvailPanel}
        showExtraInstrumentChoices={showExtraInstrumentChoices}
        showNotification={showNotification}
        showOtherTeamsMembers={showOtherTeamsMembers}
        slotCustomName={slotCustomName}
        slotExternalMode={slotExternalMode}
        slotRoleLabel={slotRoleLabel}
        slotSkillChoiceGroups={slotSkillChoiceGroups}
        songsById={songsById}
        sortedMembersForDetailDate={sortedMembersForDetailDate}
        syncDetailDraftsFromTarget={syncDetailDraftsFromTarget}
        targetsById={targetsById}
        targetsForSelectedDate={targetsForSelectedDate}
        todayIso={todayIso}
        toggleMyAvailabilityStatus={toggleMyAvailabilityStatus}
        updateSetlist={updateSetlist}
        usersByUid={usersByUid}
        visibleMembersForSlotAdd={visibleMembersForSlotAdd}
        visibleSkillChoices={visibleSkillChoices}
      />

      {/* ==================== MODALS ==================== */}

      <PlanningEventModals
        activeTarget={activeTarget}
        addSongTargetSetlist={addSongTargetSetlist}
        applyTeamId={applyTeamId}
        applyTeamMode={applyTeamMode}
        canManagePlanning={canManagePlanning}
        canManageSetlists={canManageSetlists}
        editSetDate={editSetDate}
        editSetName={editSetName}
        editSetNotes={editSetNotes}
        editingSetlist={editingSetlist}
        handleAddMultipleSongsToDrawerSetlist={handleAddMultipleSongsToDrawerSetlist}
        handleApplyTeamToTarget={handleApplyTeamToTarget}
        handleCreateNewSetlist={handleCreateNewSetlist}
        handleCreateStandalonePlan={handleCreateStandalonePlan}
        handleNewPlanTeamsChange={handleNewPlanTeamsChange}
        handleQuickCreateEventType={handleQuickCreateEventType}
        handleRemoveMultipleSongsFromDrawerSetlist={handleRemoveMultipleSongsFromDrawerSetlist}
        handleSaveEditSetlist={handleSaveEditSetlist}
        handleSaveTargetAsTeam={handleSaveTargetAsTeam}
        handleToggleSongInDrawerSetlist={handleToggleSongInDrawerSetlist}
        isApplyModalOpen={isApplyModalOpen}
        isCreatePlanOpen={isCreatePlanOpen}
        isCreateSetlistOpen={isCreateSetlistOpen}
        isLinkExistingSetlistOpen={isLinkExistingSetlistOpen}
        isLiveSetlistOpen={isLiveSetlistOpen}
        isSaveAsTeamOpen={isSaveAsTeamOpen}
        isSavingRecurrence={isSavingRecurrence}
        isSuperAdmin={isSuperAdmin}
        linkSetlistSearch={linkSetlistSearch}
        linkSetlistToAssignment={linkSetlistToAssignment}
        newPlanCallTime={newPlanCallTime}
        newPlanCreateSetlist={newPlanCreateSetlist}
        newPlanDate={newPlanDate}
        newPlanDerouleEntries={newPlanDerouleEntries}
        newPlanEventCategory={newPlanEventCategory}
        newPlanIsRecurring={newPlanIsRecurring}
        newPlanLocation={newPlanLocation}
        newPlanLocationAddress={newPlanLocationAddress}
        newPlanRecurrenceCustomUntil={newPlanRecurrenceCustomUntil}
        newPlanRecurrenceDates={newPlanRecurrenceDates}
        newPlanRecurrenceDuration={newPlanRecurrenceDuration}
        newPlanRecurrenceFreq={newPlanRecurrenceFreq}
        newPlanRehearsalDrafts={newPlanRehearsalDrafts}
        newPlanServiceTime={newPlanServiceTime}
        newPlanTeamIds={newPlanTeamIds}
        newPlanTitle={newPlanTitle}
        newSetDate={newSetDate}
        newSetName={newSetName}
        newSetNotes={newSetNotes}
        openEventTypesModal={openEventTypesModal}
        pdfModalSetlist={pdfModalSetlist}
        persistSlotsForTarget={persistSlotsForTarget}
        planningAssignments={planningAssignments}
        planningEventTypesConfig={planningEventTypesConfig}
        planningLocations={planningLocations}
        planningTeams={planningTeams}
        saveAsTeamName={saveAsTeamName}
        selectedSetlist={selectedSetlist}
        setAddSongTargetSetlistId={setAddSongTargetSetlistId}
        setApplyTeamId={setApplyTeamId}
        setApplyTeamMode={setApplyTeamMode}
        setCreateSetlistTargetId={setCreateSetlistTargetId}
        setDrawerTab={setDrawerTab}
        setEditSetDate={setEditSetDate}
        setEditSetName={setEditSetName}
        setEditSetNotes={setEditSetNotes}
        setEditingSetlist={setEditingSetlist}
        setFocusedDerouleSetlistId={setFocusedDerouleSetlistId}
        setIsApplyModalOpen={setIsApplyModalOpen}
        setIsCreatePlanOpen={setIsCreatePlanOpen}
        setIsCreateSetlistOpen={setIsCreateSetlistOpen}
        setIsLinkExistingSetlistOpen={setIsLinkExistingSetlistOpen}
        setIsLiveSetlistOpen={setIsLiveSetlistOpen}
        setIsLocationsModalOpen={setIsLocationsModalOpen}
        setIsSaveAsTeamOpen={setIsSaveAsTeamOpen}
        setLinkSetlistSearch={setLinkSetlistSearch}
        setNewPlanCallTime={setNewPlanCallTime}
        setNewPlanCreateSetlist={setNewPlanCreateSetlist}
        setNewPlanDate={setNewPlanDate}
        setNewPlanDerouleEntries={setNewPlanDerouleEntries}
        setNewPlanEventCategory={setNewPlanEventCategory}
        setNewPlanIsRecurring={setNewPlanIsRecurring}
        setNewPlanLocation={setNewPlanLocation}
        setNewPlanLocationAddress={setNewPlanLocationAddress}
        setNewPlanRecurrenceCustomUntil={setNewPlanRecurrenceCustomUntil}
        setNewPlanRecurrenceDuration={setNewPlanRecurrenceDuration}
        setNewPlanRecurrenceFreq={setNewPlanRecurrenceFreq}
        setNewPlanRehearsalDrafts={setNewPlanRehearsalDrafts}
        setNewPlanServiceTime={setNewPlanServiceTime}
        setNewPlanTitle={setNewPlanTitle}
        setNewSetDate={setNewSetDate}
        setNewSetName={setNewSetName}
        setNewSetNotes={setNewSetNotes}
        setPdfModalSetlist={setPdfModalSetlist}
        setSaveAsTeamName={setSaveAsTeamName}
        setShowCustomTitleInput={setShowCustomTitleInput}
        setShowNewPlanDerouleSection={setShowNewPlanDerouleSection}
        setShowNewPlanRecurrenceSection={setShowNewPlanRecurrenceSection}
        setShowNewPlanRehearsalsSection={setShowNewPlanRehearsalsSection}
        setlists={setlists}
        setlistsById={setlistsById}
        showCustomTitleInput={showCustomTitleInput}
        showNewPlanDerouleSection={showNewPlanDerouleSection}
        showNewPlanRecurrenceSection={showNewPlanRecurrenceSection}
        showNewPlanRehearsalsSection={showNewPlanRehearsalsSection}
        showNotification={showNotification}
        songs={songs}
        songsById={songsById}
        todayIso={todayIso}
      />

      <PlanningSeriesAndExportModals
        activeTarget={activeTarget}
        allSeriesTargets={allSeriesTargets}
        applyDetailsToSeriesScope={applyDetailsToSeriesScope}
        applyRenameToSeriesScope={applyRenameToSeriesScope}
        canManagePlanning={canManagePlanning}
        canManageSetlists={canManageSetlists}
        currentUser={currentUser}
        detailTitle={detailTitle}
        eventPickerDate={eventPickerDate}
        exportEndDate={exportEndDate}
        exportPeriodMeta={exportPeriodMeta}
        exportPeriodMode={exportPeriodMode}
        exportRehearsalCount={exportRehearsalCount}
        exportScope={exportScope}
        exportStartDate={exportStartDate}
        exportTargets={exportTargets}
        followingSeriesTargets={followingSeriesTargets}
        handleDeleteSeriesScope={handleDeleteSeriesScope}
        handleExportCsv={handleExportCsv}
        handleExportPdf={handleExportPdf}
        handleMakeActiveTargetRecurring={handleMakeActiveTargetRecurring}
        isExportModalOpen={isExportModalOpen}
        isExportingPdf={isExportingPdf}
        isMakeRecurringOpen={isMakeRecurringOpen}
        isSavingRecurrence={isSavingRecurrence}
        isSeriesDeleteModalOpen={isSeriesDeleteModalOpen}
        isSeriesEditScopeOpen={isSeriesEditScopeOpen}
        makeRecCandidateDates={makeRecCandidateDates}
        makeRecCreateSetlist={makeRecCreateSetlist}
        makeRecCustomUntil={makeRecCustomUntil}
        makeRecDuration={makeRecDuration}
        makeRecFreq={makeRecFreq}
        makeRecUntil={makeRecUntil}
        pendingRename={pendingRename}
        planningConflicts={planningConflicts}
        rehearsalsByDate={rehearsalsByDate}
        renameAllSeriesWithDetails={renameAllSeriesWithDetails}
        setEditingNoteDate={setEditingNoteDate}
        setEventPickerDate={setEventPickerDate}
        setExportEndDate={setExportEndDate}
        setExportPeriodMode={setExportPeriodMode}
        setExportScope={setExportScope}
        setExportStartDate={setExportStartDate}
        setIsDayDrawerOpen={setIsDayDrawerOpen}
        setIsExportModalOpen={setIsExportModalOpen}
        setIsMakeRecurringOpen={setIsMakeRecurringOpen}
        setIsSeriesDeleteModalOpen={setIsSeriesDeleteModalOpen}
        setIsSeriesEditScopeOpen={setIsSeriesEditScopeOpen}
        setMakeRecCreateSetlist={setMakeRecCreateSetlist}
        setMakeRecCustomUntil={setMakeRecCustomUntil}
        setMakeRecDuration={setMakeRecDuration}
        setMakeRecFreq={setMakeRecFreq}
        setPendingRename={setPendingRename}
        setRenameAllSeriesWithDetails={setRenameAllSeriesWithDetails}
        setSelectedDate={setSelectedDate}
        setSelectedPlanningTargetId={setSelectedPlanningTargetId}
        targetsByDate={targetsByDate}
      />

      <PlanningLocationsModal
        isOpen={isLocationsModalOpen}
        onClose={() => setIsLocationsModalOpen(false)}
        locations={planningLocations}
        canManageLocations={canManagePlanning}
        onCreateLocation={createPlanningLocation}
        onUpdateLocation={updatePlanningLocation}
        onDeleteLocation={deletePlanningLocation}
      />

      <PlanningEventTypesModal
        isOpen={isEventTypesModalOpen}
        onClose={() => setIsEventTypesModalOpen(false)}
        eventTypes={planningEventTypesConfig.eventTypes}
        isSuperAdmin={isSuperAdmin}
        onSaveEventTypes={savePlanningEventTypesConfig}
        onResetEventTypes={resetPlanningEventTypesConfig}
      />

      <MemberSkillsModal
        isOpen={isRegieSkillsModalOpen}
        initialTab="regieRoles"
        onClose={() => setIsRegieSkillsModalOpen(false)}
      />

      <AvailabilityRequestModal
        isOpen={isAvailRequestModalOpen}
        onClose={() => setIsAvailRequestModalOpen(false)}
        initialDates={currentMonthPrefillInfo.dates}
        initialTitle={currentMonthPrefillInfo.title}
        prefillNote={currentMonthPrefillInfo.note}
      />
    </div>
  );
};
