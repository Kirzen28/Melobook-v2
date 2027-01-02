import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, HelpCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MemberNotificationItem,
  PlanningAvailabilityStatus,
  PlanningPole,
  VocalProfile
} from '../types';
import { DashboardBlockConfig, DashboardBlockHeight, DashboardBlockId, DashboardBlockWidth, formatYearMonthFr, getIsoYearMonth, getMemberUpcomingAssignments, getSongsToRehearse, getUnansweredPlannedDates, isMemberTargetedByAvailabilityRequest, sanitizeDashboardLayout, snapDashboardHeightFromPx, snapDashboardWidthFromRatio, updateDashboardBlockSize } from '../utils/dashboardUtils';
import { getTodayIsoDate, isValidIsoDate, normalizePlanningEventType } from '../utils/planningUtils';
import { formatMemberDisplayName, splitMemberNameParts } from '../utils/memberNameUtils';
import { sanitizePhoneInput, validatePhoneInput } from '../utils/memberPhoneUtils';
import { MemberSkillsModalTab } from './MemberSkillsModal';
import { resolveEffectiveRegieRoles } from '../utils/memberSkillsUtils';
import { ActiveResizeState, HEIGHT_CLASS_MAP, ResizeCorner, getDaysUntilLabel, readSavedDashboardLayout } from './dashboard/dashboardShared';
import { DashboardBlockCustomizeBar } from './dashboard/DashboardBlockCustomizeBar';
import { DashboardHeaderAndOrganizer } from './dashboard/DashboardHeaderAndOrganizer';
import { DashboardCustomizableGrid } from './dashboard/DashboardCustomizableGrid';
import { DashboardModals } from './dashboard/DashboardModals';

