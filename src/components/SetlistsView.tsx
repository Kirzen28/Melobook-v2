import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  Copy,
  Link2,
  Link2Off,
  ListMusic,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SeparatorHorizontal,
  Share2,
  SlidersHorizontal,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PlanningAssignment, PlanningSlot, PlanningTeam, Setlist, Song } from '../types';
import { SetlistNotesCallout, SetlistSongsPanel } from './SetlistSongsPanel';
import { SetlistAddSongsModal } from './SetlistAddSongsModal';
import { SetlistPdfModal } from './SetlistPdfModal';
import { LiveSetlistPlayer } from './LiveSetlistPlayer';
import { DarkDateInput } from './SetlistDatePickerModal';
import { useModalEscape } from '../hooks/useModalEscape';
import {
  PlanningEventTypeSelector,
  PlanningLeadMemberSelect,
  PlanningLocationSelector,
  PlanningTeamsMultiSelect,
  PlanningTimeSelect
} from './PlanningLogisticsControls';
import {
  buildDerouleSetlistEntry,
  formatPlanningDateFr,
  getTodayIsoDate,
  isValidIsoDate,
  mergeTeamMembersIntoSlots,
  normalizePlanningEventType,
  resolveLocationRehearsalDefaults,
  resolveTeamDefaultLocationPatch
} from '../utils/planningUtils';
import {
  SetlistEventSummary,
  SetlistListFilter,
  SetlistTimeScope,
  buildSetlistEventSummary,
  buildSetlistRowMetadataSegments,
  compareSetlistSummariesByDate,
  insertSeparatorInSetlist,
  isSetlistInTimeScope,
  isSetlistPast,
  isSetlistSeparatorId,
  isSetlistVisibleInTab
} from '../utils/setlistUtils';
import { getDateBadgePartsFr } from '../utils/dashboardUtils';
import { includesAllTokensIgnoreAccents } from '../utils/songSearchUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import {
  readScopedStoragePref,
  resolveSetlistFilterPref,
  resolveSetlistSortPref,
  writeScopedStoragePref,
} from '../utils/viewPrefsUtils';

type SetlistSortMode = 'recent' | 'name' | 'songs';

const SORT_LABELS: Record<SetlistSortMode, string> = {
  recent: 'Date',
  name: 'Nom A–Z',
  songs: 'Chants'
};

interface SetlistRowMetaLineProps {
  segments: string[];
  canManageSetlists: boolean;
  directorUid?: string | null;
  directorName?: string | null;
  users: ReturnType<typeof useApp>['allUsers'];
  availabilitiesForDate: ReturnType<typeof useApp>['planningAvailabilities'];
  onDirectorChange: (next: { uid: string | null; name: string | null }) => void;
}

