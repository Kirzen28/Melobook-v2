import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  GripVertical,
  ListMusic,
  MoreVertical,
  Music2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  SeparatorHorizontal,
  StickyNote,
  Trash2,
  UserRound,
  X
} from 'lucide-react';
import { NotationSystem, Setlist, SetlistSeparator, Song } from '../types';
import { useApp } from '../context/AppContext';
import {
  resolveSongDurationInfo,
  stripParentheses,
  transposeChord
} from '../utils/chordUtils';
import {
  canUserManageSetlistMusic,
  getSetlistRowKeyState as computeSetlistRowKeyState
} from '../utils/personalMusicSettings';
import { buildSongLeadOverridePatch, resolveSetlistSongLead } from '../utils/planningUtils';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { KeySelectorKeypad, parseKey } from './KeySelectorKeypad';
import { PlanningLeadMemberSelect } from './PlanningLogisticsControls';
import {
  SETLIST_SEPARATOR_DURATION_MAX,
  SETLIST_SEPARATOR_LABEL_MAX,
  insertSeparatorInSetlist,
  isSetlistSeparatorId,
  normalizeSetlistSeparator,
  removeSeparatorFromSetlist,
  updateSeparatorInSetlist
} from '../utils/setlistUtils';
import { MediaPlayerActionButton } from './MediaPlayerActionButton';

interface SetlistSongsPanelProps {
  setlist: Setlist;
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  readOnly?: boolean;
  hideLaunchLive?: boolean;
  hideHeaderMeta?: boolean;
  hideSongSearch?: boolean;
  variant?: 'default' | 'deroule';
  mobileReorderMode?: boolean;
  onMobileReorderModeChange?: (next: boolean) => void;
}

export type SetlistEntry =
  | {
      kind: 'song';
      entryKey: string;
      id: string;
      rawIndex: number;
      songIndex: number;
      song: Song;
    }
  | {
      kind: 'separator';
      entryKey: string;
      id: string;
      rawIndex: number;
      separator: SetlistSeparator;
    };

export const SetlistNotesCallout: React.FC<{ notes: string; className?: string }> = ({
  notes,
  className = ''
}) => (
  <div
    className={`rounded-lg border border-amber-200/90 dark:border-amber-500/25 bg-amber-50/90 dark:bg-amber-950/25 px-3 py-2.5 space-y-1 ${className}`}
  >
    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-900 dark:text-amber-300">
      <StickyNote className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden="true" />
      <span>Notes</span>
    </div>
    <p className="text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed whitespace-pre-line break-words">
      {notes}
    </p>
  </div>
);

export function buildSetlistEntries(
  setlist: Pick<Setlist, 'songIds' | 'separators'>,
  songsById: Map<string, Song>
): SetlistEntry[] {
  const counts = new Map<string, number>();
  const entries: SetlistEntry[] = [];
  let songIndex = 0;

  (setlist.songIds || []).forEach((id, rawIndex) => {
    if (isSetlistSeparatorId(id)) {
      const separator = normalizeSetlistSeparator(setlist.separators?.[id]);
      entries.push({
        kind: 'separator',
        entryKey: id,
        id,
        rawIndex,
        separator
      });
      return;
    }
    const song = songsById.get(id);
    if (!song) return;
    const occ = counts.get(song.id) ?? 0;
    counts.set(song.id, occ + 1);
    entries.push({
      kind: 'song',
      entryKey: `${song.id}::${occ}`,
      id: song.id,
      rawIndex,
      songIndex,
      song
    });
    songIndex += 1;
  });

  return entries;
}

export function hasSongOrderChanged(prevEntries: SetlistEntry[], nextEntries: SetlistEntry[]): boolean {
  if (prevEntries.length !== nextEntries.length) return true;
  return prevEntries.some((entry, idx) => entry.id !== nextEntries[idx]?.id);
}

export const canUserSelectSetlistLeads = canUserManageSetlistMusic;

export function getSetlistRowKeyState(params: {
  setlist: Pick<Setlist, 'id' | 'songOverrides'>;
  song: Pick<Song, 'id' | 'key'>;
  personalKeys: Record<string, string>;
  notation: NotationSystem;
}) {
  return computeSetlistRowKeyState({ ...params, formatKey: transposeChord });
}

