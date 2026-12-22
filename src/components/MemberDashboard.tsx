import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarCheck2,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  GripVertical,
  HelpCircle,
  LayoutGrid,
  ListMusic,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Mic2,
  Monitor,
  Music2,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MemberNotificationItem,
  PlanningAvailabilityStatus,
  PlanningPole,
  VocalProfile
} from '../types';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  DashboardBlockConfig,
  DashboardBlockHeight,
  DashboardBlockId,
  DashboardBlockWidth,
  formatYearMonthFr,
  getDateBadgePartsFr,
  getIsoYearMonth,
  getMemberUpcomingAssignments,
  getPoleLabelFr,
  getSongsToRehearse,
  getUnansweredPlannedDates,
  isMemberTargetedByAvailabilityRequest,
  moveDashboardBlockByDelta,
  reorderDashboardBlocks,
  sanitizeDashboardLayout,
  snapDashboardHeightFromPx,
  snapDashboardWidthFromRatio,
  updateDashboardBlockSize
} from '../utils/dashboardUtils';
import {
  AVAILABILITY_STATUS_META,
  PLANNING_POLE_ORDER,
  formatPlanningDateFr,
  formatPlanningDateLongFr,
  getTodayIsoDate,
  isValidIsoDate,
  normalizePlanningEventType,
  resolvePlanningLocationAddress
} from '../utils/planningUtils';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../utils/chordUtils';
import { formatMemberDisplayName, splitMemberNameParts } from '../utils/memberNameUtils';
import { formatAccessSummary } from '../utils/accessUtils';
import { formatVocalProfileSummary } from '../utils/vocalRangeUtils';
import { UserAvatar } from '../utils/avatarPresets';
import { PlanningDirectionsLink } from './PlanningLogisticsControls';
import { AvailabilityRequestModal } from './AvailabilityRequestModal';
import { VocalTessituraModal } from './VocalTessituraModal';
import {
  PHONE_MAX_LENGTH,
  buildTelHref,
  buildWhatsAppHref,
  sanitizePhoneInput,
  validatePhoneInput
} from '../utils/memberPhoneUtils';
import { MemberSkillsModal, MemberSkillsModalTab } from './MemberSkillsModal';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';
import {
  MAX_MEMBER_REGIE_ROLES,
  applySkillsMutationToProfile,
  resolveEffectiveRegieRoles
} from '../utils/memberSkillsUtils';

function getDaysUntilLabel(targetIso: string, todayIso: string): string {
  if (!isValidIsoDate(targetIso) || !isValidIsoDate(todayIso)) return '';
  if (targetIso === todayIso) return "Aujourd'hui";
  const t1 = Date.parse(`${todayIso}T00:00:00Z`);
  const t2 = Date.parse(`${targetIso}T00:00:00Z`);
  const diff = Math.round((t2 - t1) / 86_400_000);
  if (diff === 1) return 'Demain';
  if (diff > 1) return `Dans ${diff} j`;
  return `Il y a ${Math.abs(diff)} j`;
}

const BLOCK_LABELS: Record<DashboardBlockId, string> = {
  services: 'Prochains services',
  availabilities: 'Disponibilités',
  songs: 'Chants à répéter',
  notifications: 'Notifications',
  team: 'Mon équipe',
  profile: 'Mon profil'
};

const WIDTH_CLASS_MAP: Record<DashboardBlockWidth, string> = {
  sm: 'lg:col-span-4',
  md: 'lg:col-span-6',
  lg: 'lg:col-span-8',
  full: 'lg:col-span-12'
};

const WIDTH_LABELS: Record<DashboardBlockWidth, string> = {
  sm: '1/3',
  md: '1/2',
  lg: '2/3',
  full: '100%'
};

const HEIGHT_CLASS_MAP: Record<DashboardBlockHeight, string> = {
  compact: 'lg:h-[280px] lg:overflow-y-auto',
  normal: 'lg:h-[420px] lg:overflow-y-auto',
  tall: 'lg:h-[600px] lg:overflow-y-auto'
};

const HEIGHT_LABELS: Record<DashboardBlockHeight, string> = {
  compact: 'Compact',
  normal: 'Normal',
  tall: 'Grand'
};

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

interface ActiveResizeState {
  blockId: DashboardBlockId;
  corner: ResizeCorner;
  startX: number;
  startY: number;
  startWidthPx: number;
  startHeightPx: number;
  containerWidthPx: number;
  previewWidth: DashboardBlockWidth;
  previewHeight: DashboardBlockHeight;
}

function readSavedDashboardLayout(storageKey: string): DashboardBlockConfig[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b }));
    return sanitizeDashboardLayout(JSON.parse(raw));
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b }));
  }
}

