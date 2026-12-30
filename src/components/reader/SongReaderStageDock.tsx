import React, { useEffect, useRef } from 'react';
import { StageSettings } from '../../types';
import { MAX_SCROLL_SPEED, MIN_SCROLL_SPEED, SCROLL_SPEED_PRESETS, stepScrollSpeed } from '../../utils/stageDockUtils';
import { ArrowUp, Check, ChevronLeft, ChevronRight, ChevronUp, Minus, Music2, Pause, Play, Plus, RotateCcw } from 'lucide-react';

export interface SongReaderStageDockProps {
  containerRef: React.RefObject<HTMLDivElement>;
  dockProgressBarRef: React.RefObject<HTMLDivElement>;
  dockRef: React.RefObject<HTMLElement>;
  effectiveDuration: any;
  effectiveTempo: any;
  handleToggleAutoScroll: any;
  handleToggleMetronome: any;
  hasNext: boolean;
  hasPrev: boolean;
  isAudioPlayerMinimized: boolean;
  isDefaultDuration: any;
  isDockFocusedOrHovered: boolean;
  isDockIdle: boolean;
  isMetronomeBeatPulse: boolean;
  isMetronomePlaying: boolean;
  isSpeedMenuOpen: boolean;
  onNext: () => void;
  onOpenMetronomeSettings?: () => void;
  onPrev: () => void;
  remainingTimeLabel: string;
  scrollSpeedMultiplier: number;
  setIsDockFocusedOrHovered: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSpeedMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setScrollSpeedMultiplier: React.Dispatch<React.SetStateAction<number>>;
  setlistPosition: { current: number; total: number };
  showAudioPlayer: boolean;
  showBackToTop: boolean;
  stageSettings: StageSettings;
  wakeDock: any;
}