const SetlistRowMetaLine: React.FC<SetlistRowMetaLineProps> = ({
  segments,
  canManageSetlists,
  directorUid,
  directorName,
  users,
  availabilitiesForDate,
  onDirectorChange
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const lastSegRef = useRef<HTMLSpanElement | null>(null);
  const dirRef = useRef<HTMLSpanElement | null>(null);
  const [isDirWrapped, setIsDirWrapped] = useState(false);

  useLayoutEffect(() => {
    const checkWrap = () => {
      if (!canManageSetlists || segments.length === 0 || !lastSegRef.current || !dirRef.current) {
        setIsDirWrapped(false);
        return;
      }
      const wrapped = dirRef.current.offsetTop > lastSegRef.current.offsetTop + 4;
      setIsDirWrapped((prev) => (prev === wrapped ? prev : wrapped));
    };

    checkWrap();
    const rowEl = rowRef.current;
    if (!rowEl || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', checkWrap);
      return () => window.removeEventListener('resize', checkWrap);
    }

    const observer = new ResizeObserver(checkWrap);
    observer.observe(rowEl);
    return () => observer.disconnect();
  }, [segments, canManageSetlists, directorUid, directorName]);

  return (
    <div
      ref={rowRef}
      className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-600 dark:text-gray-400 tabular-nums"
    >
      {segments.map((segment, segIdx) => (
        <React.Fragment key={`${segment}-${segIdx}`}>
          {segIdx > 0 && <span aria-hidden="true">·</span>}
          <span ref={segIdx === segments.length - 1 ? lastSegRef : undefined} className="truncate">
            {segment}
          </span>
        </React.Fragment>
      ))}
      {canManageSetlists && (
        <>
          {segments.length > 0 && (
            <span aria-hidden="true" className={isDirWrapped ? 'invisible' : undefined}>
              ·
            </span>
          )}
          <span
            ref={dirRef}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-0.5 min-w-0 max-w-full"
          >
            <span className="text-slate-500 dark:text-gray-400 shrink-0">Dir.</span>
            <PlanningLeadMemberSelect
              valueUid={directorUid}
              valueName={directorName}
              users={users}
              availabilitiesForDate={availabilitiesForDate}
              emptyLabel="Aucune"
              ariaLabel="Direction de la setlist"
              onChange={onDirectorChange}
              className="h-7 sm:h-[22px] max-w-full bg-transparent hover:bg-slate-100/80 dark:hover:bg-[#1E1E26] border border-transparent hover:border-slate-200 dark:hover:border-[#2E2E38] rounded-md px-1.5 py-0 text-[11.5px] sm:text-xs font-medium text-slate-800 dark:text-gray-200 focus:outline-none focus-visible:border-blue-500 cursor-pointer truncate transition-colors"
            />
          </span>
        </>
      )}
    </div>
  );
};

export const SetlistsView: React.FC = () => {
  const {
    currentUser,
    isGuest,
    isSuperAdmin,
    allUsers,
    songs,
    setlists,
    selectedSetlist,
    setSelectedSetlist,
    setActiveSetlistIndex,
    isLiveSetlistOpen,
    setIsLiveSetlistOpen,
    planningAssignments,
    planningAvailabilities,
    planningTeams,
    planningLocations,
    planningEventTypesConfig,
    savePlanningEventTypesConfig,
    canManageSetlists,
    canAccessStage,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    savePlanningAssignment,
    linkSetlistToAssignment,
    unlinkSetlistFromAssignment,
    selectedPlanningTargetId,
    setSelectedPlanningTargetId,
    setActiveTab,
    showNotification
  } = useApp();

  const todayIso = getTodayIsoDate();
  const uid = !isGuest ? currentUser?.uid || null : null;

  const songsById = useMemo(() => new Map<string, Song>(songs.map(s => [s.id, s])), [songs]);

  const defaultFilterMode: SetlistListFilter = canManageSetlists ? 'all_admin' : 'assigned';
  const [searchQuery, setSearchQuery] = useState('');
  const [timeScope, setTimeScope] = useState<SetlistTimeScope>('upcoming');
  const [filterMode, setFilterMode] = useState<SetlistListFilter>(() =>
    resolveSetlistFilterPref(readScopedStoragePref('melobook_setlists_filter', uid), canManageSetlists)
  );
  const [sortMode, setSortMode] = useState<SetlistSortMode>(() =>
    resolveSetlistSortPref(readScopedStoragePref('melobook_setlists_sort', uid))
  );
  const loadedPrefsScopeRef = useRef<string>(`${uid || 'guest'}:${canManageSetlists ? '1' : '0'}`);
  useEffect(() => {
    const scope = `${uid || 'guest'}:${canManageSetlists ? '1' : '0'}`;
    if (loadedPrefsScopeRef.current !== scope) {
      loadedPrefsScopeRef.current = scope;
      setFilterMode(resolveSetlistFilterPref(readScopedStoragePref('melobook_setlists_filter', uid), canManageSetlists));
      setSortMode(resolveSetlistSortPref(readScopedStoragePref('melobook_setlists_sort', uid)));
      return;
    }
    if (canManageSetlists) {
      writeScopedStoragePref('melobook_setlists_filter', uid, filterMode);
    }
    writeScopedStoragePref('melobook_setlists_sort', uid, sortMode);
  }, [uid, canManageSetlists, filterMode, sortMode]);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [expandedSetlistId, setExpandedSetlistId] = useState<string | null>(() =>
    selectedSetlist && selectedPlanningTargetId === selectedSetlist.id
      ? selectedSetlist.id
      : null
  );

  // Quick Create Modal State
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickDate, setQuickDate] = useState('');
  const [quickNotes, setQuickNotes] = useState('');
  const [quickOpenSongsAfter, setQuickOpenSongsAfter] = useState(true);
  const [isCreatingSetlist, setIsCreatingSetlist] = useState(false);

  // Edit Info Modal State
  const [editingSetlist, setEditingSetlist] = useState<Setlist | null>(null);
  const [editName, setEditName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Song Picker, PDF & Action Menu
  const [addSongsTargetId, setAddSongsTargetId] = useState<string | null>(null);
  const [pdfModalSetlist, setPdfModalSetlist] = useState<Setlist | null>(null);
  const [openMoreMenuSetlistId, setOpenMoreMenuSetlistId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reorderingSetlistId, setReorderingSetlistId] = useState<string | null>(null);

  // Link to Existing Event Modal
  const [linkModalSetlist, setLinkModalSetlist] = useState<Setlist | null>(null);
  const [linkEventSearch, setLinkEventSearch] = useState('');
  const [isLinkingEvent, setIsLinkingEvent] = useState(false);

  // Create Event from Setlist Modal
  const [createEventSetlist, setCreateEventSetlist] = useState<Setlist | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState('');
  const [eventDate, setEventDate] = useState(todayIso);
  const [eventCallTime, setEventCallTime] = useState('');
  const [eventServiceTime, setEventServiceTime] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventLocationAddress, setEventLocationAddress] = useState('');
  const [eventTeamIds, setEventTeamIds] = useState<string[]>([]);
  const [eventIncludeTeamSlots, setEventIncludeTeamSlots] = useState(true);
  const [eventNotes, setEventNotes] = useState('');
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);

  useModalEscape(isQuickCreateOpen, () => setIsQuickCreateOpen(false), isCreatingSetlist);
  useModalEscape(Boolean(editingSetlist), () => setEditingSetlist(null));
  useModalEscape(Boolean(linkModalSetlist), () => setLinkModalSetlist(null), isLinkingEvent);
  useModalEscape(Boolean(createEventSetlist), () => setCreateEventSetlist(null), isCreatingEvent);

  useEffect(() => {
    if (!canManageSetlists && filterMode === 'all_admin') {
      setFilterMode('assigned');
    }
  }, [canManageSetlists, filterMode]);

  useEffect(() => {
    if (!openMoreMenuSetlistId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-setlist-more-menu]')) {
        setOpenMoreMenuSetlistId(null);
        setConfirmDeleteId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMoreMenuSetlistId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMoreMenuSetlistId]);

  useEffect(() => {
    if (!isSortMenuOpen && !isFilterMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (isSortMenuOpen && sortMenuRef.current && !sortMenuRef.current.contains(target)) {
        setIsSortMenuOpen(false);
      }
      if (isFilterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setIsFilterMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSortMenuOpen(false);
        setIsFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isSortMenuOpen, isFilterMenuOpen]);

  const summaries = useMemo<SetlistEventSummary[]>(() => {
    return setlists.map((setlist) =>
      buildSetlistEventSummary({
        setlist,
        assignments: planningAssignments,
        songsById,
        uid,
        todayIso
      })
    );
  }, [setlists, planningAssignments, songsById, uid, todayIso]);

  useEffect(() => {
    if (selectedSetlist && selectedPlanningTargetId === selectedSetlist.id) {
      const targetSummary = summaries.find((s) => s.setlist.id === selectedSetlist.id);
      const targetDate = targetSummary?.effectiveDate ?? selectedSetlist.date;
      setTimeScope(isSetlistPast(targetDate, todayIso) ? 'past' : 'upcoming');
      setExpandedSetlistId(selectedSetlist.id);
      setSelectedPlanningTargetId(null);
    }
  }, [selectedSetlist, selectedPlanningTargetId, setSelectedPlanningTargetId, summaries, todayIso]);

  const counts = useMemo(() => {
    let upcoming = 0;
    let past = 0;
    let assigned = 0;
    let all = 0;
    for (const summary of summaries) {
      const inCurrentRole = isSetlistVisibleInTab(summary, { filter: filterMode, canManageSetlists });
      const summaryIsPast = isSetlistPast(summary.effectiveDate, todayIso);
      if (inCurrentRole) {
        if (summaryIsPast) past += 1;
        else upcoming += 1;
      }
      const inCurrentScope = timeScope === 'past' ? summaryIsPast : !summaryIsPast;
      if (inCurrentScope) {
        all += 1;
        if (isSetlistVisibleInTab(summary, { filter: 'assigned', canManageSetlists })) {
          assigned += 1;
        }
      }
    }
    return {
      upcoming,
      past,
      assigned,
      all
    };
  }, [summaries, filterMode, canManageSetlists, timeScope, todayIso]);

  const filteredSummaries = useMemo(() => {
    const query = searchQuery.trim();
    const list = summaries.filter((summary) => {
      if (!isSetlistVisibleInTab(summary, { filter: filterMode, canManageSetlists })) {
        return false;
      }
      if (!isSetlistInTimeScope(summary, timeScope, todayIso)) {
        return false;
      }
      if (!query) return true;
      const songTitles = (summary.setlist.songIds || [])
        .map((id) => songsById.get(id)?.title || '')
        .filter(Boolean)
        .join(' ');
      const eventText = summary.linkedAssignments
        .map((a) => `${a.title || ''} ${a.location || ''} ${a.date || ''}`)
        .join(' ');
      const searchable = `${summary.setlist.name} ${summary.setlist.notes || ''} ${summary.effectiveDate} ${songTitles} ${eventText}`;
      return includesAllTokensIgnoreAccents(searchable, query);
    });

    const sorted = [...list];
    if (sortMode === 'name') {
      sorted.sort((a, b) => a.setlist.name.localeCompare(b.setlist.name, 'fr'));
    } else if (sortMode === 'songs') {
      sorted.sort((a, b) => {
        if (b.validSongCount !== a.validSongCount) return b.validSongCount - a.validSongCount;
        return a.setlist.name.localeCompare(b.setlist.name, 'fr');
      });
    } else {
      sorted.sort((a, b) => compareSetlistSummariesByDate(a, b, timeScope));
    }
    return sorted;
  }, [summaries, filterMode, canManageSetlists, timeScope, todayIso, searchQuery, songsById, sortMode]);

  useEffect(() => {
    if (expandedSetlistId && !summaries.some((s) => s.setlist.id === expandedSetlistId)) {
      setExpandedSetlistId(null);
    }
  }, [summaries, expandedSetlistId]);

  const addSongsTargetSetlist = useMemo(() => {
    if (!addSongsTargetId) return null;
    return setlists.find((s) => s.id === addSongsTargetId) || null;
  }, [setlists, addSongsTargetId]);

  const louangeAssignmentsForLink = useMemo(() => {
    const q = linkEventSearch.trim();
    const list = planningAssignments
      .filter((a) => normalizePlanningEventType(a.eventType) !== 'repetition')
      .filter((a) => {
        if (!q) return true;
        const text = `${a.title || ''} ${a.date || ''} ${a.location || ''} ${a.setlistName || ''}`;
        return includesAllTokensIgnoreAccents(text, q);
      });

    return [...list].sort((a, b) => {
      const aUnlinked = !a.setlistId ? 0 : 1;
      const bUnlinked = !b.setlistId ? 0 : 1;
      if (aUnlinked !== bUnlinked) return aUnlinked - bUnlinked;
      const aUpcoming = isValidIsoDate(a.date) && a.date >= todayIso ? 0 : 1;
      const bUpcoming = isValidIsoDate(b.date) && b.date >= todayIso ? 0 : 1;
      if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
      if (aUpcoming === 0) return a.date.localeCompare(b.date);
      return b.date.localeCompare(a.date);
    });
  }, [planningAssignments, linkEventSearch, todayIso]);

  const handleToggleExpandSetlist = (st: Setlist) => {
    setOpenMoreMenuSetlistId(null);
    setConfirmDeleteId(null);
    setReorderingSetlistId(null);
    if (expandedSetlistId === st.id) {
      setExpandedSetlistId(null);
      return;
    }
    setExpandedSetlistId(st.id);
    setSelectedSetlist(st);
  };

  const handleOpenQuickCreate = () => {
    setQuickName('');
    setQuickDate('');
    setQuickNotes('');
    setQuickOpenSongsAfter(true);
    setIsQuickCreateOpen(true);
  };

  const handleSubmitQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSetlists || !quickName.trim() || isCreatingSetlist) return;
    setIsCreatingSetlist(true);
    try {
      const cleanName = quickName.trim().slice(0, 200);
      const cleanDate = isValidIsoDate(quickDate) ? quickDate : '';
      const cleanNotes = quickNotes.trim().slice(0, 5000);
      const newId = await createSetlist({
        name: cleanName,
        date: cleanDate,
        songIds: [],
        notes: cleanNotes,
        targetDuration: 25
      });
      if (newId) {
        setExpandedSetlistId(newId);
        setIsQuickCreateOpen(false);
        if (quickOpenSongsAfter) {
          setAddSongsTargetId(newId);
        }
      }
    } catch (err) {
      showNotification(
        err instanceof Error ? err.message : 'Impossible de créer la setlist.',
        'error'
      );
    } finally {
      setIsCreatingSetlist(false);
    }
  };

  const handleOpenEditInfo = (st: Setlist) => {
    setEditingSetlist(st);
    setEditName(st.name);
    setEditDate(isValidIsoDate(st.date) ? st.date : '');
    setEditNotes(st.notes || '');
  };

  const handleSaveEditInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSetlist || !editName.trim()) return;
    try {
      await updateSetlist(editingSetlist.id, {
        name: editName.trim().slice(0, 200),
        date: isValidIsoDate(editDate) ? editDate : '',
        notes: editNotes.trim().slice(0, 5000)
      });
      setEditingSetlist(null);
    } catch (err) {
      showNotification(
        err instanceof Error ? err.message : 'Impossible de mettre à jour la setlist.',
        'error'
      );
    }
  };

  const handleDuplicate = async (st: Setlist) => {
    const newId = await createSetlist({
      name: `${st.name} (copie)`.slice(0, 200),
      date: '',
      songIds: [...st.songIds],
      songOverrides: st.songOverrides ? JSON.parse(JSON.stringify(st.songOverrides)) : undefined,
      notes: st.notes || '',
      targetDuration: st.targetDuration || 25
    });
    if (newId) {
      setExpandedSetlistId(newId);
      showNotification('Setlist dupliquée en setlist libre.', 'success');
    }
  };

  const handleLaunchLive = (st: Setlist, startIndex = 0) => {
    if (!canAccessStage) return;
    const validCount = (st.songIds || []).filter((id) => songsById.has(id)).length;
    if (validCount === 0) {
      showNotification('Ajoutez au moins un chant avant de lancer le mode Live.', 'info');
      return;
    }
    setSelectedSetlist(st);
    setActiveSetlistIndex(Math.max(0, Math.min(startIndex, validCount - 1)));
    setIsLiveSetlistOpen(true);
  };

  const handleToggleSongInModal = async (songId: string) => {
    if (!addSongsTargetSetlist) return;
    const validIds = (addSongsTargetSetlist.songIds || []).filter(
      (id) => isSetlistSeparatorId(id) || songsById.has(id) || id === songId
    );
    const exists = validIds.includes(songId);
    const nextIds = exists ? validIds.filter((id) => id !== songId) : [...validIds, songId];
    await updateSetlist(addSongsTargetSetlist.id, { songIds: nextIds }, { silent: true });
  };

  const handleAddMultipleInModal = async (songIdsToAdd: string[]) => {
    if (!addSongsTargetSetlist || songIdsToAdd.length === 0) return;
    const currentValid = (addSongsTargetSetlist.songIds || []).filter(
      (id) => isSetlistSeparatorId(id) || songsById.has(id)
    );
    const currentSet = new Set(currentValid);
    const appended = songIdsToAdd.filter((id) => !currentSet.has(id));
    if (appended.length === 0) return;
    await updateSetlist(addSongsTargetSetlist.id, { songIds: [...currentValid, ...appended] });
  };

  const handleRemoveMultipleInModal = async (songIdsToRemove: string[]) => {
    if (!addSongsTargetSetlist || songIdsToRemove.length === 0) return;
    const removeSet = new Set(songIdsToRemove);
    const nextIds = (addSongsTargetSetlist.songIds || []).filter(
      (id) => (isSetlistSeparatorId(id) || songsById.has(id)) && !removeSet.has(id)
    );
    await updateSetlist(addSongsTargetSetlist.id, { songIds: nextIds });
  };

  const handleQuickAddSeparator = async (target: Setlist) => {
    const { songIds, separators } = insertSeparatorInSetlist(target, { label: 'Séparateur' });
    setExpandedSetlistId(target.id);
    await updateSetlist(target.id, { songIds, separators });
  };

  const handleOpenLinkEventModal = (st: Setlist) => {
    setLinkEventSearch('');
    setLinkModalSetlist(st);
  };

  const handleLinkToExistingEvent = async (assignment: PlanningAssignment) => {
    if (!linkModalSetlist || isLinkingEvent) return;
    setIsLinkingEvent(true);
    try {
      await linkSetlistToAssignment(linkModalSetlist.id, assignment.id);
      setLinkModalSetlist(null);
    } catch (err) {
      showNotification(
        err instanceof Error ? err.message : "Impossible de lier la setlist à l'événement.",
        'error'
      );
    } finally {
      setIsLinkingEvent(false);
    }
  };

  const handleOpenCreateEventModal = (st: Setlist) => {
    const defaultCategory = planningEventTypesConfig.eventTypes[0] || 'Culte';
    const firstLoc = planningLocations[0];
    setEventTitle(st.name);
    setEventCategory(defaultCategory);
    setEventDate(isValidIsoDate(st.date) ? st.date : todayIso);
    setEventCallTime(firstLoc?.defaultCallTime || '09:00');
    setEventServiceTime(firstLoc?.defaultServiceTime || '10:30');
    setEventLocation(firstLoc?.name || '');
    setEventLocationAddress(firstLoc?.address || '');
    setEventTeamIds([]);
    setEventIncludeTeamSlots(true);
    setEventNotes(st.notes || '');
    setCreateEventSetlist(st);
  };

  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createEventSetlist || !canManageSetlists || !isValidIsoDate(eventDate) || isCreatingEvent) {
      return;
    }

    setIsCreatingEvent(true);
    try {
      const teamsById = new Map<string, PlanningTeam>(planningTeams.map((t) => [t.id, t]));
      const selectedTeams = eventTeamIds
        .map((id) => teamsById.get(id))
        .filter((t): t is PlanningTeam => Boolean(t));
      const primaryTeam = selectedTeams[0] || null;
      const locPatch = resolveTeamDefaultLocationPatch(
        eventLocation,
        eventLocationAddress,
        primaryTeam,
        planningLocations
      );

      let initialSlots: PlanningSlot[] = [];
      if (eventIncludeTeamSlots && selectedTeams.length > 0) {
        for (const team of selectedTeams) {
          initialSlots = mergeTeamMembersIntoSlots(initialSlots, team.members || [], 'append');
        }
      }

      const resolvedCategory = eventCategory.trim() || planningEventTypesConfig.eventTypes[0] || 'Culte';
      const finalTitle = (eventTitle.trim() || createEventSetlist.name).slice(0, 200);
      const initialDeroule = [
        buildDerouleSetlistEntry(
          {
            id: createEventSetlist.id,
            name: createEventSetlist.name
          },
          0
        )
      ];

      await savePlanningAssignment(
        {
          eventType: 'louange',
          eventCategory: resolvedCategory,
          parentAssignmentId: null,
          setlistId: createEventSetlist.id,
          setlistName: createEventSetlist.name,
          date: eventDate,
          title: finalTitle,
          callTime: eventCallTime.trim() || undefined,
          serviceTime: eventServiceTime.trim() || undefined,
          location: locPatch.location || undefined,
          locationAddress: locPatch.locationAddress || undefined,
          teamPresetId: primaryTeam?.id ?? null,
          teamPresetName: primaryTeam?.name ?? null,
          teamPresetIds: selectedTeams.length > 0 ? selectedTeams.map((t) => t.id) : null,
          teamPresetNames: selectedTeams.length > 0 ? selectedTeams.map((t) => t.name) : null,
          notes: eventNotes.trim() || undefined,
          moments: initialDeroule,
          slots: initialSlots
        },
        { silent: true }
      );

      if (!isValidIsoDate(createEventSetlist.date)) {
        await updateSetlist(createEventSetlist.id, { date: eventDate }, { silent: true });
      }

      showNotification(`Événement « ${finalTitle} » créé et lié à la setlist.`, 'success');
      setCreateEventSetlist(null);
    } catch (err) {
      showNotification(
        err instanceof Error ? err.message : "Impossible de créer l'événement.",
        'error'
      );
    } finally {
      setIsCreatingEvent(false);
    }
  };

  const handleOpenInPlanning = (targetId: string) => {
    setSelectedPlanningTargetId(targetId);
    setActiveTab('planning');
  };

  const handleQuickCreateEventType = async (newType: string) => {
    if (!isSuperAdmin) return;
    const clean = newType.trim();
    if (!clean) return;
    if (!planningEventTypesConfig.eventTypes.includes(clean)) {
      await savePlanningEventTypesConfig([...planningEventTypesConfig.eventTypes, clean]);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-5 pb-12 text-slate-900 dark:text-[#E0E0E0]">
      {/* Page Header — single-row Period tabs + mobile compact filter dropdown + create button */}
      <div className="flex items-center gap-2 mb-2.5 sm:mb-3">
        <div
          role="tablist"
          aria-label="Période des setlists"
          className="inline-flex items-center gap-1 p-1 h-11 sm:h-[34px] rounded-xl sm:rounded-lg bg-slate-200/70 dark:bg-[#18181C] border border-slate-200/80 dark:border-[#24242C] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={timeScope === 'upcoming'}
            onClick={() => setTimeScope('upcoming')}
            className={`h-9 sm:h-[26px] px-2 sm:px-2.5 rounded-lg sm:rounded-md text-[11.5px] sm:text-xs whitespace-nowrap shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer tabular-nums ${
              timeScope === 'upcoming'
                ? 'bg-white dark:bg-[#0F0F12] text-slate-900 dark:text-white font-semibold shadow-xs border border-slate-200/80 dark:border-[#2E2E38]'
                : 'border border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
          >
            À venir ({counts.upcoming})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={timeScope === 'past'}
            onClick={() => setTimeScope('past')}
            className={`h-9 sm:h-[26px] px-2 sm:px-2.5 rounded-lg sm:rounded-md text-[11.5px] sm:text-xs whitespace-nowrap shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer tabular-nums ${
              timeScope === 'past'
                ? 'bg-white dark:bg-[#0F0F12] text-slate-900 dark:text-white font-semibold shadow-xs border border-slate-200/80 dark:border-[#2E2E38]'
                : 'border border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
          >
            Passées ({counts.past})
          </button>
        </div>

        <div className="flex items-center gap-2 ml-auto shrink-0">
          {canManageSetlists && (
            <div ref={filterMenuRef} className="relative md:hidden shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsSortMenuOpen(false);
                  setIsFilterMenuOpen((v) => !v);
                }}
                aria-expanded={isFilterMenuOpen}
                aria-haspopup="menu"
                aria-label={`Filtrer les setlists : ${filterMode === 'assigned' ? 'Mes setlists' : 'Toutes'}`}
                title="Filtrer par visibilité"
                className={`h-11 sm:h-[34px] px-2.5 rounded-xl sm:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  filterMode === 'assigned'
                    ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#18181C] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{filterMode === 'assigned' ? 'Mes' : 'Toutes'}</span>
                <span className="hidden sm:inline">{filterMode === 'assigned' ? 'Mes setlists' : 'Toutes'}</span>
                <ChevronDown
                  className={`w-3 h-3 opacity-70 transition-transform ${
                    isFilterMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isFilterMenuOpen && (
                <div
                  role="menu"
                  aria-label="Filtrer les setlists"
                  className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2E2E38] shadow-xl p-1.5 space-y-1 z-30 text-xs"
                >
                  {(
                    [
                      { id: 'all_admin', label: 'Toutes', count: counts.all },
                      { id: 'assigned', label: 'Mes setlists', count: counts.assigned }
                    ] as Array<{ id: SetlistListFilter; label: string; count: number }>
                  ).map((opt) => {
                    const active = filterMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setFilterMode(opt.id);
                          setIsFilterMenuOpen(false);
                        }}
                        className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 tabular-nums ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold shadow-xs'
                            : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442]'
                        }`}
                      >
                        <span>
                          {opt.label} ({opt.count})
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {canManageSetlists && (
            <button
              type="button"
              onClick={handleOpenQuickCreate}
              aria-label="Nouvelle setlist"
              title="Nouvelle setlist"
              className="w-11 h-11 sm:w-auto sm:h-[34px] flex items-center justify-center gap-1.5 sm:px-3 rounded-xl sm:rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden sm:inline">Nouvelle setlist</span>
            </button>
          )}
        </div>
      </div>

      {/* Single-Row Search, Desktop Filter Switcher & Compact Sort Bar */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-lg p-2 mb-2.5 sm:mb-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une setlist…"
              aria-label="Rechercher par titre, chant ou événement"
              className="w-full h-11 sm:h-[34px] bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl sm:rounded-md pl-8 pr-9 py-1.5 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-500 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-6 sm:h-6 rounded-lg sm:rounded-md bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canManageSetlists && (
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFilterMode('all_admin')}
                className={`h-[34px] px-2.5 rounded-md text-xs border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer tabular-nums ${
                  filterMode === 'all_admin'
                    ? 'bg-blue-600/10 dark:bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'bg-[#F4F6F9] dark:bg-[#18181C] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                Toutes ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('assigned')}
                className={`h-[34px] px-2.5 rounded-md text-xs border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer tabular-nums ${
                  filterMode === 'assigned'
                    ? 'bg-blue-600/10 dark:bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'bg-[#F4F6F9] dark:bg-[#18181C] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                Mes setlists ({counts.assigned})
              </button>
            </div>
          )}

          {/* Compact Sort Button + Dropdown */}
          <div ref={sortMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsFilterMenuOpen(false);
                setIsSortMenuOpen((v) => !v);
              }}
              aria-expanded={isSortMenuOpen}
              aria-haspopup="menu"
              title="Trier les setlists"
              className={`h-11 sm:h-[34px] px-3 sm:px-2.5 rounded-xl sm:rounded-md border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                sortMode !== 'recent'
                  ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-700 dark:text-gray-200 hover:border-slate-400 dark:hover:border-[#444]'
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="hidden sm:inline">Trier :</span>
              <span className="font-semibold">{SORT_LABELS[sortMode]}</span>
              <ChevronDown
                className={`w-3 h-3 opacity-70 transition-transform ${
                  isSortMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSortMenuOpen && (
              <div
                role="menu"
                aria-label="Options de tri"
                className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2E2E38] shadow-xl p-1.5 space-y-1 z-30 text-xs"
              >
                {(
                  [
                    {
                      id: 'recent',
                      label: timeScope === 'past' ? 'Date (plus récentes)' : 'Date (plus proches)'
                    },
                    { id: 'name', label: 'Nom A–Z' },
                    { id: 'songs', label: 'Nombre de chants' }
                  ] as Array<{ id: SetlistSortMode; label: string }>
                ).map((opt) => {
                  const active = sortMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        setSortMode(opt.id);
                        setIsSortMenuOpen(false);
                      }}
                      className={`w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold shadow-xs'
                          : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Single-Column Setlist List with Dashboard-Style Date Badges & Accordion Drawer */}
      {filteredSummaries.length === 0 ? (
        <div className="text-center py-14 bg-white dark:bg-[#111112] rounded-lg border border-slate-200 dark:border-[#222224] p-6 space-y-2">
          <ListMusic className="w-9 h-9 text-slate-400 dark:text-gray-600 mx-auto" />
          <h2 className="text-sm font-bold text-slate-800 dark:text-gray-200">
            {searchQuery
              ? 'Aucune setlist trouvée'
              : timeScope === 'past'
                ? 'Aucune setlist passée'
                : 'Aucune setlist à venir'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
            {searchQuery
              ? 'Essayez un autre mot-clé ou réinitialisez vos filtres.'
              : timeScope === 'past'
                ? 'Les setlists liées à une date antérieure apparaîtront automatiquement ici.'
                : 'Les prochains événements, les setlists libres sans date et celles où vous êtes assigné apparaissent ici.'}
          </p>
          {(searchQuery || filterMode !== defaultFilterMode) && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterMode(defaultFilterMode);
                }}
                className="px-3 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 w-full">
          {filteredSummaries.map((summary) => {
            const {
              setlist,
              primaryAssignment,
              linkedAssignments,
              isEventLinked,
              validSongCount,
              effectiveDate
            } = summary;
            const isExpanded = expandedSetlistId === setlist.id;
            const isRowMenuOpen = openMoreMenuSetlistId === setlist.id;
            const isPrimaryRepetition = primaryAssignment
              ? normalizePlanningEventType(primaryAssignment.eventType) === 'repetition'
              : false;
            const hasDate = Boolean(effectiveDate && isValidIsoDate(effectiveDate));
            const isPast = isSetlistPast(effectiveDate, todayIso);
            const dateBadge = hasDate ? getDateBadgePartsFr(effectiveDate) : null;
            const availabilitiesForDate =
              canManageSetlists && effectiveDate
                ? planningAvailabilities.filter((a) => a.date === effectiveDate)
                : [];
            const rowMetaSegments = buildSetlistRowMetadataSegments({
              setlistName: setlist.name,
              directorName: canManageSetlists ? null : setlist.directorName,
              isEventLinked,
              primaryAssignment,
              validSongCount
            });

            const renderMoreActionsControl = (extraClassName = '') => (
              <div
                data-setlist-more-menu={setlist.id}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                className={`relative shrink-0 ${extraClassName}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenMoreMenuSetlistId((prev) => (prev === setlist.id ? null : setlist.id));
                    setConfirmDeleteId(null);
                  }}
                  aria-expanded={isRowMenuOpen}
                  aria-label="Plus d'actions"
                  title="Plus d'actions"
                  className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg sm:rounded-md bg-[#F4F6F9] dark:bg-[#18181D] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] inline-flex items-center justify-center cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {isRowMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] shadow-xl p-1.5 space-y-1 z-30">
                    {canManageSetlists && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMoreMenuSetlistId(null);
                          handleOpenEditInfo(setlist);
                        }}
                        className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                        <span>Modifier les infos</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setOpenMoreMenuSetlistId(null);
                        setPdfModalSetlist(setlist);
                      }}
                      className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                      <span>Partager / Export PDF</span>
                    </button>

                    {isEventLinked && primaryAssignment && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMoreMenuSetlistId(null);
                          handleOpenInPlanning(primaryAssignment.id);
                        }}
                        title={`Ouvrir « ${primaryAssignment.title} » dans le Planning`}
                        className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-left text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        <span>Ouvrir dans le Planning</span>
                      </button>
                    )}

                    {canManageSetlists && isEventLinked && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMoreMenuSetlistId(null);
                            handleOpenLinkEventModal(setlist);
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                          <span>Connecter à un autre événement</span>
                        </button>
                        {primaryAssignment && !isPrimaryRepetition && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMoreMenuSetlistId(null);
                              void unlinkSetlistFromAssignment(setlist.id, primaryAssignment.id);
                            }}
                            title="Délier la setlist de cet événement (la setlist reste conservée)"
                            className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-800/60 hover:text-rose-700 dark:hover:text-rose-300 text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 cursor-pointer"
                          >
                            <Link2Off className="w-3.5 h-3.5 shrink-0" />
                            <span>Délier de l'événement</span>
                          </button>
                        )}
                      </>
                    )}

                    {canManageSetlists && !isEventLinked && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMoreMenuSetlistId(null);
                            handleOpenLinkEventModal(setlist);
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span>Lier à un événement</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMoreMenuSetlistId(null);
                            handleOpenCreateEventModal(setlist);
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span>Créer un événement</span>
                        </button>
                      </>
                    )}

                    {canManageSetlists && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMoreMenuSetlistId(null);
                            void handleDuplicate(setlist);
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left text-xs font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                          <span>Dupliquer en setlist libre</span>
                        </button>

                        <div className="pt-1 border-t border-slate-200/80 dark:border-[#24242C]">
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirmDeleteId === setlist.id) {
                                await deleteSetlist(setlist.id);
                                setConfirmDeleteId(null);
                                setOpenMoreMenuSetlistId(null);
                                setExpandedSetlistId(null);
                              } else {
                                setConfirmDeleteId(setlist.id);
                              }
                            }}
                            className={`w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 rounded-lg border text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 ${
                              confirmDeleteId === setlist.id
                                ? 'bg-rose-600 border-rose-500 text-white font-semibold'
                                : 'bg-white dark:bg-[#101014] border-rose-200/80 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-700/60'
                            }`}
                          >
                            {confirmDeleteId === setlist.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>Confirmer la suppression</span>
                              </>
                            ) : (
                              <>
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Supprimer la setlist</span>
                              </>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );

            return (
              <div
                key={setlist.id}
                className={`relative bg-white dark:bg-[#111112] border rounded-xl transition-colors shadow-xs ${
                  isRowMenuOpen ? 'z-20' : ''
                } ${
                  isExpanded
                    ? 'border-blue-500/50 dark:border-blue-500/40'
                    : 'border-slate-200 dark:border-[#222224] hover:border-blue-500/40'
                }`}
              >
                {/* Row Header — Dashboard event style with date/music square on the left */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => handleToggleExpandSetlist(setlist)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleExpandSetlist(setlist);
                    }
                  }}
                  className="group/row p-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-[#151519]/70 transition-colors rounded-xl"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    {dateBadge ? (
                      <div
                        className={`w-10 h-10 rounded-lg border flex flex-col items-center justify-center shrink-0 leading-none tabular-nums ${
                          isPast
                            ? 'bg-slate-100 dark:bg-[#17171B] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400'
                            : isEventLinked
                              ? 'bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300'
                              : 'bg-[#F8FAFC] dark:bg-[#18181D] border-slate-200 dark:border-[#2E2E32] text-slate-900 dark:text-white'
                        }`}
                      >
                        <span className="text-sm font-bold">{dateBadge.day}</span>
                        <span className="text-[9px] font-semibold tracking-wider mt-0.5">
                          {dateBadge.monthShort}
                        </span>
                      </div>
                    ) : (
                      <div
                        className="w-10 h-10 rounded-lg border border-slate-200 dark:border-[#2E2E32] bg-[#F8FAFC] dark:bg-[#18181D] text-slate-500 dark:text-gray-400 flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <ListMusic className="w-4 h-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3
                        className={`text-xs sm:text-sm font-bold truncate transition-colors ${
                          isExpanded
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-slate-900 dark:text-white group-hover/row:text-blue-700 dark:group-hover/row:text-blue-400'
                        }`}
                      >
                        {setlist.name}
                      </h3>

                      <SetlistRowMetaLine
                        segments={rowMetaSegments}
                        canManageSetlists={canManageSetlists}
                        directorUid={setlist.directorUid}
                        directorName={setlist.directorName}
                        users={allUsers}
                        availabilitiesForDate={availabilitiesForDate}
                        onDirectorChange={(next) =>
                          void updateSetlist(setlist.id, {
                            directorUid: next.uid,
                            directorName: next.name
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {canManageSetlists && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMoreMenuSetlistId(null);
                            setConfirmDeleteId(null);
                            void handleQuickAddSeparator(setlist);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label="Ajouter un séparateur"
                          title="Ajouter un séparateur"
                          className="hidden sm:inline-flex h-8 px-2.5 rounded-md bg-slate-100 dark:bg-[#1C1C24] hover:bg-slate-200 dark:hover:bg-[#262632] border border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-200 text-xs font-semibold items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                        >
                          <SeparatorHorizontal className="w-3.5 h-3.5 shrink-0" />
                          <span>Séparateur</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMoreMenuSetlistId(null);
                            setConfirmDeleteId(null);
                            setAddSongsTargetId(setlist.id);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label="Ajouter des chants"
                          title="Ajouter des chants"
                          className="hidden sm:inline-flex h-8 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Chants</span>
                        </button>
                      </>
                    )}

                    {renderMoreActionsControl('hidden sm:block')}

                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                        isExpanded
                          ? 'rotate-180 text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-gray-500 group-hover/row:text-blue-500'
                      }`}
                    />
                  </div>
                </div>

                {/* Inline Accordion Drawer — Mobile Actions + Optional Notes/Secondary Events + Songs */}
                {isExpanded && (() => {
                  const trimmedNotes = setlist.notes?.trim() || '';
                  const secondaryAssignments = linkedAssignments.filter(
                    (ev) => ev.id !== primaryAssignment?.id
                  );
                  const hasDrawerMeta = Boolean(trimmedNotes) || secondaryAssignments.length > 0;

                  return (
                    <div className="border-t border-slate-200/70 dark:border-[#222226] px-3.5 sm:px-4 pt-2 pb-2 space-y-2">
                      {/* Mobile-only action bar inside expanded drawer */}
                      <div className="flex sm:hidden items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-[#1E1E24]">
                        {canManageSetlists && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMoreMenuSetlistId(null);
                                setConfirmDeleteId(null);
                                setAddSongsTargetId(setlist.id);
                              }}
                              aria-label="Ajouter des chants"
                              title="Ajouter des chants"
                              className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>Chants</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setOpenMoreMenuSetlistId(null);
                                setConfirmDeleteId(null);
                                void handleQuickAddSeparator(setlist);
                              }}
                              aria-label="Ajouter un séparateur"
                              title="Ajouter un séparateur"
                              className="h-9 px-2.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181D] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white text-xs font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                            >
                              <SeparatorHorizontal className="w-3.5 h-3.5 shrink-0" />
                              <span>Sép.</span>
                            </button>

                            {validSongCount > 0 && (validSongCount > 1 || reorderingSetlistId === setlist.id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMoreMenuSetlistId(null);
                                  setConfirmDeleteId(null);
                                  setReorderingSetlistId((prev) =>
                                    prev === setlist.id ? null : setlist.id
                                  );
                                }}
                                aria-pressed={reorderingSetlistId === setlist.id}
                                className={`h-9 px-3 rounded-lg border text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                                  reorderingSetlistId === setlist.id
                                    ? 'bg-blue-600/10 dark:bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold'
                                    : 'bg-[#F4F6F9] dark:bg-[#18181D] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white font-medium'
                                }`}
                              >
                                {reorderingSetlistId === setlist.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>Terminer</span>
                                  </>
                                ) : (
                                  <>
                                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                                    <span>Réorganiser</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}
                        {renderMoreActionsControl('ml-auto')}
                      </div>

                      {/* Optional Notes */}
                      {trimmedNotes && (
                        <SetlistNotesCallout notes={trimmedNotes} />
                      )}

                      {/* Optional Secondary Linked Events (only when >1 event, never duplicating primaryAssignment) */}
                      {secondaryAssignments.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-100 dark:border-[#1E1E24] space-y-1">
                          {secondaryAssignments.map((ev) => {
                            const isRepetition = normalizePlanningEventType(ev.eventType) === 'repetition';
                            return (
                              <div
                                key={ev.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-600 dark:text-gray-400 tabular-nums">
                                  <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  <span className="font-medium text-slate-800 dark:text-gray-200 truncate">
                                    {ev.title}
                                  </span>
                                  {isRepetition && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>Répétition</span>
                                    </>
                                  )}
                                  {isValidIsoDate(ev.date) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{formatPlanningDateFr(ev.date)}</span>
                                    </>
                                  )}
                                  {(ev.serviceTime || ev.callTime) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{ev.serviceTime || ev.callTime}</span>
                                    </>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenInPlanning(ev.id)}
                                    className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg sm:rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                                  >
                                    <span>Planning</span>
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>
                                  {canManageSetlists && !isRepetition && (
                                    <button
                                      type="button"
                                      onClick={() => void unlinkSetlistFromAssignment(setlist.id, ev.id)}
                                      title="Délier la setlist de cet événement (la setlist reste conservée)"
                                      className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg sm:rounded-md bg-white dark:bg-[#18181D] border border-slate-300 dark:border-[#2E2E38] text-[11px] font-medium text-slate-700 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-800/60 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60"
                                    >
                                      <Link2Off className="w-3 h-3" />
                                      <span>Délier</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* 3. Songs List (flat, airy, no duplicate Direction/Notes) */}
                      <div className={hasDrawerMeta ? 'pt-1 border-t border-slate-100 dark:border-[#1E1E24]' : ''}>
                        <SetlistSongsPanel
                          setlist={setlist}
                          onLaunchLive={handleLaunchLive}
                          hideLaunchLive
                          hideHeaderMeta
                          hideSongSearch
                          mobileReorderMode={reorderingSetlistId === setlist.id}
                          onMobileReorderModeChange={(next) =>
                            setReorderingSetlistId((prev) =>
                              next ? setlist.id : prev === setlist.id ? null : prev
                            )
                          }
                          onOpenAddSongs={
                            canManageSetlists
                              ? (targetSt) => setAddSongsTargetId(targetSt.id)
                              : undefined
                          }
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== QUICK CREATE SETLIST MODAL ==================== */}
      <AnimatePresence>
        {isQuickCreateOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label="Nouvelle setlist rapide"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsQuickCreateOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222226] rounded-xl w-full max-w-md shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#222226] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Nouvelle setlist rapide
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    Créez une liste de chants libre sans passer par le planning
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQuickCreateOpen(false)}
                  aria-label="Fermer"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitQuickCreate} className="p-5 sm:p-6 space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-setlist-name"
                    className="block text-xs font-semibold text-slate-800 dark:text-gray-200"
                  >
                    Nom de la setlist <span className="text-blue-600 dark:text-blue-400">*</span>
                  </label>
                  <input
                    id="quick-setlist-name"
                    type="text"
                    required
                    autoFocus
                    maxLength={200}
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Ex : Louange Douce, Soirée de prière..."
                    className="w-full min-h-[42px] sm:min-h-[40px] bg-slate-50 dark:bg-[#17171B] border border-slate-300/90 dark:border-[#2C2C34] hover:border-slate-400 dark:hover:border-[#3A3A44] rounded-xl px-3.5 py-2.5 text-sm sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 transition-colors focus:outline-none focus:bg-white dark:focus:bg-[#191920] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-800 dark:text-gray-200">
                      Date indicative
                    </label>
                    {quickDate && (
                      <button
                        type="button"
                        onClick={() => setQuickDate('')}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222A] transition-colors cursor-pointer"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                  <DarkDateInput
                    value={quickDate}
                    onChange={setQuickDate}
                    placeholder="Aucune date"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-setlist-notes"
                    className="block text-xs font-semibold text-slate-800 dark:text-gray-200"
                  >
                    Notes
                  </label>
                  <textarea
                    id="quick-setlist-notes"
                    rows={3}
                    maxLength={5000}
                    value={quickNotes}
                    onChange={(e) => setQuickNotes(e.target.value)}
                    placeholder="Thème, enchaînements, remarques..."
                    className="w-full bg-slate-50 dark:bg-[#17171B] border border-slate-300/90 dark:border-[#2C2C34] hover:border-slate-400 dark:hover:border-[#3A3A44] rounded-xl px-3.5 py-2.5 text-sm sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 leading-relaxed transition-colors focus:outline-none focus:bg-white dark:focus:bg-[#191920] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-none"
                  />
                </div>

                <label
                  htmlFor="quick-setlist-open-songs"
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none focus-within:ring-2 focus-within:ring-blue-500/30 ${
                    quickOpenSongsAfter
                      ? 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-500/40 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-[#17171B] border-slate-200/90 dark:border-[#2A2A32] hover:border-slate-300 dark:hover:border-[#383842] text-slate-700 dark:text-gray-300'
                  }`}
                >
                  <input
                    id="quick-setlist-open-songs"
                    type="checkbox"
                    checked={quickOpenSongsAfter}
                    onChange={(e) => setQuickOpenSongsAfter(e.target.checked)}
                    className="sr-only"
                  />
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        quickOpenSongsAfter
                          ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                          : 'bg-slate-200/70 dark:bg-[#23232B] text-slate-500 dark:text-gray-400'
                      }`}
                    >
                      <ListMusic className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-medium leading-snug">
                      Ouvrir la sélection des chants juste après
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative w-9 h-5 rounded-full shrink-0 transition-colors duration-150 ${
                      quickOpenSongsAfter ? 'bg-blue-600' : 'bg-slate-300 dark:bg-[#34343E]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                        quickOpenSongsAfter ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200/80 dark:border-[#222226]">
                  <button
                    type="button"
                    onClick={() => setIsQuickCreateOpen(false)}
                    className="min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1C1C20] hover:bg-slate-200/80 dark:hover:bg-[#25252B] border border-slate-200 dark:border-[#2E2E36] text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer shrink-0"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!quickName.trim() || isCreatingSetlist}
                    className="min-h-[42px] sm:min-h-[38px] flex-1 sm:flex-initial px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white text-xs font-semibold shadow-sm shadow-blue-600/20 inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{isCreatingSetlist ? 'Création...' : 'Créer la setlist'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== EDIT SETLIST INFO MODAL ==================== */}
      <AnimatePresence>
        {editingSetlist && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label="Modifier la setlist"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setEditingSetlist(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222226] rounded-xl w-full max-w-md shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#222226] flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Modifier la setlist
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingSetlist(null)}
                  aria-label="Fermer"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditInfo} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                    Nom *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300">
                      Date
                    </label>
                    {editDate && (
                      <button
                        type="button"
                        onClick={() => setEditDate('')}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                  <DarkDateInput value={editDate} onChange={setEditDate} placeholder="Aucune date" />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-[#222226]">
                  <button
                    type="button"
                    onClick={() => setEditingSetlist(null)}
                    className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!editName.trim()}
                    className="min-h-[38px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== LINK TO EXISTING EVENT MODAL ==================== */}
      <AnimatePresence>
        {linkModalSetlist && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label={`Lier ${linkModalSetlist.name} à un événement`}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLinkModalSetlist(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222226] rounded-xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#222226] flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Lier « {linkModalSetlist.name} » à un événement
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    Choisissez un événement du planning existant ou créez-en un nouveau
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkModalSetlist(null)}
                  aria-label="Fermer"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 border-b border-slate-200/80 dark:border-[#222226] space-y-2.5 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={linkEventSearch}
                    onChange={(e) => setLinkEventSearch(e.target.value)}
                    placeholder="Rechercher un événement par titre, date ou lieu..."
                    className="w-full bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-200 dark:border-[#242429] rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 divide-y divide-slate-200/70 dark:divide-[#202026]">
                {louangeAssignmentsForLink.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      Aucun événement disponible dans le planning.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const target = linkModalSetlist;
                        setLinkModalSetlist(null);
                        handleOpenCreateEventModal(target);
                      }}
                      className="min-h-[38px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Créer un événement</span>
                    </button>
                  </div>
                ) : (
                  louangeAssignmentsForLink.map((ev) => {
                    const isSame = ev.setlistId === linkModalSetlist.id;
                    const hasOther = Boolean(ev.setlistId && ev.setlistId !== linkModalSetlist.id);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        disabled={isSame || isLinkingEvent}
                        onClick={() => void handleLinkToExistingEvent(ev)}
                        className="w-full text-left px-3 py-3 hover:bg-slate-50 dark:hover:bg-[#17171C] disabled:opacity-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {ev.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                            {isValidIsoDate(ev.date) && <span>{formatPlanningDateFr(ev.date)}</span>}
                            {(ev.serviceTime || ev.callTime) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{ev.serviceTime || ev.callTime}</span>
                              </>
                            )}
                            {ev.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{ev.location}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>
                              {isSame
                                ? 'Déjà liée'
                                : hasOther
                                  ? `Remplacera « ${ev.setlistName || 'autre setlist'} »`
                                  : 'Sans setlist'}
                            </span>
                          </div>
                        </div>

                        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0 whitespace-nowrap">
                          {isSame ? 'Liée' : 'Sélectionner'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-200/80 dark:border-[#222226] flex items-center justify-between gap-3 shrink-0 bg-[#F8FAFC] dark:bg-[#151519]">
                <button
                  type="button"
                  onClick={() => {
                    const target = linkModalSetlist;
                    setLinkModalSetlist(null);
                    handleOpenCreateEventModal(target);
                  }}
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-xl sm:rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 inline-flex items-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Nouvel événement</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLinkModalSetlist(null)}
                  className="min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl sm:rounded-lg bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#262630] border border-slate-300 dark:border-[#2E2E38] text-xs font-semibold text-slate-700 dark:text-gray-200 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== CREATE EVENT FROM SETLIST MODAL ==================== */}
      <AnimatePresence>
        {createEventSetlist && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label={`Créer un événement depuis ${createEventSetlist.name}`}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setCreateEventSetlist(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222226] rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#222226] flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Créer un événement depuis « {createEventSetlist.name} »
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    La setlist sera automatiquement associée à ce nouvel événement du planning
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateEventSetlist(null)}
                  aria-label="Fermer"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateEventSubmit} className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                      Titre de l’événement *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                        Type d’événement
                      </label>
                      <PlanningEventTypeSelector
                        value={eventCategory}
                        eventTypes={planningEventTypesConfig.eventTypes}
                        onChange={setEventCategory}
                        onQuickCreateType={isSuperAdmin ? handleQuickCreateEventType : undefined}
                        isSuperAdmin={isSuperAdmin}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                        Date *
                      </label>
                      <DarkDateInput value={eventDate} onChange={setEventDate} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                        Heure de balance
                      </label>
                      <PlanningTimeSelect
                        value={eventCallTime}
                        onChange={setEventCallTime}
                        ariaLabel="Heure de balance"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                        Heure du service
                      </label>
                      <PlanningTimeSelect
                        value={eventServiceTime}
                        onChange={setEventServiceTime}
                        ariaLabel="Heure du service"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                      Lieu
                    </label>
                    <PlanningLocationSelector
                      locationName={eventLocation}
                      locationAddress={eventLocationAddress}
                      locations={planningLocations}
                      onChange={(next) => {
                        setEventLocation(next.name);
                        setEventLocationAddress(next.address);
                        if (next.location) {
                          if (next.location.defaultCallTime) setEventCallTime(next.location.defaultCallTime);
                          if (next.location.defaultServiceTime) setEventServiceTime(next.location.defaultServiceTime);
                        }
                      }}
                    />
                  </div>

                  {planningTeams.length > 0 && (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300">
                        Équipes assignées
                      </label>
                      <PlanningTeamsMultiSelect
                        selectedIds={eventTeamIds}
                        teams={planningTeams}
                        emptyLabel="Aucune équipe"
                        ariaLabel="Équipes assignées"
                        onChange={(nextIds) => {
                          setEventTeamIds(nextIds);
                          if (nextIds.length > 0 && !eventLocation) {
                            const firstTeam = planningTeams.find((t) => t.id === nextIds[0]);
                            if (firstTeam?.defaultLocation) {
                              const rehDef = resolveLocationRehearsalDefaults(
                                firstTeam.defaultLocation,
                                firstTeam.defaultLocationAddress || '',
                                planningLocations
                              );
                              setEventLocation(firstTeam.defaultLocation);
                              setEventLocationAddress(
                                firstTeam.defaultLocationAddress || rehDef.locationAddress || ''
                              );
                            }
                          }
                        }}
                      />
                      {eventTeamIds.length > 0 && (
                        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-400 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={eventIncludeTeamSlots}
                            onChange={(e) => setEventIncludeTeamSlots(e.target.checked)}
                            className="rounded border-slate-300 dark:border-[#444] text-blue-600 focus:ring-blue-500"
                          />
                          <span>Pré-remplir les postes avec les membres des équipes choisies</span>
                        </label>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1.5">
                      Notes d’événement
                    </label>
                    <textarea
                      rows={2}
                      maxLength={5000}
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-200/80 dark:border-[#222226] flex items-center justify-end gap-2 shrink-0 bg-[#F8FAFC] dark:bg-[#151519]">
                  <button
                    type="button"
                    onClick={() => setCreateEventSetlist(null)}
                    className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={!isValidIsoDate(eventDate) || isCreatingEvent}
                    className="min-h-[38px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isCreatingEvent ? 'Création...' : 'Créer l’événement'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== ADD SONGS MODAL ==================== */}
      {addSongsTargetSetlist && (
        <SetlistAddSongsModal
          isOpen={Boolean(addSongsTargetSetlist)}
          onClose={() => setAddSongsTargetId(null)}
          setlist={addSongsTargetSetlist}
          songs={songs}
          onToggleSong={handleToggleSongInModal}
          onAddMultipleSongs={handleAddMultipleInModal}
          onRemoveMultipleSongs={handleRemoveMultipleInModal}
        />
      )}

      {/* ==================== PDF / SHARE MODAL ==================== */}
      {pdfModalSetlist && (
        <SetlistPdfModal
          setlist={pdfModalSetlist}
          songs={songs}
          onClose={() => setPdfModalSetlist(null)}
        />
      )}

      {/* ==================== LIVE PLAYER ==================== */}
      {isLiveSetlistOpen && selectedSetlist && (
        <LiveSetlistPlayer onClose={() => setIsLiveSetlistOpen(false)} />
      )}
    </div>
  );
};
