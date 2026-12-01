import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileDown,
  Layers,
  ListMusic,
  Lock,
  MapPin,
  Mic2,
  Monitor,
  Music2,
  Pencil,
  Plus,
  Repeat,
  Search,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PlanningAssignment,
  PlanningAvailability,
  PlanningAvailabilityStatus,
  PlanningEventType,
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
import { SetlistSongsPanel } from './SetlistSongsPanel';
import { SetlistAddSongsModal } from './SetlistAddSongsModal';
import { SetlistPdfModal } from './SetlistPdfModal';
import { LiveSetlistPlayer } from './LiveSetlistPlayer';
import {
  AVAILABILITY_STATUS_META,
  DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS,
  MAX_RECURRENCE_OCCURRENCES,
  PLANNING_POLE_ORDER,
  PlanningRecurrenceDurationPreset,
  RECURRENCE_FREQUENCY_LABELS,
  buildAssignedRolesByUid,
  buildLinkedRehearsalSyncPatch,
  buildPlanningPoleMetaMap,
  computeRecurrenceEndDate,
  countAvailableMembers,
  countAvailableMembersForSkill,
  countSlotsByPole,
  extractPoleSkillOptions,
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
  getTodayIsoDate,
  groupRehearsalsByDate,
  isSkillLabelMatch,
  isValidIsoDate,
  mergeTeamMembersIntoSlots,
  normalizePlanningEventType,
  resolveLocationRehearsalDefaults,
  resolveMembersForTeamScope,
  resolvePlanningLocationAddress,
  resolveTeamDefaultLocationPatch,
  sortMembersByAvailability,
  suggestRoleLabelForMemberInPole
} from '../utils/planningUtils';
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
  PlanningDirectionsLink,
  PlanningLocationSelector,
  PlanningLocationsModal,
  PlanningTimeSelect
} from './PlanningLogisticsControls';
import {
  compareMembersByFirstName,
  formatMemberDisplayName,
  resolveMemberDisplayNameByUid
} from '../utils/memberNameUtils';

