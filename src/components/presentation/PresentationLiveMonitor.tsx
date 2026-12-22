import React from 'react';
import { BiblePassageData, Song } from '../../types';
import { stripParentheses } from '../../utils/chordUtils';
import { COUNTDOWN_THEMES, CountdownThemeId, DEFAULT_BASE_FONT_SIZE_PX, DEFAULT_TEXT_ANIMATION, MAX_BASE_FONT_SIZE_PX, MIN_BASE_FONT_SIZE_PX, MediaPresentationState, PresentationQueueItem, PresentationSlide, PresentationState, PresentationTextAnimationConfig, areTextAnimationsEqual, cleanBibleVerseText, formatRemainingTime, getCountdownTheme, getTargetTimestampFromTime, saveFontScale } from '../../utils/presentationUtils';
import { TextAnimationSettingsPanel } from '../TextAnimationSettingsPanel';
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, Clock, Eraser, EyeOff, Image as ImageIcon, Music, Palette, Play, Repeat, RotateCcw, Sliders, Snowflake, Sparkles, Square, Timer, Type, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface PresentationLiveMonitorProps {
  activeSlide: PresentationSlide;
  activeSlideIndex: number;
  activeSongIndex: number;
  backgroundImage: string;
  backgroundOverlay: number;
  baseFontSize: number;
  cdInfo: { formatted: string; hasHours: boolean; isExpired: boolean; hours: number; minutes: number; seconds: number; };
  clampedSlideIndex: number;
  countdownActive: boolean;
  countdownThemeId: CountdownThemeId;
  countdownTime: string;
  countdownTitle: string;
  currentQueueItem: PresentationQueueItem;
  currentSlides: PresentationSlide[];
  currentSong: Song;
  fontScale: number;
  frozenState: PresentationState | null;
  goToNextSlide: () => void;
  goToPrevSlide: () => void;
  handleAddMinutes: any;
  handleAdjustBaseFontSize: any;
  handleAdjustFontScale: any;
  handleChangeTextAnimation: any;
  handleResetFontScale: any;
  handleResetTextAnimation: any;
  handleSelectCountdownTheme: any;
  handleSetBaseFontSize: any;
  handleSetCountdownTime: any;
  handleSetCountdownTitle: any;
  handleSetFontScalePreset: any;
  handleToggleCountdown: any;
  isBlackout: boolean;
  isFrozen: boolean;
  isSettingsMenuOpen: boolean;
  isTextHidden: boolean;
  liveDirectBible: BiblePassageData | null;
  liveDirectMedia: MediaPresentationState | null;
  liveDirectSecondaryBible: BiblePassageData | null;
  liveDirectSlideIndex: number;
  liveDirectSlides: PresentationSlide[];
  nextSlidePreview: any;
  queueItems: PresentationQueueItem[];
  regieNow: number;
  setActiveSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setFontScale: React.Dispatch<React.SetStateAction<number>>;
  setIsBackgroundModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBlackout: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSettingsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTextHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setLiveDirectSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setSettingsMenuTab: React.Dispatch<React.SetStateAction<'text' | 'background' | 'countdown' | 'animation'>>;
  settingsMenuRef: React.RefObject<HTMLDivElement>;
  settingsMenuTab: 'text' | 'background' | 'countdown' | 'animation';
  textAnimation: PresentationTextAnimationConfig;
  toggleBlackout: any;
  toggleFreeze: any;
  toggleTextHidden: any;
}

