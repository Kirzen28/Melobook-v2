import React from 'react';
import { BiblePassageData, Song } from '../../types';
import { stripParentheses } from '../../utils/chordUtils';
import {
  MediaPresentationState,
  PresentationQueueItem,
  PresentationSlide,
  PresentationState,
  clampMediaPageIndex,
  cleanBibleVerseText,
  formatRemainingTime,
  getCountdownTheme,
  getMediaActiveUrl,
  getMediaPageCount,
  getTargetTimestampFromTime,
} from '../../utils/presentationUtils';
import { BookOpen, ChevronLeft, ChevronRight, Clock, Eraser, EyeOff, Music, Play, Repeat, Sliders, Snowflake } from 'lucide-react';

export interface PresentationLiveMonitorProps {
  activeSlide: PresentationSlide;
  activeSlideIndex: number;
  activeSongIndex: number;
  backgroundImage: string;
  backgroundOverlay: number;
  cdInfo: { formatted: string; hasHours: boolean; isExpired: boolean; hours: number; minutes: number; seconds: number };
  clampedSlideIndex: number;
  countdownActive: boolean;
  countdownThemeId: string;
  countdownTime: string;
  countdownTitle: string;
  currentQueueItem: PresentationQueueItem;
  currentSlides: PresentationSlide[];
  currentSong: Song;
  fontScale: number;
  frozenState: PresentationState | null;
  goToNextSlide: () => void;
  goToPrevSlide: () => void;
  isBlackout: boolean;
  isFrozen: boolean;
  isTextHidden: boolean;
  liveDirectBible: BiblePassageData | null;
  liveDirectMedia: MediaPresentationState | null;
  liveDirectSecondaryBible: BiblePassageData | null;
  liveDirectSlideIndex: number;
  liveDirectSlides: PresentationSlide[];
  queueItems: PresentationQueueItem[];
  regieNow: number;
  setActiveSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  setIsBlackout: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTextHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setLiveDirectSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  toggleBlackout: () => void;
  toggleTextHidden: () => void;
  toggleFreeze: () => void;
  isSettingsOpen: boolean;
  hasCustomSettings: boolean;
  onToggleSettings: () => void;
  onSelectMediaPage?: (pageIndex: number) => void;
}

