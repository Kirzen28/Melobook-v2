import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileDown,
  HelpCircle,
  Layers,
  Link2,
  List,
  ListMusic,
  Lock,
  MapPin,
  MessageCircle,
  Mic2,
  Monitor,
  MoreHorizontal,
  Music2,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Unlink,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AccessPermission,
  PlanningAssignment,
  PlanningAvailability,
  PlanningAvailabilityStatus,
  PlanningEventType,
  PlanningMoment,
  PlanningPole,
  PlanningRecurrenceFrequency,
  PlanningSlot,
  PlanningTeam,
  PlanningTeamMember,
  Setlist,
  Song,
  UserProfile
} from '../types';
import { formatSetlistDuration, parseDurationToSeconds } from '../utils/chordUtils';
import { SetlistAddSongsModal } from './SetlistAddSongsModal';
import { SetlistPdfModal } from './SetlistPdfModal';
import { LiveSetlistPlayer } from './LiveSetlistPlayer';
import {
  AVAILABILITY_STATUS_META,
  DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS,
  PLANNING_POLE_ORDER,
  PlanningRecurrenceDurationPreset,
  RECURRENCE_FREQUENCY_LABELS,
  appendSetlistToDerouleMoments,
  buildAssignedRolesByUid,
  buildDefaultPlanningEventTitle,
  buildDerouleSetlistEntry,
  buildLinkedRehearsalSyncPatch,
  buildPlanningPoleMetaMap,
  computeRecurrenceEndDate,
  countAvailableMembers,
  countAvailableMembersForSkill,
  countSlotsByPole,
  extractPoleSkillOptions,
  extractPoleTessituraOptions,
  filterMembersForChosenSkill,
  findLegacyRehearsalsToMigrate,
  findLinkedRehearsalAssignments,
  findPlanningLocationByName,
  findSeriesTargetsToAffect,
  formatLinkedRehearsalTitle,
  formatPlanningDateFr,
  formatPlanningDateLongFr,
  generateRecurringDates,
  getAssignmentForSetlist,
  getNextAvailabilityStatus,
  getTodayIsoDate,
  groupRehearsalsByDate,
  isSkillLabelMatch,
  isValidIsoDate,
  mergeTeamMembersIntoSlots,
  normalizePlanningEventType,
  normalizePlanningTimeFromEight,
  normalizePreferredPlanningPoles,
  resolveAssignmentTeams,
  resolveDerouleSetlistEntries,
  resolveLocationRehearsalDefaults,
  resolveMembersForTeamScope,
  resolvePlanningLocationAddress,
  resolvePrimarySetlistFromDeroule,
  resolveTeamDefaultLocationPatch,
  sanitizeDerouleSetlistMoments,
  sortMembersByAvailability,
  suggestRoleLabelForMemberInPole
} from '../utils/planningUtils';
import { isStandardTessitura } from '../utils/vocalRangeUtils';
import {
  PlanningExportPeriodMode,
  PlanningExportScope,
  filterPlanningTargetsForExport,
  generatePlanningCsv,
  generatePlanningPdf
} from '../utils/planningExport';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION, STAGE_EASE } from '../utils/motionPresets';
import { UserAvatar } from '../utils/avatarPresets';
import { DarkDateInput } from './SetlistDatePickerModal';
import {
  PlanningDerouleSetlistsEditor,
  PlanningDirectionsLink,
  PlanningEventTypeSelector,
  PlanningEventTypesModal,
  PlanningLeadMemberSelect,
  PlanningLocationSelector,
  PlanningLocationsModal,
  PlanningPreferredPolesSelect,
  PlanningTeamsMultiSelect,
  PlanningTimeSelect
} from './PlanningLogisticsControls';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';
import { MemberSkillsModal } from './MemberSkillsModal';
import { AppSelect } from './AppSelect';
import { AppMultiSelect, AppMultiSelectGroup, AppMultiSelectOption } from './AppMultiSelect';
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
import {
  MEMBER_GROUP_COLORS,
  buildPlanningTeamsByUid,
  countActiveMembersInTeam,
  matchesAnyAccessFilter,
  matchesAnySkillFilter,
  matchesAnyTeamFilter,
  normalizeMemberGroupColor,
  toggleMultiFilterValue
} from '../utils/memberGroupsUtils';
import {
  readScopedStoragePref,
  resolvePlanningScopePref,
  resolvePlanningSubTabPref,
  writeScopedStoragePref,
} from '../utils/viewPrefsUtils';

type PlanningSubTab = 'planning' | 'matrix';
type CalendarScope = 'all' | 'mine';

