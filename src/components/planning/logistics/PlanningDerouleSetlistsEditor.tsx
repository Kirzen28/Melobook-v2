import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { canAutoFocusSearch } from '../../../utils/autoFocusUtils';
import {
  ChevronDown,
  Clock,
  Copy,
  GripVertical,
  Link2,
  ListMusic,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Share2,
  Trash2,
  X
} from 'lucide-react';
import { PlanningMoment, Setlist, Song } from '../../../types';
import { MAX_PLANNING_MOMENTS, buildDerouleSetlistEntry, hasPlanningMomentsOrderChanged, sanitizeDerouleSetlistMoments } from '../../../utils/planningUtils';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../../../utils/chordUtils';
import { SetlistSongsPanel } from '../../SetlistSongsPanel';
import { MODAL_INPUT_CLS, MODAL_TIME_SELECT_CLS, PlanningTimeSelect } from './PlanningLocationControls';

interface PlanningDerouleSetlistsEditorProps {
  entries: PlanningMoment[];
  canEdit: boolean;
  canEditSetlists?: boolean;
  canAccessStage?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  resetKey?: string | null;
  focusedSetlistId?: string | null;
  onClearFocusedSetlist?: () => void;
  setlists: Setlist[];
  songsById?: Map<string, Song>;
  onChange: (nextEntries: PlanningMoment[]) => void;
  onCreateSetlist?: () => void;
  onLinkSetlist?: () => void;
  onLaunchLive?: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  onOpenShareSetlist?: (setlist: Setlist) => void;
  onEditSetlist?: (setlist: Setlist) => void;
  onDuplicateSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDeleteSetlist?: (setlist: Setlist) => void | Promise<void>;
}

