import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { NotationSystem, Song } from '../types';
import { parseChordPro, transposeChord, metronome, updateSectionRepeatInChordPro, updateSectionMetaInChordPro, DEFAULT_SONG_DURATION_SECONDS, resolveSongDurationInfo, parseDurationToSeconds, formatDurationToMMSS, LATIN_NOTES, getSemitoneDifference, transposeChordProText, stripParentheses, parseTimeSignatureToBeats, getYouTubeEmbedUrl, normalizeYouTubeUrl, syncYoutubeDirectiveInChordPro, fetchYouTubeDuration, getSpotifyEmbedUrl, isChordGridToken, parseStrumToken } from '../utils/chordUtils';
import { cacheSongInWorker } from '../utils/pwaCache';
import { getSectionColor, getSectionBorderStyles, getReadableChordColor } from '../utils/displayDefaults';
import { computeScrollMetrics } from '../utils/scrollProgress';
import { 
  requestFullscreenSafe, 
  exitFullscreenSafe, 
  addFullscreenChangeListener 
} from '../utils/fullscreen';
import { useMidi } from '../context/MidiContext';
import { useLocalSync } from '../context/LocalSyncContext';
import { VocalArrangementSelector } from './editor/VocalArrangementSelector';
import { AppSelect } from './AppSelect';
import { useModalEscape } from '../hooks/useModalEscape';
import { metronomeAudio } from '../utils/metronomeAudio';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { resolveSetlistSongLead } from '../utils/planningUtils';
import {
  clampSectionRepeat,
  computeUpdatedSectionRepeatsOverride,
} from '../utils/sectionRepeatUtils';
import { SectionRepeatSelector } from './SectionRepeatSelector';
import { DOCK_IDLE_DELAY_MS, clampScrollSpeed, formatRemainingScrollTime, resolveHorizontalSwipeDirection, stepScrollSpeed } from '../utils/stageDockUtils';
import {
  buildSectionJumpItems,
  findActiveSectionIndex,
} from '../utils/sectionJumpUtils';
import {
  duplicateSectionEntry,
  insertRecallSectionEntry,
  removeSectionEntry,
  resolveEffectiveSections,
  revealAllSectionEntries,
  toggleHideSectionEntry,
} from '../utils/sectionStructureUtils';
import {
  readScopedStoragePref,
  writeScopedStoragePref,
} from '../utils/viewPrefsUtils';
import {
  EDITOR_FOCUS_SECTION_KEY,
  chordProToVisualSections,
  cleanupOrphanLinkGroups,
  cloneVisualSection,
  createLinkedSectionOccurrence,
  visualSectionsToChordPro,
} from '../utils/visualEditorUtils';
import { Music, X, Plus, Globe, Shield, Copyright, Search, Pencil } from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock';
import { shouldIgnoreShortcutEvent } from '../utils/keyboardShortcuts';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { getPersonalSongStorageKey } from '../utils/personalMusicSettings';
import { AnchorRect } from './ChordModal';
import { ChordDiagramStrip } from './reader/ChordDiagramStrip';

const QuickSectionEditModal = React.lazy(() =>
  import('./QuickSectionEditModal').then(m => ({ default: m.QuickSectionEditModal }))
);
import { padAudio } from '../utils/padAudio';
import { PRESET_LANGUAGES, getLanguageMeta, getLinkedSongVersions } from '../utils/languageUtils';
import { alignSongAndTranslation } from '../services/songAlignmentService';
import { DEFAULT_SONG_METADATA_VISIBILITY } from '../utils/displayDefaults';
import { renderStrumGlyph } from './reader/songReaderShared';
import { SongReaderCapoMenuSheet, SongReaderKeyMenuSheet, SongReaderTempoMenuSheet } from './reader/SongReaderMusicalMenus';
import { SongReaderJumpAndSettings } from './reader/SongReaderJumpAndSettings';
import { SongReaderHeaderToolbar } from './reader/SongReaderHeaderToolbar';
import { SongReaderStageDock } from './reader/SongReaderStageDock';
import { SongReaderModalsAndPlayer } from './reader/SongReaderModalsAndPlayer';

