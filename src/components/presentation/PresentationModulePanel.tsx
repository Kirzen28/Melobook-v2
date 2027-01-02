import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BiblePassageData, Setlist, Song } from '../../types';
import { getLanguageMeta } from '../../utils/languageUtils';
import { CountdownThemeId, MediaPresentationState, PresentationQueueItem, PresentationSlide, PupitreViewMode } from '../../utils/presentationUtils';
import { AppSelect } from '../AppSelect';
import { BibleProjectionHandle, BibleProjectionModule } from '../BibleProjectionModule';
import { MediaProjectionHandle, MediaProjectionModule } from '../MediaProjectionModule';
import { BookOpen, Check, ChevronDown, Columns, Edit3, Film, Globe, Languages, LayoutGrid, List, ListMusic, ListPlus, ListTree, Loader2, Music, Play, Plus, Repeat, RotateCcw, Sparkles } from 'lucide-react';
import { safeStorageRemove } from '../../utils/safeStorage';

export interface PresentationModulePanelProps {
  activeAiTranslation: any;
  activePupitreTab: 'songs' | 'bible' | 'media';
  activeSlideIndex: number;
  alignLinkedError: string | null;
  autoLayout: boolean;
  availableLinkedVersions: any;
  backgroundImage: string;
  backgroundOverlay: number;
  bibleBilingualState: { enabled: boolean; format: 'stacked' | 'columns' };
  bibleModuleRef: React.RefObject<BibleProjectionHandle | null>;
  bilingualFormat: 'stacked' | 'columns';
  broadcastCurrentState: any;
  canAddBibleToQueue: boolean;
  canProjectMedia: boolean;
  canTranslateWithAi: boolean;
  clampedSlideIndex: number;
  countdownActive: boolean;
  countdownThemeId: CountdownThemeId;
  countdownTime: string;
  countdownTitle: string;
  currentQueueItem: PresentationQueueItem;
  currentSlides: PresentationSlide[];
  currentSong: Song;
  currentSongAiTranslations: any[];
  fontScale: number;
  handleAddBibleToQueue: any;
  handleAddMediaToQueue: (media: MediaPresentationState) => void;
  handleAlignLinkedLyrics: any;
  handleBibleBilingualStateChange: any;
  handleNextLiveVerse: any;
  handlePrevLiveVerse: any;
  handleProjectLiveBible: any;
  handleProjectMedia: any;
  handleResetLinkedAlignment: any;
  handleSetBilingualFormat: any;
  handleStopLiveBible: any;
  handleStopMedia: any;
  handleToggleAutoLayout: any;
  handleToggleBilingualMode: any;
  pupitreViewMode: PupitreViewMode;
  onChangePupitreViewMode: (mode: PupitreViewMode) => void;
  isAligningLinked: boolean;
  isBilingualMode: boolean;
  isPupitreSongView: boolean;
  isRealLinkedSecondary: boolean;
  isTranslationMenuOpen: boolean;
  linkedAlignmentMeta: any;
  liveDirectBible: BiblePassageData | null;
  liveDirectBibleFormat: 'stacked' | 'columns';
  liveDirectMedia: MediaPresentationState | null;
  liveDirectSecondaryBible: BiblePassageData | null;
  liveDirectSlideIndex: number;
  liveDirectSlides: PresentationSlide[];
  mediaModuleRef: React.RefObject<MediaProjectionHandle | null>;
  pupitreCardShortcuts: any;
  pupitreSlideGroups: any;
  pupitreSlideRefs: React.RefObject<Record<number, HTMLButtonElement | null>>;
  rawSecondarySong: Song;
  secondarySong: Song;
  setActivePupitreTab: React.Dispatch<React.SetStateAction<'songs' | 'bible' | 'media'>>;
  setActiveSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setAiTranslateInitialEdit: React.Dispatch<React.SetStateAction<boolean>>;
  setCanAddBibleToQueue: React.Dispatch<React.SetStateAction<boolean>>;
  setCanProjectMedia: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAiTranslateModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBlackout: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTextHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTranslationMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLiveDirectBible: React.Dispatch<React.SetStateAction<BiblePassageData | null>>;
  setLiveDirectMedia: React.Dispatch<React.SetStateAction<MediaPresentationState | null>>;
  setLiveDirectSecondaryBible: React.Dispatch<React.SetStateAction<BiblePassageData | null>>;
  setLiveDirectSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setSelectedSecondarySongId: React.Dispatch<React.SetStateAction<string | null>>;
  setShowBilingualModal: React.Dispatch<React.SetStateAction<boolean>>;
  handleAddSetlist: (setlistId: string) => void;
  queuedSetlistIds: Set<string>;
  setIsAddSongModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSongModalSearch: React.Dispatch<React.SetStateAction<string>>;
  setlists: Setlist[];
  songsById: Map<string, Song>;
  visibleQueueCount: any;
  onImportFilesToQueue?: (files: File[]) => void | Promise<void>;
  isImportingMedia?: boolean;
  importProgressLabel?: string | null;
}