type PlanningSubTab = 'planning' | 'availabilities' | 'teams';
type CalendarFilter = 'all' | 'mine';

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
    currentGroup,
    allUsers,
    memberSkillsConfig,
    songs,
    setlists,
    selectedSetlist,
    planningTeams,
    planningLocations,
    planningAvailabilities,
    planningAssignments,
    selectedPlanningTargetId,
    setSelectedPlanningTargetId,
    canManagePlanning,
    canManageSetlists,
    setSelectedSetlist,
    setSelectedSong,
    setActiveSetlistIndex,
    isLiveSetlistOpen,
    setIsLiveSetlistOpen,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    createPlanningTeam,
    updatePlanningTeam,
    deletePlanningTeam,
    createPlanningLocation,
    updatePlanningLocation,
    deletePlanningLocation,
    setPlanningAvailability,
    deletePlanningAvailability,
    savePlanningAssignment,
    deletePlanningAssignment,
    showNotification
  } = useApp();

  const poleMetaMap = useMemo(
    () => buildPlanningPoleMetaMap(memberSkillsConfig),
    [memberSkillsConfig]
  );

  const todayIso = getTodayIsoDate();
  const [todayY, todayM] = useMemo(() => {
    const parts = todayIso.split('-').map(Number);
    return [parts[0], parts[1] - 1];
  }, [todayIso]);

  const [subTab, setSubTab] = useState<PlanningSubTab>('planning');
  const [calendarFilter, setCalendarFilter] = useState<CalendarFilter>('all');

  // Shared monthly calendar state
  const [calYear, setCalYear] = useState<number>(todayY);
  const [calMonth, setCalMonth] = useState<number>(todayM);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [isDayDrawerOpen, setIsDayDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'team' | 'setlist'>('team');
  const [isAddSongModalOpen, setIsAddSongModalOpen] = useState(false);
  const [pdfModalSetlist, setPdfModalSetlist] = useState<Setlist | null>(null);
  const [confirmDeleteSetlistId, setConfirmDeleteSetlistId] = useState<string | null>(null);

  // Create / Edit setlist modals
  const [isCreateSetlistOpen, setIsCreateSetlistOpen] = useState(false);
  const [newSetName, setNewSetName] = useState('');
  const [newSetDate, setNewSetDate] = useState(todayIso);
  const [newSetNotes, setNewSetNotes] = useState('');
  const [editingSetlist, setEditingSetlist] = useState<Setlist | null>(null);
  const [editSetName, setEditSetName] = useState('');
  const [editSetDate, setEditSetDate] = useState('');
  const [editSetNotes, setEditSetNotes] = useState('');
  const [createSetlistTargetAssignmentId, setCreateSetlistTargetAssignmentId] = useState<string | null>(null);
  const drawerTeamTabRef = useRef<HTMLButtonElement>(null);
  const drawerSetlistTabRef = useRef<HTMLButtonElement>(null);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(todayY);
  const monthPickerRef = useRef<HTMLDivElement>(null);

  // Logistics editing
  const [isEditingDetails, setIsEditingDetails] = useState(false);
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

  // Locations library management modal
  const [isLocationsModalOpen, setIsLocationsModalOpen] = useState(false);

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

  // Create planned date modal (Louange or Répétition)
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [newPlanType, setNewPlanType] = useState<PlanningEventType>('louange');
  const [newPlanParentId, setNewPlanParentId] = useState<string>('');
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanDate, setNewPlanDate] = useState(todayIso);
  const [newPlanCallTime, setNewPlanCallTime] = useState('08:30');
  const [newPlanServiceTime, setNewPlanServiceTime] = useState('10:00');
  const [newPlanLocation, setNewPlanLocation] = useState('');
  const [newPlanLocationAddress, setNewPlanLocationAddress] = useState('');
  const [newPlanTeamId, setNewPlanTeamId] = useState<string>('');
  const [newPlanNotes, setNewPlanNotes] = useState('');
  const [newPlanCreateSetlist, setNewPlanCreateSetlist] = useState(true);
  const [newPlanRehearsalDrafts, setNewPlanRehearsalDrafts] = useState<
    Array<{ id: string; date: string; time: string; location: string; locationAddress: string }>
  >([]);
  const [newPlanIsRecurring, setNewPlanIsRecurring] = useState(false);
  const [newPlanRecurrenceFreq, setNewPlanRecurrenceFreq] = useState<PlanningRecurrenceFrequency>('weekly');
  const [newPlanRecurrenceDuration, setNewPlanRecurrenceDuration] = useState<PlanningRecurrenceDurationPreset>('3m');
  const [newPlanRecurrenceCustomUntil, setNewPlanRecurrenceCustomUntil] = useState('');

  // Existing-event recurrence conversion & series edit/delete scope modals
  const [isMakeRecurringOpen, setIsMakeRecurringOpen] = useState(false);
  const [makeRecFreq, setMakeRecFreq] = useState<PlanningRecurrenceFrequency>('weekly');
  const [makeRecDuration, setMakeRecDuration] = useState<PlanningRecurrenceDurationPreset>('3m');
  const [makeRecCustomUntil, setMakeRecCustomUntil] = useState('');
  const [makeRecCreateSetlist, setMakeRecCreateSetlist] = useState(true);
  const [isSavingRecurrence, setIsSavingRecurrence] = useState(false);
  const [isSeriesEditScopeOpen, setIsSeriesEditScopeOpen] = useState(false);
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

  // Availabilities view state
  const [availViewMode, setAvailViewMode] = useState<'mine' | 'team'>('mine');
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [editingNoteDate, setEditingNoteDate] = useState<string | null>(null);

  // Teams view state
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<PlanningTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [teamDefaultLocation, setTeamDefaultLocation] = useState('');
  const [teamDefaultLocationAddress, setTeamDefaultLocationAddress] = useState('');
  const [teamMembers, setTeamMembers] = useState<PlanningTeamMember[]>([]);
  const [newTmUid, setNewTmUid] = useState('');
  const [newTmPole, setNewTmPole] = useState<PlanningPole>('musique');
  const [newTmRole, setNewTmRole] = useState('');
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);
  const [teamApplyModalTeam, setTeamApplyModalTeam] = useState<PlanningTeam | null>(null);
  const [teamApplyTargetId, setTeamApplyTargetId] = useState<string>('');
  const [teamApplyMode, setTeamApplyMode] = useState<'append' | 'replace'>('append');

  // Close month picker on outside click / Escape
  useEffect(() => {
    if (!isMonthPickerOpen) return;
    const onDown = (e: MouseEvent) => {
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

  // Close off-canvas drawer on Escape when no secondary modal or inline edit is open
  useEffect(() => {
    if (!isDayDrawerOpen) return;
    const hasOverlayOrInlineEdit =
      isCreatePlanOpen ||
      isApplyModalOpen ||
      isSaveAsTeamOpen ||
      isTeamModalOpen ||
      Boolean(teamApplyModalTeam) ||
      isMonthPickerOpen ||
      isAddSongModalOpen ||
      Boolean(pdfModalSetlist) ||
      isCreateSetlistOpen ||
      Boolean(editingSetlist) ||
      isLiveSetlistOpen ||
      isExportModalOpen ||
      isLocationsModalOpen ||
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
    isCreatePlanOpen,
    isApplyModalOpen,
    isSaveAsTeamOpen,
    isTeamModalOpen,
    teamApplyModalTeam,
    isMonthPickerOpen,
    isAddSongModalOpen,
    pdfModalSetlist,
    isCreateSetlistOpen,
    editingSetlist,
    isLiveSetlistOpen,
    isExportModalOpen,
    isLocationsModalOpen,
    editingSlotId,
    editingNoteDate
  ]);

  useEffect(() => {
    if (!isExportModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExportModalOpen]);

  const existingSongIdsSet = useMemo(() => new Set(songs.map(s => s.id)), [songs]);
  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);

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
    const st = activeTarget?.setlist;
    if (!st) return;
    const validIds = st.songIds.filter(id => existingSongIdsSet.has(id) || id === songId);
    const newSongIds = validIds.includes(songId)
      ? validIds.filter(id => id !== songId)
      : [...validIds, songId];
    await updateSetlist(st.id, { songIds: newSongIds });
  };

  const handleAddMultipleSongsToDrawerSetlist = async (songIdsToAdd: string[]) => {
    const st = activeTarget?.setlist;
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
    const st = activeTarget?.setlist;
    if (!st) return;
    const removeSet = new Set(songIdsToRemove);
    const newIds = st.songIds.filter(id => !removeSet.has(id) && existingSongIdsSet.has(id));
    await updateSetlist(st.id, { songIds: newIds });
  };

  useEffect(() => {
    if (!confirmDeleteSetlistId) return;
    const timer = window.setTimeout(() => setConfirmDeleteSetlistId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteSetlistId]);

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
      if (createSetlistTargetAssignmentId) {
        const parentAssignment = planningAssignments.find(a => a.id === createSetlistTargetAssignmentId);
        if (parentAssignment) {
          await savePlanningAssignment(
            {
              ...parentAssignment,
              id: parentAssignment.id,
              setlistId: newId,
              setlistName: trimmedName
            },
            { silent: true }
          );
        }
      }
      if (isValidIsoDate(newSetDate)) {
        const [y, m] = newSetDate.split('-').map(Number);
        setCalYear(y);
        setCalMonth(m - 1);
        setSelectedDate(newSetDate);
      }
      setSelectedPlanningTargetId(newId);
      setDrawerTab('setlist');
      setIsDayDrawerOpen(true);
    }
    setCreateSetlistTargetAssignmentId(null);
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
      targetDuration: st.targetDuration || 20
    });
    if (newId) {
      setSelectedPlanningTargetId(newId);
      setDrawerTab('setlist');
      showNotification('Setlist dupliquée.', 'success');
    }
  };

  // Unified targets: Louange (setlists + louange planningAssignments) & Répétitions (linked or standalone)
  const { allTargets, louangeTargets, targetsById, rehearsalsByParentId } = useMemo(() => {
    const setlistIds = new Set(setlists.map(s => s.id));
    const setlistsById = new Map<string, Setlist>(setlists.map(s => [s.id, s]));
    const louanges: PlanningTarget[] = [];

    for (const st of setlists) {
      const assignment = getAssignmentForSetlist(planningAssignments, st.id);
      const rawDate = assignment?.date || st.date || '';
      const hasValidDate = isValidIsoDate(rawDate);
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
      if (pa.setlistId && setlistIds.has(pa.setlistId)) continue;
      if (setlistIds.has(pa.id)) continue;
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
    for (const lt of louanges) {
      louangeLookup.set(lt.id, lt);
      if (lt.assignment?.id) louangeLookup.set(lt.assignment.id, lt);
      if (lt.setlist?.id) louangeLookup.set(lt.setlist.id, lt);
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
      rehearsalsByParentId: byParent
    };
  }, [setlists, planningAssignments]);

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
    setExportScope(calendarFilter);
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

  const filteredTargets = useMemo(() => {
    if (calendarFilter !== 'mine') return allTargets;
    return allTargets.filter(t =>
      t.slots.some(s => s.uid && currentUser?.uid && s.uid === currentUser.uid)
    );
  }, [allTargets, calendarFilter, currentUser?.uid]);

  const { targetsByDate, undatedTargets, rehearsalsByDate } = useMemo(() => {
    const byDate = new Map<string, PlanningTarget[]>();
    const undated: PlanningTarget[] = [];
    for (const t of filteredTargets) {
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
      rehearsalsByDate: groupRehearsalsByDate(filteredTargets)
    };
  }, [filteredTargets]);

  // Deep-link from SetlistManager: jump calendar to target's month & date and open drawer
  useEffect(() => {
    if (!selectedPlanningTargetId) return;
    const found = allTargets.find(t => t.id === selectedPlanningTargetId);
    if (!found) return;
    setSubTab('planning');
    if (found.hasValidDate) {
      const [y, m] = found.date.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(found.date);
    }
    setIsDayDrawerOpen(true);
  }, [selectedPlanningTargetId, allTargets]);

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
      const exact = allTargets.find(t => t.id === selectedPlanningTargetId);
      if (exact && (!exact.hasValidDate || exact.date === selectedDate)) {
        return exact;
      }
    }
    return targetsForSelectedDate[0] || null;
  }, [selectedPlanningTargetId, allTargets, selectedDate, targetsForSelectedDate]);

  const followingSeriesTargets = useMemo(
    () => (activeTarget ? findSeriesTargetsToAffect(allTargets, activeTarget, 'this_and_following') : []),
    [allTargets, activeTarget]
  );

  const newPlanRecurrenceUntil = useMemo(
    () =>
      newPlanIsRecurring && newPlanType === 'louange'
        ? computeRecurrenceEndDate(newPlanDate, newPlanRecurrenceDuration, newPlanRecurrenceCustomUntil)
        : '',
    [newPlanIsRecurring, newPlanType, newPlanDate, newPlanRecurrenceDuration, newPlanRecurrenceCustomUntil]
  );

  const newPlanRecurrenceDates = useMemo(
    () =>
      newPlanIsRecurring && newPlanType === 'louange' && newPlanRecurrenceUntil
        ? generateRecurringDates(newPlanDate, newPlanRecurrenceFreq, newPlanRecurrenceUntil, {
            includeStart: true
          })
        : [],
    [newPlanIsRecurring, newPlanType, newPlanDate, newPlanRecurrenceFreq, newPlanRecurrenceUntil]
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

  // Sync logistics draft when activeTarget changes
  useEffect(() => {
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
    setIsSeriesDeleteModalOpen(false);
    if (!activeTarget) return;
    setDetailCallTime(activeTarget.assignment?.callTime || '');
    setDetailServiceTime(activeTarget.assignment?.serviceTime || '');
    setDetailLocation(activeTarget.assignment?.location || '');
    setDetailLocationAddress(
      activeTarget.assignment?.locationAddress ||
        resolvePlanningLocationAddress(activeTarget.assignment?.location, null, planningLocations) ||
        ''
    );
    setDetailNotes(activeTarget.assignment?.notes || '');
  }, [
    activeTarget?.id,
    activeTarget?.assignment?.teamPresetId,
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
  };

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const dayTargets = targetsByDate.get(dateStr) || [];
    setSelectedPlanningTargetId(dayTargets[0]?.id || null);
    setEditingNoteDate(null);
    setIsDayDrawerOpen(true);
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

  const assignedTeamForActiveTarget = useMemo(() => {
    const teamId = activeTarget?.assignment?.teamPresetId;
    if (!teamId) return null;
    return planningTeams.find(t => t.id === teamId) || null;
  }, [activeTarget?.assignment?.teamPresetId, planningTeams]);

  const assignedTeamMembersForDetailDate = useMemo(
    () => resolveMembersForTeamScope(sortedMembersForDetailDate, assignedTeamForActiveTarget, false),
    [sortedMembersForDetailDate, assignedTeamForActiveTarget]
  );

  const filteredMembersForSlotAdd = useMemo(
    () =>
      resolveMembersForTeamScope(
        sortedMembersForDetailDate,
        assignedTeamForActiveTarget,
        showOtherTeamsMembers
      ),
    [sortedMembersForDetailDate, assignedTeamForActiveTarget, showOtherTeamsMembers]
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

  // Persist helper
  const persistSlotsForTarget = async (
    target: PlanningTarget,
    nextSlots: PlanningSlot[],
    extra?: Partial<
      Pick<
        PlanningAssignment,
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
        | 'recurrenceId'
        | 'recurrenceFrequency'
        | 'recurrenceUntil'
      >
    >,
    options?: { silent?: boolean }
  ) => {
    const validDate = target.hasValidDate ? target.date : todayIso;
    await savePlanningAssignment(
      {
        id: target.assignment?.id || target.id,
        eventType: target.eventType,
        parentAssignmentId: target.parentAssignmentId ?? target.assignment?.parentAssignmentId ?? null,
        setlistId: target.setlist?.id ?? target.assignment?.setlistId ?? null,
        setlistName: target.setlist?.name ?? target.assignment?.setlistName ?? target.title,
        date: validDate,
        title: target.title,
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
        slots: nextSlots
      },
      options
    );
  };

  const applyDetailsToSeriesScope = async (scope: 'this_only' | 'this_and_following') => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal || isSavingRecurrence) return;
    const patch = {
      callTime: detailCallTime.trim(),
      serviceTime: detailServiceTime.trim(),
      location: detailLocation.trim(),
      locationAddress: detailLocationAddress.trim(),
      notes: detailNotes.trim()
    };

    if (scope === 'this_only') {
      await persistSlotsForTarget(activeTarget, activeTarget.slots, patch);
      setIsSeriesEditScopeOpen(false);
      setIsEditingDetails(false);
      showNotification('Horaires enregistrés.', 'success');
      return;
    }

    const targets = findSeriesTargetsToAffect(allTargets, activeTarget, 'this_and_following');
    setIsSavingRecurrence(true);
    try {
      for (const target of targets) {
        await persistSlotsForTarget(target, target.slots, patch, { silent: true });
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
    if (
      activeTarget.eventType === 'louange' &&
      activeTarget.assignment?.recurrenceId &&
      followingSeriesTargets.length > 1
    ) {
      setIsSeriesEditScopeOpen(true);
      return;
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
        await savePlanningAssignment(
          {
            eventType: 'louange',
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
            recurrenceId,
            recurrenceFrequency: makeRecFreq,
            recurrenceUntil: until,
            notes: sourceNotes || undefined,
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
    await persistSlotsForTarget(target, merged, {
      teamPresetId: team.id,
      teamPresetName: team.name,
      ...(locPatch.applied
        ? { location: locPatch.location, locationAddress: locPatch.locationAddress || null }
        : {})
    });
    await fillEmptyLocationOnLinkedRehearsals(target, team);
    setShowOtherTeamsMembers(false);
    showNotification(`Équipe « ${team.name} » appliquée.`, 'success');
  };

  const handleAssignTeamToActiveTarget = async (teamId: string) => {
    if (!activeTarget || !canManagePlanning || activeTarget.isReadOnlyLinkedRehearsal) return;
    const team = teamId ? planningTeams.find(t => t.id === teamId) || null : null;
    const locPatch = resolveTeamDefaultLocationPatch(
      activeTarget.assignment?.location,
      activeTarget.assignment?.locationAddress,
      team,
      planningLocations
    );
    await persistSlotsForTarget(activeTarget, activeTarget.slots, {
      teamPresetId: team ? team.id : null,
      teamPresetName: team ? team.name : null,
      ...(locPatch.applied
        ? { location: locPatch.location, locationAddress: locPatch.locationAddress || null }
        : {})
    });
    await fillEmptyLocationOnLinkedRehearsals(activeTarget, team);
    setShowOtherTeamsMembers(false);
    showNotification(
      team ? `Équipe « ${team.name} » assignée.` : 'Équipe retirée de l’événement.',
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

  const openCreateDateModal = (dateStr: string, defaultType: PlanningEventType = 'louange') => {
    setNewPlanType(defaultType);
    setNewPlanParentId('');
    setNewPlanTitle('');
    setNewPlanDate(isValidIsoDate(dateStr) ? dateStr : todayIso);
    setNewPlanCallTime(defaultType === 'louange' ? '08:30' : '');
    setNewPlanServiceTime(defaultType === 'louange' ? '10:00' : '19:30');
    setNewPlanLocation('');
    setNewPlanLocationAddress('');
    setNewPlanTeamId('');
    setNewPlanNotes('');
    setNewPlanCreateSetlist(true);
    setNewPlanRehearsalDrafts([]);
    setNewPlanIsRecurring(false);
    setNewPlanRecurrenceFreq('weekly');
    setNewPlanRecurrenceDuration('3m');
    setNewPlanRecurrenceCustomUntil('');
    setIsCreatePlanOpen(true);
  };

  const handleNewPlanTeamChange = (teamId: string) => {
    setNewPlanTeamId(teamId);
    const team = teamId ? planningTeams.find(t => t.id === teamId) || null : null;
    const locPatch = resolveTeamDefaultLocationPatch(
      newPlanLocation,
      newPlanLocationAddress,
      team,
      planningLocations
    );
    if (locPatch.applied) {
      setNewPlanLocation(locPatch.location);
      setNewPlanLocationAddress(locPatch.locationAddress);
      const matchedLoc = findPlanningLocationByName(locPatch.location, planningLocations);
      if (matchedLoc) {
        if (newPlanType === 'louange') {
          if (matchedLoc.defaultCallTime) setNewPlanCallTime(matchedLoc.defaultCallTime);
          if (matchedLoc.defaultServiceTime) setNewPlanServiceTime(matchedLoc.defaultServiceTime);
        } else if (matchedLoc.defaultRehearsalTime) {
          setNewPlanServiceTime(matchedLoc.defaultRehearsalTime);
        }
      }
      setNewPlanRehearsalDrafts(prev =>
        prev.map(draft => {
          const draftPatch = resolveTeamDefaultLocationPatch(
            draft.location,
            draft.locationAddress,
            team,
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

    const selectedNewTeam = newPlanTeamId
      ? planningTeams.find(t => t.id === newPlanTeamId) || null
      : null;

    if (newPlanType === 'repetition') {
      const parentTarget = newPlanParentId ? targetsById.get(newPlanParentId) : undefined;
      if (parentTarget && parentTarget.eventType === 'louange') {
        const parentId = await ensureParentLouangeAssignmentId(parentTarget);
        const parentTeam = parentTarget.assignment?.teamPresetId
          ? planningTeams.find(t => t.id === parentTarget.assignment?.teamPresetId) || null
          : null;
        const parentLocPatch = resolveTeamDefaultLocationPatch(
          newPlanLocation || parentTarget.assignment?.location,
          newPlanLocationAddress || parentTarget.assignment?.locationAddress,
          parentTeam,
          planningLocations
        );
        const syncPatch = buildLinkedRehearsalSyncPatch({
          title: parentTarget.title,
          setlistId: parentTarget.setlist?.id ?? parentTarget.assignment?.setlistId ?? null,
          setlistName: parentTarget.setlist?.name ?? parentTarget.assignment?.setlistName ?? null,
          teamPresetId: parentTarget.assignment?.teamPresetId ?? null,
          teamPresetName: parentTarget.assignment?.teamPresetName ?? null,
          slots: parentTarget.slots
        });
        const createdId = await savePlanningAssignment(
          {
            eventType: 'repetition',
            parentAssignmentId: parentId,
            date: newPlanDate,
            serviceTime: newPlanServiceTime.trim() || undefined,
            location: parentLocPatch.location || undefined,
            locationAddress: parentLocPatch.locationAddress || undefined,
            notes: newPlanNotes.trim() || undefined,
            ...syncPatch
          },
          { silent: true }
        );
        const [y, m] = newPlanDate.split('-').map(Number);
        setCalYear(y);
        setCalMonth(m - 1);
        setSelectedDate(newPlanDate);
        setSelectedPlanningTargetId(createdId);
        setIsCreatePlanOpen(false);
        setIsDayDrawerOpen(true);
        showNotification(`Répétition synchronisée avec « ${parentTarget.title} ».`, 'success');
        return;
      }

      const standaloneLocPatch = resolveTeamDefaultLocationPatch(
        newPlanLocation,
        newPlanLocationAddress,
        selectedNewTeam,
        planningLocations
      );
      const standaloneTitle = newPlanTitle.trim() || 'Répétition';
      const createdId = await savePlanningAssignment(
        {
          eventType: 'repetition',
          parentAssignmentId: null,
          date: newPlanDate,
          title: standaloneTitle,
          serviceTime: newPlanServiceTime.trim() || undefined,
          location: standaloneLocPatch.location || undefined,
          locationAddress: standaloneLocPatch.locationAddress || undefined,
          teamPresetId: selectedNewTeam?.id ?? null,
          teamPresetName: selectedNewTeam?.name ?? null,
          notes: newPlanNotes.trim() || undefined,
          slots: []
        },
        { silent: true }
      );
      const [y, m] = newPlanDate.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(newPlanDate);
      setSelectedPlanningTargetId(createdId);
      setIsCreatePlanOpen(false);
      setIsDayDrawerOpen(true);
      showNotification(`Répétition « ${standaloneTitle} » créée.`, 'success');
      return;
    }

    const title = newPlanTitle.trim();
    if (!title || isSavingRecurrence) return;
    const louangeLocPatch = resolveTeamDefaultLocationPatch(
      newPlanLocation,
      newPlanLocationAddress,
      selectedNewTeam,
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
          const createdId = await savePlanningAssignment(
            {
              eventType: 'louange',
              parentAssignmentId: null,
              setlistId: createdSetlistId || null,
              setlistName: createdSetlistId ? title : null,
              date: occDate,
              title,
              callTime: newPlanCallTime.trim() || undefined,
              serviceTime: newPlanServiceTime.trim() || undefined,
              location: louangeLocPatch.location || undefined,
              locationAddress: louangeLocPatch.locationAddress || undefined,
              teamPresetId: null,
              teamPresetName: null,
              recurrenceId,
              recurrenceFrequency: newPlanRecurrenceFreq,
              recurrenceUntil: until,
              notes: newPlanNotes.trim() || undefined,
              slots: []
            },
            { silent: true }
          );
          if (!firstTargetId) {
            firstTargetId = createdSetlistId || createdId;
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
          `${dates.length} événement(s) Louange récurrent(s) créé(s)${shouldCreateSetlist ? ' avec setlists' : ''}.`,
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
    const linkedSetlistId = createdSetlistId || null;
    const linkedSetlistName = createdSetlistId ? title : null;

    const createdId = await savePlanningAssignment(
      {
        eventType: 'louange',
        parentAssignmentId: null,
        setlistId: linkedSetlistId,
        setlistName: linkedSetlistName,
        date: newPlanDate,
        title,
        callTime: newPlanCallTime.trim() || undefined,
        serviceTime: newPlanServiceTime.trim() || undefined,
        location: louangeLocPatch.location || undefined,
        locationAddress: louangeLocPatch.locationAddress || undefined,
        teamPresetId: selectedNewTeam?.id ?? null,
        teamPresetName: selectedNewTeam?.name ?? null,
        notes: newPlanNotes.trim() || undefined,
        slots: []
      },
      { silent: true }
    );

    const validRehearsals = newPlanRehearsalDrafts.filter(d => isValidIsoDate(d.date));
    for (const draft of validRehearsals) {
      const draftLocPatch = resolveTeamDefaultLocationPatch(
        draft.location || louangeLocPatch.location,
        draft.locationAddress || louangeLocPatch.locationAddress,
        selectedNewTeam,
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
          teamPresetId: selectedNewTeam?.id ?? null,
          teamPresetName: selectedNewTeam?.name ?? null,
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

  const handleTogglePreferredPole = async (date: string, pole: PlanningPole) => {
    const existing = myAvailByDate.get(date);
    const currentStatus: PlanningAvailabilityStatus = existing?.status || 'available';
    const currentPoles = existing?.preferredPoles || [];
    const nextPoles = currentPoles.includes(pole)
      ? currentPoles.filter(p => p !== pole)
      : [...currentPoles, pole];
    await setPlanningAvailability({
      date,
      status: currentStatus,
      preferredPoles: nextPoles,
      note: existing?.note
    });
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

  // Teams modal helpers
  const openNewTeamModal = () => {
    setEditingTeam(null);
    setTeamName('');
    setTeamDesc('');
    setTeamDefaultLocation('');
    setTeamDefaultLocationAddress('');
    setTeamMembers([]);
    setNewTmUid(sortedUsersByFirstName[0]?.uid || '');
    setNewTmPole('musique');
    setNewTmRole(poleMetaMap.musique.suggestedRoles[0] || '');
    setIsTeamModalOpen(true);
  };

  const openEditTeamModal = (team: PlanningTeam) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setTeamDesc(team.description || '');
    setTeamDefaultLocation(team.defaultLocation || '');
    setTeamDefaultLocationAddress(
      team.defaultLocationAddress ||
        resolvePlanningLocationAddress(team.defaultLocation, null, planningLocations) ||
        ''
    );
    setTeamMembers(team.members);
    setNewTmUid(sortedUsersByFirstName[0]?.uid || '');
    setNewTmPole('musique');
    setNewTmRole(poleMetaMap.musique.suggestedRoles[0] || '');
    setIsTeamModalOpen(true);
  };

  const handleAddMemberToTeamDraft = () => {
    const user = allUsers.find(u => u.uid === newTmUid);
    if (!user) return;
    const roleLabel = newTmRole.trim() || poleMetaMap[newTmPole].suggestedRoles[0] || 'Autre';
    const key = `${user.uid}:${newTmPole}:${roleLabel.toLowerCase()}`;
    if (teamMembers.some(m => `${m.uid}:${m.pole}:${m.roleLabel.toLowerCase()}` === key)) return;
    setTeamMembers(prev => [
      ...prev,
      {
        uid: user.uid,
        displayName: formatMemberDisplayName(user, user.email || 'Membre'),
        pole: newTmPole,
        roleLabel
      }
    ]);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePlanning) return;
    const trimmed = teamName.trim();
    if (!trimmed) return;
    if (editingTeam) {
      await updatePlanningTeam(editingTeam.id, {
        name: trimmed,
        description: teamDesc.trim() || undefined,
        defaultLocation: teamDefaultLocation.trim() || null,
        defaultLocationAddress: teamDefaultLocationAddress.trim() || null,
        members: teamMembers
      });
    } else {
      await createPlanningTeam({
        name: trimmed,
        description: teamDesc.trim() || undefined,
        defaultLocation: teamDefaultLocation.trim() || null,
        defaultLocationAddress: teamDefaultLocationAddress.trim() || null,
        members: teamMembers
      });
    }
    setIsTeamModalOpen(false);
  };

  // Shared Calendar Header + Grid Renderer
  const renderMonthlyCalendar = (mode: 'planning' | 'availabilities') => (
    <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-5 space-y-3.5">
      {/* Calendar Toolbar */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap pb-3 border-b border-slate-200 dark:border-[#202026]">
        <div className="flex items-center gap-2 flex-wrap">
          <div
            ref={monthPickerRef}
            onClick={() => {
              setIsMonthPickerOpen(v => {
                if (!v) setPickerYear(calYear);
                return !v;
              });
            }}
            className="relative flex items-center bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-300 dark:border-[#2A2A30] rounded-lg p-0.5 cursor-pointer"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrevMonth();
              }}
              className="p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-2.5 py-1 min-w-[140px] text-center flex items-center justify-center gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-white capitalize">
                {MONTH_NAMES_FR[calMonth]} {calYear}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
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
              className="p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer"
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
                  <select
                    value={pickerYear}
                    onChange={(e) => setPickerYear(Number(e.target.value))}
                    className="bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] rounded-md px-3 py-1 text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {yearOptions.map(y => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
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

          <button
            type="button"
            onClick={handleGoToday}
            className="px-2.5 py-1.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181D] hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-slate-300 dark:border-[#2C2C34] text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer"
          >
            Aujourd’hui
          </button>
        </div>

        {/* Right Toolbar */}
        {mode === 'planning' ? (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-0.5 bg-[#F4F6F9] dark:bg-[#0A0A0B] p-0.5 rounded-lg border border-slate-200 dark:border-[#222224] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCalendarFilter('all')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  calendarFilter === 'all'
                    ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#333]'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tout
              </button>
              <button
                type="button"
                onClick={() => setCalendarFilter('mine')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  calendarFilter === 'mine'
                    ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#333]'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes services
              </button>
            </div>

            <button
              type="button"
              onClick={openExportModal}
              className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Exporter le Planning</span>
            </button>

            {canManagePlanning && (
              <button
                type="button"
                onClick={() => setIsLocationsModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-600 dark:text-gray-300" />
                <span>Gérer les lieux</span>
              </button>
            )}

            {(canManagePlanning || canManageSetlists) && (
              <button
                type="button"
                onClick={() => openCreateDateModal(selectedDate || todayIso)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Planifier</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-gray-400">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Dispo</span>
            <span>·</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400">Incertain</span>
            <span>·</span>
            <span className="font-semibold text-slate-600 dark:text-zinc-400">Absent</span>
          </div>
        )}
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
          const myAvail = myAvailByDate.get(cell.dateStr);
          const myAvailMeta = myAvail ? AVAILABILITY_STATUS_META[myAvail.status] : null;
          const myAssignedSlots = dayTargets.flatMap(t =>
            t.slots.filter(s => s.uid && currentUser?.uid && s.uid === currentUser.uid)
          );

          return (
            <div
              key={`${cell.dateStr}-${idx}`}
              onClick={() => handleSelectDate(cell.dateStr)}
              className={`min-h-[76px] sm:min-h-[96px] p-1.5 sm:p-2 rounded-lg border flex flex-col justify-between transition-colors cursor-pointer group select-none ${
                isSelected
                  ? 'bg-[#EDF1F5] dark:bg-[#191922] border-blue-500 ring-1 ring-blue-500/50'
                  : isToday
                  ? 'bg-blue-50/70 dark:bg-blue-950/15 border-blue-500/40 hover:border-blue-400'
                  : cell.isCurrentMonth
                  ? 'bg-slate-50/70 dark:bg-[#141417] border-slate-200 dark:border-[#222226] hover:border-slate-300 dark:hover:border-[#34343D]'
                  : 'bg-white/60 dark:bg-[#0E0E10]/60 border-slate-200/60 dark:border-[#1B1B1F] opacity-40 hover:opacity-75'
              }`}
            >
              {/* Top row: day number + quick add or status */}
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center tabular-nums ${
                    isToday
                      ? 'bg-blue-600 text-white'
                      : isSelected
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-slate-800 dark:text-gray-200'
                  }`}
                >
                  {cell.dayNumber}
                </span>

                {mode === 'planning' && canManagePlanning && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDate(cell.dateStr);
                      setSelectedPlanningTargetId(dayTargets[0]?.id || null);
                      setEditingNoteDate(null);
                      openCreateDateModal(cell.dateStr);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-600/15 transition-opacity cursor-pointer"
                    aria-label={`Planifier le ${cell.dayNumber}`}
                    title="Planifier cette date"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}

                {mode === 'availabilities' && myAvailMeta && (
                  <span className={`text-[10px] font-bold truncate ${myAvailMeta.textClass}`}>
                    {myAvailMeta.shortLabel}
                  </span>
                )}
              </div>

              {/* Cell body */}
              {mode === 'planning' ? (
                <div className="mt-1 space-y-1 overflow-hidden">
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
                          isRep
                            ? isFocused
                              ? 'bg-amber-600 text-white border-amber-500'
                              : 'bg-amber-50/90 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-700/50 text-amber-950 dark:text-amber-100 hover:border-amber-500/70'
                            : isFocused
                            ? 'bg-blue-600 text-white border-blue-500'
                            : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                        }`}
                        title={target.title}
                      >
                        <div className="font-semibold truncate">
                          {isRep ? `Répét. · ${target.parentTitle || target.title}` : target.title}
                        </div>
                        <div
                          className={`text-[9px] sm:text-[10px] truncate tabular-nums ${
                            isFocused
                              ? isRep
                                ? 'text-amber-100'
                                : 'text-blue-100'
                              : isRep
                              ? 'text-amber-800/80 dark:text-amber-300/80'
                              : 'text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          {timeBadge ? `${timeBadge} · ` : ''}
                          {hasAny
                            ? `${counts.musique}M · ${counts.chant}C · ${counts.regie}R`
                            : 'À compléter'}
                          {iAmHere ? ' · Moi' : ''}
                        </div>
                      </button>
                    );
                  })}
                  {dayTargets.length > 3 && (
                    <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 pl-1 tabular-nums">
                      +{dayTargets.length - 3}
                    </div>
                  )}
                  {dayRehearsals.slice(0, 2).map(target => (
                    <button
                      key={`reh_${target.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlanningTargetId(target.id);
                        setEditingNoteDate(null);
                        setIsDayDrawerOpen(true);
                      }}
                      className="w-full text-left px-1.5 py-0.5 rounded border border-amber-300/90 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200 hover:border-amber-500/70 text-[10px] truncate transition-colors cursor-pointer tabular-nums"
                      title={`Répétition : ${target.title}${target.assignment?.rehearsalTime ? ` (${target.assignment.rehearsalTime})` : ''}${target.assignment?.rehearsalLocation ? ` · ${target.assignment.rehearsalLocation}` : ''}`}
                    >
                      <span className="font-semibold">Répét.</span>
                      {target.assignment?.rehearsalTime ? ` ${target.assignment.rehearsalTime}` : ''}
                      {' · '}
                      {target.title}
                    </button>
                  ))}
                  {dayRehearsals.length > 2 && (
                    <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 pl-1 tabular-nums">
                      +{dayRehearsals.length - 2} répét.
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-1 space-y-0.5 overflow-hidden text-[10px]">
                  {dayTargets.slice(0, 2).map(t => (
                    <div
                      key={t.id}
                      className={`truncate font-medium ${
                        t.eventType === 'repetition'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-700 dark:text-gray-300'
                      }`}
                      title={t.title}
                    >
                      {t.eventType === 'repetition' ? `Répét. · ${t.parentTitle || t.title}` : t.title}
                    </div>
                  ))}
                  {dayRehearsals.slice(0, 1).map(t => (
                    <div
                      key={`av_reh_${t.id}`}
                      className="truncate text-amber-700 dark:text-amber-400 font-medium tabular-nums"
                      title={`Répétition : ${t.title}`}
                    >
                      Répét. · {t.title}
                    </div>
                  ))}
                  {myAssignedSlots.length > 0 && (
                    <div className="truncate font-semibold text-blue-600 dark:text-blue-400">
                      {myAssignedSlots.map(s => s.roleLabel).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Compact strip for undated setlists in planning mode */}
      {mode === 'planning' && undatedTargets.length > 0 && (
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

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 text-slate-900 dark:text-[#E0E0E0]">
      {/* Page Header & Concise Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <CalendarCheck2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Planning</span>
        </h1>

        <div className="flex items-center gap-1 bg-white dark:bg-[#111112] p-1 rounded-lg border border-slate-200 dark:border-[#222224] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSubTab('planning');
              setIsDayDrawerOpen(false);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'planning'
                ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Calendrier</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('availabilities');
              setIsDayDrawerOpen(false);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'availabilities'
                ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Disponibilités</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('teams');
              setIsDayDrawerOpen(false);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'teams'
                ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span>Équipes</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
              {planningTeams.length}
            </span>
          </button>
        </div>
      </div>

      {/* ==================== SUB-TAB 1: CALENDRIER ==================== */}
      {subTab === 'planning' && renderMonthlyCalendar('planning')}

      {/* ==================== SUB-TAB 2: DISPONIBILITÉS EN CALENDRIER ==================== */}
      {subTab === 'availabilities' && (
        <div className="space-y-4">
          {canManagePlanning && (
            <div className="inline-flex items-center gap-1 bg-white dark:bg-[#111112] p-1 rounded-lg border border-slate-200 dark:border-[#222224]">
              <button
                type="button"
                onClick={() => setAvailViewMode('mine')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  availViewMode === 'mine'
                    ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes réponses
              </button>
              <button
                type="button"
                onClick={() => {
                  setAvailViewMode('team');
                  setIsDayDrawerOpen(false);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  availViewMode === 'team'
                    ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Matrice équipe
              </button>
            </div>
          )}

          {availViewMode === 'mine' || !canManagePlanning ? (
            renderMonthlyCalendar('availabilities')
          ) : (
            /* Responsable Team Availability Matrix */
            <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
              {teamMatrixDates.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-gray-400">
                  Aucune date à venir.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#222224] bg-[#F4F6F9] dark:bg-[#16161A]">
                        <th className="py-3 px-4 font-bold text-slate-700 dark:text-gray-300 sticky left-0 bg-[#F4F6F9] dark:bg-[#16161A]">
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
                    <tbody className="divide-y divide-slate-200 dark:divide-[#202026]">
                      {sortedUsersByFirstName.map(user => (
                        <tr key={user.uid} className="hover:bg-slate-50 dark:hover:bg-[#16161A]">
                          <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white sticky left-0 bg-white dark:bg-[#111112] whitespace-nowrap">
                            {formatMemberDisplayName(user, user.email || 'Membre')}
                          </td>
                          {teamMatrixDates.map(date => {
                            const av = planningAvailabilities.find(
                              a => a.date === date && a.uid === user.uid
                            );
                            const meta = av ? AVAILABILITY_STATUS_META[av.status] : null;
                            return (
                              <td
                                key={date}
                                title={av?.note || meta?.label || 'Non renseigné'}
                                className="py-2.5 px-3 text-center border-l border-slate-200 dark:border-[#202026] whitespace-nowrap"
                              >
                                {meta ? (
                                  <span className={`font-semibold ${meta.textClass}`}>
                                    {meta.shortLabel}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-gray-600">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 3: ÉQUIPES TYPES ==================== */}
      {subTab === 'teams' && (
        <div className="space-y-4">
          {canManagePlanning && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewTeamModal}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle équipe</span>
              </button>
            </div>
          )}

          {planningTeams.length === 0 ? (
            <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-10 text-center space-y-3">
              <Users className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                Aucun modèle enregistré
              </p>
              {canManagePlanning && (
                <button
                  type="button"
                  onClick={openNewTeamModal}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer une équipe</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {planningTeams.map(team => {
                const counts = { musique: 0, chant: 0, regie: 0 };
                for (const m of team.members) counts[m.pole] += 1;

                const teamDefaultAddr = resolvePlanningLocationAddress(
                  team.defaultLocation,
                  team.defaultLocationAddress,
                  planningLocations
                );
                return (
                  <div
                    key={team.id}
                    className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {team.name}
                          </h3>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span>
                              {counts.musique}M · {counts.chant}C · {counts.regie}R
                              {team.description ? ` · ${team.description}` : ''}
                            </span>
                            {team.defaultLocation && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-gray-300 font-medium">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  {team.defaultLocation}
                                </span>
                                {teamDefaultAddr && <PlanningDirectionsLink destination={teamDefaultAddr} compact />}
                              </>
                            )}
                          </div>
                        </div>

                        {canManagePlanning && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditTeamModal(team)}
                              className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 cursor-pointer"
                              title="Modifier"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (confirmDeleteTeamId === team.id) {
                                  await deletePlanningTeam(team.id);
                                  setConfirmDeleteTeamId(null);
                                } else {
                                  setConfirmDeleteTeamId(team.id);
                                }
                              }}
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                confirmDeleteTeamId === team.id
                                  ? 'bg-rose-600 text-white border-rose-500'
                                  : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-rose-600 dark:text-rose-400 border-slate-300 dark:border-[#333] hover:bg-rose-500/15'
                              }`}
                              title={confirmDeleteTeamId === team.id ? 'Confirmer' : 'Supprimer'}
                            >
                              {confirmDeleteTeamId === team.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        {PLANNING_POLE_ORDER.map(pole => {
                          const list = team.members.filter(m => m.pole === pole);
                          if (list.length === 0) return null;
                          return (
                            <div key={pole} className="text-xs flex items-baseline gap-2">
                              <span className={`font-semibold shrink-0 w-16 ${poleMetaMap[pole].accentText}`}>
                                {poleMetaMap[pole].shortLabel}
                              </span>
                              <span className="text-slate-700 dark:text-gray-300">
                                {list
                                  .map(
                                    m =>
                                      `${resolveMemberDisplayNameByUid(m.uid, usersByUid, m.displayName)} (${m.roleLabel})`
                                  )
                                  .join(', ')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {canManagePlanning && allTargets.length > 0 && (
                      <div className="pt-2.5 border-t border-slate-200 dark:border-[#222224] flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setTeamApplyModalTeam(team);
                            setTeamApplyTargetId(activeTarget?.id || allTargets[0].id);
                            setTeamApplyMode('append');
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>Appliquer</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== OFF-CANVAS DAY DETAIL DRAWER ==================== */}
      <AnimatePresence>
        {isDayDrawerOpen &&
          !isLiveSetlistOpen &&
          (subTab === 'planning' ||
            (subTab === 'availabilities' && (availViewMode === 'mine' || !canManagePlanning))) && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[45] bg-black/50 backdrop-blur-[1px] flex justify-end"
            onClick={() => setIsDayDrawerOpen(false)}
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={subTab === 'planning' ? 'Détails du planning' : 'Mes disponibilités'}
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ duration: 0.2, ease: STAGE_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:w-[540px] max-w-full h-full bg-white dark:bg-[#111112] border-l border-slate-200 dark:border-[#222224] shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Sticky Drawer Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#222224] flex items-start justify-between gap-3 shrink-0 bg-white dark:bg-[#111112]">
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white truncate capitalize">
                    {subTab === 'planning' && activeTarget
                      ? activeTarget.title
                      : formatPlanningDateLongFr(selectedDate)}
                  </h2>

                  {subTab === 'planning' ? (
                    activeTarget ? (
                      <div className="text-xs text-slate-600 dark:text-gray-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span
                          className={`font-semibold ${
                            activeTarget.eventType === 'repetition'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {activeTarget.eventType === 'repetition' ? 'Répétition' : 'Louange'}
                        </span>
                        <span>·</span>
                        <span className="capitalize font-medium text-slate-800 dark:text-gray-200">
                          {activeTarget.hasValidDate
                            ? formatPlanningDateLongFr(activeTarget.date)
                            : `Sans date (${todayIso})`}
                        </span>
                        {activeTarget.eventType !== 'repetition' && activeTarget.assignment?.callTime && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Balance {activeTarget.assignment.callTime}
                            </span>
                          </>
                        )}
                        {(activeTarget.assignment?.serviceTime || activeTarget.assignment?.rehearsalTime) && (
                          <>
                            <span>·</span>
                            <span>
                              {activeTarget.eventType === 'repetition'
                                ? `Horaire ${activeTarget.assignment?.serviceTime || activeTarget.assignment?.rehearsalTime}`
                                : `Service ${activeTarget.assignment?.serviceTime}`}
                            </span>
                          </>
                        )}
                        {(activeTarget.assignment?.location || activeTarget.assignment?.rehearsalLocation) && (() => {
                          const headerLoc = activeTarget.assignment?.location || activeTarget.assignment?.rehearsalLocation;
                          const headerAddr = resolvePlanningLocationAddress(
                            headerLoc,
                            activeTarget.assignment?.locationAddress,
                            planningLocations
                          );
                          return (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {headerLoc}
                                </span>
                                {headerAddr && <PlanningDirectionsLink destination={headerAddr} compact />}
                              </span>
                            </>
                          );
                        })()}
                        {(assignedTeamForActiveTarget || activeTarget.assignment?.teamPresetName) && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-slate-700 dark:text-gray-300">
                              Équipe {assignedTeamForActiveTarget?.name || activeTarget.assignment?.teamPresetName}
                            </span>
                          </>
                        )}
                        {activeTarget.eventType === 'louange' &&
                          (rehearsalsByParentId.get(activeTarget.id)?.length || 0) > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                {rehearsalsByParentId.get(activeTarget.id)!.length} répétition
                                {rehearsalsByParentId.get(activeTarget.id)!.length > 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        Aucun service prévu ce jour
                      </div>
                    )
                  ) : (
                    <div className="text-xs text-slate-500 dark:text-gray-400">
                      Disponibilité personnelle
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsDayDrawerOpen(false)}
                  aria-label="Fermer le panneau"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {subTab === 'planning' ? (
                  <>
                    {/* Event switcher if multiple events on selectedDate */}
                    {targetsForSelectedDate.length > 1 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {targetsForSelectedDate.map(t => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedPlanningTargetId(t.id)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              activeTarget?.id === t.id
                                ? t.eventType === 'repetition'
                                  ? 'bg-amber-600 text-white border-amber-500'
                                  : 'bg-blue-600 text-white border-blue-500'
                                : 'bg-[#F4F6F9] dark:bg-[#16161A] border-slate-200 dark:border-[#242429] text-slate-700 dark:text-gray-300'
                            }`}
                          >
                            {t.eventType === 'repetition' ? `Répét. · ${t.parentTitle || t.title}` : t.title}
                          </button>
                        ))}
                      </div>
                    )}

                    {!activeTarget ? (
                      <div className="space-y-3">
                        <div className="bg-[#F4F6F9] dark:bg-[#16161A] border border-slate-200 dark:border-[#242429] rounded-xl p-5 flex flex-col gap-3">
                          <div className="text-xs text-slate-600 dark:text-gray-400">
                            Aucun service planifié pour cette date.
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {(canManagePlanning || canManageSetlists) && (
                              <button
                                type="button"
                                onClick={() => openCreateDateModal(selectedDate)}
                                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Planifier</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {rehearsalsForSelectedDate.length > 0 && (
                          <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl p-3.5 space-y-2">
                            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                              Répétitions prévues ce jour
                            </div>
                            <div className="space-y-1.5">
                              {rehearsalsForSelectedDate.map(t => (
                                <button
                                  key={`drawer_reh_${t.id}`}
                                  type="button"
                                  onClick={() => setSelectedPlanningTargetId(t.id)}
                                  className="w-full text-left text-xs bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] hover:border-amber-500/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-white truncate">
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

                      return (
                      <>
                        {isReadOnlyRehearsal && (
                          <div className="bg-amber-50/90 dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-700/50 rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  Synchronisé en lecture seule avec : {activeTarget.parentTitle || 'Louange'}
                                </span>
                              </div>
                              <p className="text-[11px] text-amber-800/85 dark:text-amber-300/80">
                                Équipe, chants et modifications se gèrent depuis l’événement Louange.
                              </p>
                            </div>
                            {parentLouangeTarget && (
                              <button
                                type="button"
                                onClick={() => jumpToPlanningTarget(parentLouangeTarget)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <span>Ouvrir la Louange</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Drawer Tabs: Équipe & Planning vs Setlist */}
                        <div
                          role="tablist"
                          aria-label="Vues de l'événement"
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowRight' || e.key === 'End') {
                              e.preventDefault();
                              setDrawerTab('setlist');
                              drawerSetlistTabRef.current?.focus();
                            } else if (e.key === 'ArrowLeft' || e.key === 'Home') {
                              e.preventDefault();
                              setDrawerTab('team');
                              drawerTeamTabRef.current?.focus();
                            }
                          }}
                          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-[#17171B] border border-slate-200 dark:border-[#2A2A32]"
                        >
                          <button
                            ref={drawerTeamTabRef}
                            type="button"
                            role="tab"
                            id="planning-drawer-tab-team"
                            aria-selected={drawerTab === 'team'}
                            tabIndex={drawerTab === 'team' ? 0 : -1}
                            onClick={() => setDrawerTab('team')}
                            className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                              drawerTab === 'team'
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/75 dark:hover:bg-[#222228]'
                            }`}
                          >
                            <Users className="w-4 h-4 shrink-0" />
                            <span className="truncate">Équipe &amp; Planning</span>
                          </button>

                          <button
                            ref={drawerSetlistTabRef}
                            type="button"
                            role="tab"
                            id="planning-drawer-tab-setlist"
                            aria-selected={drawerTab === 'setlist'}
                            tabIndex={drawerTab === 'setlist' ? 0 : -1}
                            onClick={() => setDrawerTab('setlist')}
                            className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                              drawerTab === 'setlist'
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/75 dark:hover:bg-[#222228]'
                            }`}
                          >
                            <ListMusic className="w-4 h-4 shrink-0" />
                            <span>Setlist</span>
                            {activeTarget.setlist && (
                              <span
                                className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md transition-colors ${
                                  drawerTab === 'setlist'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-200/90 dark:bg-[#24242C] text-slate-700 dark:text-gray-300'
                                }`}
                              >
                                {activeTarget.setlist.songIds.filter(id => existingSongIdsSet.has(id)).length}
                              </span>
                            )}
                          </button>
                        </div>

                        <div
                          role="tabpanel"
                          aria-labelledby="planning-drawer-tab-team"
                          hidden={drawerTab !== 'team'}
                        >
                          <div className="space-y-4">
                        {/* Event Actions, Schedules & Availability Summary Card */}
                        <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl p-3.5 space-y-3">
                          {canEditActiveTarget && (
                            planningTeams.length > 0 ||
                            activeTarget.slots.some(s => s.uid) ||
                            Boolean(activeTarget.assignment?.recurrenceId) ||
                            (!activeTarget.setlist && activeTarget.assignment)
                          ) && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {planningTeams.length > 0 && (
                                <>
                                  <select
                                    aria-label="Équipe assignée à l’événement"
                                    value={assignedTeamForActiveTarget?.id || ''}
                                    onChange={(e) => void handleAssignTeamToActiveTarget(e.target.value)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-medium text-slate-800 dark:text-gray-200 cursor-pointer focus:outline-none focus:border-blue-500 max-w-[190px]"
                                  >
                                    <option value="">Équipe : Toutes</option>
                                    {planningTeams.map(team => (
                                      <option key={team.id} value={team.id}>
                                        Équipe : {team.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setApplyTeamId(assignedTeamForActiveTarget?.id || planningTeams[0]?.id || '');
                                      setApplyTeamMode(activeTarget.slots.length === 0 ? 'replace' : 'append');
                                      setIsApplyModalOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Layers className="w-3.5 h-3.5" />
                                    <span>Modèle</span>
                                  </button>
                                </>
                              )}

                              {activeTarget.slots.some(s => s.uid) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSaveAsTeamName(activeTarget.title);
                                    setIsSaveAsTeamOpen(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-medium text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                                  title="Enregistrer cette composition comme modèle d’équipe"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                  <span>Sauver</span>
                                </button>
                              )}

                              {activeTarget.assignment?.recurrenceId ? (
                                <button
                                  type="button"
                                  onClick={() => setIsSeriesDeleteModalOpen(true)}
                                  className="px-2 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ml-auto inline-flex items-center gap-1 bg-white dark:bg-[#1C1C1E] text-rose-600 dark:text-rose-400 border-slate-300 dark:border-[#333] hover:bg-rose-500/15"
                                  title="Supprimer cet événement ou la suite de la série"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                !activeTarget.setlist &&
                                activeTarget.assignment && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (confirmDeletePlanId === activeTarget.id) {
                                        await deletePlanningAssignment(activeTarget.id);
                                        setConfirmDeletePlanId(null);
                                        setSelectedPlanningTargetId(null);
                                      } else {
                                        setConfirmDeletePlanId(activeTarget.id);
                                      }
                                    }}
                                    className={`px-2 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ml-auto inline-flex items-center gap-1 ${
                                      confirmDeletePlanId === activeTarget.id
                                        ? 'bg-rose-600 text-white border-rose-500 font-semibold'
                                        : 'bg-white dark:bg-[#1C1C1E] text-rose-600 dark:text-rose-400 border-slate-300 dark:border-[#333] hover:bg-rose-500/15'
                                    }`}
                                    title={
                                      confirmDeletePlanId === activeTarget.id
                                        ? linkedRehearsals.length > 0
                                          ? `Supprimer aussi ${linkedRehearsals.length} répétition(s)`
                                          : 'Confirmer'
                                        : 'Supprimer'
                                    }
                                  >
                                    {confirmDeletePlanId === activeTarget.id ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        {linkedRehearsals.length > 0 && (
                                          <span>+{linkedRehearsals.length} répét.</span>
                                        )}
                                      </>
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )
                              )}
                            </div>
                          )}

                          {/* Schedules & Linked Rehearsals Section */}
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>
                                  {activeTarget.eventType === 'repetition'
                                    ? 'Horaires de répétition'
                                    : 'Horaires & Répétitions'}
                                </span>
                              </span>

                              {canEditActiveTarget && !isEditingDetails && (
                                <div className="flex items-center gap-1.5">
                                  {activeTarget.eventType === 'louange' &&
                                    !activeTarget.assignment?.recurrenceId &&
                                    activeTarget.hasValidDate && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setMakeRecFreq('weekly');
                                          setMakeRecDuration('3m');
                                          setMakeRecCustomUntil('');
                                          setMakeRecCreateSetlist(Boolean(activeTarget.setlist || canManageSetlists));
                                          setIsMakeRecurringOpen(true);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-[11px] font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                      >
                                        <Repeat className="w-3 h-3" />
                                        <span>Rendre récurrent</span>
                                      </button>
                                    )}
                                  <button
                                    type="button"
                                    onClick={() => setIsEditingDetails(true)}
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-[11px] font-medium text-slate-700 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Modifier</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {activeTarget.eventType === 'louange' && activeTarget.assignment?.recurrenceId && (
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] text-[11px] text-slate-600 dark:text-gray-300">
                                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                  <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  <span className="font-semibold text-slate-800 dark:text-gray-100">
                                    Événement récurrent
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {activeTarget.assignment.recurrenceFrequency
                                      ? RECURRENCE_FREQUENCY_LABELS[activeTarget.assignment.recurrenceFrequency]
                                      : 'Série'}
                                  </span>
                                  {activeTarget.assignment.recurrenceUntil && (
                                    <>
                                      <span>·</span>
                                      <span className="tabular-nums">
                                        jusqu’au {formatPlanningDateFr(activeTarget.assignment.recurrenceUntil)}
                                      </span>
                                    </>
                                  )}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums shrink-0">
                                  {followingSeriesTargets.length} à venir
                                </span>
                              </div>
                            )}

                            {!isEditingDetails ? (
                              <div className="space-y-2 text-xs">
                                {activeTarget.eventType === 'repetition' ? (() => {
                                  const repLoc = activeTarget.assignment?.location || activeTarget.assignment?.rehearsalLocation;
                                  const repAddr = resolvePlanningLocationAddress(
                                    repLoc,
                                    activeTarget.assignment?.locationAddress,
                                    planningLocations
                                  );
                                  return (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] rounded-lg px-3 py-2">
                                      <div className="min-w-0">
                                        <div className="text-[11px] text-slate-500 dark:text-gray-400">Date</div>
                                        <div className="font-semibold text-slate-900 dark:text-white tabular-nums capitalize truncate">
                                          {activeTarget.hasValidDate ? formatPlanningDateFr(activeTarget.date) : '—'}
                                        </div>
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-[11px] text-slate-500 dark:text-gray-400">Horaire</div>
                                        <div className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                                          {activeTarget.assignment?.serviceTime || activeTarget.assignment?.rehearsalTime || '—'}
                                        </div>
                                      </div>
                                      <div className="min-w-0 space-y-1">
                                        <div className="text-[11px] text-slate-500 dark:text-gray-400">Lieu</div>
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                                            {repLoc || '—'}
                                          </span>
                                          {repAddr && <PlanningDirectionsLink destination={repAddr} compact />}
                                        </div>
                                        {repAddr && (
                                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                            {repAddr}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })() : (
                                  <>
                                    {(() => {
                                      const louangeLoc = activeTarget.assignment?.location;
                                      const louangeAddr = resolvePlanningLocationAddress(
                                        louangeLoc,
                                        activeTarget.assignment?.locationAddress,
                                        planningLocations
                                      );
                                      return (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] rounded-lg px-3 py-2">
                                          <div className="min-w-0">
                                            <div className="text-[11px] text-slate-500 dark:text-gray-400">Balance</div>
                                            <div className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                                              {activeTarget.assignment?.callTime || '—'}
                                            </div>
                                          </div>
                                          <div className="min-w-0">
                                            <div className="text-[11px] text-slate-500 dark:text-gray-400">Service</div>
                                            <div className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                                              {activeTarget.assignment?.serviceTime || '—'}
                                            </div>
                                          </div>
                                          <div className="min-w-0 space-y-1">
                                            <div className="text-[11px] text-slate-500 dark:text-gray-400">Lieu</div>
                                            <div className="flex items-center justify-between gap-1.5">
                                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                                {louangeLoc || '—'}
                                              </span>
                                              {louangeAddr && <PlanningDirectionsLink destination={louangeAddr} compact />}
                                            </div>
                                            {louangeAddr && (
                                              <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                                {louangeAddr}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* Linked Rehearsals List & Creation inside Louange */}
                                    <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] rounded-lg px-3 py-2.5 space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                                          Répétitions ({linkedRehearsals.length})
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
                                            className="px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-300/80 dark:border-amber-700/50 text-[11px] font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Plus className="w-3 h-3" />
                                            <span>Ajouter une répétition</span>
                                          </button>
                                        )}
                                      </div>

                                      {linkedRehearsals.length === 0 && !isAddingRehearsalInline ? (
                                        activeTarget.assignment?.rehearsalDate ? (() => {
                                          const legacyLoc = activeTarget.assignment.rehearsalLocation;
                                          const legacyAddr = resolvePlanningLocationAddress(legacyLoc, null, planningLocations);
                                          return (
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                                              <div className="min-w-0">
                                                <div className="text-[11px] text-slate-500 dark:text-gray-400">Date</div>
                                                <div className="font-semibold text-slate-900 dark:text-white tabular-nums capitalize truncate">
                                                  {formatPlanningDateFr(activeTarget.assignment.rehearsalDate)}
                                                </div>
                                              </div>
                                              <div className="min-w-0">
                                                <div className="text-[11px] text-slate-500 dark:text-gray-400">Horaire</div>
                                                <div className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                                                  {activeTarget.assignment.rehearsalTime || '—'}
                                                </div>
                                              </div>
                                              <div className="min-w-0 space-y-1">
                                                <div className="text-[11px] text-slate-500 dark:text-gray-400">Lieu</div>
                                                <div className="flex items-center justify-between gap-1.5">
                                                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                                                    {legacyLoc || '—'}
                                                  </span>
                                                  {legacyAddr && <PlanningDirectionsLink destination={legacyAddr} compact />}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })() : (
                                          <div className="text-[11px] text-slate-500 dark:text-gray-400">
                                            Aucune répétition planifiée. L’équipe et les chants sont automatiquement synchronisés sur chaque répétition créée.
                                          </div>
                                        )
                                      ) : (
                                        <div className="divide-y divide-slate-200 dark:divide-[#202026]">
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
                                                  className="py-2 space-y-2"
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
                                                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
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
                                                          setEditRehTime(next.location.defaultRehearsalTime);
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
                                                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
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
                                                className="py-2 first:pt-1 last:pb-0.5 flex items-center justify-between gap-2"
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
                                                    className="p-1 rounded text-slate-500 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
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
                                                          setEditRehTime(repTime || '');
                                                          setEditRehLocation(repLoc || '');
                                                          setEditRehLocationAddress(repAddr || '');
                                                          setEditRehNotes(repNotes || '');
                                                          setIsAddingRehearsalInline(false);
                                                        }}
                                                        className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
                                                        className={`p-1 rounded cursor-pointer ${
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
                                          className="pt-2 border-t border-slate-200 dark:border-[#202026] space-y-2"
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
                                                className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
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
                                                  setInlineRehTime(next.location.defaultRehearsalTime);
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
                                            className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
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
                                  </>
                                )}

                                {activeTarget.assignment?.notes && (
                                  <div className="text-xs text-slate-700 dark:text-gray-300 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] rounded-lg px-3 py-2 whitespace-pre-wrap">
                                    {activeTarget.assignment.notes}
                                  </div>
                                )}
                              </div>
                            ) : canEditActiveTarget ? (
                              <form
                                onSubmit={handleSaveDetails}
                                className="pt-2.5 border-t border-slate-200 dark:border-[#222224] space-y-3"
                              >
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
                                            setDetailServiceTime(next.location.defaultRehearsalTime);
                                          }
                                        } else {
                                          if (next.location.defaultCallTime) {
                                            setDetailCallTime(next.location.defaultCallTime);
                                          }
                                          if (next.location.defaultServiceTime) {
                                            setDetailServiceTime(next.location.defaultServiceTime);
                                          }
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
                                        onChange={setDetailCallTime}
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
                                      onChange={setDetailServiceTime}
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
                                    onClick={() => {
                                      setDetailCallTime(activeTarget.assignment?.callTime || '');
                                      setDetailServiceTime(activeTarget.assignment?.serviceTime || '');
                                      setDetailLocation(activeTarget.assignment?.location || '');
                                      setDetailLocationAddress(
                                        activeTarget.assignment?.locationAddress ||
                                          resolvePlanningLocationAddress(activeTarget.assignment?.location, null, planningLocations) ||
                                          ''
                                      );
                                      setDetailNotes(activeTarget.assignment?.notes || '');
                                      setIsEditingDetails(false);
                                    }}
                                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                  <button
                                    type="submit"
                                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                                  >
                                    Enregistrer
                                  </button>
                                </div>
                              </form>
                            ) : null}
                          </div>

                          {/* Availability summary & quick self-response */}
                          <div className="pt-2.5 border-t border-slate-200 dark:border-[#202026] flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setShowDateAvailPanel(v => !v)}
                                className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer tabular-nums"
                              >
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  Réponses : <strong className="text-emerald-700 dark:text-emerald-400">{availCountsForDetailDate.available}</strong> dispo
                                  {' · '}
                                  <strong className="text-amber-700 dark:text-amber-400">{availCountsForDetailDate.maybe}</strong> incertain
                                  {' · '}
                                  <strong className="text-slate-600 dark:text-zinc-400">{availCountsForDetailDate.unavailable}</strong> absent
                                </span>
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDateAvailPanel ? 'rotate-180' : ''}`} />
                              </button>

                              {activeTarget.hasValidDate && currentUser && (
                                <div className="inline-flex items-center gap-1">
                                  {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(status => {
                                    const meta = AVAILABILITY_STATUS_META[status];
                                    const myStatus = availByUidForDetailDate.get(currentUser.uid)?.status;
                                    const isActive = myStatus === status;
                                    return (
                                      <button
                                        key={status}
                                        type="button"
                                        onClick={() => setPlanningAvailability({ date: activeTarget.date, status })}
                                        className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                                          isActive
                                            ? meta.activeButtonClass
                                            : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2A2A30] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        {meta.shortLabel}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            <AnimatePresence initial={false}>
                              {showDateAvailPanel && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden"
                                >
                                  <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    {sortedMembersForDetailDate.map(({ user, availability }) => {
                                      const statusMeta = availability ? AVAILABILITY_STATUS_META[availability.status] : null;
                                      const canEditMemberAvail =
                                        activeTarget.hasValidDate &&
                                        (canManagePlanning || Boolean(currentUser?.uid && user.uid === currentUser.uid));
                                      return (
                                        <div
                                          key={user.uid}
                                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] text-xs"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                                              {formatMemberDisplayName(user, user.email || 'Membre')}
                                            </div>
                                            {availability?.note && (
                                              <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                                {availability.note}
                                              </div>
                                            )}
                                          </div>
                                          {canEditMemberAvail ? (
                                            <div className="inline-flex items-center gap-1 shrink-0">
                                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(status => {
                                                const meta = AVAILABILITY_STATUS_META[status];
                                                const isActive = availability?.status === status;
                                                return (
                                                  <button
                                                    key={status}
                                                    type="button"
                                                    onClick={() => void handleToggleMemberAvailabilityStatus(user, status, availability)}
                                                    aria-pressed={isActive}
                                                    title={isActive ? `Retirer le statut ${meta.shortLabel}` : `Marquer ${meta.shortLabel}`}
                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                                      isActive
                                                        ? meta.activeButtonClass
                                                        : 'bg-white dark:bg-[#18181D] border-slate-200 dark:border-[#2A2A30] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                                    }`}
                                                  >
                                                    {status === 'unavailable' && <Ban className="w-2.5 h-2.5" />}
                                                    <span>{meta.shortLabel}</span>
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          ) : availability?.status === 'unavailable' ? (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-[10px] font-semibold text-slate-600 dark:text-zinc-300 shrink-0">
                                              <Ban className="w-2.5 h-2.5" />
                                              <span>Absent</span>
                                            </span>
                                          ) : (
                                            <span
                                              className={`text-[11px] font-semibold shrink-0 ${
                                                statusMeta ? statusMeta.textClass : 'text-slate-400 dark:text-gray-500'
                                              }`}
                                            >
                                              {statusMeta ? statusMeta.shortLabel : '—'}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {/* 3 Pôles Stacked inside Drawer */}
                        <div className="space-y-3">
                          {PLANNING_POLE_ORDER.map(pole => {
                            const meta = poleMetaMap[pole];
                            const PoleIcon = POLE_ICONS[pole];
                            const poleSlots = activeTarget.slots.filter(s => s.pole === pole);
                            const isAddingHere = addingPole === pole;
                            const shortHeading =
                              pole === 'musique' ? 'Musiciens' : pole === 'chant' ? 'Chant' : 'Régie';

                            return (
                              <div
                                key={pole}
                                className="bg-white dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl p-3.5 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <PoleIcon className={`w-4 h-4 ${meta.accentText}`} />
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                      {shortHeading}
                                    </h3>
                                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-gray-400">
                                      {poleSlots.length}
                                    </span>
                                  </div>

                                  {canEditActiveTarget && !isAddingHere && (
                                    <button
                                      type="button"
                                      onClick={() => openInlineAddForPole(pole)}
                                      className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-blue-600 dark:text-blue-400 cursor-pointer"
                                      aria-label={`Ajouter en ${shortHeading}`}
                                      title={`Ajouter en ${shortHeading}`}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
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
                                      className="p-3 rounded-xl bg-[#F4F6F9] dark:bg-[#111112] border border-slate-200 dark:border-[#2A2A32] space-y-2.5"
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
                                              className="w-full bg-white dark:bg-[#18181D] border border-slate-300 dark:border-[#333] rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                            <input
                                              type="text"
                                              value={slotRoleLabel}
                                              onChange={(e) => setSlotRoleLabel(e.target.value)}
                                              placeholder="Poste / Instrument"
                                              maxLength={80}
                                              className="w-full bg-white dark:bg-[#18181D] border border-slate-300 dark:border-[#333] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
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
                                          {assignedTeamForActiveTarget && (
                                            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 dark:border-[#23232B] flex-wrap">
                                              <span className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                                                Équipe :{' '}
                                                <strong className="font-semibold text-slate-900 dark:text-white">
                                                  {assignedTeamForActiveTarget.name}
                                                </strong>
                                              </span>
                                              <div
                                                role="group"
                                                aria-label="Filtrer par équipe"
                                                className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-[#1A1A20] border border-slate-300/70 dark:border-[#2C2C34]"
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
                                                  Équipe assignée ({assignedTeamMembersForDetailDate.length})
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
                                            <button
                                              type="button"
                                              onClick={() => setSlotExternalMode(true)}
                                              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                            >
                                              Invité
                                            </button>
                                          </div>

                                          <div className="space-y-2">
                                            {/* Step 1: 2-Column Instrument / Poste Grid */}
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
                                                      className="min-h-[52px] px-2.5 py-2 rounded-lg border text-left flex flex-col justify-between gap-1 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 bg-white dark:bg-[#18181E] border-slate-200 dark:border-[#26262F] hover:border-blue-400 dark:hover:border-blue-500/70 hover:bg-slate-50/70 dark:hover:bg-[#1D1D25]"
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
                                                    Aucun instrument disponible.
                                                  </div>
                                                )}
                                              </div>

                                              <div className="pt-1.5 border-t border-slate-200/80 dark:border-[#23232B] flex items-center justify-between gap-2 flex-wrap">
                                                {pole === 'musique' &&
                                                  slotSkillChoiceGroups.extraChoices.length > 0 ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => setShowExtraInstrumentChoices(v => !v)}
                                                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                                  >
                                                    {showExtraInstrumentChoices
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
                                                  {assignedTeamForActiveTarget && !showOtherTeamsMembers
                                                    ? `Voir l’équipe (${filteredMembersForSlotAdd.length})`
                                                    : `Voir toute l’équipe (${filteredMembersForSlotAdd.length})`}
                                                </button>
                                              </div>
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
                                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#18181D] border border-slate-300 dark:border-[#333] hover:bg-slate-50 dark:hover:bg-[#22222A] text-[11px] font-semibold text-slate-700 dark:text-gray-200 shrink-0 cursor-pointer"
                                                >
                                                  <ChevronLeft className="w-3.5 h-3.5" />
                                                  <span>Retour</span>
                                                </button>
                                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                  {selectedSlotInstrument ||
                                                    (assignedTeamForActiveTarget && !showOtherTeamsMembers
                                                      ? assignedTeamForActiveTarget.name
                                                      : 'Toutes les équipes')}
                                                </span>
                                                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                                  · {selectedSkillAvailableCount} dispo
                                                </span>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => setShowAllMembersForInstrument(v => !v)}
                                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                                  showAllMembersForInstrument
                                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                                                    : 'bg-white dark:bg-[#18181D] text-blue-600 dark:text-blue-400 border-slate-300 dark:border-[#333] hover:bg-slate-50 dark:hover:bg-[#22222A]'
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
                                              className="rounded-lg border border-slate-200 dark:border-[#26262E] bg-white dark:bg-[#151519] overflow-hidden"
                                            >
                                              {visibleMembersForSlotAdd.length === 0 ? (
                                                <div className="px-3 py-5 text-center space-y-2.5">
                                                  <p className="text-xs text-slate-500 dark:text-gray-400">
                                                    {filteredMembersForSlotAdd.length === 0
                                                      ? assignedTeamForActiveTarget && !showOtherTeamsMembers
                                                        ? `Aucun membre dans l’équipe « ${assignedTeamForActiveTarget.name} ».`
                                                        : 'Aucun membre dans ce groupe.'
                                                      : selectedSlotInstrument
                                                        ? assignedTeamForActiveTarget && !showOtherTeamsMembers
                                                          ? `Aucun membre disponible dans « ${assignedTeamForActiveTarget.name} » pour « ${selectedSlotInstrument} ».`
                                                          : `Aucun membre disponible pour « ${selectedSlotInstrument} ».`
                                                        : 'Aucun membre disponible.'}
                                                  </p>
                                                  <div className="flex items-center justify-center gap-2 flex-wrap">
                                                    {!showAllMembersForInstrument && filteredMembersForSlotAdd.length > 0 && (
                                                      <button
                                                        type="button"
                                                        onClick={() => setShowAllMembersForInstrument(true)}
                                                        className="px-3 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C24] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-slate-200 dark:hover:bg-[#25252F] cursor-pointer"
                                                      >
                                                        Voir tous ({filteredMembersForSlotAdd.length})
                                                      </button>
                                                    )}
                                                    {assignedTeamForActiveTarget && !showOtherTeamsMembers && (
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
                                                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-[#202028]">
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
                                                            {isAlreadyAssigned && (
                                                              <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400 shrink-0 truncate max-w-[110px]">
                                                                · Déjà assigné
                                                              </span>
                                                            )}
                                                          </span>
                                                          <span className="shrink-0 flex items-center gap-1.5">
                                                            {isAbsent ? (
                                                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-[10px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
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
                                                            className={`mr-2.5 px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                                                              isAbsent
                                                                ? 'bg-slate-600 dark:bg-zinc-600 text-white border-slate-500 dark:border-zinc-500 shadow-xs hover:bg-slate-500'
                                                                : 'bg-white dark:bg-[#1B1B22] border-slate-200 dark:border-[#2E2E38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-zinc-500 hover:bg-slate-100 dark:hover:bg-zinc-800'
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
                                  <div className="text-xs text-slate-500 dark:text-gray-400 py-1">
                                    Personne d’assigné
                                  </div>
                                ) : (
                                  <div className="divide-y divide-slate-200 dark:divide-[#202026]">
                                    {poleSlots.map(slot => {
                                      const avail = slot.uid ? availByUidForDetailDate.get(slot.uid) : undefined;
                                      const availMeta = avail ? AVAILABILITY_STATUS_META[avail.status] : null;
                                      const isUnavailable = avail?.status === 'unavailable';
                                      const isMe = Boolean(slot.uid && currentUser?.uid && slot.uid === currentUser.uid);

                                      return (
                                        <div
                                          key={slot.id}
                                          className={`py-2 flex items-center justify-between gap-2 ${
                                            isUnavailable ? 'bg-rose-50/70 dark:bg-rose-950/20 -mx-2 px-2 rounded-md' : ''
                                          }`}
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <UserAvatar
                                              displayName={resolveMemberDisplayNameByUid(
                                                slot.uid,
                                                usersByUid,
                                                slot.memberName,
                                                slot.memberName
                                              )}
                                              sizeClass="w-6 h-6 text-[10px]"
                                              iconClass="w-3 h-3"
                                            />
                                            <div className="min-w-0">
                                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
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
                                                <div className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1.5 flex-wrap">
                                                  <span className="truncate">{slot.roleLabel}</span>
                                                  {activeTarget.hasValidDate && isUnavailable && (
                                                    <>
                                                      <span>·</span>
                                                      <span className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-400 font-semibold">
                                                        <AlertTriangle className="w-3 h-3" />
                                                        Absent
                                                      </span>
                                                    </>
                                                  )}
                                                  {activeTarget.hasValidDate && !isUnavailable && availMeta && (
                                                    <>
                                                      <span>·</span>
                                                      <span className={`font-medium ${availMeta.textClass}`}>
                                                        {availMeta.shortLabel}
                                                      </span>
                                                    </>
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
                                                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                title="Modifier le poste"
                                              >
                                                <Edit3 className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleRemoveSlot(slot.id)}
                                                className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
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
                        </div>

                        <div
                          role="tabpanel"
                          aria-labelledby="planning-drawer-tab-setlist"
                          hidden={drawerTab !== 'setlist'}
                        >
                          <div className="space-y-3">
                            {activeTarget.setlist ? (
                              <>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {(() => {
                                      const totalSecs = activeTarget.setlist!.songIds.reduce((total, id) => {
                                        const s = songsById.get(id);
                                        return total + parseDurationToSeconds(s);
                                      }, 0);
                                      if (totalSecs <= 0) return null;
                                      return (
                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 font-mono font-medium text-xs">
                                          <Clock className="w-3 h-3 shrink-0" />
                                          <span>{formatSetlistDuration(totalSecs)}</span>
                                        </span>
                                      );
                                    })()}
                                  </div>

                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {canEditActiveSetlist && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedSetlist(activeTarget.setlist!);
                                          setIsAddSongModalOpen(true);
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Ajouter chant</span>
                                      </button>
                                    )}
                                    {canEditActiveSetlist && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditSetlistModal(activeTarget.setlist!)}
                                        className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                                        title="Modifier les infos de la setlist"
                                        aria-label="Modifier la setlist"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {canEditActiveSetlist && (
                                      <button
                                        type="button"
                                        onClick={() => handleDuplicateSetlist(activeTarget.setlist!)}
                                        className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-cyan-700 dark:hover:text-cyan-400 cursor-pointer"
                                        title="Dupliquer la setlist"
                                        aria-label="Dupliquer la setlist"
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setPdfModalSetlist(activeTarget.setlist!)}
                                      className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                                      title="Partager (QR code, lien ou PDF)"
                                      aria-label="Partager"
                                    >
                                      <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                    </button>
                                    {canEditActiveSetlist && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const st = activeTarget.setlist!;
                                          if (confirmDeleteSetlistId === st.id) {
                                            await deleteSetlist(st.id);
                                            setConfirmDeleteSetlistId(null);
                                            if (selectedSetlist?.id === st.id) {
                                              setSelectedSetlist(null);
                                            }
                                            setSelectedPlanningTargetId(null);
                                          } else {
                                            setConfirmDeleteSetlistId(st.id);
                                          }
                                        }}
                                        className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                          confirmDeleteSetlistId === activeTarget.setlist.id
                                            ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-500 animate-pulse'
                                            : 'bg-white dark:bg-[#1C1C1E] hover:bg-rose-500/15 border-slate-300 dark:border-[#333] text-rose-600 dark:text-rose-400'
                                        }`}
                                        title={
                                          confirmDeleteSetlistId === activeTarget.setlist.id
                                            ? 'Confirmer la suppression'
                                            : 'Supprimer la setlist'
                                        }
                                        aria-label={
                                          confirmDeleteSetlistId === activeTarget.setlist.id
                                            ? 'Confirmer la suppression'
                                            : 'Supprimer la setlist'
                                        }
                                      >
                                        {confirmDeleteSetlistId === activeTarget.setlist.id ? (
                                          <Check className="w-3.5 h-3.5" />
                                        ) : (
                                          <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <SetlistSongsPanel
                                  setlist={activeTarget.setlist}
                                  onLaunchLive={handleLaunchLive}
                                  readOnly={isReadOnlyRehearsal}
                                  onOpenAddSongs={
                                    canEditActiveSetlist
                                      ? (st) => {
                                          setSelectedSetlist(st);
                                          setIsAddSongModalOpen(true);
                                        }
                                      : undefined
                                  }
                                  onEditNotes={canEditActiveSetlist ? handleOpenEditSetlistModal : undefined}
                                />
                              </>
                            ) : (
                              <div className="bg-[#F4F6F9] dark:bg-[#16161A] border border-slate-200 dark:border-[#242429] rounded-xl p-5 flex flex-col gap-3">
                                <div className="text-xs text-slate-600 dark:text-gray-400">
                                  {isReadOnlyRehearsal
                                    ? 'Aucune setlist liée à la Louange parente.'
                                    : 'Aucune setlist liée à cet événement.'}
                                </div>
                                {isReadOnlyRehearsal && parentLouangeTarget ? (
                                  <button
                                    type="button"
                                    onClick={() => jumpToPlanningTarget(parentLouangeTarget)}
                                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start cursor-pointer"
                                  >
                                    <span>Ouvrir la Louange</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  </button>
                                ) : canEditActiveSetlist ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCreateSetlistTargetAssignmentId(activeTarget.assignment?.id || null);
                                      setNewSetDate(activeTarget.hasValidDate ? activeTarget.date : selectedDate);
                                      setNewSetName(activeTarget.title || '');
                                      setNewSetNotes('');
                                      setIsCreateSetlistOpen(true);
                                    }}
                                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Créer une setlist</span>
                                  </button>
                                ) : null}
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                      );
                    })()}
                  </>
                ) : (
                  /* Availabilities Day Drawer Content */
                  (() => {
                    const av = myAvailByDate.get(selectedDate);
                    const currentStatus = av?.status;
                    const preferredPoles = av?.preferredPoles || [];
                    const dayTargets = targetsByDate.get(selectedDate) || [];
                    const myAssigned = dayTargets.flatMap(t =>
                      t.slots.filter(s => s.uid && currentUser?.uid && s.uid === currentUser.uid)
                    );
                    const isEditingNote = editingNoteDate === selectedDate;

                    return (
                      <div className="space-y-4">
                        {/* Events scheduled on this date */}
                        <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl p-3.5 space-y-2">
                          <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                            Services prévus
                          </div>
                          {dayTargets.length === 0 ? (
                            <div className="text-xs text-slate-500 dark:text-gray-400">
                              Aucun service prévu ce jour.
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {dayTargets.map(t => (
                                <div
                                  key={t.id}
                                  className="text-xs bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242429] rounded-lg px-3 py-2 space-y-0.5"
                                >
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {t.title}
                                  </div>
                                  {(t.assignment?.callTime || t.assignment?.serviceTime || t.assignment?.location) && (
                                    <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                                      {[
                                        t.assignment?.callTime ? `Balance ${t.assignment.callTime}` : null,
                                        t.assignment?.serviceTime ? `Service ${t.assignment.serviceTime}` : null,
                                        t.assignment?.location || null
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {myAssigned.length > 0 && (
                            <div className="pt-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                              Affecté : {myAssigned.map(s => s.roleLabel).join(', ')}
                            </div>
                          )}
                        </div>

                        {/* Availability Status Selector */}
                        <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl p-3.5 space-y-3">
                          <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                            Ma réponse
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(status => {
                              const meta = AVAILABILITY_STATUS_META[status];
                              const active = currentStatus === status;
                              return (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() =>
                                    setPlanningAvailability({
                                      date: selectedDate,
                                      status,
                                      preferredPoles: av?.preferredPoles,
                                      note: av?.note
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    active
                                      ? meta.activeButtonClass
                                      : 'bg-white dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-slate-400 dark:hover:border-[#444]'
                                  }`}
                                >
                                  {meta.shortLabel}
                                </button>
                              );
                            })}
                            {av && (
                              <button
                                type="button"
                                onClick={() => deletePlanningAvailability(av.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer ml-auto"
                                title="Effacer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Preferred Poles */}
                          <div className="pt-2.5 border-t border-slate-200 dark:border-[#202026] space-y-2 text-xs">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-slate-500 dark:text-gray-400">Pôles :</span>
                              {PLANNING_POLE_ORDER.map(pole => {
                                const active = preferredPoles.includes(pole);
                                return (
                                  <button
                                    key={pole}
                                    type="button"
                                    onClick={() => handleTogglePreferredPole(selectedDate, pole)}
                                    className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                                      active
                                        ? 'bg-blue-600/15 border-blue-500/50 text-blue-700 dark:text-blue-300 font-semibold'
                                        : 'bg-white dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A30] text-slate-600 dark:text-gray-400'
                                    }`}
                                  >
                                    {poleMetaMap[pole].shortLabel}
                                  </button>
                                );
                              })}
                            </div>

                            {isEditingNote ? (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  await setPlanningAvailability({
                                    date: selectedDate,
                                    status: av?.status || 'available',
                                    preferredPoles: av?.preferredPoles,
                                    note: noteDraft.trim() || undefined
                                  });
                                  setEditingNoteDate(null);
                                }}
                                className="flex items-center gap-1.5 pt-1"
                              >
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setEditingNoteDate(null);
                                  }}
                                  placeholder="Précision..."
                                  maxLength={300}
                                  autoFocus
                                  className="flex-1 bg-white dark:bg-[#1C1C1E] border border-blue-500 rounded px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                                >
                                  OK
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteDate(selectedDate);
                                  setNoteDraft(av?.note || '');
                                }}
                                className="text-left text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                {av?.note ? `Note : « ${av.note} »` : '+ Note'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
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
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-5 pb-3 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Planifier</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCreatePlanOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateStandalonePlan} className="flex-1 overflow-y-auto p-5 pt-4 space-y-3.5">
                {/* Event Type Segmented Selector */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                    Type d’événement
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#EDF1F5] dark:bg-[#17171C] p-1 rounded-lg border border-slate-200 dark:border-[#2A2A32]">
                    <button
                      type="button"
                      onClick={() => {
                        setNewPlanType('louange');
                        setNewPlanParentId('');
                        setNewPlanCallTime('08:30');
                        setNewPlanServiceTime('10:00');
                      }}
                      className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        newPlanType === 'louange'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Louange
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPlanType('repetition');
                        setNewPlanServiceTime('19:30');
                      }}
                      className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        newPlanType === 'repetition'
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Répétition
                    </button>
                  </div>
                </div>

                {newPlanType === 'repetition' ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Louange associée (synchronisation auto)
                      </label>
                      <select
                        value={newPlanParentId}
                        onChange={(e) => {
                          const pid = e.target.value;
                          setNewPlanParentId(pid);
                          const p = pid ? targetsById.get(pid) : undefined;
                          if (p) {
                            const pTeam = p.assignment?.teamPresetId
                              ? planningTeams.find(t => t.id === p.assignment?.teamPresetId) || null
                              : null;
                            const locPatch = resolveTeamDefaultLocationPatch(
                              p.assignment?.location,
                              p.assignment?.locationAddress,
                              pTeam,
                              planningLocations
                            );
                            const rehDefaults = resolveLocationRehearsalDefaults(
                              locPatch.location,
                              locPatch.locationAddress,
                              planningLocations
                            );
                            if (rehDefaults.location) {
                              setNewPlanLocation(rehDefaults.location);
                              setNewPlanLocationAddress(rehDefaults.locationAddress);
                            }
                            if (rehDefaults.time) {
                              setNewPlanServiceTime(rehDefaults.time);
                            }
                          }
                        }}
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                      >
                        <option value="">Aucune (répétition autonome)</option>
                        {louangeTargets.map(lt => (
                          <option key={lt.id} value={lt.id}>
                            {lt.title}
                            {lt.hasValidDate ? ` (${formatPlanningDateFr(lt.date)})` : ''}
                          </option>
                        ))}
                      </select>
                      {newPlanParentId && (
                        <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>
                            Équipe et chants synchronisés depuis cette Louange (fiche verrouillée).
                          </span>
                        </p>
                      )}
                    </div>

                    {!newPlanParentId && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                          Titre *
                        </label>
                        <input
                          type="text"
                          value={newPlanTitle}
                          onChange={(e) => setNewPlanTitle(e.target.value)}
                          placeholder="ex: Répétition générale"
                          maxLength={200}
                          required
                          autoFocus
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Date *
                      </label>
                      <DarkDateInput value={newPlanDate} onChange={setNewPlanDate} />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Lieu
                      </label>
                      <PlanningLocationSelector
                        locationName={newPlanLocation}
                        locationAddress={newPlanLocationAddress}
                        locations={planningLocations}
                        onChange={(next) => {
                          setNewPlanLocation(next.name);
                          setNewPlanLocationAddress(next.address);
                          if (next.location?.defaultRehearsalTime) {
                            setNewPlanServiceTime(next.location.defaultRehearsalTime);
                          }
                        }}
                        canManageLocations={canManagePlanning}
                        onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Horaire
                      </label>
                      <PlanningTimeSelect
                        value={newPlanServiceTime}
                        onChange={setNewPlanServiceTime}
                        ariaLabel="Horaire de répétition"
                      />
                    </div>

                    {!newPlanParentId && planningTeams.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                          Équipe assignée (optionnel)
                        </label>
                        <select
                          value={newPlanTeamId}
                          onChange={(e) => handleNewPlanTeamChange(e.target.value)}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                        >
                          <option value="">Aucune équipe</option>
                          {planningTeams.map(team => (
                            <option key={team.id} value={team.id}>
                              {team.name} ({team.members.length})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Consignes
                      </label>
                      <textarea
                        rows={2}
                        value={newPlanNotes}
                        onChange={(e) => setNewPlanNotes(e.target.value)}
                        placeholder="Infos pratiques pour la répétition..."
                        maxLength={1000}
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Événement Louange *
                      </label>
                      <input
                        type="text"
                        value={newPlanTitle}
                        onChange={(e) => setNewPlanTitle(e.target.value)}
                        placeholder="ex: Culte Dimanche Matin"
                        maxLength={200}
                        required
                        autoFocus
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Date *
                      </label>
                      <DarkDateInput value={newPlanDate} onChange={setNewPlanDate} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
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
                              setNewPlanCallTime(next.location.defaultCallTime);
                            }
                            if (next.location.defaultServiceTime) {
                              setNewPlanServiceTime(next.location.defaultServiceTime);
                            }
                          }
                        }}
                        canManageLocations={canManagePlanning}
                        onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                          Balance
                        </label>
                        <PlanningTimeSelect
                          value={newPlanCallTime}
                          onChange={setNewPlanCallTime}
                          ariaLabel="Horaire de balance"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                          Service
                        </label>
                        <PlanningTimeSelect
                          value={newPlanServiceTime}
                          onChange={setNewPlanServiceTime}
                          ariaLabel="Horaire du service"
                        />
                      </div>
                    </div>

                    {planningTeams.length > 0 && !newPlanIsRecurring && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                          Équipe assignée (optionnel)
                        </label>
                        <select
                          value={newPlanTeamId}
                          onChange={(e) => handleNewPlanTeamChange(e.target.value)}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                        >
                          <option value="">Aucune équipe</option>
                          {planningTeams.map(team => (
                            <option key={team.id} value={team.id}>
                              {team.name} ({team.members.length})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {canManageSetlists && (
                      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPlanCreateSetlist}
                          onChange={(e) => setNewPlanCreateSetlist(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                            Créer une setlist de chants associée
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-gray-400">
                            Génère automatiquement la setlist liée pour y ajouter vos chants.
                          </span>
                        </span>
                      </label>
                    )}

                    {/* Recurrence configuration (Louange only) */}
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] space-y-2.5">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPlanIsRecurring}
                          onChange={(e) => setNewPlanIsRecurring(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                            <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Répéter cet événement (récurrence)</span>
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-gray-400">
                            Duplique le lieu, les horaires et les consignes sans les intégrants.
                          </span>
                        </span>
                      </label>

                      {newPlanIsRecurring && (
                        <div className="pt-2 border-t border-slate-200 dark:border-[#242429] space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                Fréquence
                              </label>
                              <select
                                value={newPlanRecurrenceFreq}
                                onChange={(e) =>
                                  setNewPlanRecurrenceFreq(e.target.value as PlanningRecurrenceFrequency)
                                }
                                className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                              >
                                {(Object.keys(RECURRENCE_FREQUENCY_LABELS) as PlanningRecurrenceFrequency[]).map(
                                  freq => (
                                    <option key={freq} value={freq}>
                                      {RECURRENCE_FREQUENCY_LABELS[freq]}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                                Durée
                              </label>
                              <select
                                value={newPlanRecurrenceDuration}
                                onChange={(e) =>
                                  setNewPlanRecurrenceDuration(e.target.value as PlanningRecurrenceDurationPreset)
                                }
                                className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                              >
                                <option value="1m">Pendant 1 mois</option>
                                <option value="3m">Pendant 3 mois</option>
                                <option value="6m">Pendant 6 mois</option>
                                <option value="1y">Pendant 1 an</option>
                                <option value="custom">Jusqu’à une date précise</option>
                              </select>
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

                          <div className="text-[11px] text-slate-600 dark:text-gray-300 tabular-nums">
                            {newPlanRecurrenceDates.length > 0 ? (
                              <span>
                                <strong className="text-slate-900 dark:text-white">
                                  {newPlanRecurrenceDates.length} date{newPlanRecurrenceDates.length > 1 ? 's' : ''}
                                </strong>
                                {' · '}
                                du {formatPlanningDateFr(newPlanRecurrenceDates[0])} au{' '}
                                {formatPlanningDateFr(newPlanRecurrenceDates[newPlanRecurrenceDates.length - 1])}
                                {newPlanRecurrenceDates.length >= MAX_RECURRENCE_OCCURRENCES
                                  ? ` (plafonné à ${MAX_RECURRENCE_OCCURRENCES})`
                                  : ''}
                              </span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400">
                                Indiquez une date de fin postérieure à la date de départ.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Optional Multiple Linked Rehearsals (non-recurring only) */}
                    {newPlanIsRecurring ? (
                      <div className="pt-2.5 border-t border-slate-200 dark:border-[#222224] text-[11px] text-slate-500 dark:text-gray-400">
                        Les répétitions ne sont pas pré-créées sur une série récurrente : ajoutez-les au fil de l’eau sur chaque date.
                      </div>
                    ) : (
                    <div className="pt-2.5 border-t border-slate-200 dark:border-[#222224] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                          Répétitions liées ({newPlanRehearsalDrafts.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const draftTeam = newPlanTeamId
                              ? planningTeams.find(t => t.id === newPlanTeamId) || null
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
                          }}
                          className="px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-300/80 dark:border-amber-700/50 text-[11px] font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Ajouter</span>
                        </button>
                      </div>

                      {newPlanRehearsalDrafts.map((draft, idx) => (
                        <div
                          key={draft.id}
                          className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-300 tabular-nums">
                              Répétition #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setNewPlanRehearsalDrafts(prev => prev.filter(d => d.id !== draft.id))
                              }
                              className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                              title="Retirer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                                          time: next.location?.defaultRehearsalTime || d.time
                                        }
                                      : d
                                  )
                                )
                              }
                              canManageLocations={canManagePlanning}
                              onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                              selectClassName="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                              inputClassName="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            />
                            <PlanningTimeSelect
                              value={draft.time}
                              onChange={(val) =>
                                setNewPlanRehearsalDrafts(prev =>
                                  prev.map(d => (d.id === draft.id ? { ...d, time: val } : d))
                                )
                              }
                              ariaLabel={`Horaire répétition ${idx + 1}`}
                              className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    )}
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setIsCreatePlanOpen(false)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSavingRecurrence ||
                      !isValidIsoDate(newPlanDate) ||
                      (newPlanType === 'louange' && !newPlanTitle.trim()) ||
                      (newPlanType === 'louange' && newPlanIsRecurring && newPlanRecurrenceDates.length === 0) ||
                      (newPlanType === 'repetition' && !newPlanParentId && !newPlanTitle.trim())
                    }
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                      newPlanType === 'repetition'
                        ? 'bg-amber-600 hover:bg-amber-500'
                        : 'bg-blue-600 hover:bg-blue-500'
                    }`}
                  >
                    {isSavingRecurrence
                      ? 'Création...'
                      : newPlanType === 'louange' && newPlanIsRecurring && newPlanRecurrenceDates.length > 0
                        ? `Créer (${newPlanRecurrenceDates.length})`
                        : 'Créer'}
                  </button>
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
                <select
                  value={applyTeamId}
                  onChange={(e) => setApplyTeamId(e.target.value)}
                  className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  {planningTeams.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.members.length})
                    </option>
                  ))}
                </select>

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

      {/* Create/Edit Team Modal */}
      <AnimatePresence>
        {isTeamModalOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsTeamModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>{editingTeam ? 'Modifier l’équipe' : 'Nouvelle équipe'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTeamModalOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTeam} className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                      Nom *
                    </label>
                    <input
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="ex: Équipe Dimanche A"
                      maxLength={120}
                      required
                      autoFocus
                      className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={teamDesc}
                      onChange={(e) => setTeamDesc(e.target.value)}
                      placeholder="Culte principal"
                      maxLength={500}
                      className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Lieu par défaut (optionnel)
                  </label>
                  <PlanningLocationSelector
                    locationName={teamDefaultLocation}
                    locationAddress={teamDefaultLocationAddress}
                    locations={planningLocations}
                    onChange={(next) => {
                      setTeamDefaultLocation(next.name);
                      setTeamDefaultLocationAddress(next.address);
                    }}
                    canManageLocations={canManagePlanning}
                    onOpenManageLocations={() => setIsLocationsModalOpen(true)}
                  />
                </div>

                <div className="p-3 rounded-lg bg-[#F4F6F9] dark:bg-[#16161A] border border-slate-200 dark:border-[#25252B] grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={newTmUid}
                    onChange={(e) => setNewTmUid(e.target.value)}
                    className="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                  >
                    {sortedUsersByFirstName.map(u => (
                      <option key={u.uid} value={u.uid}>
                        {formatMemberDisplayName(u, u.email || 'Membre')}
                      </option>
                    ))}
                  </select>

                  <select
                    value={newTmPole}
                    onChange={(e) => {
                      const next = e.target.value as PlanningPole;
                      setNewTmPole(next);
                      setNewTmRole(poleMetaMap[next].suggestedRoles[0] || '');
                    }}
                    className="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                  >
                    {PLANNING_POLE_ORDER.map(p => (
                      <option key={p} value={p}>
                        {poleMetaMap[p].shortLabel}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="team-role-suggestions"
                      value={newTmRole}
                      onChange={(e) => setNewTmRole(e.target.value)}
                      placeholder="Poste"
                      maxLength={80}
                      className="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                    <datalist id="team-role-suggestions">
                      {poleMetaMap[newTmPole].suggestedRoles.map(r => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                    <button
                      type="button"
                      onClick={handleAddMemberToTeamDraft}
                      className="px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300 tabular-nums">
                    Membres ({teamMembers.length})
                  </div>
                  {teamMembers.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-gray-400 py-3 text-center border border-dashed border-slate-200 dark:border-[#25252B] rounded-lg">
                      Aucun membre.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#202026] border border-slate-200 dark:border-[#242429] rounded-lg">
                      {teamMembers.map((m, idx) => (
                        <div
                          key={`${m.uid}-${m.pole}-${m.roleLabel}-${idx}`}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {resolveMemberDisplayNameByUid(m.uid, usersByUid, m.displayName)}
                            </span>
                            <span className="text-slate-500 dark:text-gray-400">
                              {' · '}
                              <span className={poleMetaMap[m.pole].accentText}>
                                {poleMetaMap[m.pole].shortLabel}
                              </span>
                              {' · '}
                              {m.roleLabel}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTeamMembers(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setIsTeamModalOpen(false)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!teamName.trim()}
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
                  >
                    {editingTeam ? 'Mettre à jour' : 'Créer'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Apply Team from Teams Tab Modal */}
      <AnimatePresence>
        {teamApplyModalTeam && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setTeamApplyModalTeam(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Appliquer « {teamApplyModalTeam.name} »
                </h3>
                <button
                  type="button"
                  onClick={() => setTeamApplyModalTeam(null)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <select
                  value={teamApplyTargetId}
                  onChange={(e) => setTeamApplyTargetId(e.target.value)}
                  className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  {allTargets
                    .filter(t => !t.isReadOnlyLinkedRehearsal)
                    .map(t => (
                      <option key={t.id} value={t.id}>
                        {t.title} {t.hasValidDate ? `(${formatPlanningDateFr(t.date)})` : ''}
                      </option>
                    ))}
                </select>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setTeamApplyMode('append')}
                    className={`flex-1 py-1.5 rounded-md border font-semibold cursor-pointer ${
                      teamApplyMode === 'append'
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    Compléter
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamApplyMode('replace')}
                    className={`flex-1 py-1.5 rounded-md border font-semibold cursor-pointer ${
                      teamApplyMode === 'replace'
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
                    onClick={() => setTeamApplyModalTeam(null)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = allTargets.find(t => t.id === teamApplyTargetId);
                      if (target) {
                        await handleApplyTeamToTarget(target, teamApplyModalTeam, teamApplyMode);
                        if (target.hasValidDate) {
                          const [y, m] = target.date.split('-').map(Number);
                          setCalYear(y);
                          setCalMonth(m - 1);
                          setSelectedDate(target.date);
                        }
                        setSelectedPlanningTargetId(target.id);
                        setSubTab('planning');
                        setIsDayDrawerOpen(true);
                      }
                      setTeamApplyModalTeam(null);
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

      {activeTarget?.setlist && (
        <SetlistAddSongsModal
          isOpen={isAddSongModalOpen}
          onClose={() => setIsAddSongModalOpen(false)}
          setlist={activeTarget.setlist}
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
              setCreateSetlistTargetAssignmentId(null);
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
                    setCreateSetlistTargetAssignmentId(null);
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
                      setCreateSetlistTargetAssignmentId(null);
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
                  <select
                    value={makeRecFreq}
                    onChange={(e) => setMakeRecFreq(e.target.value as PlanningRecurrenceFrequency)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                  >
                    {(Object.keys(RECURRENCE_FREQUENCY_LABELS) as PlanningRecurrenceFrequency[]).map(freq => (
                      <option key={freq} value={freq}>
                        {RECURRENCE_FREQUENCY_LABELS[freq]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                    Durée
                  </label>
                  <select
                    value={makeRecDuration}
                    onChange={(e) =>
                      setMakeRecDuration(e.target.value as PlanningRecurrenceDurationPreset)
                    }
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-blue-500"
                  >
                    <option value="1m">Pendant 1 mois</option>
                    <option value="3m">Pendant 3 mois</option>
                    <option value="6m">Pendant 6 mois</option>
                    <option value="1y">Pendant 1 an</option>
                    <option value="custom">Jusqu’à une date précise</option>
                  </select>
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
                Appliquer les nouveaux horaires, lieu et consignes (sans modifier les équipes déjà assignées) à :
              </p>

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

      <PlanningLocationsModal
        isOpen={isLocationsModalOpen}
        onClose={() => setIsLocationsModalOpen(false)}
        locations={planningLocations}
        canManageLocations={canManagePlanning}
        onCreateLocation={createPlanningLocation}
        onUpdateLocation={updatePlanningLocation}
        onDeleteLocation={deletePlanningLocation}
      />
    </div>
  );
};
