import React, { useEffect, useRef, useState } from 'react';
import { BiblePassageData, Setlist, Song } from '../../types';
import {
  MediaPresentationState,
  PresentationQueueItem,
  clampMediaPageIndex,
  getMediaActiveUrl,
  getMediaPageCount,
} from '../../utils/presentationUtils';
import { ACCEPT_MEDIA_FILES, isExternalFileDrag } from '../../utils/mediaImportUtils';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Film,
  GripVertical,
  Image as ImageIcon,
  ListMusic,
  Loader2,
  Lock,
  Music,
  Plus,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { safeStorageRemove, safeStorageSet } from '../../utils/safeStorage';

export interface PresentationQueuePanelProps {
  activeSongIndex: number;
  dragOverIndex: number | null;
  draggedIndex: number | null;
  handleAddSetlist: (setlistId: string) => void;
  handleDragOver: (e: React.DragEvent, index: number) => void;
  handleDragStart: (e: React.DragEvent, index: number) => void;
  handleDrop: (e: React.DragEvent, targetIndex: number) => void;
  handleMoveSetlist: (setlistName: string, setlistId: string | undefined, direction: 'up' | 'down') => void;
  handleMoveSong: (index: number, direction: 'up' | 'down') => void;
  handleRemoveSetlistFromQueue: (setlistName: string, setlistId?: string) => void;
  handleRemoveSong: (indexToRemove: number) => void;
  handleSetlistDragStart: (e: React.DragEvent, setlistName: string, setlistId?: string) => void;
  isQueueCollapsed: boolean;
  isSetlistDropdownOpen: boolean;
  liveDirectBible: BiblePassageData | null;
  liveDirectMedia: MediaPresentationState | null;
  queueItems: PresentationQueueItem[];
  queuedSetlistIds: Set<string>;
  setActivePupitreTab: React.Dispatch<React.SetStateAction<'songs' | 'bible' | 'media'>>;
  setActiveSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setActiveSongIndex: React.Dispatch<React.SetStateAction<number>>;
  setDragOverIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setDraggedIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setIsAddSongModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBlackout: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSetlistDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTextHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setLiveDirectBible: React.Dispatch<React.SetStateAction<BiblePassageData | null>>;
  setLiveDirectMedia: React.Dispatch<React.SetStateAction<MediaPresentationState | null>>;
  setQueueItems: React.Dispatch<React.SetStateAction<PresentationQueueItem[]>>;
  setSongModalSearch: React.Dispatch<React.SetStateAction<string>>;
  setlistDropdownRef: React.RefObject<HTMLDivElement>;
  setlists: Setlist[];
  songsById: Map<string, Song>;
  toggleQueueCollapse: () => void;
  visibleQueueCount: number;
  onImportFilesToQueue?: (files: File[], insertAtIndex?: number) => void | Promise<void>;
  isImportingMedia?: boolean;
  importProgressLabel?: string | null;
}