export const PresentationLiveMonitor: React.FC<PresentationLiveMonitorProps> = ({
  activeSlide,
  activeSlideIndex,
  activeSongIndex,
  backgroundImage,
  backgroundOverlay,
  baseFontSize,
  cdInfo,
  clampedSlideIndex,
  countdownActive,
  countdownThemeId,
  countdownTime,
  countdownTitle,
  currentQueueItem,
  currentSlides,
  currentSong,
  fontScale,
  frozenState,
  goToNextSlide,
  goToPrevSlide,
  handleAddMinutes,
  handleAdjustBaseFontSize,
  handleAdjustFontScale,
  handleChangeTextAnimation,
  handleResetFontScale,
  handleResetTextAnimation,
  handleSelectCountdownTheme,
  handleSetBaseFontSize,
  handleSetCountdownTime,
  handleSetCountdownTitle,
  handleSetFontScalePreset,
  handleToggleCountdown,
  isBlackout,
  isFrozen,
  isSettingsMenuOpen,
  isTextHidden,
  liveDirectBible,
  liveDirectMedia,
  liveDirectSecondaryBible,
  liveDirectSlideIndex,
  liveDirectSlides,
  nextSlidePreview,
  queueItems,
  regieNow,
  setActiveSlideIndex,
  setFontScale,
  setIsBackgroundModalOpen,
  setIsBlackout,
  setIsSettingsMenuOpen,
  setIsTextHidden,
  setLiveDirectSlideIndex,
  setSettingsMenuTab,
  settingsMenuRef,
  settingsMenuTab,
  textAnimation,
  toggleBlackout,
  toggleFreeze,
  toggleTextHidden,
}) => {
  return (
    <>
          <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222226] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col gap-4">
            
            {/* En-tête Moniteur : Ligne 1 (Titre + Navigation) & Ligne 2 (Actions Live + Réglages) */}
            <div className="flex flex-col gap-2.5 border-b border-slate-200 dark:border-[#202026] pb-3">
              {/* Ligne 1 : Titre lisible + Compteur à gauche, Navigation Précédent/Suivant à droite */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                    {liveDirectMedia?.isActive
                      ? liveDirectMedia.title
                      : liveDirectBible
                      ? liveDirectBible.referenceText
                      : currentQueueItem?.type === 'bible' && currentQueueItem.bibleData
                      ? currentQueueItem.bibleData.referenceText
                      : currentSong
                      ? stripParentheses(currentSong.title)
                      : 'Aucun élément actif'}
                  </h3>
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-gray-400 mt-0.5 flex items-center gap-1.5 truncate">
                    <span>
                      {liveDirectBible
                        ? `Diapo ${liveDirectSlideIndex + 1} / ${liveDirectSlides.length}`
                        : currentSlides.length > 0
                        ? `Diapo ${clampedSlideIndex + 1} / ${currentSlides.length}`
                        : 'Prêt à projeter'}
                    </span>
                    {isFrozen && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyan-700 dark:text-cyan-300 font-sans font-bold">Figé en salle</span>
                      </>
                    )}
                    {isBlackout && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-600 dark:text-amber-400 font-sans font-semibold">Écran noir</span>
                      </>
                    )}
                    {!isBlackout && isTextHidden && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyan-600 dark:text-cyan-400 font-sans font-semibold">Fond seul</span>
                      </>
                    )}
                    {!isBlackout && !isTextHidden && countdownActive && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-600 dark:text-blue-400 font-sans font-semibold">Décompte {cdInfo.formatted}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#16161D] p-1 rounded-xl border border-slate-300 dark:border-[#262632] shrink-0">
                  <button
                    type="button"
                    onClick={goToPrevSlide}
                    disabled={liveDirectBible ? liveDirectSlideIndex === 0 : (activeSongIndex === 0 && activeSlideIndex === 0)}
                    className="w-8 h-8 rounded-lg text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center"
                    title="Précédent (Flèche Gauche)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={goToNextSlide}
                    disabled={liveDirectBible ? liveDirectSlideIndex >= liveDirectSlides.length - 1 : (activeSongIndex >= queueItems.length - 1 && activeSlideIndex >= currentSlides.length - 1)}
                    className={`w-8 h-8 rounded-lg text-white disabled:opacity-25 disabled:cursor-not-allowed font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center ${
                      liveDirectBible ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'
                    }`}
                    title="Suivant (Flèche Droite / Espace)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Ligne 2 : Actions Live directes (Noir, Fond seul, Figer) + Menu unique Réglages */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleBlackout}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isBlackout
                        ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-xs ring-1 ring-amber-400/50'
                        : 'bg-slate-50 dark:bg-[#16161D] border border-slate-300 dark:border-[#262632] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
                    }`}
                    title="Masquer ou afficher l'écran externe (Touche B)"
                  >
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Noir</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleTextHidden}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isTextHidden
                        ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-xs ring-1 ring-cyan-400/50'
                        : 'bg-slate-50 dark:bg-[#16161D] border border-slate-300 dark:border-[#262632] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
                    }`}
                    title="Fond seul : masquer paroles et versets (Touche C)"
                  >
                    <Eraser className="w-3.5 h-3.5 shrink-0" />
                    <span>Fond seul</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleFreeze}
                    aria-pressed={isFrozen}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isFrozen
                        ? 'bg-cyan-600 hover:bg-cyan-500 border border-cyan-500 text-white shadow-xs ring-1 ring-cyan-400/50'
                        : 'bg-slate-50 dark:bg-[#16161D] border border-slate-300 dark:border-[#262632] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
                    }`}
                    title="Figer l'écran salle pour préparer la suite sans coupure (Touche G)"
                  >
                    <Snowflake className="w-3.5 h-3.5 shrink-0" />
                    <span>{isFrozen ? 'Figé' : 'Figer'}</span>
                  </button>
                </div>

                {/* Menu unifié Réglages (Texte, Arrière-plan, Décompte) */}
                <div className="relative shrink-0" ref={settingsMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsMenuOpen(prev => {
                        const next = !prev;
                        if (next && countdownActive) {
                          setSettingsMenuTab('countdown');
                        }
                        return next;
                      });
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 relative ${
                      isSettingsMenuOpen
                        ? 'bg-blue-600 text-white shadow-xs'
                        : countdownActive
                        ? 'bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-700 dark:text-blue-300'
                        : 'bg-slate-50 dark:bg-[#16161D] border border-slate-300 dark:border-[#262632] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
                    }`}
                    title="Réglages de projection (Texte, Arrière-plan, Décompte, Animation)"
                  >
                    <Sliders className="w-3.5 h-3.5 shrink-0" />
                    <span>Réglages</span>
                    <ChevronDown className={`w-3 h-3 shrink-0 transition-transform ${isSettingsMenuOpen ? 'rotate-180' : ''}`} />
                    {!isSettingsMenuOpen && (countdownActive || Math.abs(fontScale - 1.0) > 0.05 || baseFontSize !== DEFAULT_BASE_FONT_SIZE_PX || Boolean(backgroundImage) || !areTextAnimationsEqual(textAnimation, DEFAULT_TEXT_ANIMATION)) && (
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${countdownActive ? 'bg-blue-500' : 'bg-purple-500'}`} />
                    )}
                  </button>

                  {isSettingsMenuOpen && (
                    <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#14141A] border border-slate-300 dark:border-[#2B2B38] rounded-2xl p-3.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-3 text-xs text-slate-800 dark:text-gray-200 max-h-[85vh] overflow-y-auto">
                      {/* Onglets du menu Réglages + Bouton fermer */}
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#22222E]">
                        <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#1C1C26] p-1 rounded-xl flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => setSettingsMenuTab('text')}
                            className={`flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              settingsMenuTab === 'text'
                                ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Type className="w-3 h-3 shrink-0" />
                            <span>Texte</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettingsMenuTab('background')}
                            className={`flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              settingsMenuTab === 'background'
                                ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <ImageIcon className="w-3 h-3 shrink-0" />
                            <span>Fond</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettingsMenuTab('countdown')}
                            className={`flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              settingsMenuTab === 'countdown'
                                ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                                : countdownActive
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Timer className={`w-3 h-3 shrink-0 ${countdownActive ? 'text-blue-500' : ''}`} />
                            <span>Décompte</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettingsMenuTab('animation')}
                            className={`flex-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              settingsMenuTab === 'animation'
                                ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                                : !areTextAnimationsEqual(textAnimation, DEFAULT_TEXT_ANIMATION)
                                ? 'text-purple-600 dark:text-purple-400'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>Anim.</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsSettingsMenuOpen(false)}
                          className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer shrink-0"
                          title="Fermer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Onglet Texte */}
                      {settingsMenuTab === 'text' && (
                        <div className="flex flex-col gap-2.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-gray-200">
                            <span className="flex items-center gap-1.5">
                              <Type className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span>Taille du texte</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-blue-600 dark:text-blue-400 font-bold tabular-nums">{Math.round(fontScale * 100)}%</span>
                              {(Math.abs(fontScale - 1.0) > 0.02 || baseFontSize !== DEFAULT_BASE_FONT_SIZE_PX) && (
                                <button
                                  type="button"
                                  onClick={handleResetFontScale}
                                  className="text-[10px] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5 rounded cursor-pointer transition-colors"
                                  title={`Réinitialiser (100% · ${DEFAULT_BASE_FONT_SIZE_PX}px)`}
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug">
                            Taille uniforme pour paroles, mode bilingue et versets bibliques.
                          </p>

                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { label: 'Petit', val: 0.8 },
                              { label: 'Normal', val: 1.0 },
                              { label: 'Grand', val: 1.35 },
                            ].map(preset => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => handleSetFontScalePreset(preset.val)}
                                className={`py-1.5 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer text-center ${
                                  Math.abs(fontScale - preset.val) < 0.06
                                    ? 'bg-blue-600 border-blue-500 text-white'
                                    : 'bg-[#EDF1F5] dark:bg-[#1E1E28] border-slate-300 dark:border-[#2A2A38] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleAdjustFontScale(-0.1)}
                              disabled={fontScale <= 0.5}
                              className="w-7 h-7 rounded-lg bg-[#EDF1F5] dark:bg-[#20202C] hover:bg-slate-200 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer"
                              title="Diminuer (-)"
                            >
                              <ZoomOut className="w-3.5 h-3.5" />
                            </button>

                            <input
                              type="range"
                              min="0.5"
                              max="2.2"
                              step="0.05"
                              value={fontScale}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setFontScale(val);
                                saveFontScale(val);
                              }}
                              className="flex-1 h-1.5 bg-[#EDF1F5] dark:bg-[#252533] rounded-lg appearance-none cursor-pointer accent-blue-500"
                            />

                            <button
                              type="button"
                              onClick={() => handleAdjustFontScale(0.1)}
                              disabled={fontScale >= 2.2}
                              className="w-7 h-7 rounded-lg bg-[#EDF1F5] dark:bg-[#20202C] hover:bg-slate-200 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer"
                              title="Agrandir (+)"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="pt-2 border-t border-slate-200 dark:border-[#262634] flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-700 dark:text-gray-300">
                              <span className="font-medium">Taille de base</span>
                              <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">{baseFontSize} px</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAdjustBaseFontSize(-2)}
                                disabled={baseFontSize <= MIN_BASE_FONT_SIZE_PX}
                                className="w-6 h-6 rounded-md bg-[#EDF1F5] dark:bg-[#20202C] hover:bg-slate-200 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer text-xs font-bold"
                                title="Réduire la taille de base"
                              >
                                -
                              </button>
                              <div className="grid grid-cols-3 gap-1 flex-1">
                                {[36, DEFAULT_BASE_FONT_SIZE_PX, 56].map(px => (
                                  <button
                                    key={px}
                                    type="button"
                                    onClick={() => handleSetBaseFontSize(px)}
                                    className={`py-1 text-[10px] font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                                      baseFontSize === px
                                        ? 'bg-amber-500/25 border-amber-400/60 text-amber-700 dark:text-amber-200'
                                        : 'bg-[#EDF1F5] dark:bg-[#1E1E28] border-slate-300 dark:border-[#2A2A38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                  >
                                    {px}px
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAdjustBaseFontSize(2)}
                                disabled={baseFontSize >= MAX_BASE_FONT_SIZE_PX}
                                className="w-6 h-6 rounded-md bg-[#EDF1F5] dark:bg-[#20202C] hover:bg-slate-200 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer text-xs font-bold"
                                title="Augmenter la taille de base"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Onglet Fond */}
                      {settingsMenuTab === 'background' && (
                        <div className="flex flex-col gap-3">
                          <div className="rounded-xl border border-slate-200 dark:border-[#252532] bg-white dark:bg-[#181820] p-3 flex items-center gap-3">
                            <div
                              className="w-16 h-10 rounded-lg bg-black border border-slate-300 dark:border-[#2D2D3B] bg-cover bg-center shrink-0 relative overflow-hidden"
                              style={backgroundImage ? { backgroundImage: `url("${backgroundImage}")` } : undefined}
                            >
                              {backgroundImage && (
                                <div className="absolute inset-0 bg-black" style={{ opacity: backgroundOverlay }} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                                {backgroundImage ? 'Image d\'arrière-plan active' : 'Fond noir par défaut'}
                              </span>
                              <span className="text-[11px] text-slate-600 dark:text-gray-400 block mt-0.5 tabular-nums">
                                Assombrissement : {Math.round(backgroundOverlay * 100)}%
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setIsSettingsMenuOpen(false);
                              setIsBackgroundModalOpen(true);
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Choisir ou modifier l'arrière-plan</span>
                          </button>
                        </div>
                      )}

                      {/* Onglet Décompte */}
                      {settingsMenuTab === 'countdown' && (
                        <div className="flex flex-col gap-3">
                          <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            countdownActive
                              ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500/40 shadow-inner'
                              : 'bg-white dark:bg-[#18181C] border-slate-200 dark:border-[#25252B]'
                          }`}>
                            <div className="min-w-0">
                              <span className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider block">
                                {countdownActive ? 'Diffusion en direct' : 'Prêt à diffuser'}
                              </span>
                              <div className="flex items-baseline gap-2 mt-0.5">
                                <span className="font-mono font-black text-2xl text-slate-900 dark:text-white tracking-wider tabular-nums">
                                  {cdInfo.formatted}
                                </span>
                                <span className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                                  {cdInfo.isExpired ? '• Événement commencé' : `• Prévu à ${countdownTime}`}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={handleToggleCountdown}
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-md shrink-0 ${
                                countdownActive
                                  ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-900/30 ring-1 ring-amber-400/40'
                                  : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/30 ring-1 ring-blue-400/40'
                              }`}
                              title={countdownActive ? 'Arrêter la projection du décompte' : 'Projeter ce décompte sur le grand écran'}
                            >
                              {countdownActive ? (
                                <>
                                  <Square className="w-3.5 h-3.5 fill-current" />
                                  <span>Arrêter</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Diffuser</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                              <label htmlFor="countdown-time-input" className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>Heure de début</span>
                              </label>
                              <span className="text-[10px] font-mono text-gray-500">HH:MM</span>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                id="countdown-time-input"
                                type="time"
                                value={countdownTime}
                                onChange={(e) => handleSetCountdownTime(e.target.value)}
                                className="flex-1 bg-white dark:bg-[#18181E] border border-slate-300 dark:border-[#2B2B38] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:border-blue-500 transition-colors"
                              />

                              <div className="flex items-center gap-1 shrink-0">
                                {[5, 10, 15, 30].map(mins => (
                                  <button
                                    key={mins}
                                    type="button"
                                    onClick={() => handleAddMinutes(mins)}
                                    className="px-2 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C24] hover:bg-slate-200 dark:hover:bg-[#252530] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#2D2D3A] text-[11px] font-medium transition-colors cursor-pointer"
                                    title={`Régler l'heure à dans ${mins} minutes`}
                                  >
                                    +{mins}m
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label htmlFor="countdown-title-input" className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block">
                              Message / Intitulé affiché
                            </label>
                            <input
                              id="countdown-title-input"
                              type="text"
                              value={countdownTitle}
                              onChange={(e) => handleSetCountdownTitle(e.target.value)}
                              placeholder="Ex: Le culte commence dans"
                              className="w-full bg-white dark:bg-[#18181E] border border-slate-300 dark:border-[#2B2B38] rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600"
                            />

                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {[
                                'Le culte commence dans',
                                'Début de la célébration',
                                'Bienvenue',
                                'Début du concert'
                              ].map(preset => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => handleSetCountdownTitle(preset)}
                                  className={`text-[10px] px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                                    countdownTitle === preset
                                      ? 'bg-blue-600/20 border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold'
                                      : 'bg-[#EDF1F5] dark:bg-[#181820] border-slate-300 dark:border-[#262630] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#202028]'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#22222B]">
                            <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
                                <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>Style & Lueur ({COUNTDOWN_THEMES.length} thèmes)</span>
                              </label>
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 font-medium">
                                {getCountdownTheme(countdownThemeId).name}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar pr-0.5">
                              {COUNTDOWN_THEMES.map(th => {
                                const isSelected = countdownThemeId === th.id;
                                return (
                                  <button
                                    key={th.id}
                                    type="button"
                                    onClick={() => handleSelectCountdownTheme(th.id)}
                                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                                      isSelected
                                        ? 'bg-blue-600/25 border-blue-400/80 ring-1 ring-blue-500/50 text-slate-900 dark:text-white shadow-xs'
                                        : 'bg-[#EDF1F5] dark:bg-[#181820] border-slate-300 dark:border-[#272733] text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#20202A] hover:border-gray-600'
                                    }`}
                                  >
                                    <span
                                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                                      style={{
                                        backgroundColor: th.accentHex,
                                        boxShadow: isSelected ? `0 0 10px ${th.accentHex}` : 'none'
                                      }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <span className="text-[11px] font-bold block truncate leading-tight">
                                        {th.name}
                                      </span>
                                      <span className="text-[9px] text-gray-500 block truncate leading-tight">
                                        {th.category}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Onglet Animation */}
                      {settingsMenuTab === 'animation' && (
                        <TextAnimationSettingsPanel
                          config={textAnimation}
                          onChange={handleChangeTextAnimation}
                          onReset={handleResetTextAnimation}
                          backgroundImage={backgroundImage}
                          backgroundOverlay={backgroundOverlay}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Moniteur Miniature de l'écran externe (Aperçu en direct 16:9 — verrouillé sur le cliché figé si Freeze actif) */}
            {(() => {
              const showFrozenInMonitor = isFrozen && frozenState !== null;
              const monitorBlackout = showFrozenInMonitor ? frozenState.isBlackout : isBlackout;
              const monitorTextHidden = showFrozenInMonitor ? Boolean(frozenState.isTextHidden) : isTextHidden;
              const monitorCountdown = showFrozenInMonitor
                ? (frozenState.countdown?.isActive ? frozenState.countdown : null)
                : (countdownActive
                  ? {
                      isActive: true,
                      targetTime: countdownTime,
                      targetTimestamp: getTargetTimestampFromTime(countdownTime),
                      title: countdownTitle,
                      themeId: countdownThemeId,
                    }
                  : null);
              const monitorMedia = showFrozenInMonitor
                ? (frozenState.media?.isActive ? frozenState.media : null)
                : (liveDirectMedia?.isActive ? liveDirectMedia : null);
              const monitorBgImage = showFrozenInMonitor ? (frozenState.backgroundImage ?? '') : backgroundImage;
              const monitorBgOverlay = showFrozenInMonitor ? (frozenState.backgroundOverlay ?? 0.65) : backgroundOverlay;
              const monitorFontScale = showFrozenInMonitor ? (frozenState.fontScale ?? 1) : fontScale;
              const monitorSlide: PresentationSlide | null = showFrozenInMonitor
                ? {
                    id: 'frozen_snapshot',
                    songTitle: frozenState.songTitle,
                    sectionTitle: frozenState.sectionTitle,
                    lines: frozenState.lines || [],
                    slideIndex: frozenState.slideIndex,
                    totalSlides: frozenState.totalSlides,
                    itemType: frozenState.itemType === 'bible' ? 'bible' : 'song',
                    bibleReference: frozenState.bibleReference,
                    version: frozenState.bibleVersion,
                    isBilingual: frozenState.isBilingual,
                    bilingualFormat: frozenState.bilingualFormat,
                    primaryLanguage: frozenState.primaryLanguage,
                    secondaryLines: frozenState.secondaryLines,
                    secondarySongTitle: frozenState.secondarySongTitle,
                    secondaryLanguage: frozenState.secondaryLanguage,
                  }
                : activeSlide;
              const monitorIsBible = showFrozenInMonitor
                ? frozenState.itemType === 'bible'
                : Boolean(liveDirectBible || activeSlide?.itemType === 'bible');

              return (
                <>
                  <div
                    onClick={(e) => {
                      if (isFrozen) return;
                      if (!monitorMedia?.isActive && !monitorCountdown && currentSlides.length > 1) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (e.clientX - rect.left < rect.width * 0.35) {
                          goToPrevSlide();
                        } else {
                          goToNextSlide();
                        }
                      }
                    }}
                    className={`w-full aspect-[16/9] max-h-56 sm:max-h-64 bg-black border-2 rounded-xl relative overflow-hidden flex flex-col justify-between ${
                      !monitorBlackout && !monitorTextHidden && !monitorCountdown && !monitorMedia?.isActive && monitorSlide && monitorSlide.lines.length > 0 && monitorIsBible
                        ? 'p-2.5 sm:p-3.5 text-left'
                        : 'p-4 sm:p-6 text-center'
                    } ${!isFrozen && !monitorMedia?.isActive && !monitorCountdown && currentSlides.length > 1 ? 'cursor-pointer' : ''} ${
                      isFrozen ? 'ring-2 ring-cyan-500/40' : ''
                    } shadow-inner select-none group bg-cover bg-center transition-all duration-300`}
                    style={{
                      borderColor: isFrozen
                        ? 'rgba(6, 182, 212, 0.9)'
                        : monitorMedia?.isActive
                        ? 'rgba(168, 85, 247, 0.7)'
                        : monitorIsBible
                        ? 'rgba(245, 158, 11, 0.7)'
                        : 'rgba(59, 130, 246, 0.5)',
                      backgroundImage: monitorBgImage ? `url("${monitorBgImage}")` : undefined
                    }}
                  >
                    {/* Filtre sombre automatique sur le moniteur */}
                    {monitorBgImage && (
                      <div
                        className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-300 z-0"
                        style={{ opacity: monitorBlackout ? 1 : monitorBgOverlay }}
                      />
                    )}

                    <div className="text-[10px] font-mono text-gray-300 drop-shadow absolute top-2 left-3 flex items-center gap-1.5 z-10">
                      {isFrozen ? (
                        <Snowflake className="w-3 h-3 text-cyan-300 shrink-0" />
                      ) : (
                        <span className={`w-2 h-2 rounded-full ${monitorBlackout ? 'bg-amber-500' : monitorTextHidden ? 'bg-cyan-400' : monitorMedia?.isActive ? 'bg-purple-400 animate-ping' : monitorIsBible ? 'bg-amber-400 animate-ping' : monitorCountdown ? 'bg-blue-400 animate-pulse' : 'bg-emerald-500 animate-pulse'}`} />
                      )}
                      <span className={isFrozen ? 'text-cyan-200 font-bold' : ''}>
                        MONITEUR {isFrozen ? '(FIGÉ EN SALLE)' : monitorBlackout ? '(MASQUÉ)' : monitorTextHidden ? '(FOND SEUL)' : monitorMedia?.isActive ? '(MÉDIA EN DIRECT)' : monitorIsBible ? '(BIBLE EN DIRECT)' : monitorCountdown ? '(DÉCOMPTE)' : '(EN DIRECT)'}
                      </span>
                    </div>

                    {!isFrozen && !monitorBlackout && !monitorTextHidden && !monitorCountdown && !monitorMedia?.isActive && !monitorIsBible && monitorSlide && (monitorSlide.sectionRepeat ?? 1) > 1 && (
                      <div
                        title={`Section répétée ${monitorSlide.sectionRepeat} fois`}
                        aria-label={`Répété ${monitorSlide.sectionRepeat} fois`}
                        className="absolute top-2 right-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-emerald-950/80 border-emerald-500/60 text-emerald-300 text-[11px] font-bold font-mono tabular-nums shadow-sm backdrop-blur-xs select-none"
                      >
                        <Repeat className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>×{monitorSlide.sectionRepeat}</span>
                      </div>
                    )}

                    {/* Contenu projeté */}
                    <div className={`flex-1 flex items-center relative z-10 ${
                      !monitorBlackout && !monitorTextHidden && !monitorCountdown && !monitorMedia?.isActive && monitorSlide && monitorSlide.lines.length > 0 && monitorIsBible
                        ? 'justify-start px-1 text-left'
                        : 'justify-center px-4 text-center'
                    }`}>
                      {monitorBlackout ? (
                        <span className="text-gray-400 text-xs font-mono drop-shadow">[ Écran masqué ]</span>
                      ) : monitorTextHidden ? (
                        <span className="text-white/80 text-[11px] font-mono drop-shadow bg-black/35 px-2.5 py-1 rounded-full border border-white/15 backdrop-blur-xs">[ Fond seul — texte masqué ]</span>
                      ) : monitorCountdown ? (() => {
                        const activeCdTheme = getCountdownTheme(monitorCountdown.themeId);
                        return (
                          <div className="flex flex-col items-center justify-center gap-1.5 animate-presentation-slide text-center">
                            <span className={`text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full ${activeCdTheme.badgeBg} border ${activeCdTheme.badgeBorder} ${activeCdTheme.badgeText}`}>
                              {monitorCountdown.title || "Le culte commence dans"}
                            </span>
                            <span
                              className={`font-mono font-black text-3xl sm:text-4xl tracking-wider drop-shadow tabular-nums ${activeCdTheme.textColor}`}
                              style={{
                                textShadow: activeCdTheme.glowCss,
                                fontWeight: 900
                              }}
                            >
                              {formatRemainingTime(Math.max(0, getTargetTimestampFromTime(monitorCountdown.targetTime) - regieNow)).formatted}
                            </span>
                            <span className="text-[10px] text-gray-200 drop-shadow flex items-center justify-center gap-1 font-semibold bg-black/60 px-2 py-0.5 rounded-md border border-white/10">
                              <Clock className={`w-3 h-3 ${activeCdTheme.badgeIconColor}`} />
                              Début prévu à <strong className="text-white font-bold">{monitorCountdown.targetTime}</strong>
                            </span>
                          </div>
                        );
                      })() : monitorMedia?.isActive ? (
                        <div className="flex flex-col items-center justify-center gap-2 max-w-sm w-full animate-in fade-in duration-150">
                          {monitorMedia.type === 'video' ? (
                            <div className="relative w-44 aspect-video rounded-lg overflow-hidden border border-purple-500/50 bg-black flex items-center justify-center shadow-lg">
                              {monitorMedia.source === 'youtube' && monitorMedia.thumbnail ? (
                                <img src={monitorMedia.thumbnail} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <video src={monitorMedia.url} className="w-full h-full object-cover" muted autoPlay loop />
                              )}
                              <span className="absolute bottom-1 right-1 text-[8px] font-mono font-bold bg-black/80 px-1 rounded text-purple-300">VIDÉO</span>
                            </div>
                          ) : monitorMedia.type === 'image' ? (
                            <div className="w-36 h-20 rounded-lg overflow-hidden border border-purple-500/50 bg-black shadow-lg">
                              <img src={monitorMedia.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-900/50 border border-purple-400/40 text-purple-200 shadow-lg">
                              <Music className="w-4 h-4 animate-pulse text-purple-300" />
                              <span className="text-[11px] font-bold truncate max-w-[160px]">{monitorMedia.title}</span>
                            </div>
                          )}
                          <span className="text-[10px] text-purple-200 font-bold truncate max-w-[200px] drop-shadow">
                            {monitorMedia.title}
                          </span>
                        </div>
                      ) : monitorSlide && monitorSlide.lines.length > 0 ? (
                        <div className={`space-y-1 sm:space-y-1.5 ${monitorIsBible ? 'w-full text-left overflow-hidden' : 'max-w-lg'}`}>
                          {monitorSlide.isBilingual && monitorSlide.secondaryLines && monitorSlide.secondaryLines.length > 0 ? (
                            monitorSlide.bilingualFormat === 'columns' ? (
                              <div className="grid grid-cols-2 gap-2 text-left">
                                <div className="space-y-0.5 min-w-0">
                                  {!monitorIsBible && (
                                    <span
                                      className="font-bold uppercase text-blue-400 block mb-0.5 transition-all"
                                      style={{ fontSize: `calc(8px * ${monitorFontScale})` }}
                                    >
                                      {monitorSlide.primaryLanguage || 'FR'}
                                    </span>
                                  )}
                                  {monitorIsBible ? (
                                    <p
                                      className="font-bold text-white leading-tight line-clamp-5 transition-all"
                                      style={{
                                        fontSize: `calc(0.68rem * ${Math.min(1.15, monitorFontScale)})`,
                                        textShadow: '0 1px 3px rgba(0,0,0,0.85)'
                                      }}
                                    >
                                      {monitorSlide.lines.map(l => cleanBibleVerseText(l)).filter(Boolean).join(' ')}
                                    </p>
                                  ) : (
                                    monitorSlide.lines.map((l, i) => (
                                      <p
                                        key={i}
                                        className="font-bold text-white leading-tight truncate transition-all"
                                        style={{
                                          fontSize: `calc(0.72rem * ${monitorFontScale})`,
                                          textShadow: '0 1px 3px rgba(0,0,0,0.85)'
                                        }}
                                      >
                                        {cleanBibleVerseText(l)}
                                      </p>
                                    ))
                                  )}
                                </div>
                                <div className="border-l border-white/20 pl-2 space-y-0.5 min-w-0">
                                  {!monitorIsBible && (
                                    <span
                                      className="font-bold uppercase text-cyan-400 block mb-0.5 transition-all"
                                      style={{ fontSize: `calc(8px * ${monitorFontScale})` }}
                                    >
                                      {monitorSlide.secondaryLanguage || 'TR'}
                                    </span>
                                  )}
                                  {monitorIsBible ? (
                                    <p
                                      className="font-medium text-cyan-200 leading-tight line-clamp-5 transition-all"
                                      style={{
                                        fontSize: `calc(0.68rem * ${Math.min(1.15, monitorFontScale)})`,
                                        textShadow: '0 1px 3px rgba(6,182,212,0.4)'
                                      }}
                                    >
                                      {monitorSlide.secondaryLines.map(l => cleanBibleVerseText(l)).filter(Boolean).join(' ')}
                                    </p>
                                  ) : (
                                    monitorSlide.secondaryLines.map((l, i) => (
                                      <p
                                        key={i}
                                        className="font-medium text-cyan-200 leading-tight truncate transition-all"
                                        style={{
                                          fontSize: `calc(0.72rem * ${monitorFontScale})`,
                                          textShadow: '0 1px 3px rgba(6,182,212,0.4)'
                                        }}
                                      >
                                        {cleanBibleVerseText(l)}
                                      </p>
                                    ))
                                  )}
                                </div>
                              </div>
                            ) : monitorIsBible ? (() => {
                              const pText = monitorSlide.lines.map(l => cleanBibleVerseText(l)).filter(Boolean).join(' ');
                              const sText = monitorSlide.secondaryLines.map(l => cleanBibleVerseText(l)).filter(Boolean).join(' ');
                              const isShort = pText.length <= 95 && sText.length <= 95;
                              return (
                                <div className={`space-y-1.5 ${isShort ? 'text-center' : 'text-left'}`}>
                                  <p
                                    className="font-bold text-white leading-tight line-clamp-3 transition-all"
                                    style={{
                                      fontSize: `calc(0.76rem * ${Math.min(1.15, monitorFontScale)})`,
                                      textShadow: '0 1px 3px rgba(0,0,0,0.85)'
                                    }}
                                  >
                                    {pText}
                                  </p>
                                  <p
                                    className="font-medium text-cyan-200 italic leading-tight line-clamp-3 pt-1 border-t border-amber-500/20 transition-all"
                                    style={{
                                      fontSize: `calc(0.72rem * ${Math.min(1.15, monitorFontScale)})`,
                                      textShadow: '0 1px 3px rgba(6,182,212,0.4)'
                                    }}
                                  >
                                    {sText}
                                  </p>
                                </div>
                              );
                            })() : (
                              <div className="space-y-1">
                                {monitorSlide.lines.map((l, i) => (
                                  <div key={i} className="space-y-0.5">
                                    <p
                                      className="font-bold text-white leading-tight transition-all"
                                      style={{
                                        fontSize: `calc(0.82rem * ${monitorFontScale})`,
                                        textShadow: '0 1px 3px rgba(0,0,0,0.85)'
                                      }}
                                    >
                                      {cleanBibleVerseText(l)}
                                    </p>
                                    {monitorSlide.secondaryLines?.[i] && (
                                      <p
                                        className="font-medium text-cyan-200 italic leading-tight transition-all"
                                        style={{
                                          fontSize: `calc(0.70rem * ${monitorFontScale})`,
                                          textShadow: '0 1px 3px rgba(6,182,212,0.4)'
                                        }}
                                      >
                                        {cleanBibleVerseText(monitorSlide.secondaryLines[i])}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )
                          ) : monitorIsBible ? (() => {
                            const soloText = monitorSlide.lines.map(l => cleanBibleVerseText(l)).filter(Boolean).join(' ');
                            const isShort = soloText.length <= 95;
                            return (
                              <p
                                className={`font-bold text-white drop-shadow transition-all leading-snug line-clamp-6 ${isShort ? 'text-center' : 'text-left'}`}
                                style={{
                                  fontSize: `calc(0.86rem * ${Math.min(1.15, monitorFontScale)})`,
                                  textShadow: '0 1px 4px rgba(0,0,0,0.85)'
                                }}
                              >
                                {soloText}
                              </p>
                            );
                          })() : (
                            monitorSlide.lines.map((l, i) => (
                              <p
                                key={i}
                                className="font-bold text-white drop-shadow transition-all leading-snug"
                                style={{
                                  fontSize: `calc(0.95rem * ${monitorFontScale})`,
                                  textShadow: '0 1px 4px rgba(0,0,0,0.85)'
                                }}
                              >
                                {l}
                              </p>
                            ))
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs drop-shadow">Aucun contenu en diffusion</span>
                      )}
                    </div>

                    {!monitorBlackout && !monitorTextHidden && !monitorCountdown && !monitorMedia?.isActive && monitorSlide && monitorSlide.lines.length > 0 && monitorIsBible && (
                      <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5 pt-1 shrink-0">
                        <div
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/25 text-white font-bold uppercase backdrop-blur-md transition-all shadow-sm"
                          style={{ fontSize: `calc(9px * ${Math.max(0.75, Math.min(1.3, monitorFontScale))})` }}
                        >
                          <BookOpen className="w-2.5 h-2.5 text-white shrink-0" />
                          <span>{(!showFrozenInMonitor && liveDirectBible?.referenceText) || monitorSlide.bibleReference || monitorSlide.songTitle}</span>
                        </div>
                        {monitorSlide.isBilingual && monitorSlide.secondaryLines && monitorSlide.secondaryLines.length > 0 && (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/25 text-white font-bold uppercase backdrop-blur-md transition-all shadow-sm"
                            style={{ fontSize: `calc(9px * ${Math.max(0.75, Math.min(1.3, monitorFontScale))})` }}
                          >
                            <BookOpen className="w-2.5 h-2.5 text-white shrink-0" />
                            <span>
                              {(!showFrozenInMonitor && (liveDirectSecondaryBible?.referenceText || currentQueueItem?.secondaryBibleData?.referenceText)) ||
                                monitorSlide.secondarySongTitle ||
                                monitorSlide.bibleReference ||
                                monitorSlide.songTitle}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bandeau En préparation / Dégeler quand l'écran salle est figé */}
                  {isFrozen && (
                    <div className="rounded-xl border border-cyan-400/50 bg-cyan-50 dark:bg-cyan-950/35 px-3 py-2 flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                          <Snowflake className="w-3 h-3 shrink-0" />
                          <span>En préparation · Prêt au dégel</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {liveDirectMedia?.isActive
                            ? liveDirectMedia.title
                            : liveDirectBible
                            ? `${liveDirectBible.referenceText}${activeSlide?.sectionTitle ? ` · ${activeSlide.sectionTitle}` : ''}`
                            : currentQueueItem?.type === 'bible' && currentQueueItem.bibleData
                            ? `${currentQueueItem.bibleData.referenceText}${activeSlide?.sectionTitle ? ` · ${activeSlide.sectionTitle}` : ''}`
                            : currentSong
                            ? `${stripParentheses(currentSong.title)}${activeSlide?.sectionTitle ? ` · ${activeSlide.sectionTitle}` : ''}`
                            : isBlackout
                            ? 'Écran noir'
                            : isTextHidden
                            ? 'Fond seul'
                            : 'Aucun élément actif'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={toggleFreeze}
                        className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 border border-cyan-500 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                        title="Dégeler et diffuser la préparation sur l'écran salle (Touche G)"
                      >
                        <Play className="w-3 h-3 shrink-0" />
                        <span>Diffuser (G)</span>
                      </button>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Barre de navigation rapide sous le moniteur pour les longs versets multi-slides */}
            {!countdownActive && !liveDirectMedia?.isActive && (liveDirectBible || activeSlide?.itemType === 'bible') && currentSlides.length > 1 && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 bg-slate-50 dark:bg-[#15151C] border border-amber-500/30 rounded-xl px-2.5 py-1.5">
                <div className="flex items-center gap-1 flex-wrap">
                  {currentSlides.map((sl, sIdx) => {
                    const isCurrent = sIdx === clampedSlideIndex;
                    return (
                      <button
                        key={sl.id || sIdx}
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
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-amber-500 text-black'
                            : 'bg-[#EDF1F5] dark:bg-[#20202B] hover:bg-slate-200 dark:hover:bg-[#2B2B3A] text-amber-700 dark:text-amber-200'
                        }`}
                      >
                        Slide {sIdx + 1}/{currentSlides.length}
                      </button>
                    );
                  })}
                </div>
                {clampedSlideIndex < currentSlides.length - 1 && (
                  <button
                    type="button"
                    onClick={goToNextSlide}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <span>Suite ({clampedSlideIndex + 2}/{currentSlides.length})</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Aperçu cliquable de la diapo suivante (ou du chant suivant) */}
            {!isFrozen && nextSlidePreview && (
              <button
                type="button"
                onClick={goToNextSlide}
                title="Passer à la diapo suivante (Flèche Droite / Espace)"
                className="w-full text-left rounded-xl border border-slate-300 dark:border-[#262632] bg-slate-50 dark:bg-[#16161D] hover:bg-slate-200/70 dark:hover:bg-[#1E1E26] px-3 py-2 transition-colors cursor-pointer group flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                    <span className={nextSlidePreview.isNextQueueItem ? 'text-emerald-700 dark:text-emerald-400' : 'text-blue-700 dark:text-blue-400'}>
                      {nextSlidePreview.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate text-slate-700 dark:text-gray-300 normal-case tracking-normal font-semibold">
                      {nextSlidePreview.title}
                    </span>
                  </div>
                  {nextSlidePreview.lines.length > 0 ? (
                    nextSlidePreview.lines.map((line, idx) => (
                      <p key={idx} className="text-xs text-slate-800 dark:text-gray-200 line-clamp-1 leading-snug font-medium">
                        {line}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-gray-400 italic line-clamp-1">
                      Aucune parole sur cette diapo
                    </p>
                  )}
                  {nextSlidePreview.secondaryLine && (
                    <p className="text-[11px] text-cyan-700 dark:text-cyan-300 italic line-clamp-1 leading-snug">
                      {nextSlidePreview.secondaryLine}
                    </p>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 dark:text-gray-400 group-hover:text-slate-900 dark:group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            )}
          </div>
    </>
  );
};