export const PlanningDerouleSetlistsEditor: React.FC<PlanningDerouleSetlistsEditorProps> = ({
  entries,
  canEdit,
  canEditSetlists = false,
  canAccessStage = false,
  readOnly = false,
  compact = false,
  resetKey = null,
  focusedSetlistId = null,
  onClearFocusedSetlist,
  setlists,
  songsById,
  onChange,
  onCreateSetlist,
  onLinkSetlist,
  onLaunchLive,
  onOpenAddSongs,
  onOpenShareSetlist,
  onEditSetlist,
  onDuplicateSetlist,
  onDeleteSetlist
}) => {
  const orderedEntries = useMemo(() => sanitizeDerouleSetlistMoments(entries), [entries]);
  const [localEntries, setLocalEntries] = useState<PlanningMoment[]>(orderedEntries);
  const latestEntriesRef = useRef<PlanningMoment[]>(orderedEntries);
  const isDraggingRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [expandedEntryIds, setExpandedEntryIds] = useState<string[]>(() => {
    if (compact) return [];
    if (focusedSetlistId) {
      const match = orderedEntries.find((e) => e.setlistId === focusedSetlistId);
      if (match) return [match.id];
    }
    return orderedEntries.length === 1 ? [orderedEntries[0].id] : [];
  });
  const [editingTimeEntryId, setEditingTimeEntryId] = useState<string | null>(null);
  const [compactPickerOpen, setCompactPickerOpen] = useState(false);
  const [compactSearch, setCompactSearch] = useState('');
  const compactPickerRef = useRef<HTMLDivElement>(null);

  const lastResetKeyRef = useRef<string | null>(resetKey);
  const prevCountRef = useRef<number>(orderedEntries.length);

  const setlistsById = useMemo(() => new Map(setlists.map((s) => [s.id, s])), [setlists]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    latestEntriesRef.current = orderedEntries;
    setLocalEntries(orderedEntries);
  }, [orderedEntries]);

  useEffect(() => {
    if (compact) {
      setExpandedEntryIds([]);
      setEditingTimeEntryId(null);
      return;
    }

    const validIds = new Set(orderedEntries.map((e) => e.id));
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      prevCountRef.current = orderedEntries.length;
      setEditingTimeEntryId(null);
      const focused = focusedSetlistId
        ? orderedEntries.find((e) => e.setlistId === focusedSetlistId)
        : undefined;
      if (focused) {
        setExpandedEntryIds([focused.id]);
        onClearFocusedSetlist?.();
      } else if (orderedEntries.length === 1) {
        setExpandedEntryIds([orderedEntries[0].id]);
      } else {
        setExpandedEntryIds([]);
      }
      return;
    }

    if (focusedSetlistId) {
      const focused = orderedEntries.find((e) => e.setlistId === focusedSetlistId);
      if (focused) {
        setExpandedEntryIds((prev) => {
          const filtered = prev.filter((id) => validIds.has(id));
          return filtered.includes(focused.id) ? filtered : [...filtered, focused.id];
        });
        onClearFocusedSetlist?.();
        prevCountRef.current = orderedEntries.length;
        return;
      }
    }

    if (prevCountRef.current !== orderedEntries.length && orderedEntries.length === 1) {
      setExpandedEntryIds([orderedEntries[0].id]);
    } else {
      setExpandedEntryIds((prev) => prev.filter((id) => validIds.has(id)));
    }
    prevCountRef.current = orderedEntries.length;
  }, [compact, orderedEntries, resetKey, focusedSetlistId, onClearFocusedSetlist]);

  useEffect(() => {
    if (!compactPickerOpen) {
      setCompactSearch('');
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (compactPickerRef.current && !compactPickerRef.current.contains(e.target as Node)) {
        setCompactPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompactPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [compactPickerOpen]);

  const effectiveCanEdit = canEdit && !readOnly;
  const effectiveCanEditSetlists = canEditSetlists && !readOnly;

  const toggleExpand = (entryId: string) => {
    setExpandedEntryIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

  const handleReorder = (nextEntries: PlanningMoment[]) => {
    latestEntriesRef.current = nextEntries;
    setLocalEntries(nextEntries);
  };

  const handleDragStart = (entryId: string) => {
    isDraggingRef.current = true;
    setDraggingId(entryId);
  };

  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setDraggingId(null);
    if (!effectiveCanEdit) return;
    const finalEntries = latestEntriesRef.current;
    if (!hasPlanningMomentsOrderChanged(orderedEntries, finalEntries)) return;
    onChange(sanitizeDerouleSetlistMoments(finalEntries.map((m, idx) => ({ ...m, order: idx }))));
  };

  const handleUpdateTime = (entryId: string, nextTime: string) => {
    if (!effectiveCanEdit) return;
    const clean = nextTime.trim().slice(0, 20);
    const next = orderedEntries.map((entry) => {
      if (entry.id !== entryId) return entry;
      const updated = { ...entry };
      if (clean) {
        updated.startTime = clean;
      } else {
        delete updated.startTime;
      }
      return updated;
    });
    onChange(sanitizeDerouleSetlistMoments(next));
  };

  const handleRemoveFromDeroule = (entryId: string) => {
    if (!effectiveCanEdit) return;
    const next = orderedEntries
      .filter((entry) => entry.id !== entryId)
      .map((entry, idx) => ({ ...entry, order: idx }));
    onChange(next);
    if (editingTimeEntryId === entryId) {
      setEditingTimeEntryId(null);
    }
  };

  const handleCompactAddSetlist = (st: Setlist) => {
    if (!effectiveCanEdit || orderedEntries.length >= MAX_PLANNING_MOMENTS) return;
    const newEntry = buildDerouleSetlistEntry({ id: st.id, name: st.name }, orderedEntries.length);
    onChange(sanitizeDerouleSetlistMoments([...orderedEntries, newEntry]));
    setCompactPickerOpen(false);
    setCompactSearch('');
  };

  const filteredCompactSetlists = useMemo(() => {
    const q = compactSearch.trim().toLowerCase();
    const sorted = [...setlists].sort((a, b) => {
      const da = a.date || '';
      const db = b.date || '';
      if (da !== db) return db.localeCompare(da);
      return a.name.localeCompare(b.name, 'fr');
    });
    if (!q) return sorted;
    return sorted.filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        (st.directorName || '').toLowerCase().includes(q)
    );
  }, [setlists, compactSearch]);

  const totalSummary = useMemo(() => {
    let songCount = 0;
    const durationItems: Array<{ song: Song; overrideDuration?: string }> = [];
    for (const entry of orderedEntries) {
      const st = entry.setlistId ? setlistsById.get(entry.setlistId) : undefined;
      if (!st) continue;
      for (const sid of st.songIds) {
        const song = songsById?.get(sid);
        if (song) {
          songCount += 1;
          durationItems.push({ song, overrideDuration: st.songOverrides?.[sid]?.duration });
        } else if (!songsById) {
          songCount += 1;
        }
      }
    }
    const durSummary = computeSetlistDurationSummary(durationItems);
    return {
      songCount,
      durationLabel: durSummary.label || null,
      isDurationApproximate: durSummary.isApproximate
    };
  }, [orderedEntries, setlistsById, songsById]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap tabular-nums">
            <span>
              {orderedEntries.length} {orderedEntries.length > 1 ? 'setlists' : 'setlist'}
            </span>
            {!compact && totalSummary.songCount > 0 && (
              <>
                <span className="text-slate-300 dark:text-gray-600">·</span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                  {totalSummary.songCount} {totalSummary.songCount > 1 ? 'chants' : 'chant'}
                </span>
              </>
            )}
            {!compact && totalSummary.durationLabel && (
              <>
                <span className="text-slate-300 dark:text-gray-600">·</span>
                <span
                  title={totalSummary.isDurationApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                  className="text-[11px] font-mono text-slate-500 dark:text-gray-400"
                >
                  {totalSummary.durationLabel}
                </span>
              </>
            )}
          </div>
        </div>

        {effectiveCanEdit && compact && orderedEntries.length < MAX_PLANNING_MOMENTS && (
          <div ref={compactPickerRef} className="relative">
            <button
              type="button"
              onClick={() => setCompactPickerOpen((v) => !v)}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#19191F] hover:bg-slate-50 dark:hover:bg-[#22222A] text-slate-700 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              <span>Ajouter une setlist</span>
            </button>

            {compactPickerOpen && (
              <div className="absolute right-0 mt-1.5 w-72 max-w-[85vw] bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#2A2A2D] rounded-lg shadow-xl p-2 z-50 space-y-2">
                <input
                  type="text"
                  autoFocus={canAutoFocusSearch()}
                  value={compactSearch}
                  onChange={(e) => setCompactSearch(e.target.value)}
                  placeholder="Filtrer les setlists..."
                  className={MODAL_INPUT_CLS}
                />
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-[#202026]">
                  {filteredCompactSetlists.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-slate-500 dark:text-gray-400">
                      Aucune setlist disponible
                    </p>
                  ) : (
                    filteredCompactSetlists.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleCompactAddSetlist(st)}
                        className="w-full px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-[#1F1F26] rounded transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-slate-900 dark:text-white truncate">
                            {st.name}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-gray-400 truncate tabular-nums">
                            {st.songIds.length} chant{st.songIds.length > 1 ? 's' : ''}
                            {st.directorName ? ` · Dir. ${st.directorName}` : ''}
                          </span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {effectiveCanEdit && !compact && orderedEntries.length < MAX_PLANNING_MOMENTS && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onLinkSetlist && setlists.length > 0 && (
              <button
                type="button"
                onClick={onLinkSetlist}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#19191F] hover:bg-slate-50 dark:hover:bg-[#22222A] text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3 h-3 text-slate-500 dark:text-gray-400" />
                <span>Lier</span>
              </button>
            )}
            {onCreateSetlist && (
              <button
                type="button"
                onClick={onCreateSetlist}
                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Nouvelle setlist</span>
              </button>
            )}
          </div>
        )}
      </div>

      {localEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#2A2A32] bg-[#F8FAFC]/60 dark:bg-[#16161B]/60 p-5 text-center space-y-2.5">
          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#22222A] flex items-center justify-center mx-auto">
            <ListMusic className="w-4 h-4 text-slate-400 dark:text-gray-500" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
              {compact ? 'Aucune setlist existante ajoutée' : 'Aucune setlist dans le déroulé'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-gray-400">
              {compact
                ? 'Ajoutez des setlists existantes pour composer le déroulé louange.'
                : 'Ajoutez ou liez une ou plusieurs setlists pour structurer la louange.'}
            </p>
          </div>
          {effectiveCanEdit && !compact && (onCreateSetlist || (onLinkSetlist && setlists.length > 0)) && (
            <div className="flex items-center justify-center gap-2 flex-wrap pt-0.5">
              {onCreateSetlist && (
                <button
                  type="button"
                  onClick={onCreateSetlist}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer une setlist</span>
                </button>
              )}
              {onLinkSetlist && setlists.length > 0 && (
                <button
                  type="button"
                  onClick={onLinkSetlist}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Lier une setlist</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <Reorder.Group
          axis="y"
          as="div"
          values={localEntries}
          onReorder={handleReorder}
          className={
            compact
              ? 'divide-y divide-slate-200 dark:divide-[#24242C] border border-slate-200 dark:border-[#25252E] rounded-xl bg-white dark:bg-[#141418] overflow-visible'
              : 'space-y-3 overflow-visible'
          }
        >
          {localEntries.map((entry, idx) => {
            const linkedSetlist = entry.setlistId ? setlistsById.get(entry.setlistId) : undefined;
            const isExpanded = !compact && expandedEntryIds.includes(entry.id);

            return (
              <SortableDerouleSetlistRow
                key={entry.id}
                entry={entry}
                idx={idx}
                compact={compact}
                readOnly={readOnly}
                canEdit={effectiveCanEdit}
                canEditSetlists={effectiveCanEditSetlists}
                canAccessStage={canAccessStage}
                showHandle={effectiveCanEdit && localEntries.length > 1}
                canDrag={effectiveCanEdit && localEntries.length > 1 && editingTimeEntryId === null}
                isDragging={draggingId === entry.id}
                isExpanded={isExpanded}
                isEditingTime={editingTimeEntryId === entry.id}
                linkedSetlist={linkedSetlist}
                songsById={songsById}
                onToggleExpand={() => toggleExpand(entry.id)}
                onToggleEditTime={() =>
                  setEditingTimeEntryId((prev) => (prev === entry.id ? null : entry.id))
                }
                onCloseEditTime={() => setEditingTimeEntryId(null)}
                onUpdateTime={(nextTime) => handleUpdateTime(entry.id, nextTime)}
                onRemoveFromDeroule={() => handleRemoveFromDeroule(entry.id)}
                onLaunchLive={onLaunchLive}
                onOpenAddSongs={onOpenAddSongs}
                onOpenShareSetlist={onOpenShareSetlist}
                onEditSetlist={onEditSetlist}
                onDuplicateSetlist={onDuplicateSetlist}
                onDeleteSetlist={onDeleteSetlist}
                onDragStart={() => handleDragStart(entry.id)}
                onDragEnd={handleDragEnd}
              />
            );
          })}
        </Reorder.Group>
      )}
    </div>
  );
};

interface SortableDerouleSetlistRowProps {
  entry: PlanningMoment;
  idx: number;
  compact: boolean;
  readOnly: boolean;
  canEdit: boolean;
  canEditSetlists: boolean;
  canAccessStage: boolean;
  showHandle: boolean;
  canDrag: boolean;
  isDragging: boolean;
  isExpanded: boolean;
  isEditingTime: boolean;
  linkedSetlist?: Setlist;
  songsById?: Map<string, Song>;
  onToggleExpand: () => void;
  onToggleEditTime: () => void;
  onCloseEditTime: () => void;
  onUpdateTime: (nextTime: string) => void;
  onRemoveFromDeroule: () => void;
  onLaunchLive?: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  onOpenShareSetlist?: (setlist: Setlist) => void;
  onEditSetlist?: (setlist: Setlist) => void;
  onDuplicateSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDeleteSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const SortableDerouleSetlistRow: React.FC<SortableDerouleSetlistRowProps> = ({
  entry,
  idx,
  compact,
  readOnly,
  canEdit,
  canEditSetlists,
  canAccessStage,
  showHandle,
  canDrag,
  isDragging,
  isExpanded,
  isEditingTime,
  linkedSetlist,
  songsById,
  onToggleExpand,
  onToggleEditTime,
  onCloseEditTime,
  onUpdateTime,
  onRemoveFromDeroule,
  onLaunchLive,
  onOpenAddSongs,
  onOpenShareSetlist,
  onEditSetlist,
  onDuplicateSetlist,
  onDeleteSetlist,
  onDragStart,
  onDragEnd
}) => {
  const dragControls = useDragControls();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmDelete(false);
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const title = linkedSetlist?.name || entry.setlistName || entry.label || 'Setlist';
  const resolvedSongs = useMemo(() => {
    if (!linkedSetlist) return [];
    return linkedSetlist.songIds
      .map((sid) => songsById?.get(sid))
      .filter((s): s is Song => Boolean(s));
  }, [linkedSetlist, songsById]);

  const songCount = linkedSetlist
    ? songsById
      ? resolvedSongs.length
      : linkedSetlist.songIds.length
    : 0;

  const durationSummary = useMemo(
    () =>
      computeSetlistDurationSummary(
        resolvedSongs.map((s) => ({
          song: s,
          overrideDuration: linkedSetlist?.songOverrides?.[s.id]?.duration
        }))
      ),
    [resolvedSongs, linkedSetlist?.songOverrides]
  );
  const durationLabel = durationSummary.label || null;
  const directorLabel = linkedSetlist?.directorName?.trim() || null;

  const hasOverflowActions = Boolean(
    !compact &&
      (canEdit ||
        (linkedSetlist && (canEditSetlists || onOpenShareSetlist)))
  );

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
        compact
          ? isDragging
            ? 'relative z-20 bg-white dark:bg-[#1C1C23] shadow-lg ring-1 ring-blue-500/40 rounded-lg'
            : 'transition-colors'
          : isDragging
            ? 'relative z-20 rounded-xl border border-blue-500/60 bg-white dark:bg-[#181820] shadow-xl ring-1 ring-blue-500/40'
            : 'rounded-xl border border-slate-200/90 dark:border-[#292934] bg-white dark:bg-[#101014] shadow-xs transition-colors'
      }
    >
      <div
        className={
          compact
            ? 'px-2.5 py-2 flex items-center justify-between gap-2'
            : `px-3.5 py-3 bg-[#EDF1F5] dark:bg-[#1E202B] border-l-4 border-l-blue-600 dark:border-l-blue-500 ${
                isExpanded
                  ? 'rounded-t-[11px] border-b border-slate-300/90 dark:border-[#2E3040]'
                  : 'rounded-[11px]'
              }`
        }
      >
        {compact ? (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {showHandle && (
                <button
                  type="button"
                  disabled={!canDrag}
                  onPointerDown={
                    canDrag
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          dragControls.start(e);
                        }
                      : undefined
                  }
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Réorganiser « ${title} »`}
                  className={`p-0.5 rounded shrink-0 ${
                    canDrag
                      ? 'text-slate-300 dark:text-gray-600 hover:text-slate-600 dark:hover:text-gray-300 cursor-grab active:cursor-grabbing touch-none'
                      : 'text-slate-200 dark:text-gray-700 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="font-mono text-[11px] font-semibold text-slate-400 dark:text-gray-500 tabular-nums shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate tabular-nums">
                  {songCount} chant{songCount > 1 ? 's' : ''}
                  {directorLabel ? ` · Dir. ${directorLabel}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && (
                <div className="w-24">
                  <PlanningTimeSelect
                    value={entry.startTime || ''}
                    onChange={onUpdateTime}
                    emptyLabel="Horaire"
                    ariaLabel={`Horaire pour ${title}`}
                    className={MODAL_TIME_SELECT_CLS}
                  />
                </div>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onRemoveFromDeroule}
                  title="Retirer du déroulé"
                  aria-label={`Retirer « ${title} » du déroulé`}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center sm:items-start gap-x-2 gap-y-2 sm:gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              {showHandle && (
                <button
                  type="button"
                  disabled={!canDrag}
                  onPointerDown={
                    canDrag
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          dragControls.start(e);
                        }
                      : undefined
                  }
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Réorganiser « ${title} » par glisser-déposer`}
                  title="Glisser pour réorganiser"
                  className={`p-1 -ml-1 rounded-md border shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    canDrag
                      ? 'border-slate-200/80 dark:border-[#2C2C38] bg-white/70 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-100 hover:bg-white dark:hover:bg-[#262632] cursor-grab active:cursor-grabbing touch-none'
                      : 'border-transparent text-slate-300 dark:text-gray-700 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
              >
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-600/12 dark:bg-blue-500/20 border border-blue-600/30 dark:border-blue-400/35 text-blue-700 dark:text-blue-300 text-[10px] font-bold tracking-tight shrink-0 tabular-nums whitespace-nowrap">
                  Setlist {String(idx + 1).padStart(2, '0')}
                </span>
                {entry.startTime && (
                  <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                    {entry.startTime}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {linkedSetlist && canAccessStage && songCount > 0 && onLaunchLive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLaunchLive(linkedSetlist, 0);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/30 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Live</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                aria-label={isExpanded ? `Replier « ${title} »` : `Déplier « ${title} »`}
                title={isExpanded ? 'Replier' : 'Voir les chants'}
                className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-[#2C2C38] bg-white/80 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22222C] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {hasOverflowActions && (
                <div ref={menuRef} className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen((v) => !v);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label={`Actions pour « ${title} »`}
                    className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-[#2C2C38] bg-white/80 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22222C] inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1 w-52 bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#2A2A32] rounded-lg shadow-xl py-1 z-40 text-xs"
                    >
                        {linkedSetlist && canEditSetlists && onOpenAddSongs && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenAddSongs(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Ajouter des chants</span>
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onToggleEditTime();
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{entry.startTime ? "Modifier l'horaire" : 'Ajouter un horaire'}</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onEditSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onEditSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            <span>Modifier les infos</span>
                          </button>
                        )}
                        {linkedSetlist && onOpenShareSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenShareSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Partager / PDF</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onDuplicateSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              void onDuplicateSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            <span>Dupliquer la setlist</span>
                          </button>
                        )}
                        {(canEdit || (linkedSetlist && canEditSetlists && onDeleteSetlist)) && (
                          <div className="my-1 border-t border-slate-200 dark:border-[#24242C]" />
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onRemoveFromDeroule();
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5 text-slate-400" />
                            <span>Retirer du déroulé</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onDeleteSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              if (confirmDelete) {
                                setMenuOpen(false);
                                setConfirmDelete(false);
                                void onDeleteSetlist(linkedSetlist);
                              } else {
                                setConfirmDelete(true);
                              }
                            }}
                            className={`w-full px-3 py-1.5 text-left flex items-center gap-2 cursor-pointer ${
                              confirmDelete
                                ? 'bg-rose-600 text-white font-semibold'
                                : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{confirmDelete ? 'Confirmer la suppression' : 'Supprimer la setlist'}</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              className={`col-span-2 sm:col-span-1 ${
                showHandle ? 'sm:pl-7' : ''
              } w-full text-left space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md`}
            >
              <div className="sm:hidden text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-x-1.5 gap-y-0.5 flex-wrap tabular-nums">
                {directorLabel ? (
                  <span className="text-slate-700 dark:text-gray-300 font-medium truncate">
                    Dir. {directorLabel}
                  </span>
                ) : (
                  <span>Aucune direction</span>
                )}
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="text-slate-300 dark:text-gray-600">
                    ·
                  </span>
                  <span>
                    {songCount} {songCount > 1 ? 'chants' : 'chant'}
                  </span>
                </span>
                {durationLabel && (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span aria-hidden="true" className="text-slate-300 dark:text-gray-600">
                      ·
                    </span>
                    <span
                      title={durationSummary.isApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                      className="font-mono"
                    >
                      {durationLabel}
                    </span>
                  </span>
                )}
              </div>
            </button>
          </div>

          {isEditingTime && canEdit && (
              <div className="pl-6 flex items-center gap-2 pt-0.5">
                <span className="text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                  Horaire :
                </span>
                <div className="w-32">
                  <PlanningTimeSelect
                    value={entry.startTime || ''}
                    onChange={(nextTime) => {
                      onUpdateTime(nextTime);
                      onCloseEditTime();
                    }}
                    emptyLabel="Aucun horaire"
                    ariaLabel={`Horaire pour ${title}`}
                    className={MODAL_TIME_SELECT_CLS}
                  />
                </div>
                {entry.startTime && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateTime('');
                      onCloseEditTime();
                    }}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseEditTime}
                  aria-label="Fermer"
                  className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer ml-auto"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {!compact && isExpanded && (
        <div className="rounded-b-xl bg-white dark:bg-[#101014]">
          {linkedSetlist ? (
            <SetlistSongsPanel
              setlist={linkedSetlist}
              onLaunchLive={(st, songIdx) => onLaunchLive?.(st, songIdx)}
              onOpenAddSongs={canEditSetlists ? onOpenAddSongs : undefined}
              readOnly={readOnly}
              hideLaunchLive={true}
              hideHeaderMeta={false}
              variant="deroule"
            />
          ) : (
            <div className="px-4 py-4 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Cette setlist n’est plus disponible.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={onRemoveFromDeroule}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
                >
                  Retirer du déroulé
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Reorder.Item>
  );
};
