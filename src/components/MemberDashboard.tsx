import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarCheck2,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  ListMusic,
  MapPin,
  Mic2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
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
  getMemberUpcomingAssignments,
  getPoleLabelFr,
  getSongsToRehearse,
  getUnansweredPlannedDates,
  isMemberTargetedByAvailabilityRequest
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
import { formatSetlistDuration, parseDurationToSeconds } from '../utils/chordUtils';
import { formatMemberDisplayName, splitMemberNameParts } from '../utils/memberNameUtils';
import { formatAccessSummary } from '../utils/accessUtils';
import { formatVocalProfileSummary } from '../utils/vocalRangeUtils';
import { UserAvatar } from '../utils/avatarPresets';
import { PlanningDirectionsLink } from './PlanningLogisticsControls';
import { AvailabilityRequestModal } from './AvailabilityRequestModal';
import { VocalTessituraModal } from './VocalTessituraModal';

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

export const MemberDashboard: React.FC = () => {
  const {
    currentUser,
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
    setSelectedPlanningTargetId
  } = useApp();

  const uid = currentUser?.uid || '';
  const todayIso = getTodayIsoDate();

  // Filters & interactive UI states
  const [selectedRehearsalSetlistId, setSelectedRehearsalSetlistId] = useState<string>('all');
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [availViewMode, setAvailViewMode] = useState<'pending' | 'answered'>('pending');
  const [availNoteDrafts, setAvailNoteDrafts] = useState<Record<string, string>>({});
  const [openNoteDate, setOpenNoteDate] = useState<string | null>(null);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);

  // Inline audio playback for rehearsal songs with audioUrl
  const [playingAudioSongId, setPlayingAudioSongId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Quick Profile Editor state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftFirstName, setDraftFirstName] = useState('');
  const [draftLastName, setDraftLastName] = useState('');
  const [draftInstruments, setDraftInstruments] = useState<string[]>([]);
  const [draftVocalRoles, setDraftVocalRoles] = useState<string[]>([]);
  const [draftVocalProfile, setDraftVocalProfile] = useState<VocalProfile | null>(null);
  const [customInstrumentInput, setCustomInstrumentInput] = useState('');
  const [customVocalInput, setCustomVocalInput] = useState('');
  const [isTessituraOpen, setIsTessituraOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const notificationsSectionRef = useRef<HTMLElement | null>(null);
  const availabilitiesSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
    };
  }, []);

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

  const openProfileEditor = () => {
    const parts = splitMemberNameParts(currentMemberRecord);
    setDraftFirstName(parts.firstName || '');
    setDraftLastName(parts.lastName || '');
    setDraftInstruments(currentMemberRecord?.instruments || []);
    setDraftVocalRoles(currentMemberRecord?.vocalRoles || []);
    setDraftVocalProfile(currentMemberRecord?.vocalProfile || null);
    setCustomInstrumentInput('');
    setCustomVocalInput('');
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setIsSavingProfile(true);
    try {
      await updateMemberDirectoryInfo(uid, {
        firstName: draftFirstName,
        lastName: draftLastName,
        instruments: draftInstruments,
        vocalRoles: draftVocalRoles,
        vocalProfile: draftVocalProfile
      });
      setIsEditingProfile(false);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleToggleAvailability = async (date: string, status: PlanningAvailabilityStatus) => {
    const existing = myAvailabilitiesByDate.get(date);
    const note = availNoteDrafts[date] !== undefined ? availNoteDrafts[date] : existing?.note;
    await setPlanningAvailability({
      date,
      status,
      note: note ?? null
    });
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
      availabilitiesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header éditorial & actions principales */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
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

        <div className="flex items-center gap-2.5 flex-wrap">
          {canManagePlanning && (
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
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

      {/* Bandeau indicateurs clés (4 colonnes, surface plate hairline, tabular-nums) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-gray-400">
            Prochain service
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {nextAssignment ? getDaysUntilLabel(nextAssignment.assignment.date, todayIso) : 'Aucun'}
          </div>
          <div className="text-xs text-slate-600 dark:text-gray-400 truncate tabular-nums">
            {nextAssignment
              ? `${formatPlanningDateFr(nextAssignment.assignment.date)} · ${nextAssignment.mySlots.map((s) => s.roleLabel).join(', ')}`
              : 'Aucune convocation à venir'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => availabilitiesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="text-left bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] hover:border-slate-300 dark:hover:border-[#333] rounded-xl p-4 space-y-1 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-gray-400">
            Dispos en attente
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {pendingAvailabilityDatesCount}
          </div>
          <div className="text-xs text-slate-600 dark:text-gray-400 truncate">
            {pendingAvailabilityDatesCount > 0 ? 'Réponse attendue' : 'Tout est à jour'}
          </div>
        </button>

        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-gray-400">
            Chants à répéter
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {songsToRehearse.length}
          </div>
          <div className="text-xs text-slate-600 dark:text-gray-400 truncate tabular-nums">
            {upcomingAssignedSetlists.length > 0
              ? `Sur ${upcomingAssignedSetlists.length} setlist${upcomingAssignedSetlists.length > 1 ? 's' : ''}`
              : 'Aucune setlist liée'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => notificationsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="text-left bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] hover:border-slate-300 dark:hover:border-[#333] rounded-xl p-4 space-y-1 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-gray-400">
            Notifications
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {unreadNotificationsCount}
          </div>
          <div className="text-xs text-slate-600 dark:text-gray-400 truncate">
            {unreadNotificationsCount > 0 ? 'Non lue(s)' : 'Boîte à jour'}
          </div>
        </button>
      </section>

      {/* Grille principale 2 colonnes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLONNE GAUCHE : Setlists assignées + Chants à répéter */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Mes prochains services & setlists */}
          <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Mes prochains services et setlists
                </h2>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                  Vos convocations confirmées ou en attente et les programmes associés.
                </p>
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
              <div className="py-8 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-2">
                <CalendarCheck2 className="w-6 h-6 mx-auto text-slate-400 dark:text-gray-500" />
                <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                  Aucune convocation à venir
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto">
                  Renseignez vos disponibilités à droite pour indiquer vos dates aux responsables, ou parcourez le répertoire.
                </p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  {canAccessPlanning && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('planning')}
                      className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
                    >
                      Voir le planning
                    </button>
                  )}
                  {canAccessRepertoire && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('repertoire')}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Parcourir les chants
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Carte focale : très prochain service */}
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
                  const totalDurationSecs = setlist
                    ? setlist.songIds.reduce((sum, sid) => {
                        const s = songs.find((item) => item.id === sid);
                        return sum + parseDurationToSeconds(s);
                      }, 0)
                    : 0;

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
                          <div className="flex items-center gap-2 shrink-0">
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

                      {/* Mes postes assignés + confirmation directe */}
                      <div className="pt-3 border-t border-slate-200 dark:border-[#2A2A2D] space-y-2.5">
                        {mySlots.map((slot) => {
                          const isConfirmed = slot.status === 'confirmed';
                          const isDeclined = slot.status === 'declined';
                          return (
                            <div
                              key={slot.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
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

                        {/* Setlist & répétition liée */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          {setlist && (
                            <span className="inline-flex items-center gap-1.5">
                              <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="font-medium text-slate-800 dark:text-gray-200">
                                {setlist.name}
                              </span>
                              <span>
                                ({setlist.songIds.length} chant{setlist.songIds.length > 1 ? 's' : ''}
                                {totalDurationSecs > 0 ? ` · ${formatSetlistDuration(totalDurationSecs)}` : ''})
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

                {/* Autres dates à venir assignées */}
                {upcomingAssignments.length > 1 && (
                  <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                    {upcomingAssignments.slice(1, 5).map(({ assignment, setlist, mySlots }) => {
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

                          <div className="flex items-center gap-1.5 shrink-0">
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

          {/* 2. Chants à répéter (avec tonalité perso & accès direct scène/lecteur) */}
          <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Chants à répéter
                </h2>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                  Extraits de vos prochaines setlists avec vos tonalités et capos personnels.
                </p>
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
              <div className="py-7 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-2">
                <Music2 className="w-6 h-6 mx-auto text-slate-400 dark:text-gray-500" />
                <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                  Aucun chant à préparer pour le moment
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  Les chants apparaîtront dès qu'une setlist sera associée à l'un de vos prochains services.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                {songsToRehearse.map((item, idx) => {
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

                      <div className="flex items-center gap-1.5 pl-7 sm:pl-0 shrink-0">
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
            )}
          </section>
        </div>

        {/* COLONNE DROITE : Demandes de disponibilités + Notifications + Équipe + Profil */}
        <div className="lg:col-span-5 space-y-6">
          {/* 3. Demandes de disponibilités (dates planifiées sans réponse + demandes ciblées admin) */}
          <section
            ref={availabilitiesSectionRef}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Demandes de disponibilités
                </h2>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                  Répondez en un clic aux campagnes et prochaines dates du planning.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] shrink-0">
                <button
                  type="button"
                  onClick={() => setAvailViewMode('pending')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    availViewMode === 'pending'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  À traiter
                </button>
                <button
                  type="button"
                  onClick={() => setAvailViewMode('answered')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    availViewMode === 'answered'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  Mes réponses
                </button>
              </div>
            </div>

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
                      className="p-3.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] space-y-3"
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
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                            title="Supprimer cette demande"
                            aria-label="Supprimer cette demande"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Barre de progression personnelle */}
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
                              className="py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="text-xs font-medium text-slate-800 dark:text-gray-200 tabular-nums">
                                {formatPlanningDateFr(d)}
                              </span>
                              <div className="flex items-center gap-1">
                                {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                  (statusKey) => {
                                    const meta = AVAILABILITY_STATUS_META[statusKey];
                                    const active = currentAvail?.status === statusKey;
                                    return (
                                      <button
                                        key={statusKey}
                                        type="button"
                                        onClick={() => handleToggleAvailability(d, statusKey)}
                                        className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                          active
                                            ? meta.activeButtonClass
                                            : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                                        }`}
                                      >
                                        {meta.shortLabel}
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
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                      Prochaines dates planifiées sans réponse ({unansweredPlannedDates.length})
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                      {unansweredPlannedDates.slice(0, 6).map((item) => {
                        const isNoteOpen = openNoteDate === item.date;
                        const noteValue = availNoteDrafts[item.date] ?? '';
                        return (
                          <div key={item.date} className="py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                                  {formatPlanningDateFr(item.date)} · {item.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400">
                                  {item.eventType === 'repetition' ? 'Répétition' : 'Service'}
                                  {item.location ? ` · ${item.location}` : ''}
                                  {item.alreadyAssigned ? ' · Déjà convoqué' : ''}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setOpenNoteDate(isNoteOpen ? null : item.date)}
                                  className="px-2 py-1 rounded-md text-[11px] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                  title="Ajouter une précision"
                                >
                                  Note
                                </button>
                                {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                  (statusKey) => {
                                    const meta = AVAILABILITY_STATUS_META[statusKey];
                                    return (
                                      <button
                                        key={statusKey}
                                        type="button"
                                        onClick={() => handleToggleAvailability(item.date, statusKey)}
                                        className="px-2 py-1 rounded-md border border-slate-300 dark:border-[#333] bg-[#F4F6F9] dark:bg-[#18181B] hover:bg-slate-200 dark:hover:bg-[#27272A] text-[11px] font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer"
                                      >
                                        {meta.shortLabel}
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
                                className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {targetedRequests.length === 0 && unansweredPlannedDates.length === 0 && (
                  <div className="py-6 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-1.5">
                    <UserCheck className="w-5 h-5 mx-auto text-emerald-600 dark:text-emerald-400" />
                    <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                      Toutes vos disponibilités à venir sont renseignées
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400">
                      Consultez l'onglet « Mes réponses » ou ouvrez le planning pour ajouter d'autres dates.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {myAnsweredUpcomingDates.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-gray-400">
                    Aucune disponibilité enregistrée pour les dates à venir.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                    {myAnsweredUpcomingDates.slice(0, 8).map((avail) => {
                      return (
                        <div
                          key={avail.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                              {formatPlanningDateFr(avail.date)}
                            </div>
                            {avail.note && (
                              <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate max-w-[210px]">
                                {avail.note}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                              (statusKey) => {
                                const meta = AVAILABILITY_STATUS_META[statusKey];
                                const active = avail.status === statusKey;
                                return (
                                  <button
                                    key={statusKey}
                                    type="button"
                                    onClick={() => handleToggleAvailability(avail.date, statusKey)}
                                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? meta.activeButtonClass
                                        : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300'
                                    }`}
                                  >
                                    {meta.shortLabel}
                                  </button>
                                );
                              }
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

          {/* 4. Notifications intelligentes */}
          <section
            ref={notificationsSectionRef}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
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
              <div className="py-6 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4">
                <p className="text-xs font-medium text-slate-600 dark:text-gray-400">
                  {notifFilter === 'unread'
                    ? 'Aucune notification non lue.'
                    : 'Aucune notification récente pour votre profil.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#222224] max-h-[320px] overflow-y-auto pr-1">
                {filteredNotifications.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-start justify-between gap-3"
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

          {/* 5. Mon équipe & coéquipiers du prochain service */}
          <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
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

          {/* 6. Mon profil musical */}
          <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-4">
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
                <div className="grid grid-cols-2 gap-3 pt-1">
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
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                  <span>
                    {personalKeysCount} tonalité(s) perso · {personalCaposCount} capo(s) perso
                  </span>
                  {canAccessSettings && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Réglages</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#222224]">
                <div className="grid grid-cols-2 gap-2">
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
                </div>

                {/* Instruments */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                    Instruments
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
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                      Rôles vocaux & Tessiture
                    </span>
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

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-[#1C1C1E] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {isSavingProfile ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>

      {/* Modales associées */}
      <AvailabilityRequestModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
      />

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
    </div>
  );
};