export const SetlistSongsPanel: React.FC<SetlistSongsPanelProps> = ({
  setlist,
  onLaunchLive,
  onOpenAddSongs,
  readOnly = false,
  hideLaunchLive = false,
  hideHeaderMeta = false,
  hideSongSearch = false,
  variant = 'default',
  mobileReorderMode,
  onMobileReorderModeChange
}) => {
  const {
    songs,
    allUsers,
    planningAvailabilities,
    updateSetlist,
    updateSetlistSongOverride,
    canManageSetlists,
    canAccessStage,
    stageSettings,
    personalKeys,
    currentUser,
    isGuest
  } = useApp();

  const allowReorderAndRemove = canManageSetlists && !readOnly;
  const allowSelectLeads = canUserSelectSetlistLeads({
    isGuest,
    canManageSetlists,
    currentUserUid: currentUser?.uid,
    directorUid: setlist.directorUid,
    readOnly
  });
  const allowManageSetlistKeys = allowSelectLeads;

  const [editingKeyTarget, setEditingKeyTarget] = useState<{
    entryKey: string;
    songId: string;
    anchorEl: HTMLButtonElement;
  } | null>(null);
  const [keyPopoverStyle, setKeyPopoverStyle] = useState<React.CSSProperties>({});

  const [actionMenuTarget, setActionMenuTarget] = useState<
    | {
        kind: 'song';
        entryKey: string;
        songId: string;
        idx: number;
        rawIndex: number;
        anchorEl: HTMLButtonElement;
      }
    | {
        kind: 'separator';
        entryKey: string;
        sepId: string;
        anchorEl: HTMLButtonElement;
      }
    | null
  >(null);
  const [actionMenuStyle, setActionMenuStyle] = useState<React.CSSProperties>({});
  const [isDesktopActionMenu, setIsDesktopActionMenu] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 640
  );
  const [confirmRemoveSongId, setConfirmRemoveSongId] = useState<string | null>(null);
  const [editingSeparatorId, setEditingSeparatorId] = useState<string | null>(null);
  const [sepLabelDraft, setSepLabelDraft] = useState('');
  const [sepDurationDraft, setSepDurationDraft] = useState('');
  const [confirmRemoveSepId, setConfirmRemoveSepId] = useState<string | null>(null);

  const computeFixedPopoverPos = (btn: HTMLButtonElement, maxWidth: number, estimatedHeight: number) => {
    const rect = btn.getBoundingClientRect();
    const width = Math.min(maxWidth, window.innerWidth - 24);
    let left = rect.right - width;
    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - 12 - width;
    }
    if (left < 12) left = 12;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top =
      spaceBelow >= estimatedHeight || rect.top < estimatedHeight
        ? Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 6)
        : Math.max(12, rect.top - estimatedHeight - 6);
    return {
      top: `${Math.max(12, top)}px`,
      left: `${left}px`,
      width: `${width}px`,
    };
  };

  useEffect(() => {
    if (!editingKeyTarget) return;
    const update = () => setKeyPopoverStyle(computeFixedPopoverPos(editingKeyTarget.anchorEl, 325, 255));
    update();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setEditingKeyTarget(null);
      }
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [editingKeyTarget]);

  useEffect(() => {
    if (!actionMenuTarget) return;
    const update = () => {
      setIsDesktopActionMenu(window.innerWidth >= 640);
      setActionMenuStyle(
        computeFixedPopoverPos(
          actionMenuTarget.anchorEl,
          actionMenuTarget.kind === 'separator' ? 240 : 288,
          actionMenuTarget.kind === 'separator' ? 190 : 320
        )
      );
    };
    update();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setActionMenuTarget(null);
        setConfirmRemoveSongId(null);
        setConfirmRemoveSepId(null);
      }
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [actionMenuTarget]);

  const [songQuery, setSongQuery] = useState('');
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [internalMobileReorderMode, setInternalMobileReorderMode] = useState(false);
  const isDraggingRef = useRef(false);

  const isControlledMobileReorder = mobileReorderMode !== undefined;
  const isMobileReorderActive = allowReorderAndRemove && (isControlledMobileReorder ? Boolean(mobileReorderMode) : internalMobileReorderMode);

  const setMobileReorderActive = (next: boolean) => {
    if (!isControlledMobileReorder) {
      setInternalMobileReorderMode(next);
    }
    onMobileReorderModeChange?.(next);
  };

  useEffect(() => {
    setSongQuery('');
    setDraggingKey(null);
    setEditingKeyTarget(null);
    setActionMenuTarget(null);
    setConfirmRemoveSongId(null);
    setEditingSeparatorId(null);
    setConfirmRemoveSepId(null);
    setInternalMobileReorderMode(false);
    isDraggingRef.current = false;
  }, [setlist.id]);

  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);

  const availabilitiesForDate = useMemo(
    () => (setlist.date ? planningAvailabilities.filter(a => a.date === setlist.date) : []),
    [planningAvailabilities, setlist.date]
  );

  const resolvedEntries = useMemo(
    () => buildSetlistEntries(setlist, songsById),
    [setlist, songsById]
  );

  const resolvedSongs = useMemo(
    () => resolvedEntries.filter((e): e is Extract<SetlistEntry, { kind: 'song' }> => e.kind === 'song').map(e => e.song),
    [resolvedEntries]
  );

  const [orderedEntries, setOrderedEntries] = useState<SetlistEntry[]>(resolvedEntries);
  const latestEntriesRef = useRef<SetlistEntry[]>(orderedEntries);

  useEffect(() => {
    if (isDraggingRef.current) return;
    latestEntriesRef.current = resolvedEntries;
    setOrderedEntries(resolvedEntries);
  }, [resolvedEntries]);

  const isFiltering = songQuery.trim().length > 0;
  const onMobileReorderModeChangeRef = useRef(onMobileReorderModeChange);
  onMobileReorderModeChangeRef.current = onMobileReorderModeChange;

  useEffect(() => {
    if (isFiltering || resolvedEntries.length === 0) {
      setInternalMobileReorderMode(false);
      if (mobileReorderMode) {
        onMobileReorderModeChangeRef.current?.(false);
      }
    }
  }, [isFiltering, resolvedEntries.length, mobileReorderMode]);

  const filteredEntries = useMemo(() => {
    const q = songQuery.trim();
    if (!q) return orderedEntries;
    return orderedEntries.filter((entry) => {
      if (entry.kind === 'separator') {
        return (
          includesIgnoreAccents(entry.separator.label, q) ||
          includesIgnoreAccents(entry.separator.duration || '', q)
        );
      }
      const cleanTitle = stripParentheses(entry.song.title) || entry.song.title;
      return (
        includesIgnoreAccents(cleanTitle, q) ||
        includesIgnoreAccents(entry.song.title, q) ||
        includesIgnoreAccents(entry.song.artist || '', q)
      );
    });
  }, [orderedEntries, songQuery]);

  const handleReorder = (nextEntries: SetlistEntry[]) => {
    latestEntriesRef.current = nextEntries;
    setOrderedEntries(nextEntries);
  };

  const handleDragStart = (entryKey: string) => {
    isDraggingRef.current = true;
    setDraggingKey(entryKey);
  };

  const handleDragEnd = async () => {
    isDraggingRef.current = false;
    setDraggingKey(null);
    const finalEntries = latestEntriesRef.current;
    if (!hasSongOrderChanged(resolvedEntries, finalEntries)) return;
    await updateSetlist(setlist.id, { songIds: finalEntries.map(e => e.id) });
  };

  const handleRemoveSong = async (songId: string) => {
    const nextIds = (setlist.songIds || []).filter(id => id !== songId && (isSetlistSeparatorId(id) || songsById.has(id)));
    await updateSetlist(setlist.id, { songIds: nextIds });
  };

  const handleInsertSeparator = async (afterIndex?: number) => {
    const { songIds, separators, createdId } = insertSeparatorInSetlist(setlist, {
      label: 'Nouveau séparateur',
      afterIndex
    });
    setConfirmRemoveSepId(null);
    setEditingSeparatorId(createdId);
    setSepLabelDraft('Nouveau séparateur');
    setSepDurationDraft('');
    await updateSetlist(setlist.id, { songIds, separators });
  };

  const handleStartEditSeparator = (sepId: string, sep: SetlistSeparator) => {
    setConfirmRemoveSepId(null);
    setEditingKeyTarget(null);
    setActionMenuTarget(null);
    setEditingSeparatorId(sepId);
    setSepLabelDraft(sep.label);
    setSepDurationDraft(sep.duration || '');
  };

  const handleSaveSeparator = async (sepId: string) => {
    const separators = updateSeparatorInSetlist(setlist, sepId, {
      label: sepLabelDraft,
      duration: sepDurationDraft
    });
    setEditingSeparatorId(null);
    await updateSetlist(setlist.id, { separators });
  };

  const handleDeleteSeparator = async (sepId: string) => {
    const { songIds, separators } = removeSeparatorFromSetlist(setlist, sepId);
    if (editingSeparatorId === sepId) setEditingSeparatorId(null);
    setConfirmRemoveSepId(null);
    await updateSetlist(setlist.id, { songIds, separators });
  };

  const directorEmptyLabel = 'Aucune direction assignée';
  const hasDirector = Boolean(setlist.directorUid || setlist.directorName?.trim());
  const trimmedNotes = setlist.notes?.trim() || '';

  const isDeroule = variant === 'deroule';

  return (
    <>
      {/* Direction & Setlist Notes Rows */}
      {!hideHeaderMeta && (allowReorderAndRemove || hasDirector) && (
        <div
          className={
            isDeroule
              ? 'px-3.5 sm:px-4 py-2 bg-slate-50/80 dark:bg-[#141419] border-b border-slate-200/70 dark:border-[#22222B] flex items-center justify-between gap-3 flex-wrap'
              : 'px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap'
          }
        >
          <span className="text-xs font-medium text-slate-600 dark:text-gray-400 shrink-0">
            Direction
          </span>
          {allowReorderAndRemove ? (
            <div className="flex-1 min-w-[180px] max-w-[260px]">
              <PlanningLeadMemberSelect
                valueUid={setlist.directorUid}
                valueName={setlist.directorName}
                users={allUsers}
                availabilitiesForDate={availabilitiesForDate}
                emptyLabel={directorEmptyLabel}
                ariaLabel="Direction de la setlist"
                onChange={(next) =>
                  void updateSetlist(setlist.id, {
                    directorUid: next.uid,
                    directorName: next.name
                  })
                }
              />
            </div>
          ) : (
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {setlist.directorName?.trim() || 'Non définie'}
            </span>
          )}
        </div>
      )}

      {!hideHeaderMeta && trimmedNotes && (
        <div
          className={
            isDeroule
              ? 'px-3.5 sm:px-4 py-2.5 bg-white dark:bg-[#101014] border-b border-slate-200/70 dark:border-[#22222B]'
              : 'px-3.5 sm:px-4 py-2.5'
          }
        >
          <SetlistNotesCallout notes={trimmedNotes} />
        </div>
      )}

      {/* Optional standalone Live button when rendered outside the drawer summary card */}
      {!hideLaunchLive && resolvedSongs.length > 0 && canAccessStage && (
        <div className="p-3 sm:px-4">
          <button
            type="button"
            onClick={() => onLaunchLive(setlist, 0)}
            className="w-full min-h-[44px] sm:min-h-0 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Lancer le mode Live</span>
          </button>
        </div>
      )}

      {/* Tracklist Section */}
      {resolvedEntries.length === 0 ? (
        <div className={`${hideHeaderMeta ? 'py-6 px-3' : 'rounded-b-xl bg-white/70 dark:bg-[#121216]/60 py-8 px-4'} text-center space-y-2.5`}>
          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#22222A] flex items-center justify-center mx-auto">
            <ListMusic className="w-4 h-4 text-slate-400 dark:text-gray-500" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-gray-200">
              Aucun chant dans cette setlist
            </p>
            <p className="text-[11px] text-slate-500 dark:text-gray-400">
              Ajoutez des chants pour préparer le programme musical.
            </p>
          </div>
          {(onOpenAddSongs || allowReorderAndRemove) && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {onOpenAddSongs && (
                <button
                  type="button"
                  onClick={() => onOpenAddSongs(setlist)}
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl sm:rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter des chants</span>
                </button>
              )}
              {allowReorderAndRemove && (
                <button
                  type="button"
                  onClick={() => void handleInsertSeparator()}
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#32323E] text-slate-700 dark:text-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  <SeparatorHorizontal className="w-3.5 h-3.5" />
                  <span>Ajouter un séparateur</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Quick filter input when setlist has 5+ songs */}
          {!hideSongSearch && resolvedSongs.length >= 5 && (
            <div
              className={
                hideHeaderMeta
                  ? 'py-2'
                  : isDeroule
                    ? 'px-3.5 sm:px-4 py-2 border-b border-slate-100 dark:border-[#1E1E26]'
                    : 'px-3.5 sm:px-4 py-2.5'
              }
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  placeholder="Rechercher un chant ou artiste dans la setlist…"
                  aria-label="Rechercher dans la setlist"
                  className={`w-full h-11 sm:h-auto bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E38] rounded-xl sm:rounded-lg pl-8 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-gray-500 focus:outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    isFiltering ? 'pr-20 sm:pr-16' : 'pr-3'
                  }`}
                />
                {isFiltering && (
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-gray-400">
                      {filteredEntries.length}/{resolvedEntries.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSongQuery('')}
                      aria-label="Effacer la recherche"
                      className="w-8 h-8 sm:w-6 sm:h-6 rounded-lg sm:rounded-md bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222C] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Uncontrolled mobile Reorder toggle (e.g. Planning déroule drawer) */}
          {!isControlledMobileReorder && allowReorderAndRemove && !isFiltering && resolvedEntries.length > 0 && (resolvedEntries.length > 1 || isMobileReorderActive) && (
            <div className="flex sm:hidden items-center justify-end px-3.5 py-1.5 border-b border-slate-100 dark:border-[#1C1C23]">
              <button
                type="button"
                onClick={() => {
                  setMobileReorderActive(!isMobileReorderActive);
                }}
                className={`h-11 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  isMobileReorderActive
                    ? 'bg-blue-600/10 dark:bg-blue-500/15 border-blue-500/50 text-blue-700 dark:text-blue-300'
                    : 'bg-white dark:bg-[#191921] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C]'
                }`}
              >
                {isMobileReorderActive ? (
                  <>
                    <Check className="w-3 h-3 shrink-0" />
                    <span>Terminer</span>
                  </>
                ) : (
                  <>
                    <ArrowUpDown className="w-3 h-3 shrink-0" />
                    <span>Réorganiser</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Subtle desktop column header for fast vertical scanning */}
          {filteredEntries.length > 0 && (
            <div
              aria-hidden="true"
              className={`hidden sm:flex items-center gap-2 text-[11px] font-medium text-slate-400 dark:text-gray-500 border-b border-slate-100 dark:border-[#1E1E24] pb-1.5 pt-1 ${
                hideHeaderMeta
                  ? '-mx-2.5 sm:-mx-3 px-3'
                  : isDeroule
                    ? 'bg-white dark:bg-[#101014] pl-5 pr-3 pt-2'
                    : 'bg-white dark:bg-[#16161B] px-3 pt-2'
              }`}
            >
              {allowReorderAndRemove && !isFiltering && <span className="w-6 shrink-0" />}
              <span className={`${isDeroule ? 'w-5' : 'w-6'} shrink-0 text-right`}>#</span>
              <span className="flex-1 min-w-0">Chant</span>
              <span className="w-16 shrink-0 text-center">Ton.</span>
              <span className="w-12 shrink-0 text-right">BPM</span>
              <span className="w-14 shrink-0 text-right">Durée</span>
              <span className="w-16 shrink-0" />
            </div>
          )}

          {/* Songs Container */}
          {filteredEntries.length === 0 ? (
            <div className="rounded-b-xl bg-white dark:bg-[#16161B] py-6 px-4 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Aucun chant ne correspond à « {songQuery.trim()} ».
              </p>
              <button
                type="button"
                onClick={() => setSongQuery('')}
                className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl sm:rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer"
              >
                Afficher tous les chants
              </button>
            </div>
          ) : allowReorderAndRemove && !isFiltering ? (
            <Reorder.Group
              axis="y"
              as="div"
              values={orderedEntries}
              onReorder={handleReorder}
              className={`${
                hideHeaderMeta
                  ? 'divide-y divide-slate-100 dark:divide-[#1E1E24] -mx-2.5 sm:-mx-3'
                  : isDeroule
                    ? 'rounded-b-xl bg-white dark:bg-[#101014] divide-y divide-slate-100 dark:divide-[#1C1C23] py-1'
                    : 'rounded-b-xl bg-white dark:bg-[#16161B] divide-y divide-slate-100 dark:divide-[#22222A]'
              } ${
                draggingKey ? 'overflow-visible' : 'overflow-hidden'
              }`}
            >
              {orderedEntries.map((entry) => (
                <SortableSetlistRow
                  key={entry.entryKey}
                  entry={entry}
                  entryKey={entry.entryKey}
                  idx={entry.kind === 'song' ? entry.songIndex : -1}
                  totalCount={orderedEntries.length}
                  setlist={setlist}
                  notation={stageSettings.notation}
                  personalKeys={personalKeys}
                  allowReorderAndRemove={allowReorderAndRemove}
                  allowManageSetlistKeys={allowManageSetlistKeys}
                  isFiltering={isFiltering}
                  isDragging={draggingKey === entry.entryKey}
                  isMobileReorderActive={isMobileReorderActive}
                  isActionMenuOpen={actionMenuTarget?.entryKey === entry.entryKey}
                  isEditingSeparator={entry.kind === 'separator' && editingSeparatorId === entry.id}
                  sepLabelDraft={sepLabelDraft}
                  sepDurationDraft={sepDurationDraft}
                  onSepLabelDraftChange={setSepLabelDraft}
                  onSepDurationDraftChange={setSepDurationDraft}
                  onSaveSeparator={handleSaveSeparator}
                  onCancelEditSeparator={() => setEditingSeparatorId(null)}
                  onDeleteSeparator={handleDeleteSeparator}
                  variant={variant}
                  onLaunchLive={onLaunchLive}
                  onOpenKeyEditor={(eKey, sId, anchorEl) => {
                    setActionMenuTarget(null);
                    setConfirmRemoveSongId(null);
                    setConfirmRemoveSepId(null);
                    setEditingKeyTarget((prev) =>
                      prev?.entryKey === eKey ? null : { entryKey: eKey, songId: sId, anchorEl }
                    );
                  }}
                  onOpenActionMenu={(eKey, sId, rowIdx, anchorEl) => {
                    setEditingKeyTarget(null);
                    setConfirmRemoveSongId(null);
                    setConfirmRemoveSepId(null);
                    setActionMenuTarget((prev) =>
                      prev?.entryKey === eKey
                        ? null
                        : { kind: 'song', entryKey: eKey, songId: sId, idx: rowIdx, rawIndex: entry.rawIndex, anchorEl }
                    );
                  }}
                  onOpenSeparatorMenu={(eKey, sepId, anchorEl) => {
                    setEditingKeyTarget(null);
                    setConfirmRemoveSongId(null);
                    setConfirmRemoveSepId(null);
                    setActionMenuTarget((prev) =>
                      prev?.entryKey === eKey ? null : { kind: 'separator', entryKey: eKey, sepId, anchorEl }
                    );
                  }}
                  onDragStart={() => handleDragStart(entry.entryKey)}
                  onDragEnd={() => void handleDragEnd()}
                />
              ))}
            </Reorder.Group>
          ) : (
            <div
              className={`${
                hideHeaderMeta
                  ? 'divide-y divide-slate-100 dark:divide-[#1E1E24] -mx-2.5 sm:-mx-3'
                  : isDeroule
                    ? 'rounded-b-xl bg-white dark:bg-[#101014] divide-y divide-slate-100 dark:divide-[#1C1C23] py-1'
                    : 'rounded-b-xl bg-white dark:bg-[#16161B] divide-y divide-slate-100 dark:divide-[#22222A]'
              } overflow-hidden`}
            >
              {filteredEntries.map((entry) => (
                <div
                  key={entry.entryKey}
                  className="transition-colors"
                >
                  {entry.kind === 'separator' ? (
                    <SetlistSeparatorRowContent
                      sepId={entry.id}
                      separator={entry.separator}
                      totalCount={resolvedEntries.length}
                      allowReorderAndRemove={allowReorderAndRemove}
                      isFiltering={isFiltering}
                      isMobileReorderActive={isMobileReorderActive}
                      isEditing={editingSeparatorId === entry.id}
                      isActionMenuOpen={actionMenuTarget?.entryKey === entry.entryKey}
                      labelDraft={sepLabelDraft}
                      durationDraft={sepDurationDraft}
                      onLabelDraftChange={setSepLabelDraft}
                      onDurationDraftChange={setSepDurationDraft}
                      onSave={handleSaveSeparator}
                      onCancelEdit={() => setEditingSeparatorId(null)}
                      onDelete={handleDeleteSeparator}
                      onOpenActionMenu={(anchorEl) => {
                        setEditingKeyTarget(null);
                        setConfirmRemoveSongId(null);
                        setConfirmRemoveSepId(null);
                        setActionMenuTarget((prev) =>
                          prev?.entryKey === entry.entryKey
                            ? null
                            : { kind: 'separator', entryKey: entry.entryKey, sepId: entry.id, anchorEl }
                        );
                      }}
                      variant={variant}
                    />
                  ) : (
                    <SetlistRowContent
                      song={entry.song}
                      entryKey={entry.entryKey}
                      idx={entry.songIndex}
                      totalCount={resolvedSongs.length}
                      setlist={setlist}
                      notation={stageSettings.notation}
                      personalKeys={personalKeys}
                      allowReorderAndRemove={allowReorderAndRemove}
                      allowManageSetlistKeys={allowManageSetlistKeys}
                      isFiltering={isFiltering}
                      isMobileReorderActive={isMobileReorderActive}
                      isActionMenuOpen={actionMenuTarget?.entryKey === entry.entryKey}
                      variant={variant}
                      onLaunchLive={onLaunchLive}
                      onOpenKeyEditor={(eKey, sId, anchorEl) => {
                        setActionMenuTarget(null);
                        setConfirmRemoveSongId(null);
                        setConfirmRemoveSepId(null);
                        setEditingKeyTarget((prev) =>
                          prev?.entryKey === eKey ? null : { entryKey: eKey, songId: sId, anchorEl }
                        );
                      }}
                      onOpenActionMenu={(eKey, sId, rowIdx, anchorEl) => {
                        setEditingKeyTarget(null);
                        setConfirmRemoveSongId(null);
                        setConfirmRemoveSepId(null);
                        setActionMenuTarget((prev) =>
                          prev?.entryKey === eKey
                            ? null
                            : { kind: 'song', entryKey: eKey, songId: sId, idx: rowIdx, rawIndex: entry.rawIndex, anchorEl }
                        );
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Contextual Action Menu (Bottom-sheet on mobile, popover on desktop) */}
          {actionMenuTarget && actionMenuTarget.kind === 'separator' && (() => {
            const sep = normalizeSetlistSeparator(setlist.separators?.[actionMenuTarget.sepId]);
            const isConfirmingDelete = confirmRemoveSepId === actionMenuTarget.sepId;
            const closeMenu = () => {
              setActionMenuTarget(null);
              setConfirmRemoveSepId(null);
            };
            return (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none"
                  onClick={closeMenu}
                />
                <div
                  role="dialog"
                  aria-label={`Actions pour le séparateur ${sep.label}`}
                  style={isDesktopActionMenu ? actionMenuStyle : undefined}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-50 inset-x-0 bottom-0 sm:inset-auto rounded-t-3xl sm:rounded-xl bg-white dark:bg-[#141418] border-t sm:border border-slate-200 dark:border-[#2A2A32] shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-1.5 overflow-hidden animate-in fade-in duration-150"
                >
                  <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-[#3A3A44] mx-auto mt-2.5 mb-1" />
                  <div className="px-4 sm:px-3 py-2.5 sm:py-2 border-b border-slate-100 dark:border-[#22222A] flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm sm:text-xs font-semibold text-slate-900 dark:text-white leading-snug truncate">
                        {sep.label}
                      </p>
                      {sep.duration && (
                        <p className="text-xs sm:text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums truncate">
                          {sep.duration} · indicative
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Fermer"
                      className="sm:hidden w-8 h-8 rounded-full bg-slate-100 dark:bg-[#22222C] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-2 sm:p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = actionMenuTarget.sepId;
                        closeMenu();
                        handleStartEditSeparator(targetId, sep);
                      }}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium text-slate-800 dark:text-gray-100 hover:bg-slate-100 dark:hover:bg-[#1F1F28] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                      <span>Modifier le séparateur</span>
                    </button>
                  </div>
                  <div className="p-2 sm:p-1.5 border-t border-slate-100 dark:border-[#22222A]">
                    <button
                      type="button"
                      onClick={() => {
                        if (isConfirmingDelete) {
                          const targetId = actionMenuTarget.sepId;
                          closeMenu();
                          void handleDeleteSeparator(targetId);
                        } else {
                          setConfirmRemoveSepId(actionMenuTarget.sepId);
                        }
                      }}
                      className={`w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isConfirmingDelete
                          ? 'bg-rose-600 text-white font-semibold'
                          : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                      }`}
                    >
                      {isConfirmingDelete ? (
                        <>
                          <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>Confirmer la suppression</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>Supprimer le séparateur</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </>
            );
          })()}

          {actionMenuTarget && actionMenuTarget.kind === 'song' && (() => {
            const targetSong = songsById.get(actionMenuTarget.songId);
            if (!targetSong) return null;
            const cleanTitle = stripParentheses(targetSong.title) || targetSong.title;
            const targetOverride = setlist.songOverrides?.[targetSong.id];
            const keyState = getSetlistRowKeyState({
              setlist,
              song: targetSong,
              personalKeys,
              notation: stageSettings.notation
            });
            const effectiveTempo = targetOverride?.tempo ?? targetSong.bpm ?? targetSong.tempo;
            const durationInfo = resolveSongDurationInfo(targetSong, targetOverride?.duration);
            const resolvedLead = resolveSetlistSongLead(setlist, targetSong.id);
            const leadEmptyLabel = setlist.directorName?.trim()
              ? `Identique au directeur (${setlist.directorName.trim()})`
              : 'Aucun lead';
            const metaSummary = [
              keyState.isPersonalKeyOverridden
                ? `${keyState.personalKeyDisplay} (perso)`
                : keyState.setlistKeyDisplay || null,
              effectiveTempo ? `${effectiveTempo} BPM` : null,
              !durationInfo.isDefault ? durationInfo.duration : null
            ].filter(Boolean);
            const closeMenu = () => {
              setActionMenuTarget(null);
              setConfirmRemoveSongId(null);
            };
            const hasManageSection = allowManageSetlistKeys || allowSelectLeads;
            const isConfirmingRemove = confirmRemoveSongId === targetSong.id;

            return (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none"
                  onClick={closeMenu}
                />
                <div
                  role="dialog"
                  aria-label={`Actions pour ${cleanTitle}`}
                  style={isDesktopActionMenu ? actionMenuStyle : undefined}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-50 inset-x-0 bottom-0 sm:inset-auto rounded-t-3xl sm:rounded-xl bg-white dark:bg-[#141418] border-t sm:border border-slate-200 dark:border-[#2A2A32] shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-1.5 overflow-hidden animate-in fade-in duration-150"
                >
                  {/* Mobile drag handle */}
                  <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-[#3A3A44] mx-auto mt-2.5 mb-1" />

                  {/* Song header */}
                  <div className="px-4 sm:px-3 py-2.5 sm:py-2 border-b border-slate-100 dark:border-[#22222A] flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm sm:text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {cleanTitle}
                      </p>
                      {(targetSong.artist || metaSummary.length > 0) && (
                        <p className="text-xs sm:text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums truncate">
                          {[targetSong.artist, ...metaSummary].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Fermer"
                      className="sm:hidden w-8 h-8 rounded-full bg-slate-100 dark:bg-[#22222C] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick playback actions */}
                  <div className="p-2 sm:p-1.5 space-y-0.5">
                    {canAccessStage && (
                      <button
                        type="button"
                        onClick={() => {
                          closeMenu();
                          onLaunchLive(setlist, actionMenuTarget.idx);
                        }}
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium text-slate-800 dark:text-gray-100 hover:bg-slate-100 dark:hover:bg-[#1F1F28] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 fill-current shrink-0" />
                        <span>Lancer en mode Live</span>
                      </button>
                    )}

                    <MediaPlayerActionButton
                      song={targetSong}
                      variant="menu"
                      onAction={closeMenu}
                      className="min-h-[44px] sm:min-h-0 rounded-lg text-sm sm:text-xs"
                    />
                  </div>

                  {/* Musical overrides (Key & Lead) */}
                  {hasManageSection && (
                    <div className="p-2 sm:p-1.5 border-t border-slate-100 dark:border-[#22222A] space-y-1.5">
                      {allowManageSetlistKeys && (
                        <button
                          type="button"
                          onClick={() => {
                            const { entryKey, songId, anchorEl } = actionMenuTarget;
                            closeMenu();
                            setEditingKeyTarget({ entryKey, songId, anchorEl });
                          }}
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium text-slate-800 dark:text-gray-100 hover:bg-slate-100 dark:hover:bg-[#1F1F28] flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Music2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span>Tonalité de la setlist</span>
                          </span>
                          <span className="font-mono font-semibold text-xs text-slate-600 dark:text-gray-300 shrink-0">
                            {keyState.setlistKeyDisplay || 'Définir'}
                          </span>
                        </button>
                      )}

                      {allowSelectLeads && (
                        <div className="px-3 py-1.5 space-y-1">
                          <label className="flex items-center gap-2 text-xs sm:text-[11px] font-medium text-slate-500 dark:text-gray-400">
                            <UserRound className="w-3.5 h-3.5 shrink-0" />
                            <span>Lead du chant</span>
                          </label>
                          <PlanningLeadMemberSelect
                            valueUid={resolvedLead.isInherited ? null : resolvedLead.uid}
                            valueName={resolvedLead.isInherited ? null : resolvedLead.name}
                            users={allUsers}
                            availabilitiesForDate={availabilitiesForDate}
                            emptyLabel={leadEmptyLabel}
                            allowEmpty={true}
                            ariaLabel={`Lead pour ${cleanTitle}`}
                            onChange={(next) =>
                              void updateSetlistSongOverride(
                                setlist.id,
                                targetSong.id,
                                buildSongLeadOverridePatch(setlist, next)
                              )
                            }
                            className="w-full min-h-[42px] sm:min-h-0 sm:h-8 rounded-lg px-2.5 border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#191921] text-xs font-medium text-slate-800 dark:text-gray-100 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Destructive action & separator insertion separated clearly at bottom */}
                  {allowReorderAndRemove && (
                    <div className="p-2 sm:p-1.5 border-t border-slate-100 dark:border-[#22222A] space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const insertAfter = actionMenuTarget.rawIndex;
                          closeMenu();
                          void handleInsertSeparator(insertAfter);
                        }}
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F28] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <SeparatorHorizontal className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                        <span>Insérer un séparateur dessous</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isConfirmingRemove) {
                            closeMenu();
                            void handleRemoveSong(targetSong.id);
                          } else {
                            setConfirmRemoveSongId(targetSong.id);
                          }
                        }}
                        className={`w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-left text-sm sm:text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isConfirmingRemove
                            ? 'bg-rose-600 text-white font-semibold'
                            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                        }`}
                      >
                        {isConfirmingRemove ? (
                          <>
                            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Confirmer le retrait</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Retirer de la setlist</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          {allowManageSetlistKeys && editingKeyTarget && (() => {
            const targetSong = songsById.get(editingKeyTarget.songId);
            if (!targetSong) return null;
            const targetOverride = setlist.songOverrides?.[targetSong.id];
            const currentSetlistRawKey = targetOverride?.key || targetSong.key || 'C';
            const catalogKeyDisplay = targetSong.key
              ? transposeChord(targetSong.key, 0, stageSettings.notation)
              : '';
            const modeLock = targetSong.key
              ? (parseKey(targetSong.key).isMinor ? 'minor' : 'major')
              : 'both';
            const hasOverrideDiff = Boolean(
              targetOverride?.key && targetSong.key && targetOverride.key !== targetSong.key
            );
            return (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setEditingKeyTarget(null)}
                />
                <div
                  style={keyPopoverStyle}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-50 w-[295px] sm:w-[325px] max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2E] rounded-xl shadow-2xl p-2.5 box-border"
                >
                  <KeySelectorKeypad
                    currentKey={currentSetlistRawKey}
                    onKeyChange={(newKey) =>
                      void updateSetlistSongOverride(setlist.id, targetSong.id, { key: newKey })
                    }
                    onClose={() => setEditingKeyTarget(null)}
                    modeLock={modeLock}
                    title="Tonalité setlist :"
                    className="!w-full !bg-transparent !border-0 !shadow-none !p-0 !rounded-none"
                  />
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
                    <p className="text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
                      Définit la tonalité pour tous et réinitialise les tonalités et capos perso.
                    </p>
                    {hasOverrideDiff && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateSetlistSongOverride(setlist.id, targetSong.id, { key: null })
                        }
                        className="w-full min-h-[44px] sm:min-h-0 py-2 sm:py-1.5 px-2.5 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-300 dark:border-[#32323A] text-slate-700 dark:text-gray-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>Rétablir la tonalité du chant ({catalogKeyDisplay})</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </>
      )}
    </>
  );
};

interface SetlistRowSharedProps {
  entryKey: string;
  idx: number;
  totalCount: number;
  setlist: Setlist;
  notation: NotationSystem;
  personalKeys: Record<string, string>;
  allowReorderAndRemove: boolean;
  allowManageSetlistKeys: boolean;
  isFiltering: boolean;
  isMobileReorderActive: boolean;
  isActionMenuOpen: boolean;
  variant?: 'default' | 'deroule';
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onOpenKeyEditor: (entryKey: string, songId: string, anchorEl: HTMLButtonElement) => void;
  onOpenActionMenu: (entryKey: string, songId: string, idx: number, anchorEl: HTMLButtonElement) => void;
}

interface SortableSetlistRowProps extends SetlistRowSharedProps {
  entry: SetlistEntry;
  isDragging: boolean;
  isEditingSeparator: boolean;
  sepLabelDraft: string;
  sepDurationDraft: string;
  onSepLabelDraftChange: (val: string) => void;
  onSepDurationDraftChange: (val: string) => void;
  onSaveSeparator: (sepId: string) => Promise<void>;
  onCancelEditSeparator: () => void;
  onDeleteSeparator: (sepId: string) => Promise<void>;
  onOpenSeparatorMenu: (entryKey: string, sepId: string, anchorEl: HTMLButtonElement) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const SortableSetlistRow: React.FC<SortableSetlistRowProps> = ({
  entry,
  isDragging,
  isEditingSeparator,
  sepLabelDraft,
  sepDurationDraft,
  onSepLabelDraftChange,
  onSepDurationDraftChange,
  onSaveSeparator,
  onCancelEditSeparator,
  onDeleteSeparator,
  onOpenSeparatorMenu,
  onDragStart,
  onDragEnd,
  ...rest
}) => {
  const dragControls = useDragControls();
  const canDrag = rest.allowReorderAndRemove && !rest.isFiltering && rest.totalCount > 1;
  const handlePointerDown = canDrag
    ? (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        dragControls.start(e);
      }
    : undefined;

  return (
    <Reorder.Item
      as="div"
      value={entry}
      dragListener={false}
      dragControls={dragControls}
      layout="position"
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={
        isDragging
          ? 'relative z-30 bg-white dark:bg-[#1C1C23] shadow-lg ring-1 ring-blue-500/40 rounded-lg'
          : 'transition-colors'
      }
    >
      {entry.kind === 'separator' ? (
        <SetlistSeparatorRowContent
          sepId={entry.id}
          separator={entry.separator}
          totalCount={rest.totalCount}
          allowReorderAndRemove={rest.allowReorderAndRemove}
          isFiltering={rest.isFiltering}
          isMobileReorderActive={rest.isMobileReorderActive}
          isEditing={isEditingSeparator}
          isActionMenuOpen={rest.isActionMenuOpen}
          labelDraft={sepLabelDraft}
          durationDraft={sepDurationDraft}
          onLabelDraftChange={onSepLabelDraftChange}
          onDurationDraftChange={onSepDurationDraftChange}
          onSave={onSaveSeparator}
          onCancelEdit={onCancelEditSeparator}
          onDelete={onDeleteSeparator}
          onOpenActionMenu={(anchorEl) => onOpenSeparatorMenu(entry.entryKey, entry.id, anchorEl)}
          variant={rest.variant}
          dragHandlePointerDown={handlePointerDown}
        />
      ) : (
        <SetlistRowContent
          song={entry.song}
          dragHandlePointerDown={handlePointerDown}
          {...rest}
        />
      )}
    </Reorder.Item>
  );
};

interface SetlistSeparatorRowContentProps {
  sepId: string;
  separator: SetlistSeparator;
  totalCount: number;
  allowReorderAndRemove: boolean;
  isFiltering: boolean;
  isMobileReorderActive: boolean;
  isEditing: boolean;
  isActionMenuOpen: boolean;
  labelDraft: string;
  durationDraft: string;
  onLabelDraftChange: (val: string) => void;
  onDurationDraftChange: (val: string) => void;
  onSave: (sepId: string) => Promise<void>;
  onCancelEdit: () => void;
  onDelete: (sepId: string) => Promise<void>;
  onOpenActionMenu: (anchorEl: HTMLButtonElement) => void;
  variant?: 'default' | 'deroule';
  dragHandlePointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
}

const SetlistSeparatorRowContent: React.FC<SetlistSeparatorRowContentProps> = ({
  sepId,
  separator,
  totalCount,
  allowReorderAndRemove,
  isFiltering,
  isMobileReorderActive,
  isEditing,
  isActionMenuOpen,
  labelDraft,
  durationDraft,
  onLabelDraftChange,
  onDurationDraftChange,
  onSave,
  onCancelEdit,
  onDelete,
  onOpenActionMenu,
  variant = 'default',
  dragHandlePointerDown
}) => {
  const isDeroule = variant === 'deroule';
  const canDrag = Boolean(dragHandlePointerDown) && !isFiltering && totalCount > 1;
  const labelInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      labelInputRef.current?.focus();
      labelInputRef.current?.select();
    }
  }, [isEditing]);

  if (isEditing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSave(sepId);
        }}
        className={`flex flex-wrap sm:flex-nowrap items-center gap-2 bg-slate-100/90 dark:bg-[#1C1C26] ${
          isDeroule ? 'pl-3 sm:pl-5 pr-2 sm:pr-3 py-2' : 'px-2.5 sm:px-3 py-2'
        }`}
      >
        <input
          ref={labelInputRef}
          type="text"
          value={labelDraft}
          maxLength={SETLIST_SEPARATOR_LABEL_MAX}
          onChange={(e) => onLabelDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancelEdit();
            }
          }}
          placeholder="Libellé du séparateur…"
          aria-label="Libellé du séparateur"
          className="flex-1 min-w-[140px] h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#111115] border border-slate-300 dark:border-[#343442] text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />
        <input
          type="text"
          value={durationDraft}
          maxLength={SETLIST_SEPARATOR_DURATION_MAX}
          onChange={(e) => onDurationDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancelEdit();
            }
          }}
          placeholder="Durée (opt.)"
          aria-label="Durée indicative du séparateur"
          className="w-28 h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#111115] border border-slate-300 dark:border-[#343442] text-xs font-mono tabular-nums text-slate-800 dark:text-gray-100 placeholder:text-slate-400 focus:outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="submit"
            title="Enregistrer le séparateur"
            aria-label="Enregistrer le séparateur"
            className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCancelEdit}
            title="Annuler"
            aria-label="Annuler la modification"
            className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg bg-white dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#23232C] border border-slate-300 dark:border-[#343442] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onDelete(sepId)}
            title="Supprimer le séparateur"
            aria-label="Supprimer le séparateur"
            className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg bg-white dark:bg-[#141418] hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-slate-300 dark:border-[#343442] text-rose-600 dark:text-rose-400 inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 bg-slate-100/75 dark:bg-[#1A1A22] group transition-colors ${
        isDeroule ? 'pl-3 sm:pl-5 pr-2 sm:pr-3 py-2' : 'px-2.5 sm:px-3 py-2'
      }`}
    >
      {allowReorderAndRemove && (
        <button
          type="button"
          disabled={!canDrag}
          onPointerDown={dragHandlePointerDown}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Réorganiser le séparateur « ${separator.label} »`}
          title="Glisser pour réorganiser"
          className={`${
            isMobileReorderActive ? 'inline-flex' : 'hidden sm:inline-flex'
          } items-center justify-center w-9 h-9 sm:w-6 sm:h-7 rounded-lg sm:rounded-md shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
            canDrag
              ? 'border border-slate-300 dark:border-[#2E2E38] sm:border-transparent bg-white dark:bg-[#141418] sm:bg-transparent text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#23232C] sm:opacity-50 sm:group-hover:opacity-100 cursor-grab active:cursor-grabbing touch-none'
              : 'text-slate-300 dark:text-gray-700 cursor-not-allowed sm:opacity-30'
          }`}
        >
          <GripVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      )}

      <div className="flex-1 min-w-0 flex items-center gap-2.5">
        <span className="h-px w-3 bg-slate-300 dark:bg-[#3A3A46] shrink-0" aria-hidden="true" />
        <span className="text-[11.5px] font-semibold text-slate-700 dark:text-gray-200 truncate">
          {separator.label}
        </span>
        <span className="h-px flex-1 bg-slate-300/80 dark:bg-[#30303C]" aria-hidden="true" />
        {separator.duration && (
          <span
            title="Durée indicative (non incluse dans le total)"
            className="text-[11px] font-mono tabular-nums font-medium text-slate-500 dark:text-gray-400 shrink-0"
          >
            {separator.duration}
          </span>
        )}
      </div>

      {allowReorderAndRemove && !isMobileReorderActive && (
        <div className="sm:w-16 shrink-0 flex items-center justify-end gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenActionMenu(e.currentTarget);
            }}
            aria-expanded={isActionMenuOpen}
            aria-haspopup="dialog"
            aria-label={`Actions pour le séparateur « ${separator.label} »`}
            title="Plus d'actions"
            className={`w-10 h-11 sm:w-7 sm:h-7 -mr-1.5 sm:mr-0 rounded-lg inline-flex items-center justify-center transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
              isActionMenuOpen
                ? 'bg-slate-100 dark:bg-[#24242E] text-slate-900 dark:text-white'
                : 'text-slate-400 dark:text-gray-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#24242E]'
            }`}
          >
            <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

interface SetlistRowContentProps extends SetlistRowSharedProps {
  song: Song;
  dragHandlePointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
}

const SetlistRowContent: React.FC<SetlistRowContentProps> = ({
  song,
  entryKey,
  idx,
  totalCount,
  setlist,
  notation,
  personalKeys,
  allowReorderAndRemove,
  allowManageSetlistKeys,
  isFiltering,
  isMobileReorderActive,
  isActionMenuOpen,
  variant = 'default',
  onLaunchLive,
  onOpenKeyEditor,
  onOpenActionMenu,
  dragHandlePointerDown
}) => {
  const isDeroule = variant === 'deroule';
  const override = setlist.songOverrides?.[song.id];
  const keyState = getSetlistRowKeyState({ setlist, song, personalKeys, notation });
  const effectiveTempo = override?.tempo ?? song.bpm ?? song.tempo;
  const durationInfo = resolveSongDurationInfo(song, override?.duration);
  const cleanTitle = stripParentheses(song.title) || song.title;
  const resolvedLead = resolveSetlistSongLead(setlist, song.id);
  const showDistinctLead = !resolvedLead.isInherited && Boolean(resolvedLead.name);
  const canDrag = Boolean(dragHandlePointerDown) && !isFiltering && totalCount > 1;
  const hasDuration = !durationInfo.isDefault;
  const hasTempo = Boolean(effectiveTempo);
  const hasMediaLink = Boolean(song.youtubeUrl?.trim() || song.spotifyUrl?.trim());

  const displayedKey = keyState.isPersonalKeyOverridden
    ? keyState.personalKeyDisplay
    : keyState.setlistKeyDisplay;

  const keyToneClass = keyState.isPersonalKeyOverridden
    ? 'text-amber-700 dark:text-amber-300'
    : keyState.hasSetlistOverride
      ? 'text-blue-700 dark:text-blue-300'
      : displayedKey
        ? 'text-slate-800 dark:text-gray-100'
        : 'text-slate-300 dark:text-gray-600';

  const keyLabelNode = (
    <>
      <span className={`font-mono text-[13px] font-bold leading-none ${keyToneClass}`}>
        {displayedKey || '—'}
      </span>
      {keyState.isPersonalKeyOverridden && (
        <span className="text-[10px] font-sans font-medium leading-none text-amber-700/90 dark:text-amber-300/90 mt-0.5">
          Perso
        </span>
      )}
    </>
  );

  return (
    <div
      className={`flex items-center gap-2 transition-colors group ${
        isDeroule
          ? 'pl-3 sm:pl-5 pr-2 sm:pr-3 py-2.5 sm:py-2 hover:bg-slate-50/90 dark:hover:bg-[#17171D]'
          : 'px-2.5 sm:px-3 py-2.5 sm:py-2 hover:bg-slate-50/80 dark:hover:bg-[#1A1A22]'
      }`}
    >
      {/* Drag handle: visible on mobile only during Reorder mode; subtle on desktop */}
      {allowReorderAndRemove && (
        <button
          type="button"
          disabled={!canDrag}
          onPointerDown={dragHandlePointerDown}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Réorganiser « ${cleanTitle} » par glisser-déposer`}
          title={
            isFiltering
              ? 'Effacez la recherche pour réorganiser'
              : totalCount <= 1
                ? 'Ajoutez au moins 2 chants pour réorganiser'
                : 'Glisser pour réorganiser'
          }
          className={`${
            isMobileReorderActive ? 'inline-flex' : 'hidden sm:inline-flex'
          } items-center justify-center w-9 h-9 sm:w-6 sm:h-7 rounded-lg sm:rounded-md shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
            canDrag
              ? 'border border-slate-300 dark:border-[#2E2E38] sm:border-transparent bg-white dark:bg-[#141418] sm:bg-transparent text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#23232C] sm:opacity-40 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 cursor-grab active:cursor-grabbing touch-none'
              : 'text-slate-300 dark:text-gray-700 cursor-not-allowed sm:opacity-30'
          }`}
        >
          <GripVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      )}

      {/* Track index */}
      <span
        aria-hidden="true"
        className={`shrink-0 font-mono tabular-nums text-[11px] font-medium text-slate-400 dark:text-gray-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors ${
          isDeroule ? 'w-5 text-right' : 'w-5 sm:w-6 text-right'
        }`}
      >
        {isDeroule ? `${idx + 1}.` : String(idx + 1).padStart(2, '0')}
      </span>

      {/* Title + Artist + Distinct Lead (tap opens Live) */}
      <button
        type="button"
        onClick={() => onLaunchLive(setlist, idx)}
        title={`Ouvrir « ${cleanTitle} » en mode Live`}
        className="flex-1 min-w-0 min-h-[44px] sm:min-h-[36px] flex flex-col justify-center text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 py-0.5"
      >
        <span
          className={
            isDeroule
              ? 'text-[13.5px] sm:text-[13px] font-medium text-slate-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 leading-snug break-words sm:truncate transition-colors'
              : 'text-[14px] sm:text-[13.5px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 leading-snug break-words sm:truncate transition-colors'
          }
        >
          {cleanTitle}
        </span>

        {(song.artist || showDistinctLead) && (
          <span className="mt-0.5 flex flex-wrap sm:flex-nowrap items-center gap-x-1.5 gap-y-0 text-[12px] sm:text-[11.5px] leading-snug text-slate-500 dark:text-gray-400 min-w-0">
            {song.artist && (
              <span className="truncate max-w-full">{song.artist}</span>
            )}
            {song.artist && showDistinctLead && (
              <span aria-hidden="true" className="text-slate-300 dark:text-gray-600 shrink-0">
                ·
              </span>
            )}
            {showDistinctLead && (
              <span className="text-blue-600 dark:text-blue-400 font-medium truncate shrink-0">
                Lead : {resolvedLead.name}
              </span>
            )}
          </span>
        )}
      </button>

      {/* Key column (aligned across rows; clickable for editors) */}
      <div className={`${isMobileReorderActive ? 'w-11' : 'w-12 sm:w-16'} shrink-0 flex items-center justify-center`}>
        {allowManageSetlistKeys && !isMobileReorderActive ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenKeyEditor(entryKey, song.id, e.currentTarget);
            }}
            title={
              keyState.isPersonalKeyOverridden
                ? `Votre tonalité : ${keyState.personalKeyDisplay}${keyState.setlistKeyDisplay ? ` (Setlist : ${keyState.setlistKeyDisplay})` : ''} · Cliquer pour modifier la tonalité de la setlist`
                : `Modifier la tonalité de « ${cleanTitle} » pour cette setlist`
            }
            aria-label={`Tonalité de la setlist pour ${cleanTitle} : ${keyState.setlistKeyDisplay || 'non définie'}`}
            className="min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[32px] px-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#23232D] flex flex-col items-center justify-center transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
          >
            {keyLabelNode}
          </button>
        ) : (
          <div
            title={
              keyState.isPersonalKeyOverridden
                ? `Votre tonalité : ${keyState.personalKeyDisplay}${keyState.setlistKeyDisplay ? ` (Setlist : ${keyState.setlistKeyDisplay})` : ''}`
                : undefined
            }
            className="flex flex-col items-center justify-center"
          >
            {keyLabelNode}
          </div>
        )}
      </div>

      {/* Mobile stacked BPM / Duration column (hidden during reorder mode) */}
      {!isMobileReorderActive && (
        <div className="sm:hidden w-[54px] shrink-0 flex flex-col items-end justify-center font-mono tabular-nums leading-tight">
          {hasDuration || hasTempo ? (
            <>
              {hasDuration && (
                <span className="text-[12px] font-medium text-slate-700 dark:text-gray-200">
                  {durationInfo.duration}
                </span>
              )}
              {hasTempo && (
                <span
                  className={
                    hasDuration
                      ? 'text-[10.5px] text-slate-400 dark:text-gray-500 mt-0.5'
                      : 'text-[11px] text-slate-500 dark:text-gray-400'
                  }
                >
                  {effectiveTempo} <span className="text-[9.5px] font-sans">BPM</span>
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-300 dark:text-gray-700">—</span>
          )}
        </div>
      )}

      {/* Desktop separate aligned BPM & Duration columns */}
      <span
        className={`hidden sm:block w-12 shrink-0 text-right font-mono tabular-nums text-[12px] ${
          hasTempo ? 'text-slate-600 dark:text-gray-300' : 'text-slate-300 dark:text-gray-700'
        }`}
      >
        {hasTempo ? effectiveTempo : '—'}
      </span>
      <span
        title={hasDuration ? `Durée : ${durationInfo.duration}` : 'Durée non renseignée'}
        className={`hidden sm:block w-14 shrink-0 text-right font-mono tabular-nums text-[12px] ${
          hasDuration ? 'text-slate-600 dark:text-gray-300' : 'text-slate-300 dark:text-gray-700'
        }`}
      >
        {hasDuration ? durationInfo.duration : '—'}
      </span>

      {/* Actions: quiet headphones icon on desktop when linked + discreet ⋯ menu */}
      {!isMobileReorderActive && (
        <div className="sm:w-16 shrink-0 flex items-center justify-end gap-0.5">
          {hasMediaLink && (
            <MediaPlayerActionButton
              song={song}
              className="hidden sm:inline-flex !w-7 !h-7 !p-0 !bg-transparent !border-transparent hover:!bg-slate-200/70 dark:hover:!bg-[#24242E]"
            />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenActionMenu(entryKey, song.id, idx, e.currentTarget);
            }}
            aria-expanded={isActionMenuOpen}
            aria-haspopup="dialog"
            aria-label={`Actions pour « ${cleanTitle} »`}
            title="Plus d'actions"
            className={`w-10 h-11 sm:w-7 sm:h-7 -mr-1.5 sm:mr-0 rounded-lg inline-flex items-center justify-center transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
              isActionMenuOpen
                ? 'bg-slate-100 dark:bg-[#24242E] text-slate-900 dark:text-white'
                : 'text-slate-400 dark:text-gray-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#24242E]'
            }`}
          >
            <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};



