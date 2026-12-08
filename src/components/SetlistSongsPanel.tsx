import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  ChevronDown,
  FileText,
  GripVertical,
  ListMusic,
  Play,
  Plus,
  Search,
  UserCheck,
  X
} from 'lucide-react';
import { Setlist, Song } from '../types';
import { useApp } from '../context/AppContext';
import {
  getSongDuration,
  stripParentheses,
  transposeChord
} from '../utils/chordUtils';
import { buildSongLeadOverridePatch, resolveSetlistSongLead } from '../utils/planningUtils';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { PlanningLeadMemberSelect } from './PlanningLogisticsControls';

interface SetlistSongsPanelProps {
  setlist: Setlist;
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  readOnly?: boolean;
  hideLaunchLive?: boolean;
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

export function canUserSelectSetlistLeads(params: {
  isGuest: boolean;
  canManageSetlists: boolean;
  currentUserUid?: string | null;
  directorUid?: string | null;
  readOnly?: boolean;
}): boolean {
  if (params.readOnly || params.isGuest) return false;
  if (params.canManageSetlists) return true;
  return Boolean(
    params.currentUserUid &&
      params.directorUid &&
      params.currentUserUid === params.directorUid
  );
}

export const SetlistSongsPanel: React.FC<SetlistSongsPanelProps> = ({
  setlist,
  onLaunchLive,
  onOpenAddSongs,
  readOnly = false,
  hideLaunchLive = false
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

  const [songQuery, setSongQuery] = useState('');
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    setSongQuery('');
    setDraggingKey(null);
    isDraggingRef.current = false;
  }, [setlist.id]);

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