export const PresentationLiveMonitor: React.FC<PresentationLiveMonitorProps> = ({
  activeSlide,
  activeSlideIndex,
  activeSongIndex,
  backgroundImage,
  backgroundOverlay,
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
  isBlackout,
  isFrozen,
  isTextHidden,
  liveDirectBible,
  liveDirectMedia,
  liveDirectSecondaryBible,
  liveDirectSlideIndex,
  liveDirectSlides,
  queueItems,
  regieNow,
  setActiveSlideIndex,
  setIsBlackout,
  setIsTextHidden,
  setLiveDirectSlideIndex,
  toggleBlackout,
  toggleTextHidden,
  toggleFreeze,
  isSettingsOpen,
  hasCustomSettings,
  onToggleSettings,
  onSelectMediaPage,
}) => {
  const isActivePdf = Boolean(!liveDirectBible && liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf');
  const activePdfPageCount = isActivePdf ? getMediaPageCount(liveDirectMedia) : 0;
  const activePdfPageIndex = isActivePdf ? clampMediaPageIndex(liveDirectMedia, liveDirectMedia?.pageIndex ?? 0) : 0;

  return (
    <>
          <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222228] rounded-2xl p-4 shadow-sm flex flex-col gap-3 shrink-0">
            {/* Clean single-row header: Title + counter left, Prev/Next right */}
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
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-gray-400 mt-0.5 flex items-center gap-1.5 truncate">
                  <span>
                    {liveDirectBible
                      ? `Diapo ${liveDirectSlideIndex + 1} / ${liveDirectSlides.length}`
                      : isActivePdf
                      ? `Page ${activePdfPageIndex + 1} / ${activePdfPageCount}`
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

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#16161D] p-1 rounded-xl border border-slate-200 dark:border-[#262632] shrink-0">
                <button
                  type="button"
                  onClick={goToPrevSlide}
                  disabled={
                    liveDirectBible
                      ? liveDirectSlideIndex === 0
                      : isActivePdf
                      ? activeSongIndex === 0 && activePdfPageIndex === 0
                      : activeSongIndex === 0 && activeSlideIndex === 0
                  }
                  className="w-8 h-8 rounded-lg bg-white dark:bg-[#1E1E26] border border-slate-200 dark:border-[#2B2B36] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#262632] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  title="Précédent (Flèche Gauche)"
                  aria-label="Diapo précédente"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={goToNextSlide}
                  disabled={
                    liveDirectBible
                      ? liveDirectSlideIndex >= liveDirectSlides.length - 1
                      : isActivePdf
                      ? activeSongIndex >= queueItems.length - 1 && activePdfPageIndex >= activePdfPageCount - 1
                      : activeSongIndex >= queueItems.length - 1 && activeSlideIndex >= currentSlides.length - 1
                  }
                  className={`w-8 h-8 rounded-lg text-white disabled:opacity-30 disabled:cursor-not-allowed font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 ${
                    liveDirectBible
                      ? 'bg-amber-600 hover:bg-amber-500 focus-visible:ring-amber-500'
                      : isActivePdf
                      ? 'bg-purple-600 hover:bg-purple-500 focus-visible:ring-purple-500'
                      : 'bg-blue-600 hover:bg-blue-500 focus-visible:ring-blue-500'
                  }`}
                  title="Suivant (Flèche Droite / Espace)"
                  aria-label="Diapo suivante"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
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
                          ) : monitorMedia.type === 'pdf' ? (
                            <div className="relative w-44 aspect-video rounded-lg overflow-hidden border border-purple-500/50 bg-white flex items-center justify-center shadow-lg">
                              <img
                                src={getMediaActiveUrl(monitorMedia)}
                                alt={monitorMedia.title}
                                className="w-full h-full object-contain"
                              />
                              <span className="absolute bottom-1 right-1 text-[8px] font-mono font-bold bg-black/80 px-1 rounded text-rose-200">
                                PDF {getMediaPageCount(monitorMedia) > 1 ? `${clampMediaPageIndex(monitorMedia, monitorMedia.pageIndex ?? 0) + 1}/${getMediaPageCount(monitorMedia)}` : ''}
                              </span>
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

                  {/* Contrôles directs de l'écran de salle (grille 3 colonnes) + Réglages */}
                  <div className="flex flex-col gap-1.5">
                    <div
                      role="group"
                      aria-label="Contrôles d'urgence en direct"
                      className="grid grid-cols-3 gap-1 bg-slate-100/90 dark:bg-[#17171F] p-1 border border-slate-200 dark:border-[#282834] rounded-xl"
                    >
                      <button
                        type="button"
                        onClick={toggleBlackout}
                        aria-pressed={isBlackout}
                        className={`h-9 px-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                          isBlackout
                            ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 text-white shadow-xs'
                            : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
                        }`}
                        title="Masquer l'écran externe en noir (Touche B)"
                      >
                        <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Noir</span>
                        <kbd
                          className={`hidden sm:inline px-1 py-0.5 rounded border text-[9px] font-mono leading-none shrink-0 ${
                            isBlackout
                              ? 'bg-black/20 border-white/30 text-white'
                              : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          B
                        </kbd>
                      </button>

                      <button
                        type="button"
                        onClick={toggleTextHidden}
                        aria-pressed={isTextHidden}
                        className={`h-9 px-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                          isTextHidden
                            ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500 text-white shadow-xs'
                            : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
                        }`}
                        title="Fond seul : masquer paroles et versets (Touche C)"
                      >
                        <Eraser className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Fond seul</span>
                        <kbd
                          className={`hidden xl:inline px-1 py-0.5 rounded border text-[9px] font-mono leading-none shrink-0 ${
                            isTextHidden
                              ? 'bg-black/20 border-white/30 text-white'
                              : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          C
                        </kbd>
                      </button>

                      <button
                        type="button"
                        onClick={toggleFreeze}
                        aria-pressed={isFrozen}
                        className={`h-9 px-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                          isFrozen
                            ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500 text-white shadow-xs'
                            : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
                        }`}
                        title="Figer l'écran salle pour préparer la suite sans coupure (Touche G)"
                      >
                        <Snowflake className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{isFrozen ? 'Figé' : 'Figer'}</span>
                        <kbd
                          className={`hidden sm:inline px-1 py-0.5 rounded border text-[9px] font-mono leading-none shrink-0 ${
                            isFrozen
                              ? 'bg-black/20 border-white/30 text-white'
                              : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          G
                        </kbd>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleSettings}
                      aria-expanded={isSettingsOpen}
                      className={`w-full h-8 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isSettingsOpen
                          ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                          : countdownActive
                          ? 'bg-blue-600/10 hover:bg-blue-600/20 border-blue-500/40 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-50 dark:bg-[#17171F] border-slate-300 dark:border-[#2B2B38] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C]'
                      }`}
                      title="Ouvrir les réglages (Texte, Fond, Décompte, Animation)"
                    >
                      <Sliders className="w-3.5 h-3.5 shrink-0" />
                      <span>Réglages</span>
                      {!isSettingsOpen && hasCustomSettings && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            countdownActive ? 'bg-blue-500' : 'bg-purple-500'
                          }`}
                        />
                      )}
                    </button>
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

            {/* Barre de navigation rapide sous le moniteur pour les PDF multi-pages */}
            {!countdownActive && isActivePdf && activePdfPageCount > 1 && onSelectMediaPage && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 bg-slate-50 dark:bg-[#15151C] border border-purple-500/30 rounded-xl px-2.5 py-1.5">
                <div className="flex items-center gap-1 flex-wrap max-h-16 overflow-y-auto custom-scrollbar">
                  {Array.from({ length: activePdfPageCount }).map((_, pIdx) => {
                    const isCurrent = pIdx === activePdfPageIndex;
                    return (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => onSelectMediaPage(pIdx)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono tabular-nums transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-purple-600 text-white'
                            : 'bg-[#EDF1F5] dark:bg-[#20202B] hover:bg-slate-200 dark:hover:bg-[#2B2B3A] text-purple-700 dark:text-purple-200'
                        }`}
                      >
                        {pIdx + 1}
                      </button>
                    );
                  })}
                </div>
                {activePdfPageIndex < activePdfPageCount - 1 && (
                  <button
                    type="button"
                    onClick={goToNextSlide}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                  >
                    <span>Page {activePdfPageIndex + 2}/{activePdfPageCount}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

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
          </div>
    </>
  );
};