interface PlanningTarget {
  id: string;
  title: string;
  date: string;
  hasValidDate: boolean;
  eventType: PlanningEventType;
  parentAssignmentId?: string | null;
  parentTargetId?: string | null;
  parentTitle?: string | null;
  isReadOnlyLinkedRehearsal: boolean;
  setlist?: Setlist;
  assignment?: PlanningAssignment;
  slots: PlanningSlot[];
}

const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

const DAY_NAMES_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const POLE_ICONS: Record<PlanningPole, React.FC<{ className?: string }>> = {
  musique: Music2,
  chant: Mic2,
  regie: Monitor
};

function formatIsoYmd(y: number, mZeroIndexed: number, d: number): string {
  return `${y}-${String(mZeroIndexed + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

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
    const validIds = st.songIds.filter(id => existingSongIdsSet.has(id) || id === songId);
    const newSongIds = validIds.includes(songId)
      ? validIds.filter(id => id !== songId)
      : [...validIds, songId];
    await updateSetlist(st.id, { songIds: newSongIds });
  };

  const handleAddMultipleSongsToDrawerSetlist = async (songIdsToAdd: string[]) => {
    const st = addSongTargetSetlist;
    if (!st) return;
    const addSet = new Set(songIdsToAdd);
    const newIds = st.songIds.filter(id => existingSongIdsSet.has(id) || addSet.has(id));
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
    const newIds = st.songIds.filter(id => !removeSet.has(id) && existingSongIdsSet.has(id));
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
      setlists: 0,
      chants: 0,
      pupitre: 0,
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

  const handleChangePreferredPoles = async (date: string, nextPoles: PlanningPole[]) => {
    const existing = myAvailByDate.get(date);
    const currentStatus: PlanningAvailabilityStatus = existing?.status || 'available';
    await setPlanningAvailability({
      date,
      status: currentStatus,
      preferredPoles: normalizePreferredPlanningPoles(nextPoles),
      note: existing?.note
    });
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
    const preferredPoles = av?.preferredPoles || [];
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
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-medium text-slate-600 dark:text-gray-400">
              Pôles souhaités
            </span>
            <PlanningPreferredPolesSelect
              selectedPoles={preferredPoles}
              onChange={(nextPoles) => void handleChangePreferredPoles(dateStr, nextPoles)}
            />
          </div>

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


  // Monthly Calendar Header + Grid Renderer
  const renderMonthlyCalendar = () => {
    const periodLabel = `${MONTH_NAMES_FR[calMonth]} ${calYear}`;

    return (
    <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-5 space-y-3.5">
      {/* Calendar Toolbar: max 2 rows + compact menu */}
      <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-[#202026]">
        {/* Row 1: Period Navigation + Primary CTA */}
        <div className="flex items-center justify-between gap-2">
          <div
            ref={monthPickerRef}
            onClick={() => {
              setIsMonthPickerOpen(v => {
                if (!v) setPickerYear(calYear);
                return !v;
              });
            }}
            className="relative flex items-center min-w-0 bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-300 dark:border-[#2A2A30] rounded-lg p-0.5 cursor-pointer"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrevMonth();
              }}
              className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer shrink-0"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-2 sm:px-2.5 py-1 min-w-[96px] sm:min-w-[155px] text-center flex items-center justify-center gap-1 overflow-hidden">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white capitalize tabular-nums whitespace-nowrap truncate">
                {periodLabel}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform shrink-0 ${
                  isMonthPickerOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                }`}
              />
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNextMonth();
              }}
              className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer shrink-0"
              aria-label="Mois suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {isMonthPickerOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-full mt-2 z-50 w-72 bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2C2C34] rounded-xl p-3 shadow-2xl cursor-default"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200 dark:border-[#22222A]">
                  <button
                    type="button"
                    onClick={() => setPickerYear(y => y - 1)}
                    className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <AppSelect
                    value={String(pickerYear)}
                    onChange={(val) => setPickerYear(Number(val))}
                    ariaLabel="Sélectionner l'année"
                    className="w-24"
                    menuMinWidth={110}
                    options={yearOptions.map(y => ({ value: String(y), label: String(y) }))}
                    triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2.5 py-1 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerYear(y => y + 1)}
                    className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES_FR.map((mName, mIdx) => {
                    const active = mIdx === calMonth && pickerYear === calYear;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setCalYear(pickerYear);
                          setCalMonth(mIdx);
                          setSelectedDate(
                            pickerYear === todayY && mIdx === todayM
                              ? todayIso
                              : formatIsoYmd(pickerYear, mIdx, 1)
                          );
                          setIsMonthPickerOpen(false);
                        }}
                        className={`py-1.5 px-1 rounded-md text-xs font-semibold cursor-pointer truncate ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#EDF1F5] dark:bg-[#1A1A20] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#24242D]'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {(canManagePlanning || canManageSetlists) && (
            <button
              type="button"
              onClick={() => openCreateDateModal(selectedDate || todayIso)}
              className="px-3.5 py-2 sm:py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Planifier</span>
            </button>
          )}
        </div>

        {/* Row 2: Scope Filter + Compact Options Menu */}
        <div className="flex items-center justify-between gap-2">
          {canFilterMyServices ? (
            <div
              role="group"
              aria-label="Filtre des événements du calendrier"
              className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#17171C] p-0.5 rounded-lg text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={effectiveCalendarScope === 'all'}
                onClick={() => {
                  setCalendarScope('all');
                  setEventPickerDate(null);
                }}
                className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  effectiveCalendarScope === 'all'
                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tout
              </button>
              <button
                type="button"
                aria-pressed={effectiveCalendarScope === 'mine'}
                onClick={() => {
                  setCalendarScope('mine');
                  setEventPickerDate(null);
                }}
                className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  effectiveCalendarScope === 'mine'
                    ? 'bg-white dark:bg-[#24242B] text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes services
              </button>
            </div>
          ) : (
            <div />
          )}

          <div ref={calendarMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsCalendarMenuOpen(v => !v)}
              aria-expanded={isCalendarMenuOpen}
              aria-haspopup="menu"
              aria-label="Options du planning"
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isCalendarMenuOpen
                  ? 'bg-slate-100 dark:bg-[#1C1C22] border-slate-300 dark:border-[#34343D] text-slate-900 dark:text-white'
                  : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-300 dark:border-[#2A2A30] text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
            </button>

            {isCalendarMenuOpen && (
              <div
                role="menu"
                aria-label="Options du planning"
                className="absolute right-0 top-full mt-1.5 w-56 rounded-xl bg-white dark:bg-[#16161A] border border-slate-200 dark:border-[#2A2A32] shadow-xl p-1.5 z-30 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleGoToday();
                    setIsCalendarMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Aujourd’hui</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsCalendarMenuOpen(false);
                    openExportModal();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Exporter le Planning</span>
                </button>

                {canManagePlanning && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsCalendarMenuOpen(false);
                      setIsLocationsModalOpen(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                    <span>Gérer les lieux</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
        {DAY_NAMES_FR.map((name, i) => (
          <div
            key={name}
            className={`py-1 text-[11px] font-bold uppercase tracking-wider rounded-md ${
              i >= 5 ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-gray-400'
            }`}
          >
            {name}
          </div>
        ))}
      </div>

      {/* Month Cells */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {calendarCells.map((cell, idx) => {
          const isToday = cell.dateStr === todayIso;
          const isSelected = cell.dateStr === selectedDate;
          const dayTargets = targetsByDate.get(cell.dateStr) || [];
          const dayRehearsals = rehearsalsByDate.get(cell.dateStr) || [];
          const hasEvents = dayTargets.length > 0 || dayRehearsals.length > 0;
          const hasServiceEvent = dayTargets.some(t => t.eventType !== 'repetition');
          const hasRehearsalEvent =
            dayRehearsals.length > 0 || dayTargets.some(t => t.eventType === 'repetition');
          const myAvail = myAvailByDate.get(cell.dateStr);
          const myAvailMeta = myAvail ? AVAILABILITY_STATUS_META[myAvail.status] : null;
          const canQuickToggleAvail = Boolean(currentUser && !isGuest && isValidIsoDate(cell.dateStr));
          const myAssignedSlots = dayTargets.flatMap(t =>
            t.slots.filter(s => s.uid && currentUser?.uid && s.uid === currentUser.uid)
          );
          const distinctDayEvents = [
            ...dayTargets.map(target => ({ target, isLinkedRehearsal: false })),
            ...dayRehearsals
              .filter(r => !dayTargets.some(t => t.id === r.id))
              .map(target => ({ target, isLinkedRehearsal: true }))
          ];

          return (
            <div
              key={`${cell.dateStr}-${idx}`}
              onClick={() => {
                if (distinctDayEvents.length > 1) {
                  setSelectedDate(cell.dateStr);
                  setEditingNoteDate(null);
                  setEventPickerDate(cell.dateStr);
                  return;
                }
                if (distinctDayEvents.length === 1) {
                  const only = distinctDayEvents[0];
                  setSelectedDate(only.target.hasValidDate ? only.target.date : cell.dateStr);
                  setSelectedPlanningTargetId(only.target.id);
                  setEditingNoteDate(null);
                  setIsDayDrawerOpen(true);
                  return;
                }
                handleSelectDate(cell.dateStr);
              }}
              className={`min-h-[54px] sm:min-h-[96px] p-1 sm:p-2 rounded-lg border flex flex-col justify-between transition-colors cursor-pointer group select-none min-w-0 overflow-hidden ${
                isSelected
                  ? 'bg-[#EDF1F5] dark:bg-[#191922] border-blue-500 ring-1 ring-blue-500/50'
                  : isToday
                  ? 'bg-blue-50/70 dark:bg-blue-950/15 border-blue-500/40 hover:border-blue-400'
                  : hasEvents && cell.isCurrentMonth
                  ? 'bg-blue-50/45 dark:bg-blue-950/15 border-blue-300/80 dark:border-blue-800/50 hover:border-blue-400 dark:hover:border-blue-600/70'
                  : cell.isCurrentMonth
                  ? 'bg-slate-50/70 dark:bg-[#141417] border-slate-200 dark:border-[#222226] hover:border-slate-300 dark:hover:border-[#34343D]'
                  : 'bg-white/60 dark:bg-[#0E0E10]/60 border-slate-200/60 dark:border-[#1B1B1F] opacity-40 hover:opacity-75'
              }`}
            >
              {/* Top row: day number + desktop quick availability / quick add */}
              <div className="flex items-center justify-center sm:justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`text-[11px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center tabular-nums ${
                      isToday
                        ? 'bg-blue-600 text-white'
                        : myAssignedSlots.length > 0
                        ? 'ring-1 ring-blue-500/60 sm:ring-0 text-blue-700 dark:text-blue-300 sm:text-slate-800 sm:dark:text-gray-200'
                        : isSelected
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-800 dark:text-gray-200'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                </div>

                <div className="hidden sm:flex items-center gap-0.5 min-w-0 max-w-full overflow-hidden">
                  {canQuickToggleAvail && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void cycleMyAvailability(cell.dateStr);
                      }}
                      aria-pressed={Boolean(myAvailMeta)}
                      aria-label={
                        myAvailMeta
                          ? `Ma disponibilité le ${cell.dayNumber} : ${myAvailMeta.label} (cliquer pour changer)`
                          : `Déclarer ma disponibilité le ${cell.dayNumber}`
                      }
                      title={
                        myAvailMeta
                          ? `${myAvailMeta.label} — cliquer pour changer`
                          : 'Déclarer ma disponibilité en 1 clic'
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer whitespace-nowrap truncate max-w-full ${
                        myAvail?.status === 'available'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                          : myAvail?.status === 'maybe'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                          : myAvailMeta
                          ? 'bg-slate-200/80 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-zinc-700'
                          : 'opacity-0 group-hover:opacity-100 focus:opacity-100 focus-visible:opacity-100 text-slate-500 dark:text-gray-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/10'
                      }`}
                    >
                      {myAvailMeta ? myAvailMeta.shortLabel : '+ Dispo'}
                    </button>
                  )}

                  {canManagePlanning && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(cell.dateStr);
                        setSelectedPlanningTargetId(dayTargets[0]?.id || null);
                        setEditingNoteDate(null);
                        openCreateDateModal(cell.dateStr);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-600/15 transition-opacity cursor-pointer shrink-0"
                      aria-label={`Planifier le ${cell.dayNumber}`}
                      title="Planifier cette date"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile compact indicators (no overflowing text) */}
              <div className="sm:hidden mt-1 flex items-center justify-center gap-1 min-h-[16px]">
                {myAvailMeta && (
                  <span
                    className={`px-1 leading-4 rounded text-[9px] font-bold tabular-nums ${
                      myAvail?.status === 'available'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : myAvail?.status === 'maybe'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {myAvailMeta.compactCode}
                  </span>
                )}
                {hasServiceEvent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                )}
                {hasRehearsalEvent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                )}
                {canManagePlanning && planningConflicts.datesWithConflicts.has(cell.dateStr) && (
                  <AlertTriangle
                    className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0"
                    aria-label="Conflit de planning"
                  />
                )}
              </div>

              {/* Desktop Cell body */}
              <div className="hidden sm:block mt-1 space-y-1 overflow-hidden">
                {dayTargets.slice(0, 3).map(target => {
                  const counts = countSlotsByPole(target.slots);
                  const hasAny = target.slots.length > 0;
                  const iAmHere = Boolean(
                    currentUser?.uid && target.slots.some(s => s.uid === currentUser.uid)
                  );
                  const isFocused = activeTarget?.id === target.id && isSelected;
                  const isRep = target.eventType === 'repetition';
                  const timeBadge = isRep
                    ? target.assignment?.serviceTime || target.assignment?.rehearsalTime
                    : target.assignment?.serviceTime;
                  const targetConflict = canManagePlanning
                    ? planningConflicts.byTargetId.get(target.id)
                    : undefined;
                  const hasConflict = Boolean(targetConflict && targetConflict.conflictCount > 0);

                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(cell.dateStr);
                        setSelectedPlanningTargetId(target.id);
                        setEditingNoteDate(null);
                        setIsDayDrawerOpen(true);
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] sm:text-[11px] truncate transition-colors cursor-pointer ${
                        isFocused
                          ? isRep && !iAmHere
                            ? 'bg-amber-600 text-white border-amber-500'
                            : 'bg-blue-600 text-white border-blue-500'
                          : hasConflict
                          ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-400/90 dark:border-amber-500/60 text-slate-900 dark:text-white hover:border-amber-500'
                          : iAmHere
                          ? 'bg-blue-50/75 dark:bg-blue-950/35 border-blue-400/80 dark:border-blue-500/60 text-slate-900 dark:text-white hover:border-blue-500'
                          : isRep
                          ? 'bg-amber-50/90 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-700/50 text-amber-950 dark:text-amber-100 hover:border-amber-500/70'
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                      }`}
                      title={hasConflict ? `${target.title} — ${targetConflict!.summaryTooltip}` : target.title}
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="font-semibold truncate">
                          {isRep ? `Répét. · ${target.parentTitle || target.title}` : target.title}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {hasConflict && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1 rounded border text-[9px] font-bold tabular-nums ${
                                isFocused
                                  ? 'bg-amber-400/25 border-amber-200/70 text-amber-50'
                                  : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {targetConflict!.conflictCount}
                            </span>
                          )}
                          {iAmHere && (
                            <span
                              className={`text-[9px] sm:text-[10px] font-semibold shrink-0 ${
                                isFocused ? 'text-white' : 'text-blue-600 dark:text-blue-400'
                              }`}
                            >
                              Planifié
                            </span>
                          )}
                        </span>
                      </div>
                      <div
                        className={`text-[9px] sm:text-[10px] truncate tabular-nums ${
                          isFocused
                            ? isRep && !iAmHere
                              ? 'text-amber-100'
                              : 'text-blue-100'
                            : isRep && !iAmHere
                            ? 'text-amber-800/80 dark:text-amber-300/80'
                            : 'text-slate-500 dark:text-gray-400'
                        }`}
                      >
                        {[
                          timeBadge || null,
                          hasAny
                            ? `${counts.musique}M · ${counts.chant}C · ${counts.regie}R`
                            : 'À compléter'
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </button>
                  );
                })}
                {dayTargets.length > 3 && (
                  <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 pl-1 tabular-nums">
                    +{dayTargets.length - 3}
                  </div>
                )}
                {dayRehearsals.slice(0, 2).map(target => {
                  const iAmHere = Boolean(
                    currentUser?.uid && target.slots.some(s => s.uid === currentUser.uid)
                  );
                  return (
                    <button
                      key={`reh_${target.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlanningTargetId(target.id);
                        setEditingNoteDate(null);
                        setIsDayDrawerOpen(true);
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] truncate transition-colors cursor-pointer tabular-nums flex items-center justify-between gap-1 ${
                        iAmHere
                          ? 'bg-blue-50/75 dark:bg-blue-950/35 border-blue-400/80 dark:border-blue-500/60 text-slate-900 dark:text-white hover:border-blue-500'
                          : 'border-amber-300/90 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200 hover:border-amber-500/70'
                      }`}
                      title={`Répétition : ${target.title}${target.assignment?.rehearsalTime ? ` (${target.assignment.rehearsalTime})` : ''}${target.assignment?.rehearsalLocation ? ` · ${target.assignment.rehearsalLocation}` : ''}`}
                    >
                      <span className="truncate">
                        <span className="font-semibold">Répét.</span>
                        {target.assignment?.rehearsalTime ? ` ${target.assignment.rehearsalTime}` : ''}
                        {' · '}
                        {target.title}
                      </span>
                      {iAmHere && (
                        <span className="text-[9px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          Planifié
                        </span>
                      )}
                    </button>
                  );
                })}
                {dayRehearsals.length > 2 && (
                  <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 pl-1 tabular-nums">
                    +{dayRehearsals.length - 2} répét.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact strip for undated setlists */}
      {undatedTargets.length > 0 && (
        <div className="pt-2.5 border-t border-slate-200 dark:border-[#202026] flex items-center gap-2 flex-wrap text-xs">
          <span className="text-slate-500 dark:text-gray-400 font-medium">Sans date :</span>
          {undatedTargets.map(t => {
            const active = activeTarget?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedPlanningTargetId(t.id);
                  setIsDayDrawerOpen(true);
                }}
                className={`px-2 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-300 dark:border-[#2C2C34] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                }`}
              >
                {t.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
    );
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
      {subTab === 'planning' && renderMonthlyCalendar()}

      {/* ==================== SUB-TAB 2: MATRICE DISPONIBILITÉS (RESPONSABLES) ==================== */}
      {subTab === 'matrix' && canManagePlanning && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar (Aligned with Members space) */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative lg:flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={matrixSearchQuery}
                  onChange={(e) => setMatrixSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && matrixSearchQuery) {
                      e.stopPropagation();
                      setMatrixSearchQuery('');
                    }
                  }}
                  aria-label="Rechercher un membre, un instrument ou une voix"
                  placeholder="Rechercher un membre, un instrument, une voix..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
                {matrixSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMatrixSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label="Effacer la recherche"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 shrink-0">
                <div className="lg:w-52">
                  <AppMultiSelect
                    selectedValues={matrixSkillFilters}
                    onToggleValue={value =>
                      setMatrixSkillFilters(prev =>
                        toggleMultiFilterValue(
                          prev,
                          value,
                          (a, b) => a.toLowerCase() === b.toLowerCase()
                        )
                      )
                    }
                    onClearAll={() => setMatrixSkillFilters([])}
                    groups={matrixSkillGroups}
                    allLabel="Toutes compétences"
                    multipleLabel="Compétences"
                    ariaLabel="Filtrer par instruments ou voix"
                    menuLabel="Instruments, voix et régie"
                    emptyText="Aucun instrument, rôle vocal ou rôle Régie renseigné"
                    menuMinWidth={288}
                  />
                </div>

                {planningTeams.length > 0 && (
                  <div className="lg:w-52">
                    <AppMultiSelect
                      selectedValues={matrixTeamFilters}
                      onToggleValue={value =>
                        setMatrixTeamFilters(prev => toggleMultiFilterValue(prev, value))
                      }
                      onClearAll={() => setMatrixTeamFilters([])}
                      options={matrixTeamOptions}
                      allLabel="Toutes les équipes"
                      multipleLabel="Équipes"
                      ariaLabel="Filtrer par équipes"
                      menuLabel="Équipes"
                      menuAlign="right"
                      menuMinWidth={280}
                    />
                  </div>
                )}

                <div className="lg:w-48">
                  <AppMultiSelect
                    selectedValues={matrixAccessFilters}
                    onToggleValue={value =>
                      setMatrixAccessFilters(prev =>
                        toggleMultiFilterValue(prev, value as AccessPermission)
                      )
                    }
                    onClearAll={() => setMatrixAccessFilters([])}
                    options={matrixAccessOptions}
                    allLabel="Tous les accès"
                    allCount={matrixAccessCounts.all}
                    multipleLabel="Accès"
                    ariaLabel="Filtrer par accès"
                    menuLabel="Accès"
                    menuAlign="right"
                    menuMinWidth={256}
                    searchable={false}
                  />
                </div>
              </div>
            </div>

            {hasActiveMatrixFilter && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                  {filteredMatrixUsers.length} membre{filteredMatrixUsers.length > 1 ? 's' : ''} / {allUsers.length}
                </span>
                <button
                  type="button"
                  onClick={resetAllMatrixFilters}
                  className="px-2 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            )}
          </div>

          {/* Grouped Availability Matrix Table */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
            {teamMatrixDates.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-gray-400">
                Aucune date à venir.
              </div>
            ) : matrixTeamSections.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                  Aucun membre trouvé
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  Ajustez la recherche ou les filtres pour afficher les disponibilités.
                </p>
                {hasActiveMatrixFilter && (
                  <button
                    type="button"
                    onClick={resetAllMatrixFilters}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[72vh]">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead className="sticky top-0 z-20">
                    <tr className="border-b border-slate-200 dark:border-[#222224] bg-[#F4F6F9] dark:bg-[#16161A]">
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-gray-300 sticky left-0 z-30 bg-[#F4F6F9] dark:bg-[#16161A] border-r border-slate-200/70 dark:border-[#222224]">
                        Membre
                      </th>
                      {teamMatrixDates.map(d => (
                        <th
                          key={d}
                          className="py-3 px-3 font-semibold text-center text-slate-700 dark:text-gray-300 border-l border-slate-200 dark:border-[#222224] whitespace-nowrap tabular-nums capitalize"
                        >
                          {formatPlanningDateFr(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixTeamSections.map(section => (
                      <React.Fragment key={section.id}>
                        <tr className="bg-[#F8FAFC] dark:bg-[#151519] border-t border-b border-slate-200 dark:border-[#242429]">
                          <th
                            colSpan={teamMatrixDates.length + 1}
                            scope="colgroup"
                            className="p-0 text-left font-bold text-slate-800 dark:text-gray-100"
                          >
                            <div className="sticky left-0 inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap">
                              {section.dotClass ? (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${section.dotClass}`} />
                              ) : (
                                <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span>{section.title}</span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 font-medium">
                                ({section.members.length})
                              </span>
                            </div>
                          </th>
                        </tr>
                        {section.members.map(user => {
                          const skillsHint = [
                            ...(user.instruments || []),
                            ...(user.vocalRoles || []),
                            ...(user.regieRoles || []),
                            ...(user.vocalProfile?.voiceType ? [user.vocalProfile.voiceType] : [])
                          ].join(' · ');
                          return (
                            <tr
                              key={`${section.id}-${user.uid}`}
                              className="border-b border-slate-200/80 dark:border-[#202026] hover:bg-slate-50 dark:hover:bg-[#16161A]"
                            >
                              <td className="py-2.5 px-4 sticky left-0 z-10 bg-white dark:bg-[#111112] border-r border-slate-200/70 dark:border-[#222224] whitespace-nowrap max-w-[220px]">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {formatMemberDisplayName(user, user.email || 'Membre')}
                                </div>
                                {skillsHint && (
                                  <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                    {skillsHint}
                                  </div>
                                )}
                              </td>
                              {teamMatrixDates.map(date => {
                                const av = availabilitiesByDateUid.get(`${date}::${user.uid}`);
                                const meta = av ? AVAILABILITY_STATUS_META[av.status] : null;
                                return (
                                  <td
                                    key={date}
                                    title={av?.note || meta?.label || 'Non renseigné'}
                                    className="py-2.5 px-3 text-center border-l border-slate-200 dark:border-[#202026] whitespace-nowrap"
                                  >
                                    {meta ? (
                                      <span className={`font-semibold inline-flex items-center gap-1 ${meta.textClass}`}>
                                        <span>{meta.shortLabel}</span>
                                        {av?.note && (
                                          <span
                                            aria-label="Note présente"
                                            className="w-1.5 h-1.5 rounded-full bg-current opacity-70"
                                          />
                                        )}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 dark:text-gray-600">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== OFF-CANVAS DAY DETAIL DRAWER ==================== */}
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
                                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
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
                                                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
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
                                                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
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
                                                        className="text-[11px] font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer tabular-nums"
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

      {/* ==================== MODALS ==================== */}

      {/* Create Planned Date Modal (Louange or Répétition) */}
      <AnimatePresence>
        {isCreatePlanOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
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
                                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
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
                          {/* Accordéon 1 : Setlists existantes du déroulé */}
                          {setlists.length > 0 && (
                            <div>
                              <button
                                type="button"
                                onClick={() => setShowNewPlanDerouleSection(v => !v)}
                                aria-expanded={showNewPlanDerouleSection}
                                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <ChevronRight
                                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                                      showNewPlanDerouleSection ? 'rotate-90 text-slate-700 dark:text-gray-200' : ''
                                    }`}
                                  />
                                  <ListMusic className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                                  <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                                    Déroulé · Setlists existantes
                                  </span>
                                </span>
                                <span className="text-xs text-slate-500 dark:text-gray-400 tabular-nums whitespace-nowrap shrink-0">
                                  {newPlanDerouleEntries.length > 0
                                    ? `${newPlanDerouleEntries.length} ${newPlanDerouleEntries.length > 1 ? 'setlists' : 'setlist'}`
                                    : 'Optionnel'}
                                </span>
                              </button>

                              {showNewPlanDerouleSection && (
                                <div className="pb-4 pt-1">
                                  <PlanningDerouleSetlistsEditor
                                    compact={true}
                                    entries={newPlanDerouleEntries}
                                    canEdit={true}
                                    setlists={setlists}
                                    songsById={songsById}
                                    onChange={setNewPlanDerouleEntries}
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Accordéon 2 : Récurrence */}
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

      {/* Modal: Link Existing Setlist to Active Event */}
      <AnimatePresence>
        {isLinkExistingSetlistOpen && activeTarget && !activeTarget.isReadOnlyLinkedRehearsal && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsLinkExistingSetlistOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-3.5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#222224]">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Ajouter une setlist au déroulé</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate mt-0.5">
                    Événement : {activeTarget.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLinkExistingSetlistOpen(false)}
                  aria-label="Fermer"
                  className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={linkSetlistSearch}
                  onChange={(e) => setLinkSetlistSearch(e.target.value)}
                  placeholder="Rechercher une setlist..."
                  className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/80 dark:divide-[#222226] border border-slate-200 dark:border-[#222224] rounded-lg">
                {(() => {
                  const q = linkSetlistSearch.trim().toLowerCase();
                  const songIdSet = new Set(songs.map(s => s.id));
                  const activeDerouleSetlistIds = new Set(
                    resolveDerouleSetlistEntries({
                      assignment: activeTarget.assignment,
                      primarySetlist: activeTarget.setlist,
                      setlistsById
                    })
                      .map(e => e.setlistId)
                      .filter((id): id is string => Boolean(id))
                  );
                  const linkedAssignmentBySetlistId = new Map<string, PlanningAssignment>();
                  for (const pa of planningAssignments) {
                    if (normalizePlanningEventType(pa.eventType) === 'repetition') continue;
                    if (pa.setlistId) linkedAssignmentBySetlistId.set(pa.setlistId, pa);
                    for (const entry of sanitizeDerouleSetlistMoments(pa.moments)) {
                      if (entry.setlistId && !linkedAssignmentBySetlistId.has(entry.setlistId)) {
                        linkedAssignmentBySetlistId.set(entry.setlistId, pa);
                      }
                    }
                  }
                  const candidates = [...setlists]
                    .filter(st => !q || st.name.toLowerCase().includes(q) || (st.notes || '').toLowerCase().includes(q))
                    .sort((a, b) => {
                      const aInActive = activeDerouleSetlistIds.has(a.id) ? 1 : 0;
                      const bInActive = activeDerouleSetlistIds.has(b.id) ? 1 : 0;
                      if (aInActive !== bInActive) return aInActive - bInActive;
                      const aLinked = linkedAssignmentBySetlistId.has(a.id) ? 1 : 0;
                      const bLinked = linkedAssignmentBySetlistId.has(b.id) ? 1 : 0;
                      if (aLinked !== bLinked) return aLinked - bLinked;
                      return (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name, 'fr');
                    });
                  if (candidates.length === 0) {
                    return (
                      <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-gray-400">
                        Aucune setlist trouvée.
                      </div>
                    );
                  }
                  return candidates.map((st) => {
                    const validCount = st.songIds.filter(id => songIdSet.has(id)).length;
                    const existingEv = linkedAssignmentBySetlistId.get(st.id);
                    const alreadyInThisEvent = activeDerouleSetlistIds.has(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={async () => {
                          if (activeTarget.assignment?.id) {
                            const ok = await linkSetlistToAssignment(st.id, activeTarget.assignment.id);
                            if (ok) {
                              setIsLinkExistingSetlistOpen(false);
                              setFocusedDerouleSetlistId(st.id);
                              setDrawerTab('deroule');
                              showNotification(`Setlist « ${st.name} » ajoutée au déroulé.`, 'success');
                            }
                          } else {
                            const currentEntries = resolveDerouleSetlistEntries({
                              assignment: activeTarget.assignment,
                              primarySetlist: activeTarget.setlist,
                              setlistsById
                            });
                            const nextEntries = appendSetlistToDerouleMoments(currentEntries, {
                              id: st.id,
                              name: st.name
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
                            setIsLinkExistingSetlistOpen(false);
                            setFocusedDerouleSetlistId(st.id);
                            setDrawerTab('deroule');
                            showNotification(`Setlist « ${st.name} » ajoutée au déroulé.`, 'success');
                          }
                        }}
                        className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#19191D] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {st.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mt-0.5 tabular-nums truncate">
                            <span>{validCount} chant{validCount > 1 ? 's' : ''}</span>
                            {isValidIsoDate(st.date) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatPlanningDateFr(st.date)}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className={alreadyInThisEvent || existingEv ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                              {alreadyInThisEvent
                                ? 'Déjà dans ce déroulé'
                                : existingEv
                                  ? `Déjà liée : ${existingEv.title}`
                                  : 'Libre'}
                            </span>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          {alreadyInThisEvent ? 'Ajouter encore' : 'Ajouter'}
                        </span>
                      </button>
                    );
                  });
                })()}
              </div>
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