  return (
    <div className="space-y-4">
      {/* Direction & Setlist Notes Card */}
      {(allowReorderAndRemove || hasDirector || trimmedNotes) && (
        <div className="rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-[#F8FAFC] dark:bg-[#16161B] divide-y divide-slate-200/80 dark:divide-[#24242C]">
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs font-medium text-slate-600 dark:text-gray-400 inline-flex items-center gap-1.5 shrink-0">
              <UserCheck className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500" />
              <span>Direction</span>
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

          {trimmedNotes && (
            <div className="px-3.5 py-2.5 flex items-start gap-2">
              <FileText className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                {trimmedNotes}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Optional standalone Live button when rendered outside the drawer summary card */}
      {!hideLaunchLive && resolvedSongs.length > 0 && canAccessStage && (
        <button
          type="button"
          onClick={() => onLaunchLive(setlist, 0)}
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Lancer le mode Live ({resolvedSongs.length})</span>
        </button>
      )}

      {/* Tracklist Section */}
      {resolvedSongs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#2A2A32] bg-[#F8FAFC]/60 dark:bg-[#16161B]/60 py-8 px-4 text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#22222A] flex items-center justify-center mx-auto">
            <ListMusic className="w-5 h-5 text-slate-400 dark:text-gray-500" />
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
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter des chants</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Tracklist Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                Programme
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-gray-400">
                {isFiltering
                  ? `${filteredEntries.length}/${resolvedSongs.length}`
                  : resolvedSongs.length}
              </span>
            </div>
          </div>

          {/* Quick filter input when setlist has 5+ songs */}
          {resolvedSongs.length >= 5 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={songQuery}
                onChange={(e) => setSongQuery(e.target.value)}
                placeholder="Rechercher un chant ou artiste dans la setlist…"
                aria-label="Rechercher dans la setlist"
                className="w-full bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#25252E] rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
              />
              {songQuery && (
                <button
                  type="button"
                  onClick={() => setSongQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-gray-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Songs Container */}
          {filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-white dark:bg-[#16161B] py-6 px-4 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Aucun chant ne correspond à « {songQuery.trim()} ».
              </p>
              <button
                type="button"
                onClick={() => setSongQuery('')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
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
              className={`rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-white dark:bg-[#16161B] divide-y divide-slate-100 dark:divide-[#22222A] ${
                draggingKey ? 'overflow-visible' : 'overflow-hidden'
              }`}
            >
              {orderedEntries.map((entry, idx) => (
                <SortableSetlistRow
                  key={entry.entryKey}
                  entry={entry}
                  idx={idx}
                  totalCount={orderedEntries.length}
                  setlist={setlist}
                  notation={stageSettings.notation}
                  allowReorderAndRemove={allowReorderAndRemove}
                  allowSelectLeads={allowSelectLeads}
                  isFiltering={isFiltering}
                  isDragging={draggingKey === entry.entryKey}
                  canAccessStage={canAccessStage}
                  hasDirector={hasDirector}
                  allUsers={allUsers}
                  availabilitiesForDate={availabilitiesForDate}
                  onLaunchLive={onLaunchLive}
                  onRemoveSong={handleRemoveSong}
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
            <div className="rounded-xl border border-slate-200/90 dark:border-[#25252E] bg-white dark:bg-[#16161B] divide-y divide-slate-100 dark:divide-[#22222A] overflow-hidden">
              {filteredEntries.map(({ entryKey, song, idx }) => (
                <div key={entryKey} className="transition-colors">
                  <SetlistRowContent
                    song={song}
                    idx={idx}
                    totalCount={resolvedSongs.length}
                    setlist={setlist}
                    notation={stageSettings.notation}
                    allowReorderAndRemove={allowReorderAndRemove}
                    allowSelectLeads={allowSelectLeads}
                    isFiltering={isFiltering}
                    canAccessStage={canAccessStage}
                    hasDirector={hasDirector}
                    allUsers={allUsers}
                    availabilitiesForDate={availabilitiesForDate}
                    onLaunchLive={onLaunchLive}
                    onRemoveSong={handleRemoveSong}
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
        </div>
      )}
    </div>
  );
};

interface SetlistRowSharedProps {
  idx: number;
  totalCount: number;
  setlist: Setlist;
  notation: 'en' | 'fr';
  allowReorderAndRemove: boolean;
  allowSelectLeads: boolean;
  isFiltering: boolean;
  canAccessStage: boolean;
  hasDirector: boolean;
  allUsers: ReturnType<typeof useApp>['allUsers'];
  availabilitiesForDate: ReturnType<typeof useApp>['planningAvailabilities'];
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onRemoveSong: (songId: string) => void;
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
          ? 'relative z-20 bg-white dark:bg-[#1C1C23] shadow-lg ring-1 ring-blue-500/40 rounded-lg'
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
  idx,
  totalCount,
  setlist,
  notation,
  allowReorderAndRemove,
  allowSelectLeads,
  isFiltering,
  canAccessStage,
  hasDirector,
  allUsers,
  availabilitiesForDate,
  onLaunchLive,
  onRemoveSong,
  onUpdateLead,
  dragHandlePointerDown
}) => {
  const override = setlist.songOverrides?.[song.id];
  const rawKey = override?.key || song.key;
  const offset = override?.key ? 0 : (override?.transposeOffset ?? 0);
  const effectiveKey = rawKey ? transposeChord(rawKey, offset, notation) : '';
  const effectiveTempo = override?.tempo ?? song.bpm ?? song.tempo;
  const effectiveDuration = override?.duration || getSongDuration(song);
  const cleanTitle = stripParentheses(song.title) || song.title;
  const resolvedLead = resolveSetlistSongLead(setlist, song.id);
  const hasExplicitLead = !resolvedLead.isInherited && Boolean(resolvedLead.name);
  const canDrag = Boolean(dragHandlePointerDown) && !isFiltering && totalCount > 1;

  const subtitleParts: React.ReactNode[] = [];
  if (effectiveKey) {
    subtitleParts.push(
      <span key="key" className="font-mono font-semibold text-slate-700 dark:text-gray-200">
        {effectiveKey}
      </span>
    );
  }
  if (effectiveTempo) {
    subtitleParts.push(<span key="tempo">{effectiveTempo} BPM</span>);
  }
  if (effectiveDuration) {
    subtitleParts.push(<span key="duration">{effectiveDuration}</span>);
  }
  if (allowSelectLeads) {
    subtitleParts.push(
      <span
        key="lead"
        onClick={(e) => e.stopPropagation()}
        className={`relative inline-flex items-center gap-0.5 rounded px-1 -mx-1 py-0.5 hover:bg-slate-100 dark:hover:bg-[#23232C] focus-within:ring-2 focus-within:ring-blue-500/60 transition-colors ${
          hasExplicitLead
            ? 'text-blue-600 dark:text-blue-400 font-medium'
            : resolvedLead.name
              ? 'text-slate-600 dark:text-gray-300'
              : 'text-slate-400 dark:text-gray-500'
        }`}
      >
        <span>Lead : {resolvedLead.name || 'Aucun'}</span>
        <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
        <PlanningLeadMemberSelect
          valueUid={resolvedLead.uid}
          valueName={resolvedLead.name}
          users={allUsers}
          availabilitiesForDate={availabilitiesForDate}
          emptyLabel="Aucun lead"
          allowEmpty={!hasDirector}
          ariaLabel={`Lead pour ${cleanTitle}`}
          onChange={(next) => onUpdateLead(song.id, next)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </span>
    );
  } else if (resolvedLead.name) {
    subtitleParts.push(
      <span
        key="lead"
        className={
          hasExplicitLead
            ? 'text-blue-600 dark:text-blue-400 font-medium'
            : 'text-slate-600 dark:text-gray-300'
        }
      >
        Lead : {resolvedLead.name}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2.5 hover:bg-slate-50/80 dark:hover:bg-[#1B1B22] group">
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
          className={`py-2 px-1 -ml-1 rounded-md shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            canDrag
              ? 'text-slate-300 dark:text-gray-600 hover:text-slate-600 dark:hover:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#23232C] cursor-grab active:cursor-grabbing touch-none'
              : 'text-slate-200 dark:text-gray-700 opacity-50 cursor-not-allowed'
          }`}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Main song column: title button opens Live, metadata row allows direct inline Lead selection */}
      <div className="flex-1 min-w-0 space-y-0.5">
        <button
          type="button"
          onClick={() => onLaunchLive(setlist, idx)}
          className="w-full min-w-0 flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md py-0.5"
          title={`Ouvrir « ${cleanTitle} » en mode Live`}
        >
          <span className="w-6 text-right shrink-0 text-[11px] font-mono tabular-nums font-semibold text-slate-400 dark:text-gray-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {String(idx + 1).padStart(2, '0')}
          </span>

          <span className="min-w-0 flex-1 flex items-baseline gap-1.5">
            <span className="text-[13px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate transition-colors">
              {cleanTitle}
            </span>
            {song.artist && (
              <>
                <span aria-hidden="true" className="text-slate-400 dark:text-gray-500 text-[11px] shrink-0">
                  ·
                </span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-gray-400 truncate shrink-[3]">
                  {song.artist}
                </span>
              </>
            )}
          </span>
        </button>

        {subtitleParts.length > 0 && (
          <div className="pl-[34px] text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5 flex-wrap tabular-nums">
            {subtitleParts.map((part, pIdx) => (
              <React.Fragment key={pIdx}>
                {pIdx > 0 && <span aria-hidden="true">·</span>}
                {part}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Right quick affordances */}
      <div className="flex items-center gap-1 shrink-0">
        {canAccessStage && (
          <button
            type="button"
            onClick={() => onLaunchLive(setlist, idx)}
            aria-label={`Lancer ${cleanTitle}`}
            title="Lancer ce chant"
            className="p-1.5 rounded-lg text-slate-400 dark:text-gray-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-all cursor-pointer"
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
            className="p-1.5 rounded-lg text-slate-400 dark:text-gray-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-all cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};



