import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DisplaySettings, NotationSystem, Song, StageSettings } from '../../types';
import { WakeLockState } from '../../hooks/useWakeLock';
import { NOTATION_SYSTEM_OPTIONS, stripParentheses } from '../../utils/chordUtils';
import { getSectionColor } from '../../utils/displayDefaults';
import { CHROMATIC_NOTES } from '../../utils/padAudio';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { AppSelect } from '../AppSelect';
import { PadControl } from '../PadControl';
import { ResponsivePopoverSheet } from '../ResponsivePopoverSheet';
import { SectionStructureSheet } from './SectionStructureSheet';
import { MediaLinkSearchPanel } from '../MediaLinkSearchPanel';
import { ChevronDown, ChevronUp, Columns, CornerDownLeft, Eye, EyeOff, FileEdit, Layers, LayoutGrid, ListTree, Maximize2, Minimize2, Minus, MoreVertical, Music, Pencil, Play, Plus, Radio, RotateCcw, Search, Settings2, Share2, SlidersHorizontal, Sun, X } from 'lucide-react';

export interface SongReaderJumpAndSettingsProps {
  activePadSemitone: number;
  activeSectionIdx: number;
  canEditStructure?: boolean;
  canManageSongs: boolean;
  displaySettings: DisplaySettings;
  effectiveAudioUrl: any;
  effectiveBaseKey: any;
  effectiveIsFullscreen: any;
  effectiveSpotifyUrl: any;
  effectiveYoutubeUrl: any;
  handleDuplicateSection?: (index: number) => void;
  handleDeleteSection?: (index: number) => void;
  handleJumpToSection: any;
  handleRecallSection?: (index: number, placement: 'after' | 'end') => void;
  handleResetSectionStructure?: () => void;
  handleResetZoom: () => void;
  handleRevealAllSections?: () => void;
  handleSaveSpotifyUrl: (urlToSave?: string) => Promise<void>;
  handleSaveYoutubeUrl: (urlToSave?: string) => Promise<void>;
  handleSetZoomPercentage: (newPct: number) => void;
  handleToggleFullscreenMode: () => void;
  handleToggleHideSection?: (index: number) => void;
  hasSectionStructureOverride?: boolean;
  hasSpotifyEmbed: boolean;
  hasYoutubeEmbed: boolean;
  isInSetlist: boolean;
  isPadCollapsed: boolean;
  isPadPlaying: boolean;
  isSavingSpotify: boolean;
  isSavingYoutube: boolean;
  isSetlistStructureMode?: boolean;
  liveSetlistName?: string;
  parsedData: any;
  sectionJumpBarRef: React.RefObject<HTMLDivElement>;
  sectionJumpItems: any;
  sectionStructureTargetIdx?: number | null;
  setSectionStructureTargetIdx?: (idx: number | null) => void;
  showSectionStructureSheet?: boolean;
  setShowSectionStructureSheet?: (open: boolean) => void;
  setActiveAudioSource: React.Dispatch<React.SetStateAction<'youtube' | 'spotify' | 'audio'>>;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setEditorReturnTarget: (target: 'stage' | 'setlistLive' | 'repertoire' | null) => void;
  setIsAudioPlayerMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedSong: (song: Song | null) => void;
  setShowAudioPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowPdfModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSettingsDrawer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSpotifyConfig: React.Dispatch<React.SetStateAction<boolean>>;
  setShowYoutubeConfig: React.Dispatch<React.SetStateAction<boolean>>;
  setSpotifyInputUrl: React.Dispatch<React.SetStateAction<string>>;
  setYoutubeConfigError: React.Dispatch<React.SetStateAction<string | null>>;
  setYoutubeInputUrl: React.Dispatch<React.SetStateAction<string>>;
  settingsPopoverStyle: React.CSSProperties;
  showFeedbackToast: any;
  showSectionJumpBar: boolean;
  showSettingsDrawer: boolean;
  showSpotifyConfig: boolean;
  showYoutubeConfig: boolean;
  song: Song | null;
  spotifyInputUrl: string;
  stageSettings: StageSettings;
  togglePadCollapse: () => void;
  toggleSectionJumpBar: any;
  updateStageSettings: (settings: Partial<StageSettings>) => void;
  wakeLock: WakeLockState;
  youtubeConfigError: string | null;
  youtubeInputUrl: string;
  zoomPercentage: number;
}