export const PresentationQueuePanel: React.FC<PresentationQueuePanelProps> = ({
  activeSongIndex,
  dragOverIndex,
  draggedIndex,
  handleAddSetlist,
  handleDragOver,
  handleDragStart,
  handleDrop,
  handleMoveSetlist,
  handleMoveSong,
  handleRemoveSetlistFromQueue,
  handleRemoveSong,
  handleSetlistDragStart,
  isQueueCollapsed,
  isSetlistDropdownOpen,
  liveDirectBible,
  liveDirectMedia,
  queueItems,
  queuedSetlistIds,
  setActivePupitreTab,
  setActiveSlideIndex,
  setActiveSongIndex,
  setDragOverIndex,
  setDraggedIndex,
  setIsAddSongModalOpen,
  setIsBlackout,
  setIsSetlistDropdownOpen,
  setIsTextHidden,
  setLiveDirectBible,
  setLiveDirectMedia,
  setQueueItems,
  setSongModalSearch,
  setlistDropdownRef,
  setlists,
  songsById,
  toggleQueueCollapse,
  visibleQueueCount,
  onImportFilesToQueue,
  isImportingMedia = false,
  importProgressLabel = null,
}) => {
  const activeItemRef = useRef<HTMLDivElement | null>(null);
  const fileDragDepthRef = useRef<number>(0);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [isSetlistsExpanded, setIsSetlistsExpanded] = useState(false);

  useEffect(() => {
    if (!isSetlistDropdownOpen) setIsSetlistsExpanded(false);
  }, [isSetlistDropdownOpen]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeSongIndex, liveDirectBible, liveDirectMedia?.url]);

  const handleQueueFileDragEnter = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    fileDragDepthRef.current += 1;
    setIsFileDragOver(true);
  };

  const handleQueueFileDragOver = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isFileDragOver) {
      setIsFileDragOver(true);
    }
  };

  const handleQueueFileDragLeave = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) {
      setIsFileDragOver(false);
      setDragOverIndex(null);
    }
  };

  const handleQueueFileDrop = (e: React.DragEvent, insertAtIndex?: number) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    fileDragDepthRef.current = 0;
    setIsFileDragOver(false);
    setDragOverIndex(null);
    const droppedFiles: File[] = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      void onImportFilesToQueue(droppedFiles, insertAtIndex);
    }
  };

  return (
    <aside
      onDragEnter={handleQueueFileDragEnter}
      onDragOver={handleQueueFileDragOver}
      onDragLeave={handleQueueFileDragLeave}
      onDrop={(e) => handleQueueFileDrop(e)}
      className={`relative bg-white dark:bg-[#121215] border rounded-2xl shadow-sm flex flex-col lg:flex-1 lg:min-h-0 transition-colors ${
        isFileDragOver
          ? 'border-dashed border-purple-500 ring-2 ring-purple-500/30'
          : 'border-slate-200 dark:border-[#222228]'
      } ${isQueueCollapsed ? 'shrink-0' : ''}`}
    >
      {/* Compact single-row header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-200 dark:border-[#202028] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold text-slate-800 dark:text-gray-200 uppercase tracking-wide truncate">
            File
          </span>
          {visibleQueueCount > 0 && (
            <span className="text-[11px] font-mono font-semibold tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
              · {visibleQueueCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0" ref={setlistDropdownRef}>
          {/* Unified + Ajouter quick-add dropdown (Setlist, Chant libre, Bible, Média) */}
          <div className="relative">
            {onImportFilesToQueue && (
              <input
                ref={quickFileInputRef}
                type="file"
                multiple
                accept={ACCEPT_MEDIA_FILES}
                className="hidden"
                onChange={(e) => {
                  const files: File[] = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (files.length > 0) void onImportFilesToQueue(files);
                }}
              />
            )}

            <button
              type="button"
              onClick={() => setIsSetlistDropdownOpen((prev) => !prev)}
              aria-expanded={isSetlistDropdownOpen}
              aria-haspopup="menu"
              className={`h-7 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isSetlistDropdownOpen
                  ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                  : 'bg-slate-50 dark:bg-[#17171F] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border-slate-300 dark:border-[#2B2B38] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Ajout rapide à la file : Setlist, Chant libre, Bible ou Média"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Ajouter</span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform ${
                  isSetlistDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSetlistDropdownOpen && (
              <div
                role="menu"
                aria-label="Ajout rapide à la file de projection"
                className="absolute right-0 top-full mt-1.5 bg-white dark:bg-[#14141B] border border-slate-300 dark:border-[#2B2B38] rounded-xl shadow-2xl p-1.5 z-50 w-72 max-w-[calc(100vw-2rem)] animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-1"
              >
                <div className="px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Ajout rapide
                </div>

                {/* 1. Setlist (dépliable) */}
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={isSetlistsExpanded}
                  onClick={() => setIsSetlistsExpanded((prev) => !prev)}
                  className={`w-full h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isSetlistsExpanded
                      ? 'bg-blue-50 dark:bg-blue-950/35 border-blue-500/45 text-blue-700 dark:text-blue-200'
                      : 'bg-slate-50 dark:bg-[#191923] border-slate-200 dark:border-[#262634] hover:bg-blue-50 dark:hover:bg-blue-950/25 hover:border-blue-500/35 text-slate-800 dark:text-gray-100'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Setlist</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                      {setlists.length}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 dark:text-gray-400 transition-transform ${
                        isSetlistsExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </span>
                </button>

                {isSetlistsExpanded && (
                  <div className="space-y-0.5 max-h-52 overflow-y-auto custom-scrollbar pl-2 pr-0.5 py-0.5 border-l-2 border-blue-500/25 ml-2">
                    {setlists.length === 0 ? (
                      <div className="px-2.5 py-3 text-center text-xs text-slate-500 dark:text-gray-500">
                        Aucune setlist disponible
                      </div>
                    ) : (
                      setlists.map((st) => {
                        const validCount = (st.songIds || []).filter((id) => songsById.has(id)).length;
                        const isEmpty = validCount === 0;
                        const isQueued = queuedSetlistIds.has(st.id);

                        return (
                          <button
                            key={st.id}
                            type="button"
                            role="menuitem"
                            disabled={isEmpty}
                            onClick={() => {
                              handleAddSetlist(st.id);
                              setIsSetlistDropdownOpen(false);
                            }}
                            className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 group border ${
                              isEmpty
                                ? 'opacity-45 cursor-not-allowed border-transparent text-slate-400 dark:text-gray-500'
                                : isQueued
                                ? 'bg-emerald-500/5 hover:bg-blue-600/15 border-emerald-500/20 hover:border-blue-500/40 text-slate-900 dark:text-gray-100 cursor-pointer'
                                : 'border-transparent hover:bg-blue-600/15 hover:border-blue-500/35 text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                            }`}
                            title={
                              isEmpty
                                ? 'Setlist vide'
                                : `Ajouter les ${validCount} chant${validCount > 1 ? 's' : ''} de « ${st.name} »`
                            }
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold truncate leading-tight">{st.name}</div>
                              <div className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                                {validCount} chant{validCount > 1 ? 's' : ''}
                                {st.date ? ` · ${st.date.split('-').reverse().join('/')}` : ''}
                              </div>
                            </div>

                            <div className="shrink-0">
                              {isEmpty ? (
                                <span className="text-[10px] text-slate-400 dark:text-gray-500">Vide</span>
                              ) : isQueued ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 group-hover:text-blue-700 dark:group-hover:text-blue-300">
                                  <Check className="w-3 h-3 group-hover:hidden" />
                                  <Plus className="w-3 h-3 hidden group-hover:block" />
                                </span>
                              ) : (
                                <Plus className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 group-hover:text-blue-700 dark:group-hover:text-blue-400" />
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {/* 2. Chant libre */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsSetlistDropdownOpen(false);
                    setSongModalSearch('');
                    setIsAddSongModalOpen(true);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 border bg-slate-50 dark:bg-[#191923] border-slate-200 dark:border-[#262634] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-500/40 text-slate-800 dark:text-gray-100 hover:text-emerald-800 dark:hover:text-emerald-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Music className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">Chant libre</span>
                </button>

                {/* 3. Passage biblique */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsSetlistDropdownOpen(false);
                    setActivePupitreTab('bible');
                  }}
                  className="w-full h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 border bg-slate-50 dark:bg-[#191923] border-slate-200 dark:border-[#262634] hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:border-amber-500/40 text-slate-800 dark:text-gray-100 hover:text-amber-800 dark:hover:text-amber-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Passage biblique</span>
                </button>

                {/* 4. Média (onglet + import direct) */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsSetlistDropdownOpen(false);
                      setActivePupitreTab('media');
                    }}
                    className="flex-1 h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 border bg-slate-50 dark:bg-[#191923] border-slate-200 dark:border-[#262634] hover:bg-purple-50 dark:hover:bg-purple-950/30 hover:border-purple-500/40 text-slate-800 dark:text-gray-100 hover:text-purple-800 dark:hover:text-purple-200 transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                  >
                    <Film className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span className="truncate">Média</span>
                  </button>
                  {onImportFilesToQueue && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsSetlistDropdownOpen(false);
                        quickFileInputRef.current?.click();
                      }}
                      className="h-9 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-purple-500/35 bg-purple-50 dark:bg-purple-950/30 hover:bg-purple-100 dark:hover:bg-purple-950/50 text-purple-700 dark:text-purple-300 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                      title="Importer un média (image, vidéo, PDF, audio) directement dans la file"
                    >
                      <Upload className="w-3 h-3 shrink-0" />
                      <span>Importer</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mobile collapse toggle (desktop always expanded in its own column) */}
          <button
            type="button"
            onClick={toggleQueueCollapse}
            aria-label={isQueueCollapsed ? 'Dérouler la file' : 'Enrouler la file'}
            className="lg:hidden w-7 h-7 rounded-lg bg-slate-50 dark:bg-[#17171F] border border-slate-300 dark:border-[#2B2B38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            {isQueueCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Scrollable queue body (always open on lg+, collapsible on mobile) */}
      <div className={`${isQueueCollapsed ? 'hidden lg:flex' : 'flex'} relative flex-col flex-1 min-h-0`}>
        {isImportingMedia && (
          <div className="mx-2 mt-2 px-2.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-500/35 flex items-center gap-2 text-[11px] font-medium text-purple-800 dark:text-purple-200 shrink-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="truncate">{importProgressLabel || 'Import dans la file…'}</span>
          </div>
        )}

        {isFileDragOver && visibleQueueCount === 0 && (
          <div className="pointer-events-none absolute inset-2 z-20 rounded-xl border-2 border-dashed border-purple-500 bg-purple-500/10 flex flex-col items-center justify-center gap-1.5 text-center p-4">
            <Upload className="w-6 h-6 text-purple-600 dark:text-purple-300" />
            <span className="text-xs font-bold text-purple-900 dark:text-purple-100">
              Déposer PDF, image ou vidéo
            </span>
            <span className="text-[10px] text-purple-700 dark:text-purple-300">
              Ajout direct à la file de projection
            </span>
          </div>
        )}

        {isFileDragOver && visibleQueueCount > 0 && dragOverIndex === null && (
          <div className="pointer-events-none mx-2 mt-2 px-2.5 py-1.5 rounded-lg border border-dashed border-purple-500 bg-purple-500/10 text-[11px] font-semibold text-purple-800 dark:text-purple-200 flex items-center justify-center gap-1.5 shrink-0">
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Relâchez pour ajouter à la file</span>
          </div>
        )}

        {visibleQueueCount === 0 ? (
          <div className="text-center py-8 px-4 text-slate-500 dark:text-gray-500 text-xs flex-1 flex flex-col items-center justify-center gap-1.5">
            <ListMusic className="w-6 h-6 opacity-35 text-blue-600 dark:text-blue-400" />
            <span className="font-medium text-slate-700 dark:text-gray-300">File vide</span>
            <p className="text-[11px] leading-snug">
              Cliquez sur « + Ajouter » ou déposez un fichier PDF, image ou vidéo.
            </p>
          </div>
        ) : (
          <div className="overflow-y-auto custom-scrollbar p-2 space-y-1 flex-1 min-h-0 max-lg:max-h-[360px]">
            {(() => {
              const visibleEntries = queueItems
                .map((item, rawIdx) => {
                  const isBible = item.type === 'bible' && Boolean(item.bibleData);
                  const isMedia = item.type === 'media' && Boolean(item.mediaData);
                  const song = !isBible && !isMedia && item.songId ? songsById.get(item.songId) || null : null;
                  if (!isBible && !isMedia && !song) return null;
                  return { item, idx: rawIdx, isBible, isMedia, song };
                })
                .filter(
                  (
                    e
                  ): e is {
                    item: PresentationQueueItem;
                    idx: number;
                    isBible: boolean;
                    isMedia: boolean;
                    song: Song | null;
                  } => e !== null
                );

              return visibleEntries.map(({ item, idx, isBible, isMedia, song }, visibleIdx) => {
                const isSetlistSong = !isBible && !isMedia && Boolean(item.setlistId);
                const isIndividualItem = isBible || isMedia || !item.setlistId;
                const prevItem = visibleIdx > 0 ? visibleEntries[visibleIdx - 1].item : null;
                const isFirstOfSetlist =
                  isSetlistSong &&
                  (!prevItem ||
                    prevItem.type === 'bible' ||
                    prevItem.type === 'media' ||
                    prevItem.setlistId !== item.setlistId);

                const isActive = isMedia
                  ? Boolean(liveDirectMedia?.isActive && idx === activeSongIndex)
                  : idx === activeSongIndex && !liveDirectBible && !liveDirectMedia?.isActive;
                const isBeingDragged = draggedIndex === idx;
                const isDraggedOver = dragOverIndex === idx;

                let canSetlistMoveUp = false;
                let canSetlistMoveDown = false;
                if (isFirstOfSetlist) {
                  canSetlistMoveUp = idx > 0;
                  let setlistEndIdx = idx;
                  while (setlistEndIdx < queueItems.length - 1) {
                    const nextIt = queueItems[setlistEndIdx + 1];
                    const same = item.setlistId
                      ? nextIt.setlistId === item.setlistId
                      : nextIt.setlistName === item.setlistName;
                    if (same) setlistEndIdx++;
                    else break;
                  }
                  canSetlistMoveDown = setlistEndIdx < queueItems.length - 1;
                }
                const isSetlistMovable = canSetlistMoveUp || canSetlistMoveDown;

                const rowTitle = isBible
                  ? item.bibleData!.referenceText
                  : isMedia
                  ? item.mediaData!.title
                  : song!.title;

                const rowTooltip = isBible
                  ? `${item.bibleData!.referenceText} (${item.bibleData!.version})`
                  : isMedia
                  ? `${item.mediaData!.title} (${item.mediaData!.source} · ${item.mediaData!.type})`
                  : song!.artist
                  ? `${song!.title} — ${song!.artist}`
                  : song!.title;

                return (
                  <React.Fragment key={item.uid}>
                    {isFirstOfSetlist && (
                      <div
                        draggable={isSetlistMovable}
                        onDragStart={(e) => {
                          if (isSetlistMovable) handleSetlistDragStart(e, item.setlistName, item.setlistId);
                        }}
                        onDragOver={(e) => {
                          if (isExternalFileDrag(e.dataTransfer)) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'copy';
                            setDragOverIndex(idx);
                            return;
                          }
                          handleDragOver(e, idx);
                        }}
                        onDrop={(e) => {
                          if (isExternalFileDrag(e.dataTransfer)) {
                            handleQueueFileDrop(e, idx);
                            return;
                          }
                          handleDrop(e, idx);
                        }}
                        className="flex items-center justify-between gap-1.5 px-2 pt-2.5 pb-1 first:pt-1 group/setlist"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isSetlistMovable && (
                            <span
                              className="cursor-grab active:cursor-grabbing text-slate-400 dark:text-gray-500 hover:text-slate-700 dark:hover:text-gray-300 shrink-0"
                              title="Glisser pour déplacer toute la setlist"
                            >
                              <GripVertical className="w-3 h-3" />
                            </span>
                          )}
                          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 truncate">
                            {item.setlistName}
                          </span>
                          <span
                            className="text-slate-400 dark:text-gray-500 shrink-0 cursor-help"
                            title="Ordre des chants géré par la setlist"
                          >
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {isSetlistMovable && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveSetlist(item.setlistName, item.setlistId, 'up');
                                }}
                                disabled={!canSetlistMoveUp}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222B] disabled:opacity-20 cursor-pointer transition-colors"
                                title="Monter toute la setlist"
                                aria-label="Monter toute la setlist"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveSetlist(item.setlistName, item.setlistId, 'down');
                                }}
                                disabled={!canSetlistMoveDown}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222B] disabled:opacity-20 cursor-pointer transition-colors"
                                title="Descendre toute la setlist"
                                aria-label="Descendre toute la setlist"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSetlistFromQueue(item.setlistName, item.setlistId);
                            }}
                            className="text-[10px] font-medium text-slate-400 dark:text-gray-500 hover:text-rose-700 dark:hover:text-rose-400 px-1 py-0.5 rounded hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title={`Retirer la setlist « ${item.setlistName} »`}
                          >
                            Retirer
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      ref={isActive ? activeItemRef : null}
                      draggable={isIndividualItem}
                      onDragStart={(e) => {
                        if (isIndividualItem) handleDragStart(e, idx);
                      }}
                      onDragOver={(e) => {
                        if (isExternalFileDrag(e.dataTransfer)) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          setDragOverIndex(idx);
                          return;
                        }
                        handleDragOver(e, idx);
                      }}
                      onDrop={(e) => {
                        if (isExternalFileDrag(e.dataTransfer)) {
                          handleQueueFileDrop(e, idx);
                          return;
                        }
                        handleDrop(e, idx);
                      }}
                      onDragEnd={() => {
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onClick={() => {
                        if (isMedia && item.mediaData) {
                          const targetPageIdx =
                            item.mediaData.type === 'pdf'
                              ? clampMediaPageIndex(item.mediaData, item.mediaData.pageIndex ?? 0)
                              : 0;
                          const activeMedia: MediaPresentationState = {
                            ...item.mediaData,
                            isActive: true,
                            ...(item.mediaData.type === 'pdf'
                              ? {
                                  pageIndex: targetPageIdx,
                                  pageCount: getMediaPageCount(item.mediaData),
                                  url: getMediaActiveUrl(item.mediaData, targetPageIdx),
                                }
                              : {}),
                          };
                          setLiveDirectBible(null);
                          setLiveDirectMedia(activeMedia);
                          try {
                            safeStorageSet('presentation_media_active', JSON.stringify(activeMedia));
                          } catch {}
                          setActiveSongIndex(idx);
                          setActiveSlideIndex(targetPageIdx);
                          setIsBlackout(false);
                          setIsTextHidden(false);
                          setActivePupitreTab('media');
                        } else {
                          setLiveDirectBible(null);
                          setLiveDirectMedia(null);
                          try {
                            safeStorageRemove('presentation_media_active');
                          } catch {}
                          setActiveSongIndex(idx);
                          setActiveSlideIndex(0);
                          setIsBlackout(false);
                          setIsTextHidden(false);
                          setActivePupitreTab('songs');
                        }
                      }}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border transition-colors cursor-pointer group select-none ${
                        isBeingDragged ? 'opacity-40 border-dashed border-gray-500' : ''
                      } ${
                        isDraggedOver
                          ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-400'
                          : ''
                      } ${
                        isActive
                          ? isBible
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/70 text-slate-900 dark:text-white'
                            : isMedia
                            ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500/70 text-slate-900 dark:text-white'
                            : 'bg-blue-50 dark:bg-blue-950/45 border-blue-500/70 text-slate-900 dark:text-white'
                          : 'bg-transparent hover:bg-slate-100 dark:hover:bg-[#1B1B22] border-transparent text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={rowTooltip}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold font-mono tabular-nums shrink-0 ${
                            isActive
                              ? isBible
                                ? 'bg-amber-500 text-black'
                                : isMedia
                                ? 'bg-purple-600 text-white'
                                : 'bg-blue-600 text-white'
                              : isBible
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : isMedia
                              ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                              : isIndividualItem
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-[#1E1E26] text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          {visibleIdx + 1}
                        </span>

                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {isBible && (
                            <BookOpen className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                          {isMedia &&
                            (item.mediaData!.type === 'pdf' ? (
                              <FileText className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                            ) : item.mediaData!.type === 'image' ? (
                              <ImageIcon className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                            ) : item.mediaData!.type === 'audio' ? (
                              <Volume2 className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                            ) : (
                              <Film className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                            ))}
                          <span
                            className={`text-xs truncate leading-snug ${
                              isActive ? 'font-bold' : 'font-medium'
                            }`}
                          >
                            {rowTitle}
                          </span>
                          {isMedia && item.mediaData!.type === 'pdf' && getMediaPageCount(item.mediaData!) > 1 && (
                            <span className="text-[10px] font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-300 shrink-0">
                              {isActive
                                ? `${clampMediaPageIndex(item.mediaData!, liveDirectMedia?.pageIndex ?? item.mediaData!.pageIndex ?? 0) + 1}/${getMediaPageCount(item.mediaData!)}`
                                : `${getMediaPageCount(item.mediaData!)} p.`}
                            </span>
                          )}
                          {!isBible && !isMedia && isIndividualItem && (
                            <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                              Libre
                            </span>
                          )}
                        </div>
                      </div>

                      {isIndividualItem && (
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveSong(idx, 'up');
                            }}
                            disabled={idx === 0}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282832] disabled:opacity-20 cursor-pointer"
                            title="Monter"
                            aria-label="Monter cet élément"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveSong(idx, 'down');
                            }}
                            disabled={idx === queueItems.length - 1}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282832] disabled:opacity-20 cursor-pointer"
                            title="Descendre"
                            aria-label="Descendre cet élément"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSong(idx);
                            }}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Retirer de la file"
                            aria-label="Retirer de la file"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              });
            })()}
          </div>
        )}

        {/* Quiet footer clear action when queue has items */}
        {visibleQueueCount > 0 && (
          <div className="px-3 py-2 border-t border-slate-200 dark:border-[#202028] flex items-center justify-between shrink-0">
            <span className="text-[11px] text-slate-500 dark:text-gray-500 tabular-nums">
              {visibleQueueCount} élément{visibleQueueCount > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setQueueItems([]);
                setActiveSongIndex(0);
                setActiveSlideIndex(0);
              }}
              className="text-[11px] font-medium text-slate-500 dark:text-gray-400 hover:text-rose-700 dark:hover:text-rose-400 px-2 py-0.5 rounded-md hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Vider la file de projection"
            >
              Vider la file
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