import { DashboardServicesBlock } from './dashboard/DashboardServicesBlock';
import { DashboardSongsBlock } from './dashboard/DashboardSongsBlock';
import { DashboardAvailabilitiesBlock } from './dashboard/DashboardAvailabilitiesBlock';
import { DashboardNotificationsBlock } from './dashboard/DashboardNotificationsBlock';
import { DashboardTeamBlock } from './dashboard/DashboardTeamBlock';
import { DashboardProfileBlock } from './dashboard/DashboardProfileBlock';
import { safeStorageSet } from '../utils/safeStorage';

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
    handleMemberNotificationAction,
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
        safeStorageSet(layoutStorageKey, JSON.stringify(next));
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
    if (item.category === 'availability') {
      await markNotificationRead(item.id);
      scrollToBlock('availabilities');
      return;
    }
    await handleMemberNotificationAction(item);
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
  ) => (
    <DashboardBlockCustomizeBar
      effectiveHeight={effectiveHeight}
      effectiveWidth={effectiveWidth}
      index={index}
      isCustomizing={isCustomizing}
    />
  );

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
      return (
        <DashboardServicesBlock
          canAccessPlanning={canAccessPlanning}
          canAccessRepertoire={canAccessRepertoire}
          effectiveHeight={effectiveHeight}
          effectiveWidth={effectiveWidth}
          getDaysUntilLabel={getDaysUntilLabel}
          index={index}
          nextAssignment={nextAssignment}
          openDashboardRehearsal={openDashboardRehearsal}
          openPlanningForSetlist={openPlanningForSetlist}
          padClass={padClass}
          planningLocations={planningLocations}
          renderBlockCustomizeBar={renderBlockCustomizeBar}
          respondToPlanningSlot={respondToPlanningSlot}
          scrollToBlock={scrollToBlock}
          sectionHeightClass={sectionHeightClass}
          setActiveTab={setActiveTab}
          setSelectedPlanningTargetId={setSelectedPlanningTargetId}
          songs={songs}
          todayIso={todayIso}
          upcomingAssignments={upcomingAssignments}
        />
      );
    }

    if (cfg.id === 'songs') {
      return (
        <DashboardSongsBlock
          canAccessStage={canAccessStage}
          effectiveHeight={effectiveHeight}
          effectiveWidth={effectiveWidth}
          index={index}
          isRegieOnly={isRegieOnly}
          openDashboardSongInStage={openDashboardSongInStage}
          padClass={padClass}
          playingAudioSongId={playingAudioSongId}
          renderBlockCustomizeBar={renderBlockCustomizeBar}
          sectionHeightClass={sectionHeightClass}
          selectedRehearsalSetlistId={selectedRehearsalSetlistId}
          setSelectedRehearsalSetlistId={setSelectedRehearsalSetlistId}
          setShowAllSongsToRehearse={setShowAllSongsToRehearse}
          showAllSongsToRehearse={showAllSongsToRehearse}
          songsToRehearse={songsToRehearse}
          toggleInlineAudio={toggleInlineAudio}
          upcomingAssignedSetlists={upcomingAssignedSetlists}
        />
      );
    }

    if (cfg.id === 'availabilities') {
      return (
        <DashboardAvailabilitiesBlock
          answeredMonthFilter={answeredMonthFilter}
          answeredMonthOptions={answeredMonthOptions}
          answeredStatusFilter={answeredStatusFilter}
          assignmentMetaByDate={assignmentMetaByDate}
          availMonthFilter={availMonthFilter}
          availNoteDrafts={availNoteDrafts}
          availViewMode={availViewMode}
          canAccessPlanning={canAccessPlanning}
          canManagePlanning={canManagePlanning}
          deleteAvailabilityRequest={deleteAvailabilityRequest}
          effectiveHeight={effectiveHeight}
          effectiveWidth={effectiveWidth}
          filteredAnsweredDates={filteredAnsweredDates}
          filteredUnansweredDates={filteredUnansweredDates}
          getAvailabilityStatusVisual={getAvailabilityStatusVisual}
          handleSaveNoteOnly={handleSaveNoteOnly}
          handleToggleAvailability={handleToggleAvailability}
          index={index}
          lastAvailFeedback={lastAvailFeedback}
          myAnsweredUpcomingDates={myAnsweredUpcomingDates}
          myAvailabilitiesByDate={myAvailabilitiesByDate}
          openNoteDate={openNoteDate}
          padClass={padClass}
          pendingAvailabilityDatesCount={pendingAvailabilityDatesCount}
          planningTeams={planningTeams}
          renderAvailabilityIcon={renderAvailabilityIcon}
          renderBlockCustomizeBar={renderBlockCustomizeBar}
          sectionHeightClass={sectionHeightClass}
          setActiveTab={setActiveTab}
          setAnsweredMonthFilter={setAnsweredMonthFilter}
          setAnsweredStatusFilter={setAnsweredStatusFilter}
          setAvailMonthFilter={setAvailMonthFilter}
          setAvailNoteDrafts={setAvailNoteDrafts}
          setAvailViewMode={setAvailViewMode}
          setLastAvailFeedback={setLastAvailFeedback}
          setOpenNoteDate={setOpenNoteDate}
          setShowAllAnswered={setShowAllAnswered}
          setShowAllUnanswered={setShowAllUnanswered}
          showAllAnswered={showAllAnswered}
          showAllUnanswered={showAllUnanswered}
          targetedRequests={targetedRequests}
          todayIso={todayIso}
          uid={uid}
          unansweredMonthOptions={unansweredMonthOptions}
          unansweredPlannedDates={unansweredPlannedDates}
        />
      );
    }

    if (cfg.id === 'notifications') {
      return (
        <DashboardNotificationsBlock
          effectiveHeight={effectiveHeight}
          effectiveWidth={effectiveWidth}
          filteredNotifications={filteredNotifications}
          handleNotificationAction={handleNotificationAction}
          index={index}
          markAllNotificationsRead={markAllNotificationsRead}
          markNotificationRead={markNotificationRead}
          notifFilter={notifFilter}
          padClass={padClass}
          renderBlockCustomizeBar={renderBlockCustomizeBar}
          sectionHeightClass={sectionHeightClass}
          setNotifFilter={setNotifFilter}
          unreadNotificationsCount={unreadNotificationsCount}
        />
      );
    }

    if (cfg.id === 'team') {
      return (
        <DashboardTeamBlock
          canAccessMembers={canAccessMembers}
          effectiveHeight={effectiveHeight}
          effectiveWidth={effectiveWidth}
          index={index}
          myTeams={myTeams}
          nextAssignment={nextAssignment}
          nextServiceRosterByPole={nextServiceRosterByPole}
          padClass={padClass}
          renderBlockCustomizeBar={renderBlockCustomizeBar}
          sectionHeightClass={sectionHeightClass}
          setActiveTab={setActiveTab}
          uid={uid}
          userByUid={userByUid}
        />
      );
    }

    // cfg.id === 'profile'
    return (
      <DashboardProfileBlock
        canAccessSettings={canAccessSettings}
        canEditRegieCatalog={canEditRegieCatalog}
        currentMemberRecord={currentMemberRecord}
        currentUser={currentUser}
        customInstrumentInput={customInstrumentInput}
        customRegieInput={customRegieInput}
        customVocalInput={customVocalInput}
        defaultInstruments={defaultInstruments}
        defaultRegieRoles={defaultRegieRoles}
        defaultVocalRoles={defaultVocalRoles}
        draftFirstName={draftFirstName}
        draftInstruments={draftInstruments}
        draftLastName={draftLastName}
        draftPhone={draftPhone}
        draftRegieRoles={draftRegieRoles}
        draftVocalProfile={draftVocalProfile}
        draftVocalRoles={draftVocalRoles}
        effectiveHeight={effectiveHeight}
        effectiveWidth={effectiveWidth}
        handleCopyPhone={handleCopyPhone}
        handleSaveProfile={handleSaveProfile}
        index={index}
        isEditingProfile={isEditingProfile}
        isSavingProfile={isSavingProfile}
        isSuperAdmin={isSuperAdmin}
        openProfileEditor={openProfileEditor}
        padClass={padClass}
        personalCaposCount={personalCaposCount}
        personalKeysCount={personalKeysCount}
        phoneError={phoneError}
        renderBlockCustomizeBar={renderBlockCustomizeBar}
        sectionHeightClass={sectionHeightClass}
        setActiveTab={setActiveTab}
        setCustomInstrumentInput={setCustomInstrumentInput}
        setCustomRegieInput={setCustomRegieInput}
        setCustomVocalInput={setCustomVocalInput}
        setDraftFirstName={setDraftFirstName}
        setDraftInstruments={setDraftInstruments}
        setDraftLastName={setDraftLastName}
        setDraftPhone={setDraftPhone}
        setDraftRegieRoles={setDraftRegieRoles}
        setDraftVocalRoles={setDraftVocalRoles}
        setIsEditingProfile={setIsEditingProfile}
        setIsTessituraOpen={setIsTessituraOpen}
        setPhoneError={setPhoneError}
        setSkillsModalTab={setSkillsModalTab}
      />
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <DashboardHeaderAndOrganizer
        blockLayout={blockLayout}
        canAccessRepertoire={canAccessRepertoire}
        canAccessStage={canAccessStage}
        canManagePlanning={canManagePlanning}
        currentGroup={currentGroup}
        effectiveAccesses={effectiveAccesses}
        firstNameGreeting={firstNameGreeting}
        isCustomizing={isCustomizing}
        isRegieOnly={isRegieOnly}
        nextAssignment={nextAssignment}
        openDashboardRehearsal={openDashboardRehearsal}
        recentParticipationCount={recentParticipationCount}
        setActiveTab={setActiveTab}
        setIsCustomizing={setIsCustomizing}
        setIsRequestModalOpen={setIsRequestModalOpen}
        updateLayout={updateLayout}
      />

      <DashboardCustomizableGrid
        activeResize={activeResize}
        blockLayout={blockLayout}
        blockRefs={blockRefs}
        dragOverBlockId={dragOverBlockId}
        draggedBlockId={draggedBlockId}
        gridRef={gridRef}
        isCustomizing={isCustomizing}
        renderBlockContent={renderBlockContent}
        setDragOverBlockId={setDragOverBlockId}
        setDraggedBlockId={setDraggedBlockId}
        startCornerResize={startCornerResize}
        updateLayout={updateLayout}
      />

      <DashboardModals
        canManagePlanning={canManagePlanning}
        currentMemberRecord={currentMemberRecord}
        draftInstruments={draftInstruments}
        draftRegieRoles={draftRegieRoles}
        draftVocalProfile={draftVocalProfile}
        draftVocalRoles={draftVocalRoles}
        isEditingProfile={isEditingProfile}
        isRequestModalOpen={isRequestModalOpen}
        isSuperAdmin={isSuperAdmin}
        isTessituraOpen={isTessituraOpen}
        setDraftInstruments={setDraftInstruments}
        setDraftRegieRoles={setDraftRegieRoles}
        setDraftVocalProfile={setDraftVocalProfile}
        setDraftVocalRoles={setDraftVocalRoles}
        setIsRequestModalOpen={setIsRequestModalOpen}
        setIsTessituraOpen={setIsTessituraOpen}
        setSkillsModalTab={setSkillsModalTab}
        skillsModalTab={skillsModalTab}
      />
    </div>
  );
};