export const PresentationModulePanel: React.FC<PresentationModulePanelProps> = ({
  activeAiTranslation,
  activePupitreTab,
  activeSlideIndex,
  alignLinkedError,
  autoLayout,
  availableLinkedVersions,
  backgroundImage,
  backgroundOverlay,
  bibleBilingualState,
  bibleModuleRef,
  bilingualFormat,
  broadcastCurrentState,
  canAddBibleToQueue,
  canProjectMedia,
  canTranslateWithAi,
  clampedSlideIndex,
  countdownActive,
  countdownThemeId,
  countdownTime,
  countdownTitle,
  currentQueueItem,
  currentSlides,
  currentSong,
  currentSongAiTranslations,
  fontScale,
  handleAddBibleToQueue,
  handleAddMediaToQueue,
  handleAlignLinkedLyrics,
  handleBibleBilingualStateChange,
  handleNextLiveVerse,
  handlePrevLiveVerse,
  handleProjectLiveBible,
  handleProjectMedia,
  handleResetLinkedAlignment,
  handleSetBilingualFormat,
  handleStopLiveBible,
  handleStopMedia,
  handleToggleAutoLayout,
  handleToggleBilingualMode,
  pupitreViewMode,
  onChangePupitreViewMode,
  isAligningLinked,
  isBilingualMode,
  isPupitreSongView,
  isRealLinkedSecondary,
  isTranslationMenuOpen,
  linkedAlignmentMeta,
  liveDirectBible,
  liveDirectBibleFormat,
  liveDirectMedia,
  liveDirectSecondaryBible,
  liveDirectSlideIndex,
  liveDirectSlides,
  mediaModuleRef,
  pupitreCardShortcuts,
  pupitreSlideGroups,
  pupitreSlideRefs,
  rawSecondarySong,
  secondarySong,
  setActivePupitreTab,
  setActiveSlideIndex,
  setAiTranslateInitialEdit,
  setCanAddBibleToQueue,
  setCanProjectMedia,
  setIsAiTranslateModalOpen,
  setIsBlackout,
  setIsTextHidden,
  setIsTranslationMenuOpen,
  setLiveDirectBible,
  setLiveDirectMedia,
  setLiveDirectSecondaryBible,
  setLiveDirectSlideIndex,
  setSelectedSecondarySongId,
  setShowBilingualModal,
  handleAddSetlist,
  queuedSetlistIds,
  setIsAddSongModalOpen,
  setSongModalSearch,
  setlists,
  songsById,
  visibleQueueCount,
  onImportFilesToQueue,
  isImportingMedia = false,
  importProgressLabel = null,
}) => {
  const [isPupitreSetlistMenuOpen, setIsPupitreSetlistMenuOpen] = useState(false);
  const pupitreSetlistMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activePupitreTab !== 'songs' && isPupitreSetlistMenuOpen) {
      setIsPupitreSetlistMenuOpen(false);
    }
  }, [activePupitreTab, isPupitreSetlistMenuOpen]);

  useEffect(() => {
    if (!isPupitreSetlistMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (pupitreSetlistMenuRef.current && !pupitreSetlistMenuRef.current.contains(e.target as Node)) {
        setIsPupitreSetlistMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPupitreSetlistMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPupitreSetlistMenuOpen]);

  const availableTranslations = useMemo(() => {
    const items: Array<{
      key: string;
      selectId: string;
      source: 'linked' | 'ai';
      label: string;
      code: string;
    }> = [];

    const linkedList = Array.isArray(availableLinkedVersions) ? availableLinkedVersions : [];
    for (const lv of linkedList) {
      if (!lv?.id) continue;
      const meta = getLanguageMeta(lv.language);
      items.push({
        key: `linked_${lv.id}`,
        selectId: lv.id,
        source: 'linked',
        label: lv.title || meta.name,
        code: meta.code
      });
    }

    const aiList = Array.isArray(currentSongAiTranslations) ? currentSongAiTranslations : [];
    for (const tr of aiList) {
      if (!tr) continue;
      const meta = getLanguageMeta(tr.targetLanguage);
      const trId = tr.id || `${tr.sourceSongId}__${meta.code}`;
      items.push({
        key: `ai_${trId}`,
        selectId: `ai_${trId}`,
        source: 'ai',
        label: tr.targetLanguage || meta.name,
        code: meta.code
      });
    }

    return items;
  }, [availableLinkedVersions, currentSongAiTranslations]);

  const hasAvailableTranslations = availableTranslations.length > 0;
  const visibleButtonTranslations = availableTranslations.slice(0, 2);
  const hiddenButtonTranslationsCount = Math.max(0, availableTranslations.length - visibleButtonTranslations.length);

  const openFreeSongModal = () => {
    setIsPupitreSetlistMenuOpen(false);
    setSongModalSearch('');
    setIsAddSongModalOpen(true);
  };

  const renderSetlistRow = (st: Setlist, variant: 'dropdown' | 'card') => {
    const validCount = (st.songIds || []).filter((id) => songsById.has(id)).length;
    const isEmpty = validCount === 0;
    const isQueued = queuedSetlistIds.has(st.id);
    const formattedDate = st.date ? st.date.split('-').reverse().join('/') : '';

    return (
      <button
        key={st.id}
        type="button"
        role={variant === 'dropdown' ? 'menuitem' : undefined}
        disabled={isEmpty}
        onClick={() => {
          handleAddSetlist(st.id);
          setIsPupitreSetlistMenuOpen(false);
        }}
        className={`w-full text-left flex items-center justify-between gap-2 group border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          variant === 'card'
            ? 'px-3 py-2.5 rounded-xl text-xs'
            : 'px-2.5 py-2 rounded-lg text-xs'
        } ${
          isEmpty
            ? 'opacity-45 cursor-not-allowed bg-slate-50 dark:bg-[#14141A] border-slate-200 dark:border-[#242430] text-slate-400 dark:text-gray-500'
            : isQueued
            ? 'bg-emerald-500/5 hover:bg-blue-600/15 border-emerald-500/25 hover:border-blue-500/40 text-slate-900 dark:text-gray-100 cursor-pointer'
            : variant === 'card'
            ? 'bg-slate-50 dark:bg-[#17171F] hover:bg-blue-600/10 border-slate-300 dark:border-[#2B2B38] hover:border-blue-500/50 text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white cursor-pointer'
            : 'border-transparent hover:bg-blue-600/15 hover:border-blue-500/35 text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white cursor-pointer'
        }`}
        title={
          isEmpty
            ? 'Setlist vide'
            : `Ajouter les ${validCount} chant${validCount > 1 ? 's' : ''} de « ${st.name} »`
        }
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold truncate leading-tight">{st.name}</div>
            <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums">
              {validCount} chant{validCount > 1 ? 's' : ''}
              {formattedDate ? ` · ${formattedDate}` : ''}
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {isEmpty ? (
            <span className="text-[10px] text-slate-400 dark:text-gray-500">Vide</span>
          ) : isQueued ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 group-hover:text-blue-700 dark:group-hover:text-blue-300">
              <Check className="w-3 h-3 group-hover:hidden" />
              <Plus className="w-3 h-3 hidden group-hover:block" />
              <span className="group-hover:hidden">Ajoutée</span>
              <span className="hidden group-hover:inline">Réajouter</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-gray-400 group-hover:text-blue-700 dark:group-hover:text-blue-400">
              <Plus className="w-3.5 h-3.5 shrink-0" />
              {variant === 'card' && <span className="hidden sm:inline">Ajouter</span>}
            </span>
          )}
        </div>
      </button>
    );
  };

  const setlistMenuButton = (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={openFreeSongModal}
        className="h-8 px-2.5 rounded-xl border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        title="Ajouter un chant libre (hors setlist)"
      >
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span className="sm:hidden">Chant</span>
        <span className="hidden sm:inline">Chant libre</span>
      </button>

      <div className="relative shrink-0" ref={pupitreSetlistMenuRef}>
        <button
          type="button"
          onClick={() => setIsPupitreSetlistMenuOpen((prev) => !prev)}
          aria-expanded={isPupitreSetlistMenuOpen}
          aria-haspopup="menu"
          className={`h-8 px-2.5 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            isPupitreSetlistMenuOpen
              ? 'bg-blue-700 border-blue-400 text-white'
              : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
          }`}
          title="Ajouter une setlist à la suite"
        >
          <ListPlus className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Setlist</span>
          <span className="hidden sm:inline">Ajouter une setlist</span>
          <ChevronDown
            className={`w-3 h-3 shrink-0 transition-transform ${
              isPupitreSetlistMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isPupitreSetlistMenuOpen && (
          <div
            role="menu"
            className="absolute left-0 top-full mt-1.5 bg-white dark:bg-[#14141B] border border-slate-300 dark:border-[#2B2B38] rounded-xl shadow-2xl p-1.5 z-50 w-72 max-w-[calc(100vw-2rem)] animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
              <span>Setlists</span>
              <span className="font-normal normal-case tabular-nums">{setlists.length}</span>
            </div>

            <div className="space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar pr-0.5">
              {setlists.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-gray-500">
                  Aucune setlist disponible
                </div>
              ) : (
                setlists.map((st) => renderSetlistRow(st, 'dropdown'))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
        <div className={`w-full flex flex-col min-h-0 ${activePupitreTab === 'songs' ? 'lg:flex-1 lg:min-w-0 lg:h-full' : 'lg:flex-1 lg:min-w-0'}`}>
          <div className={`bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222228] rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col gap-4 w-full min-h-0 ${activePupitreTab === 'songs' ? 'lg:h-full' : ''}`}>
            {/* Two-row toolbar: full-width module tabs top, contextual info & actions bottom */}
            <div className="flex flex-col gap-3 pb-3 border-b border-slate-200 dark:border-[#202028] shrink-0">
              <div className="grid grid-cols-3 gap-1 w-full bg-slate-100 dark:bg-[#16161D] p-1 border border-slate-200 dark:border-[#262632] rounded-xl">
                <button
                  type="button"
                  onClick={() => setActivePupitreTab('songs')}
                  className={`h-9 w-full px-2 sm:px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    activePupitreTab === 'songs'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Pupitre</span>
                  {visibleQueueCount > 0 && (
                    <span
                      className={`text-[10px] font-mono tabular-nums shrink-0 ${
                        activePupitreTab === 'songs' ? 'text-blue-100' : 'text-slate-500 dark:text-gray-500'
                      }`}
                    >
                      {visibleQueueCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActivePupitreTab('bible')}
                  className={`h-9 w-full px-2 sm:px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    activePupitreTab === 'bible'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                  }`}
                >
                  <BookOpen className={`w-3.5 h-3.5 shrink-0 ${activePupitreTab === 'bible' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
                  <span className="truncate">Bible</span>
                  {liveDirectBible && (
                    <span className={`text-[10px] font-bold uppercase shrink-0 ${activePupitreTab === 'bible' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`}>
                      · Live
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActivePupitreTab('media')}
                  className={`h-9 w-full px-2 sm:px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                    activePupitreTab === 'media'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                  }`}
                >
                  <Film className={`w-3.5 h-3.5 shrink-0 ${activePupitreTab === 'media' ? 'text-white' : 'text-purple-600 dark:text-purple-400'}`} />
                  <span className="truncate">Média</span>
                  {liveDirectMedia?.isActive && (
                    <span className={`text-[10px] font-bold uppercase shrink-0 ${activePupitreTab === 'media' ? 'text-purple-100' : 'text-purple-600 dark:text-purple-400'}`}>
                      · Live
                    </span>
                  )}
                </button>
              </div>

              {/* Row 2: + Setlist (left) and contextual actions (right) */}
              <div className="flex items-center justify-between flex-wrap gap-2 min-w-0">
                {activePupitreTab === 'songs' && (
                  <div className="flex items-center gap-2 min-w-0">
                    {setlistMenuButton}
                    {currentQueueItem?.type === 'bible' && currentQueueItem.bibleData ? (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-300 truncate">
                        {currentQueueItem.bibleData.referenceText}
                      </span>
                    ) : isBilingualMode && secondarySong ? (
                      <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                        {getLanguageMeta(currentSong?.language).code}/{getLanguageMeta(secondarySong.language).code}
                      </span>
                    ) : null}
                  </div>
                )}

                {/* Right contextual actions */}
                <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                {activePupitreTab === 'songs' && (
                  <div
                    role="group"
                    aria-label="Mode d'affichage des sections"
                    className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#16161D] p-0.5 border border-slate-200 dark:border-[#262632] rounded-xl shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => onChangePupitreViewMode('structure')}
                      aria-pressed={pupitreViewMode === 'structure'}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        pupitreViewMode === 'structure'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                      }`}
                      title="Vue Structure : ordre complet du chant avec répétitions et rappels"
                    >
                      <ListTree className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Structure</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangePupitreViewMode('sections')}
                      aria-pressed={pupitreViewMode === 'sections'}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        pupitreViewMode === 'sections'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                      }`}
                      title="Vue Sections : liste simple sans duplications, rappels ni répétitions"
                    >
                      <List className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Sections</span>
                    </button>
                  </div>
                )}

                {activePupitreTab === 'songs' && currentSong && currentQueueItem?.type !== 'bible' && (
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1.5 relative">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setIsTranslationMenuOpen(prev => !prev)}
                          className={`h-8 px-2.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer border whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            isBilingualMode
                              ? 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-200 border-indigo-500/50'
                              : hasAvailableTranslations
                              ? 'bg-cyan-50 dark:bg-cyan-950/20 hover:bg-cyan-100 dark:hover:bg-cyan-950/35 text-cyan-800 dark:text-cyan-200 border-cyan-500/40'
                              : 'bg-slate-50 dark:bg-[#17171F] hover:bg-slate-200/70 dark:hover:bg-[#22222C] text-slate-700 dark:text-gray-200 border-slate-300 dark:border-[#2B2B38]'
                          }`}
                          title={
                            hasAvailableTranslations
                              ? `Traductions disponibles : ${availableTranslations
                                  .map(t => `${t.code} · ${t.source === 'linked' ? 'Lié' : 'IA'}`)
                                  .join(', ')}`
                              : 'Options de traduction et de projection bilingue'
                          }
                        >
                          <Languages className={`w-3.5 h-3.5 shrink-0 ${isBilingualMode ? 'text-indigo-600 dark:text-indigo-400' : 'text-cyan-700 dark:text-cyan-400'}`} />
                          <span>Traductions</span>
                          {isBilingualMode ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-indigo-700 dark:text-indigo-200 font-mono">
                              {isAligningLinked && <Loader2 className="w-2.5 h-2.5 animate-spin text-cyan-700 dark:text-cyan-300" />}
                              <span>ON</span>
                            </span>
                          ) : hasAvailableTranslations ? (
                            <span className="inline-flex items-center gap-1">
                              {visibleButtonTranslations.map((tr) => (
                                <span
                                  key={tr.key}
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold leading-none ${
                                    tr.source === 'linked'
                                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border-indigo-500/35'
                                      : 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border-cyan-500/35'
                                  }`}
                                >
                                  {tr.code} · {tr.source === 'linked' ? 'Lié' : 'IA'}
                                </span>
                              ))}
                              {hiddenButtonTranslationsCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-md border border-slate-300 dark:border-[#343446] bg-slate-200/70 dark:bg-[#232330] text-[10px] font-semibold leading-none text-slate-700 dark:text-gray-300">
                                  +{hiddenButtonTranslationsCount}
                                </span>
                              )}
                            </span>
                          ) : null}
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                        </button>

                        {/* Menu déroulant unifié */}
                        {isTranslationMenuOpen && (
                          <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-[#16161E] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
                            <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-2 px-1">
                              Traduction & Langue
                            </div>

                            <div className="space-y-1.5">
                              {/* Traduire par IA (membres connectés uniquement) */}
                              {canTranslateWithAi ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsTranslationMenuOpen(false);
                                    setAiTranslateInitialEdit(false);
                                    setIsAiTranslateModalOpen(true);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/20 hover:bg-cyan-100 dark:hover:bg-cyan-950/40 border border-cyan-500/30 text-cyan-700 dark:text-cyan-200 text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                                    <span>Traduire par IA</span>
                                  </div>
                                  <span className="text-[10px] text-cyan-700 dark:text-cyan-400 font-mono">Projection</span>
                                </button>
                              ) : (
                                <div className="w-full px-3 py-2 rounded-xl bg-[#EDF1F5] dark:bg-[#1E1E28] border border-slate-300 dark:border-[#2C2C3A] text-slate-600 dark:text-gray-400 text-[11px] font-medium">
                                  Traduction IA réservée aux membres connectés
                                </div>
                              )}

                              {/* Traductions disponibles (chants liés + traductions IA enregistrées) */}
                              {hasAvailableTranslations && (
                                <div className="space-y-1 pt-1">
                                  <div className="flex items-center justify-between px-1">
                                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-gray-400">
                                      Traductions disponibles
                                    </span>
                                    <span className="text-[10px] font-semibold text-slate-500 dark:text-gray-500 font-mono">
                                      {availableTranslations.length}
                                    </span>
                                  </div>
                                  <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                                    {availableTranslations.map((tr) => {
                                      const isSelected = isBilingualMode && secondarySong?.id === tr.selectId;
                                      const isLinked = tr.source === 'linked';
                                      return (
                                        <button
                                          key={tr.key}
                                          type="button"
                                          onClick={() => {
                                            setSelectedSecondarySongId(tr.selectId);
                                            if (!isBilingualMode) handleToggleBilingualMode();
                                            setIsTranslationMenuOpen(false);
                                          }}
                                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                            isSelected
                                              ? isLinked
                                                ? 'bg-indigo-600/15 border-indigo-500/50 text-indigo-800 dark:text-indigo-100'
                                                : 'bg-cyan-600/15 border-cyan-500/50 text-cyan-800 dark:text-cyan-100'
                                              : isLinked
                                              ? 'bg-[#EDF1F5] dark:bg-[#1E1E28] border-slate-300 dark:border-[#2E2E3E] text-slate-800 dark:text-gray-200 hover:border-indigo-500/45 hover:bg-indigo-50 dark:hover:bg-indigo-950/25'
                                              : 'bg-[#EDF1F5] dark:bg-[#1E1E28] border-slate-300 dark:border-[#2E2E3E] text-slate-800 dark:text-gray-200 hover:border-cyan-500/45 hover:bg-cyan-50 dark:hover:bg-cyan-950/25'
                                          }`}
                                          title={`Activer la projection bilingue (${tr.code} · ${isLinked ? 'Lié' : 'IA'})`}
                                        >
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            {isLinked ? (
                                              <Globe className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                                            ) : (
                                              <Sparkles className="w-3.5 h-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" />
                                            )}
                                            <span className="truncate">{tr.label}</span>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                            {isSelected && (
                                              <Check className={`w-3.5 h-3.5 ${isLinked ? 'text-indigo-600 dark:text-indigo-300' : 'text-cyan-700 dark:text-cyan-300'}`} />
                                            )}
                                            <span
                                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${
                                                isLinked
                                                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border-indigo-500/35'
                                                  : 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border-cyan-500/35'
                                              }`}
                                            >
                                              {tr.code} · {isLinked ? 'Lié' : 'IA'}
                                            </span>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Éditer trad. (membres connectés uniquement) */}
                              {canTranslateWithAi && (activeAiTranslation || (isBilingualMode && secondarySong)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsTranslationMenuOpen(false);
                                    setAiTranslateInitialEdit(true);
                                    setIsAiTranslateModalOpen(true);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/20 hover:bg-amber-100 dark:hover:bg-amber-950/40 border border-amber-500/30 text-amber-700 dark:text-amber-200 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                  <span>Éditer la traduction</span>
                                </button>
                              )}

                              <div className="my-2 border-t border-slate-300 dark:border-[#252530]" />

                              {/* Toggle Bilingue */}
                              <div className="flex items-center justify-between px-2 py-1.5">
                                <div className="flex items-center gap-2">
                                  <Columns className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">Mode Bilingue</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleToggleBilingualMode}
                                  className={`w-9 h-5 rounded-full transition-colors relative p-0.5 cursor-pointer ${
                                    isBilingualMode ? 'bg-indigo-600' : 'bg-gray-700'
                                  }`}
                                >
                                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                                    isBilingualMode ? 'translate-x-4' : 'translate-x-0'
                                  }`} />
                                </button>
                              </div>

                              {/* Options bilingues si bilingue actif */}
                              {isBilingualMode && (
                                <div className="bg-[#EDF1F5] dark:bg-[#1C1C28] rounded-xl p-2.5 space-y-2 mt-1 border border-indigo-500/30">
                                  <div className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">Version secondaire :</div>
                                  
                                  {(availableLinkedVersions.length > 0 || activeAiTranslation) ? (
                                    <AppSelect
                                      value={secondarySong?.id || ''}
                                      onChange={setSelectedSecondarySongId}
                                      ariaLabel="Version secondaire"
                                      options={[
                                        ...availableLinkedVersions.map((lv) => {
                                          const lMeta = getLanguageMeta(lv.language);
                                          return {
                                            value: lv.id,
                                            label: `${lMeta.code} • ${lv.title}`
                                          };
                                        }),
                                        ...(activeAiTranslation
                                          ? [{
                                              value: `ai_${currentSong.id}`,
                                              label: `IA (${getLanguageMeta(activeAiTranslation.targetLanguage).code}) • ${activeAiTranslation.translatedTitle}`
                                            }]
                                          : [])
                                      ]}
                                      triggerClassName="w-full bg-slate-50 dark:bg-[#14141C] border border-indigo-500/40 hover:border-indigo-400 rounded-lg px-2.5 py-1.5 text-xs text-indigo-700 dark:text-indigo-200 font-medium"
                                    />
                                  ) : null}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsTranslationMenuOpen(false);
                                      setShowBilingualModal(true);
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-500/40 text-xs font-medium text-indigo-700 dark:text-indigo-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                    <span>{secondarySong ? 'Changer / Lier un autre chant' : 'Lier une version...'}</span>
                                  </button>

                                  {currentSong && rawSecondarySong && isRealLinkedSecondary && (
                                    <div className="pt-1.5 border-t border-indigo-500/20 space-y-1.5">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          {isAligningLinked ? (
                                            <Loader2 className="w-3 h-3 text-cyan-700 dark:text-cyan-400 animate-spin shrink-0" />
                                          ) : (
                                            <Sparkles className={`w-3 h-3 shrink-0 ${
                                              linkedAlignmentMeta.alignment
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : !linkedAlignmentMeta.structuresMatch
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-cyan-700 dark:text-cyan-400'
                                            }`} />
                                          )}
                                          <span className={`text-[10px] font-semibold truncate ${
                                            isAligningLinked
                                              ? 'text-cyan-700 dark:text-cyan-300'
                                              : linkedAlignmentMeta.alignment
                                              ? 'text-emerald-700 dark:text-emerald-300'
                                              : !linkedAlignmentMeta.structuresMatch
                                              ? 'text-amber-700 dark:text-amber-300'
                                              : 'text-slate-700 dark:text-gray-300'
                                          }`}>
                                            {isAligningLinked
                                              ? 'Alignement IA en cours...'
                                              : linkedAlignmentMeta.alignment
                                              ? 'Paroles ajustées par IA'
                                              : !linkedAlignmentMeta.structuresMatch
                                              ? 'Structure différente détectée'
                                              : 'Alignement logique (IA)'}
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                          {linkedAlignmentMeta.alignment && !isAligningLinked && (
                                            <button
                                              type="button"
                                              onClick={() => handleResetLinkedAlignment(linkedAlignmentMeta.pairKey)}
                                              className="p-1 rounded-md text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#262636] transition-colors cursor-pointer"
                                              title="Revenir au découpage brut du chant lié"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={isAligningLinked}
                                            onClick={() => {
                                              if (currentSong && rawSecondarySong) {
                                                void handleAlignLinkedLyrics(currentSong, rawSecondarySong, { force: true });
                                              }
                                            }}
                                            className="px-2 py-1 rounded-md bg-cyan-600/20 hover:bg-cyan-600/35 disabled:opacity-50 border border-cyan-500/40 text-[10px] font-bold text-cyan-700 dark:text-cyan-200 transition-colors cursor-pointer flex items-center gap-1"
                                            title="Ajuster logiquement les paroles et traductions entre les deux chants liés"
                                          >
                                            <Sparkles className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-300" />
                                            <span>{linkedAlignmentMeta.alignment ? 'Réajuster' : 'Ajuster par IA'}</span>
                                          </button>
                                        </div>
                                      </div>

                                      {alignLinkedError && (
                                        <p className="text-[10px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-500/30 rounded-lg px-2 py-1 leading-snug">
                                          {alignLinkedError}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  <div className="pt-1">
                                    <div className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 mb-1">Format d'affichage :</div>
                                    <div className="grid grid-cols-2 gap-1 bg-slate-50 dark:bg-[#141418] p-0.5 rounded-lg border border-slate-300 dark:border-[#2B2B38]">
                                      <button
                                        type="button"
                                        onClick={() => handleSetBilingualFormat('stacked')}
                                        className={`py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                          bilingualFormat === 'stacked'
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        Sous-titres
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSetBilingualFormat('columns')}
                                        className={`py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                          bilingualFormat === 'columns'
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        2 Colonnes
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Bouton Mise en page automatique */}
                      <button
                        type="button"
                        onClick={handleToggleAutoLayout}
                        className={`h-8 px-2.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer border whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                          autoLayout
                            ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-200'
                            : 'bg-slate-50 dark:bg-[#17171F] hover:bg-slate-200/70 dark:hover:bg-[#22222C] text-slate-700 dark:text-gray-200 border-slate-300 dark:border-[#2B2B38]'
                        }`}
                        title={
                          autoLayout
                            ? 'Mise en page auto active : divise les paroles en slides équilibrées selon la longueur du chant'
                            : 'Activer la mise en page automatique équilibrée'
                        }
                      >
                        <LayoutGrid className={`w-3.5 h-3.5 shrink-0 ${autoLayout ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-gray-400'}`} />
                        <span className="hidden xl:inline">Mise en page auto</span>
                        <span className="xl:hidden">Auto</span>
                      </button>
                    </div>
                  </div>
                )}

                {(activePupitreTab === 'bible' || activePupitreTab === 'media') && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activePupitreTab === 'media') {
                        mediaModuleRef.current?.addCurrentToQueue();
                      } else {
                        bibleModuleRef.current?.addCurrentToQueue();
                      }
                    }}
                    disabled={
                      activePupitreTab === 'media' ? !canProjectMedia : !canAddBibleToQueue
                    }
                    className={`h-8 px-2.5 rounded-xl disabled:opacity-35 disabled:pointer-events-none text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                      activePupitreTab === 'bible'
                        ? 'bg-amber-600/15 hover:bg-amber-600/25 border-amber-500/40 text-amber-700 dark:text-amber-300'
                        : 'bg-purple-600/15 hover:bg-purple-600/25 border-purple-500/40 text-purple-700 dark:text-purple-300'
                    }`}
                    title={
                      activePupitreTab === 'bible'
                        ? 'Ajouter ce passage à la file de projection sans le lancer en direct'
                        : 'Ajouter ce média à la file de projection sans le lancer en direct'
                    }
                  >
                    <ListPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Ajouter à la file</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (activePupitreTab === 'media') {
                      mediaModuleRef.current?.projectCurrent();
                    } else if (activePupitreTab === 'bible') {
                      bibleModuleRef.current?.projectCurrent();
                    } else {
                      setLiveDirectBible(null);
                      setLiveDirectSecondaryBible(null);
                      setLiveDirectMedia(null);
                      setIsBlackout(false);
                      setIsTextHidden(false);
                      try { safeStorageRemove('presentation_media_active'); } catch {}
                      broadcastCurrentState(
                        currentQueueItem,
                        currentSong,
                        activeSlideIndex,
                        false,
                        fontScale,
                        backgroundImage,
                        backgroundOverlay,
                        countdownActive,
                        countdownTime,
                        countdownTitle,
                        countdownThemeId,
                        null,
                        null,
                        liveDirectBibleFormat,
                        0,
                        null,
                        'songs'
                      );
                    }
                  }}
                  disabled={
                    activePupitreTab === 'media'
                      ? !canProjectMedia
                      : activePupitreTab === 'songs'
                      ? currentSlides.length === 0
                      : false
                  }
                  className={`h-8 px-3 rounded-xl border disabled:opacity-35 disabled:pointer-events-none text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 ${
                    activePupitreTab === 'bible'
                      ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 focus-visible:ring-amber-500'
                      : activePupitreTab === 'songs'
                      ? 'bg-blue-600 hover:bg-blue-500 border-blue-500 focus-visible:ring-blue-500'
                      : 'bg-purple-600 hover:bg-purple-500 border-purple-500 focus-visible:ring-purple-500'
                  }`}
                  title="Projeter sur l'écran externe"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Projeter</span>
                </button>
                </div>
              </div>
            </div>

            {/* Corps du module actif : Bible OU Média OU Grille de slides */}
            {activePupitreTab === 'bible' ? (
              <BibleProjectionModule
                ref={bibleModuleRef}
                onProjectLive={handleProjectLiveBible}
                onAddToQueue={handleAddBibleToQueue}
                activeLiveBibleRef={liveDirectBible ? (liveDirectSecondaryBible ? `${liveDirectBible.referenceText} (${liveDirectBible.version} • ${liveDirectSecondaryBible.version})` : `${liveDirectBible.referenceText} (${liveDirectBible.version})`) : null}
                liveSlides={liveDirectSlides}
                liveSlideIndex={liveDirectSlideIndex}
                onSelectLiveSlide={(idx) => {
                  setLiveDirectSlideIndex(idx);
                  setIsBlackout(false);
                  setIsTextHidden(false);
                }}
                onStopLive={handleStopLiveBible}
                onNextLiveVerse={handleNextLiveVerse}
                onPrevLiveVerse={handlePrevLiveVerse}
                onBilingualStateChange={handleBibleBilingualStateChange}
                onCanAddToQueueChange={setCanAddBibleToQueue}
                className="bg-transparent border-0 p-0 shadow-none"
              />
            ) : activePupitreTab === 'media' ? (
              <MediaProjectionModule
                ref={mediaModuleRef}
                activeMedia={liveDirectMedia}
                onProjectMedia={handleProjectMedia}
                onAddToQueue={handleAddMediaToQueue}
                onImportFilesToQueue={onImportFilesToQueue}
                isImportingMedia={isImportingMedia}
                importProgressLabel={importProgressLabel}
                onStopMedia={handleStopMedia}
                onCanProjectChange={setCanProjectMedia}
                className="bg-transparent border-0 p-0 shadow-none"
              />
            ) : (
              currentSlides.length === 0 ? (
                <div className="lg:flex-1 lg:min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-4 py-1 px-1">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                        Setlists disponibles
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-gray-500 tabular-nums">
                        {setlists.length}
                      </span>
                    </div>

                    {setlists.length === 0 ? (
                      <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-slate-300 dark:border-[#2B2B38] bg-slate-50/70 dark:bg-[#15151C] text-xs text-slate-500 dark:text-gray-400">
                        Aucune setlist enregistrée. Ajoutez un chant libre pour commencer la projection.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {setlists.map((st) => renderSetlistRow(st, 'card'))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 max-lg:max-h-[560px] lg:flex-1 lg:min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                  {(() => {
                    const renderSlideRow = (slide: PresentationSlide, sIdx: number) => {
                      const isCurrent = sIdx === clampedSlideIndex;
                      const isBibleSlide = slide.itemType === 'bible';
                      const directSlideDigit = isPupitreSongView && sIdx < 9 ? sIdx + 1 : null;

                      return (
                        <button
                          key={slide.id || sIdx}
                          ref={(el) => {
                            pupitreSlideRefs.current[sIdx] = el;
                          }}
                          type="button"
                          onClick={() => {
                            if (liveDirectBible) {
                              setLiveDirectSlideIndex(sIdx);
                            } else {
                              setActiveSlideIndex(sIdx);
                            }
                            setIsBlackout(false);
                            setIsTextHidden(false);
                          }}
                          className={`group w-full text-left px-3 py-2 flex items-start gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
                            isCurrent
                              ? isBibleSlide
                                ? 'bg-amber-50 dark:bg-amber-950/35 text-slate-900 dark:text-white focus-visible:ring-amber-500'
                                : 'bg-blue-50 dark:bg-blue-950/40 text-slate-900 dark:text-white focus-visible:ring-blue-500'
                              : 'bg-white dark:bg-[#15151A] hover:bg-slate-50 dark:hover:bg-[#1C1C23] text-slate-800 dark:text-gray-200 focus-visible:ring-blue-500'
                          }`}
                        >
                          {/* Fixed tabular slide index / direct hotkey */}
                          <span className="shrink-0 pt-0.5 w-6 flex justify-center">
                            {directSlideDigit !== null ? (
                              <kbd
                                title={`Accès direct : touche ${directSlideDigit}`}
                                className={`min-w-5 h-5 px-1 inline-flex items-center justify-center rounded border text-[10px] font-mono font-bold tabular-nums leading-none ${
                                  isCurrent
                                    ? isBibleSlide
                                      ? 'bg-amber-500 border-amber-500 text-black'
                                      : 'bg-blue-600 border-blue-500 text-white'
                                    : 'bg-slate-100 dark:bg-[#202028] border-slate-300 dark:border-[#30303C] text-slate-600 dark:text-gray-400 group-hover:text-slate-900 dark:group-hover:text-white'
                                }`}
                              >
                                {directSlideDigit}
                              </kbd>
                            ) : (
                              <span
                                className={`text-[11px] font-mono font-semibold tabular-nums leading-5 ${
                                  isCurrent
                                    ? isBibleSlide
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-blue-700 dark:text-blue-300'
                                    : 'text-slate-400 dark:text-gray-500'
                                }`}
                              >
                                {sIdx + 1}
                              </span>
                            )}
                          </span>

                          {/* Full ordered text lines */}
                          <div className="flex-1 min-w-0 space-y-0.5">
                            {slide.lines.map((line, lIdx) => (
                              <p
                                key={lIdx}
                                className={`text-[13px] leading-snug break-words ${
                                  isCurrent ? 'font-semibold' : 'font-normal'
                                }`}
                              >
                                {line}
                              </p>
                            ))}
                            {slide.isBilingual && slide.secondaryLines && slide.secondaryLines.length > 0 && (
                              <div className="pt-1 mt-1 border-t border-slate-200/80 dark:border-[#262632] space-y-0.5">
                                {slide.secondaryLines.map((sLine, slIdx) => (
                                  <p
                                    key={slIdx}
                                    className="text-xs italic leading-snug text-cyan-700 dark:text-cyan-300 break-words"
                                  >
                                    {sLine}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Active live label */}
                          {isCurrent && (
                            <span
                              className={`shrink-0 pt-0.5 text-[10px] font-bold tracking-wide whitespace-nowrap ${
                                isBibleSlide
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-blue-700 dark:text-blue-300'
                              }`}
                            >
                              EN DIRECT
                            </span>
                          )}
                        </button>
                      );
                    };

                    // Merge consecutive single-entry Bible slides under one clean section list
                    const displayBlocks: Array<{
                      key: string;
                      title: string;
                      sectionRepeat: number;
                      isWrappedRepeatGroup: boolean;
                      isBibleBlock: boolean;
                      entries: Array<{ slide: PresentationSlide; slideIndex: number }>;
                      shortcutKey: 'R' | 'P' | 'V' | null;
                    }> = [];

                    for (const group of pupitreSlideGroups) {
                      const firstEntry = group.entries[0];
                      const isBibleGroup = firstEntry?.slide.itemType === 'bible';

                      if (isBibleGroup) {
                        const prevBlock = displayBlocks[displayBlocks.length - 1];
                        if (prevBlock && prevBlock.isBibleBlock) {
                          prevBlock.entries.push(...group.entries);
                          continue;
                        }
                        displayBlocks.push({
                          key: `bible_block_${firstEntry.slideIndex}`,
                          title: firstEntry.slide.bibleReference || firstEntry.slide.songTitle || 'Passage biblique',
                          sectionRepeat: 1,
                          isWrappedRepeatGroup: false,
                          isBibleBlock: true,
                          entries: [...group.entries],
                          shortcutKey: null,
                        });
                        continue;
                      }

                      const firstIdx = firstEntry?.slideIndex ?? -1;
                      const shortcutKey =
                        pupitreCardShortcuts.chorusStarts.has(firstIdx)
                          ? 'R'
                          : pupitreCardShortcuts.bridgeStarts.has(firstIdx)
                          ? 'P'
                          : pupitreCardShortcuts.verseStarts.has(firstIdx)
                          ? 'V'
                          : null;

                      displayBlocks.push({
                        key: group.key,
                        title: group.baseSectionTitle,
                        sectionRepeat: group.sectionRepeat,
                        isWrappedRepeatGroup: group.isWrappedRepeatGroup,
                        isBibleBlock: false,
                        entries: group.entries,
                        shortcutKey,
                      });
                    }

                    return displayBlocks.map((block) => {
                      const hasActiveSlide = block.entries.some((e) => e.slideIndex === clampedSlideIndex);
                      return (
                        <section key={block.key} className="space-y-1">
                          {/* Clean section header */}
                          <div className="flex items-center justify-between gap-2 px-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <h4
                                className={`text-xs font-bold tracking-tight truncate ${
                                  block.isBibleBlock
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : hasActiveSlide
                                    ? 'text-blue-700 dark:text-blue-300'
                                    : 'text-slate-700 dark:text-gray-300'
                                }`}
                              >
                                {block.title}
                              </h4>
                              <span className="text-[11px] text-slate-500 dark:text-gray-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                                {block.entries.length} diapo{block.entries.length > 1 ? 's' : ''}
                              </span>
                              {block.sectionRepeat > 1 && (
                                <span
                                  title={`Section répétée ${block.sectionRepeat} fois`}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0"
                                >
                                  <span aria-hidden="true" className="text-slate-400 dark:text-gray-600 font-normal">·</span>
                                  <Repeat className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>×{block.sectionRepeat}</span>
                                </span>
                              )}
                            </div>

                            {block.shortcutKey && (
                              <kbd
                                title={`Raccourci section : touche ${block.shortcutKey}`}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold leading-none shrink-0 ${
                                  hasActiveSlide
                                    ? 'bg-blue-600/15 border-blue-500/40 text-blue-700 dark:text-blue-200'
                                    : 'bg-slate-100 dark:bg-[#1E1E26] border-slate-300 dark:border-[#30303E] text-slate-600 dark:text-gray-400'
                                }`}
                              >
                                {block.shortcutKey}
                              </kbd>
                            )}
                          </div>

                          {/* Ordered compact text rows */}
                          <div
                            className={`rounded-xl border overflow-hidden divide-y transition-colors ${
                              hasActiveSlide
                                ? block.isBibleBlock
                                  ? 'border-amber-400/80 dark:border-amber-500/60 divide-amber-200/70 dark:divide-amber-900/40'
                                  : 'border-blue-400/80 dark:border-blue-500/60 divide-blue-200/70 dark:divide-blue-900/40'
                                : block.isWrappedRepeatGroup
                                ? 'border-emerald-500/45 dark:border-emerald-500/40 divide-emerald-200/60 dark:divide-emerald-900/35'
                                : 'border-slate-200 dark:border-[#25252F] divide-slate-200 dark:divide-[#23232C]'
                            }`}
                          >
                            {block.entries.map(({ slide, slideIndex }) =>
                              renderSlideRow(slide, slideIndex)
                            )}
                          </div>
                        </section>
                      );
                    });
                  })()}
                </div>
              )
            )}
          </div>
        </div>
    </>
  );
};
