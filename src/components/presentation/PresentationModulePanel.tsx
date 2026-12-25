import React from 'react';
import { BiblePassageData, Song } from '../../types';
import { getLanguageMeta } from '../../utils/languageUtils';
import { CountdownThemeId, MediaPresentationState, PresentationQueueItem, PresentationSlide } from '../../utils/presentationUtils';
import { AppSelect } from '../AppSelect';
import { BibleProjectionHandle, BibleProjectionModule } from '../BibleProjectionModule';
import { MediaProjectionHandle, MediaProjectionModule } from '../MediaProjectionModule';
import { BookOpen, ChevronDown, Columns, Edit3, Film, Globe, Languages, LayoutGrid, ListPlus, Loader2, Music, Play, Repeat, RotateCcw, Sparkles } from 'lucide-react';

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
  clampedSlideIndex: number;
  countdownActive: boolean;
  countdownThemeId: CountdownThemeId;
  countdownTime: string;
  countdownTitle: string;
  currentQueueItem: PresentationQueueItem;
  currentSlides: PresentationSlide[];
  currentSong: Song;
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
  visibleQueueCount: any;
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
  clampedSlideIndex,
  countdownActive,
  countdownThemeId,
  countdownTime,
  countdownTitle,
  currentQueueItem,
  currentSlides,
  currentSong,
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
  visibleQueueCount,
}) => {
  return (
    <>
        <div className={`col-span-1 lg:col-span-8 w-full flex flex-col gap-4 ${activePupitreTab === 'songs' ? 'lg:relative' : ''}`}>
          <div className={`bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222226] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col gap-4 w-full ${activePupitreTab === 'songs' ? 'lg:absolute lg:inset-x-0 lg:top-0 lg:max-h-full' : ''}`}>
            {/* En-tête harmonisé avec sélecteur de modules et actions contextuelles */}
            <div className="flex items-center justify-between flex-wrap gap-2.5 pb-2.5 border-b border-slate-200 dark:border-[#202028] shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                {/* Onglets sélecteurs de modules (Pupitre, Bible, Média) */}
                <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#16161D] p-1 border border-slate-300 dark:border-[#262632] rounded-xl shadow-inner">
                  <button
                    type="button"
                    onClick={() => setActivePupitreTab('songs')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      activePupitreTab === 'songs'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-900/30 ring-1 ring-blue-400/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Pupitre</span>
                    {visibleQueueCount > 0 && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/40 text-blue-700 dark:text-blue-200">
                        {visibleQueueCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePupitreTab('bible')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      activePupitreTab === 'bible'
                        ? 'bg-amber-600 text-white shadow-md shadow-amber-900/30 ring-1 ring-amber-400/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Bible</span>
                    {liveDirectBible && (
                      <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-amber-400 text-black uppercase animate-pulse">
                        En direct
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePupitreTab('media')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      activePupitreTab === 'media'
                        ? 'bg-purple-600 text-white shadow-md shadow-purple-900/30 ring-1 ring-purple-400/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#20202A]'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>Média</span>
                    {liveDirectMedia?.isActive && (
                      <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-purple-400 text-black uppercase animate-pulse">
                        En direct
                      </span>
                    )}
                  </button>
                </div>

                {/* Info contextuelle module Pupitre */}
                {activePupitreTab === 'songs' && (
                  <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-[#242430] text-xs text-slate-600 dark:text-gray-400 font-medium">
                    {currentQueueItem?.type === 'bible' && currentQueueItem.bibleData ? (
                      <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                        <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Verset : {currentQueueItem.bibleData.referenceText} ({currentSlides.length})</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-slate-700 dark:text-gray-300">
                        <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Slides ({currentSlides.length})</span>
                        {isBilingualMode && secondarySong && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40">
                            Bilingue {getLanguageMeta(currentSong?.language).code} + {getLanguageMeta(secondarySong.language).code}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Actions à droite : options Pupitre + bouton Projeter sur l'écran */}
              <div className="flex items-center gap-2 flex-wrap ml-auto">
                {activePupitreTab === 'songs' && currentSong && currentQueueItem?.type !== 'bible' && (
                  <div className="flex items-center gap-2 flex-wrap">
                  {/* Contrôles Mode Bilingue & Traduction IA unifiés (uniquement pour les chants) */}
                  <div className="flex items-center gap-2 relative">
                      {/* Bouton Menu Traduction & Bilingue */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setIsTranslationMenuOpen(prev => !prev)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer border shadow-xs ${
                            isBilingualMode || activeAiTranslation
                              ? 'bg-indigo-600/25 hover:bg-indigo-600/35 text-indigo-700 dark:text-indigo-200 border-indigo-500/50'
                              : 'bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200 dark:hover:bg-[#222230] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#2D2D3A]'
                          }`}
                          title="Options de traduction et de projection bilingue"
                        >
                          <Languages className={`w-4 h-4 ${isBilingualMode || activeAiTranslation ? 'text-indigo-600 dark:text-indigo-400' : 'text-cyan-700 dark:text-cyan-400'}`} />
                          <span>Traductions & Bilingue</span>
                          {isBilingualMode && (
                            <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/40 text-[10px] text-indigo-700 dark:text-indigo-200 font-mono flex items-center gap-1">
                              {isAligningLinked && <Loader2 className="w-2.5 h-2.5 animate-spin text-cyan-700 dark:text-cyan-300" />}
                              <span>Bilingue ON</span>
                            </span>
                          )}
                          {activeAiTranslation && !isBilingualMode && (
                            <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/30 text-[10px] text-cyan-700 dark:text-cyan-200 font-mono">
                              {getLanguageMeta(activeAiTranslation.targetLanguage).code}
                            </span>
                          )}
                          <ChevronDown className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400" />
                        </button>

                        {/* Menu déroulant unifié */}
                        {isTranslationMenuOpen && (
                          <div className="absolute left-0 top-full mt-2 w-72 bg-slate-50 dark:bg-[#16161E] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
                            <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-2 px-1">
                              Traduction & Langue
                            </div>

                            <div className="space-y-1.5">
                              {/* Traduire par IA */}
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
                                <span className="text-[10px] text-cyan-700 dark:text-cyan-400 font-mono">Gratuit</span>
                              </button>

                              {/* Éditer trad. */}
                              {(activeAiTranslation || (isBilingualMode && secondarySong)) && (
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                          autoLayout
                            ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-700 dark:text-emerald-200 shadow-xs'
                            : 'bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200 dark:hover:bg-[#222230] text-slate-700 dark:text-gray-300 border-slate-300 dark:border-[#2D2D3A]'
                        }`}
                        title={
                          autoLayout
                            ? 'Mise en page auto active : divise les paroles en slides équilibrées selon la longueur du chant'
                            : 'Activer la mise en page automatique équilibrée'
                        }
                      >
                        <LayoutGrid className={`w-3.5 h-3.5 ${autoLayout ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-gray-400'}`} />
                        <span>Mise en page auto</span>
                      </button>
                    </div>
                  </div>
                )}

                {activePupitreTab === 'bible' && bibleBilingualState.enabled && (
                  <div className="flex items-center gap-0.5 bg-white dark:bg-[#101018] p-0.5 rounded-lg border border-slate-300 dark:border-[#2B2B3B] shrink-0">
                    <button
                      type="button"
                      onClick={() => bibleModuleRef.current?.setBilingualFormat('stacked')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        bibleBilingualState.format === 'stacked'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                      }`}
                      title="Affichage empilé (Version 1 au-dessus, Version 2 en dessous)"
                    >
                      Empilé
                    </button>
                    <button
                      type="button"
                      onClick={() => bibleModuleRef.current?.setBilingualFormat('columns')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        bibleBilingualState.format === 'columns'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                      }`}
                      title="Affichage en 2 colonnes côte-à-côte"
                    >
                      2 Colonnes
                    </button>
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
                    className={`px-3 py-1.5 rounded-xl disabled:opacity-35 disabled:pointer-events-none text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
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
                      try { localStorage.removeItem('presentation_media_active'); } catch {}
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
                  className={`px-3.5 py-1.5 rounded-xl disabled:opacity-35 disabled:pointer-events-none text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-sm ${
                    activePupitreTab === 'bible'
                      ? 'bg-amber-600 hover:bg-amber-500'
                      : activePupitreTab === 'songs'
                      ? 'bg-blue-600 hover:bg-blue-500'
                      : 'bg-purple-600 hover:bg-purple-500'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Projeter sur l'écran</span>
                </button>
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
                onStopMedia={handleStopMedia}
                onCanProjectChange={setCanProjectMedia}
                className="bg-transparent border-0 p-0 shadow-none"
              />
            ) : (
              currentSlides.length === 0 ? (
                <div className="text-center py-10 text-slate-500 dark:text-gray-600 text-xs">
                  Sélectionnez un élément dans la file pour afficher ses sections.
                </div>
              ) : (
                <div className="grid grid-cols-1 auto-rows-max content-start gap-2.5 max-lg:max-h-[460px] lg:flex-initial lg:min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                  {(() => {
                    const renderPupitreSlideCard = (slide: PresentationSlide, sIdx: number, hideRepeatBadge = false) => {
                      const isCurrent = sIdx === clampedSlideIndex;
                      const isBibleSlide = slide.itemType === 'bible';
                      const sectionShortcutKey =
                        !isBibleSlide && pupitreCardShortcuts.chorusStarts.has(sIdx)
                          ? 'R'
                          : !isBibleSlide && pupitreCardShortcuts.bridgeStarts.has(sIdx)
                          ? 'P'
                          : !isBibleSlide && pupitreCardShortcuts.verseStarts.has(sIdx)
                          ? 'V'
                          : null;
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
                          className={`text-left p-3.5 rounded-xl border flex flex-col justify-between shrink-0 transition-all cursor-pointer relative overflow-hidden group ${
                            isCurrent
                              ? isBibleSlide
                                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 ring-2 ring-amber-500/40 text-slate-900 dark:text-white shadow-lg shadow-amber-950/50'
                                : 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 ring-2 ring-blue-500/40 text-slate-900 dark:text-white shadow-lg shadow-blue-950/50'
                              : 'bg-slate-50 dark:bg-[#16161B] hover:bg-slate-200/70 dark:hover:bg-[#1E1E24] border-slate-300 dark:border-[#2A2A33] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {/* En-tête de la slide card */}
                          <div className={`flex items-center justify-between gap-2 w-full mb-2 ${isCurrent ? 'pr-3' : ''}`}>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded truncate ${
                              isCurrent
                                ? isBibleSlide ? 'bg-amber-500 text-black font-extrabold' : 'bg-blue-600 text-white'
                                : 'bg-[#EDF1F5] dark:bg-[#22222A] text-slate-600 dark:text-gray-400 group-hover:text-blue-800 dark:group-hover:text-blue-300'
                            }`}>
                              {slide.sectionTitle || `Slide ${sIdx + 1}`}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {!hideRepeatBadge && !isBibleSlide && (slide.sectionRepeat ?? 1) > 1 && (
                                <span
                                  title={`Répété ${slide.sectionRepeat} fois`}
                                  aria-label={`Répété ${slide.sectionRepeat} fois`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold font-mono tabular-nums leading-none"
                                >
                                  <Repeat className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>×{slide.sectionRepeat}</span>
                                </span>
                              )}
                              {sectionShortcutKey && (
                                <kbd
                                  title={`Raccourci section : touche ${sectionShortcutKey}`}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums leading-none ${
                                    isCurrent
                                      ? 'bg-blue-600/15 dark:bg-blue-500/25 border-blue-500/40 text-blue-700 dark:text-blue-200'
                                      : 'bg-slate-100 dark:bg-[#22222A] border-slate-300 dark:border-[#343440] text-slate-700 dark:text-gray-200'
                                  }`}
                                >
                                  {sectionShortcutKey}
                                </kbd>
                              )}
                              {directSlideDigit !== null ? (
                                <kbd
                                  title={`Accès direct : touche ${directSlideDigit}`}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold tabular-nums leading-none ${
                                    isCurrent
                                      ? 'bg-blue-600/15 dark:bg-blue-500/25 border-blue-500/40 text-blue-700 dark:text-blue-200'
                                      : 'bg-slate-100 dark:bg-[#22222A] border-slate-300 dark:border-[#343440] text-slate-600 dark:text-gray-400'
                                  }`}
                                >
                                  {directSlideDigit}
                                </kbd>
                              ) : (
                                <span className="text-[10px] font-mono tabular-nums text-gray-500">
                                  #{sIdx + 1}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Lignes de paroles ou verset */}
                          <div className="space-y-0.5 flex-1">
                            {slide.lines.slice(0, 2).map((line, lIdx) => (
                              <p key={lIdx} className="text-xs leading-snug line-clamp-1 opacity-90 font-medium">
                                {line}
                              </p>
                            ))}
                            {slide.isBilingual && slide.secondaryLines && slide.secondaryLines.length > 0 && (
                              <div className="pt-1 border-t border-indigo-500/20 mt-1 space-y-0.5">
                                {slide.secondaryLines.slice(0, 2).map((sLine, slIdx) => (
                                  <p key={slIdx} className="text-[11px] leading-snug line-clamp-1 text-cyan-700 dark:text-cyan-300 italic opacity-85">
                                    {sLine}
                                  </p>
                                ))}
                              </div>
                            )}
                            {!slide.isBilingual && slide.lines.length > 2 && (
                              <p className="text-[10px] text-gray-500 italic">+{slide.lines.length - 2} ligne(s)</p>
                            )}
                          </div>

                          {isCurrent && (
                            <div className="absolute top-1 right-1">
                              <span className="flex h-2 w-2 relative">
                                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isBibleSlide ? 'bg-amber-400' : 'bg-blue-400'}`} />
                                <span className={`relative inline-flex rounded-full h-2 w-2 ${isBibleSlide ? 'bg-amber-500' : 'bg-blue-500'}`} />
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    };

                    return pupitreSlideGroups.map((group) => {
                      if (!group.isWrappedRepeatGroup) {
                        return group.entries.map(({ slide, slideIndex }) =>
                          renderPupitreSlideCard(slide, slideIndex, false)
                        );
                      }

                      const hasActiveChild = group.entries.some(e => e.slideIndex === clampedSlideIndex);
                      return (
                        <div
                          key={group.key}
                          className={`rounded-2xl border p-2 space-y-2 transition-colors ${
                            hasActiveChild
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/15 border-emerald-500/60 dark:border-emerald-500/50 shadow-xs'
                              : 'bg-slate-100/70 dark:bg-[#131318] border-emerald-500/35 dark:border-emerald-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-gray-200 truncate">
                                {group.baseSectionTitle}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                                ({group.entries.length} slides)
                              </span>
                            </div>
                            <span
                              title={`Section répétée ${group.sectionRepeat} fois`}
                              aria-label={`Section répétée ${group.sectionRepeat} fois`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold font-mono tabular-nums leading-none shrink-0"
                            >
                              <Repeat className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>×{group.sectionRepeat}</span>
                            </span>
                          </div>
                          <div className="grid grid-cols-1 auto-rows-max gap-2">
                            {group.entries.map(({ slide, slideIndex }) =>
                              renderPupitreSlideCard(slide, slideIndex, true)
                            )}
                          </div>
                        </div>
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