export const MemberDashboard: React.FC = () => {
  const {
    currentUser,
    isSuperAdmin,
    currentGroup,
    allUsers,
    songs,
    setlists,
    setlistHistory,
    planningTeams,
    planningLocations,
    planningAvailabilities,
    planningAssignments,
    availabilityRequests,
    memberSkillsConfig,
    personalKeys,
    personalCapos,
    effectiveAccesses,
    isRegieOnly,
    canAccessRepertoire,
    canAccessPlanning,
    canAccessMembers,
    canAccessStage,
    canManagePlanning,
    canManageGroups,
    canAccessSettings,
    memberNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    respondToPlanningSlot,
    setPlanningAvailability,
    deleteAvailabilityRequest,
    updateMemberDirectoryInfo,
    openDashboardRehearsal,
    openDashboardSongInStage,
    openPlanningForSetlist,
    setActiveTab,
    setSelectedPlanningTargetId,
    showNotification
  } = useApp();

  const uid = currentUser?.uid || '';
  const todayIso = getTodayIsoDate();
  const layoutStorageKey = `melobook_dashboard_layout_${uid || 'guest'}`;

  // Layout customization state (order & size per block, persisted in localStorage)
  const [blockLayout, setBlockLayout] = useState<DashboardBlockConfig[]>(() =>
    readSavedDashboardLayout(layoutStorageKey)
  );
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [draggedBlockId, setDraggedBlockId] = useState<DashboardBlockId | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<DashboardBlockId | null>(null);
  const [activeResize, setActiveResize] = useState<ActiveResizeState | null>(null);
  const activeResizeRef = useRef<ActiveResizeState | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBlockLayout(readSavedDashboardLayout(layoutStorageKey));
  }, [layoutStorageKey]);

  useEffect(() => {
    if (!isCustomizing) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      activeResizeRef.current = null;
      setActiveResize(null);
    }
  }, [isCustomizing]);

  const updateLayout = (updater: (prev: DashboardBlockConfig[]) => DashboardBlockConfig[]) => {
    setBlockLayout((prev) => {
      const next = sanitizeDashboardLayout(updater(prev));
      try {
        localStorage.setItem(layoutStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!activeResize) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = activeResizeRef.current;
      if (!current) return;
      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      const xSign = current.corner === 'ne' || current.corner === 'se' ? 1 : -1;
      const ySign = current.corner === 'sw' || current.corner === 'se' ? 1 : -1;
      const targetWidthPx = Math.max(180, current.startWidthPx + dx * xSign);
      const nextWidth = snapDashboardWidthFromRatio(targetWidthPx, current.containerWidthPx);
      const nextHeight = snapDashboardHeightFromPx(current.startHeightPx + dy * ySign);
      const nextState: ActiveResizeState = {
        ...current,
        previewWidth: nextWidth,
        previewHeight: nextHeight
      };
      activeResizeRef.current = nextState;
      setActiveResize(nextState);
    };

    const finishResize = () => {
      const final = activeResizeRef.current;
      activeResizeRef.current = null;
      setActiveResize(null);
      if (!final) return;
      updateLayout((prev) =>
        updateDashboardBlockSize(prev, final.blockId, {
          width: final.previewWidth,
          height: final.previewHeight
        })
      );
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };
  }, [Boolean(activeResize)]);

  const startCornerResize = (
    e: React.PointerEvent<HTMLButtonElement>,
    cfg: DashboardBlockConfig,
    corner: ResizeCorner
  ) => {
    if (!isCustomizing) return;
    e.preventDefault();
    e.stopPropagation();
    const blockEl = blockRefs.current[cfg.id];
    const gridEl = gridRef.current;
    if (!blockEl || !gridEl) return;
    const rect = blockEl.getBoundingClientRect();
    const gridRect = gridEl.getBoundingClientRect();
    const nextState: ActiveResizeState = {
      blockId: cfg.id,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      startWidthPx: rect.width,
      startHeightPx: rect.height,
      containerWidthPx: gridRect.width,
      previewWidth: cfg.width,
      previewHeight: cfg.height
    };
    activeResizeRef.current = nextState;
    setActiveResize(nextState);
  };

  // Filters & interactive UI states
  const [selectedRehearsalSetlistId, setSelectedRehearsalSetlistId] = useState<string>('all');
  const [showAllSongsToRehearse, setShowAllSongsToRehearse] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [availViewMode, setAvailViewMode] = useState<'pending' | 'answered'>('pending');
  const [availMonthFilter, setAvailMonthFilter] = useState<string>('all');
  const [answeredMonthFilter, setAnsweredMonthFilter] = useState<string>('all');
  const [answeredStatusFilter, setAnsweredStatusFilter] = useState<'all' | PlanningAvailabilityStatus>('all');
  const [showAllUnanswered, setShowAllUnanswered] = useState(false);
  const [showAllAnswered, setShowAllAnswered] = useState(false);
  const [availNoteDrafts, setAvailNoteDrafts] = useState<Record<string, string>>({});
  const [openNoteDate, setOpenNoteDate] = useState<string | null>(null);
  const [lastAvailFeedback, setLastAvailFeedback] = useState<{
    date: string;
    status: PlanningAvailabilityStatus;
  } | null>(null);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);

  // Inline audio playback for rehearsal songs with audioUrl
  const [playingAudioSongId, setPlayingAudioSongId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Quick Profile Editor state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftFirstName, setDraftFirstName] = useState('');
  const [draftLastName, setDraftLastName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [draftInstruments, setDraftInstruments] = useState<string[]>([]);
  const [draftVocalRoles, setDraftVocalRoles] = useState<string[]>([]);
  const [draftRegieRoles, setDraftRegieRoles] = useState<string[]>([]);
  const [draftVocalProfile, setDraftVocalProfile] = useState<VocalProfile | null>(null);
  const [customInstrumentInput, setCustomInstrumentInput] = useState('');
  const [customVocalInput, setCustomVocalInput] = useState('');
  const [customRegieInput, setCustomRegieInput] = useState('');
  const [isTessituraOpen, setIsTessituraOpen] = useState(false);
  const [skillsModalTab, setSkillsModalTab] = useState<MemberSkillsModalTab | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const blockRefs = useRef<Record<DashboardBlockId, HTMLDivElement | null>>({
    services: null,
    availabilities: null,
    songs: null,
    notifications: null,
    team: null,
    profile: null
  });

  const scrollToBlock = (id: DashboardBlockId) => {
    blockRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!lastAvailFeedback) return;
    const timer = window.setTimeout(() => setLastAvailFeedback(null), 6000);
    return () => window.clearTimeout(timer);
  }, [lastAvailFeedback]);

  const currentMemberRecord = useMemo(
    () => allUsers.find((u) => u.uid === uid) || currentUser,
    [allUsers, uid, currentUser]
  );

  const firstNameGreeting = useMemo(() => {
    if (currentMemberRecord?.firstName?.trim()) return currentMemberRecord.firstName.trim();
    const parts = splitMemberNameParts(currentMemberRecord);
    return parts.firstName || formatMemberDisplayName(currentMemberRecord, 'Membre');
  }, [currentMemberRecord]);

  const upcomingAssignments = useMemo(
    () =>
      getMemberUpcomingAssignments({
        assignments: planningAssignments,
        setlists,
        uid,
        todayIso
      }),
    [planningAssignments, setlists, uid, todayIso]
  );

  const nextAssignment = upcomingAssignments[0] || null;
  const upcomingAssignedSetlists = useMemo(() => {
    const map = new Map<string, { id: string; name: string; date: string }>();
    for (const item of upcomingAssignments) {
      if (item.setlist && !map.has(item.setlist.id)) {
        map.set(item.setlist.id, {
          id: item.setlist.id,
          name: item.setlist.name,
          date: item.assignment.date
        });
      }
    }
    return Array.from(map.values());
  }, [upcomingAssignments]);

  const songsToRehearse = useMemo(
    () =>
      getSongsToRehearse({
        upcomingAssignments,
        setlists,
        songs,
        personalKeys,
        personalCapos,
        filterSetlistId: selectedRehearsalSetlistId === 'all' ? null : selectedRehearsalSetlistId
      }),
    [upcomingAssignments, setlists, songs, personalKeys, personalCapos, selectedRehearsalSetlistId]
  );

  const myAvailabilitiesByDate = useMemo(() => {
    const map = new Map<string, (typeof planningAvailabilities)[number]>();
    for (const a of planningAvailabilities) {
      if (a.uid === uid && isValidIsoDate(a.date)) {
        map.set(a.date, a);
      }
    }
    return map;
  }, [planningAvailabilities, uid]);

  const targetedRequests = useMemo(() => {
    return availabilityRequests.filter((req) => {
      const hasUpcoming = (req.dates || []).some((d) => isValidIsoDate(d) && d >= todayIso);
      if (!hasUpcoming) return false;
      return canManagePlanning || isMemberTargetedByAvailabilityRequest(req, uid, planningTeams);
    });
  }, [availabilityRequests, todayIso, canManagePlanning, uid, planningTeams]);

  const unansweredPlannedDates = useMemo(
    () =>
      getUnansweredPlannedDates({
        assignments: planningAssignments,
        availabilities: planningAvailabilities,
        uid,
        todayIso
      }),
    [planningAssignments, planningAvailabilities, uid, todayIso]
  );

  const myAnsweredUpcomingDates = useMemo(() => {
    return planningAvailabilities
      .filter((a) => a.uid === uid && isValidIsoDate(a.date) && a.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [planningAvailabilities, uid, todayIso]);

  const assignmentMetaByDate = useMemo(() => {
    const map = new Map<string, { title: string; location?: string; eventType: 'louange' | 'repetition' }>();
    for (const a of planningAssignments) {
      if (!isValidIsoDate(a.date) || map.has(a.date)) continue;
      map.set(a.date, {
        title: a.title || a.setlistName || 'Événement',
        location: a.location,
        eventType: normalizePlanningEventType(a.eventType)
      });
    }
    return map;
  }, [planningAssignments]);

  const unansweredMonthOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of unansweredPlannedDates) {
      const ym = getIsoYearMonth(item.date);
      if (!ym) continue;
      counts.set(ym, (counts.get(ym) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([ym, count]) => ({
      ym,
      label: formatYearMonthFr(ym),
      count
    }));
  }, [unansweredPlannedDates]);

  const answeredMonthOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of myAnsweredUpcomingDates) {
      const ym = getIsoYearMonth(item.date);
      if (!ym) continue;
      counts.set(ym, (counts.get(ym) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([ym, count]) => ({
      ym,
      label: formatYearMonthFr(ym),
      count
    }));
  }, [myAnsweredUpcomingDates]);

  useEffect(() => {
    if (
      availMonthFilter !== 'all' &&
      !unansweredMonthOptions.some((opt) => opt.ym === availMonthFilter)
    ) {
      setAvailMonthFilter('all');
    }
  }, [availMonthFilter, unansweredMonthOptions]);

  useEffect(() => {
    if (
      answeredMonthFilter !== 'all' &&
      !answeredMonthOptions.some((opt) => opt.ym === answeredMonthFilter)
    ) {
      setAnsweredMonthFilter('all');
    }
  }, [answeredMonthFilter, answeredMonthOptions]);

  const filteredUnansweredDates = useMemo(() => {
    if (availMonthFilter === 'all') return unansweredPlannedDates;
    return unansweredPlannedDates.filter((d) => getIsoYearMonth(d.date) === availMonthFilter);
  }, [unansweredPlannedDates, availMonthFilter]);

  const filteredAnsweredDates = useMemo(() => {
    return myAnsweredUpcomingDates.filter((a) => {
      if (answeredMonthFilter !== 'all' && getIsoYearMonth(a.date) !== answeredMonthFilter) {
        return false;
      }
      if (answeredStatusFilter !== 'all' && a.status !== answeredStatusFilter) {
        return false;
      }
      return true;
    });
  }, [myAnsweredUpcomingDates, answeredMonthFilter, answeredStatusFilter]);

  const pendingAvailabilityDatesCount = useMemo(() => {
    const dateSet = new Set(unansweredPlannedDates.map((d) => d.date));
    for (const req of targetedRequests) {
      if (!isMemberTargetedByAvailabilityRequest(req, uid, planningTeams)) continue;
      for (const d of req.dates || []) {
        if (isValidIsoDate(d) && d >= todayIso && !myAvailabilitiesByDate.has(d)) {
          dateSet.add(d);
        }
      }
    }
    return dateSet.size;
  }, [unansweredPlannedDates, targetedRequests, uid, planningTeams, todayIso, myAvailabilitiesByDate]);

  const myTeams = useMemo(
    () =>
      planningTeams
        .map((team) => ({
          team,
          myMembership: team.members.find((m) => m.uid === uid) || null
        }))
        .filter((entry) => entry.myMembership !== null),
    [planningTeams, uid]
  );

  const userByUid = useMemo(() => new Map(allUsers.map((u) => [u.uid, u])), [allUsers]);

  const nextServiceRosterByPole = useMemo(() => {
    const grouped: Record<PlanningPole, typeof planningAssignments[number]['slots']> = {
      musique: [],
      chant: [],
      regie: []
    };
    if (!nextAssignment) return grouped;
    for (const slot of nextAssignment.assignment.slots || []) {
      grouped[slot.pole]?.push(slot);
    }
    return grouped;
  }, [nextAssignment]);

  const filteredNotifications = useMemo(
    () =>
      notifFilter === 'unread'
        ? memberNotifications.filter((n) => n.unread)
        : memberNotifications,
    [memberNotifications, notifFilter]
  );

  const recentParticipationCount = useMemo(() => {
    if (!uid) return 0;
    const pastAssigned = planningAssignments.filter(
      (a) => isValidIsoDate(a.date) && a.date < todayIso && (a.slots || []).some((s) => s.uid === uid)
    ).length;
    return pastAssigned > 0 ? pastAssigned : setlistHistory.filter((h) => h.playedByUid === uid).length;
  }, [planningAssignments, setlistHistory, uid, todayIso]);

  const defaultInstruments = memberSkillsConfig?.instruments || [];
  const defaultVocalRoles = memberSkillsConfig?.vocalRoles || [];
  const defaultRegieRoles = useMemo(
    () => resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );
  const canEditRegieCatalog = Boolean(
    currentGroup && (isSuperAdmin || canManageGroups || currentGroup.ownerId === currentUser?.uid)
  );

  const openProfileEditor = () => {
    const parts = splitMemberNameParts(currentMemberRecord);
    setDraftFirstName(parts.firstName || '');
    setDraftLastName(parts.lastName || '');
    setDraftPhone(currentMemberRecord?.phone || currentUser?.phone || '');
    setPhoneError(null);
    setDraftInstruments(currentMemberRecord?.instruments || []);
    setDraftVocalRoles(currentMemberRecord?.vocalRoles || []);
    setDraftRegieRoles(currentMemberRecord?.regieRoles || []);
    setDraftVocalProfile(currentMemberRecord?.vocalProfile || null);
    setCustomInstrumentInput('');
    setCustomVocalInput('');
    setCustomRegieInput('');
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const nextPhoneError = validatePhoneInput(draftPhone);
    if (nextPhoneError) {
      setPhoneError(nextPhoneError);
      return;
    }
    setPhoneError(null);
    setIsSavingProfile(true);
    try {
      await updateMemberDirectoryInfo(uid, {
        firstName: draftFirstName,
        lastName: draftLastName,
        phone: sanitizePhoneInput(draftPhone),
        instruments: draftInstruments,
        vocalRoles: draftVocalRoles,
        regieRoles: draftRegieRoles,
        vocalProfile: draftVocalProfile
      });
      setIsEditingProfile(false);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleCopyPhone = async (phoneValue: string) => {
    try {
      await navigator.clipboard.writeText(phoneValue);
      showNotification({ title: 'Numéro copié', type: 'success' });
    } catch {
      showNotification({ title: 'Copie impossible', type: 'error' });
    }
  };

  const handleToggleAvailability = async (
    date: string,
    status: PlanningAvailabilityStatus,
    showFeedback = false
  ) => {
    const existing = myAvailabilitiesByDate.get(date);
    const note = availNoteDrafts[date] !== undefined ? availNoteDrafts[date] : existing?.note;
    await setPlanningAvailability({
      date,
      status,
      note: note ?? null
    });
    if (showFeedback) {
      setLastAvailFeedback({ date, status });
    }
    if (openNoteDate === date) {
      setOpenNoteDate(null);
    }
  };

  const handleSaveNoteOnly = async (date: string) => {
    const existing = myAvailabilitiesByDate.get(date);
    if (!existing) {
      setOpenNoteDate(null);
      return;
    }
    const note = availNoteDrafts[date] !== undefined ? availNoteDrafts[date] : existing.note;
    await setPlanningAvailability({
      date,
      status: existing.status,
      note: note ?? null
    });
    setOpenNoteDate(null);
  };

  const handleNotificationAction = async (item: MemberNotificationItem) => {
    await markNotificationRead(item.id);
    if (item.targetSongId && canAccessStage) {
      openDashboardSongInStage(item.targetSongId, item.targetSetlistId || null);
      return;
    }
    if (item.targetSetlistId && item.targetTab === 'stage') {
      openDashboardRehearsal(item.targetSetlistId, 0);
      return;
    }
    if (item.category === 'availability') {
      scrollToBlock('availabilities');
      return;
    }
    if (item.targetPlanningId && item.targetTab === 'planning') {
      setSelectedPlanningTargetId(item.targetPlanningId);
      setActiveTab('planning');
      return;
    }
    if (item.targetTab && item.targetTab !== 'dashboard') {
      setActiveTab(item.targetTab);
    }
  };

  const toggleInlineAudio = (songId: string, audioUrl?: string) => {
    if (!audioUrl) return;
    if (playingAudioSongId === songId && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
      setPlayingAudioSongId(null);
      return;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    const audio = new Audio(audioUrl);
    audio.onended = () => setPlayingAudioSongId(null);
    audio.onerror = () => setPlayingAudioSongId(null);
    audio.play().catch(() => setPlayingAudioSongId(null));
    audioPlayerRef.current = audio;
    setPlayingAudioSongId(songId);
  };

  const personalKeysCount = Object.keys(personalKeys || {}).length;
  const personalCaposCount = Object.keys(personalCapos || {}).length;

  const getAvailabilityStatusVisual = (statusKey: PlanningAvailabilityStatus, active: boolean) => {
    if (statusKey === 'available') {
      return active
        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
        : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/5';
    }
    if (statusKey === 'maybe') {
      return active
        ? 'bg-amber-500 text-white border-amber-400 shadow-xs'
        : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-amber-500/60 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-500/5';
    }
    return active
      ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
      : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-rose-500/60 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/5';
  };

  const renderAvailabilityIcon = (statusKey: PlanningAvailabilityStatus) => {
    if (statusKey === 'available') return <Check className="w-3 h-3 shrink-0" />;
    if (statusKey === 'maybe') return <HelpCircle className="w-3 h-3 shrink-0" />;
    return <X className="w-3 h-3 shrink-0" />;
  };

  const renderBlockCustomizeBar = (
    index: number,
    effectiveWidth: DashboardBlockWidth,
    effectiveHeight: DashboardBlockHeight
  ) => {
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

  const renderBlockContent = (cfg: DashboardBlockConfig, index: number) => {
    const isResizingThis = activeResize?.blockId === cfg.id;
    const effectiveWidth = isResizingThis ? activeResize.previewWidth : cfg.width;
    const effectiveHeight = isResizingThis ? activeResize.previewHeight : cfg.height;
    const padClass =
      effectiveHeight === 'compact'
        ? 'p-3.5 sm:p-4'
        : effectiveHeight === 'tall'
          ? 'p-5 sm:p-6'
          : 'p-4 sm:p-5';
    const sectionHeightClass = HEIGHT_CLASS_MAP[effectiveHeight];

    if (cfg.id === 'services') {
      const secondaryLimit = effectiveHeight === 'compact' ? 2 : effectiveHeight === 'tall' ? 8 : 4;
      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Mes prochains services et setlists
              </h2>
            </div>
            {canAccessPlanning && (
              <button
                type="button"
                onClick={() => setActiveTab('planning')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Tout le planning</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {upcomingAssignments.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-2.5">
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                Aucune convocation à venir
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollToBlock('availabilities')}
                  className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer transition-colors"
                >
                  Indiquer mes dispos
                </button>
                {canAccessPlanning && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('planning')}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer transition-colors"
                  >
                    Voir le planning
                  </button>
                )}
                {canAccessRepertoire && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('repertoire')}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Parcourir les chants
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {nextAssignment && (() => {
                const { assignment, setlist, mySlots, linkedRehearsal } = nextAssignment;
                const eventKind =
                  normalizePlanningEventType(assignment.eventType) === 'repetition'
                    ? 'Répétition'
                    : 'Louange';
                const locationAddress = resolvePlanningLocationAddress(
                  assignment.location,
                  assignment.locationAddress,
                  planningLocations
                );
                const durationSummary = setlist
                  ? computeSetlistDurationSummary(
                      setlist.songIds.map((sid) => ({
                        song: songs.find((item) => item.id === sid),
                        overrideDuration: setlist.songOverrides?.[sid]?.duration
                      }))
                    )
                  : { totalSeconds: 0, isApproximate: false, label: '' };

                return (
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {getDaysUntilLabel(assignment.date, todayIso)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{eventKind}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPlanningDateLongFr(assignment.date)}</span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                          {assignment.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          {(assignment.callTime || assignment.serviceTime) && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {assignment.callTime ? `Appel ${assignment.callTime}` : ''}
                                {assignment.callTime && assignment.serviceTime ? ' · ' : ''}
                                {assignment.serviceTime ? `Service ${assignment.serviceTime}` : ''}
                              </span>
                            </span>
                          )}
                          {assignment.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span>{assignment.location}</span>
                            </span>
                          )}
                          <PlanningDirectionsLink destination={locationAddress} compact />
                        </div>
                      </div>

                      {setlist && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDashboardRehearsal(setlist.id)}
                            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Mode Répétition / Live</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPlanningForSetlist(setlist.id)}
                            className="px-3 py-2 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#222225] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 whitespace-nowrap cursor-pointer transition-colors"
                          >
                            Détails
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-[#2A2A2D] space-y-2.5">
                      {mySlots.map((slot) => {
                        const isConfirmed = slot.status === 'confirmed';
                        const isDeclined = slot.status === 'declined';
                        return (
                          <div
                            key={slot.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                Mon poste : {slot.roleLabel}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="text-slate-600 dark:text-gray-400">
                                Pôle {getPoleLabelFr(slot.pole)}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span
                                className={`font-semibold ${
                                  isConfirmed
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : isDeclined
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {isConfirmed
                                  ? 'Présence confirmée'
                                  : isDeclined
                                    ? 'Indisponible signalé'
                                    : 'À confirmer'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => respondToPlanningSlot(assignment.id, slot.id, 'confirmed')}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                  isConfirmed
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-emerald-500/60'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Confirmer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => respondToPlanningSlot(assignment.id, slot.id, 'declined')}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                  isDeclined
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-rose-500/60'
                                }`}
                              >
                                <X className="w-3 h-3" />
                                <span>Indisponible</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                        {setlist && (
                          <span className="inline-flex items-center gap-1.5">
                            <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-medium text-slate-800 dark:text-gray-200">
                              {setlist.name}
                            </span>
                            <span>
                              ({setlist.songIds.length} chant{setlist.songIds.length > 1 ? 's' : ''}
                              {durationSummary.label ? (
                                <>
                                  {' · '}
                                  <span
                                    title={durationSummary.isApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                                  >
                                    {durationSummary.label}
                                  </span>
                                </>
                              ) : ''})
                            </span>
                          </span>
                        )}
                        {linkedRehearsal && (
                          <span className="inline-flex items-center gap-1.5">
                            <Radio className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                            <span>
                              Répétition : {formatPlanningDateFr(linkedRehearsal.date)}
                              {linkedRehearsal.callTime ? ` à ${linkedRehearsal.callTime}` : ''}
                              {linkedRehearsal.location ? ` · ${linkedRehearsal.location}` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {upcomingAssignments.length > 1 && (
                <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                  {upcomingAssignments.slice(1, 1 + secondaryLimit).map(({ assignment, setlist, mySlots }) => {
                    const mainSlot = mySlots[0];
                    const isConfirmed = mainSlot?.status === 'confirmed';
                    const isDeclined = mainSlot?.status === 'declined';
                    return (
                      <div
                        key={assignment.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-gray-400 tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatPlanningDateFr(assignment.date)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{mainSlot?.roleLabel || 'Membre'}</span>
                            {assignment.callTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{assignment.callTime}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isConfirmed
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : isDeclined
                                    ? 'text-rose-700 dark:text-rose-400 font-medium'
                                    : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {isConfirmed ? 'Confirmé' : isDeclined ? 'Décliné' : 'À confirmer'}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {assignment.title}
                            {setlist ? ` — ${setlist.name}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {mainSlot && mainSlot.status !== 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => respondToPlanningSlot(assignment.id, mainSlot.id, 'confirmed')}
                              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-emerald-600 hover:text-white border border-slate-300 dark:border-[#333] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Confirmer
                            </button>
                          )}
                          {setlist ? (
                            <button
                              type="button"
                              onClick={() => openDashboardRehearsal(setlist.id)}
                              className="px-2.5 py-1.5 rounded-md bg-blue-600/10 hover:bg-blue-600 hover:text-white border border-blue-500/30 text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Répéter</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanningTargetId(assignment.id);
                                setActiveTab('planning');
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                            >
                              Voir
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      );
    }

    if (cfg.id === 'songs') {
      const songCap = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 20 : 7;
      const visibleSongs = showAllSongsToRehearse ? songsToRehearse : songsToRehearse.slice(0, songCap);
      const hiddenSongsCount = Math.max(0, songsToRehearse.length - visibleSongs.length);

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Music2 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Chants à répéter
              </h2>
              {songsToRehearse.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-slate-100 dark:bg-[#1F1F23] text-slate-700 dark:text-gray-300">
                  {songsToRehearse.length}
                </span>
              )}
            </div>

            {upcomingAssignedSetlists.length > 1 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedRehearsalSetlistId('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    selectedRehearsalSetlistId === 'all'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Toutes
                </button>
                {upcomingAssignedSetlists.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedRehearsalSetlistId(st.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      selectedRehearsalSetlistId === st.id
                        ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {songsToRehearse.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                Aucun chant à préparer pour le moment
              </p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Les chants apparaîtront dès qu'une setlist sera liée à un prochain service.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                {visibleSongs.map((item, idx) => {
                  const hasCustomKey = Boolean(item.personalKey && item.personalKey !== item.setlistKey);
                  const isPlayingThis = playingAudioSongId === item.song.id;
                  const externalMediaUrl =
                    item.song.youtubeUrl || item.song.spotifyUrl || undefined;

                  return (
                    <div
                      key={`${item.setlistId}-${item.song.id}`}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-[#161618] px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono text-slate-400 dark:text-gray-500 tabular-nums w-5 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.song.title}
                          </span>
                          {item.song.artist && (
                            <span className="text-xs text-slate-500 dark:text-gray-400 truncate hidden sm:inline">
                              · {item.song.artist}
                            </span>
                          )}
                        </div>
                        <div className="pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          <span>{item.setlistName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-slate-800 dark:text-gray-200">
                            Ton {item.setlistKey}
                          </span>
                          {hasCustomKey && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                                Perso {item.personalKey}
                              </span>
                            </>
                          )}
                          {item.effectiveCapo > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                Capo {item.effectiveCapo}
                                {item.personalCapo > 0 ? ' (perso)' : ''}
                              </span>
                            </>
                          )}
                          {item.bpm && item.bpm > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{item.bpm} BPM</span>
                            </>
                          )}
                          {item.leadName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Lead : {item.leadName}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0 shrink-0">
                        {item.song.audioUrl && (
                          <button
                            type="button"
                            onClick={() => toggleInlineAudio(item.song.id, item.song.audioUrl)}
                            className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer transition-colors"
                            title={isPlayingThis ? 'Mettre en pause' : 'Écouter la piste audio'}
                          >
                            {isPlayingThis ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{isPlayingThis ? 'Pause' : 'Audio'}</span>
                          </button>
                        )}
                        {externalMediaUrl && (
                          <a
                            href={externalMediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 transition-colors"
                            title="Ouvrir le lien d'écoute"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Écouter</span>
                          </a>
                        )}
                        {canAccessStage && !isRegieOnly && (
                          <button
                            type="button"
                            onClick={() => openDashboardSongInStage(item.song.id, item.setlistId)}
                            className="px-2.5 py-1.5 rounded-md bg-blue-600/10 hover:bg-blue-600 hover:text-white border border-blue-500/30 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Mode Scène
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(hiddenSongsCount > 0 || (showAllSongsToRehearse && songsToRehearse.length > songCap)) && (
                <button
                  type="button"
                  onClick={() => setShowAllSongsToRehearse((v) => !v)}
                  className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {showAllSongsToRehearse ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Réduire la liste</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Afficher les {hiddenSongsCount} autres chants</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </section>
      );
    }

    if (cfg.id === 'availabilities') {
      const pendingLimit = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 14 : 6;
      const answeredLimit = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 16 : 8;
      const visibleUnanswered = showAllUnanswered
        ? filteredUnansweredDates
        : filteredUnansweredDates.slice(0, pendingLimit);
      const hiddenUnansweredCount = Math.max(0, filteredUnansweredDates.length - visibleUnanswered.length);
      const visibleAnswered = showAllAnswered
        ? filteredAnsweredDates
        : filteredAnsweredDates.slice(0, answeredLimit);
      const hiddenAnsweredCount = Math.max(0, filteredAnsweredDates.length - visibleAnswered.length);
      const listScrollClass =
        effectiveHeight === 'compact'
          ? 'max-h-[260px] overflow-y-auto pr-0.5'
          : effectiveHeight === 'normal'
            ? 'max-h-[420px] overflow-y-auto pr-0.5'
            : 'max-h-[680px] overflow-y-auto pr-0.5';

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </span>
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Demandes de disponibilités
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                    pendingAvailabilityDatesCount > 0
                      ? 'bg-blue-600 text-white'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {pendingAvailabilityDatesCount}
                </span>
              </div>
            </div>

            <div className="self-start sm:self-auto flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] shrink-0">
              <button
                type="button"
                onClick={() => setAvailViewMode('pending')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  availViewMode === 'pending'
                    ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                À traiter
              </button>
              <button
                type="button"
                onClick={() => setAvailViewMode('answered')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                  availViewMode === 'answered'
                    ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes réponses ({myAnsweredUpcomingDates.length})
              </button>
            </div>
          </div>

          {/* Feedback confirmation strip */}
          {lastAvailFeedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-emerald-800 dark:text-emerald-300 font-medium tabular-nums">
                {formatPlanningDateFr(lastAvailFeedback.date)} →{' '}
                <strong>{AVAILABILITY_STATUS_META[lastAvailFeedback.status].label}</strong>
              </span>
              <div className="flex items-center gap-2">
                {availViewMode === 'pending' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvailViewMode('answered');
                      setAnsweredMonthFilter(getIsoYearMonth(lastAvailFeedback.date) || 'all');
                    }}
                    className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    Modifier
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLastAvailFeedback(null)}
                  className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {availViewMode === 'pending' ? (
            <div className="space-y-4">
              {/* Campagnes ciblées par les admins/responsables */}
              {targetedRequests.map((req) => {
                const futureDates = (req.dates || []).filter(
                  (d) => isValidIsoDate(d) && d >= todayIso
                );
                const answeredCount = futureDates.filter((d) =>
                  myAvailabilitiesByDate.has(d)
                ).length;
                const isTargeted = isMemberTargetedByAvailabilityRequest(
                  req,
                  uid,
                  planningTeams
                );
                const pct =
                  futureDates.length > 0
                    ? Math.round((answeredCount / futureDates.length) * 100)
                    : 100;

                return (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[#F4F6F9] dark:bg-[#161618] border border-slate-200 dark:border-[#2A2A2D] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {req.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                          Demandé par {req.createdByName}
                          {req.dueDate ? ` · Avant le ${formatPlanningDateFr(req.dueDate)}` : ''}
                          {!isTargeted && canManagePlanning ? ' · Aperçu responsable' : ''}
                        </div>
                        {req.message && (
                          <p className="text-xs text-slate-600 dark:text-gray-300 pt-1">
                            {req.message}
                          </p>
                        )}
                      </div>
                      {canManagePlanning && (
                        <button
                          type="button"
                          onClick={() => deleteAvailabilityRequest(req.id)}
                          className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-[#2E2E34] text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/50 transition-colors cursor-pointer shrink-0"
                          title="Supprimer cette demande"
                          aria-label="Supprimer cette demande"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                        <span>
                          {answeredCount} / {futureDates.length} date{futureDates.length > 1 ? 's' : ''} renseignée{answeredCount > 1 ? 's' : ''}
                        </span>
                        <span className="font-mono">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#27272A] overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 dark:divide-[#2A2A2D]">
                      {futureDates.map((d) => {
                        const currentAvail = myAvailabilitiesByDate.get(d);
                        return (
                          <div
                            key={d}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-gray-200 tabular-nums">
                              {formatPlanningDateFr(d)}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  const active = currentAvail?.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(d, statusKey, true)}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${getAvailabilityStatusVisual(
                                        statusKey,
                                        active
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Dates planifiées à venir sans réponse */}
              {unansweredPlannedDates.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                      Dates à venir sans réponse ({unansweredPlannedDates.length})
                    </span>
                    {canAccessPlanning && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('planning')}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Calendrier</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Filtre par mois (navigation rapide) */}
                  {unansweredMonthOptions.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAvailMonthFilter('all');
                          setShowAllUnanswered(false);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                          availMonthFilter === 'all'
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Tous ({unansweredPlannedDates.length})
                      </button>
                      {unansweredMonthOptions.map((opt) => (
                        <button
                          key={opt.ym}
                          type="button"
                          onClick={() => {
                            setAvailMonthFilter(opt.ym);
                            setShowAllUnanswered(false);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors tabular-nums ${
                            availMonthFilter === opt.ym
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={`space-y-2 ${listScrollClass}`}>
                    {visibleUnanswered.map((item) => {
                      const isNoteOpen = openNoteDate === item.date;
                      const noteValue = availNoteDrafts[item.date] ?? '';
                      const hasNote = Boolean(noteValue.trim());
                      const badge = getDateBadgePartsFr(item.date);
                      const isRehearsal = item.eventType === 'repetition';

                      return (
                        <div
                          key={item.date}
                          className="p-2.5 sm:p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#161618] border border-slate-200/80 dark:border-[#242428] hover:border-slate-300 dark:hover:border-[#34343A] transition-colors space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-lg border flex flex-col items-center justify-center shrink-0 leading-none tabular-nums ${
                                  isRehearsal
                                    ? 'bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300'
                                    : 'bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300'
                                }`}
                              >
                                <span className="text-sm font-bold">{badge.day}</span>
                                <span className="text-[9px] font-semibold tracking-wider mt-0.5">
                                  {badge.monthShort}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {item.title}
                                  </span>
                                  {item.alreadyAssigned && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold shrink-0">
                                      Convoqué
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                  {badge.weekdayShort} · {isRehearsal ? 'Répétition' : 'Service'}
                                  {item.location ? ` · ${item.location}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-[auto_1fr_1fr_1fr] sm:flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenNoteDate(isNoteOpen ? null : item.date)}
                                className={`p-2 sm:px-2 sm:py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer flex items-center justify-center ${
                                  isNoteOpen || hasNote
                                    ? 'bg-blue-500/10 border-blue-500/40 text-blue-600 dark:text-blue-400'
                                    : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2E2E32] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Ajouter une précision"
                                aria-label="Ajouter une note"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(item.date, statusKey, true)}
                                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${getAvailabilityStatusVisual(
                                        statusKey,
                                        false
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          {isNoteOpen && (
                            <input
                              type="text"
                              value={noteValue}
                              onChange={(e) =>
                                setAvailNoteDrafts((prev) => ({
                                  ...prev,
                                  [item.date]: e.target.value
                                }))
                              }
                              maxLength={300}
                              placeholder="Ex : Disponible le matin uniquement..."
                              className="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E32] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(hiddenUnansweredCount > 0 ||
                    (showAllUnanswered && filteredUnansweredDates.length > pendingLimit)) && (
                    <button
                      type="button"
                      onClick={() => setShowAllUnanswered((v) => !v)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {showAllUnanswered ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Réduire la liste</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Voir les {hiddenUnansweredCount} autres dates</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {targetedRequests.length === 0 && unansweredPlannedDates.length === 0 && (
                <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-1.5">
                  <UserCheck className="w-5 h-5 mx-auto text-emerald-600 dark:text-emerald-400" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                    Toutes vos disponibilités à venir sont renseignées
                  </p>
                  <button
                    type="button"
                    onClick={() => setAvailViewMode('answered')}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Consulter mes réponses ({myAnsweredUpcomingDates.length})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filtres rapides sur Mes réponses */}
              {myAnsweredUpcomingDates.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'all', label: 'Tous' },
                        { key: 'available', label: 'Dispo' },
                        { key: 'maybe', label: 'Incertain' },
                        { key: 'unavailable', label: 'Absent' }
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setAnsweredStatusFilter(st.key)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                          answeredStatusFilter === st.key
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {answeredMonthOptions.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => setAnsweredMonthFilter('all')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                          answeredMonthFilter === 'all'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                        }`}
                      >
                        Tous les mois
                      </button>
                      {answeredMonthOptions.map((opt) => (
                        <button
                          key={opt.ym}
                          type="button"
                          onClick={() => setAnsweredMonthFilter(opt.ym)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors tabular-nums ${
                            answeredMonthFilter === opt.ym
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                          }`}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {filteredAnsweredDates.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-gray-400 border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg">
                  Aucune disponibilité correspondante pour les dates à venir.
                </div>
              ) : (
                <>
                  <div className={`space-y-2 ${listScrollClass}`}>
                    {visibleAnswered.map((avail) => {
                      const badge = getDateBadgePartsFr(avail.date);
                      const eventMeta = assignmentMetaByDate.get(avail.date);
                      const isNoteOpen = openNoteDate === avail.date;
                      const noteDraft = availNoteDrafts[avail.date] ?? avail.note ?? '';
                      return (
                        <div
                          key={avail.id}
                          className="p-2.5 sm:p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#161618] border border-slate-200/80 dark:border-[#242428] space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-[#2E2E32] bg-white dark:bg-[#111112] flex flex-col items-center justify-center shrink-0 leading-none tabular-nums">
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {badge.day}
                                </span>
                                <span className="text-[9px] font-semibold tracking-wider text-slate-500 dark:text-gray-400 mt-0.5">
                                  {badge.monthShort}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {eventMeta ? eventMeta.title : formatPlanningDateFr(avail.date)}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                  {badge.weekdayShort}
                                  {eventMeta?.location ? ` · ${eventMeta.location}` : ''}
                                  {avail.note ? ` · ${avail.note}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-[auto_1fr_1fr_1fr] sm:flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenNoteDate(isNoteOpen ? null : avail.date)}
                                className={`p-2 sm:px-2 sm:py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer flex items-center justify-center ${
                                  isNoteOpen || avail.note
                                    ? 'bg-blue-500/10 border-blue-500/40 text-blue-600 dark:text-blue-400'
                                    : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2E2E32] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Modifier la note"
                                aria-label="Modifier la note"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  const active = avail.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(avail.date, statusKey, false)}
                                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${getAvailabilityStatusVisual(
                                        statusKey,
                                        active
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          {isNoteOpen && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={noteDraft}
                                onChange={(e) =>
                                  setAvailNoteDrafts((prev) => ({
                                    ...prev,
                                    [avail.date]: e.target.value
                                  }))
                                }
                                maxLength={300}
                                placeholder="Précision..."
                                className="flex-1 bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E32] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNoteOnly(avail.date)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                OK
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(hiddenAnsweredCount > 0 ||
                    (showAllAnswered && filteredAnsweredDates.length > answeredLimit)) && (
                    <button
                      type="button"
                      onClick={() => setShowAllAnswered((v) => !v)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {showAllAnswered ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Réduire la liste</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Voir les {hiddenAnsweredCount} autres réponses</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      );
    }

    if (cfg.id === 'notifications') {
      const notifScrollClass =
        effectiveHeight === 'compact'
          ? 'max-h-[210px]'
          : effectiveHeight === 'tall'
            ? 'max-h-[540px]'
            : 'max-h-[340px]';

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Notifications
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D]">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    notifFilter === 'all'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  Toutes
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                    notifFilter === 'unread'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  Non lues ({unreadNotificationsCount})
                </button>
              </div>

              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Tout lire
                </button>
              )}
            </div>
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4">
              <p className="text-xs font-medium text-slate-600 dark:text-gray-400">
                {notifFilter === 'unread'
                  ? 'Aucune notification non lue.'
                  : 'Aucune notification récente pour votre profil.'}
              </p>
            </div>
          ) : (
            <div className={`divide-y divide-slate-200 dark:divide-[#222224] ${notifScrollClass} overflow-y-auto pr-1`}>
              {filteredNotifications.slice(0, 15).map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs truncate ${
                          item.unread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-700 dark:text-gray-300'
                        }`}
                      >
                        {item.title}
                      </span>
                      {item.unread && (
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          Nouveau
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.actionLabel && (
                      <button
                        type="button"
                        onClick={() => handleNotificationAction(item)}
                        className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-600 hover:text-white border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                    {item.unread && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(item.id)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        title="Marquer comme lu"
                        aria-label="Marquer comme lu"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (cfg.id === 'team') {
      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Mon équipe
              </h2>
            </div>
            {canAccessMembers && (
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Annuaire</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {myTeams.length === 0 && !nextAssignment ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Vous n'êtes rattaché à aucune équipe type pour le moment.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {myTeams.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Mes équipes ({myTeams.length})
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                    {myTeams.map(({ team, myMembership }) => (
                      <div key={team.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {team.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                            {myMembership?.roleLabel || getPoleLabelFr(myMembership!.pole)} · {team.members.length} membre{team.members.length > 1 ? 's' : ''}
                            {team.defaultLocation ? ` · ${team.defaultLocation}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {nextAssignment && (nextAssignment.assignment.slots || []).length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Coéquipiers sur « {nextAssignment.assignment.title} »
                  </div>
                  <div className="space-y-2.5">
                    {PLANNING_POLE_ORDER.map((pole) => {
                      const poleSlots = nextServiceRosterByPole[pole];
                      if (!poleSlots || poleSlots.length === 0) return null;
                      return (
                        <div key={pole} className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                            {getPoleLabelFr(pole)}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {poleSlots.map((slot) => {
                              const member = slot.uid ? userByUid.get(slot.uid) : undefined;
                              const name = member
                                ? formatMemberDisplayName(member)
                                : slot.memberName;
                              return (
                                <div
                                  key={slot.id}
                                  className="flex items-center gap-2 py-1 px-2 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B]"
                                >
                                  <UserAvatar
                                    displayName={name}
                                    sizeClass="w-6 h-6 text-[10px]"
                                    iconClass="w-3 h-3"
                                    fallbackClassName="bg-slate-200 dark:bg-[#27272A] text-slate-800 dark:text-gray-200"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                      {name}
                                      {slot.uid === uid ? ' (Vous)' : ''}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                      {slot.roleLabel}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      );
    }

    // cfg.id === 'profile'
    return (
      <section
        className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
      >
        {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              displayName={currentMemberRecord ? formatMemberDisplayName(currentMemberRecord) : undefined}
              sizeClass="w-10 h-10 text-sm"
              iconClass="w-4 h-4"
              fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-slate-900 dark:text-white"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {currentMemberRecord ? formatMemberDisplayName(currentMemberRecord) : 'Mon profil'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-gray-400 truncate">
                {currentUser?.email}
              </p>
            </div>
          </div>

          {!isEditingProfile && (
            <button
              type="button"
              onClick={openProfileEditor}
              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3" />
              <span>Modifier</span>
            </button>
          )}
        </div>

        {!isEditingProfile ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Instruments</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.instruments && currentMemberRecord.instruments.length > 0
                    ? currentMemberRecord.instruments.join(', ')
                    : 'Non renseigné'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Voix & Tessiture</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.vocalRoles && currentMemberRecord.vocalRoles.length > 0
                    ? currentMemberRecord.vocalRoles.join(', ')
                    : 'Non renseigné'}
                  {currentMemberRecord?.vocalProfile
                    ? ` · ${formatVocalProfileSummary(currentMemberRecord.vocalProfile)}`
                    : ''}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Régie</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.regieRoles && currentMemberRecord.regieRoles.length > 0
                    ? currentMemberRecord.regieRoles.join(', ')
                    : 'Non renseigné'}
                </div>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
                <div className="text-[11px] text-slate-500 dark:text-gray-400 mb-1.5">
                  Téléphone & WhatsApp
                </div>
                {(() => {
                  const myPhone = (currentMemberRecord?.phone || currentUser?.phone || '').trim();
                  const telHref = buildTelHref(myPhone);
                  const waHref = buildWhatsAppHref(myPhone);
                  if (!myPhone) {
                    return (
                      <button
                        type="button"
                        onClick={openProfileEditor}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Ajouter mon numéro</span>
                      </button>
                    );
                  }
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {myPhone}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {telHref && (
                          <a
                            href={telHref}
                            className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1 transition-colors"
                          >
                            <Phone className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                            <span>Appeler</span>
                          </a>
                        )}
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 transition-colors"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyPhone(myPhone)}
                          className="px-2 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                          aria-label="Copier mon numéro"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copier</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
              <span>
                {personalKeysCount} tonalité(s) perso · {personalCaposCount} capo(s) perso
              </span>
              {canAccessSettings && (
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sliders className="w-3 h-3" />
                  <span>Réglages</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#222224]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Prénom
                </label>
                <input
                  type="text"
                  value={draftFirstName}
                  onChange={(e) => setDraftFirstName(e.target.value)}
                  maxLength={80}
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Nom
                </label>
                <input
                  type="text"
                  value={draftLastName}
                  onChange={(e) => setDraftLastName(e.target.value)}
                  maxLength={80}
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Téléphone (Appel &amp; WhatsApp)
                </label>
                <input
                  type="tel"
                  value={draftPhone}
                  onChange={(e) => {
                    setDraftPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  maxLength={PHONE_MAX_LENGTH}
                  placeholder="Ex : +33 6 12 34 56 78 ou 06 12 34 56 78"
                  className={`w-full bg-[#F4F6F9] dark:bg-[#18181B] border rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none ${
                    phoneError
                      ? 'border-rose-500 focus:border-rose-500'
                      : 'border-slate-300 dark:border-[#2A2A2D] focus:border-blue-500'
                  }`}
                />
                {phoneError ? (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                    {phoneError}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-1">
                    Visible uniquement par les membres connectés de la bibliothèque.
                  </p>
                )}
              </div>
            </div>

            {/* Instruments */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                  Instruments
                </div>
                <SuperAdminEditBadgeButton
                  isSuperAdmin={isSuperAdmin}
                  onClick={() => setSkillsModalTab('instruments')}
                  label="Admin Suprême · Gérer"
                  title="Modifier la liste globale des instruments (Admin Suprême)"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultInstruments, ...draftInstruments])).map((inst) => {
                  const active = draftInstruments.includes(inst);
                  return (
                    <button
                      key={inst}
                      type="button"
                      onClick={() =>
                        setDraftInstruments((prev) =>
                          prev.includes(inst) ? prev.filter((x) => x !== inst) : [...prev, inst]
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {inst}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customInstrumentInput}
                  onChange={(e) => setCustomInstrumentInput(e.target.value)}
                  placeholder="Autre instrument..."
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customInstrumentInput.trim();
                    if (val && !draftInstruments.includes(val)) {
                      setDraftInstruments((prev) => [...prev, val].slice(0, 20));
                    }
                    setCustomInstrumentInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            {/* Rôles vocaux */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                  Rôles vocaux &amp; Tessiture
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsTessituraOpen(true)}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Mic2 className="w-3 h-3" />
                    <span>
                      {draftVocalProfile
                        ? formatVocalProfileSummary(draftVocalProfile)
                        : 'Tester ma tessiture'}
                    </span>
                  </button>
                  <SuperAdminEditBadgeButton
                    isSuperAdmin={isSuperAdmin}
                    onClick={() => setSkillsModalTab('vocalRoles')}
                    label="Admin Suprême · Gérer"
                    title="Modifier la liste globale des voix (Admin Suprême)"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultVocalRoles, ...draftVocalRoles])).map((role) => {
                  const active = draftVocalRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setDraftVocalRoles((prev) =>
                          prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customVocalInput}
                  onChange={(e) => setCustomVocalInput(e.target.value)}
                  placeholder="Autre rôle vocal..."
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customVocalInput.trim();
                    if (val && !draftVocalRoles.includes(val)) {
                      setDraftVocalRoles((prev) => [...prev, val].slice(0, 10));
                    }
                    setCustomVocalInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            {/* Rôles Régie */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
                  <Monitor className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                  <span>Rôles Régie</span>
                </span>
                {canEditRegieCatalog && (
                  <button
                    type="button"
                    onClick={() => setSkillsModalTab('regieRoles')}
                    title="Modifier les rôles Régie de cette bibliothèque"
                    aria-label="Modifier les rôles Régie de cette bibliothèque"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/12 hover:bg-cyan-500/20 active:scale-[0.98] border border-cyan-500/40 hover:border-cyan-500/60 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50"
                  >
                    <Sliders className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>Gérer</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultRegieRoles, ...draftRegieRoles])).map((role) => {
                  const active = draftRegieRoles.some(r => r.toLowerCase() === role.toLowerCase());
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setDraftRegieRoles((prev) =>
                          prev.some(r => r.toLowerCase() === role.toLowerCase())
                            ? prev.filter(r => r.toLowerCase() !== role.toLowerCase())
                            : [...prev, role].slice(0, MAX_MEMBER_REGIE_ROLES)
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customRegieInput}
                  onChange={(e) => setCustomRegieInput(e.target.value)}
                  placeholder="Autre rôle Régie..."
                  maxLength={80}
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customRegieInput.trim().slice(0, 80);
                    if (val && !draftRegieRoles.some(r => r.toLowerCase() === val.toLowerCase())) {
                      setDraftRegieRoles((prev) => [...prev, val].slice(0, MAX_MEMBER_REGIE_ROLES));
                    }
                    setCustomRegieInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditingProfile(false);
                  setPhoneError(null);
                }}
                className="px-3 py-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] text-xs font-semibold text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
              >
                {isSavingProfile ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
      </section>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      {/* Header éditorial & actions principales */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-400">
            <span>{currentGroup?.name || 'Ma bibliothèque'}</span>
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

      {/* Grille personnalisable (drag & drop et étirement des coins en mode Organiser) */}
      <div
        ref={gridRef}
        className={`grid grid-cols-1 lg:grid-cols-12 grid-flow-row-dense gap-4 sm:gap-5 items-start ${
          activeResize ? 'select-none' : ''
        }`}
      >
        {blockLayout.map((cfg, index) => {
          const isResizingThis = activeResize?.blockId === cfg.id;
          const effectiveWidth = isResizingThis ? activeResize.previewWidth : cfg.width;
          const isDragging = draggedBlockId === cfg.id;
          const isDragOver = dragOverBlockId === cfg.id && draggedBlockId !== cfg.id;

          return (
            <div
              key={cfg.id}
              ref={(el) => {
                blockRefs.current[cfg.id] = el;
              }}
              draggable={isCustomizing && !activeResize}
              onDragStart={(e) => {
                if (!isCustomizing || activeResize) {
                  e.preventDefault();
                  return;
                }
                setDraggedBlockId(cfg.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', cfg.id);
              }}
              onDragOver={(e) => {
                if (!isCustomizing || !draggedBlockId || draggedBlockId === cfg.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverBlockId !== cfg.id) {
                  setDragOverBlockId(cfg.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverBlockId === cfg.id) {
                  setDragOverBlockId(null);
                }
              }}
              onDrop={(e) => {
                if (!isCustomizing) return;
                e.preventDefault();
                const sourceId =
                  (e.dataTransfer.getData('text/plain') as DashboardBlockId) || draggedBlockId;
                if (sourceId && sourceId !== cfg.id) {
                  updateLayout((prev) => reorderDashboardBlocks(prev, sourceId, cfg.id));
                }
                setDraggedBlockId(null);
                setDragOverBlockId(null);
              }}
              onDragEnd={() => {
                setDraggedBlockId(null);
                setDragOverBlockId(null);
              }}
              className={`relative ${WIDTH_CLASS_MAP[effectiveWidth]} min-w-0 group/card rounded-xl transition-all ${
                isDragging ? 'opacity-50 scale-[0.99]' : ''
              } ${
                isResizingThis
                  ? 'ring-2 ring-blue-500 shadow-lg z-20'
                  : isDragOver
                    ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-transparent'
                    : isCustomizing
                      ? 'ring-1 ring-blue-500/35'
                      : ''
              }`}
            >
              {renderBlockContent(cfg, index)}

              {isCustomizing && (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'nw')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin haut-gauche`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-start justify-start p-1.5 absolute top-0 left-0 w-6 h-6 cursor-nwse-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-t-2 border-l-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-tl-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'ne')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin haut-droite`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-start justify-end p-1.5 absolute top-0 right-0 w-6 h-6 cursor-nesw-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-t-2 border-r-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-tr-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'sw')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin bas-gauche`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-end justify-start p-1.5 absolute bottom-0 left-0 w-6 h-6 cursor-nesw-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-b-2 border-l-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-bl-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'se')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin bas-droite`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-end justify-end p-1.5 absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-b-2 border-r-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-br-sm transition-colors" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Modales associées */}
      {canManagePlanning && (
        <AvailabilityRequestModal
          isOpen={isRequestModalOpen}
          onClose={() => setIsRequestModalOpen(false)}
        />
      )}

      <VocalTessituraModal
        isOpen={isTessituraOpen}
        memberName={formatMemberDisplayName(currentMemberRecord, 'Membre')}
        initialProfile={draftVocalProfile}
        onClose={() => setIsTessituraOpen(false)}
        onApply={(profile) => {
          setDraftVocalProfile(profile);
          setIsTessituraOpen(false);
        }}
      />

      {isSuperAdmin && (
        <MemberSkillsModal
          isOpen={Boolean(isEditingProfile && skillsModalTab !== null)}
          initialTab={skillsModalTab || 'instruments'}
          onClose={() => setSkillsModalTab(null)}
          onAfterSave={(mutation) => {
            const synced = applySkillsMutationToProfile(
              draftInstruments,
              draftVocalRoles,
              mutation,
              draftVocalProfile,
              draftRegieRoles
            );
            if (synced.changed) {
              setDraftInstruments(synced.instruments);
              setDraftVocalRoles(synced.vocalRoles);
              setDraftRegieRoles(synced.regieRoles);
              if (synced.vocalProfileChanged) {
                setDraftVocalProfile(synced.vocalProfile);
              }
            }
          }}
        />
      )}
    </div>
  );
};
