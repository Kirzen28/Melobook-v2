import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  GripVertical,
  ListMusic,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { NotationSystem, Setlist, Song } from '../types';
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

export interface SetlistEntry {
  entryKey: string;
  song: Song;
}

export function buildSetlistEntries(songs: Song[]): SetlistEntry[] {
  const counts = new Map<string, number>();
  return songs.map((song) => {
    const occ = counts.get(song.id) ?? 0;
    counts.set(song.id, occ + 1);
    return { entryKey: `${song.id}::${occ}`, song };
  });
}

export function hasSongOrderChanged(prevSongs: Song[], nextEntries: SetlistEntry[]): boolean {
  if (prevSongs.length !== nextEntries.length) return true;
  return prevSongs.some((song, idx) => song.id !== nextEntries[idx]?.song.id);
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

  const computeFixedKeyPopoverPos = (btn: HTMLButtonElement) => {
    const rect = btn.getBoundingClientRect();
    const width = Math.min(325, window.innerWidth - 24);
    let left = rect.left;
    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - 12 - width;
    }
    if (left < 12) left = 12;
    const estimatedHeight = 255;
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
    const update = () => setKeyPopoverStyle(computeFixedKeyPopoverPos(editingKeyTarget.anchorEl));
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

  const [songQuery, setSongQuery] = useState('');
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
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
    setOpenRowMenuKey(null);
    setEditingKeyTarget(null);
    setInternalMobileReorderMode(false);
    isDraggingRef.current = false;
  }, [setlist.id]);

  useEffect(() => {
    if (!openRowMenuKey) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-setlist-song-menu]')) {
        setOpenRowMenuKey(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setOpenRowMenuKey(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openRowMenuKey]);

  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);

  const availabilitiesForDate = useMemo(
    () => (setlist.date ? planningAvailabilities.filter(a => a.date === setlist.date) : []),
    [planningAvailabilities, setlist.date]
  );

  const resolvedSongs = useMemo(
    () =>
      setlist.songIds
        .map(id => songsById.get(id))
        .filter((s): s is Song => Boolean(s)),
    [setlist.songIds, songsById]
  );

  const [orderedEntries, setOrderedEntries] = useState<SetlistEntry[]>(() =>
    buildSetlistEntries(resolvedSongs)
  );
  const latestEntriesRef = useRef<SetlistEntry[]>(orderedEntries);

  useEffect(() => {
    if (isDraggingRef.current) return;
    const next = buildSetlistEntries(resolvedSongs);
    latestEntriesRef.current = next;
    setOrderedEntries(next);
  }, [resolvedSongs]);

  const isFiltering = songQuery.trim().length > 0;
  const onMobileReorderModeChangeRef = useRef(onMobileReorderModeChange);
  onMobileReorderModeChangeRef.current = onMobileReorderModeChange;

  useEffect(() => {
    if (isFiltering || resolvedSongs.length === 0) {
      setOpenRowMenuKey(null);
      setInternalMobileReorderMode(false);
      if (mobileReorderMode) {
        onMobileReorderModeChangeRef.current?.(false);
      }
    }
  }, [isFiltering, resolvedSongs.length, mobileReorderMode]);

  const filteredEntries = useMemo(() => {
    const q = songQuery.trim();
    const mapped = orderedEntries.map((entry, idx) => ({ ...entry, idx }));
    if (!q) return mapped;
    return mapped.filter(({ song }) => {
      const cleanTitle = stripParentheses(song.title) || song.title;
      return (
        includesIgnoreAccents(cleanTitle, q) ||
        includesIgnoreAccents(song.title, q) ||
        includesIgnoreAccents(song.artist || '', q)
      );
    });
  }, [orderedEntries, songQuery]);

  const handleReorder = (nextEntries: SetlistEntry[]) => {
    latestEntriesRef.current = nextEntries;
    setOrderedEntries(nextEntries);
  };

  const handleDragStart = (entryKey: string) => {
    isDraggingRef.current = true;
    setOpenRowMenuKey(null);
    setDraggingKey(entryKey);
  };

  const handleDragEnd = async () => {
    isDraggingRef.current = false;
    setDraggingKey(null);
    const finalEntries = latestEntriesRef.current;
    if (!hasSongOrderChanged(resolvedSongs, finalEntries)) return;
    await updateSetlist(setlist.id, { songIds: finalEntries.map(e => e.song.id) });
  };

  const handleRemoveSong = async (songId: string) => {
    const nextIds = resolvedSongs.filter(s => s.id !== songId).map(s => s.id);
    await updateSetlist(setlist.id, { songIds: nextIds });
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
              ? 'px-3.5 sm:px-4 py-2 bg-slate-50/50 dark:bg-[#141419]/60 border-b border-slate-200/70 dark:border-[#22222B]'
              : 'px-3.5 sm:px-4 py-2.5'
          }
        >
          <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
            {trimmedNotes}
          </p>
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
      {resolvedSongs.length === 0 ? (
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
                      {filteredEntries.length}/{resolvedSongs.length}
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
          {!isControlledMobileReorder && allowReorderAndRemove && !isFiltering && resolvedSongs.length > 0 && (resolvedSongs.length > 1 || isMobileReorderActive) && (
            <div className="flex sm:hidden items-center justify-end px-3.5 py-1.5 border-b border-slate-100 dark:border-[#1C1C23]">
              <button
                type="button"
                onClick={() => {
                  setOpenRowMenuKey(null);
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
                draggingKey || openRowMenuKey ? 'overflow-visible' : 'overflow-hidden'
              }`}
            >
              {orderedEntries.map((entry, idx) => (
                <SortableSetlistRow
                  key={entry.entryKey}
                  entry={entry}
                  entryKey={entry.entryKey}
                  idx={idx}
                  totalCount={orderedEntries.length}
                  setlist={setlist}
                  notation={stageSettings.notation}
                  personalKeys={personalKeys}
                  allowReorderAndRemove={allowReorderAndRemove}
                  allowSelectLeads={allowSelectLeads}
                  allowManageSetlistKeys={allowManageSetlistKeys}
                  isFiltering={isFiltering}
                  isDragging={draggingKey === entry.entryKey}
                  isMobileReorderActive={isMobileReorderActive}
                  isRowMenuOpen={openRowMenuKey === entry.entryKey}
                  canAccessStage={canAccessStage}
                  hasDirector={hasDirector}
                  allUsers={allUsers}
                  availabilitiesForDate={availabilitiesForDate}
                  variant={variant}
                  onLaunchLive={onLaunchLive}
                  onRemoveSong={handleRemoveSong}
                  onToggleRowMenu={(eKey) =>
                    setOpenRowMenuKey((prev) => (prev === eKey ? null : eKey))
                  }
                  onCloseRowMenu={() => setOpenRowMenuKey(null)}
                  onOpenKeyEditor={(eKey, sId, anchorEl) =>
                    setEditingKeyTarget((prev) =>
                      prev?.entryKey === eKey ? null : { entryKey: eKey, songId: sId, anchorEl }
                    )
                  }
                  onUpdateLead={(songId, next) =>
                    void updateSetlistSongOverride(
                      setlist.id,
                      songId,
                      buildSongLeadOverridePatch(setlist, next)
                    )
                  }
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
              } ${openRowMenuKey ? 'overflow-visible' : 'overflow-hidden'}`}
            >
              {filteredEntries.map(({ entryKey, song, idx }) => (
                <div
                  key={entryKey}
                  className={`transition-colors ${openRowMenuKey === entryKey ? 'relative z-20' : ''}`}
                >
                  <SetlistRowContent
                    song={song}
                    entryKey={entryKey}
                    idx={idx}
                    totalCount={resolvedSongs.length}
                    setlist={setlist}
                    notation={stageSettings.notation}
                    personalKeys={personalKeys}
                    allowReorderAndRemove={allowReorderAndRemove}
                    allowSelectLeads={allowSelectLeads}
                    allowManageSetlistKeys={allowManageSetlistKeys}
                    isFiltering={isFiltering}
                    isMobileReorderActive={isMobileReorderActive}
                    isRowMenuOpen={openRowMenuKey === entryKey}
                    canAccessStage={canAccessStage}
                    hasDirector={hasDirector}
                    allUsers={allUsers}
                    availabilitiesForDate={availabilitiesForDate}
                    variant={variant}
                    onLaunchLive={onLaunchLive}
                    onRemoveSong={handleRemoveSong}
                    onToggleRowMenu={(eKey) =>
                      setOpenRowMenuKey((prev) => (prev === eKey ? null : eKey))
                    }
                    onCloseRowMenu={() => setOpenRowMenuKey(null)}
                    onOpenKeyEditor={(eKey, sId, anchorEl) =>
                      setEditingKeyTarget((prev) =>
                        prev?.entryKey === eKey ? null : { entryKey: eKey, songId: sId, anchorEl }
                      )
                    }
                    onUpdateLead={(songId, next) =>
                      void updateSetlistSongOverride(
                        setlist.id,
                        songId,
                        buildSongLeadOverridePatch(setlist, next)
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}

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
  allowSelectLeads: boolean;
  allowManageSetlistKeys: boolean;
  isFiltering: boolean;
  isMobileReorderActive: boolean;
  isRowMenuOpen: boolean;
  canAccessStage: boolean;
  hasDirector: boolean;
  allUsers: ReturnType<typeof useApp>['allUsers'];
  availabilitiesForDate: ReturnType<typeof useApp>['planningAvailabilities'];
  variant?: 'default' | 'deroule';
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onRemoveSong: (songId: string) => void;
  onToggleRowMenu: (entryKey: string) => void;
  onCloseRowMenu: () => void;
  onOpenKeyEditor: (entryKey: string, songId: string, anchorEl: HTMLButtonElement) => void;
  onUpdateLead: (songId: string, next: { uid: string | null; name: string | null }) => void;
}

interface SortableSetlistRowProps extends SetlistRowSharedProps {
  entry: SetlistEntry;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const SortableSetlistRow: React.FC<SortableSetlistRowProps> = ({
  entry,
  isDragging,
  onDragStart,
  onDragEnd,
  ...rest
}) => {
  const dragControls = useDragControls();
  const canDrag = rest.allowReorderAndRemove && !rest.isFiltering && rest.totalCount > 1;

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
          : rest.isRowMenuOpen
            ? 'relative z-20 transition-colors'
            : 'transition-colors'
      }
    >
      <SetlistRowContent
        song={entry.song}
        dragHandlePointerDown={
          canDrag
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                dragControls.start(e);
              }
            : undefined
        }
        {...rest}
      />
    </Reorder.Item>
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
  allowSelectLeads,
  allowManageSetlistKeys,
  isFiltering,
  isMobileReorderActive,
  isRowMenuOpen,
  canAccessStage,
  hasDirector,
  allUsers,
  availabilitiesForDate,
  variant = 'default',
  onLaunchLive,
  onRemoveSong,
  onToggleRowMenu,
  onCloseRowMenu,
  onOpenKeyEditor,
  onUpdateLead,
  dragHandlePointerDown
}) => {
  const isDeroule = variant === 'deroule';
  const override = setlist.songOverrides?.[song.id];
  const keyState = getSetlistRowKeyState({ setlist, song, personalKeys, notation });
  const effectiveTempo = override?.tempo ?? song.bpm ?? song.tempo;
  const durationInfo = resolveSongDurationInfo(song, override?.duration);
  const cleanTitle = stripParentheses(song.title) || song.title;
  const resolvedLead = resolveSetlistSongLead(setlist, song.id);
  const hasExplicitLead = !resolvedLead.isInherited && Boolean(resolvedLead.name);
  const canDrag = Boolean(dragHandlePointerDown) && !isFiltering && totalCount > 1;
  const showMobileRowMenu = !isMobileReorderActive && (allowReorderAndRemove || canAccessStage);

  const leftMetaParts: React.ReactNode[] = [];
  if (keyState.isPersonalKeyOverridden) {
    const badgeContent = (
      <>
        <span className="font-mono font-bold">{keyState.personalKeyDisplay}</span>
        <span className="text-[10px] font-sans font-medium opacity-90">
          {keyState.setlistKeyDisplay ? (
            <>
              · Setlist : <span className="font-mono font-semibold">{keyState.setlistKeyDisplay}</span>
            </>
          ) : (
            '· Perso'
          )}
        </span>
      </>
    );
    if (allowManageSetlistKeys) {
      leftMetaParts.push(
        <button
          key="key"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenKeyEditor(entryKey, song.id, e.currentTarget);
          }}
          title={`Votre tonalité : ${keyState.personalKeyDisplay}${keyState.setlistKeyDisplay ? ` (Setlist : ${keyState.setlistKeyDisplay})` : ''} · Cliquer pour définir la tonalité de la setlist`}
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-1 sm:py-0.5 rounded-lg sm:rounded-md bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/60 text-amber-800 dark:text-amber-200 font-semibold whitespace-nowrap cursor-pointer hover:bg-amber-500/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 transition-all"
        >
          {badgeContent}
          <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
        </button>
      );
    } else {
      leftMetaParts.push(
        <span
          key="key"
          title={`Votre tonalité : ${keyState.personalKeyDisplay}${keyState.setlistKeyDisplay ? ` (Setlist : ${keyState.setlistKeyDisplay})` : ''}`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/60 text-amber-800 dark:text-amber-200 font-semibold whitespace-nowrap"
        >
          {badgeContent}
        </span>
      );
    }
  } else if (allowManageSetlistKeys) {
    leftMetaParts.push(
      <button
        key="key"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenKeyEditor(entryKey, song.id, e.currentTarget);
        }}
        title={`Définir la tonalité pour « ${cleanTitle} » dans cette setlist`}
        aria-label={`Tonalité de la setlist pour ${cleanTitle} : ${keyState.setlistKeyDisplay || 'non définie'}`}
        className={`inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 rounded-lg sm:rounded-md px-2 sm:px-1.5 py-1 sm:py-0.5 border border-slate-300 dark:border-[#2E2E38] bg-slate-100/80 dark:bg-[#191921] hover:bg-slate-200/70 dark:hover:bg-[#23232C] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer whitespace-nowrap ${
          keyState.hasSetlistOverride
            ? 'text-blue-700 dark:text-blue-300 font-semibold border-blue-500/45 dark:border-blue-400/40'
            : keyState.setlistKeyDisplay
              ? 'text-slate-700 dark:text-gray-200 font-semibold'
              : 'text-slate-600 dark:text-gray-400'
        }`}
      >
        <span className="font-mono">{keyState.setlistKeyDisplay || 'Ton.'}</span>
        <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
      </button>
    );
  } else if (keyState.setlistKeyDisplay) {
    leftMetaParts.push(
      <span key="key" className="font-mono font-semibold text-slate-700 dark:text-gray-200">
        {keyState.setlistKeyDisplay}
      </span>
    );
  }
  if (effectiveTempo) {
    leftMetaParts.push(<span key="tempo">{effectiveTempo} BPM</span>);
  }
  if (durationInfo.duration) {
    leftMetaParts.push(
      <span
        key="duration"
        title={durationInfo.isDefault ? `Durée par défaut : ${durationInfo.duration} (non définie)` : `Durée : ${durationInfo.duration}`}
        className={`font-mono tabular-nums ${durationInfo.isDefault ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}`}
      >
        {durationInfo.duration}
      </span>
    );
  }

  let leadMetaPart: React.ReactNode = null;
  if (allowSelectLeads) {
    leadMetaPart = (
      <span
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1 min-w-0 max-w-full"
      >
        <span className="text-slate-500 dark:text-gray-400 shrink-0">Lead</span>
        <PlanningLeadMemberSelect
          valueUid={resolvedLead.uid}
          valueName={resolvedLead.name}
          users={allUsers}
          availabilitiesForDate={availabilitiesForDate}
          emptyLabel="Aucun"
          allowEmpty={!hasDirector}
          ariaLabel={`Lead pour ${cleanTitle}`}
          onChange={(next) => onUpdateLead(song.id, next)}
          className={`h-9 sm:h-[22px] max-w-full rounded-lg sm:rounded-md px-2 sm:px-1.5 py-0 border text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer whitespace-nowrap ${
            hasExplicitLead
              ? 'bg-slate-100/80 dark:bg-[#191921] hover:bg-slate-200/70 dark:hover:bg-[#23232C] border-blue-500/45 dark:border-blue-400/40 text-blue-700 dark:text-blue-300'
              : resolvedLead.name
                ? 'bg-slate-100/80 dark:bg-[#191921] hover:bg-slate-200/70 dark:hover:bg-[#23232C] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200'
                : 'bg-slate-100/80 dark:bg-[#191921] hover:bg-slate-200/70 dark:hover:bg-[#23232C] border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-400'
          }`}
        />
      </span>
    );
  } else if (resolvedLead.name) {
    leadMetaPart = (
      <span
        className={`truncate ${
          hasExplicitLead
            ? 'text-blue-600 dark:text-blue-400 font-medium'
            : 'text-slate-600 dark:text-gray-300'
        }`}
      >
        Lead : {resolvedLead.name}
      </span>
    );
  }

  return (
    <div
      className={
        isDeroule
          ? 'flex items-center gap-2 sm:gap-1.5 pl-3.5 sm:pl-5 pr-2.5 sm:pr-3 py-2.5 sm:py-2 hover:bg-slate-50/90 dark:hover:bg-[#17171D] group transition-colors'
          : 'flex items-center gap-2 sm:gap-1.5 px-2.5 sm:px-3 py-2.5 hover:bg-slate-50/80 dark:hover:bg-[#1B1B22] group'
      }
    >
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
          } items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1 rounded-xl sm:rounded-md border shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
            canDrag
              ? 'border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#141418] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#23232C] cursor-grab active:cursor-grabbing touch-none'
              : 'border-slate-200 dark:border-[#24242C] bg-slate-50 dark:bg-[#141418] text-slate-400 dark:text-gray-600 cursor-not-allowed'
          }`}
        >
          <GripVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      )}

      {/* Main song column: full-width mobile layout; tap title opens Live */}
      <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => onLaunchLive(setlist, idx)}
            className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 rounded-lg sm:rounded-md py-1 sm:py-0.5"
            title={`Ouvrir « ${cleanTitle} » en mode Live`}
          >
            {isDeroule ? (
              <span className="shrink-0 w-5 text-right text-[11px] font-mono tabular-nums font-semibold text-slate-500 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {idx + 1}.
              </span>
            ) : (
              <span className="shrink-0 sm:w-6 sm:text-right text-[11px] font-mono tabular-nums font-semibold text-slate-500 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {String(idx + 1).padStart(2, '0')}
              </span>
            )}

            <span className="min-w-0 flex-1 flex items-baseline gap-1.5">
              <span
                className={
                  isDeroule
                    ? 'text-[13px] sm:text-[12.5px] font-medium text-slate-800 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate transition-colors'
                    : 'text-[13px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate transition-colors'
                }
              >
                {cleanTitle}
              </span>
              {song.artist && (
                <>
                  <span aria-hidden="true" className="text-slate-500 dark:text-gray-400 text-[11px] shrink-0">
                    ·
                  </span>
                  <span className="text-[11px] font-normal text-slate-500 dark:text-gray-400 truncate shrink-[3]">
                    {song.artist}
                  </span>
                </>
              )}
            </span>
          </button>

          {!isMobileReorderActive && (
            <div className="sm:hidden shrink-0">
              <MediaPlayerActionButton song={song} />
            </div>
          )}

          {showMobileRowMenu && (
            <div
              data-setlist-song-menu={entryKey}
              onClick={(e) => e.stopPropagation()}
              className="relative sm:hidden shrink-0"
            >
              <button
                type="button"
                onClick={() => onToggleRowMenu(entryKey)}
                aria-expanded={isRowMenuOpen}
                aria-haspopup="menu"
                aria-label={`Actions pour ${cleanTitle}`}
                title="Actions du chant"
                className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md bg-white dark:bg-[#18181D] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#23232C] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 active:scale-95 cursor-pointer transition-all"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isRowMenuOpen && (
                <div
                  role="menu"
                  aria-label={`Actions pour ${cleanTitle}`}
                  className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] shadow-xl p-1.5 space-y-1 z-30"
                >
                  {canAccessStage && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onCloseRowMenu();
                        onLaunchLive(setlist, idx);
                      }}
                      className="w-full min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-lg border bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-800/60 text-left text-xs font-medium text-slate-800 dark:text-gray-100 flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 fill-current" />
                      <span>Lancer ce chant</span>
                    </button>
                  )}
                  {allowReorderAndRemove && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onCloseRowMenu();
                        onRemoveSong(song.id);
                      }}
                      className="w-full min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-lg border bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-700/70 text-left text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Retirer de la setlist</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {(leftMetaParts.length > 0 || leadMetaPart) && (
          <div
            className={`${
              isDeroule ? 'pl-0 sm:pl-7' : 'pl-0 sm:pl-[34px]'
            } text-[11px] text-slate-500 dark:text-gray-400 flex items-center justify-between sm:justify-start gap-x-2 sm:gap-x-1.5 gap-y-1 flex-wrap tabular-nums`}
          >
            {leftMetaParts.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {leftMetaParts.map((part, pIdx) => (
                  <React.Fragment key={pIdx}>
                    {pIdx > 0 && <span aria-hidden="true">·</span>}
                    {part}
                  </React.Fragment>
                ))}
              </div>
            )}

            {leadMetaPart && (
              <>
                {leftMetaParts.length > 0 && (
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                )}
                <div className="ml-auto sm:ml-0 shrink-0 max-w-full">
                  {leadMetaPart}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right quick affordances: YouTube button always visible when available, desktop hover/focus actions, or mobile Remove in Reorder mode */}
      <div
        className={`${
          isMobileReorderActive ? 'flex' : 'hidden sm:flex'
        } items-center gap-1 shrink-0`}
      >
        {!isMobileReorderActive && (
          <MediaPlayerActionButton song={song} className="hidden sm:inline-flex" />
        )}

        {canAccessStage && (
          <button
            type="button"
            onClick={() => onLaunchLive(setlist, idx)}
            aria-label={`Lancer ${cleanTitle}`}
            title="Lancer ce chant"
            className="hidden sm:inline-flex p-1.5 rounded-lg border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:border-emerald-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 active:scale-95 transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
          </button>
        )}

        {allowReorderAndRemove && (
          <button
            type="button"
            onClick={() => onRemoveSong(song.id)}
            aria-label={`Retirer « ${cleanTitle} » de la setlist`}
            title="Retirer de la setlist"
            className={`${
              isMobileReorderActive
                ? 'inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-xl opacity-100'
                : 'p-1.5 rounded-lg opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
            } sm:p-1.5 sm:min-w-0 sm:min-h-0 sm:rounded-lg border bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 hover:border-rose-400 dark:hover:border-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 active:scale-95 transition-all cursor-pointer`}
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};



