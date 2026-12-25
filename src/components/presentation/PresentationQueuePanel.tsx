import React from 'react';
import { BiblePassageData, Setlist, Song } from '../../types';
import { MediaPresentationState, PresentationQueueItem } from '../../utils/presentationUtils';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, ChevronUp, Film, GripVertical, Image as ImageIcon, ListMusic, Lock, Music, Plus, Trash2, Volume2 } from 'lucide-react';

export interface PresentationQueuePanelProps {
  activeSongIndex: number;
  dragOverIndex: number | null;
  draggedIndex: number | null;
  handleAddSetlist: (setlistId: string) => void;
  handleDragOver: (e: React.DragEvent, index: number) => void;
  handleDragStart: (e: React.DragEvent, index: number) => void;
  handleDrop: (e: React.DragEvent, targetIndex: number) => void;
  handleMoveSetlist: (setlistName: string, setlistId: string | undefined, direction: "up" | "down") => void;
  handleMoveSong: (index: number, direction: "up" | "down") => void;
  handleRemoveSetlistFromQueue: (setlistName: string, setlistId?: string) => void;
  handleRemoveSong: (indexToRemove: number) => void;
  handleSetlistDragStart: (e: React.DragEvent, setlistName: string, setlistId?: string) => void;
  isQueueCollapsed: boolean;
  isSetlistDropdownOpen: boolean;
  liveDirectBible: BiblePassageData | null;
  liveDirectMedia: MediaPresentationState | null;
  queueItems: PresentationQueueItem[];
  queuedSetlistIds: any;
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
  songsById: any;
  toggleQueueCollapse: any;
  visibleQueueCount: any;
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
}) => {
  return (
    <>
          <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222226] rounded-2xl shadow-md transition-all duration-150 flex flex-col">
            {/* En-tête harmonisé avec bouton Dérouler/Enrouler */}
            <div
              onClick={toggleQueueCollapse}
              className="flex items-center justify-between p-3.5 sm:p-4 select-none cursor-pointer hover:bg-white/[0.02] transition-colors rounded-2xl shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Music className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-slate-800 dark:text-gray-200 uppercase tracking-wide truncate">
                    File de projection
                  </span>
                  {visibleQueueCount > 0 && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      {visibleQueueCount}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {visibleQueueCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQueueItems([]);
                      setActiveSongIndex(0);
                      setActiveSlideIndex(0);
                    }}
                    className="text-[10px] text-gray-500 hover:text-red-800 dark:hover:text-red-400 cursor-pointer px-1.5 py-0.5 rounded hover:bg-red-500/10 transition-colors"
                    title="Vider la file de projection"
                  >
                    Vider
                  </button>
                )}
                <button
                  type="button"
                  aria-label={isQueueCollapsed ? "Dérouler" : "Enrouler"}
                  className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors"
                >
                  {isQueueCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Sélecteur d'ajout rapide à la file de projection */}
            <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-[#1E1E26] flex items-center gap-2 flex-wrap" ref={setlistDropdownRef}>
              <div className="relative flex-1 min-w-[155px]">
                <button
                  type="button"
                  onClick={() => setIsSetlistDropdownOpen(prev => !prev)}
                  aria-expanded={isSetlistDropdownOpen}
                  aria-haspopup="menu"
                  className={`w-full px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-2 active:scale-95 shadow-xs ${
                    isSetlistDropdownOpen
                      ? 'bg-blue-600/25 border-blue-400 ring-2 ring-blue-500/25 text-slate-900 dark:text-white'
                      : 'bg-blue-600/15 hover:bg-blue-600/25 border-blue-500/40 hover:border-blue-500/60 text-blue-700 dark:text-blue-200 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Ajouter les chants d'une setlist à la file de projection"
                >
                  <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">Ajouter une setlist</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-blue-700 dark:text-blue-300/80 transition-transform shrink-0 ${isSetlistDropdownOpen ? 'rotate-180 text-blue-700 dark:text-blue-300' : ''}`} />
                </button>

                {isSetlistDropdownOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-1.5 bg-slate-50 dark:bg-[#131319] border border-slate-300 dark:border-[#2B2B38] rounded-xl shadow-2xl p-1.5 z-50 w-72 sm:w-80 max-w-[calc(100vw-2.5rem)] animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:text-gray-400 uppercase tracking-wider">
                      <span>Ajouter à la file</span>
                      {setlists.length > 0 && (
                        <span className="text-gray-500 font-normal normal-case">
                          1 clic pour ajouter
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 max-h-60 overflow-y-auto custom-scrollbar pr-0.5">
                      {setlists.length === 0 ? (
                        <div className="px-3 py-5 text-center text-xs text-gray-500">
                          Aucune setlist disponible
                        </div>
                      ) : (
                        setlists.map((st) => {
                          const validCount = (st.songIds || []).filter(id => songsById.has(id)).length;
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
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2.5 group border ${
                                isEmpty
                                  ? 'opacity-45 cursor-not-allowed border-transparent text-gray-500'
                                  : isQueued
                                  ? 'bg-emerald-500/5 hover:bg-blue-600/15 border-emerald-500/20 hover:border-blue-500/40 text-slate-900 dark:text-gray-100 cursor-pointer'
                                  : 'border-transparent hover:bg-blue-600/15 hover:border-blue-500/35 text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                              }`}
                              title={isEmpty ? 'Setlist vide' : `Ajouter les ${validCount} chant${validCount > 1 ? 's' : ''} de « ${st.name} » à la file`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                                  isEmpty
                                    ? 'bg-[#EDF1F5] dark:bg-[#1A1A22] border-slate-300 dark:border-[#262632] text-gray-500'
                                    : isQueued
                                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400 group-hover:bg-blue-500/15 group-hover:border-blue-500/30 group-hover:text-blue-800 dark:group-hover:text-blue-300'
                                    : 'bg-[#EDF1F5] dark:bg-[#1A1A24] border-slate-300 dark:border-[#282836] text-blue-600 dark:text-blue-400 group-hover:bg-blue-500/20 group-hover:border-blue-500/40 group-hover:text-blue-800 dark:group-hover:text-blue-300'
                                }`}>
                                  <ListMusic className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold truncate leading-tight">
                                    {st.name}
                                  </div>
                                  <div className="text-[10px] text-slate-600 dark:text-gray-400 mt-0.5 flex items-center gap-1.5">
                                    <span>
                                      {validCount} chant{validCount > 1 ? 's' : ''}
                                    </span>
                                    {st.date && (
                                      <>
                                        <span className="text-slate-500 dark:text-gray-600">•</span>
                                        <span>{st.date.split('-').reverse().join('/')}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0 flex items-center">
                                {isEmpty ? (
                                  <span className="text-[10px] text-gray-500 px-1.5">Vide</span>
                                ) : isQueued ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 group-hover:text-blue-800 dark:group-hover:text-blue-300 px-1.5 py-0.5 rounded-md bg-emerald-500/10 group-hover:bg-blue-500/15 transition-colors">
                                    <Check className="w-3 h-3 group-hover:hidden" />
                                    <Plus className="w-3 h-3 hidden group-hover:block" />
                                    <span className="group-hover:hidden">Ajoutée</span>
                                    <span className="hidden group-hover:inline">Réajouter</span>
                                  </span>
                                ) : (
                                  <Plus className="w-4 h-4 text-gray-500 group-hover:text-blue-800 dark:group-hover:text-blue-400 group-hover:scale-110 transition-all" />
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSongModalSearch('');
                  setIsAddSongModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 hover:border-emerald-500/60 text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0 active:scale-95 shadow-xs"
                title="Ajouter un chant individuel (hors-liste) à la file de projection"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Chant libre</span>
              </button>
            </div>

            {/* Corps du bloc déroulable */}
            {!isQueueCollapsed && (
              <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-2 space-y-3 border-t border-slate-200 dark:border-[#1E1E26] flex-1 min-h-0 flex flex-col">
                {visibleQueueCount === 0 ? (
                  <div className="text-center py-7 text-gray-500 text-xs flex-1 flex flex-col items-center justify-center">
                    <Music className="w-8 h-8 mx-auto mb-2 opacity-30 text-emerald-600 dark:text-emerald-400" />
                    <span>Aucun chant ou passage dans la file.</span>
                    <p className="text-[10px] mt-1 text-slate-500 dark:text-gray-600">Ajoutez une setlist ou un chant libre ci-dessus, ou un passage depuis l'onglet Bible.</p>
                  </div>
                ) : (
                  <div className="space-y-1.5 overflow-y-auto pr-0.5 custom-scrollbar pt-1 flex-1 min-h-0 max-lg:max-h-[460px]">
                    {(() => {
                      const visibleEntries = queueItems
                        .map((item, rawIdx) => {
                          const isBible = item.type === 'bible' && Boolean(item.bibleData);
                          const isMedia = item.type === 'media' && Boolean(item.mediaData);
                          const song = !isBible && !isMedia && item.songId ? songsById.get(item.songId) || null : null;
                          if (!isBible && !isMedia && !song) return null;
                          return { item, idx: rawIdx, isBible, isMedia, song };
                        })
                        .filter((e): e is { item: PresentationQueueItem; idx: number; isBible: boolean; isMedia: boolean; song: Song | null } => e !== null);

                      return visibleEntries.map(({ item, idx, isBible, isMedia, song }, visibleIdx) => {
                      const isSetlistSong = !isBible && !isMedia && Boolean(item.setlistId);
                      const isIndividualItem = isBible || isMedia || !item.setlistId;
                      const prevEntry = visibleIdx > 0 ? visibleEntries[visibleIdx - 1] : null;
                      const prevItem = prevEntry ? prevEntry.item : null;
                      const isFirstOfSetlist = isSetlistSong && (
                        !prevItem || 
                        prevItem.type === 'bible' || 
                        prevItem.type === 'media' ||
                        prevItem.setlistId !== item.setlistId
                      );

                      const isActive = isMedia
                        ? Boolean(liveDirectMedia?.isActive && liveDirectMedia.url === item.mediaData!.url && idx === activeSongIndex)
                        : (idx === activeSongIndex && !liveDirectBible && !liveDirectMedia?.isActive);
                      const isBeingDragged = draggedIndex === idx;
                      const isDraggedOver = dragOverIndex === idx;

                      // Calcul de la possibilité de déplacement de la setlist entière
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

                      return (
                        <React.Fragment key={item.uid}>
                          {isFirstOfSetlist && (
                            <div
                              draggable
                              onDragStart={(e) => handleSetlistDragStart(e, item.setlistName, item.setlistId)}
                              onDragOver={(e) => handleDragOver(e, idx)}
                              onDrop={(e) => handleDrop(e, idx)}
                              className="flex items-center justify-between px-2.5 py-1.5 mt-2.5 first:mt-0 rounded-lg border text-xs font-bold bg-[#EDF1F5] dark:bg-[#181820] hover:bg-slate-200/70 dark:hover:bg-[#1C1C26] border-slate-300 dark:border-[#2A2A38] text-blue-700 dark:text-blue-300 transition-colors shadow-xs group/setlist"
                            >
                              <div className="flex items-center gap-1.5 min-w-0 pr-2">
                                <div
                                  className="cursor-grab active:cursor-grabbing text-blue-600 dark:text-blue-400/60 hover:text-blue-800 dark:hover:text-blue-300 p-0.5 rounded shrink-0"
                                  title="Glisser-déposer pour déplacer toute la liste"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>
                                <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span className="truncate">{item.setlistName}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveSetlist(item.setlistName, item.setlistId, 'up');
                                  }}
                                  disabled={!canSetlistMoveUp}
                                  className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 cursor-pointer transition-colors"
                                  title="Déplacer toute la liste vers le haut"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveSetlist(item.setlistName, item.setlistId, 'down');
                                  }}
                                  disabled={!canSetlistMoveDown}
                                  className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 cursor-pointer transition-colors"
                                  title="Déplacer toute la liste vers le bas"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveSetlistFromQueue(item.setlistName, item.setlistId);
                                  }}
                                  className="text-[10px] text-gray-500 hover:text-red-800 dark:hover:text-red-400 font-normal px-1.5 py-0.5 rounded hover:bg-red-500/10 transition-colors shrink-0 cursor-pointer ml-1"
                                  title={`Retirer tous les chants de la setlist "${item.setlistName}"`}
                                >
                                  Retirer
                                </button>
                              </div>
                            </div>
                          )}

                          <div
                            draggable={isIndividualItem}
                            onDragStart={(e) => {
                              if (isIndividualItem) handleDragStart(e, idx);
                            }}
                            onDragOver={(e) => handleDragOver(e, idx)}
                            onDrop={(e) => handleDrop(e, idx)}
                            onDragEnd={() => {
                              setDraggedIndex(null);
                              setDragOverIndex(null);
                            }}
                            onClick={() => {
                              if (isMedia && item.mediaData) {
                                const activeMedia: MediaPresentationState = { ...item.mediaData, isActive: true };
                                setLiveDirectBible(null);
                                setLiveDirectMedia(activeMedia);
                                try { localStorage.setItem('presentation_media_active', JSON.stringify(activeMedia)); } catch {}
                                setActiveSongIndex(idx);
                                setActiveSlideIndex(0);
                                setIsBlackout(false);
                                setIsTextHidden(false);
                                setActivePupitreTab('media');
                              } else {
                                setLiveDirectBible(null);
                                setLiveDirectMedia(null);
                                try { localStorage.removeItem('presentation_media_active'); } catch {}
                                setActiveSongIndex(idx);
                                setActiveSlideIndex(0);
                                setIsBlackout(false);
                                setIsTextHidden(false);
                                setActivePupitreTab('songs');
                              }
                            }}
                            className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer group select-none ${
                              isBeingDragged ? 'opacity-40 border-dashed border-gray-500' : ''
                            } ${
                              isDraggedOver ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-400' : ''
                            } ${
                              isActive
                                ? isBible
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/70 text-slate-900 dark:text-white shadow-md'
                                  : isMedia
                                  ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500/70 text-slate-900 dark:text-white shadow-md'
                                  : 'bg-blue-50 dark:bg-blue-950/40 border-blue-500/70 text-slate-900 dark:text-white shadow-md'
                                : isBible
                                ? 'bg-[#EDF1F5] dark:bg-[#181824] hover:bg-slate-200/70 dark:hover:bg-[#202030] border-amber-500/30 hover:border-amber-500/60 text-slate-800 dark:text-gray-200'
                                : isMedia
                                ? 'bg-[#EDF1F5] dark:bg-[#181824] hover:bg-slate-200/70 dark:hover:bg-[#202030] border-purple-500/30 hover:border-purple-500/60 text-slate-800 dark:text-gray-200'
                                : isIndividualItem
                                ? 'bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200/70 dark:hover:bg-[#1E1E2C] border-emerald-500/25 hover:border-emerald-500/40 text-slate-800 dark:text-gray-200'
                                : 'bg-slate-50 dark:bg-[#18181D] hover:bg-slate-200/70 dark:hover:bg-[#202026] border-slate-300 dark:border-[#26262E] text-slate-700 dark:text-gray-300'
                            }`}
                            title={
                              isBible 
                                ? "Verset individuel - Glisser pour déplacer dans la file" 
                                : isMedia
                                ? "Média individuel - Cliquer pour projeter ou glisser pour déplacer"
                                : isIndividualItem
                                ? "Chant séparé - Glisser ou utiliser les flèches pour déplacer"
                                : `Chant de "${item.setlistName}" - Ordre fixé par le responsable de louange`
                            }
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2 flex-1">
                              {/* Poignée de déplacement drag & drop réservée aux éléments individuels */}
                              {isIndividualItem && (
                                <div
                                  className="cursor-grab active:cursor-grabbing text-gray-500 hover:text-slate-900 dark:hover:text-gray-300 p-0.5 rounded shrink-0"
                                  title="Glisser-déposer pour réordonner cet élément"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>
                              )}

                              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold font-mono shrink-0 ${
                                isActive 
                                  ? isBible ? 'bg-amber-500 text-black font-extrabold' : isMedia ? 'bg-purple-600 text-white font-extrabold' : 'bg-blue-600 text-white' 
                                  : isBible ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30' : isMedia ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30' : isIndividualItem ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' : 'bg-[#EDF1F5] dark:bg-[#25252D] text-slate-600 dark:text-gray-400'
                              }`}>
                                {visibleIdx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                {isBible ? (
                                  <>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[9px] font-bold font-mono uppercase px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                                        Verset
                                      </span>
                                      <p className="font-bold text-xs truncate leading-snug text-amber-700 dark:text-amber-200 flex items-center gap-1">
                                        <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                        <span>{item.bibleData!.referenceText}</span>
                                        <span className="text-[9px] font-mono px-1 py-0.2 bg-black/40 rounded border border-amber-500/30 text-amber-700 dark:text-amber-300">
                                          {item.bibleData!.version}
                                        </span>
                                      </p>
                                    </div>
                                    <p className="text-[10px] text-slate-600 dark:text-gray-400 truncate italic mt-0.5">
                                      {item.bibleData!.verses[0]?.text || item.bibleData!.text}
                                    </p>
                                  </>
                                ) : isMedia ? (
                                  <>
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[9px] font-bold font-mono uppercase px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 shrink-0">
                                        Média
                                      </span>
                                      <p className="font-bold text-xs truncate leading-snug text-purple-700 dark:text-purple-200 flex items-center gap-1 min-w-0">
                                        {item.mediaData!.type === 'image' ? (
                                          <ImageIcon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                        ) : item.mediaData!.type === 'audio' ? (
                                          <Volume2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                        ) : (
                                          <Film className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                        )}
                                        <span className="truncate">{item.mediaData!.title}</span>
                                      </p>
                                    </div>
                                    <p className="text-[10px] text-slate-600 dark:text-gray-400 truncate mt-0.5 uppercase font-mono">
                                      {item.mediaData!.source} • {item.mediaData!.type}
                                    </p>
                                  </>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {isIndividualItem && (
                                        <span className="text-[9px] font-bold font-mono uppercase px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                                          Séparé
                                        </span>
                                      )}
                                      <p className="font-semibold text-xs truncate leading-snug">{song!.title}</p>
                                    </div>
                                    {song!.artist && <p className="text-[10px] text-gray-500 truncate">{song!.artist}</p>}
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                              {/* Boutons de réordonnancement et suppression pour les éléments individuels */}
                              {isIndividualItem ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMoveSong(idx, 'up');
                                    }}
                                    disabled={idx === 0}
                                    className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 cursor-pointer transition-colors"
                                    title="Déplacer vers le haut"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMoveSong(idx, 'down');
                                    }}
                                    disabled={idx === queueItems.length - 1}
                                    className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 cursor-pointer transition-colors"
                                    title="Déplacer vers le bas"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveSong(idx);
                                    }}
                                    className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-red-800 dark:hover:text-red-400 cursor-pointer transition-colors"
                                    title={isBible ? "Retirer ce verset de la file" : isMedia ? "Retirer ce média de la file" : "Retirer ce chant de la file"}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                /* Chant appartenant à une setlist : ordre et contenu protégés */
                                <div
                                  className="p-1 text-gray-500 hover:text-gray-400 cursor-help"
                                  title={`Chant de "${item.setlistName}" — l'ordre et le contenu sont gérés par le responsable de louange`}
                                >
                                  <Lock className="w-3.5 h-3.5 opacity-60" />
                                </div>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    });
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
    </>
  );
};