export const SongReaderJumpAndSettings: React.FC<SongReaderJumpAndSettingsProps> = ({
  activePadSemitone,
  activeSectionIdx,
  canEditStructure = false,
  canManageSongs,
  displaySettings,
  effectiveAudioUrl,
  effectiveBaseKey,
  effectiveIsFullscreen,
  effectiveSpotifyUrl,
  effectiveYoutubeUrl,
  handleDuplicateSection,
  handleDeleteSection,
  handleJumpToSection,
  handleRecallSection,
  handleResetSectionStructure,
  handleResetZoom,
  handleRevealAllSections,
  handleSaveSpotifyUrl,
  handleSaveYoutubeUrl,
  handleSetZoomPercentage,
  handleToggleFullscreenMode,
  handleToggleHideSection,
  hasSectionStructureOverride = false,
  hasSpotifyEmbed,
  hasYoutubeEmbed,
  isInSetlist,
  isPadCollapsed,
  isPadPlaying,
  isSavingSpotify,
  isSavingYoutube,
  isSetlistStructureMode = false,
  liveSetlistName,
  parsedData,
  sectionJumpBarRef,
  sectionJumpItems,
  sectionStructureTargetIdx = null,
  setSectionStructureTargetIdx,
  showSectionStructureSheet = false,
  setShowSectionStructureSheet,
  setActiveAudioSource,
  setActiveTab,
  setEditorReturnTarget,
  setIsAudioPlayerMinimized,
  setSelectedSong,
  setShowAudioPlayer,
  setShowPdfModal,
  setShowSettingsDrawer,
  setShowSpotifyConfig,
  setShowYoutubeConfig,
  setSpotifyInputUrl,
  setYoutubeConfigError,
  setYoutubeInputUrl,
  settingsPopoverStyle,
  showFeedbackToast,
  showSectionJumpBar,
  showSettingsDrawer,
  showSpotifyConfig,
  showYoutubeConfig,
  song,
  spotifyInputUrl,
  stageSettings,
  togglePadCollapse,
  toggleSectionJumpBar,
  updateStageSettings,
  wakeLock,
  youtubeConfigError,
  youtubeInputUrl,
  zoomPercentage,
}) => {
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const [isJumpMenuOpen, setIsJumpMenuOpen] = useState(false);
  const [showMediaLinkSearch, setShowMediaLinkSearch] = useState(false);
  const jumpMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setShowMediaLinkSearch(false);
  }, [song?.id, showYoutubeConfig, showSpotifyConfig]);

  useEscapeKey(isJumpMenuOpen, () => setIsJumpMenuOpen(false));

  useEffect(() => {
    if (!isJumpMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (jumpMenuRef.current && !jumpMenuRef.current.contains(e.target as Node)) {
        setIsJumpMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isJumpMenuOpen]);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  const openStructureSheetFor = useCallback((index: number | null) => {
    if (!canEditStructure || !setShowSectionStructureSheet || !setSectionStructureTargetIdx) return;
    setSectionStructureTargetIdx(index);
    setShowSectionStructureSheet(true);
  }, [canEditStructure, setSectionStructureTargetIdx, setShowSectionStructureSheet]);

  const handleChipPointerDown = useCallback((e: React.PointerEvent, index: number) => {
    if (!canEditStructure) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearLongPress();
    longPressTriggeredRef.current = false;
    longPressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      longPressTimerRef.current = null;
      openStructureSheetFor(index);
    }, 450);
  }, [canEditStructure, clearLongPress, openStructureSheetFor]);

  const handleChipPointerMove = useCallback((e: React.PointerEvent) => {
    const origin = longPressOriginRef.current;
    if (!origin) return;
    if (Math.abs(e.clientX - origin.x) > 8 || Math.abs(e.clientY - origin.y) > 8) {
      clearLongPress();
    }
  }, [clearLongPress]);

  const visibleChips = canEditStructure
    ? sectionJumpItems
    : sectionJumpItems.filter((it: any) => !it.hidden);
  const hasHiddenItems = sectionJumpItems.some((it: any) => it.hidden);
  const shouldShowJumpBar =
    showSectionJumpBar &&
    (visibleChips.length >= 2 || (canEditStructure && (hasHiddenItems || hasSectionStructureOverride || sectionJumpItems.length >= 1)));

  return (
    <>
      {/* Quick Section Jump Bar (minimal, glanceable, repeat badges, long-press / button structure actions) */}
      {shouldShowJumpBar && (
        <div className={`no-print shrink-0 relative ${isJumpMenuOpen ? 'z-30' : ''} flex items-center gap-1.5 px-2 sm:px-4 py-1.5 bg-slate-50/95 dark:bg-[#111115]/95 border-b border-slate-200 dark:border-[#222228] backdrop-blur-md`}>
          <div
            ref={sectionJumpBarRef}
            role="tablist"
            aria-label="Accès rapide aux sections du chant"
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-none"
          >
            {visibleChips.map((item: any) => {
              const secColor = getSectionColor(item.type, displaySettings.sectionColors);
              const isActive = !item.hidden && item.index === activeSectionIdx;
              return (
                <button
                  key={item.entryId || item.index}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-jump-index={item.index}
                  onPointerDown={(e) => handleChipPointerDown(e, item.index)}
                  onPointerMove={handleChipPointerMove}
                  onPointerUp={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onContextMenu={(e) => {
                    if (!canEditStructure) return;
                    e.preventDefault();
                    clearLongPress();
                    openStructureSheetFor(item.index);
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    if (item.hidden && canEditStructure) {
                      openStructureSheetFor(item.index);
                      return;
                    }
                    handleJumpToSection(item.index);
                  }}
                  title={`${item.fullTitle}${item.isRecall ? ' (Rappel)' : ''}${item.isDuplicate ? ' (Copie)' : ''}${item.hidden ? ' (Masquée)' : ''}${item.repeat > 1 ? ` (×${item.repeat})` : ''}${canEditStructure ? ' · Appui long pour modifier' : ''}`}
                  className={`h-11 sm:h-7 px-3 sm:px-2.5 rounded-xl sm:rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 select-none cursor-pointer ${
                    item.hidden
                      ? 'border-dashed border-slate-300 dark:border-[#343440] bg-slate-100/80 dark:bg-[#15151A] text-slate-500 dark:text-gray-500 opacity-75'
                      : isActive
                      ? 'shadow-xs'
                      : 'bg-white dark:bg-[#18181D] hover:bg-slate-100 dark:hover:bg-[#22222A] border-slate-300/80 dark:border-[#2C2C34] text-slate-700 dark:text-gray-300'
                  }`}
                  style={
                    isActive
                      ? {
                          color: secColor,
                          borderColor: secColor,
                          backgroundColor: `${secColor}22`,
                        }
                      : undefined
                  }
                >
                  {item.hidden ? (
                    <EyeOff className="w-3 h-3 shrink-0 text-slate-400 dark:text-gray-500" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: secColor }}
                    />
                  )}
                  <span className={item.hidden ? 'line-through' : undefined}>{item.shortLabel}</span>
                  {item.isRecall && !item.hidden && (
                    <CornerDownLeft className="w-2.5 h-2.5 shrink-0 opacity-75" aria-hidden="true" />
                  )}
                  {item.repeat > 1 && !item.hidden && (
                    <span className="font-mono tabular-nums text-[10px] font-bold px-1 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300">
                      ×{item.repeat}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {/* Mobile (< sm): single 3-dots button with compact anchored menu */}
          <div ref={jumpMenuRef} className="relative sm:hidden shrink-0">
            <button
              type="button"
              onClick={() => setIsJumpMenuOpen((prev) => !prev)}
              aria-expanded={isJumpMenuOpen}
              aria-haspopup="menu"
              aria-label="Actions de la barre de sections"
              title="Actions de la barre de sections"
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                isJumpMenuOpen || showSectionStructureSheet || hasSectionStructureOverride || hasHiddenItems
                  ? 'bg-blue-50 dark:bg-blue-950/45 border-blue-500/50 text-blue-700 dark:text-blue-300'
                  : 'bg-white dark:bg-[#18181D] hover:bg-slate-100 dark:hover:bg-[#22222A] border-slate-300/80 dark:border-[#2C2C34] text-slate-700 dark:text-gray-300'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isJumpMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] shadow-2xl p-1.5 space-y-1 z-50 text-xs"
              >
                {canEditStructure && setShowSectionStructureSheet && setSectionStructureTargetIdx && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsJumpMenuOpen(false);
                      openStructureSheetFor(null);
                    }}
                    className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg border text-left font-medium flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                      hasSectionStructureOverride || hasHiddenItems
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400/60 dark:border-blue-500/50 text-blue-800 dark:text-blue-200'
                        : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442]'
                    }`}
                  >
                    <ListTree className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Structure des sections</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsJumpMenuOpen(false);
                    toggleSectionJumpBar(false);
                  }}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-left font-medium text-slate-700 dark:text-gray-200 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                  <span>Masquer la barre</span>
                </button>
              </div>
            )}
          </div>

          {/* Desktop (>= sm): inline Structure & Hide buttons */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            {canEditStructure && setShowSectionStructureSheet && setSectionStructureTargetIdx && (
              <button
                type="button"
                onClick={() => openStructureSheetFor(null)}
                aria-label="Actions de structure des sections"
                title="Modifier la structure (rappel, dupliquer, masquer, supprimer)"
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  showSectionStructureSheet || hasSectionStructureOverride || hasHiddenItems
                    ? 'bg-blue-50 dark:bg-blue-950/45 border-blue-500/50 text-blue-700 dark:text-blue-300'
                    : 'bg-white dark:bg-[#18181D] hover:bg-slate-100 dark:hover:bg-[#22222A] border-slate-300/80 dark:border-[#2C2C34] text-slate-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-300'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleSectionJumpBar(false)}
              aria-label="Masquer la barre de sections"
              title="Masquer la barre de sections (réactivable dans Réglages)"
              className="w-7 h-7 rounded-lg bg-white dark:bg-[#18181D] hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-slate-300/80 dark:border-[#2C2C34] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {canEditStructure && showSectionStructureSheet && setShowSectionStructureSheet && setSectionStructureTargetIdx && (
        <SectionStructureSheet
          items={sectionJumpItems}
          targetIndex={sectionStructureTargetIdx}
          sectionColors={displaySettings.sectionColors}
          isSetlistMode={isSetlistStructureMode}
          setlistName={liveSetlistName}
          hasStructureOverride={hasSectionStructureOverride}
          canResetStructure={isSetlistStructureMode}
          onSelectTarget={setSectionStructureTargetIdx}
          onRecall={(idx, placement) => handleRecallSection?.(idx, placement)}
          onDuplicate={(idx) => handleDuplicateSection?.(idx)}
          onToggleHide={(idx) => handleToggleHideSection?.(idx)}
          onDelete={(idx) => handleDeleteSection?.(idx)}
          onRevealAll={() => handleRevealAllSections?.()}
          onResetStructure={() => handleResetSectionStructure?.()}
          onClose={() => {
            setShowSectionStructureSheet(false);
            setSectionStructureTargetIdx(null);
          }}
        />
      )}

      {/* Settings Popover (desktop anchored popover / mobile bottom sheet) */}
      {showSettingsDrawer && (
        <ResponsivePopoverSheet
          onClose={() => setShowSettingsDrawer(false)}
          ariaLabel="Réglages du chant"
          desktopStyle={settingsPopoverStyle}
          desktopClassName="no-print absolute z-50 w-[340px] sm:w-[420px] max-w-[calc(100vw-20px)] max-h-[85vh] overflow-y-auto custom-scrollbar bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-2xl shadow-2xl p-3 sm:p-4 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border text-xs"
        >
            {/* En-tête */}
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-300 dark:border-[#282830]">
              <div className="flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold text-slate-800 dark:text-gray-200 text-[11px]">Réglages du chant</span>
                {song.title && (
                  <span className="text-[10px] text-slate-600 dark:text-gray-400 font-normal truncate max-w-[120px]">
                    — {stripParentheses(song.title)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                aria-label="Fermer les réglages"
                className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222C] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
                title="Fermer"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>

            {/* Actions principales : Éditer le chant & Exporter PDF */}
            <div className="mb-3.5 pb-3 border-b border-slate-300 dark:border-[#282830]">
              <div className={`grid ${canManageSongs ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                {canManageSongs && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsDrawer(false);
                      if (song) {
                        setSelectedSong(song);
                      }
                      setEditorReturnTarget(isInSetlist ? 'setlistLive' : 'stage');
                      setActiveTab('editor');
                    }}
                    className="flex items-center gap-2 p-2 sm:p-2.5 rounded-xl bg-gradient-to-br from-amber-50 dark:from-amber-500/20 via-amber-50 dark:via-amber-600/10 to-white dark:to-[#18181F] hover:from-amber-100 dark:hover:from-amber-500/30 hover:via-amber-100 dark:hover:via-amber-600/20 border border-amber-500/40 hover:border-amber-400 text-left transition-all cursor-pointer group shadow-md shadow-amber-950/30 active:scale-98"
                    title="Éditer le chant dans l'éditeur"
                  >
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 group-hover:scale-110 transition-transform shadow-xs">
                      <FileEdit className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[11px] sm:text-xs text-slate-900 dark:text-white group-hover:text-amber-800 dark:group-hover:text-amber-200 transition-colors leading-tight">
                        Éditer le chant
                      </div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsDrawer(false);
                    setShowPdfModal(true);
                  }}
                  className="flex items-center gap-2 p-2 sm:p-2.5 rounded-xl bg-gradient-to-br from-blue-50 dark:from-blue-500/20 via-indigo-50 dark:via-indigo-600/10 to-white dark:to-[#18181F] hover:from-blue-100 dark:hover:from-blue-500/30 hover:via-indigo-100 dark:hover:via-indigo-600/20 border border-blue-500/40 hover:border-blue-400 text-left transition-all cursor-pointer group shadow-md shadow-blue-950/30 active:scale-98"
                  title="Partager (QR code, lien, PDF ou ChordPro)"
                >
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 group-hover:scale-110 transition-transform shadow-xs">
                    <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[11px] sm:text-xs text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-200 transition-colors leading-tight">
                      Partager
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Pad d'accompagnement (Tonic Pad) */}
            <div className="mb-3 rounded-xl bg-gradient-to-br from-sky-50 dark:from-sky-500/20 via-sky-50 dark:via-sky-600/10 to-white dark:to-[#18181F] hover:from-sky-100 dark:hover:from-sky-500/25 hover:via-sky-100 dark:hover:via-sky-600/15 border border-sky-500/40 hover:border-sky-400 p-2 sm:p-2.5 transition-all shadow-md shadow-sky-950/30">
              <button
                type="button"
                onClick={togglePadCollapse}
                className="w-full flex items-center justify-between text-left cursor-pointer group rounded-lg p-0.5 transition-colors"
                aria-expanded={!isPadCollapsed}
                title={isPadCollapsed ? "Déplier le module Pad" : "Replier le module Pad"}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 shadow-xs ${
                    isPadPlaying 
                      ? 'bg-sky-400 text-black shadow-md shadow-sky-400/30' 
                      : 'bg-sky-500/20 text-sky-700 dark:text-sky-400 border border-sky-500/30'
                  }`}>
                    <Radio className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isPadPlaying ? 'animate-pulse' : ''}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-[11px] sm:text-xs text-slate-900 dark:text-white group-hover:text-sky-800 dark:group-hover:text-sky-200 transition-colors leading-tight">
                        Pad d'accompagnement
                      </span>
                      {isPadPlaying && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/30 text-sky-700 dark:text-sky-200 border border-sky-400/50">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                          Actif • {CHROMATIC_NOTES[activePadSemitone]?.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-6 h-6 rounded-lg bg-sky-500/20 group-hover:bg-sky-500/30 border border-sky-500/30 flex items-center justify-center text-sky-700 dark:text-sky-300 group-hover:text-slate-900 dark:group-hover:text-white transition-all shadow-xs">
                    {isPadCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                  </div>
                </div>
              </button>

              <div className={isPadCollapsed ? 'hidden' : 'mt-2.5 pt-2.5 border-t border-sky-500/20'}>
                <PadControl 
                  songKey={effectiveBaseKey} 
                  onToggleCollapse={togglePadCollapse}
                />
              </div>
            </div>

            {/* Section Affichage & Lecture */}
            <div className="border-t border-slate-300 dark:border-[#282830] pt-3 mb-2.5">
              <div className="text-[11px] font-bold text-slate-700 dark:text-gray-300 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Affichage & Lecture</span>
              </div>

              <div className="space-y-2">
                {/* Accords */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-gray-200">Accords</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner">
                    <button
                      type="button"
                      onClick={() => updateStageSettings({ showChords: true })}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        stageSettings.showChords
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs font-bold'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Affichés</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStageSettings({ showChords: false })}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        !stageSettings.showChords
                          ? 'bg-[#EDF1F5] dark:bg-[#24242E] text-slate-900 dark:text-white shadow-xs font-bold'
                          : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>Masqués</span>
                    </button>
                  </div>
                </div>

                {/* Diagrammes d'accords */}
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        stageSettings.showChordDiagrams
                          ? (stageSettings.chordDiagramInstrument === 'piano'
                              ? 'bg-cyan-500/15 border border-cyan-500/35 text-cyan-600 dark:text-cyan-400'
                              : 'bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400')
                          : 'bg-slate-200/70 dark:bg-[#1F1F28] border border-slate-300 dark:border-[#30303C] text-slate-700 dark:text-gray-300'
                      }`}>
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-gray-200 truncate">Diagrammes</span>
                    </div>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner shrink-0">
                      <button
                        type="button"
                        onClick={() => updateStageSettings({ showChordDiagrams: true })}
                        aria-pressed={Boolean(stageSettings.showChordDiagrams)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          stageSettings.showChordDiagrams
                            ? 'bg-blue-600 text-white shadow-xs font-bold'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Affichés
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStageSettings({ showChordDiagrams: false })}
                        aria-pressed={!stageSettings.showChordDiagrams}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          !stageSettings.showChordDiagrams
                            ? 'bg-[#EDF1F5] dark:bg-[#24242E] text-slate-900 dark:text-white shadow-xs font-bold'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Masqués
                      </button>
                    </div>
                  </div>

                  {stageSettings.showChordDiagrams && (
                    <div className="pt-2 border-t border-slate-200 dark:border-[#23232C] space-y-2">
                      {/* Instrument */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                          Instrument
                        </div>
                        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner gap-0.5">
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramInstrument: 'guitar' })}
                            aria-pressed={(stageSettings.chordDiagramInstrument || 'guitar') === 'guitar'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              (stageSettings.chordDiagramInstrument || 'guitar') === 'guitar'
                                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                            }`}
                          >
                            Guitare
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramInstrument: 'piano' })}
                            aria-pressed={stageSettings.chordDiagramInstrument === 'piano'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              stageSettings.chordDiagramInstrument === 'piano'
                                ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border border-cyan-500/40 shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                            }`}
                          >
                            Piano
                          </button>
                        </div>
                      </div>

                      {/* Position */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                          Position
                        </div>
                        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner gap-0.5">
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramPosition: 'top' })}
                            aria-pressed={(stageSettings.chordDiagramPosition || 'top') === 'top'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              (stageSettings.chordDiagramPosition || 'top') === 'top'
                                ? 'bg-blue-600 text-white shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Début
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramPosition: 'bottom' })}
                            aria-pressed={stageSettings.chordDiagramPosition === 'bottom'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              stageSettings.chordDiagramPosition === 'bottom'
                                ? 'bg-blue-600 text-white shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Fin
                          </button>
                        </div>
                      </div>

                      {/* Disposition */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                          Disposition
                        </div>
                        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner gap-0.5">
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramLayout: 'carousel' })}
                            aria-pressed={(stageSettings.chordDiagramLayout || 'carousel') === 'carousel'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              (stageSettings.chordDiagramLayout || 'carousel') === 'carousel'
                                ? 'bg-blue-600 text-white shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Carrousel
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStageSettings({ chordDiagramLayout: 'grid' })}
                            aria-pressed={stageSettings.chordDiagramLayout === 'grid'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              stageSettings.chordDiagramLayout === 'grid'
                                ? 'bg-blue-600 text-white shadow-xs font-bold'
                                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Grille
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Barre de sections (Accès rapide) */}
                {sectionJumpItems.length >= 2 && (
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Layers className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-gray-200">Barre de sections</div>
                      </div>
                    </div>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSectionJumpBar(true)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                          showSectionJumpBar
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shadow-xs font-bold'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>Affichée</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionJumpBar(false)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                          !showSectionJumpBar
                            ? 'bg-[#EDF1F5] dark:bg-[#24242E] text-slate-900 dark:text-white shadow-xs font-bold'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>Masquée</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Notation */}
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                      <Music className="w-3.5 h-3.5" />
                    </div>
                    <label htmlFor="select-song-notation" className="text-xs font-bold text-slate-800 dark:text-gray-200 truncate">
                      Notation
                    </label>
                  </div>
                  <AppSelect
                    id="select-song-notation"
                    value={stageSettings.notation}
                    onChange={(val) => updateStageSettings({ notation: val as NotationSystem })}
                    ariaLabel="Système de notation"
                    className="shrink-0"
                    menuAlign="right"
                    menuMinWidth={185}
                    options={NOTATION_SYSTEM_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label
                    }))}
                    triggerClassName="h-7 bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] hover:border-blue-500/60 rounded-lg px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                {/* Disposition (Colonnes) */}
                <div className="hidden sm:flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
                      <Columns className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-gray-200">Disposition</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] gap-0.5 shadow-inner shrink-0">
                    {([1, 2, 3, 4, 5] as const).map((cols) => {
                      const activeCols =
                        typeof stageSettings.columns === 'number' && stageSettings.columns >= 1 && stageSettings.columns <= 5
                          ? stageSettings.columns
                          : 1;
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => updateStageSettings({ columns: cols })}
                          className={`px-2 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            activeCols === cols
                              ? 'bg-blue-600 text-white shadow-xs font-bold'
                              : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                          title={`Afficher sur ${cols} colonne${cols > 1 ? 's' : ''}`}
                        >
                          {cols}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Taille du texte */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-gray-200">Taille du texte</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] gap-1 shadow-inner shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetZoomPercentage(zoomPercentage - 10)}
                      disabled={zoomPercentage <= 60}
                      className="w-6 h-6 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C24] hover:bg-slate-200 dark:hover:bg-[#282834] flex items-center justify-center text-slate-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-default transition-colors cursor-pointer shrink-0"
                      title="Réduire (-10%)"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400 text-xs w-9 text-center shrink-0">
                      {zoomPercentage}%
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSetZoomPercentage(zoomPercentage + 10)}
                      disabled={zoomPercentage >= 180}
                      className="w-6 h-6 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C24] hover:bg-slate-200 dark:hover:bg-[#282834] flex items-center justify-center text-slate-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-default transition-colors cursor-pointer shrink-0"
                      title="Agrandir (+10%)"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetZoom}
                      disabled={zoomPercentage === 100}
                      className="w-6 h-6 rounded-md bg-blue-500/10 dark:bg-blue-500/15 hover:bg-blue-500/20 dark:hover:bg-blue-500/25 disabled:bg-transparent disabled:hover:bg-transparent flex items-center justify-center text-blue-600 dark:text-blue-400 disabled:text-slate-400 dark:disabled:text-gray-500 disabled:opacity-30 disabled:cursor-default transition-colors cursor-pointer shrink-0"
                      title="Rétablir à 100%"
                      aria-label="Rétablir à 100%"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>


                {/* Plein écran */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      effectiveIsFullscreen
                        ? 'bg-blue-500/20 border border-blue-500/40 text-blue-600 dark:text-blue-400'
                        : 'bg-slate-200/70 dark:bg-[#1F1F28] border border-slate-300 dark:border-[#30303C] text-slate-700 dark:text-gray-300'
                    }`}>
                      {effectiveIsFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 dark:text-gray-200">Plein écran</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    id="btn-song-fullscreen"
                    onClick={() => {
                      setShowSettingsDrawer(false);
                      handleToggleFullscreenMode();
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-xs active:scale-95 ${
                      effectiveIsFullscreen
                        ? 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282830] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333]'
                    }`}
                    title={effectiveIsFullscreen ? 'Quitter le plein écran (Touche F)' : 'Activer le plein écran (Touche F)'}
                    aria-label={effectiveIsFullscreen ? 'Quitter le plein écran' : 'Activer le plein écran'}
                    aria-pressed={effectiveIsFullscreen}
                  >
                    {effectiveIsFullscreen ? (
                      <span>Quitter</span>
                    ) : (
                      <span>Activer</span>
                    )}
                  </button>
                </div>

                {/* Maintien d'écran actif (Wake Lock) */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] hover:border-slate-400 dark:hover:border-[#2E2E3A] transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      stageSettings.keepScreenAwake !== false
                        ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                        : 'bg-slate-200/70 dark:bg-[#1F1F28] border border-slate-300 dark:border-[#30303C] text-slate-700 dark:text-gray-300'
                    }`}>
                      <Sun className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 dark:text-gray-200">Écran toujours actif</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = stageSettings.keepScreenAwake === false;
                      updateStageSettings({ keepScreenAwake: next });
                      showFeedbackToast(next ? 'Maintien d’écran activé' : 'Maintien d’écran désactivé');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-xs active:scale-95 ${
                      stageSettings.keepScreenAwake !== false
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282830] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333]'
                    }`}
                    aria-pressed={stageSettings.keepScreenAwake !== false}
                    title={wakeLock.isSupported ? 'Empêcher la mise en veille de l’écran sur scène' : 'Non pris en charge sur ce navigateur'}
                  >
                    {stageSettings.keepScreenAwake !== false ? 'Actif' : 'Inactif'}
                  </button>
                </div>
              </div>
            </div>

            {/* Écouter le chant (Recherche rapide YouTube & Spotify / Lecteur intégré) */}
            <div className="border-t border-slate-300 dark:border-[#282830] mt-3.5 pt-3">
              <div className="text-[11px] font-bold text-slate-700 dark:text-gray-300 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Écouter le chant</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (hasYoutubeEmbed) {
                        setActiveAudioSource('youtube');
                        setShowSettingsDrawer(false);
                        setShowAudioPlayer(true);
                        setIsAudioPlayerMinimized(false);
                      } else {
                        setShowSpotifyConfig(false);
                        setYoutubeConfigError(null);
                        setShowYoutubeConfig(prev => !prev);
                        setYoutubeInputUrl(effectiveYoutubeUrl || '');
                      }
                    }}
                    className={`w-full flex items-center gap-2 p-2.5 ${hasYoutubeEmbed && canManageSongs ? 'pr-8' : ''} rounded-xl bg-gradient-to-br from-red-50 dark:from-red-600/25 via-red-50 dark:via-red-900/15 to-white dark:to-[#16161C] hover:from-red-100 dark:hover:from-red-600/35 hover:via-red-100 dark:hover:via-red-900/25 border border-red-500/40 hover:border-red-400 text-slate-900 dark:text-white font-bold text-xs transition-all cursor-pointer group shadow-sm dark:shadow-md dark:shadow-red-950/30 active:scale-98 text-left`}
                    title={hasYoutubeEmbed ? "Lancer le lecteur YouTube" : "Ajouter un lien YouTube pour ce chant"}
                  >
                    <div className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0 group-hover:scale-110 group-hover:bg-red-600/30 transition-transform shadow-xs">
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-red-800 dark:group-hover:text-red-200 transition-colors">
                        YouTube
                      </div>
                      {!hasYoutubeEmbed && (
                        <div className="text-[10px] font-normal text-red-700 dark:text-red-300/80 truncate">
                          + Ajouter lien
                        </div>
                      )}
                    </div>
                  </button>
                  {hasYoutubeEmbed && canManageSongs && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSpotifyConfig(false);
                        setYoutubeConfigError(null);
                        setShowYoutubeConfig(prev => !prev);
                        setYoutubeInputUrl(effectiveYoutubeUrl || '');
                      }}
                      className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors cursor-pointer ${
                        showYoutubeConfig
                          ? 'bg-red-500/30 text-slate-900 dark:text-white'
                          : 'text-red-700 dark:text-red-300/80 hover:text-slate-900 dark:hover:text-white hover:bg-red-500/20'
                      }`}
                      title="Modifier le lien YouTube"
                      aria-label="Modifier le lien YouTube"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="relative">
                  <a
                    href={`https://open.spotify.com/search/${encodeURIComponent([parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' '))}`}
                    onClick={(e) => {
                      e.preventDefault();
                      if (hasSpotifyEmbed) {
                        setActiveAudioSource('spotify');
                        setShowSettingsDrawer(false);
                        setShowAudioPlayer(true);
                        setIsAudioPlayerMinimized(false);
                      } else {
                        setShowYoutubeConfig(false);
                        setShowSpotifyConfig(prev => !prev);
                        setSpotifyInputUrl(effectiveSpotifyUrl || '');
                      }
                    }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full flex items-center gap-2 p-2.5 ${hasSpotifyEmbed && canManageSongs ? 'pr-8' : ''} rounded-xl bg-gradient-to-br from-emerald-50 dark:from-emerald-600/25 via-emerald-50 dark:via-emerald-900/15 to-white dark:to-[#16161C] hover:from-emerald-100 dark:hover:from-emerald-600/35 hover:via-emerald-100 dark:hover:via-emerald-900/25 border border-emerald-500/40 hover:border-emerald-400 text-slate-900 dark:text-white font-bold text-xs transition-all cursor-pointer group shadow-sm dark:shadow-md dark:shadow-emerald-950/30 active:scale-98`}
                    title={hasSpotifyEmbed ? "Écouter sur le petit lecteur Spotify sans quitter l'app" : "Ajouter un lien Spotify pour ce chant"}
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:scale-110 group-hover:bg-emerald-600/30 transition-transform shadow-xs">
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-200 transition-colors">
                        Spotify
                      </div>
                      {!hasSpotifyEmbed && (
                        <div className="text-[10px] font-normal text-emerald-700 dark:text-emerald-300/80 truncate">
                          + Ajouter lien
                        </div>
                      )}
                    </div>
                  </a>
                  {hasSpotifyEmbed && canManageSongs && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowYoutubeConfig(false);
                        setShowSpotifyConfig(prev => !prev);
                        setSpotifyInputUrl(effectiveSpotifyUrl || '');
                      }}
                      className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors cursor-pointer ${
                        showSpotifyConfig
                          ? 'bg-emerald-500/30 text-slate-900 dark:text-white'
                          : 'text-emerald-700 dark:text-emerald-300/80 hover:text-slate-900 dark:hover:text-white hover:bg-emerald-500/20'
                      }`}
                      title="Modifier le lien Spotify"
                      aria-label="Modifier le lien Spotify"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {effectiveAudioUrl && !effectiveYoutubeUrl && !hasSpotifyEmbed && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAudioSource('audio');
                      setShowSettingsDrawer(false);
                      setShowAudioPlayer(true);
                      setIsAudioPlayerMinimized(false);
                    }}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-gradient-to-br from-blue-50 dark:from-blue-600/25 via-blue-50 dark:via-blue-900/15 to-white dark:to-[#16161C] hover:from-blue-100 dark:hover:from-blue-600/35 hover:via-blue-100 dark:hover:via-blue-900/25 border border-blue-500/40 hover:border-blue-400 text-slate-900 dark:text-white font-bold text-xs transition-all cursor-pointer group shadow-md shadow-blue-950/30 hover:shadow-blue-950/50 active:scale-98 col-span-2"
                    title="Écouter le fichier audio MP3 dans le lecteur"
                  >
                    <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 group-hover:scale-110 group-hover:bg-blue-600/30 transition-transform shadow-xs">
                      <Music className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-200 transition-colors">
                        Fichier Audio (MP3)
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Panneau de configuration rapide YouTube */}
              {showYoutubeConfig && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1416] border border-red-500/40 text-xs animate-in fade-in zoom-in-95 duration-100">
                  <div className="text-[11px] font-bold text-red-600 dark:text-red-400 mb-1 flex items-center justify-between">
                    <span>Lier une vidéo YouTube</span>
                    <button 
                      type="button" 
                      onClick={() => {
                        setShowYoutubeConfig(false);
                        setYoutubeConfigError(null);
                      }}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-gray-400 mb-2 leading-relaxed">
                    Collez le lien YouTube pour l'enregistrer et l'écouter directement dans l'application.
                  </p>
                  <div className="flex gap-1.5 mb-2">
                    <input
                      type="url"
                      value={youtubeInputUrl}
                      onChange={(e) => {
                        setYoutubeInputUrl(e.target.value);
                        if (youtubeConfigError) setYoutubeConfigError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && youtubeInputUrl.trim()) {
                          e.preventDefault();
                          handleSaveYoutubeUrl();
                        }
                      }}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#3A3A44] text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-red-500 font-mono"
                    />
                    <button
                      type="button"
                      disabled={!youtubeInputUrl.trim() || isSavingYoutube}
                      onClick={() => handleSaveYoutubeUrl()}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors shrink-0 shadow-xs"
                      title="Enregistrer le lien YouTube et lancer l'écoute"
                    >
                      {isSavingYoutube ? '...' : 'Enregistrer'}
                    </button>
                  </div>
                  {youtubeConfigError && (
                    <p className="text-[10px] text-rose-600 dark:text-rose-400 font-medium mb-2 leading-snug">
                      {youtubeConfigError}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[10px]">
                    <button
                      type="button"
                      onClick={() => setShowMediaLinkSearch((prev) => !prev)}
                      className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3 h-3" />
                      <span>Rechercher</span>
                    </button>
                    {effectiveYoutubeUrl && (
                      <button
                        type="button"
                        disabled={isSavingYoutube}
                        onClick={() => handleSaveYoutubeUrl('')}
                        className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  {showMediaLinkSearch && (
                    <MediaLinkSearchPanel
                      className="mt-2"
                      title={parsedData.title || song?.title}
                      artist={parsedData.artist || song?.artist}
                      initialSource="youtube"
                      hideTabs
                      currentYoutubeUrl={youtubeInputUrl || effectiveYoutubeUrl}
                      currentSpotifyUrl={spotifyInputUrl || effectiveSpotifyUrl}
                      onSelectYoutube={(url) => {
                        setYoutubeInputUrl(url);
                        if (youtubeConfigError) setYoutubeConfigError(null);
                        setShowMediaLinkSearch(false);
                      }}
                      onSelectSpotify={(url) => {
                        setSpotifyInputUrl(url);
                        setShowMediaLinkSearch(false);
                      }}
                      onClose={() => setShowMediaLinkSearch(false)}
                    />
                  )}
                </div>
              )}

              {/* Panneau de configuration rapide Spotify */}
              {showSpotifyConfig && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#141822] border border-emerald-500/40 text-xs animate-in fade-in zoom-in-95 duration-100">
                  <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mb-1 flex items-center justify-between">
                    <span>Lier un morceau ou album Spotify</span>
                    <button 
                      type="button" 
                      onClick={() => setShowSpotifyConfig(false)}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-gray-400 mb-2 leading-relaxed">
                    Collez le lien Spotify pour l'enregistrer et l'écouter directement dans le petit lecteur.
                  </p>
                  <div className="flex gap-1.5 mb-2">
                    <input
                      type="url"
                      value={spotifyInputUrl}
                      onChange={(e) => setSpotifyInputUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && spotifyInputUrl.trim()) {
                          e.preventDefault();
                          handleSaveSpotifyUrl();
                        }
                      }}
                      placeholder="https://open.spotify.com/track/..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#3A3A44] text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                    <button
                      type="button"
                      disabled={!spotifyInputUrl.trim() || isSavingSpotify}
                      onClick={() => handleSaveSpotifyUrl()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors shrink-0 shadow-xs"
                    >
                      {isSavingSpotify ? '...' : 'Écouter'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <button
                      type="button"
                      onClick={() => setShowMediaLinkSearch((prev) => !prev)}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3 h-3" />
                      <span>Rechercher</span>
                    </button>
                    {effectiveSpotifyUrl && (
                      <button
                        type="button"
                        onClick={() => handleSaveSpotifyUrl('')}
                        className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold transition-colors cursor-pointer"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  {showMediaLinkSearch && (
                    <MediaLinkSearchPanel
                      className="mt-2"
                      title={parsedData.title || song?.title}
                      artist={parsedData.artist || song?.artist}
                      initialSource="spotify"
                      hideTabs
                      currentYoutubeUrl={youtubeInputUrl || effectiveYoutubeUrl}
                      currentSpotifyUrl={spotifyInputUrl || effectiveSpotifyUrl}
                      onSelectYoutube={(url) => {
                        setYoutubeInputUrl(url);
                        if (youtubeConfigError) setYoutubeConfigError(null);
                        setShowMediaLinkSearch(false);
                      }}
                      onSelectSpotify={(url) => {
                        setSpotifyInputUrl(url);
                        setShowMediaLinkSearch(false);
                      }}
                      onClose={() => setShowMediaLinkSearch(false)}
                    />
                  )}
                </div>
              )}
            </div>
        </ResponsivePopoverSheet>
      )}
    </>
  );
};