export const SongReaderStageDock: React.FC<SongReaderStageDockProps> = ({
  containerRef,
  dockProgressBarRef,
  dockRef,
  effectiveDuration,
  effectiveTempo,
  handleToggleAutoScroll,
  handleToggleMetronome,
  hasNext,
  hasPrev,
  isAudioPlayerMinimized,
  isDefaultDuration,
  isDockFocusedOrHovered,
  isDockIdle,
  isMetronomeBeatPulse,
  isMetronomePlaying,
  isSpeedMenuOpen,
  onNext,
  onOpenMetronomeSettings,
  onPrev,
  remainingTimeLabel,
  scrollSpeedMultiplier,
  setIsDockFocusedOrHovered,
  setIsSpeedMenuOpen,
  setScrollSpeedMultiplier,
  setlistPosition,
  showAudioPlayer,
  showBackToTop,
  stageSettings,
  wakeDock,
}) => {
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef<boolean>(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const handleMetronomePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!onOpenMetronomeSettings || (e.pointerType === 'mouse' && e.button !== 0)) return;
    didLongPressRef.current = false;
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressStartRef.current = null;
      didLongPressRef.current = true;
      setIsSpeedMenuOpen(false);
      wakeDock();
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(25);
        }
      } catch {
        // Ignore unsupported vibration
      }
      onOpenMetronomeSettings();
    }, 450);
  };

  const handleMetronomePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = longPressStartRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
      clearLongPressTimer();
    }
  };

  const handleMetronomePointerUpOrCancel = () => {
    clearLongPressTimer();
  };

  return (
    <>
      {/* Unified Bottom Stage Dock — Single Compact Pill with Integrated Progress Bar */}
      <nav
        ref={dockRef}
        aria-label="Contrôles de lecture du chant"
        data-stage-dock="true"
        onMouseEnter={() => setIsDockFocusedOrHovered(true)}
        onMouseLeave={() => setIsDockFocusedOrHovered(false)}
        onFocusCapture={() => setIsDockFocusedOrHovered(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsDockFocusedOrHovered(false);
          }
        }}
        className={`no-print fixed left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] transition-[opacity,bottom] duration-300 ${
          showAudioPlayer && isAudioPlayerMinimized
            ? 'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.75rem)] sm:bottom-5'
            : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-5'
        } ${
          showAudioPlayer && !isAudioPlayerMinimized
            ? 'opacity-0 pointer-events-none sm:opacity-100 sm:pointer-events-auto'
            : isDockIdle && !isSpeedMenuOpen && !isDockFocusedOrHovered
              ? 'opacity-40'
              : 'opacity-100'
        }`}
      >
        <div className="relative">
          {/* Upward Stylized Speed Preset Popover */}
          {isSpeedMenuOpen && (
            <div
              role="menu"
              aria-label="Vitesse de défilement"
              className="absolute bottom-full left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 mb-2 w-56 rounded-2xl bg-slate-50/98 dark:bg-[#16161C]/98 border border-slate-300 dark:border-[#33333F] shadow-2xl backdrop-blur-md p-2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
            >
              <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-200 dark:border-[#262630]">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                  Vitesse
                </span>
                <span className="text-[11px] font-mono tabular-nums text-blue-700 dark:text-blue-300 font-bold">
                  {scrollSpeedMultiplier}x
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 py-2 border-b border-slate-200 dark:border-[#262630]">
                <button
                  type="button"
                  disabled={scrollSpeedMultiplier <= MIN_SCROLL_SPEED}
                  onClick={() => setScrollSpeedMultiplier((prev) => stepScrollSpeed(prev, -1))}
                  title="Ralentir (-0.25x)"
                  aria-label="Ralentir le défilement (-0.25x)"
                  className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="flex-1 text-center text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white select-none">
                  {scrollSpeedMultiplier.toFixed(2).replace(/\.00$/, '')}x
                </span>
                <button
                  type="button"
                  disabled={scrollSpeedMultiplier >= MAX_SCROLL_SPEED}
                  onClick={() => setScrollSpeedMultiplier((prev) => stepScrollSpeed(prev, 1))}
                  title="Accélérer (+0.25x)"
                  aria-label="Accélérer le défilement (+0.25x)"
                  className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="py-1.5 flex flex-col gap-1 max-h-56 overflow-y-auto custom-scrollbar">
                {SCROLL_SPEED_PRESETS.map((preset) => {
                  const isActive = Math.abs(scrollSpeedMultiplier - preset.value) < 0.01;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        setScrollSpeedMultiplier(preset.value);
                        setIsSpeedMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-bold shadow-xs'
                          : 'bg-white dark:bg-[#101014] border-slate-200 dark:border-[#262630] text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-mono tabular-nums">{preset.value}x</span>
                        {preset.hint && (
                          <span className={`text-[11px] truncate ${isActive ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500 dark:text-gray-400'}`}>
                            {preset.hint}
                          </span>
                        )}
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1.5 border-t border-slate-200 dark:border-[#262630]">
                <button
                  type="button"
                  disabled={Math.abs(scrollSpeedMultiplier - 1) < 0.01}
                  onClick={() => {
                    setScrollSpeedMultiplier(1);
                    setIsSpeedMenuOpen(false);
                  }}
                  className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-xs font-semibold text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-default flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Réinitialiser 1x</span>
                </button>
              </div>
            </div>
          )}

          {/* Single Compact Pill Container */}
          <div className="relative overflow-hidden rounded-2xl bg-slate-50/95 dark:bg-[#16161C]/95 border border-slate-300 dark:border-[#33333F] shadow-2xl backdrop-blur-md">
            {/* Thin 3px GPU-composited scroll progress bar */}
            <div
              aria-hidden="true"
              className="w-full h-[3px] bg-slate-200/90 dark:bg-[#252530] overflow-hidden"
            >
              <div
                ref={dockProgressBarRef}
                className="h-full w-full origin-left bg-blue-600 dark:bg-blue-500 will-change-transform"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>

            <div className="flex items-center gap-1.5 p-1.5 flex-nowrap">
              {/* Auto-Scroll Play / Pause (Primary Role Accent) */}
              <button
                type="button"
                onClick={() => {
                  handleToggleAutoScroll();
                  wakeDock();
                }}
                aria-label={stageSettings.isAutoScrolling ? 'Mettre en pause le défilement' : 'Activer le défilement automatique'}
                aria-pressed={stageSettings.isAutoScrolling}
                title={
                  stageSettings.isAutoScrolling
                    ? `Mettre en pause (${scrollSpeedMultiplier}x)`
                    : isDefaultDuration
                      ? 'Activer le défilement automatique (durée non renseignée)'
                      : `Activer le défilement automatique (${effectiveDuration})`
                }
                className={`h-11 w-11 sm:h-9 sm:w-9 rounded-xl border font-bold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shadow-xs shrink-0 flex items-center justify-center ${
                  stageSettings.isAutoScrolling
                    ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                    : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white'
                }`}
              >
                {stageSettings.isAutoScrolling ? (
                  <Pause className="w-4 h-4 fill-current shrink-0" />
                ) : (
                  <Play className="w-4 h-4 fill-current shrink-0" />
                )}
              </button>

              {/* Speed Readout & Preset Selector Trigger */}
              <button
                type="button"
                onClick={() => {
                  setIsSpeedMenuOpen((prev) => !prev);
                  wakeDock();
                }}
                aria-haspopup="menu"
                aria-expanded={isSpeedMenuOpen}
                aria-label={`Vitesse de défilement : ${scrollSpeedMultiplier}x. Cliquer pour modifier.`}
                title="Choisir la vitesse de défilement"
                className={`h-11 px-2.5 sm:h-9 sm:px-2.5 rounded-xl border text-xs font-mono tabular-nums font-bold flex items-center gap-1 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer whitespace-nowrap shrink-0 ${
                  isSpeedMenuOpen
                    ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                    : 'bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300'
                }`}
              >
                <span>{scrollSpeedMultiplier}x</span>
                <ChevronUp className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${isSpeedMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Unboxed Remaining Scroll Time */}
              <span
                title={`Temps restant estimé à ${scrollSpeedMultiplier}x`}
                aria-label={`Temps restant : ${remainingTimeLabel}`}
                className="hidden sm:inline font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-gray-300 px-1 whitespace-nowrap shrink-0 select-none"
              >
                {remainingTimeLabel}
              </span>

              <div aria-hidden="true" className="w-px h-6 bg-slate-300/80 dark:bg-[#2E2E38] shrink-0" />

              {/* Quick Metronome / BPM Pulse Toggle (long press opens settings) */}
              <button
                type="button"
                onPointerDown={handleMetronomePointerDown}
                onPointerMove={handleMetronomePointerMove}
                onPointerUp={handleMetronomePointerUpOrCancel}
                onPointerCancel={handleMetronomePointerUpOrCancel}
                onPointerLeave={handleMetronomePointerUpOrCancel}
                onContextMenu={(e) => {
                  if (onOpenMetronomeSettings) e.preventDefault();
                }}
                onClick={() => {
                  if (didLongPressRef.current) {
                    didLongPressRef.current = false;
                    return;
                  }
                  handleToggleMetronome();
                  wakeDock();
                }}
                aria-pressed={isMetronomePlaying}
                aria-label={
                  isMetronomePlaying
                    ? `Arrêter le métronome (${effectiveTempo ?? '—'} BPM). Appui long pour ouvrir les réglages.`
                    : effectiveTempo
                      ? `Lancer le métronome (${effectiveTempo} BPM). Appui long pour ouvrir les réglages.`
                      : 'Définir le tempo et ouvrir les réglages du métronome'
                }
                title={
                  isMetronomePlaying
                    ? `Arrêter le métronome (${effectiveTempo ?? '—'} BPM) · Appui long : réglages`
                    : effectiveTempo
                      ? `Lancer le métronome (${effectiveTempo} BPM) · Appui long : réglages`
                      : 'Définir le tempo · Appui long : réglages'
                }
                className={`h-11 px-2.5 sm:h-9 sm:px-2.5 rounded-xl border text-xs font-mono tabular-nums font-bold flex items-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer whitespace-nowrap shrink-0 select-none ${
                  isMetronomePlaying
                    ? isMetronomeBeatPulse && !stageSettings.reduceMotion
                      ? 'bg-teal-600 border-teal-400 text-white scale-[1.04] ring-2 ring-teal-400/50'
                      : 'bg-teal-600/15 dark:bg-teal-500/20 hover:bg-teal-600/25 border-teal-500/60 text-teal-700 dark:text-teal-300'
                    : 'bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200'
                }`}
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span>{effectiveTempo ?? '—'}</span>
                <span className="hidden sm:inline text-[10px] font-sans font-semibold opacity-80">BPM</span>
              </button>

              {/* Back to Top (appears once scrolled past 15%) */}
              {showBackToTop && (
                <button
                  type="button"
                  onClick={() => {
                    if (containerRef.current) containerRef.current.scrollTop = 0;
                    wakeDock();
                  }}
                  aria-label="Revenir en haut du chant"
                  title="Revenir en haut du chant"
                  className={`${hasPrev && hasNext ? 'hidden sm:flex' : 'flex'} h-11 w-11 sm:h-9 sm:w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0`}
                >
                  <ArrowUp className="w-4 h-4 shrink-0" />
                </button>
              )}

              {/* Setlist Position & Prev/Next Controls */}
              {((hasPrev && onPrev) || (hasNext && onNext) || setlistPosition) && (
                <>
                  <div aria-hidden="true" className="w-px h-6 bg-slate-300/80 dark:bg-[#2E2E38] shrink-0" />
                  <div className="flex items-center gap-1 shrink-0">
                    {hasPrev && onPrev && (
                      <button
                        type="button"
                        onClick={onPrev}
                        aria-label="Chant précédent"
                        title="Chant précédent"
                        className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                      >
                        <ChevronLeft className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
                      </button>
                    )}

                    {setlistPosition && setlistPosition.total > 0 && (
                      <span
                        title={`Chant ${setlistPosition.current} sur ${setlistPosition.total}`}
                        aria-label={`Chant ${setlistPosition.current} sur ${setlistPosition.total}`}
                        className="font-mono tabular-nums text-[11px] font-bold text-slate-600 dark:text-gray-300 px-1 whitespace-nowrap shrink-0 select-none"
                      >
                        {setlistPosition.current}/{setlistPosition.total}
                      </span>
                    )}

                    {hasNext && onNext && (
                      <button
                        type="button"
                        onClick={onNext}
                        aria-label="Chant suivant"
                        title="Chant suivant"
                        className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white shadow-xs flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </>
  );
};