interface SongReaderProps {
  song?: Song | null;
  setlistId?: string;
  onBack?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  hasNext?: boolean;
  hasPrev?: boolean;
  setlistContextName?: string;
  setlistDirectorName?: string;
  songLeadName?: string;
  setlistPosition?: { current: number; total: number };
  autoScrollPanelOpen?: boolean;
  onAutoScrollPanelChange?: (open: boolean) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const SongReader: React.FC<SongReaderProps> = ({
  song: propSong,
  setlistId,
  onBack,
  onNext,
  onPrev,
  hasNext,
  hasPrev,
  setlistContextName,
  setlistDirectorName,
  songLeadName,
  setlistPosition,
  autoScrollPanelOpen,
  onAutoScrollPanelChange,
  isFullscreen: propIsFullscreen,
  onToggleFullscreen
}) => {
  const { 
    songs,
    selectedSong, 
    setSelectedSong,
    updateSong,
    setlists,
    selectedSetlist,
    updateSetlist,
    updateSetlistSongOverride,
    removeSetlistSongOverride,
    stageSettings, 
    updateStageSettings, 
    displaySettings,
    updateDisplaySettings,
    setActiveTab, 
    activeTab,
    setEditorSubTab,
    setEditorReturnTarget,
    currentUser,
    currentGroup,
    setActiveSetlistIndex,
    canManageSongs,
    canManageSetlists,
    linkSongs,
    unlinkSongs,
    createLanguageVersion,
    personalCapos,
    setPersonalCapo,
    personalKeys,
    setPersonalKey,
    isGuest
  } = useApp();

  const prefUid = !isGuest ? currentUser?.uid || null : null;
  const metaVis = displaySettings.metadataVisibility || DEFAULT_SONG_METADATA_VISIBILITY;

  const { registerActionHandler } = useMidi();
  const { role: localSyncRole, followLeader, peers: localSyncPeers, emitStageCue, subscribeStageCue } = useLocalSync();
  const applyingRemoteCueRef = useRef(false);
  const lastRemoteCueScrollAtRef = useRef(0);

  const rawSong = propSong || selectedSong;
  const song = useMemo(() => {
    if (!rawSong) return null;
    return songs.find(s => s.id === rawSong.id) || rawSong;
  }, [songs, rawSong]);

  useEffect(() => {
    if (song) {
      cacheSongInWorker(song);
    }
  }, [song]);

  const [quickEditSectionIndex, setQuickEditSectionIndex] = useState<number | null>(null);

  useEffect(() => {
    setShowYoutubeConfig(false);
    setYoutubeConfigError(null);
    setShowBackToTop(false);
    setQuickEditSectionIndex(null);
    setIsSpeedMenuOpen(false);
    scrollRatioRef.current = 0;
    if (scrollProgressBarRef.current) {
      scrollProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    if (dockProgressBarRef.current) {
      dockProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    setRemainingTimeLabel(
      hasRealDurationRef.current
        ? formatRemainingScrollTime(songDurationSecondsRef.current, scrollSpeedRef.current, 0)
        : '—'
    );
  }, [song?.id]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  useModalEscape(showSettingsDrawer, () => setShowSettingsDrawer(false));
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const scrollProgressBarRef = useRef<HTMLDivElement>(null);
  const dockProgressBarRef = useRef<HTMLDivElement>(null);
  const scrollRatioRef = useRef<number>(0);
  const songDurationSecondsRef = useRef<number>(DEFAULT_SONG_DURATION_SECONDS);
  const hasRealDurationRef = useRef<boolean>(false);
  const scrollSpeedRef = useRef<number>(1);
  const [remainingTimeLabel, setRemainingTimeLabel] = useState<string>('—');

  const updateScrollProgressUI = useCallback((scrollTop: number, scrollHeight: number, clientHeight: number) => {
    const metrics = computeScrollMetrics(scrollTop, scrollHeight, clientHeight);
    scrollRatioRef.current = metrics.ratio;
    if (scrollProgressBarRef.current) {
      scrollProgressBarRef.current.style.transform = `scaleX(${metrics.ratio})`;
    }
    if (dockProgressBarRef.current) {
      dockProgressBarRef.current.style.transform = `scaleX(${metrics.ratio})`;
    }
    const nextRemaining = hasRealDurationRef.current
      ? formatRemainingScrollTime(
          songDurationSecondsRef.current,
          scrollSpeedRef.current,
          metrics.ratio
        )
      : '—';
    setRemainingTimeLabel(prev => (prev === nextRemaining ? prev : nextRemaining));
    setShowBackToTop(prev => (prev === metrics.shouldShowBackToTop ? prev : metrics.shouldShowBackToTop));
    if (
      !applyingRemoteCueRef.current &&
      localSyncRole === 'leader' &&
      localSyncPeers.length > 0 &&
      song?.id &&
      Date.now() - lastRemoteCueScrollAtRef.current > 220
    ) {
      lastRemoteCueScrollAtRef.current = Date.now();
      emitStageCue({
        songId: song.id,
        setlistId: setlistId || selectedSetlist?.id || null,
        scrollRatio: metrics.ratio,
        updatedAt: Date.now()
      });
    }
  }, [emitStageCue, localSyncPeers.length, localSyncRole, selectedSetlist?.id, setlistId, song?.id]);

  const wakeLock = useWakeLock(stageSettings.keepScreenAwake !== false);

  // Interactive Chord Diagram Bubble State
  const [chordModalData, setChordModalData] = useState<{
    isOpen: boolean;
    chord: string;
    anchorRect?: AnchorRect | null;
  }>({
    isOpen: false,
    chord: 'C',
    anchorRect: null
  });

  const handleOpenChordBubble = useCallback((chord: string, rect: AnchorRect) => {
    setChordModalData(prev => {
      const sameAnchor =
        prev.anchorRect &&
        Math.abs(prev.anchorRect.top - rect.top) < 2 &&
        Math.abs(prev.anchorRect.left - rect.left) < 2;
      if (prev.isOpen && prev.chord === chord && sameAnchor) {
        return { ...prev, isOpen: false };
      }
      return { isOpen: true, chord, anchorRect: rect };
    });
  }, []);

  // Minimalist Metadata Pop-up Modals States
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showTempoModal, setShowTempoModal] = useState(false);
  const [tempoModalValue, setTempoModalValue] = useState<number>(song?.bpm || song?.tempo || 0);
  const [showTimeSigModal, setShowTimeSigModal] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [durationModalMode, setDurationModalMode] = useState<'auto' | 'custom'>('auto');
  const [durationModalInput, setDurationModalInput] = useState('');

  // Setlist Context & Overrides Determination
  const isInSetlist = Boolean(setlistId || setlistContextName || setlistPosition);
  const isSetlistMode = Boolean(setlistId || setlistContextName || (selectedSetlist && (activeTab === 'planning' || activeTab === 'stage')));
  const currentSetlist = (setlistId ? setlists.find(st => st.id === setlistId) : null) || selectedSetlist;
  const setlistOverride = (isSetlistMode && currentSetlist && song) ? currentSetlist.songOverrides?.[song.id] : undefined;
  const resolvedSetlistLead = isInSetlist
    ? resolveSetlistSongLead(currentSetlist, song?.id)
    : { uid: null, name: null, isInherited: true };
  const effectiveSetlistDirectorName = isInSetlist
    ? (setlistDirectorName?.trim() || currentSetlist?.directorName?.trim() || undefined)
    : undefined;
  const effectiveSongLeadName = isInSetlist
    ? (songLeadName?.trim() || resolvedSetlistLead.name?.trim() || undefined)
    : undefined;
  
  const hasSectionStructureOverride = Boolean(
    isSetlistMode && Array.isArray(setlistOverride?.sectionStructure)
  );

  const hasSetlistOverrides = Boolean(
    setlistOverride && (
      setlistOverride.key !== undefined ||
      setlistOverride.tempo !== undefined ||
      setlistOverride.duration !== undefined ||
      setlistOverride.notes !== undefined ||
      (setlistOverride.sectionRepeats && Object.keys(setlistOverride.sectionRepeats).length > 0) ||
      hasSectionStructureOverride
    )
  );

  // Tap Tempo state
  const tapTimesRef = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);

  // Setlist Version Choice Modal & Actions
  const [showSetlistVersionModal, setShowSetlistVersionModal] = useState(false);
  const [targetVersionId, setTargetVersionId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const showFeedbackToast = useCallback((msg: string) => {
    setFeedbackToast(msg);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setFeedbackToast(null);
    }, 3500);
  }, []);

  // Mode Bilingue (2 colonnes : normale à gauche, version traduite à droite)
  const [isBilingualMode, setIsBilingualMode] = useState<boolean>(false);
  const [selectedTranslatedSongId, setSelectedTranslatedSongId] = useState<string | null>(null);
  const [showAddTranslationModal, setShowAddTranslationModal] = useState(false);
  const [bilingualSearchQuery, setBilingualSearchQuery] = useState('');
  const [bilingualNewLang, setBilingualNewLang] = useState('Anglais');
  const [bilingualNewTitle, setBilingualNewTitle] = useState('');
  const [isCreatingTranslation, setIsCreatingTranslation] = useState(false);

  const handleToggleBilingualMode = useCallback(() => {
    setIsBilingualMode(prev => {
      const next = !prev;
      writeScopedStoragePref('melobook_bilingual_mode', prefUid, String(next));
      return next;
    });
  }, [prefUid]);

  const getCurrentIndexInSetlist = useCallback((): number => {
    if (setlistPosition && setlistPosition.current > 0) {
      return setlistPosition.current - 1;
    }
    if (currentSetlist?.songIds && song) {
      const idx = currentSetlist.songIds.indexOf(song.id);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [setlistPosition, currentSetlist, song]);

  const handleReplaceCurrentSongInSetlist = useCallback(async (targetSong: Song) => {
    if (!currentSetlist || !song || !canManageSongs) return;
    const idx = getCurrentIndexInSetlist();
    const newSongIds = [...(currentSetlist.songIds || [])];
    
    if (idx >= 0 && idx < newSongIds.length) {
      newSongIds[idx] = targetSong.id;
    } else {
      newSongIds.push(targetSong.id);
    }

    let updatedOverrides = currentSetlist.songOverrides ? { ...currentSetlist.songOverrides } : undefined;
    if (updatedOverrides && updatedOverrides[song.id]) {
      updatedOverrides = {
        ...updatedOverrides,
        [targetSong.id]: { ...updatedOverrides[song.id] }
      };
    }

    await updateSetlist(currentSetlist.id, {
      songIds: newSongIds,
      ...(updatedOverrides ? { songOverrides: updatedOverrides } : {})
    });

    setSelectedSong(targetSong);
    if (setActiveSetlistIndex) {
      setActiveSetlistIndex(idx >= 0 ? idx : 0);
    }

    setShowSetlistVersionModal(false);
    setShowLanguageMenu(false);
    showFeedbackToast(`« ${targetSong.title} » remplace désormais ce chant dans la setlist.`);
  }, [currentSetlist, song, canManageSongs, getCurrentIndexInSetlist, updateSetlist, setSelectedSong, setActiveSetlistIndex, showFeedbackToast]);

  const handleAddAfterCurrentSongInSetlist = useCallback(async (targetSong: Song, navigateToIt = true) => {
    if (!currentSetlist || !song) return;
    const idx = getCurrentIndexInSetlist();
    const insertIdx = idx + 1;
    const newSongIds = [...(currentSetlist.songIds || [])];
    newSongIds.splice(insertIdx, 0, targetSong.id);

    await updateSetlist(currentSetlist.id, {
      songIds: newSongIds
    });

    setShowSetlistVersionModal(false);
    setShowLanguageMenu(false);

    if (navigateToIt) {
      setSelectedSong(targetSong);
      if (setActiveSetlistIndex) {
        setActiveSetlistIndex(insertIdx);
      }
    }

    showFeedbackToast(`« ${targetSong.title} » a été ajouté à la suite dans la setlist (position ${insertIdx + 1}/${newSongIds.length}).`);
  }, [currentSetlist, song, getCurrentIndexInSetlist, updateSetlist, setSelectedSong, setActiveSetlistIndex, showFeedbackToast]);

  const handleViewOnlyVersion = useCallback((targetSong: Song) => {
    setSelectedSong(targetSong);
    setShowSetlistVersionModal(false);
    setShowLanguageMenu(false);
    const artistSuffix = targetSong.artist ? ` — ${targetSong.artist}` : '';
    const setlistSuffix = (isInSetlist || isSetlistMode) && currentSetlist ? ' (non ajoutée à la setlist)' : '';
    showFeedbackToast(`Affichage de « ${targetSong.title}${artistSuffix} »${setlistSuffix}.`);
  }, [setSelectedSong, isInSetlist, isSetlistMode, currentSetlist, showFeedbackToast]);

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAnimRef = useRef<number | null>(null);
  const lastScrollTimeRef = useRef<number>(performance.now());
  const scrollPosRef = useRef<number>(0);
  const lastAutoWrittenTopRef = useRef<number | null>(null);
  const isAutoScrollingRef = useRef<boolean>(false);
  const loadedStagePrefsScopeRef = useRef<string>(prefUid || 'guest');
  const [scrollSpeedMultiplier, setScrollSpeedMultiplier] = useState<number>(() => {
    const raw = readScopedStoragePref('melobook_autoscroll_speed', prefUid);
    return raw ? clampScrollSpeed(Number(raw)) : 1;
  });

  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState<boolean>(false);
  const [isDockIdle, setIsDockIdle] = useState<boolean>(false);
  const [isDockFocusedOrHovered, setIsDockFocusedOrHovered] = useState<boolean>(false);
  const [isMetronomeBeatPulse, setIsMetronomeBeatPulse] = useState<boolean>(false);
  const dockRef = useRef<HTMLElement>(null);
  const dockIdleTimerRef = useRef<number | null>(null);
  const dockBeatPulseTimerRef = useRef<number | null>(null);

  const wakeDock = useCallback(() => {
    setIsDockIdle(false);
    if (dockIdleTimerRef.current) {
      window.clearTimeout(dockIdleTimerRef.current);
      dockIdleTimerRef.current = null;
    }
    dockIdleTimerRef.current = window.setTimeout(() => {
      setIsDockIdle(true);
      dockIdleTimerRef.current = null;
    }, DOCK_IDLE_DELAY_MS);
  }, []);

  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const fullscreenControlRef = useRef<{ isFs: boolean; toggle: () => void }>({ isFs: false, toggle: () => {} });
  const handleStageTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      swipeStartRef.current = null;
      lastTapRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="dialog"], [role="menu"], [data-chord-trigger="true"], [data-diagram-strip="true"], [data-edge-swipe-ignore="true"], .overflow-x-auto')) {
      swipeStartRef.current = null;
      lastTapRef.current = null;
      return;
    }
    const touch = e.touches[0];
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  }, []);
  const handleStageTouchEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const now = Date.now();
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = now - start.t;

    if ((hasPrev && onPrev) || (hasNext && onNext)) {
      const dir = resolveHorizontalSwipeDirection(dx, dy, elapsed);
      if (dir === 'next' && hasNext && onNext) {
        lastTapRef.current = null;
        onNext();
        return;
      }
      if (dir === 'prev' && hasPrev && onPrev) {
        lastTapRef.current = null;
        onPrev();
        return;
      }
    }

    // Mobile double-tap toggles fullscreen on empty stage/lyrics canvas
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;
    if (chordModalData.isOpen) {
      lastTapRef.current = null;
      return;
    }
    const isShortTap = Math.abs(dx) <= 12 && Math.abs(dy) <= 12 && elapsed < 260;
    if (!isShortTap) {
      lastTapRef.current = null;
      return;
    }

    const prevTap = lastTapRef.current;
    if (prevTap && now - prevTap.t <= 300 && Math.hypot(touch.clientX - prevTap.x, touch.clientY - prevTap.y) <= 36) {
      lastTapRef.current = null;
      const nextFs = !fullscreenControlRef.current.isFs;
      fullscreenControlRef.current.toggle();
      showFeedbackToast(nextFs ? 'Plein écran activé' : 'Plein écran quitté');
      return;
    }
    lastTapRef.current = { x: touch.clientX, y: touch.clientY, t: now };
  }, [chordModalData.isOpen, hasNext, hasPrev, onNext, onPrev, showFeedbackToast]);
  const handleStageTouchCancel = useCallback(() => {
    swipeStartRef.current = null;
    lastTapRef.current = null;
  }, []);

  const [localShowFloatingAutoScroll, setLocalShowFloatingAutoScroll] = useState<boolean>(false);
  const showFloatingAutoScroll = autoScrollPanelOpen !== undefined ? autoScrollPanelOpen : localShowFloatingAutoScroll;
  const setShowFloatingAutoScroll = useCallback((open: boolean) => {
    if (onAutoScrollPanelChange) {
      onAutoScrollPanelChange(open);
    } else {
      setLocalShowFloatingAutoScroll(open);
    }
  }, [onAutoScrollPanelChange]);

  // Parse ChordPro
  const parsedData = useMemo(() => {
    if (!song) return null;
    return parseChordPro(song.contentChordPro);
  }, [song?.contentChordPro]);

  // Quick Section Jump Bar (persisted per user UID locally)
  const [showSectionJumpBar, setShowSectionJumpBar] = useState<boolean>(() => {
    const saved = readScopedStoragePref('melobook_section_jump_visible', prefUid);
    return saved === null ? true : saved === 'true';
  });
  const toggleSectionJumpBar = useCallback((next?: boolean) => {
    setShowSectionJumpBar((prev) => {
      const resolved = typeof next === 'boolean' ? next : !prev;
      writeScopedStoragePref('melobook_section_jump_visible', prefUid, String(resolved));
      return resolved;
    });
  }, [prefUid]);

  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedStagePrefsScopeRef.current !== scope) {
      loadedStagePrefsScopeRef.current = scope;
      const rawSpeed = readScopedStoragePref('melobook_autoscroll_speed', prefUid);
      setScrollSpeedMultiplier(rawSpeed ? clampScrollSpeed(Number(rawSpeed)) : 1);
      const rawJump = readScopedStoragePref('melobook_section_jump_visible', prefUid);
      setShowSectionJumpBar(rawJump === null ? true : rawJump === 'true');
      return;
    }
    writeScopedStoragePref('melobook_autoscroll_speed', prefUid, String(scrollSpeedMultiplier));
  }, [prefUid, scrollSpeedMultiplier]);
  const sectionJumpBarRef = useRef<HTMLDivElement>(null);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0);
  const [showSectionStructureSheet, setShowSectionStructureSheet] = useState<boolean>(false);
  const [sectionStructureTargetIdx, setSectionStructureTargetIdx] = useState<number | null>(null);

  const resolvedSections = useMemo(
    () =>
      resolveEffectiveSections(
        parsedData?.sections,
        isSetlistMode ? setlistOverride?.sectionStructure ?? undefined : undefined
      ),
    [parsedData?.sections, isSetlistMode, setlistOverride?.sectionStructure]
  );

  const sectionJumpItems = useMemo(
    () =>
      buildSectionJumpItems(
        resolvedSections.map((item) => item.section),
        setlistOverride?.sectionRepeats,
        resolvedSections.map((item) => ({
          entryId: item.entry.id,
          sourceIndex: item.sourceIndex,
          hidden: item.isHidden,
          isDuplicate: item.isDuplicate,
          isRecall: item.isRecall,
        }))
      ),
    [resolvedSections, setlistOverride?.sectionRepeats]
  );

  useEffect(() => {
    setActiveSectionIdx(0);
    setShowSectionStructureSheet(false);
    setSectionStructureTargetIdx(null);
  }, [song?.id]);

  const updateActiveSectionFromScroll = useCallback((scrollTop: number) => {
    const container = containerRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>('[data-primary-section="true"]');
    if (cards.length < 2) return;
    const containerTop = container.getBoundingClientRect().top;
    const tops: number[] = [];
    const indices: number[] = [];
    cards.forEach((card) => {
      tops.push(card.getBoundingClientRect().top - containerTop + scrollTop);
      const rawIdx = Number(card.dataset.sectionIndex);
      indices.push(Number.isFinite(rawIdx) ? rawIdx : indices.length);
    });
    const pos = findActiveSectionIndex(tops, scrollTop, 96);
    const nextIdx = indices[pos] ?? 0;
    setActiveSectionIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  }, []);

  useEffect(() => {
    if (!showSectionJumpBar || sectionJumpItems.length < 2) return;
    const bar = sectionJumpBarRef.current;
    if (!bar) return;
    const chip = bar.querySelector<HTMLElement>(`[data-jump-index="${activeSectionIdx}"]`);
    if (!chip) return;
    const targetLeft = chip.offsetLeft - bar.clientWidth / 2 + chip.clientWidth / 2;
    bar.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeSectionIdx, showSectionJumpBar, sectionJumpItems.length]);

  const handleJumpToSection = useCallback((index: number) => {
    const container = containerRef.current;
    if (!container) return;
    const card = container.querySelector<HTMLElement>(
      `[data-primary-section="true"][data-section-index="${index}"]`
    );
    if (!card) return;
    const containerTop = container.getBoundingClientRect().top;
    const targetTop = Math.max(0, card.getBoundingClientRect().top - containerTop + container.scrollTop - 12);
    scrollPosRef.current = targetTop;
    setActiveSectionIdx(index);
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
    if (!applyingRemoteCueRef.current && localSyncRole === 'leader' && localSyncPeers.length > 0 && song?.id) {
      emitStageCue({
        songId: song.id,
        setlistId: setlistId || selectedSetlist?.id || null,
        sectionIndex: index,
        updatedAt: Date.now()
      });
    }
  }, [emitStageCue, localSyncPeers.length, localSyncRole, selectedSetlist?.id, setlistId, song?.id]);

  // Leader: diffuse le chant courant aux musiciens connectés en local
  useEffect(() => {
    if (localSyncRole !== 'leader' || localSyncPeers.length === 0 || !song?.id || applyingRemoteCueRef.current) return;
    emitStageCue({
      songId: song.id,
      setlistId: setlistId || selectedSetlist?.id || null,
      sectionIndex: activeSectionIdx,
      key: song.key || null,
      updatedAt: Date.now()
    });
  }, [activeSectionIdx, emitStageCue, localSyncPeers.length, localSyncRole, selectedSetlist?.id, setlistId, song?.id, song?.key]);

  // Participants: suivent le Leader (chant, section, scroll) sans boucle d'écho
  useEffect(() => {
    if (localSyncRole === 'leader' || !followLeader) return;
    return subscribeStageCue((cue) => {
      applyingRemoteCueRef.current = true;
      try {
        if (cue.songId && cue.songId !== song?.id) {
          const target = songs.find((s) => s.id === cue.songId);
          if (target) setSelectedSong(target);
        }
        if (typeof cue.sectionIndex === 'number' && cue.sectionIndex !== activeSectionIdx) {
          const container = containerRef.current;
          const card = container?.querySelector<HTMLElement>(
            `[data-primary-section="true"][data-section-index="${cue.sectionIndex}"]`
          );
          if (container && card) {
            const containerTop = container.getBoundingClientRect().top;
            const targetTop = Math.max(0, card.getBoundingClientRect().top - containerTop + container.scrollTop - 12);
            scrollPosRef.current = targetTop;
            setActiveSectionIdx(cue.sectionIndex);
            container.scrollTo({ top: targetTop, behavior: 'smooth' });
          } else {
            setActiveSectionIdx(cue.sectionIndex);
          }
        } else if (typeof cue.scrollRatio === 'number' && containerRef.current && Date.now() - lastRemoteCueScrollAtRef.current > 180) {
          lastRemoteCueScrollAtRef.current = Date.now();
          const container = containerRef.current;
          const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
          const nextTop = Math.round(Math.max(0, Math.min(1, cue.scrollRatio)) * maxScroll);
          container.scrollTo({ top: nextTop, behavior: 'auto' });
        }
      } finally {
        window.setTimeout(() => {
          applyingRemoteCueRef.current = false;
        }, 120);
      }
    });
  }, [activeSectionIdx, followLeader, localSyncRole, setSelectedSong, song?.id, songs, subscribeStageCue]);

  // Versions liées linguistiques
  const linkedVersions = useMemo(() => {
    if (!song) return [];
    return getLinkedSongVersions(song, songs);
  }, [song, songs]);

  // Version traduite active pour le mode bilingue
  const translatedSong = useMemo(() => {
    if (!isBilingualMode) return null;
    if (selectedTranslatedSongId) {
      const found = songs.find(s => s.id === selectedTranslatedSongId);
      if (found) return found;
    }
    if (linkedVersions.length > 0) {
      return linkedVersions[0];
    }
    return null;
  }, [isBilingualMode, selectedTranslatedSongId, songs, linkedVersions]);

  // Alignement automatique par pattern-matching si la structure diffère du chant source
  const alignedTranslationResult = useMemo(() => {
    if (!song || !translatedSong) return null;
    return alignSongAndTranslation(song, translatedSong);
  }, [song, translatedSong]);

  // Données ChordPro de la version traduite (réalignée si structure différente)
  const parsedTranslatedData = useMemo(() => {
    const chordPro = alignedTranslationResult?.alignedChordPro || translatedSong?.contentChordPro;
    if (!chordPro) return null;
    return parseChordPro(chordPro);
  }, [alignedTranslationResult?.alignedChordPro, translatedSong?.contentChordPro]);

  const handleLinkExistingAsTranslation = useCallback(async (targetSongId: string) => {
    if (!song) return;
    try {
      const linked = await linkSongs(song.id, targetSongId);
      if (linked !== false) {
        setSelectedTranslatedSongId(targetSongId);
        setShowAddTranslationModal(false);
        showFeedbackToast('Version traduite liée avec succès !');
      }
    } catch (e) {
      console.error(e);
    }
  }, [song, linkSongs, showFeedbackToast]);

  const handleCreateNewTranslationFromReader = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!song) return;
    setIsCreatingTranslation(true);
    try {
      const title = bilingualNewTitle.trim() || `${song.title} - ${bilingualNewLang}`;
      const newId = await createLanguageVersion(song.id, bilingualNewLang, title);
      setSelectedTranslatedSongId(newId);
      setShowAddTranslationModal(false);
      setBilingualNewTitle('');
      showFeedbackToast(`Version ${bilingualNewLang} créée et affichée à droite !`);
    } catch (e) {
      console.error(e);
    } finally {
      setIsCreatingTranslation(false);
    }
  }, [song, bilingualNewTitle, bilingualNewLang, createLanguageVersion, showFeedbackToast]);

  const availableSongsToLinkBilingual = useMemo(() => {
    if (!song) return [];
    const linkedIds = new Set([song.id, ...linkedVersions.map(v => v.id)]);
    const filtered = songs.filter(s => !linkedIds.has(s.id));
    if (!bilingualSearchQuery.trim()) return filtered.slice(0, 10);
    return filtered.filter(s =>
      includesIgnoreAccents(s.title, bilingualSearchQuery) ||
      includesIgnoreAccents(s.artist, bilingualSearchQuery) ||
      includesIgnoreAccents(s.language, bilingualSearchQuery)
    ).slice(0, 15);
  }, [song, linkedVersions, songs, bilingualSearchQuery]);

  // Base parameters
  const catalogBaseKey = (parsedData?.hasExplicitKey && parsedData.key) || song?.key || parsedData?.key || 'C';
  const isSongOriginallyMinor = useMemo(() => {
    const raw = (song?.key || catalogBaseKey || 'C').trim();
    return raw.endsWith('m') || raw.toLowerCase().includes('min');
  }, [song?.key, catalogBaseKey]);
  const capoStorageKey = getPersonalSongStorageKey(
    song?.id || '',
    isSetlistMode && currentSetlist ? currentSetlist.id : null
  );

  const defaultBaseKey = (isSetlistMode && setlistOverride?.key) ? setlistOverride.key : catalogBaseKey;
  const personalKey = capoStorageKey ? personalKeys[capoStorageKey] : undefined;
  const hasPersonalKey = Boolean(personalKey && personalKey !== defaultBaseKey);
  const effectiveBaseKey = personalKey || defaultBaseKey;
  const [sessionTempo, setSessionTempo] = useState<number | null>(null);
  const [sessionTimeSignature, setSessionTimeSignature] = useState<string | null>(null);
  const [isSavingTempoSession, setIsSavingTempoSession] = useState(false);
  const [currentMetronomeBeat, setCurrentMetronomeBeat] = useState<number | null>(null);
  const baseTempo: number | null = setlistOverride?.bpm || setlistOverride?.tempo || song?.bpm || song?.tempo || parsedData?.tempo || null;
  const baseTimeSignature: string = (song?.timeSignature || parsedData?.timeSignature || '4/4').trim() || '4/4';
  const effectiveTempo: number | null = sessionTempo ?? baseTempo;
  const effectiveTimeSignature: string = sessionTimeSignature ?? baseTimeSignature;
  const isTempoSessionDirty =
    (sessionTempo !== null && sessionTempo !== baseTempo) ||
    (sessionTimeSignature !== null && sessionTimeSignature !== baseTimeSignature);

  useEffect(() => {
    setSessionTempo(null);
    setSessionTimeSignature(null);
    setCurrentMetronomeBeat(null);
  }, [song?.id]);
  const durationInfo = useMemo(
    () => resolveSongDurationInfo(song, setlistOverride?.duration),
    [song, setlistOverride?.duration]
  );
  const effectiveDuration = durationInfo.duration;
  const isDefaultDuration = durationInfo.isDefault;
  const effectiveCcli = (song?.ccli || parsedData?.ccli || '').trim();
  const effectiveCopyright = (song?.copyright || parsedData?.copyright || '').trim();
  const effectiveYoutubeUrl = (song?.youtubeUrl || parsedData?.youtubeUrl || '').trim();
  const hasYoutubeEmbed = Boolean(getYouTubeEmbedUrl(effectiveYoutubeUrl));
  const effectiveAudioUrl = (song?.audioUrl || parsedData?.audioUrl || '').trim();
  const effectiveSpotifyUrl = (song?.spotifyUrl || parsedData?.spotifyUrl || (setlistOverride as any)?.spotifyUrl || '').trim();
  const hasSpotifyEmbed = Boolean(getSpotifyEmbedUrl(effectiveSpotifyUrl));
  const hasAudioLink = Boolean(effectiveAudioUrl || effectiveYoutubeUrl || hasSpotifyEmbed);

  // Durée du chant en secondes pour le calcul du défilement automatique
  const songDurationSeconds = useMemo(() => {
    return durationInfo.seconds || DEFAULT_SONG_DURATION_SECONDS;
  }, [durationInfo.seconds]);

  useEffect(() => {
    const hasReal = !durationInfo.isDefault && durationInfo.seconds > 0;
    hasRealDurationRef.current = hasReal;
    songDurationSecondsRef.current = songDurationSeconds;
    scrollSpeedRef.current = scrollSpeedMultiplier;
    const nextLabel = hasReal
      ? formatRemainingScrollTime(songDurationSeconds, scrollSpeedMultiplier, scrollRatioRef.current)
      : '—';
    setRemainingTimeLabel(prev => (prev === nextLabel ? prev : nextLabel));
  }, [durationInfo.isDefault, durationInfo.seconds, songDurationSeconds, scrollSpeedMultiplier]);

  useEffect(() => {
    if (isSpeedMenuOpen || isDockFocusedOrHovered) {
      setIsDockIdle(false);
      if (dockIdleTimerRef.current) {
        window.clearTimeout(dockIdleTimerRef.current);
        dockIdleTimerRef.current = null;
      }
      return;
    }
    wakeDock();
    return () => {
      if (dockIdleTimerRef.current) {
        window.clearTimeout(dockIdleTimerRef.current);
        dockIdleTimerRef.current = null;
      }
    };
  }, [isSpeedMenuOpen, isDockFocusedOrHovered, wakeDock]);

  useEffect(() => {
    const handlePointerWake = () => {
      if (!isSpeedMenuOpen && !isDockFocusedOrHovered) {
        wakeDock();
      }
    };
    window.addEventListener('pointerdown', handlePointerWake, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerWake);
    };
  }, [isSpeedMenuOpen, isDockFocusedOrHovered, wakeDock]);

  useEffect(() => {
    if (!isSpeedMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsSpeedMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsSpeedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [isSpeedMenuOpen]);

  const handleToggleAutoScroll = useCallback(() => {
    const nextState = !stageSettings.isAutoScrolling;
    if (nextState) {
      setShowFloatingAutoScroll(true);
      if (containerRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
        // Si on est déjà tout en bas (à moins de 10px de la fin), on repart du début du chant
        if (scrollTop + clientHeight >= scrollHeight - 10) {
          containerRef.current.scrollTop = 0;
          scrollPosRef.current = 0;
        } else {
          scrollPosRef.current = scrollTop;
        }
      }
    }
    updateStageSettings({ isAutoScrolling: nextState });
  }, [stageSettings.isAutoScrolling, updateStageSettings, setShowFloatingAutoScroll]);
  const effectiveNotes = setlistOverride?.notes !== undefined ? setlistOverride.notes : (song?.notes || '');
  const effectiveCapo = (capoStorageKey && personalCapos[capoStorageKey] !== undefined)
    ? personalCapos[capoStorageKey]
    : 0;

  const hasModulations = Boolean(
    (capoStorageKey && personalCapos[capoStorageKey] && personalCapos[capoStorageKey] > 0) ||
    (capoStorageKey && personalKeys[capoStorageKey] !== undefined)
  );

  const handleResetModulations = useCallback(async () => {
    if (!capoStorageKey) return;
    if (personalCapos[capoStorageKey] > 0) {
      await setPersonalCapo(capoStorageKey, 0);
    }
    if (personalKeys[capoStorageKey] !== undefined) {
      await setPersonalKey(capoStorageKey, null);
    }
    showFeedbackToast('Modulations personnelles réinitialisées');
  }, [capoStorageKey, personalCapos, personalKeys, setPersonalCapo, setPersonalKey, showFeedbackToast]);

  // Semitone difference for song base key
  const baseKeySemitones = useMemo(() => {
    return getSemitoneDifference(catalogBaseKey, effectiveBaseKey);
  }, [catalogBaseKey, effectiveBaseKey]);

  // Visual chords shift down by effectiveCapo semitones while the song keeps its real sounding key
  const visualChordTransposeSemitones = ((baseKeySemitones - effectiveCapo) % 12 + 12) % 12;

  // Extract all unique chords in the current song (as written / fingered, always as note names for ChordModal)
  const allSongChords = useMemo(() => {
    if (!parsedData) return [];
    const diagramNotation: NotationSystem = stageSettings.notation === 'latin' ? 'latin' : 'standard';
    const set = new Set<string>();
    parsedData.sections.forEach(sec => {
      if (sec.hidden) return;
      const secOffset = visualChordTransposeSemitones + (sec.transposeOffset || 0);
      sec.lines.forEach(l => {
        if (l.type === 'grid_row' && l.gridBars) {
          if (l.isStrumRow) return;
          l.gridBars.forEach(bar => {
            bar.beats.forEach(beat => {
              if (isChordGridToken(beat) && !parseStrumToken(beat, false)) {
                const chordStr = transposeChord(beat, secOffset, diagramNotation);
                if (chordStr && chordStr.trim()) {
                  set.add(chordStr.trim());
                }
              }
            });
          });
          return;
        }
        l.items.forEach(item => {
          if (item.chord) {
            const chordStr = transposeChord(item.chord, secOffset, diagramNotation);
            if (chordStr && chordStr.trim()) {
              set.add(chordStr.trim());
            }
          }
        });
      });
    });
    return Array.from(set);
  }, [parsedData, visualChordTransposeSemitones, stageSettings.notation]);

  // Local inline duration, tempo, key & notes state
  const [inlineDurationValue, setInlineDurationValue] = useState<string>('');
  const [inlineTempoValue, setInlineTempoValue] = useState<string>('');
  const [showKeyMenu, setShowKeyMenu] = useState(false);
  const isSetlistDirector = Boolean(
    !isGuest &&
    isSetlistMode &&
    currentSetlist &&
    currentUser?.uid &&
    currentSetlist.directorUid === currentUser.uid
  );
  const canManageSetlistKeys = Boolean(isSetlistMode && currentSetlist && (canManageSetlists || isSetlistDirector));
  const canEditSharedKey = Boolean(song && (isSetlistMode ? canManageSetlistKeys : canManageSongs));
  const [keyEditScope, setKeyEditScope] = useState<'personal' | 'shared'>(() =>
    canManageSetlistKeys ? 'shared' : 'personal'
  );
  useEffect(() => {
    setKeyEditScope((canManageSetlistKeys && !isGuest) ? 'shared' : 'personal');
  }, [canManageSetlistKeys, isGuest, song?.id]);
  const [showCapoMenu, setShowCapoMenu] = useState(false);
  const [showTempoMenu, setShowTempoMenu] = useState(false);
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const [isAudioPlayerMinimized, setIsAudioPlayerMinimized] = useState(false);
  const [activeAudioSource, setActiveAudioSource] = useState<'youtube' | 'spotify' | 'audio'>('youtube');
  const [showSpotifyConfig, setShowSpotifyConfig] = useState(false);
  const [spotifyInputUrl, setSpotifyInputUrl] = useState('');
  const [isSavingSpotify, setIsSavingSpotify] = useState(false);
  const [showYoutubeConfig, setShowYoutubeConfig] = useState(false);
  const [youtubeInputUrl, setYoutubeInputUrl] = useState('');
  const [isSavingYoutube, setIsSavingYoutube] = useState(false);
  const [youtubeConfigError, setYoutubeConfigError] = useState<string | null>(null);

  // État du métronome, de la vibration et du flash visuel au battement
  const [isMetronomePlaying, setIsMetronomePlaying] = useState<boolean>(() => metronome.getIsPlaying());
  const [tempoMenuAnchor, setTempoMenuAnchor] = useState<'header' | 'dock'>('header');
  const [enableBeatVibration, setEnableBeatVibration] = useState<boolean>(() => {
    return readScopedStoragePref('songbook_metronome_vibrate', prefUid) === 'true';
  });
  const enableBeatVibrationRef = useRef<boolean>(enableBeatVibration);
  const loadedVibratePrefsScopeRef = useRef<string>(prefUid || 'guest');
  const vibrationBlockedNotifiedRef = useRef<boolean>(false);

  const [enableBeatFlash, setEnableBeatFlash] = useState<boolean>(() => {
    return readScopedStoragePref('songbook_metronome_flash', prefUid) === 'true';
  });
  const enableBeatFlashRef = useRef<boolean>(enableBeatFlash);
  const loadedFlashPrefsScopeRef = useRef<string>(prefUid || 'guest');
  const [beatFlashState, setBeatFlashState] = useState<{ active: boolean; isAccent: boolean }>({ active: false, isAccent: false });
  const beatFlashTimerRef = useRef<number | null>(null);

  // Édition directe du tempo dans le popover "Réglage du tempo"
  const [isEditingTempoPopover, setIsEditingTempoPopover] = useState(false);
  const [tempoInputValue, setTempoInputValue] = useState(effectiveTempo ? String(effectiveTempo) : '');
  const tempoInputRef = useRef<HTMLInputElement>(null);

  // État du module Pad (replier / déplier - plié par défaut)
  const [isPadCollapsed, setIsPadCollapsed] = useState<boolean>(() => {
    const saved = readScopedStoragePref('melobook_pad_collapsed_v2', prefUid);
    return saved !== null ? saved === 'true' : true;
  });
  const [isPadPlaying, setIsPadPlaying] = useState<boolean>(() => padAudio.getIsRunning());
  const [activePadSemitone, setActivePadSemitone] = useState<number>(() => padAudio.getCurrentSemitone());

  useEffect(() => {
    return padAudio.subscribe(() => {
      setIsPadPlaying(padAudio.getIsRunning());
      setActivePadSemitone(padAudio.getCurrentSemitone());
    });
  }, []);

  const togglePadCollapse = () => {
    setIsPadCollapsed(prev => {
      const next = !prev;
      writeScopedStoragePref('melobook_pad_collapsed_v2', prefUid, String(next));
      return next;
    });
  };

  const handleSaveSpotifyUrl = async (urlToSave?: string) => {
    const clean = (urlToSave !== undefined ? urlToSave : spotifyInputUrl).trim();
    if (!song) return;
    if (clean && !getSpotifyEmbedUrl(clean)) {
      showFeedbackToast('Lien Spotify invalide');
      return;
    }
    if (!canManageSongs) {
      showFeedbackToast("Droits d'édition requis pour enregistrer le lien");
      return;
    }
    setIsSavingSpotify(true);
    try {
      const ok = await updateSong(song.id, { spotifyUrl: clean });
      if (!ok) {
        showFeedbackToast('Impossible de sauvegarder le lien Spotify.');
        return;
      }
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, spotifyUrl: clean });
      }
      setShowSpotifyConfig(false);
      if (clean) {
        setActiveAudioSource('spotify');
        setShowSettingsDrawer(false);
        setShowAudioPlayer(true);
        setIsAudioPlayerMinimized(false);
      }
      showFeedbackToast(clean ? 'Lien Spotify enregistré !' : 'Lien Spotify retiré');
    } catch (err) {
      console.error('Failed to save Spotify url:', err);
      showFeedbackToast('Erreur lors de la sauvegarde');
    } finally {
      setIsSavingSpotify(false);
    }
  };

  const handleSaveYoutubeUrl = async (urlToSave?: string) => {
    const raw = (urlToSave !== undefined ? urlToSave : youtubeInputUrl).trim();
    const clean = raw ? normalizeYouTubeUrl(raw) : '';
    if (!song) return;
    if (clean && !getYouTubeEmbedUrl(clean)) {
      setYoutubeConfigError('Lien YouTube invalide (ex: youtube.com/watch?v=..., youtu.be/..., /shorts/ ou /live/).');
      return;
    }
    if (!canManageSongs) {
      setYoutubeConfigError("Droits d'édition requis pour enregistrer le lien.");
      return;
    }
    setYoutubeConfigError(null);
    setIsSavingYoutube(true);
    try {
      const updates: Partial<Song> = { youtubeUrl: clean };
      if (song.contentChordPro) {
        const syncedChordPro = syncYoutubeDirectiveInChordPro(song.contentChordPro, clean);
        if (syncedChordPro !== song.contentChordPro) {
          updates.contentChordPro = syncedChordPro;
        }
      }
      const previousYoutube = (song.youtubeUrl || '').trim();
      const shouldAutoUpdateDuration = song.durationMode !== 'custom' || !song.duration || song.duration === '03:30' || clean !== previousYoutube;
      if (clean && shouldAutoUpdateDuration) {
        const ytDur = await fetchYouTubeDuration(clean);
        if (ytDur?.formatted) {
          updates.duration = ytDur.formatted;
          updates.durationMode = 'auto';
        }
      } else if (!clean && song.durationMode === 'auto') {
        updates.duration = '';
      }
      const ok = await updateSong(song.id, updates);
      if (!ok) {
        setYoutubeConfigError("Impossible d'enregistrer le lien YouTube. Vérifiez votre connexion ou vos droits.");
        return;
      }
      setYoutubeInputUrl(clean);
      setShowYoutubeConfig(false);
      if (clean) {
        setActiveAudioSource('youtube');
        setShowSettingsDrawer(false);
        setShowAudioPlayer(true);
        setIsAudioPlayerMinimized(false);
      }
      showFeedbackToast(clean ? 'Lien YouTube enregistré !' : 'Lien YouTube retiré');
    } catch (err) {
      console.error('Failed to save YouTube url:', err);
      setYoutubeConfigError("Impossible d'enregistrer le lien YouTube. Vérifiez votre connexion ou vos droits.");
    } finally {
      setIsSavingYoutube(false);
    }
  };

  // Refs for toolbar buttons to calculate viewport-safe placement
  const keyButtonRef = useRef<HTMLButtonElement>(null);
  const capoButtonRef = useRef<HTMLButtonElement>(null);
  const tempoButtonRef = useRef<HTMLButtonElement>(null);
  const zoomButtonRef = useRef<HTMLButtonElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);

  const calculatePopoverPos = (btn: HTMLButtonElement | null, customWidth = 288) => {
    if (!btn) return { right: 0, width: customWidth };
    const rect = btn.getBoundingClientRect();
    const popoverWidth = Math.min(customWidth, window.innerWidth - 24);
    
    // Desired viewport position: centered under button
    let desiredLeft = rect.left + (rect.width / 2) - (popoverWidth / 2);
    // Clamp to viewport edges with 12px margin
    if (desiredLeft < 12) desiredLeft = 12;
    if (desiredLeft + popoverWidth > window.innerWidth - 12) {
      desiredLeft = window.innerWidth - 12 - popoverWidth;
    }
    
    // Relative to the button's relative parent container
    const relativeLeft = desiredLeft - rect.left;
    return {
      left: `${relativeLeft}px`,
      width: `${popoverWidth}px`,
    };
  };

  const [tempoPopoverStyle, setTempoPopoverStyle] = useState<React.CSSProperties>({ right: 0 });
  const [capoPopoverStyle, setCapoPopoverStyle] = useState<React.CSSProperties>({ left: 0 });
  const [keyPopoverStyle, setKeyPopoverStyle] = useState<React.CSSProperties>({ left: 0 });
  const [zoomPopoverStyle, setZoomPopoverStyle] = useState<React.CSSProperties>({ left: 0 });
  const [settingsPopoverStyle, setSettingsPopoverStyle] = useState<React.CSSProperties>({ right: 0 });

  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState<boolean>(() => {
    return readScopedStoragePref('melobook_header_collapsed', prefUid) === 'true';
  });

  const toggleHeaderCollapsed = () => {
    setIsHeaderCollapsed(prev => {
      const next = !prev;
      writeScopedStoragePref('melobook_header_collapsed', prefUid, String(next));
      return next;
    });
  };

  const loadedPanelPrefsScopeRef = useRef<string>(prefUid || 'guest');
  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedPanelPrefsScopeRef.current === scope) return;
    loadedPanelPrefsScopeRef.current = scope;
    const savedPad = readScopedStoragePref('melobook_pad_collapsed_v2', prefUid);
    setIsPadCollapsed(savedPad !== null ? savedPad === 'true' : true);
    setIsHeaderCollapsed(readScopedStoragePref('melobook_header_collapsed', prefUid) === 'true');
  }, [prefUid]);

  useEffect(() => {
    if (!showTempoMenu) {
      setTempoMenuAnchor('header');
      return;
    }
    if (tempoMenuAnchor === 'dock') return;
    const update = () => setTempoPopoverStyle(calculatePopoverPos(tempoButtonRef.current));
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [showTempoMenu, isHeaderCollapsed, tempoMenuAnchor]);

  useEffect(() => {
    if (showCapoMenu) {
      const update = () => setCapoPopoverStyle(calculatePopoverPos(capoButtonRef.current));
      update();
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, true);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update, true);
      };
    }
  }, [showCapoMenu, isHeaderCollapsed]);

  useEffect(() => {
    if (showKeyMenu) {
      const update = () => setKeyPopoverStyle(calculatePopoverPos(keyButtonRef.current, 325));
      update();
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, true);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update, true);
      };
    }
  }, [showKeyMenu, isHeaderCollapsed]);

  useEffect(() => {
    if (showZoomMenu) {
      const update = () => setZoomPopoverStyle(calculatePopoverPos(zoomButtonRef.current));
      update();
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, true);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update, true);
      };
    }
  }, [showZoomMenu, isHeaderCollapsed]);

  const zoomPercentage = Math.round(((displaySettings.typography?.lyricsSize || 18) / 18) * 100);

  const handleSetZoomPercentage = (newPct: number) => {
    const clampedPct = Math.max(60, Math.min(180, Math.round(newPct / 10) * 10));
    const factor = clampedPct / 100;

    // Scale all typography elements proportionally
    const newLyricsSize = Math.max(11, Math.min(42, Math.round(18 * factor)));
    const newChordSize = Math.max(10, Math.min(38, Math.round(16 * factor)));
    const newHeaderSize = Math.max(9, Math.min(26, Math.round(12 * factor)));

    updateDisplaySettings({
      typography: {
        lyricsSize: newLyricsSize,
        chordSize: newChordSize,
        headerSize: newHeaderSize,
      }
    }, true);
  };

  const handleResetZoom = () => {
    updateDisplaySettings({
      typography: {
        lyricsSize: 18,
        chordSize: 16,
        headerSize: 12,
      }
    }, true);
  };

  useEffect(() => {
    setInlineDurationValue(effectiveDuration);
  }, [effectiveDuration]);

  useEffect(() => {
    setInlineTempoValue(effectiveTempo ? String(effectiveTempo) : '');
  }, [effectiveTempo]);

  const handleCommitTempo = async () => {
    const parsed = parseInt(inlineTempoValue, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.max(30, Math.min(260, parsed));
      setInlineTempoValue(String(clamped));
      await handleUpdateTempo(clamped);
    } else {
      setInlineTempoValue(effectiveTempo ? String(effectiveTempo) : '');
    }
  };

  const handleSetDurationCustom = async (newDuration: string) => {
    if (!song) return;
    const raw = newDuration.trim();
    const formatted = raw ? formatDurationToMMSS(raw) : '';
    setInlineDurationValue(formatted);
    if (isSetlistMode && currentSetlist) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { duration: formatted });
    } else {
      await updateSong(song.id, { duration: formatted, durationMode: formatted ? 'custom' : 'auto' });
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, duration: formatted, durationMode: formatted ? 'custom' : 'auto' });
      }
    }
  };

  const handleAdjustDurationSeconds = async (deltaSeconds: number) => {
    const currentSec = parseDurationToSeconds(inlineDurationValue || effectiveDuration);
    const newSec = Math.max(30, currentSec + deltaSeconds);
    const formatted = formatDurationToMMSS(newSec);
    await handleSetDurationCustom(formatted);
  };

  const handleEstimateAutoDuration = async () => {
    if (!parsedData || !song) return;
    const ytDur = effectiveYoutubeUrl ? await fetchYouTubeDuration(effectiveYoutubeUrl) : null;
    const nextDuration = ytDur?.formatted || '';
    setInlineDurationValue(nextDuration);
    if (isSetlistMode && currentSetlist) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { duration: nextDuration });
    } else {
      await updateSong(song.id, { duration: nextDuration, durationMode: 'auto' });
    }
  };

  // Key & Capo Handlers
  const handleSetBaseKey = async (targetKey: string, scopeOverride?: 'personal' | 'shared') => {
    if (!song) return;
    const targetScope: 'personal' | 'shared' = canEditSharedKey
      ? (scopeOverride || keyEditScope)
      : 'personal';

    if (targetScope === 'personal') {
      if (!capoStorageKey) return;
      if (targetKey === defaultBaseKey) {
        await setPersonalKey(capoStorageKey, null);
        showFeedbackToast(`Tonalité rétablie sur ${defaultBaseKeyDisplay}`);
      } else {
        await setPersonalKey(capoStorageKey, targetKey);
        showFeedbackToast(
          isGuest
            ? `Tonalité personnelle : ${targetKey} (cet appareil)`
            : `Tonalité personnelle : ${targetKey} (votre compte)`
        );
      }
      return;
    }

    if (isSetlistMode && currentSetlist && (canManageSetlists || isSetlistDirector)) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { key: targetKey });
      showFeedbackToast(`Tonalité de la setlist définie sur ${targetKey} pour tous (capo réinitialisé)`);
    } else if (canManageSongs && !isSetlistMode) {
      const currentBaseKey = (parsedData?.hasExplicitKey && parsedData.key)
        ? parsedData.key
        : (song.key || parsedData?.key || 'C');

      const semitones = getSemitoneDifference(currentBaseKey, targetKey);
      const updatedContent = transposeChordProText(song.contentChordPro, semitones, 'standard', targetKey);

      await updateSong(song.id, { key: targetKey, contentChordPro: updatedContent });
      if (capoStorageKey && personalKeys[capoStorageKey] !== undefined) {
        await setPersonalKey(capoStorageKey, null);
      }
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, key: targetKey, contentChordPro: updatedContent });
      }
      showFeedbackToast(`Tonalité enregistrée dans le répertoire : ${targetKey}`);
    }
  };

  const handleSetCapo = async (fret: number) => {
    if (!song || !capoStorageKey) return;
    await setPersonalCapo(capoStorageKey, fret);
    showFeedbackToast(
      fret > 0
        ? (isGuest ? `Capo ${fret} appliqué (cet appareil)` : `Capo ${fret} enregistré (votre compte)`)
        : 'Capo retiré (0)'
    );
    setShowCapoMenu(false);
  };

  // Section Repeat Permissions & Handlers

  const canEditSectionRepeats = Boolean(
    song && (isSetlistMode && currentSetlist ? canManageSetlists : canManageSongs)
  );

  const handleUpdateSectionRepeat = useCallback(async (sectionIdx: number, newRepeat: number) => {
    if (!song || !canEditSectionRepeats) return;
    const clampedRepeat = clampSectionRepeat(newRepeat);
    const catalogRepeat = parsedData?.sections?.[sectionIdx]?.repeat || 1;

    if (isSetlistMode && currentSetlist) {
      const updatedRepeats = computeUpdatedSectionRepeatsOverride(
        setlistOverride?.sectionRepeats,
        sectionIdx,
        catalogRepeat,
        clampedRepeat
      );
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionRepeats: updatedRepeats });
    } else {
      const updatedContent = updateSectionRepeatInChordPro(song.contentChordPro, sectionIdx, clampedRepeat);
      await updateSong(song.id, { contentChordPro: updatedContent });
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, contentChordPro: updatedContent });
      }
    }
  }, [song, canEditSectionRepeats, parsedData?.sections, isSetlistMode, currentSetlist, setlistOverride?.sectionRepeats, updateSetlistSongOverride, updateSong, selectedSong, setSelectedSong]);

  const canEditSectionStructure = Boolean(
    song && (isSetlistMode && currentSetlist ? canManageSetlists : canManageSongs)
  );

  const buildSongMetadataForSerialize = useCallback(() => {
    if (!song) return undefined;
    return {
      title: song.title,
      artist: song.artist,
      album: song.album,
      key: song.key,
      tempo: song.tempo,
      bpm: song.bpm,
      timeSignature: song.timeSignature,
      duration: song.duration,
      capo: song.capo,
      ccli: song.ccli,
      copyright: song.copyright,
      youtubeUrl: song.youtubeUrl,
      audioUrl: song.audioUrl,
      spotifyUrl: song.spotifyUrl,
    };
  }, [song]);

  const persistMasterChordPro = useCallback(async (updatedContent: string, toastMessage: string) => {
    if (!song) return;
    await updateSong(song.id, { contentChordPro: updatedContent });
    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, contentChordPro: updatedContent });
    }
    showFeedbackToast(toastMessage);
  }, [song, updateSong, selectedSong, setSelectedSong, showFeedbackToast]);

  const handleRecallSection = useCallback(async (targetEffectiveIdx: number, placement: 'after' | 'end') => {
    if (!song || !canEditSectionStructure) return;
    const rawCount = parsedData?.sections?.length || 0;
    const resolvedTarget = resolvedSections[targetEffectiveIdx];
    if (!resolvedTarget) return;

    if (isSetlistMode && currentSetlist) {
      const result = insertRecallSectionEntry(
        rawCount,
        setlistOverride?.sectionStructure ?? undefined,
        resolvedTarget.sourceIndex,
        placement,
        targetEffectiveIdx
      );
      if (result.capped) {
        showFeedbackToast('Limite de sections atteinte pour cette setlist');
        return;
      }
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: result.entries });
      setSectionStructureTargetIdx(null);
      showFeedbackToast(placement === 'after' ? 'Rappel ajouté dans la setlist' : 'Rappel ajouté en fin de chant');
      return;
    }

    const visualSections = chordProToVisualSections(song.contentChordPro);
    const srcIdx = resolvedTarget.sourceIndex;
    if (!visualSections[srcIdx]) return;
    const { updatedSource, linkedSection } = createLinkedSectionOccurrence(visualSections[srcIdx]);
    const nextSections = [...visualSections];
    nextSections[srcIdx] = updatedSource;
    const insertAt = placement === 'after' ? Math.min(nextSections.length, srcIdx + 1) : nextSections.length;
    nextSections.splice(insertAt, 0, linkedSection);
    const updatedContent = visualSectionsToChordPro(nextSections, buildSongMetadataForSerialize());
    setSectionStructureTargetIdx(null);
    await persistMasterChordPro(updatedContent, placement === 'after' ? 'Rappel ajouté au chant' : 'Rappel ajouté en fin de chant');
  }, [song, canEditSectionStructure, parsedData?.sections?.length, resolvedSections, isSetlistMode, currentSetlist, setlistOverride?.sectionStructure, updateSetlistSongOverride, buildSongMetadataForSerialize, persistMasterChordPro, showFeedbackToast]);

  const handleDuplicateSection = useCallback(async (targetEffectiveIdx: number) => {
    if (!song || !canEditSectionStructure) return;
    const rawCount = parsedData?.sections?.length || 0;
    const resolvedTarget = resolvedSections[targetEffectiveIdx];
    if (!resolvedTarget) return;

    if (isSetlistMode && currentSetlist) {
      const result = duplicateSectionEntry(
        rawCount,
        setlistOverride?.sectionStructure ?? undefined,
        targetEffectiveIdx
      );
      if (result.capped) {
        showFeedbackToast('Limite de sections atteinte pour cette setlist');
        return;
      }
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: result.entries });
      setSectionStructureTargetIdx(null);
      showFeedbackToast('Section dupliquée dans la setlist');
      return;
    }

    const visualSections = chordProToVisualSections(song.contentChordPro);
    const srcIdx = resolvedTarget.sourceIndex;
    if (!visualSections[srcIdx]) return;
    const cloned = cloneVisualSection(visualSections[srcIdx]);
    const nextSections = [...visualSections];
    nextSections.splice(srcIdx + 1, 0, cloned);
    const updatedContent = visualSectionsToChordPro(nextSections, buildSongMetadataForSerialize());
    setSectionStructureTargetIdx(null);
    await persistMasterChordPro(updatedContent, 'Section dupliquée');
  }, [song, canEditSectionStructure, parsedData?.sections?.length, resolvedSections, isSetlistMode, currentSetlist, setlistOverride?.sectionStructure, updateSetlistSongOverride, buildSongMetadataForSerialize, persistMasterChordPro, showFeedbackToast]);

  const handleToggleHideSection = useCallback(async (targetEffectiveIdx: number) => {
    if (!song || !canEditSectionStructure) return;
    const rawCount = parsedData?.sections?.length || 0;
    const resolvedTarget = resolvedSections[targetEffectiveIdx];
    if (!resolvedTarget) return;

    if (isSetlistMode && currentSetlist) {
      const baseHidden = Boolean(parsedData?.sections?.[resolvedTarget.sourceIndex]?.hidden);
      const result = toggleHideSectionEntry(
        rawCount,
        setlistOverride?.sectionStructure ?? undefined,
        targetEffectiveIdx,
        baseHidden
      );
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: result.entries });
      showFeedbackToast(result.isHidden ? 'Section masquée dans la setlist' : 'Section réaffichée');
      return;
    }

    const visualSections = chordProToVisualSections(song.contentChordPro);
    const srcIdx = resolvedTarget.sourceIndex;
    if (!visualSections[srcIdx]) return;
    const nextHidden = !visualSections[srcIdx].hidden;
    const nextSections = [...visualSections];
    nextSections[srcIdx] = {
      ...visualSections[srcIdx],
      ...(nextHidden ? { hidden: true } : { hidden: undefined }),
    };
    const updatedContent = visualSectionsToChordPro(nextSections, buildSongMetadataForSerialize());
    await persistMasterChordPro(updatedContent, nextHidden ? 'Section masquée' : 'Section réaffichée');
  }, [song, canEditSectionStructure, parsedData?.sections, resolvedSections, isSetlistMode, currentSetlist, setlistOverride?.sectionStructure, updateSetlistSongOverride, buildSongMetadataForSerialize, persistMasterChordPro, showFeedbackToast]);

  const handleDeleteSection = useCallback(async (targetEffectiveIdx: number) => {
    if (!song || !canEditSectionStructure) return;
    const rawCount = parsedData?.sections?.length || 0;
    const resolvedTarget = resolvedSections[targetEffectiveIdx];
    if (!resolvedTarget) return;

    if (isSetlistMode && currentSetlist) {
      const entries = removeSectionEntry(
        rawCount,
        setlistOverride?.sectionStructure ?? undefined,
        targetEffectiveIdx
      );
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: entries });
      setSectionStructureTargetIdx(null);
      showFeedbackToast('Section retirée de la setlist');
      return;
    }

    const visualSections = chordProToVisualSections(song.contentChordPro);
    const srcIdx = resolvedTarget.sourceIndex;
    if (!visualSections[srcIdx]) return;
    const remaining = cleanupOrphanLinkGroups(visualSections.filter((_, i) => i !== srcIdx));
    const updatedContent = visualSectionsToChordPro(remaining, buildSongMetadataForSerialize());
    setSectionStructureTargetIdx(null);
    await persistMasterChordPro(updatedContent, 'Section supprimée du chant');
  }, [song, canEditSectionStructure, parsedData?.sections?.length, resolvedSections, isSetlistMode, currentSetlist, setlistOverride?.sectionStructure, updateSetlistSongOverride, buildSongMetadataForSerialize, persistMasterChordPro, showFeedbackToast]);

  const handleRevealAllSections = useCallback(async () => {
    if (!song || !canEditSectionStructure) return;
    if (isSetlistMode && currentSetlist) {
      const entries = revealAllSectionEntries(
        parsedData?.sections?.length || 0,
        setlistOverride?.sectionStructure ?? undefined
      );
      await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: entries });
      showFeedbackToast('Toutes les sections sont réaffichées');
      return;
    }

    const visualSections = chordProToVisualSections(song.contentChordPro).map((sec) => ({
      ...sec,
      hidden: undefined,
    }));
    const updatedContent = visualSectionsToChordPro(visualSections, buildSongMetadataForSerialize());
    await persistMasterChordPro(updatedContent, 'Toutes les sections sont réaffichées');
  }, [song, canEditSectionStructure, isSetlistMode, currentSetlist, parsedData?.sections?.length, setlistOverride?.sectionStructure, updateSetlistSongOverride, buildSongMetadataForSerialize, persistMasterChordPro, showFeedbackToast]);

  const handleResetSectionStructure = useCallback(async () => {
    if (!song || !isSetlistMode || !currentSetlist || !canManageSetlists) return;
    await updateSetlistSongOverride(currentSetlist.id, song.id, { sectionStructure: null });
    setSectionStructureTargetIdx(null);
    showFeedbackToast('Structure d\'origine restaurée');
  }, [song, isSetlistMode, currentSetlist, canManageSetlists, updateSetlistSongOverride, showFeedbackToast]);

  // Section Vocals Handler
  const handleUpdateSectionVocals = useCallback(async (sectionIdx: number, newVocals: string[]) => {
    if (!song || !canManageSongs) return;
    const updatedContent = updateSectionMetaInChordPro(song.contentChordPro, sectionIdx, { newVocals });
    await updateSong(song.id, { contentChordPro: updatedContent });
    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, contentChordPro: updatedContent });
    }
  }, [song, canManageSongs, updateSong, selectedSong, setSelectedSong]);

  const handleOpenSectionInEditor = useCallback((sectionIdx: number, updatedContentChordPro?: string) => {
    if (!song || !canManageSongs) return;
    try {
      sessionStorage.setItem(
        EDITOR_FOCUS_SECTION_KEY,
        JSON.stringify({ songId: song.id, sectionIndex: sectionIdx })
      );
    } catch {
      // ignore storage errors
    }
    setQuickEditSectionIndex(null);
    setSelectedSong(
      updatedContentChordPro !== undefined
        ? { ...song, contentChordPro: updatedContentChordPro }
        : song
    );
    setEditorReturnTarget(isInSetlist ? 'setlistLive' : 'stage');
    setEditorSubTab('chords');
    setActiveTab('editor');
  }, [song, canManageSongs, setSelectedSong, setEditorReturnTarget, isInSetlist, setEditorSubTab, setActiveTab]);

  // Reset Overrides
  const handleResetOverridesToDefaults = async () => {
    if (!isSetlistMode || !currentSetlist || !song) return;
    await removeSetlistSongOverride(currentSetlist.id, song.id);
  };

  // Save Overrides to Master Catalog
  const handleSaveOverridesToMasterCatalog = async () => {
    if (!isSetlistMode || !currentSetlist || !song) return;
    const updates: Partial<Song> = {};
    if (setlistOverride?.tempo) updates.tempo = setlistOverride.tempo;
    if (setlistOverride?.duration) updates.duration = setlistOverride.duration;
    if (setlistOverride?.notes !== undefined) updates.notes = setlistOverride.notes;

    let contentToUpdate = song.contentChordPro;

    if (setlistOverride?.key && setlistOverride.key !== catalogBaseKey) {
      const semitones = getSemitoneDifference(catalogBaseKey, setlistOverride.key);
      contentToUpdate = transposeChordProText(contentToUpdate, semitones, 'standard', setlistOverride.key);
      updates.key = setlistOverride.key;
    }

    if (setlistOverride?.sectionRepeats) {
      Object.entries(setlistOverride.sectionRepeats).forEach(([sIdxStr, rep]) => {
        const sIdx = parseInt(sIdxStr, 10);
        const repNum = Number(rep);
        if (!isNaN(sIdx) && !isNaN(repNum) && repNum > 0) {
          contentToUpdate = updateSectionRepeatInChordPro(contentToUpdate, sIdx, repNum);
        }
      });
    }

    updates.contentChordPro = contentToUpdate;

    await updateSong(song.id, updates);
    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, ...updates });
    }

    await removeSetlistSongOverride(currentSetlist.id, song.id);
  };

  // Key & Mode Helpers
  const rawKey = effectiveBaseKey;
  const isCurrentKeyMinor = rawKey.endsWith('m') && rawKey !== 'm' && !rawKey.endsWith('dim');
  const currentRootNote = isCurrentKeyMinor ? rawKey.slice(0, -1) : rawKey;
  const currentMode = isCurrentKeyMinor ? 'mineur' : 'majeur';

  const handleKeyRootChange = async (newRoot: string) => {
    const newKey = isCurrentKeyMinor ? `${newRoot}m` : newRoot;
    await handleSetBaseKey(newKey);
  };

  const handleKeyModeChange = async (newMode: 'majeur' | 'mineur') => {
    const newKey = newMode === 'mineur' ? `${currentRootNote}m` : currentRootNote;
    await handleSetBaseKey(newKey);
  };

  // Tempo & BPM Handlers
  const handleUpdateTempo = async (newBpm: number) => {
    if (!song) return;
    const clamped = Math.max(30, Math.min(260, newBpm));
    setTempoModalValue(clamped);

    if (isSetlistMode && currentSetlist) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { tempo: clamped });
    }
    await updateSong(song.id, { bpm: clamped, tempo: clamped });
    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, bpm: clamped, tempo: clamped });
    }

    metronome.setBpm(clamped);
  };

  // Temporary Scene Metronome adjustments (live only until saved)
  const handleSessionTempoChange = useCallback((newBpm: number) => {
    const clamped = Math.max(30, Math.min(260, Math.round(newBpm)));
    setSessionTempo(clamped === baseTempo ? null : clamped);
    setTempoModalValue(clamped);
    metronome.setBpm(clamped);
  }, [baseTempo]);

  const handleSessionSignatureChange = useCallback((newSig: string) => {
    const clean = newSig.trim() || '4/4';
    setSessionTimeSignature(clean === baseTimeSignature ? null : clean);
    const sigInfo = parseTimeSignatureToBeats(clean);
    metronome.setSignature(sigInfo.beatsPerMeasure, sigInfo.accents);
  }, [baseTimeSignature]);

  const handleResetTempoSession = useCallback(() => {
    setSessionTempo(null);
    setSessionTimeSignature(null);
    if (baseTempo) {
      setTempoModalValue(baseTempo);
      metronome.setBpm(baseTempo);
    }
    const sigInfo = parseTimeSignatureToBeats(baseTimeSignature);
    metronome.setSignature(sigInfo.beatsPerMeasure, sigInfo.accents);
  }, [baseTempo, baseTimeSignature]);

  // Tap Tempo logic (applies temporarily until saved)
  const handleTapTempo = () => {
    const now = performance.now();
    const recentTaps = tapTimesRef.current.filter(t => now - t < 3000);
    recentTaps.push(now);
    tapTimesRef.current = recentTaps;
    setTapCount(recentTaps.length);

    if (recentTaps.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < recentTaps.length; i++) {
        intervals.push(recentTaps[i] - recentTaps[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const calculatedBpm = Math.round(60000 / avgInterval);
      const clampedBpm = Math.max(40, Math.min(240, calculatedBpm));
      handleSessionTempoChange(clampedBpm);
    }
  };

  // Synchronisation avec la préférence de vibration au battement
  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedVibratePrefsScopeRef.current !== scope) {
      loadedVibratePrefsScopeRef.current = scope;
      const saved = readScopedStoragePref('songbook_metronome_vibrate', prefUid) === 'true';
      enableBeatVibrationRef.current = saved;
      setEnableBeatVibration(saved);
      return;
    }
    enableBeatVibrationRef.current = enableBeatVibration;
    writeScopedStoragePref('songbook_metronome_vibrate', prefUid, enableBeatVibration ? 'true' : 'false');
  }, [prefUid, enableBeatVibration]);

  // Synchronisation avec la préférence de flash visuel au battement
  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedFlashPrefsScopeRef.current !== scope) {
      loadedFlashPrefsScopeRef.current = scope;
      const saved = readScopedStoragePref('songbook_metronome_flash', prefUid) === 'true';
      enableBeatFlashRef.current = saved;
      setEnableBeatFlash(saved);
      return;
    }
    enableBeatFlashRef.current = enableBeatFlash;
    writeScopedStoragePref('songbook_metronome_flash', prefUid, enableBeatFlash ? 'true' : 'false');
  }, [prefUid, enableBeatFlash]);

  const triggerBeatVibration = useCallback((isAccent: boolean): boolean => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    try {
      // Longer pulses ensure ERM motors on Android phones/tablets actually spin up.
      return Boolean(navigator.vibrate(isAccent ? 75 : 40));
    } catch {
      return false;
    }
  }, []);

  const stopBeatVibration = useCallback(() => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }, []);

  const triggerBeatFlash = useCallback((isAccent: boolean) => {
    if (beatFlashTimerRef.current) {
      window.clearTimeout(beatFlashTimerRef.current);
    }
    setBeatFlashState({ active: true, isAccent });
    beatFlashTimerRef.current = window.setTimeout(() => {
      setBeatFlashState({ active: false, isAccent: false });
      beatFlashTimerRef.current = null;
    }, isAccent ? 95 : 70);
  }, []);

  // Synchronisation globale du métronome et des pulsations de beat
  useEffect(() => {
    const unsubState = metronome.subscribeState((playing) => {
      setIsMetronomePlaying(playing);
      if (!playing) {
        stopBeatVibration();
        setIsMetronomeBeatPulse(false);
        setCurrentMetronomeBeat(null);
        setBeatFlashState({ active: false, isAccent: false });
        if (dockBeatPulseTimerRef.current) {
          window.clearTimeout(dockBeatPulseTimerRef.current);
          dockBeatPulseTimerRef.current = null;
        }
        if (beatFlashTimerRef.current) {
          window.clearTimeout(beatFlashTimerRef.current);
          beatFlashTimerRef.current = null;
        }
      }
    });

    const unsubBeat = metronome.subscribeBeat((beat, isAccent) => {
      setCurrentMetronomeBeat(beat);
      if (enableBeatVibrationRef.current) {
        const ok = triggerBeatVibration(isAccent);
        if (!ok && !vibrationBlockedNotifiedRef.current) {
          vibrationBlockedNotifiedRef.current = true;
          showFeedbackToast('Vibration bloquée par le navigateur — utilisez le Flash écran');
        }
      }
      if (enableBeatFlashRef.current) {
        triggerBeatFlash(isAccent);
      }
      if (dockBeatPulseTimerRef.current) {
        window.clearTimeout(dockBeatPulseTimerRef.current);
      }
      setIsMetronomeBeatPulse(true);
      dockBeatPulseTimerRef.current = window.setTimeout(() => {
        setIsMetronomeBeatPulse(false);
        dockBeatPulseTimerRef.current = null;
      }, 120);
    });

    return () => {
      unsubState();
      unsubBeat();
      metronome.stop();
      stopBeatVibration();
      if (dockBeatPulseTimerRef.current) {
        window.clearTimeout(dockBeatPulseTimerRef.current);
        dockBeatPulseTimerRef.current = null;
      }
      if (beatFlashTimerRef.current) {
        window.clearTimeout(beatFlashTimerRef.current);
        beatFlashTimerRef.current = null;
      }
    };
  }, [triggerBeatVibration, stopBeatVibration, triggerBeatFlash, showFeedbackToast]);

  // Ouvrir les réglages Tempo/Métronome de la scène depuis un appui long sur le dock
  const handleOpenMetronomeSettingsFromDock = useCallback(() => {
    setShowKeyMenu(false);
    setShowCapoMenu(false);
    setShowZoomMenu(false);
    setShowSettingsDrawer(false);
    setIsEditingTempoPopover(false);
    setTempoMenuAnchor('dock');
    setShowTempoMenu(true);
  }, []);

  // Démarrer ou arrêter le métronome
  const handleToggleMetronome = useCallback(() => {
    if (metronome.getIsPlaying()) {
      metronome.stop();
    } else {
      // Arrêter le métronome externe autonome s'il est en cours pour éviter tout mélange sonore
      if (metronomeAudio.getState().isPlaying) {
        metronomeAudio.stop();
      }
      if (!effectiveTempo) {
        setTempoMenuAnchor('dock');
        setShowTempoMenu(true);
        setIsEditingTempoPopover(true);
        setTempoInputValue('');
        return;
      }
      vibrationBlockedNotifiedRef.current = false;
      // Trigger a direct haptic tap inside the user gesture to unlock Chrome/Edge vibration.
      if (enableBeatVibrationRef.current) {
        triggerBeatVibration(true);
      }
      const validBpm = Math.max(30, Math.min(260, effectiveTempo));
      const sigInfo = parseTimeSignatureToBeats(effectiveTimeSignature || '4/4');
      metronome.start(validBpm, sigInfo.beatsPerMeasure, sigInfo.accents);
    }
  }, [effectiveTempo, effectiveTimeSignature, triggerBeatVibration]);

  // Activer ou désactiver la vibration au battement avec impulsion test
  const handleToggleBeatVibration = useCallback(() => {
    const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    if (!canVibrate && !enableBeatVibration) {
      showFeedbackToast('Vibration indisponible sur cet appareil (iPhone/iPad) — activez le Flash écran');
      return;
    }
    const nextVal = !enableBeatVibration;
    vibrationBlockedNotifiedRef.current = false;
    setEnableBeatVibration(nextVal);
    enableBeatVibrationRef.current = nextVal;
    writeScopedStoragePref('songbook_metronome_vibrate', prefUid, nextVal ? 'true' : 'false');
    if (nextVal) {
      const ok = triggerBeatVibration(true);
      if (!ok) {
        showFeedbackToast('Vibration refusée par le navigateur — essayez le Flash écran');
      }
    } else {
      stopBeatVibration();
    }
  }, [enableBeatVibration, prefUid, showFeedbackToast, triggerBeatVibration, stopBeatVibration]);

  const handleToggleBeatFlash = useCallback(() => {
    const nextVal = !enableBeatFlash;
    setEnableBeatFlash(nextVal);
    enableBeatFlashRef.current = nextVal;
    writeScopedStoragePref('songbook_metronome_flash', prefUid, nextVal ? 'true' : 'false');
    if (nextVal) {
      triggerBeatFlash(true);
    } else {
      setBeatFlashState({ active: false, isAccent: false });
    }
  }, [enableBeatFlash, prefUid, triggerBeatFlash]);

  // Validation de la saisie libre du tempo (temporaire jusqu'à enregistrement)
  const commitTempoInput = useCallback(() => {
    const parsed = parseInt(tempoInputValue, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.max(30, Math.min(260, parsed));
      setTempoInputValue(String(clamped));
      handleSessionTempoChange(clamped);
    } else {
      setTempoInputValue(effectiveTempo ? String(effectiveTempo) : '');
    }
    setIsEditingTempoPopover(false);
  }, [tempoInputValue, effectiveTempo, handleSessionTempoChange]);

  // Synchronisation de la valeur affichée du tempo tant qu'on n'est pas en train d'écrire
  useEffect(() => {
    if (!isEditingTempoPopover) {
      setTempoInputValue(effectiveTempo ? String(effectiveTempo) : '');
    }
  }, [effectiveTempo, isEditingTempoPopover]);

  // Time Signature Handlers
  const handleUpdateTimeSignature = async (newSig: string) => {
    if (!song) return;
    await updateSong(song.id, { timeSignature: newSig });
    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, timeSignature: newSig });
    }
  };

  const handleSaveTempoSession = async () => {
    if (!song || !isTempoSessionDirty) return;
    const tempoChanged = sessionTempo !== null && sessionTempo !== baseTempo;
    const sigChanged = sessionTimeSignature !== null && sessionTimeSignature !== baseTimeSignature;
    setIsSavingTempoSession(true);
    try {
      if (tempoChanged && sessionTempo !== null) {
        await handleUpdateTempo(sessionTempo);
      }
      if (sigChanged && sessionTimeSignature !== null) {
        await handleUpdateTimeSignature(sessionTimeSignature);
      }
      setSessionTempo(null);
      setSessionTimeSignature(null);
      const savedParts: string[] = [];
      if (tempoChanged && sessionTempo !== null) savedParts.push(`${sessionTempo} BPM`);
      if (sigChanged && sessionTimeSignature !== null) savedParts.push(sessionTimeSignature);
      showFeedbackToast(`Métronome enregistré (${savedParts.join(' · ')})`);
    } finally {
      setIsSavingTempoSession(false);
    }
  };

  // Base key and Transposed key calculations
  const baseKey = effectiveBaseKey;

  // Base Key display formatted according to current notation system
  const baseKeyDisplay = useMemo(() => {
    if (stageSettings.notation === 'latin') {
      return LATIN_NOTES[baseKey] || baseKey;
    }
    return baseKey;
  }, [baseKey, stageSettings.notation]);

  const defaultBaseKeyDisplay = useMemo(() => {
    if (stageSettings.notation === 'latin') {
      return LATIN_NOTES[defaultBaseKey] || defaultBaseKey;
    }
    return defaultBaseKey;
  }, [defaultBaseKey, stageSettings.notation]);

  // Played chord key shape when Capo > 0 (e.g. Song in E with Capo 2 -> played shapes in D)
  const capoPlayedKey = useMemo(() => {
    if (!baseKey || effectiveCapo <= 0) return '';
    return transposeChord(baseKey, -effectiveCapo, stageSettings.notation);
  }, [baseKey, effectiveCapo, stageSettings.notation]);

  // Sync auto-scrolling ref and open floating widget when started
  useEffect(() => {
    isAutoScrollingRef.current = stageSettings.isAutoScrolling;
    if (stageSettings.isAutoScrolling) {
      setShowFloatingAutoScroll(true);
    }
  }, [stageSettings.isAutoScrolling, setShowFloatingAutoScroll]);

  // Auto-Scroll Loop : vitesse calculée précisément selon la durée du chant
  useEffect(() => {
    if (!stageSettings.isAutoScrolling) {
      if (scrollAnimRef.current) {
        cancelAnimationFrame(scrollAnimRef.current);
        scrollAnimRef.current = null;
      }
      lastAutoWrittenTopRef.current = null;
      return;
    }

    if (containerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      if (scrollTop + clientHeight >= scrollHeight - 10) {
        containerRef.current.scrollTop = 0;
        scrollPosRef.current = 0;
      } else {
        scrollPosRef.current = scrollTop;
      }
      lastAutoWrittenTopRef.current = containerRef.current.scrollTop;
    }

    lastScrollTimeRef.current = performance.now();

    const scrollStep = (time: number) => {
      const delta = Math.min(0.1, (time - lastScrollTimeRef.current) / 1000);
      lastScrollTimeRef.current = time;

      if (containerRef.current) {
        const { scrollHeight, clientHeight } = containerRef.current;
        const totalScrollable = Math.max(0, scrollHeight - clientHeight);

        if (totalScrollable <= 0) {
          updateStageSettings({ isAutoScrolling: false });
          return;
        }

        const durationSec = Math.max(10, songDurationSeconds);
        // Vitesse en pixels par seconde calée précisément sur la durée totale du chant * multiplicateur
        const pxPerSecond = (totalScrollable / durationSec) * scrollSpeedMultiplier;

        scrollPosRef.current += pxPerSecond * delta;
        containerRef.current.scrollTop = scrollPosRef.current;
        lastAutoWrittenTopRef.current = containerRef.current.scrollTop;

        const currentTop = containerRef.current.scrollTop;
        updateScrollProgressUI(currentTop, scrollHeight, clientHeight);

        // Détection arrivée en bas de page
        if (currentTop + clientHeight >= scrollHeight - 2) {
          updateStageSettings({ isAutoScrolling: false });
          return;
        }
      }

      scrollAnimRef.current = requestAnimationFrame(scrollStep);
    };

    scrollAnimRef.current = requestAnimationFrame(scrollStep);

    return () => {
      if (scrollAnimRef.current) {
        cancelAnimationFrame(scrollAnimRef.current);
        scrollAnimRef.current = null;
      }
      lastAutoWrittenTopRef.current = null;
    };
  }, [stageSettings.isAutoScrolling, songDurationSeconds, scrollSpeedMultiplier, updateStageSettings, updateScrollProgressUI]);

  // Manual scroll progress tracker (ne pas écraser les sous-pixels pendant le défilement auto, mais céder immédiatement à tout geste manuel)
  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      const autoTop = lastAutoWrittenTopRef.current;
      const isUserScroll =
        !isAutoScrollingRef.current ||
        autoTop === null ||
        Math.abs(scrollTop - autoTop) > 2;
      if (isUserScroll) {
        scrollPosRef.current = scrollTop;
        lastAutoWrittenTopRef.current = scrollTop;
        // Reveal dock only on user scroll; auto-scroll should allow idle dimming
        wakeDock();
      }
      updateScrollProgressUI(scrollTop, scrollHeight, clientHeight);
      if (showSectionJumpBar && sectionJumpItems.length >= 2) {
        updateActiveSectionFromScroll(scrollTop);
      }
    }
  }, [updateScrollProgressUI, showSectionJumpBar, sectionJumpItems.length, updateActiveSectionFromScroll, wakeDock]);

  // Keyboard Shortcuts (Space, Up/Down, Left/Right, Page Turner pedals, F, R, +/-, M, ?)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreShortcutEvent(e)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleAutoScroll();
      } else if (e.key === 'PageDown' || e.key === 'ArrowRight') {
        if (onNext) {
          e.preventDefault();
          onNext();
        }
      } else if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
        if (onPrev) {
          e.preventDefault();
          onPrev();
        }
      } else if ((e.key === 'm' || e.key === 'M') && !e.shiftKey) {
        e.preventDefault();
        const nextShow = !stageSettings.showChords;
        updateStageSettings({ showChords: nextShow });
        showFeedbackToast(nextShow ? 'Accords affichés' : 'Accords masqués');
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (onToggleFullscreen) {
          onToggleFullscreen();
        } else {
          toggleFullscreen();
        }
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
        e.preventDefault();
        if (containerRef.current) {
          containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
          scrollPosRef.current = 0;
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        showFeedbackToast('Retour en haut');
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        setScrollSpeedMultiplier((prev) => {
          const next = stepScrollSpeed(prev, 1);
          showFeedbackToast(`Vitesse auto-scroll : ${next}x`);
          return next;
        });
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        setScrollSpeedMultiplier((prev) => {
          const next = stepScrollSpeed(prev, -1);
          showFeedbackToast(`Vitesse auto-scroll : ${next}x`);
          return next;
        });
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleToggleAutoScroll,
    stageSettings.showChords,
    updateStageSettings,
    onNext,
    onPrev,
    onToggleFullscreen,
    isFullscreen,
    showFeedbackToast,
  ]);

  // MIDI Remote Control Handlers for SongReader (Scroll & Navigation)
  useEffect(() => {
    const unsubToggleAuto = registerActionHandler('toggle_autoscroll', () => {
      handleToggleAutoScroll();
    });

    const unsubSpeedUp = registerActionHandler('speed_up_autoscroll', () => {
      updateStageSettings({ 
        autoScrollSpeed: Math.min(10, (stageSettings.autoScrollSpeed || 3) + 1) 
      });
    });

    const unsubSpeedDown = registerActionHandler('speed_down_autoscroll', () => {
      updateStageSettings({ 
        autoScrollSpeed: Math.max(1, (stageSettings.autoScrollSpeed || 3) - 1) 
      });
    });

    const unsubScrollDown = registerActionHandler('scroll_down', () => {
      if (containerRef.current) {
        containerRef.current.scrollBy({ top: 350, behavior: 'smooth' });
      }
    });

    const unsubScrollUp = registerActionHandler('scroll_up', () => {
      if (containerRef.current) {
        containerRef.current.scrollBy({ top: -350, behavior: 'smooth' });
      }
    });

    const unsubNext = registerActionHandler('next_song', () => {
      if (onNext) {
        onNext();
      }
    });

    const unsubPrev = registerActionHandler('prev_song', () => {
      if (onPrev) {
        onPrev();
      }
    });

    return () => {
      unsubToggleAuto();
      unsubSpeedUp();
      unsubSpeedDown();
      unsubScrollDown();
      unsubScrollUp();
      unsubNext();
      unsubPrev();
    };
  }, [stageSettings.isAutoScrolling, stageSettings.autoScrollSpeed, updateStageSettings, onNext, onPrev, registerActionHandler]);

  // Fullscreen event synchronization
  useEffect(() => {
    return addFullscreenChangeListener((isFs) => {
      setIsFullscreen(isFs);
    });
  }, []);

  // Fullscreen Handler
  const toggleFullscreen = (targetState?: boolean) => {
    const shouldBeFs = targetState !== undefined ? targetState : !isFullscreen;
    if (shouldBeFs) {
      requestFullscreenSafe(document.documentElement);
      setIsFullscreen(true);
    } else {
      exitFullscreenSafe();
      setIsFullscreen(false);
    }
  };

  const handleSetColumns = (cols: 1 | 2 | 3 | 4 | 5) => {
    updateStageSettings({ columns: cols });
  };

  const handleSetOneColumnMode = () => {
    updateStageSettings({ columns: 1 });
    if (isFullscreen) {
      toggleFullscreen(false);
    }
  };

  const effectiveIsFullscreen = propIsFullscreen !== undefined ? propIsFullscreen : isFullscreen;

  const handleToggleFullscreenMode = () => {
    if (onToggleFullscreen) {
      onToggleFullscreen();
      return;
    }
    if (isFullscreen) {
      toggleFullscreen(false);
    } else {
      toggleFullscreen(true);
    }
  };
  fullscreenControlRef.current = { isFs: effectiveIsFullscreen, toggle: handleToggleFullscreenMode };

  const numColumns = (typeof stageSettings.columns === 'number' && stageSettings.columns >= 1 && stageSettings.columns <= 5)
    ? stageSettings.columns
    : (stageSettings.columns === 'auto' ? 2 : 1);

  const isWideLayout = effectiveIsFullscreen || numColumns > 1 || isBilingualMode;

  const currentSectionSpacing = displaySettings.typography?.sectionSpacing !== undefined
    ? displaySettings.typography.sectionSpacing
    : 4;

  const handleUpdateSectionSpacing = (newSpacing: number) => {
    updateDisplaySettings({
      typography: {
        ...displaySettings.typography,
        sectionSpacing: Math.max(0, Math.min(48, newSpacing))
      }
    });
  };

  const getColumnsGridClass = (cols: number) => {
    switch (cols) {
      case 1:
        return 'w-full flex flex-col';
      case 2:
        return 'grid grid-cols-1 md:grid-cols-2 gap-x-6 lg:gap-x-8 items-start';
      case 3:
        return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 lg:gap-x-6 items-start';
      case 4:
        return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 lg:gap-x-5 items-start';
      case 5:
        return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-3 lg:gap-x-4 items-start';
      default:
        return 'w-full flex flex-col';
    }
  };

  const effectiveTheme: 'dark' | 'light' = stageSettings.theme === 'light' ? 'light' : 'dark';

  const renderSectionLinesList = useCallback((
    section: any,
    effectiveSectionOffset: number,
    linesSpacingClass: string,
    isTranslatedCol: boolean,
    referenceKey?: string
  ) => {
    const diagramNotation: NotationSystem = stageSettings.notation === 'latin' ? 'latin' : 'standard';
    const groupedLines: Array<
      | { kind: 'line'; line: any; key: number }
      | { kind: 'tab_block'; rows: string[]; key: number }
      | { kind: 'grid_block'; rows: any[]; key: number }
    > = [];

    (section.lines || []).forEach((line: any, lIdx: number) => {
      if (line.type === 'tab_row') {
        const prev = groupedLines[groupedLines.length - 1];
        if (prev && prev.kind === 'tab_block') {
          prev.rows.push(line.tabText || '');
        } else {
          groupedLines.push({ kind: 'tab_block', rows: [line.tabText || ''], key: lIdx });
        }
      } else if (line.type === 'grid_row' && line.gridBars) {
        const prev = groupedLines[groupedLines.length - 1];
        if (prev && prev.kind === 'grid_block') {
          prev.rows.push(line);
        } else {
          groupedLines.push({ kind: 'grid_block', rows: [line], key: lIdx });
        }
      } else {
        groupedLines.push({ kind: 'line', line, key: lIdx });
      }
    });

    return (
      <div className={`${linesSpacingClass} font-chord leading-relaxed print:space-y-1.5`}>
        {groupedLines.map((entry) => {
          if (entry.kind === 'tab_block') {
            return (
              <pre
                key={`tab-${entry.key}`}
                className="font-mono text-xs sm:text-sm text-sky-700 dark:text-sky-200/95 bg-white/70 dark:bg-[#101014]/70 border border-slate-200 dark:border-[#24242C] rounded-md px-3 py-2 overflow-x-auto leading-snug whitespace-pre print:bg-transparent print:border-neutral-300 print:text-black"
              >
                {entry.rows.join('\n')}
              </pre>
            );
          }

          if (entry.kind === 'grid_block') {
            const maxBars = Math.max(1, ...entry.rows.map((r: any) => r.gridBars?.length || 0));
            const hasPrefix = entry.rows.some((r: any) => Boolean(r.gridPrefix));
            const hasSuffix = entry.rows.some((r: any) => Boolean(r.gridSuffix));
            const hasStrumVisuals = entry.rows.some(
              (r: any) =>
                r.isStrumRow ||
                r.gridBars?.some((b: any) =>
                  b.beats?.some((beat: string) => {
                    const steps = parseStrumToken(beat, r.isStrumRow);
                    return Boolean(steps && steps.some(s => s.type !== 'dot' && s.type !== 'slash' && s.type !== 'repeat_measure'));
                  })
                )
            );
            const gridTemplateColumns = [
              hasPrefix ? 'auto' : null,
              `repeat(${maxBars}, minmax(76px, 1fr))`,
              hasSuffix ? 'auto' : null
            ].filter(Boolean).join(' ');

            return (
              <div
                key={`grid-${entry.key}`}
                className="rounded-lg bg-white/75 dark:bg-[#101014]/75 border border-slate-200 dark:border-[#24242C] px-2.5 py-2.5 overflow-x-auto print:bg-transparent print:border-neutral-300 print:px-1.5 print:py-1.5"
              >
                <div
                  className="grid gap-y-1.5 items-stretch min-w-fit"
                  style={{ gridTemplateColumns }}
                >
                  {entry.rows.map((row: any, rIdx: number) => {
                    const bars: any[] = row.gridBars || [];
                    const emptyTailCount = Math.max(0, maxBars - bars.length);

                    return (
                      <React.Fragment key={rIdx}>
                        {hasPrefix && (
                          <div className="flex items-center pr-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-gray-400 whitespace-nowrap print:text-neutral-700">
                            {row.gridPrefix || ''}
                          </div>
                        )}

                        {bars.map((bar: any, bIdx: number) => {
                          const isLastRenderedBar = bIdx === bars.length - 1;
                          return (
                            <div
                              key={bIdx}
                              className={`relative flex items-center justify-between min-h-[28px] px-1.5 py-0.5 ${
                                row.isStrumRow
                                  ? 'bg-slate-50/65 dark:bg-[#17171F]/65 rounded-xs print:bg-transparent'
                                  : ''
                              }`}
                            >
                              {/* Barre de mesure gauche */}
                              {bar.repeatStart ? (
                                <span
                                  className="font-mono font-black text-amber-600 dark:text-amber-400 mr-1.5 select-none shrink-0 print:text-black"
                                  title="Début de reprise"
                                >
                                  |:
                                </span>
                              ) : bar.doubleBarStart ? (
                                <span className="font-mono font-bold text-slate-600 dark:text-gray-400 mr-1.5 select-none shrink-0 print:text-neutral-700">
                                  ||
                                </span>
                              ) : (
                                <span className="w-[1px] self-stretch bg-gray-600/70 mr-1.5 shrink-0 print:bg-neutral-400" />
                              )}

                              {/* Temps / Accords / Coups de strumming */}
                              <div className="flex-1 flex items-center justify-evenly gap-1.5 min-w-0">
                                {bar.beats.map((beat: string, beatIdx: number) => {
                                  const strumSteps = parseStrumToken(beat, Boolean(row.isStrumRow));

                                  if (!row.isStrumRow && isChordGridToken(beat)) {
                                    const displayedBeat = transposeChord(beat, effectiveSectionOffset, stageSettings.notation, referenceKey);
                                    const modalBeat = transposeChord(beat, effectiveSectionOffset, diagramNotation);
                                    if (!stageSettings.showChords) {
                                      return (
                                        <span key={beatIdx} className="text-gray-500 font-mono px-0.5 print:text-neutral-500">
                                          /
                                        </span>
                                      );
                                    }
                                    return (
                                      <button
                                        key={beatIdx}
                                        type="button"
                                        data-chord-trigger="true"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (modalBeat) {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            handleOpenChordBubble(modalBeat, {
                                              top: rect.top,
                                              left: rect.left,
                                              right: rect.right,
                                              bottom: rect.bottom,
                                              width: rect.width,
                                              height: rect.height
                                            });
                                          }
                                        }}
                                        className="font-mono font-bold hover:underline cursor-pointer px-0.5 transition-all active:scale-95 whitespace-nowrap print:cursor-default print:hover:no-underline print:text-blue-800"
                                        style={{
                                          fontSize: `${displaySettings.typography.chordSize}px`,
                                          color: getReadableChordColor(displaySettings.chordColor, effectiveTheme === 'light')
                                        }}
                                        title={`Diagramme de l'accord ${modalBeat}`}
                                      >
                                        {displayedBeat}
                                      </button>
                                    );
                                  }

                                  if (strumSteps) {
                                    return (
                                      <div
                                        key={beatIdx}
                                        className="inline-flex items-center gap-0.5 px-0.5 shrink-0"
                                      >
                                        {strumSteps.map((step, sIdx) => renderStrumGlyph(step, sIdx))}
                                      </div>
                                    );
                                  }

                                  return (
                                    <span key={beatIdx} className="text-slate-600 dark:text-gray-400 font-mono text-xs px-0.5 whitespace-nowrap print:text-neutral-700">
                                      {beat}
                                    </span>
                                  );
                                })}
                              </div>

                              {/* Barre de mesure droite (reprise, double barre ou clôture sur dernière mesure) */}
                              {bar.repeatEnd ? (
                                <span
                                  className="font-mono font-black text-amber-600 dark:text-amber-400 ml-1.5 select-none shrink-0 print:text-black"
                                  title="Fin de reprise"
                                >
                                  :|
                                </span>
                              ) : bar.doubleBarEnd ? (
                                <span className="font-mono font-bold text-slate-600 dark:text-gray-400 ml-1.5 select-none shrink-0 print:text-neutral-700">
                                  ||
                                </span>
                              ) : isLastRenderedBar ? (
                                <span className="w-[1px] self-stretch bg-gray-600/70 ml-1.5 shrink-0 print:bg-neutral-400" />
                              ) : null}
                            </div>
                          );
                        })}

                        {emptyTailCount > 0 &&
                          Array.from({ length: emptyTailCount }).map((_, emptyIdx) => (
                            <div key={`empty-${emptyIdx}`} />
                          ))}

                        {hasSuffix && (
                          <div className="flex items-center pl-2 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300/90 whitespace-nowrap print:text-neutral-800">
                            {row.gridSuffix || ''}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {hasStrumVisuals && (
                  <div className="mt-2 pt-1.5 border-t border-slate-200/80 dark:border-[#24242C]/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600 dark:text-gray-400 print:border-neutral-300 print:text-neutral-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="text-sky-700 dark:text-sky-300 font-bold print:text-black">↓</span> Bas
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="text-emerald-700 dark:text-emerald-300 font-bold print:text-black">↑</span> Haut
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="text-rose-600 dark:text-rose-400 font-bold print:text-black">✕</span> Étouffé
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="text-slate-700 dark:text-gray-300 font-mono print:text-black">—</span> Tenue
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="text-slate-600 dark:text-gray-400 print:text-black">•</span> Temps
                    </span>
                  </div>
                )}
              </div>
            );
          }

          const { line, key: lIdx } = entry;

          if (line.type === 'empty') {
            return <div key={lIdx} className="h-3 print:h-2" />;
          }

          if (line.type === 'comment') {
            return (
              <p key={lIdx} className="text-xs sm:text-sm text-sky-700 dark:text-sky-300/90 font-medium print:text-neutral-700">
                {line.comment}
              </p>
            );
          }

          if (line.type === 'comment_italic') {
            return (
              <p key={lIdx} className="text-xs sm:text-sm italic text-cyan-700 dark:text-cyan-300/90 print:text-neutral-700">
                {line.comment}
              </p>
            );
          }

          if (line.type === 'comment_box') {
            return (
              <div
                key={lIdx}
                className="inline-block px-2.5 py-1 rounded border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 text-xs sm:text-sm font-medium text-amber-700 dark:text-amber-200 print:border-neutral-400 print:bg-neutral-50 print:text-black"
              >
                {line.comment}
              </div>
            );
          }

          return (
            <div key={lIdx} className="flex flex-wrap items-end gap-x-0.5 print:leading-tight">
              {line.items.map((item: any, iIdx: number) => {
                const displayedChord = item.chord
                  ? transposeChord(item.chord, effectiveSectionOffset, stageSettings.notation, referenceKey)
                  : '';
                const modalChord = item.chord
                  ? transposeChord(item.chord, effectiveSectionOffset, diagramNotation)
                  : '';

                return (
                  <div key={iIdx} className="inline-flex flex-col items-start">
                    {item.annotation && (
                      <span className="text-[11px] italic text-amber-700 dark:text-amber-300/90 leading-none mb-0.5 pr-1 print:text-neutral-700">
                        ({item.annotation})
                      </span>
                    )}
                    {stageSettings.showChords && (
                      <button
                        type="button"
                        data-chord-trigger="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (modalChord) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            handleOpenChordBubble(modalChord, {
                              top: rect.top,
                              left: rect.left,
                              right: rect.right,
                              bottom: rect.bottom,
                              width: rect.width,
                              height: rect.height
                            });
                          }
                        }}
                        className={`chord-badge font-mono font-bold hover:underline select-none leading-none mb-1 pr-1 text-left inline-flex items-center cursor-pointer transition-all active:scale-95 group/chord print:cursor-default print:hover:no-underline print:text-blue-800 print:mb-0.5 ${
                          displayedChord ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        }`}
                        style={{
                          fontSize: `${displaySettings.typography.chordSize}px`,
                          color: getReadableChordColor(displaySettings.chordColor, effectiveTheme === 'light')
                        }}
                        title={displayedChord
                          ? (!isTranslatedCol && effectiveCapo > 0
                              ? `Accord joué : ${modalChord} (Capo ${effectiveCapo}) • Son réel : ${transposeChord(item.chord, baseKeySemitones + (section.transposeOffset || 0), diagramNotation)}`
                              : `Diagramme de l'accord ${modalChord}`)
                          : undefined}
                      >
                        {displayedChord || '\u00A0'}
                      </button>
                    )}

                    <span
                      className="text-slate-900 dark:text-[#E0E0E0] font-sans tracking-normal whitespace-pre print:text-black print:font-normal"
                      style={{ fontSize: `${displaySettings.typography.lyricsSize}px` }}
                    >
                      {item.lyrics || (item.chord ? ' ' : '')}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  }, [
    displaySettings.chordColor,
    displaySettings.typography.chordSize,
    displaySettings.typography.lyricsSize,
    effectiveTheme,
    handleOpenChordBubble,
    renderStrumGlyph,
    stageSettings.notation,
    stageSettings.showChords
  ]);

  const renderSongSections = useCallback((
    sectionsToRender: any[],
    semitonesOffset: number,
    isTranslatedCol: boolean,
    columnBaseKey: string = catalogBaseKey,
    sourceIndexMap?: number[]
  ) => {
    return sectionsToRender.map((section, sIdx) => {
      if (section.hidden) return null;
      const sourceIdx = sourceIndexMap ? (sourceIndexMap[sIdx] ?? sIdx) : sIdx;
      const secColor = getSectionColor(section.type, displaySettings.sectionColors);
      const sectionRepeat = (!isTranslatedCol && setlistOverride?.sectionRepeats && setlistOverride.sectionRepeats[sourceIdx] !== undefined)
        ? setlistOverride.sectionRepeats[sourceIdx]
        : (section.repeat || 1);
      const effectiveSectionOffset = semitonesOffset + (section.transposeOffset || 0);
      const sectionRefKey = transposeChord(
        section.key || columnBaseKey,
        section.key ? semitonesOffset : effectiveSectionOffset,
        'standard'
      );

      const sectionTitle = (section.title && section.title.trim()) || (
        section.type === 'verse' ? `Couplet ${sourceIdx + 1}` :
        section.type === 'chorus' ? 'Refrain' :
        section.type === 'bridge' ? 'Pont' :
        section.type === 'pre_chorus' ? 'Pré-refrain' :
        section.type === 'intro' ? 'Intro' :
        section.type === 'outro' ? 'Outro' :
        section.type === 'solo' ? 'Solo' :
        section.type === 'interlude' ? 'Interlude' :
        section.type === 'instrumental' ? 'Instrumental' :
        section.type === 'tag' ? 'Tag' :
        section.type === 'finale' ? 'Finale' :
        section.type === 'grid' ? 'Grille' :
        section.type === 'tab' ? 'Tablature' :
        section.type && section.type !== 'general' ? section.type : ''
      );

      const canQuickEdit = !isTranslatedCol && canManageSongs;
      const hasSectionMeta = Boolean(section.isChorusRecall || section.isSectionRecall || section.key || section.tempo || section.timeSignature || section.transposeOffset || section.gridShape?.raw);
      const isSectionHeaderVisible = metaVis.sectionHeaders !== false;
      const hasVisibleHeader = Boolean(
        (isSectionHeaderVisible && sectionTitle) ||
        sectionRepeat > 1 ||
        hasSectionMeta ||
        canQuickEdit ||
        (!isTranslatedCol && metaVis.vocalArrangement && (section.vocals?.length || section.vocal))
      );

      const isCompact = currentSectionSpacing <= 6;
      const isUltraCompact = currentSectionSpacing <= 2;
      const cardPaddingClass = !hasVisibleHeader
        ? (isUltraCompact ? 'py-1.5 px-3 sm:py-2 sm:px-3.5' : isCompact ? 'py-2 px-3.5 sm:py-2.5 sm:px-4' : 'py-2.5 px-4')
        : (isUltraCompact ? 'py-2 px-3 sm:py-2.5 sm:px-3.5' : isCompact ? 'py-2.5 px-3.5 sm:py-3 sm:px-4' : 'p-4');
      const headerMarginClass = isUltraCompact 
        ? 'mb-1.5' 
        : isCompact 
        ? 'mb-2' 
        : 'mb-3';
      const linesSpacingClass = isUltraCompact 
        ? 'space-y-1.5' 
        : isCompact 
        ? 'space-y-2' 
        : 'space-y-3';

      const showRepeatReminder = !isTranslatedCol && sectionRepeat > 1;
      const footerMarginClass = isUltraCompact
        ? 'mt-1.5'
        : isCompact
        ? 'mt-2'
        : 'mt-3';

      return (
        <div 
          key={`${sourceIdx}-${sIdx}`}
          data-section-card="true"
          data-section-index={sIdx}
          data-primary-section={isTranslatedCol ? undefined : 'true'}
          className={`rounded-lg ${cardPaddingClass} transition-all ${isTranslatedCol ? 'bg-white/60 dark:bg-[#121217]/60' : ''} print:break-inside-avoid print:page-break-inside-avoid print:p-0 print:mb-3 print:bg-transparent print:border-none print:shadow-none`}
          style={getSectionBorderStyles(secColor, displaySettings.sectionBorders)}
        >
          <div
            data-repeat-rail={showRepeatReminder ? 'true' : undefined}
            className={
              showRepeatReminder
                ? 'border-l-[3px] border-emerald-500/80 dark:border-emerald-400/75 pl-3 print:border-l-2 print:border-neutral-800 print:pl-2.5'
                : undefined
            }
          >
            {hasVisibleHeader && (
              <div className={`flex items-center justify-between gap-2 ${headerMarginClass} flex-wrap print:mb-1 print:gap-1.5`}>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {isSectionHeaderVisible && sectionTitle ? (
                    <span
                      className="inline-block font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border shadow-xs text-left select-none print:px-2 print:py-0.5 print:bg-neutral-100 print:text-neutral-900 print:border-neutral-300 print:text-[9.5pt] print:shadow-none"
                      style={{
                        fontSize: `${displaySettings.typography.headerSize}px`,
                        color: secColor,
                        borderColor: `${secColor}50`,
                        backgroundColor: `${secColor}1C`
                      }}
                    >
                      {sectionTitle}
                    </span>
                  ) : null}

                  {(section.isChorusRecall || section.isSectionRecall) && (
                    <span className="text-[10px] font-medium uppercase tracking-wider text-blue-700 dark:text-blue-300/80 border border-blue-500/30 bg-blue-50 dark:bg-blue-950/30 px-1.5 py-0.5 rounded print:text-neutral-700 print:border-neutral-400">
                      Rappel
                    </span>
                  )}

                  <SectionRepeatSelector
                    repeat={sectionRepeat}
                    catalogRepeat={section.repeat || 1}
                    canEdit={!isTranslatedCol && canEditSectionRepeats}
                    onChange={(nextRepeat) => handleUpdateSectionRepeat(sourceIdx, nextRepeat)}
                    sectionTitle={sectionTitle || undefined}
                    headerSize={displaySettings.typography?.headerSize || 12}
                  />

                  {(section.key || section.transposeOffset || section.tempo || section.timeSignature || section.gridShape?.raw) && (
                    <span className="text-[11px] font-mono text-slate-700 dark:text-gray-300/90 print:text-neutral-700">
                      {[
                        section.gridShape?.raw ? `Grille ${section.gridShape.raw}` : '',
                        section.key ? `Ton: ${transposeChord(section.key, semitonesOffset, stageSettings.notation)}` : '',
                        section.transposeOffset ? `${section.transposeOffset > 0 ? '+' : ''}${section.transposeOffset}t` : '',
                        section.tempo ? `${section.tempo} BPM` : '',
                        section.timeSignature || ''
                      ].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </div>

                {(canQuickEdit || (!isTranslatedCol && metaVis.vocalArrangement)) && (
                  <div className="no-print flex items-center gap-1.5 flex-wrap ml-auto">
                    {!isTranslatedCol && metaVis.vocalArrangement && (
                      <VocalArrangementSelector
                        vocals={section.vocals || (section.vocal ? [section.vocal] : [])}
                        onChange={(newVocals) => handleUpdateSectionVocals(sourceIdx, newVocals)}
                        canEdit={canManageSongs}
                        discreet={true}
                      />
                    )}
                    {canQuickEdit && (
                      <button
                        type="button"
                        onClick={() => setQuickEditSectionIndex(sourceIdx)}
                        className="p-1.5 rounded-md border border-slate-300/80 dark:border-white/15 bg-white/80 dark:bg-[#1B1B22]/80 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:border-amber-500/50 text-slate-600 dark:text-gray-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                        title="Édition rapide de cette section"
                        aria-label={`Éditer rapidement la section ${sectionTitle || sourceIdx + 1}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {renderSectionLinesList(section, effectiveSectionOffset, linesSpacingClass, isTranslatedCol, sectionRefKey)}

            {showRepeatReminder && (
              <div className={`flex items-center gap-1.5 ${footerMarginClass} print:mt-1.5`}>
                <span
                  aria-hidden="true"
                  className="inline-block w-2.5 -ml-3 h-0 border-b-[3px] border-emerald-500/80 dark:border-emerald-400/75 shrink-0 print:w-2 print:-ml-2.5 print:border-b-2 print:border-neutral-800"
                />
                <SectionRepeatSelector
                  repeat={sectionRepeat}
                  catalogRepeat={section.repeat || 1}
                  canEdit={canEditSectionRepeats}
                  onChange={(nextRepeat) => handleUpdateSectionRepeat(sourceIdx, nextRepeat)}
                  sectionTitle={sectionTitle || undefined}
                  headerSize={displaySettings.typography?.headerSize || 12}
                  popoverPlacement="top"
                />
              </div>
            )}
          </div>
        </div>
      );
    });
  }, [
    canEditSectionRepeats,
    canManageSongs,
    catalogBaseKey,
    currentSectionSpacing,
    displaySettings.sectionBorders,
    displaySettings.sectionColors,
    displaySettings.typography?.headerSize,
    handleUpdateSectionRepeat,
    handleUpdateSectionVocals,
    metaVis.sectionHeaders,
    metaVis.vocalArrangement,
    renderSectionLinesList,
    setlistOverride?.sectionRepeats,
    stageSettings.notation
  ]);

  const renderedMainSections = useMemo(() => {
    if (!parsedData) return null;
    if (resolvedSections.length === 0 && parsedData.sections.length > 0) {
      return (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#141418]/70 px-4 py-8 text-center space-y-3 text-xs text-slate-600 dark:text-gray-400">
          <p>Toutes les sections ont été retirées de cette setlist.</p>
          {isSetlistMode && canManageSetlists && (
            <button
              type="button"
              onClick={handleResetSectionStructure}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-blue-500/40 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-semibold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
            >
              Réinitialiser la structure
            </button>
          )}
        </div>
      );
    }
    if (resolvedSections.length > 0 && resolvedSections.every((r) => r.isHidden || r.section.hidden)) {
      return (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#141418]/70 px-4 py-8 text-center space-y-3 text-xs text-slate-600 dark:text-gray-400">
          <p>Toutes les sections de ce chant sont actuellement masquées.</p>
          {canEditSectionStructure && (
            <button
              type="button"
              onClick={handleRevealAllSections}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-semibold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer"
            >
              Réafficher toutes les sections
            </button>
          )}
        </div>
      );
    }
    return renderSongSections(
      resolvedSections.map((r) => r.section),
      visualChordTransposeSemitones,
      false,
      catalogBaseKey,
      resolvedSections.map((r) => r.sourceIndex)
    );
  }, [
    parsedData,
    resolvedSections,
    renderSongSections,
    visualChordTransposeSemitones,
    catalogBaseKey,
    isSetlistMode,
    canManageSetlists,
    canEditSectionStructure,
    handleResetSectionStructure,
    handleRevealAllSections,
  ]);

  const renderedBilingualOriginalSections = useMemo(() => {
    if (!isBilingualMode || !parsedData) return null;
    return renderSongSections(
      resolvedSections.map((r) => r.section),
      visualChordTransposeSemitones,
      false,
      catalogBaseKey,
      resolvedSections.map((r) => r.sourceIndex)
    );
  }, [isBilingualMode, parsedData, resolvedSections, renderSongSections, visualChordTransposeSemitones, catalogBaseKey]);

  const translatedOffset = useMemo(() => {
    if (!translatedSong || !parsedTranslatedData) return 0;
    return ((getSemitoneDifference((parsedTranslatedData.key || translatedSong.key || catalogBaseKey), effectiveBaseKey) - effectiveCapo) % 12 + 12) % 12;
  }, [translatedSong, parsedTranslatedData, catalogBaseKey, effectiveBaseKey, effectiveCapo]);

  const renderedBilingualTranslatedSections = useMemo(() => {
    if (!isBilingualMode || !translatedSong || !parsedTranslatedData) return null;
    return renderSongSections(
      parsedTranslatedData.sections,
      translatedOffset,
      true,
      parsedTranslatedData.key || translatedSong.key || catalogBaseKey
    );
  }, [isBilingualMode, translatedSong, parsedTranslatedData, renderSongSections, translatedOffset, catalogBaseKey]);

  if (!song || !parsedData) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center text-slate-600 dark:text-slate-400">
        <Music className="w-16 h-16 mx-auto mb-4 text-slate-500 dark:text-slate-600" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Aucun chant sélectionné</h2>
        <p className="text-xs text-slate-500 mt-2 mb-6">
          Sélectionnez un chant dans le répertoire pour l'afficher en mode scène.
        </p>
        <button
          onClick={() => setActiveTab('repertoire')}
          className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shadow-lg transition-all"
        >
          Parcourir le répertoire
        </button>
      </div>
    );
  }

  // Theme backgrounds
  const themeClasses = effectiveTheme === 'light'
    ? 'bg-[#EDF1F5] dark:bg-[#F4F6F9] text-slate-900'
    : 'bg-[#F4F6F9] dark:bg-[#0A0A0B] text-slate-900 dark:text-[#E0E0E0]';

  const isEmbedded = Boolean(propSong || setlistId || onBack);
  const containerClasses = isEmbedded
    ? 'relative flex-1 w-full h-full min-h-0'
    : (isFullscreen ? 'fixed inset-0 top-0 pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)] z-50' : 'fixed inset-0 top-[var(--app-header-offset)] pl-[var(--safe-left)] pr-[var(--safe-right)] z-30');

  const renderKeyMenuSheet = () => (
    <SongReaderKeyMenuSheet
      baseKey={baseKey}
      canEditSharedKey={canEditSharedKey}
      capoStorageKey={capoStorageKey}
      catalogBaseKey={catalogBaseKey}
      currentSetlist={currentSetlist}
      defaultBaseKey={defaultBaseKey}
      defaultBaseKeyDisplay={defaultBaseKeyDisplay}
      handleSetBaseKey={handleSetBaseKey}
      hasPersonalKey={hasPersonalKey}
      isGuest={isGuest}
      isSetlistMode={isSetlistMode}
      isSongOriginallyMinor={isSongOriginallyMinor}
      keyEditScope={keyEditScope}
      keyPopoverStyle={keyPopoverStyle}
      setKeyEditScope={setKeyEditScope}
      setPersonalKey={setPersonalKey}
      setShowKeyMenu={setShowKeyMenu}
      setlistOverride={setlistOverride}
      showFeedbackToast={showFeedbackToast}
      showKeyMenu={showKeyMenu}
      song={song}
      updateSetlistSongOverride={updateSetlistSongOverride}
    />
  );

  const renderTempoMenuSheet = (anchor: 'header' | 'dock' = 'header') => (
    <SongReaderTempoMenuSheet
      anchor={anchor}
      baseTempo={baseTempo}
      baseTimeSignature={baseTimeSignature}
      commitTempoInput={commitTempoInput}
      currentBeat={currentMetronomeBeat}
      effectiveTempo={effectiveTempo}
      effectiveTimeSignature={effectiveTimeSignature}
      enableBeatFlash={enableBeatFlash}
      enableBeatVibration={enableBeatVibration}
      handleResetTempoSession={handleResetTempoSession}
      handleSaveTempoSession={handleSaveTempoSession}
      handleSelectTimeSignature={handleSessionSignatureChange}
      handleTapTempo={handleTapTempo}
      handleToggleBeatFlash={handleToggleBeatFlash}
      handleToggleBeatVibration={handleToggleBeatVibration}
      handleToggleMetronome={handleToggleMetronome}
      handleUpdateTempo={handleSessionTempoChange}
      isEditingTempoPopover={isEditingTempoPopover}
      isMetronomePlaying={isMetronomePlaying}
      isSavingTempoSession={isSavingTempoSession}
      isTempoSessionDirty={isTempoSessionDirty}
      setIsEditingTempoPopover={setIsEditingTempoPopover}
      setShowTempoMenu={setShowTempoMenu}
      setTempoInputValue={setTempoInputValue}
      showTempoMenu={showTempoMenu && tempoMenuAnchor === anchor}
      tempoInputRef={tempoInputRef}
      tempoInputValue={tempoInputValue}
      tempoPopoverStyle={tempoPopoverStyle}
      songTitle={song?.title || ''}
      songArtist={song?.artist || ''}
    />
  );

  const renderCapoMenuSheet = () => (
    <SongReaderCapoMenuSheet
      baseKeyDisplay={baseKeyDisplay}
      capoPlayedKey={capoPlayedKey}
      capoPopoverStyle={capoPopoverStyle}
      effectiveCapo={effectiveCapo}
      handleSetCapo={handleSetCapo}
      isGuest={isGuest}
      isSetlistMode={isSetlistMode}
      setShowCapoMenu={setShowCapoMenu}
      showCapoMenu={showCapoMenu}
    />
  );

  return (
    <div 
      data-song-reader-root="true"
      className={`${containerClasses} flex flex-col ${themeClasses} select-none transition-colors print:static print:inset-auto print:top-0 print:w-full print:h-auto print:bg-white print:text-black print:overflow-visible`}
    >

      {/* Progress Bar for Auto-Scroll (GPU-composited scaleX, zero React re-renders per frame) */}
      <div className="no-print w-full h-0.5 bg-[#EDF1F5] dark:bg-[#222224] overflow-hidden">
        <div 
          ref={scrollProgressBarRef}
          className="h-full w-full origin-left bg-blue-600 will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      <SongReaderJumpAndSettings
        activePadSemitone={activePadSemitone}
        activeSectionIdx={activeSectionIdx}
        canEditStructure={canEditSectionStructure}
        canManageSongs={canManageSongs}
        displaySettings={displaySettings}
        effectiveAudioUrl={effectiveAudioUrl}
        effectiveBaseKey={effectiveBaseKey}
        effectiveIsFullscreen={effectiveIsFullscreen}
        effectiveSpotifyUrl={effectiveSpotifyUrl}
        effectiveYoutubeUrl={effectiveYoutubeUrl}
        handleDeleteSection={handleDeleteSection}
        handleDuplicateSection={handleDuplicateSection}
        handleJumpToSection={handleJumpToSection}
        handleRecallSection={handleRecallSection}
        handleResetSectionStructure={handleResetSectionStructure}
        handleResetZoom={handleResetZoom}
        handleRevealAllSections={handleRevealAllSections}
        handleSaveSpotifyUrl={handleSaveSpotifyUrl}
        handleSaveYoutubeUrl={handleSaveYoutubeUrl}
        handleSetZoomPercentage={handleSetZoomPercentage}
        handleToggleFullscreenMode={handleToggleFullscreenMode}
        handleToggleHideSection={handleToggleHideSection}
        hasSectionStructureOverride={hasSectionStructureOverride}
        hasSpotifyEmbed={hasSpotifyEmbed}
        hasYoutubeEmbed={hasYoutubeEmbed}
        isInSetlist={isInSetlist}
        isPadCollapsed={isPadCollapsed}
        isPadPlaying={isPadPlaying}
        isSavingSpotify={isSavingSpotify}
        isSavingYoutube={isSavingYoutube}
        isSetlistStructureMode={Boolean(isSetlistMode && currentSetlist)}
        liveSetlistName={currentSetlist?.name || setlistContextName}
        parsedData={parsedData}
        sectionJumpBarRef={sectionJumpBarRef}
        sectionJumpItems={sectionJumpItems}
        sectionStructureTargetIdx={sectionStructureTargetIdx}
        setSectionStructureTargetIdx={setSectionStructureTargetIdx}
        showSectionStructureSheet={showSectionStructureSheet}
        setShowSectionStructureSheet={setShowSectionStructureSheet}
        setActiveAudioSource={setActiveAudioSource}
        setActiveTab={setActiveTab}
        setEditorReturnTarget={setEditorReturnTarget}
        setIsAudioPlayerMinimized={setIsAudioPlayerMinimized}
        setSelectedSong={setSelectedSong}
        setShowAudioPlayer={setShowAudioPlayer}
        setShowPdfModal={setShowPdfModal}
        setShowSettingsDrawer={setShowSettingsDrawer}
        setShowSpotifyConfig={setShowSpotifyConfig}
        setShowYoutubeConfig={setShowYoutubeConfig}
        setSpotifyInputUrl={setSpotifyInputUrl}
        setYoutubeConfigError={setYoutubeConfigError}
        setYoutubeInputUrl={setYoutubeInputUrl}
        settingsPopoverStyle={settingsPopoverStyle}
        showFeedbackToast={showFeedbackToast}
        showSectionJumpBar={showSectionJumpBar}
        showSettingsDrawer={showSettingsDrawer}
        showSpotifyConfig={showSpotifyConfig}
        showYoutubeConfig={showYoutubeConfig}
        song={song}
        spotifyInputUrl={spotifyInputUrl}
        stageSettings={stageSettings}
        togglePadCollapse={togglePadCollapse}
        toggleSectionJumpBar={toggleSectionJumpBar}
        updateStageSettings={updateStageSettings}
        wakeLock={wakeLock}
        youtubeConfigError={youtubeConfigError}
        youtubeInputUrl={youtubeInputUrl}
        zoomPercentage={zoomPercentage}
      />

      {/* Main Chord & Lyrics Canvas (Stage Reader) */}
      <div 
        ref={containerRef}
        onScroll={handleScroll}
        onTouchStart={handleStageTouchStart}
        onTouchEnd={handleStageTouchEnd}
        onTouchCancel={handleStageTouchCancel}
        data-stage-sheet="true"
        className={`flex-1 overflow-y-auto touch-manipulation ${isWideLayout ? 'px-3 sm:px-6 lg:px-8' : 'px-3 sm:px-8 md:px-12'} pt-1.5 sm:pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-28 ${stageSettings.isAutoScrolling ? 'scroll-auto' : 'scroll-smooth'} print-sheet print:p-0 print:m-0 print:overflow-visible print:h-auto print:w-full print:max-w-none`}
        style={{ 
          lineHeight: displaySettings.typography.lineSpacing,
          scrollBehavior: stageSettings.isAutoScrolling ? 'auto' : undefined
        }}
      >
        <div className={`${isWideLayout ? 'w-full max-w-none' : 'max-w-4xl mx-auto'} print:w-full print:max-w-none`}>
          
          {/* En-tête d'impression spécifique A4 (Invisible à l'écran, actif uniquement à l'impression papier) */}
          <div className="hidden print:block w-full mb-4 pb-3 border-b-2 border-neutral-900 break-inside-avoid text-black">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-black leading-tight">
                  {stripParentheses(parsedData.title || song.title)}
                </h1>
                {(song.artist || (metaVis.album !== false && (song.album || parsedData.album))) && (
                  <p className="text-sm font-semibold text-neutral-700 italic mt-0.5">
                    {[
                      song.artist,
                      metaVis.album !== false ? (song.album || parsedData.album || '').trim() : ''
                    ].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              {isInSetlist && (currentSetlist?.name || setlistContextName) && (
                <div className="text-right shrink-0">
                  <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider">
                    {setlistContextName || currentSetlist?.name}
                  </span>
                  {setlistPosition && (
                    <span className="text-xs text-neutral-600 ml-1.5 font-mono">
                      (Chant {setlistPosition.current}/{setlistPosition.total})
                    </span>
                  )}
                  {effectiveSetlistDirectorName && (
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      Direction : <span className="font-semibold text-neutral-900">{effectiveSetlistDirectorName}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Badges métadonnées formatés pour papier A4 */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2.5 pt-2 border-t border-neutral-300 text-xs text-neutral-900">
              <div className="flex items-center gap-1">
                <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Tonalité :</span>
                <span className="font-mono font-bold text-black text-sm">{baseKeyDisplay}</span>
              </div>
              {effectiveCapo > 0 && (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Capo :</span>
                  <span className="font-mono font-bold text-black">{effectiveCapo}</span>
                  {capoPlayedKey && (
                    <span className="text-neutral-600 font-mono text-[11px]">(Joué {capoPlayedKey})</span>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1">
                <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Tempo :</span>
                <span className="font-mono font-bold text-black">{effectiveTempo ? `${effectiveTempo} BPM` : '—'}</span>
              </div>
              {(song.timeSignature || parsedData.timeSignature) && (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Mesure :</span>
                  <span className="font-mono font-bold text-black">{song.timeSignature || parsedData.timeSignature}</span>
                </div>
              )}
              <div
                className="flex items-center gap-1"
                title={isDefaultDuration ? 'Durée non renseignée' : `Durée : ${effectiveDuration}`}
              >
                <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Durée :</span>
                <span className="font-mono tabular-nums font-bold text-black">{isDefaultDuration ? '—' : effectiveDuration}</span>
              </div>
              {effectiveSongLeadName && (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Lead :</span>
                  <span className="text-neutral-900 font-semibold">{effectiveSongLeadName}</span>
                </div>
              )}
              {song.language && (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Langue :</span>
                  <span className="text-neutral-900 font-medium">{song.language}</span>
                </div>
              )}
            </div>

            {/* Note / consigne si présente */}
            {metaVis.notes && effectiveNotes && (
              <div className="mt-2 text-xs italic text-neutral-800 bg-neutral-100 p-2 rounded border border-neutral-300">
                <strong className="not-italic font-semibold text-neutral-900 mr-1">Note :</strong>
                {effectiveNotes}
              </div>
            )}
          </div>

          <SongReaderHeaderToolbar
            baseKeyDisplay={baseKeyDisplay}
            calculatePopoverPos={calculatePopoverPos}
            canManageSetlistKeys={canManageSetlistKeys}
            canManageSongs={canManageSongs}
            capoButtonRef={capoButtonRef}
            capoPlayedKey={capoPlayedKey}
            currentSetlist={currentSetlist}
            defaultBaseKeyDisplay={defaultBaseKeyDisplay}
            displaySettings={displaySettings}
            effectiveCapo={effectiveCapo}
            effectiveDuration={effectiveDuration}
            effectiveNotes={effectiveNotes}
            effectiveSongLeadName={effectiveSongLeadName}
            effectiveTempo={effectiveTempo}
            effectiveYoutubeUrl={effectiveYoutubeUrl}
            handleReplaceCurrentSongInSetlist={handleReplaceCurrentSongInSetlist}
            handleResetModulations={handleResetModulations}
            handleViewOnlyVersion={handleViewOnlyVersion}
            hasAudioLink={hasAudioLink}
            hasModulations={hasModulations}
            hasPersonalKey={hasPersonalKey}
            isDefaultDuration={isDefaultDuration}
            isGuest={isGuest}
            isHeaderCollapsed={isHeaderCollapsed}
            isInSetlist={isInSetlist}
            isMetronomePlaying={isMetronomePlaying}
            isSetlistMode={isSetlistMode}
            keyButtonRef={keyButtonRef}
            linkedVersions={linkedVersions}
            metaVis={metaVis}
            parsedData={parsedData}
            renderCapoMenuSheet={renderCapoMenuSheet}
            renderKeyMenuSheet={renderKeyMenuSheet}
            renderTempoMenuSheet={renderTempoMenuSheet}
            setCapoPopoverStyle={setCapoPopoverStyle}
            setIsAudioPlayerMinimized={setIsAudioPlayerMinimized}
            setIsEditingTempoPopover={setIsEditingTempoPopover}
            setKeyEditScope={setKeyEditScope}
            setKeyPopoverStyle={setKeyPopoverStyle}
            setShowAudioPlayer={setShowAudioPlayer}
            setShowCapoMenu={setShowCapoMenu}
            setShowKeyMenu={setShowKeyMenu}
            setShowLanguageMenu={setShowLanguageMenu}
            setShowLanguageModal={setShowLanguageModal}
            setShowSetlistVersionModal={setShowSetlistVersionModal}
            setShowSettingsDrawer={setShowSettingsDrawer}
            setShowShortcutsModal={setShowShortcutsModal}
            setShowTempoMenu={setShowTempoMenu}
            setShowZoomMenu={setShowZoomMenu}
            setTempoPopoverStyle={setTempoPopoverStyle}
            showAudioPlayer={showAudioPlayer}
            showCapoMenu={showCapoMenu}
            showKeyMenu={showKeyMenu}
            showLanguageMenu={showLanguageMenu}
            showSettingsDrawer={showSettingsDrawer}
            showTempoMenu={showTempoMenu}
            song={song}
            tempoButtonRef={tempoButtonRef}
            toggleHeaderCollapsed={toggleHeaderCollapsed}
            updateSong={updateSong}
            wakeLock={wakeLock}
          />

          {/* Compact Chord Diagrams Strip (Top) */}
          {stageSettings.showChordDiagrams && (stageSettings.chordDiagramPosition || 'top') === 'top' && (
            <ChordDiagramStrip
              chords={allSongChords}
              instrument={stageSettings.chordDiagramInstrument || 'guitar'}
              notation={stageSettings.notation}
              capo={effectiveCapo}
              position="top"
              layout={stageSettings.chordDiagramLayout || 'carousel'}
              onOpenChord={handleOpenChordBubble}
            />
          )}

        {/* Structured ChordPro Sections : Standard ou Mode Bilingue */}
        {!isBilingualMode ? (
          <div 
            className={`${getColumnsGridClass(numColumns)} ${numColumns > 1 ? 'print:grid print:grid-cols-2 print:gap-x-6 print:gap-y-3' : 'print:flex print:flex-col print:gap-3'}`}
            style={{ 
              gap: `${currentSectionSpacing}px`, 
              rowGap: `${currentSectionSpacing}px` 
            }}
          >
            {renderedMainSections}
          </div>
        ) : (
          <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 items-start">
            {/* Colonne GAUCHE : Version Normale */}
            <div className="w-full flex flex-col space-y-3">
              <div className="sticky top-0 z-10 py-2 px-3 rounded-xl bg-slate-50/95 dark:bg-[#141418]/95 backdrop-blur-md border border-blue-500/30 flex items-center justify-between text-xs shadow-md">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${getLanguageMeta(song.language).badgeClass}`}>
                    {getLanguageMeta(song.language).code}
                  </span>
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white text-xs truncate block">
                      {stripParentheses(parsedData.title || song.title)}
                    </span>
                    <span className="text-[10px] text-blue-700 dark:text-blue-300 font-medium">
                      Version normale ({getLanguageMeta(song.language).name})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-md border border-blue-500/40">
                    Tonalité {baseKeyDisplay}
                  </span>
                </div>
              </div>

              <div 
                className="w-full flex flex-col"
                style={{ 
                  gap: `${currentSectionSpacing}px`, 
                  rowGap: `${currentSectionSpacing}px` 
                }}
              >
                {renderedBilingualOriginalSections}
              </div>
            </div>

            {/* Colonne DROITE : Version Traduite */}
            <div className="w-full flex flex-col space-y-3">
              {translatedSong && parsedTranslatedData ? (
                <>
                  <div className="sticky top-0 z-10 py-2 px-3 rounded-xl bg-slate-50/95 dark:bg-[#151522]/95 backdrop-blur-md border border-indigo-500/40 flex items-center justify-between text-xs shadow-md">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${getLanguageMeta(translatedSong.language).badgeClass}`}>
                        {getLanguageMeta(translatedSong.language).code}
                      </span>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white text-xs truncate block">
                          {stripParentheses(parsedTranslatedData.title || translatedSong.title)}
                        </span>
                        <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium">
                          Version traduite ({getLanguageMeta(translatedSong.language).name})
                          {alignedTranslationResult?.wasRealigned && (
                            <span className="ml-1.5 text-emerald-700 dark:text-emerald-300">• Structure alignée</span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {linkedVersions.length > 1 && (
                        <AppSelect
                          value={translatedSong.id}
                          onChange={setSelectedTranslatedSongId}
                          ariaLabel="Changer de version traduite"
                          title="Changer de version traduite"
                          className="max-w-[180px]"
                          menuAlign="right"
                          menuMinWidth={210}
                          options={linkedVersions.map((lv) => {
                            const meta = getLanguageMeta(lv.language);
                            return {
                              value: lv.id,
                              label: `${meta.code} - ${lv.title}`
                            };
                          })}
                          triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C26] border border-indigo-500/40 hover:border-indigo-500/70 rounded-lg px-2 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-200"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setShowAddTranslationModal(true)}
                        className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222232] hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 transition-colors cursor-pointer"
                        title="Ajouter ou lier une autre version traduite"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsBilingualMode(false)}
                        className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                        title="Quitter la vue bilingue"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div 
                    className="w-full flex flex-col"
                    style={{ 
                      gap: `${currentSectionSpacing}px`, 
                      rowGap: `${currentSectionSpacing}px` 
                    }}
                  >
                    {renderedBilingualTranslatedSections}
                  </div>
                </>
              ) : (
                /* Card pour ajouter/lier la version traduite */
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-[#14141A] border border-indigo-500/30 shadow-xl space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-300 dark:border-[#242432]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Ajouter la version traduite</h4>
                        <p className="text-[11px] text-slate-600 dark:text-gray-400">Présentez la version normale à gauche et la traduction ici à droite</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBilingualMode(false)}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
                      title="Quitter la vue bilingue"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {/* 1. Lier un chant existant */}
                    <div className="p-3 rounded-xl bg-[#EDF1F5] dark:bg-[#181822] border border-slate-300 dark:border-[#282838] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                          1. Lier un chant existant du répertoire
                        </span>
                        <span className="text-[10px] text-gray-500">Recherche rapide</span>
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Rechercher par titre ou langue..."
                          value={bilingualSearchQuery}
                          onChange={(e) => setBilingualSearchQuery(e.target.value)}
                          className="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                        {availableSongsToLinkBilingual.length === 0 ? (
                          <div className="text-center py-3 text-[11px] text-gray-500">
                            Aucun chant correspondant disponible
                          </div>
                        ) : (
                          availableSongsToLinkBilingual.map((item) => {
                            const lMeta = getLanguageMeta(item.language);
                            return (
                              <div
                                key={item.id}
                                className="p-2 rounded-lg bg-white dark:bg-[#121218] hover:bg-slate-200/70 dark:hover:bg-[#1A1A24] border border-slate-300 dark:border-[#262634] flex items-center justify-between gap-2 text-xs transition-colors"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lMeta.badgeClass}`}>
                                    {lMeta.code}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.title}</div>
                                    <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">{item.artist || 'Auteur inconnu'} • {lMeta.name}</div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleLinkExistingAsTranslation(item.id)}
                                  className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors shrink-0 shadow-xs cursor-pointer"
                                >
                                  Afficher
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* 2. Créer une nouvelle version traduite */}
                    {canManageSongs && (
                      <form onSubmit={handleCreateNewTranslationFromReader} className="p-3 rounded-xl bg-[#EDF1F5] dark:bg-[#181822] border border-slate-300 dark:border-[#282838] space-y-2.5">
                        <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block">
                          2. Ou créer une nouvelle version traduite
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-medium text-slate-600 dark:text-gray-400 block mb-1">Langue cible</label>
                            <AppSelect
                              value={bilingualNewLang}
                              onChange={setBilingualNewLang}
                              ariaLabel="Langue cible"
                              options={PRESET_LANGUAGES.filter(l => l.name.toLowerCase() !== song.language?.toLowerCase()).map((lang) => ({
                                value: lang.name,
                                label: `${lang.name} (${lang.code})`
                              }))}
                              triggerClassName="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-slate-600 dark:text-gray-400 block mb-1">Titre de la nouvelle version</label>
                            <input
                              type="text"
                              placeholder={`${song.title} - ${bilingualNewLang}`}
                              value={bilingualNewTitle}
                              onChange={(e) => setBilingualNewTitle(e.target.value)}
                              className="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={isCreatingTranslation}
                          className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isCreatingTranslation ? 'Création en cours...' : 'Créer et afficher à droite'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

          {/* Compact Chord Diagrams Strip (Bottom) */}
          {stageSettings.showChordDiagrams && stageSettings.chordDiagramPosition === 'bottom' && (
            <ChordDiagramStrip
              chords={allSongChords}
              instrument={stageSettings.chordDiagramInstrument || 'guitar'}
              notation={stageSettings.notation}
              capo={effectiveCapo}
              position="bottom"
              layout={stageSettings.chordDiagramLayout || 'carousel'}
              onOpenChord={handleOpenChordBubble}
            />
          )}

          {/* Song Sheet Legal Footer: CCLI & Copyright */}
          {((metaVis.ccli && effectiveCcli) || (metaVis.copyright && effectiveCopyright)) && (
            <div className="mt-8 pt-4 border-t border-slate-200 dark:border-[#222226] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600 dark:text-gray-400 print:text-neutral-600 print:border-neutral-300 print:mt-4 print:pt-2 print:break-inside-avoid">
              {metaVis.copyright && effectiveCopyright && (
                <div className="flex items-center gap-2 text-slate-600 dark:text-gray-400 min-w-0 print:text-neutral-600">
                  <Copyright className="w-3.5 h-3.5 text-gray-500 shrink-0 print:text-neutral-600" />
                  <span className="truncate">{effectiveCopyright}</span>
                </div>
              )}
              {metaVis.ccli && effectiveCcli && (
                <div className="flex items-center gap-2 shrink-0 sm:ml-auto print:text-neutral-600">
                  <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 print:text-neutral-600" />
                  <span>
                    Chant CCLI N°{' '}
                    <a
                      href={`https://songselect.ccli.com/Songs/${effectiveCcli.replace(/\D/g, '') || effectiveCcli}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-bold text-blue-600 dark:text-blue-400 hover:underline print:text-neutral-900"
                    >
                      {effectiveCcli}
                    </a>
                  </span>
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Full-screen opacity beat flash overlay (silent fallback for iPhone/iPad/tablets) */}
      <div
        aria-hidden="true"
        className={`no-print fixed inset-0 pointer-events-none z-50 transition-opacity duration-75 ${
          beatFlashState.active
            ? beatFlashState.isAccent
              ? 'bg-amber-400/25 opacity-100'
              : 'bg-emerald-400/15 opacity-100'
            : 'bg-emerald-400/15 opacity-0'
        }`}
      />

      {showTempoMenu && tempoMenuAnchor === 'dock' && renderTempoMenuSheet('dock')}

      <SongReaderStageDock
        containerRef={containerRef}
        dockProgressBarRef={dockProgressBarRef}
        dockRef={dockRef}
        effectiveDuration={effectiveDuration}
        effectiveTempo={effectiveTempo}
        handleToggleAutoScroll={handleToggleAutoScroll}
        handleToggleMetronome={handleToggleMetronome}
        hasNext={hasNext}
        hasPrev={hasPrev}
        isAudioPlayerMinimized={isAudioPlayerMinimized}
        isDefaultDuration={isDefaultDuration}
        isDockFocusedOrHovered={isDockFocusedOrHovered}
        isDockIdle={isDockIdle}
        isMetronomeBeatPulse={isMetronomeBeatPulse}
        isMetronomePlaying={isMetronomePlaying}
        isSpeedMenuOpen={isSpeedMenuOpen}
        onNext={onNext}
        onOpenMetronomeSettings={handleOpenMetronomeSettingsFromDock}
        onPrev={onPrev}
        remainingTimeLabel={remainingTimeLabel}
        scrollSpeedMultiplier={scrollSpeedMultiplier}
        setIsDockFocusedOrHovered={setIsDockFocusedOrHovered}
        setIsSpeedMenuOpen={setIsSpeedMenuOpen}
        setScrollSpeedMultiplier={setScrollSpeedMultiplier}
        setlistPosition={setlistPosition}
        showAudioPlayer={showAudioPlayer}
        showBackToTop={showBackToTop}
        stageSettings={stageSettings}
        wakeDock={wakeDock}
      />

      <SongReaderModalsAndPlayer
        activeAudioSource={activeAudioSource}
        allSongChords={allSongChords}
        availableSongsToLinkBilingual={availableSongsToLinkBilingual}
        bilingualNewLang={bilingualNewLang}
        bilingualNewTitle={bilingualNewTitle}
        bilingualSearchQuery={bilingualSearchQuery}
        canManageSongs={canManageSongs}
        chordModalData={chordModalData}
        currentSetlist={currentSetlist}
        effectiveAudioUrl={effectiveAudioUrl}
        effectiveCapo={effectiveCapo}
        effectiveSpotifyUrl={effectiveSpotifyUrl}
        effectiveYoutubeUrl={effectiveYoutubeUrl}
        feedbackToast={feedbackToast}
        handleAddAfterCurrentSongInSetlist={handleAddAfterCurrentSongInSetlist}
        handleCreateNewTranslationFromReader={handleCreateNewTranslationFromReader}
        handleLinkExistingAsTranslation={handleLinkExistingAsTranslation}
        handleReplaceCurrentSongInSetlist={handleReplaceCurrentSongInSetlist}
        handleViewOnlyVersion={handleViewOnlyVersion}
        hasSpotifyEmbed={hasSpotifyEmbed}
        isAudioPlayerMinimized={isAudioPlayerMinimized}
        isCreatingTranslation={isCreatingTranslation}
        isInSetlist={isInSetlist}
        parsedData={parsedData}
        setActiveAudioSource={setActiveAudioSource}
        setBilingualNewLang={setBilingualNewLang}
        setBilingualNewTitle={setBilingualNewTitle}
        setBilingualSearchQuery={setBilingualSearchQuery}
        setChordModalData={setChordModalData}
        setIsAudioPlayerMinimized={setIsAudioPlayerMinimized}
        setIsBilingualMode={setIsBilingualMode}
        setShowAddTranslationModal={setShowAddTranslationModal}
        setShowAudioPlayer={setShowAudioPlayer}
        setShowLanguageModal={setShowLanguageModal}
        setShowPdfModal={setShowPdfModal}
        setShowSetlistVersionModal={setShowSetlistVersionModal}
        showAddTranslationModal={showAddTranslationModal}
        showAudioPlayer={showAudioPlayer}
        showFeedbackToast={showFeedbackToast}
        showLanguageModal={showLanguageModal}
        showPdfModal={showPdfModal}
        showSetlistVersionModal={showSetlistVersionModal}
        song={song}
        songs={songs}
        stageSettings={stageSettings}
      />

      {quickEditSectionIndex !== null && song && canManageSongs && (
        <React.Suspense fallback={null}>
          <QuickSectionEditModal
            song={song}
            sectionIndex={quickEditSectionIndex}
            onClose={() => setQuickEditSectionIndex(null)}
            onOpenInEditor={handleOpenSectionInEditor}
          />
        </React.Suspense>
      )}

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        mode="stage"
      />
    </div>
  );
};
