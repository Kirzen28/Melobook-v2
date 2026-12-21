import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { NotationSystem, Song } from '../types';
import { 
  parseChordPro, 
  transposeChord, 
  NOTATION_SYSTEM_OPTIONS,
  metronome,
  updateSectionRepeatInChordPro,
  updateSectionMetaInChordPro,
  getVocalBadgeStyle,
  DEFAULT_SONG_DURATION,
  DEFAULT_SONG_DURATION_SECONDS,
  resolveSongDurationInfo,
  parseDurationToSeconds,
  formatSecondsToMinutes,
  formatDurationToMMSS,
  LATIN_NOTES,
  getSemitoneDifference,
  transposeChordProText,
  stripParentheses,
  parseTimeSignatureToBeats,
  getYouTubeEmbedUrl,
  normalizeYouTubeUrl,
  syncYoutubeDirectiveInChordPro,
  fetchYouTubeDuration,
  getSpotifyEmbedUrl,
  isDirectAudioUrl,
  isChordGridToken,
  parseStrumToken,
  StrumStep
} from '../utils/chordUtils';
import { cacheSongInWorker } from '../utils/pwaCache';
import { getSectionColor, getSectionBorderStyles, getReadableChordColor } from '../utils/displayDefaults';
import { computeScrollMetrics } from '../utils/scrollProgress';
import { 
  requestFullscreenSafe, 
  exitFullscreenSafe, 
  addFullscreenChangeListener 
} from '../utils/fullscreen';
import { MidiStatusIndicator } from './MidiStatusIndicator';
import { useMidi } from '../context/MidiContext';
import { VocalArrangementSelector } from './editor/VocalArrangementSelector';
import { KeySelectorKeypad } from './KeySelectorKeypad';
import { AppSelect } from './AppSelect';
import { metronomeAudio } from '../utils/metronomeAudio';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { resolveSetlistSongLead } from '../utils/planningUtils';
import {
  advanceRepeatPass,
  clampRepeatPass,
  clampSectionRepeat,
  computeUpdatedSectionRepeatsOverride,
} from '../utils/sectionRepeatUtils';
import { SectionRepeatSelector } from './SectionRepeatSelector';
import {
  DOCK_IDLE_DELAY_MS,
  MAX_SCROLL_SPEED,
  MIN_SCROLL_SPEED,
  SCROLL_SPEED_PRESETS,
  clampScrollSpeed,
  formatRemainingScrollTime,
  resolveHorizontalSwipeDirection,
  stepScrollSpeed,
} from '../utils/stageDockUtils';
import {
  buildSectionJumpItems,
  findActiveSectionIndex,
} from '../utils/sectionJumpUtils';
import { ResponsivePopoverSheet } from './ResponsivePopoverSheet';
import {
  readScopedStoragePref,
  writeScopedStoragePref,
} from '../utils/viewPrefsUtils';
import { EDITOR_FOCUS_SECTION_KEY } from '../utils/visualEditorUtils';
import { 
  Play, 
  Pause, 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  Minimize2, 
  RectangleVertical,
  Eye, 
  EyeOff, 
  Type, 
  Columns, 
  Gauge, 
  Volume2, 
  VolumeX, 
  Settings2, 
  Music, 
  Music2,
  FileEdit,
  FileText,
  ArrowUp,
  Sparkles,
  Tag,
  FileDown,
  X,
  Check,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  Trash2,
  Clock,
  Layers,
  Globe,
  ZoomIn,
  ZoomOut,
  SlidersHorizontal,
  RefreshCw,
  ArrowRight,
  Zap,
  Shield,
  Copyright,
  Radio,
  Tv,
  Search,
  ExternalLink,
  Pencil,
  Disc,
  Share2,
  User,
  Users,
  RotateCcw,
  Keyboard,
  Sun
} from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock';
import { shouldIgnoreShortcutEvent } from '../utils/keyboardShortcuts';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { getPersonalSongStorageKey } from '../utils/personalMusicSettings';
import { 
  buildPresentationSlides, 
  broadcastPresentationState, 
  listenForSyncRequests, 
  subscribeToPresentation 
} from '../utils/presentationUtils';
import { SetlistPdfModal } from './SetlistPdfModal';
import { ChordModal } from './ChordModal';
import { LanguageVersionModal } from './LanguageVersionModal';

const QuickSectionEditModal = React.lazy(() =>
  import('./QuickSectionEditModal').then(m => ({ default: m.QuickSectionEditModal }))
);
import { PadControl } from './PadControl';
import { padAudio, CHROMATIC_NOTES } from '../utils/padAudio';
import { PRESET_LANGUAGES, getLanguageMeta, getLinkedSongVersions } from '../utils/languageUtils';
import { alignSongAndTranslation } from '../services/songAlignmentService';
import { DEFAULT_SONG_METADATA_VISIBILITY } from '../utils/displayDefaults';

const PRESET_VOCAL_ROLES = [
  'Unisson', 
  'Lead', 
  '2e voix', 
  '3e voix', 
  'Soprano', 
  'Alto', 
  'Ténor', 
  'Basse', 
  'Chœur', 
  'Tous', 
  'Harmonie', 
  'Duo', 
  'Femmes', 
  'Hommes', 
  'A cappella'
];

const MAJOR_KEYS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
const MINOR_KEYS = ['Cm', 'C#m', 'Dbm', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gbm', 'Gm', 'G#m', 'Abm', 'Am', 'A#m', 'Bbm', 'Bm'];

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
    setRemainingTimeLabel(formatRemainingScrollTime(songDurationSecondsRef.current, scrollSpeedRef.current, 0));
  }, [song?.id]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const scrollProgressBarRef = useRef<HTMLDivElement>(null);
  const dockProgressBarRef = useRef<HTMLDivElement>(null);
  const scrollRatioRef = useRef<number>(0);
  const songDurationSecondsRef = useRef<number>(DEFAULT_SONG_DURATION_SECONDS);
  const scrollSpeedRef = useRef<number>(1);
  const [remainingTimeLabel, setRemainingTimeLabel] = useState<string>(() =>
    formatRemainingScrollTime(DEFAULT_SONG_DURATION_SECONDS, 1, 0)
  );

  const updateScrollProgressUI = useCallback((scrollTop: number, scrollHeight: number, clientHeight: number) => {
    const metrics = computeScrollMetrics(scrollTop, scrollHeight, clientHeight);
    scrollRatioRef.current = metrics.ratio;
    if (scrollProgressBarRef.current) {
      scrollProgressBarRef.current.style.transform = `scaleX(${metrics.ratio})`;
    }
    if (dockProgressBarRef.current) {
      dockProgressBarRef.current.style.transform = `scaleX(${metrics.ratio})`;
    }
    const nextRemaining = formatRemainingScrollTime(
      songDurationSecondsRef.current,
      scrollSpeedRef.current,
      metrics.ratio
    );
    setRemainingTimeLabel(prev => (prev === nextRemaining ? prev : nextRemaining));
    setShowBackToTop(prev => (prev === metrics.shouldShowBackToTop ? prev : metrics.shouldShowBackToTop));
  }, []);

  const wakeLock = useWakeLock(stageSettings.keepScreenAwake !== false);

  // Interactive Chord Library Modal State
  const [chordModalData, setChordModalData] = useState<{
    isOpen: boolean;
    chord: string;
  }>({
    isOpen: false,
    chord: 'C'
  });


  // Minimalist Metadata Pop-up Modals States
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showTempoModal, setShowTempoModal] = useState(false);
  const [tempoModalValue, setTempoModalValue] = useState<number>(song?.tempo || 100);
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
  
  const hasSetlistOverrides = Boolean(
    setlistOverride && (
      setlistOverride.key !== undefined ||
      setlistOverride.tempo !== undefined ||
      setlistOverride.duration !== undefined ||
      setlistOverride.notes !== undefined ||
      (setlistOverride.sectionRepeats && Object.keys(setlistOverride.sectionRepeats).length > 0)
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
  const handleStageTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="dialog"], [role="menu"], .overflow-x-auto')) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  }, []);
  const handleStageTouchEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    if (!(hasPrev && onPrev) && !(hasNext && onNext)) return;
    const touch = e.changedTouches[0];
    const dir = resolveHorizontalSwipeDirection(
      touch.clientX - start.x,
      touch.clientY - start.y,
      Date.now() - start.t
    );
    if (dir === 'next' && hasNext && onNext) onNext();
    else if (dir === 'prev' && hasPrev && onPrev) onPrev();
  }, [hasNext, hasPrev, onNext, onPrev]);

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

  const sectionJumpItems = useMemo(
    () => buildSectionJumpItems(parsedData?.sections, setlistOverride?.sectionRepeats),
    [parsedData?.sections, setlistOverride?.sectionRepeats]
  );

  useEffect(() => {
    setActiveSectionIdx(0);
  }, [song?.id]);

  const updateActiveSectionFromScroll = useCallback((scrollTop: number) => {
    const container = containerRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>('[data-primary-section="true"]');
    if (cards.length < 2) return;
    const containerTop = container.getBoundingClientRect().top;
    const tops: number[] = [];
    cards.forEach((card) => {
      tops.push(card.getBoundingClientRect().top - containerTop + scrollTop);
    });
    const nextIdx = findActiveSectionIndex(tops, scrollTop, 96);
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
  }, []);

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
      await linkSongs(song.id, targetSongId);
      setSelectedTranslatedSongId(targetSongId);
      setShowAddTranslationModal(false);
      showFeedbackToast('Version traduite liée avec succès !');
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
  const effectiveTempo = setlistOverride?.bpm || setlistOverride?.tempo || song?.bpm || song?.tempo || parsedData?.tempo || 120;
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
    songDurationSecondsRef.current = songDurationSeconds;
    scrollSpeedRef.current = scrollSpeedMultiplier;
    const nextLabel = formatRemainingScrollTime(songDurationSeconds, scrollSpeedMultiplier, scrollRatioRef.current);
    setRemainingTimeLabel(prev => (prev === nextLabel ? prev : nextLabel));
  }, [songDurationSeconds, scrollSpeedMultiplier]);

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
  const [inlineDurationValue, setInlineDurationValue] = useState<string>(DEFAULT_SONG_DURATION);
  const [inlineTempoValue, setInlineTempoValue] = useState<string>('120');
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

  // État du métronome et du flash écran
  const [isMetronomePlaying, setIsMetronomePlaying] = useState<boolean>(() => metronome.getIsPlaying());
  const [enableScreenFlash, setEnableScreenFlash] = useState<boolean>(() => {
    return readScopedStoragePref('songbook_metronome_flash', prefUid) === 'true';
  });
  const [flashActive, setFlashActive] = useState<'accent' | 'beat' | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);
  const enableScreenFlashRef = useRef<boolean>(enableScreenFlash);
  const loadedFlashPrefsScopeRef = useRef<string>(prefUid || 'guest');

  // Édition directe du tempo dans le popover "Réglage du tempo"
  const [isEditingTempoPopover, setIsEditingTempoPopover] = useState(false);
  const [tempoInputValue, setTempoInputValue] = useState(String(effectiveTempo));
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
      await updateSong(song.id, { spotifyUrl: clean });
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
      await updateSong(song.id, updates);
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
    if (showTempoMenu) {
      const update = () => setTempoPopoverStyle(calculatePopoverPos(tempoButtonRef.current));
      update();
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, true);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update, true);
      };
    }
  }, [showTempoMenu, isHeaderCollapsed]);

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
    setInlineTempoValue(String(effectiveTempo));
  }, [effectiveTempo]);

  const handleCommitTempo = async () => {
    const parsed = parseInt(inlineTempoValue, 10);
    if (!isNaN(parsed)) {
      const clamped = Math.max(30, Math.min(260, parsed));
      setInlineTempoValue(String(clamped));
      await handleUpdateTempo(clamped);
    } else {
      setInlineTempoValue(String(effectiveTempo));
    }
  };

  const handleSetDurationCustom = async (newDuration: string) => {
    if (!song) return;
    const formatted = formatDurationToMMSS(newDuration.trim() || DEFAULT_SONG_DURATION);
    setInlineDurationValue(formatted);
    if (isSetlistMode && currentSetlist) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { duration: formatted });
    } else {
      await updateSong(song.id, { duration: formatted, durationMode: 'custom' });
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, duration: formatted, durationMode: 'custom' });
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
    setInlineDurationValue(nextDuration || DEFAULT_SONG_DURATION);
    if (isSetlistMode && currentSetlist) {
      await updateSetlistSongOverride(currentSetlist.id, song.id, { duration: nextDuration || DEFAULT_SONG_DURATION });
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
  const [repeatPassCounts, setRepeatPassCounts] = useState<Record<number, number>>({});
  useEffect(() => {
    setRepeatPassCounts({});
  }, [song?.id]);

  const handleAdvanceRepeatPass = useCallback((sectionIdx: number, totalRepeats: number) => {
    setRepeatPassCounts((prev) => {
      const nextVal = advanceRepeatPass(prev[sectionIdx] || 0, totalRepeats);
      if (nextVal === 0) {
        if (!(sectionIdx in prev)) return prev;
        const copy = { ...prev };
        delete copy[sectionIdx];
        return copy;
      }
      return { ...prev, [sectionIdx]: nextVal };
    });
  }, []);
  const hasActiveRepeatPasses = useMemo(
    () => Object.values<number>(repeatPassCounts).some((count) => count > 0),
    [repeatPassCounts]
  );
  const handleResetRepeatPasses = useCallback(() => {
    setRepeatPassCounts({});
  }, []);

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
    } else {
      await updateSong(song.id, { tempo: clamped });
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, tempo: clamped });
      }
    }

    metronome.setBpm(clamped);
  };

  // Tap Tempo logic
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
      handleUpdateTempo(clampedBpm);
    }
  };

  // Synchronisation avec la préférence du flash écran
  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedFlashPrefsScopeRef.current !== scope) {
      loadedFlashPrefsScopeRef.current = scope;
      const saved = readScopedStoragePref('songbook_metronome_flash', prefUid) === 'true';
      enableScreenFlashRef.current = saved;
      setEnableScreenFlash(saved);
      return;
    }
    enableScreenFlashRef.current = enableScreenFlash;
    writeScopedStoragePref('songbook_metronome_flash', prefUid, enableScreenFlash ? 'true' : 'false');
  }, [prefUid, enableScreenFlash]);

  // Déclenchement du flash écran visuel discret
  const triggerScreenFlash = useCallback((isAccent: boolean) => {
    if (flashTimeoutRef.current) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    setFlashActive(isAccent ? 'accent' : 'beat');
    flashTimeoutRef.current = window.setTimeout(() => {
      setFlashActive(null);
      flashTimeoutRef.current = null;
    }, 75);
  }, []);

  // Synchronisation globale du métronome et des pulsations de beat
  useEffect(() => {
    const unsubState = metronome.subscribeState((playing) => {
      setIsMetronomePlaying(playing);
      if (!playing) {
        setFlashActive(null);
        setIsMetronomeBeatPulse(false);
        if (dockBeatPulseTimerRef.current) {
          window.clearTimeout(dockBeatPulseTimerRef.current);
          dockBeatPulseTimerRef.current = null;
        }
      }
    });

    const unsubBeat = metronome.subscribeBeat((_beat, isAccent) => {
      if (enableScreenFlashRef.current) {
        triggerScreenFlash(isAccent);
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
      if (flashTimeoutRef.current) {
        window.clearTimeout(flashTimeoutRef.current);
      }
      if (dockBeatPulseTimerRef.current) {
        window.clearTimeout(dockBeatPulseTimerRef.current);
        dockBeatPulseTimerRef.current = null;
      }
    };
  }, [triggerScreenFlash]);

  // Démarrer ou arrêter le métronome
  const handleToggleMetronome = useCallback(() => {
    if (metronome.getIsPlaying()) {
      metronome.stop();
    } else {
      // Arrêter le métronome externe autonome s'il est en cours pour éviter tout mélange sonore
      if (metronomeAudio.getState().isPlaying) {
        metronomeAudio.stop();
      }
      const validBpm = Math.max(30, Math.min(280, effectiveTempo));
      const sigInfo = parseTimeSignatureToBeats(song?.timeSignature || parsedData?.timeSignature || '4/4');
      metronome.start(validBpm, sigInfo.beatsPerMeasure, sigInfo.accents);
    }
  }, [effectiveTempo, song?.timeSignature, parsedData?.timeSignature]);

  // Activer ou désactiver le flash écran avec aperçu instantané
  const handleToggleScreenFlash = useCallback(() => {
    const nextVal = !enableScreenFlash;
    setEnableScreenFlash(nextVal);
    enableScreenFlashRef.current = nextVal;
    writeScopedStoragePref('songbook_metronome_flash', prefUid, nextVal ? 'true' : 'false');
    if (nextVal) {
      triggerScreenFlash(true);
    } else {
      if (flashTimeoutRef.current) {
        window.clearTimeout(flashTimeoutRef.current);
      }
      setFlashActive(null);
    }
  }, [enableScreenFlash, prefUid, triggerScreenFlash]);

  // Validation de la saisie libre du tempo
  const commitTempoInput = useCallback(async () => {
    const parsed = parseInt(tempoInputValue, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.max(30, Math.min(280, parsed));
      setTempoInputValue(String(clamped));
      await handleUpdateTempo(clamped);
    } else {
      setTempoInputValue(String(effectiveTempo));
    }
    setIsEditingTempoPopover(false);
  }, [tempoInputValue, effectiveTempo, handleUpdateTempo]);

  // Synchronisation de la valeur affichée du tempo tant qu'on n'est pas en train d'écrire
  useEffect(() => {
    if (!isEditingTempoPopover) {
      setTempoInputValue(String(effectiveTempo));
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
    };
  }, [stageSettings.isAutoScrolling, songDurationSeconds, scrollSpeedMultiplier, updateStageSettings, updateScrollProgressUI]);

  // Manual scroll progress tracker (ne pas écraser les sous-pixels pendant le défilement auto)
  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      if (!isAutoScrollingRef.current || Math.abs(scrollTop - scrollPosRef.current) > 25) {
        scrollPosRef.current = scrollTop;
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
      } else if (e.key === 'm' || e.key === 'M') {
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

  const renderStrumGlyph = useCallback((step: StrumStep, stepIdx: number) => {
    const isLightStroke = step.raw === 'd' || step.raw === 'u';
    const isAccented = step.type === 'down_accent' || step.type === 'up_accent';

    if (step.type === 'down' || step.type === 'down_accent') {
      return (
        <span
          key={stepIdx}
          className={`inline-flex flex-col items-center justify-center leading-none ${
            isAccented
              ? 'text-amber-700 dark:text-amber-300 print:text-black'
              : isLightStroke
                ? 'text-sky-700 dark:text-sky-300/70 print:text-neutral-600'
                : 'text-sky-700 dark:text-sky-300 print:text-black'
          }`}
          title={isAccented ? 'Coup vers le bas accentué (↓)' : 'Coup vers le bas (↓)'}
          aria-label="Bas"
        >
          {isAccented && (
            <span className="text-[8px] font-black leading-none -mb-0.5 select-none">&gt;</span>
          )}
          <svg
            viewBox="0 0 16 20"
            className={`${isLightStroke ? 'w-3 h-4' : 'w-3.5 h-[18px]'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth={isAccented ? 2.4 : isLightStroke ? 1.65 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="8" y1="2.5" x2="8" y2="16.5" />
            <polyline points="4,12.5 8,17 12,12.5" />
          </svg>
        </span>
      );
    }

    if (step.type === 'up' || step.type === 'up_accent') {
      return (
        <span
          key={stepIdx}
          className={`inline-flex flex-col items-center justify-center leading-none ${
            isAccented
              ? 'text-amber-700 dark:text-amber-300 print:text-black'
              : isLightStroke
                ? 'text-emerald-700 dark:text-emerald-300/70 print:text-neutral-600'
                : 'text-emerald-700 dark:text-emerald-300 print:text-black'
          }`}
          title={isAccented ? 'Coup vers le haut accentué (↑)' : 'Coup vers le haut (↑)'}
          aria-label="Haut"
        >
          {isAccented && (
            <span className="text-[8px] font-black leading-none -mb-0.5 select-none">&gt;</span>
          )}
          <svg
            viewBox="0 0 16 20"
            className={`${isLightStroke ? 'w-3 h-4' : 'w-3.5 h-[18px]'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth={isAccented ? 2.4 : isLightStroke ? 1.65 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="8" y1="17.5" x2="8" y2="3.5" />
            <polyline points="4,7.5 8,3 12,7.5" />
          </svg>
        </span>
      );
    }

    if (step.type === 'mute') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-rose-600 dark:text-rose-400 font-bold text-xs px-0.5 print:text-black"
          title="Étouffé / Mute (✕)"
          aria-label="Étouffé"
        >
          ✕
        </span>
      );
    }

    if (step.type === 'hold') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono text-xs px-0.5 print:text-neutral-600"
          title="Tenue / Prolongation (—)"
          aria-label="Tenue"
        >
          —
        </span>
      );
    }

    if (step.type === 'dot') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-gray-500 text-xs px-0.5 print:text-neutral-500"
          title="Temps (•)"
          aria-label="Temps"
        >
          •
        </span>
      );
    }

    if (step.type === 'slash') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono font-bold text-xs px-0.5 print:text-neutral-600"
          title="Marque rythmique (/)"
        >
          /
        </span>
      );
    }

    if (step.type === 'repeat_measure') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-amber-700 dark:text-amber-300/90 font-mono font-bold text-xs px-1 print:text-black"
          title="Répéter la mesure précédente (%)"
        >
          ·/·
        </span>
      );
    }

    return (
      <span
        key={stepIdx}
        className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono text-xs px-0.5 print:text-neutral-600"
        title="Silence"
      >
        𝄽
      </span>
    );
  }, []);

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
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (modalBeat) {
                                            setChordModalData({ isOpen: true, chord: modalBeat });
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
                        onClick={(e) => {
                          e.stopPropagation();
                          if (modalChord) {
                            setChordModalData({
                              isOpen: true,
                              chord: modalChord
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
    renderStrumGlyph,
    stageSettings.notation,
    stageSettings.showChords
  ]);

  const renderSongSections = useCallback((
    sectionsToRender: any[],
    semitonesOffset: number,
    isTranslatedCol: boolean,
    columnBaseKey: string = catalogBaseKey
  ) => {
    return sectionsToRender.map((section, sIdx) => {
      if (section.hidden) return null;
      const secColor = getSectionColor(section.type, displaySettings.sectionColors);
      const sectionRepeat = (!isTranslatedCol && setlistOverride?.sectionRepeats && setlistOverride.sectionRepeats[sIdx] !== undefined)
        ? setlistOverride.sectionRepeats[sIdx]
        : (section.repeat || 1);
      const effectiveSectionOffset = semitonesOffset + (section.transposeOffset || 0);
      const sectionRefKey = transposeChord(
        section.key || columnBaseKey,
        section.key ? semitonesOffset : effectiveSectionOffset,
        'standard'
      );

      const sectionTitle = (section.title && section.title.trim()) || (
        section.type === 'verse' ? `Couplet ${sIdx + 1}` :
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
          key={sIdx}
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
                    onChange={(nextRepeat) => handleUpdateSectionRepeat(sIdx, nextRepeat)}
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
                        onChange={(newVocals) => handleUpdateSectionVocals(sIdx, newVocals)}
                        canEdit={canManageSongs}
                        discreet={true}
                      />
                    )}
                    {canQuickEdit && (
                      <button
                        type="button"
                        onClick={() => setQuickEditSectionIndex(sIdx)}
                        className="p-1.5 rounded-md border border-slate-300/80 dark:border-white/15 bg-white/80 dark:bg-[#1B1B22]/80 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:border-amber-500/50 text-slate-600 dark:text-gray-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                        title="Édition rapide de cette section"
                        aria-label={`Éditer rapidement la section ${sectionTitle || sIdx + 1}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {renderSectionLinesList(section, effectiveSectionOffset, linesSpacingClass, isTranslatedCol, sectionRefKey)}

            {showRepeatReminder && (() => {
              const currentPass = clampRepeatPass(repeatPassCounts[sIdx] || 0, sectionRepeat);
              const isPassDone = currentPass >= sectionRepeat;
              const passFontSize = `${Math.max(10, Math.round((displaySettings.typography?.headerSize || 12) * 0.9))}px`;
              return (
                <div className={`flex items-center gap-1.5 ${footerMarginClass} print:mt-1.5`}>
                  <span
                    aria-hidden="true"
                    className="inline-block w-2.5 -ml-3 h-0 border-b-[3px] border-emerald-500/80 dark:border-emerald-400/75 shrink-0 print:w-2 print:-ml-2.5 print:border-b-2 print:border-neutral-800"
                  />
                  <SectionRepeatSelector
                    repeat={sectionRepeat}
                    catalogRepeat={section.repeat || 1}
                    canEdit={canEditSectionRepeats}
                    onChange={(nextRepeat) => handleUpdateSectionRepeat(sIdx, nextRepeat)}
                    sectionTitle={sectionTitle || undefined}
                    headerSize={displaySettings.typography?.headerSize || 12}
                    popoverPlacement="top"
                  />
                  <button
                    type="button"
                    onClick={() => handleAdvanceRepeatPass(sIdx, sectionRepeat)}
                    style={{ fontSize: passFontSize }}
                    aria-label={
                      isPassDone
                        ? `Passages terminés (${currentPass}/${sectionRepeat}). Cliquer pour remettre à zéro.`
                        : `Compter un passage (${currentPass}/${sectionRepeat})`
                    }
                    title={
                      isPassDone
                        ? `Passages terminés (${currentPass}/${sectionRepeat}) · Cliquer pour réinitialiser`
                        : `Passage ${currentPass}/${sectionRepeat} · Cliquer pour incrémenter`
                    }
                    className={`no-print inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono tabular-nums font-bold select-none transition-all active:scale-95 cursor-pointer ${
                      isPassDone
                        ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white shadow-xs'
                        : currentPass > 0
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#16161C] hover:bg-slate-100 dark:hover:bg-[#22222C] border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300'
                    }`}
                  >
                    {isPassDone && <Check className="w-3 h-3 shrink-0" />}
                    <span>{currentPass}/{sectionRepeat}</span>
                  </button>
                </div>
              );
            })()}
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
    handleAdvanceRepeatPass,
    handleUpdateSectionRepeat,
    handleUpdateSectionVocals,
    metaVis.sectionHeaders,
    metaVis.vocalArrangement,
    renderSectionLinesList,
    repeatPassCounts,
    setlistOverride?.sectionRepeats,
    stageSettings.notation
  ]);

  const renderedMainSections = useMemo(() => {
    if (!parsedData) return null;
    if (parsedData.sections.length > 0 && parsedData.sections.every((s) => s.hidden)) {
      return (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#141418]/70 px-4 py-8 text-center text-xs text-slate-600 dark:text-gray-400">
          Toutes les sections de ce chant sont actuellement masquées. Réaffichez-les depuis l'éditeur de chant.
        </div>
      );
    }
    return renderSongSections(parsedData.sections, visualChordTransposeSemitones, false);
  }, [parsedData, renderSongSections, visualChordTransposeSemitones]);

  const renderedBilingualOriginalSections = useMemo(() => {
    if (!isBilingualMode || !parsedData) return null;
    return renderSongSections(parsedData.sections, visualChordTransposeSemitones, false);
  }, [isBilingualMode, parsedData, renderSongSections, visualChordTransposeSemitones]);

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

  const renderKeyMenuSheet = () =>
    showKeyMenu ? (
      <ResponsivePopoverSheet
        onClose={() => setShowKeyMenu(false)}
        ariaLabel="Tonalité du chant"
        mobileTitle="Tonalité"
        desktopStyle={keyPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-[295px] sm:w-[325px] max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2E] rounded-xl shadow-2xl p-2.5 animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        {canEditSharedKey ? (
          <div className="mb-2 grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2A2A32]">
            <button
              type="button"
              onClick={() => setKeyEditScope('personal')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                keyEditScope === 'personal'
                  ? 'bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <User className="w-3 h-3 shrink-0" />
              <span>Pour moi</span>
            </button>
            <button
              type="button"
              onClick={() => setKeyEditScope('shared')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                keyEditScope === 'shared'
                  ? 'bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3 h-3 shrink-0" />
              <span>{isSetlistMode ? 'Pour tous (Setlist)' : 'Pour tous (Répert.)'}</span>
            </button>
          </div>
        ) : (
          <div className="mb-2 px-1 flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
              <User className="w-3 h-3 shrink-0" />
              <span>Transposition personnelle</span>
            </span>
            <span>{isSetlistMode ? 'Setlist' : 'Répertoire'} : <strong className="font-mono text-slate-800 dark:text-gray-200">{defaultBaseKeyDisplay}</strong></span>
          </div>
        )}

        <KeySelectorKeypad
          currentKey={(canEditSharedKey && keyEditScope === 'shared') ? defaultBaseKey : baseKey}
          onKeyChange={(targetKey) => {
            void handleSetBaseKey(targetKey);
          }}
          onClose={() => setShowKeyMenu(false)}
          modeLock={isSongOriginallyMinor ? 'minor' : 'major'}
          title={(canEditSharedKey && keyEditScope === 'shared')
            ? (isSetlistMode ? 'Tonalité setlist :' : 'Tonalité répertoire :')
            : 'Ma tonalité :'}
          className="!w-full !bg-transparent !border-0 !shadow-none !p-0 !rounded-none"
        />

        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
          <p className="text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
            {canEditSharedKey && keyEditScope === 'shared'
              ? (isSetlistMode
                ? 'Synchronise tous les musiciens en direct et réinitialise les capos.'
                : 'Modifie la tonalité de la fiche dans le répertoire partagé.')
              : (isGuest
                ? 'Affichage personnel sur cet appareil uniquement.'
                : 'Sauvegardé sur votre compte sans modifier la tonalité du groupe.')}
          </p>
          {canEditSharedKey && keyEditScope === 'shared' && isSetlistMode && currentSetlist && setlistOverride?.key && setlistOverride.key !== catalogBaseKey && (
            <button
              type="button"
              onClick={async () => {
                await updateSetlistSongOverride(currentSetlist.id, song.id, { key: null });
                showFeedbackToast(`Tonalité setlist rétablie sur le catalogue (${catalogBaseKey})`);
              }}
              className="w-full py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-200 dark:border-[#32323A] text-slate-700 dark:text-gray-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Rétablir la tonalité du chant ({catalogBaseKey})</span>
            </button>
          )}
          {hasPersonalKey && (
            <button
              type="button"
              onClick={async () => {
                if (!capoStorageKey) return;
                await setPersonalKey(capoStorageKey, null);
                showFeedbackToast(`Tonalité rétablie sur ${defaultBaseKeyDisplay}`);
              }}
              className="w-full py-1.5 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Revenir à la tonalité {isSetlistMode ? 'de la setlist' : 'du répertoire'} ({defaultBaseKeyDisplay})</span>
            </button>
          )}
        </div>
      </ResponsivePopoverSheet>
    ) : null;

  const renderTempoMenuSheet = () =>
    showTempoMenu ? (
      <ResponsivePopoverSheet
        onClose={() => {
          setShowTempoMenu(false);
          setIsEditingTempoPopover(false);
        }}
        ariaLabel="Tempo et métronome"
        mobileTitle="Tempo & Métronome"
        desktopStyle={tempoPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-3 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        {/* En-tête */}
        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 pb-2 mb-2 border-b border-slate-300 dark:border-[#282830] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Métronome Scène (Chant)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {isMetronomePlaying && (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Actif
              </span>
            )}
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">{effectiveTempo} BPM</span>
          </div>
        </div>

        {/* Stepper rapide avec Tempo Éditable au clic */}
        <div className="flex items-center justify-between gap-1 mb-2.5">
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.max(30, effectiveTempo - 5))}
            className="px-2 py-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 text-xs font-mono border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="-5 BPM"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.max(30, effectiveTempo - 1))}
            className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="-1 BPM"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {/* Valeur du tempo : Clic pour éditer directement */}
          {isEditingTempoPopover ? (
            <div className="flex flex-col items-center justify-center min-w-20">
              <div className="flex items-center gap-1">
                <input
                  ref={tempoInputRef}
                  type="number"
                  min="30"
                  max="280"
                  value={tempoInputValue}
                  onChange={(e) => setTempoInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTempoInput();
                    } else if (e.key === 'Escape') {
                      setIsEditingTempoPopover(false);
                      setTempoInputValue(String(effectiveTempo));
                    }
                  }}
                  onBlur={commitTempoInput}
                  autoFocus
                  className="w-16 px-1 py-0.5 text-center font-mono font-bold text-base text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#0E0E12] border-2 border-emerald-500 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-400 shadow-inner"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitTempoInput();
                  }}
                  className="p-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs"
                  title="Valider"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
              <span className="text-[8px] text-emerald-600 dark:text-emerald-400/80 font-sans tracking-tight mt-0.5">
                Entrée pour valider
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTempoInputValue(String(effectiveTempo));
                setIsEditingTempoPopover(true);
                setTimeout(() => {
                  tempoInputRef.current?.focus();
                  tempoInputRef.current?.select();
                }, 50);
              }}
              className="group flex flex-col items-center justify-center px-2 py-0.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#202028] border border-transparent hover:border-emerald-500/40 transition-all cursor-pointer min-w-16"
              title="Cliquer pour saisir directement une valeur de tempo"
            >
              <div className="flex items-center gap-1">
                <span className="font-mono font-bold text-lg text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                  {effectiveTempo}
                </span>
              </div>
              <div className="text-[9px] text-gray-500 group-hover:text-gray-400 font-sans uppercase">
                BPM
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.min(260, effectiveTempo + 1))}
            className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="+1 BPM"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.min(260, effectiveTempo + 5))}
            className="min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1.5 rounded-xl sm:rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 text-xs font-mono border border-slate-300 dark:border-[#30303A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0 transition-all active:scale-95"
            title="+5 BPM"
          >
            +5
          </button>
        </div>

        {/* Boutons Play Métronome & Flash Écran */}
        <div className="grid grid-cols-2 gap-2 mb-2.5">
          <button
            type="button"
            onClick={handleToggleMetronome}
            className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl sm:rounded-lg border font-semibold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer ${
              isMetronomePlaying
                ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-white shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400/40 animate-pulse'
                : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            }`}
            title={isMetronomePlaying ? 'Arrêter le métronome' : 'Lancer le métronome'}
          >
            {isMetronomePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleScreenFlash}
            className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl sm:rounded-lg border font-medium text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer ${
              enableScreenFlash
                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border-amber-500/50 shadow-xs'
                : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 border-slate-300 dark:border-[#30303A]'
            }`}
            title={enableScreenFlash ? 'Flash d’écran actif (cliquer pour désactiver)' : 'Activer le flash d’écran sur le tempo'}
          >
            <Zap className={`w-3.5 h-3.5 ${enableScreenFlash ? 'fill-amber-400 text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-gray-400'}`} />
            <span>{enableScreenFlash ? 'Flash actif' : 'Flash écran'}</span>
          </button>
        </div>

        {/* Tap Tempo */}
        <button
          type="button"
          onClick={handleTapTempo}
          className="w-full min-h-[44px] sm:min-h-0 py-1.5 px-3 rounded-xl sm:rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 hover:text-emerald-800 dark:hover:text-emerald-300 border border-slate-300 dark:border-[#30303A] hover:border-emerald-500/40 font-medium text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer"
        >
          <Gauge className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Tapez le tempo (Tap)</span>
        </button>
      </ResponsivePopoverSheet>
    ) : null;

  const renderCapoMenuSheet = () =>
    showCapoMenu ? (
      <ResponsivePopoverSheet
        onClose={() => setShowCapoMenu(false)}
        ariaLabel="Capodastre personnel"
        mobileTitle="Capodastre"
        desktopStyle={capoPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 pb-2 mb-2 border-b border-slate-300 dark:border-[#282830] flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Capodastre (Personnel)</span>
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-xs">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((fret) => {
            const isSelected = effectiveCapo === fret;
            return (
              <button
                key={fret}
                type="button"
                onClick={() => handleSetCapo(fret)}
                className={`min-h-[44px] sm:min-h-0 py-2 px-1.5 rounded-xl sm:rounded-lg border font-mono transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 cursor-pointer flex items-center justify-center whitespace-nowrap ${
                  isSelected
                    ? 'bg-purple-600 border-purple-500 text-white font-bold shadow-xs'
                    : 'bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#25252D] hover:text-slate-900 dark:hover:text-white border-slate-300 dark:border-[#2E2E36]'
                }`}
              >
                <span className={`font-bold ${fret === 0 ? 'text-[11px] font-sans' : 'text-xs'}`}>
                  {fret === 0 ? 'Sans capo' : fret}
                </span>
              </button>
            );
          })}
        </div>

        {effectiveCapo > 0 && capoPlayedKey && (
          <div className="mt-2 p-1.5 rounded bg-purple-500/10 border border-purple-500/25 text-[10px] text-purple-700 dark:text-purple-200 leading-tight">
            Capo {effectiveCapo} : accords affichés en <strong className="font-mono text-slate-900 dark:text-white">{capoPlayedKey}</strong> (sonne en <strong className="font-mono text-blue-700 dark:text-blue-300">{baseKeyDisplay}</strong>).
          </div>
        )}
        <p className="mt-2 pt-1.5 border-t border-slate-200 dark:border-[#282830] text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
          {isSetlistMode
            ? 'Réglage individuel sauvegardé • Réinitialisé si la tonalité de la setlist change.'
            : (isGuest ? 'Réglage individuel sur cet appareil.' : 'Réglage individuel sauvegardé sur votre compte.')}
        </p>
      </ResponsivePopoverSheet>
    ) : null;

  return (
    <div 
      data-song-reader-root="true"
      className={`${containerClasses} flex flex-col ${themeClasses} select-none transition-colors print:static print:inset-auto print:top-0 print:w-full print:h-auto print:bg-white print:text-black print:overflow-visible`}
    >
      
      {/* Flash écran contour rythmé (métronome) */}
      {flashActive && (
        <div 
          id="songreader-screen-flash-overlay"
          className={`fixed inset-0 pointer-events-none z-[99999] bg-transparent transition-opacity duration-75 ${
            flashActive === 'accent'
              ? 'ring-4 sm:ring-8 ring-inset ring-amber-400/90 shadow-[inset_0_0_24px_rgba(251,191,36,0.35)]'
              : 'ring-2 sm:ring-4 ring-inset ring-emerald-400/70 shadow-[inset_0_0_16px_rgba(52,211,153,0.25)]'
          }`}
        />
      )}

      {/* Progress Bar for Auto-Scroll (GPU-composited scaleX, zero React re-renders per frame) */}
      <div className="no-print w-full h-0.5 bg-[#EDF1F5] dark:bg-[#222224] overflow-hidden">
        <div 
          ref={scrollProgressBarRef}
          className="h-full w-full origin-left bg-blue-600 will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Quick Section Jump Bar (minimal, glanceable, repeat badges, persisted locally) */}
      {showSectionJumpBar && sectionJumpItems.length >= 2 && (
        <div className="no-print shrink-0 flex items-center gap-1.5 px-2 sm:px-4 py-1.5 bg-slate-50/95 dark:bg-[#111115]/95 border-b border-slate-200 dark:border-[#222228] backdrop-blur-md">
          <div
            ref={sectionJumpBarRef}
            role="tablist"
            aria-label="Accès rapide aux sections du chant"
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-none"
          >
            {sectionJumpItems.map((item) => {
              const secColor = getSectionColor(item.type, displaySettings.sectionColors);
              const isActive = item.index === activeSectionIdx;
              return (
                <button
                  key={item.index}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-jump-index={item.index}
                  onClick={() => handleJumpToSection(item.index)}
                  title={`${item.fullTitle}${item.repeat > 1 ? ` (×${item.repeat})` : ''}`}
                  className={`h-11 sm:h-7 px-3 sm:px-2.5 rounded-xl sm:rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                    isActive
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
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: secColor }}
                  />
                  <span>{item.shortLabel}</span>
                  {item.repeat > 1 && (
                    <span className="font-mono tabular-nums text-[10px] font-bold px-1 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300">
                      ×{item.repeat}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {hasActiveRepeatPasses && (
            <button
              type="button"
              onClick={handleResetRepeatPasses}
              aria-label="Réinitialiser les compteurs de passages"
              title="Réinitialiser tous les compteurs de passages"
              className="w-11 h-11 sm:w-7 sm:h-7 rounded-xl sm:rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
            >
              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleSectionJumpBar(false)}
            aria-label="Masquer la barre de sections"
            title="Masquer la barre de sections (réactivable dans Réglages)"
            className="w-11 h-11 sm:w-7 sm:h-7 rounded-xl sm:rounded-lg bg-white dark:bg-[#18181D] hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-slate-300/80 dark:border-[#2C2C34] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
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
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent([parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' '))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Chercher sur YouTube pour copier le lien</span>
                    </a>
                    {effectiveYoutubeUrl && (
                      <button
                        type="button"
                        disabled={isSavingYoutube}
                        onClick={() => handleSaveYoutubeUrl('')}
                        className="text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Retirer le lien
                      </button>
                    )}
                  </div>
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
                    <a
                      href={`https://open.spotify.com/search/${encodeURIComponent([parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' '))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Chercher sur Spotify pour copier le lien</span>
                    </a>
                    {effectiveSpotifyUrl && (
                      <button
                        type="button"
                        onClick={() => handleSaveSpotifyUrl('')}
                        className="text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:underline cursor-pointer"
                      >
                        Retirer le lien
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
        </ResponsivePopoverSheet>
      )}


      {/* Main Chord & Lyrics Canvas (Stage Reader) */}
      <div 
        ref={containerRef}
        onScroll={handleScroll}
        onTouchStart={handleStageTouchStart}
        onTouchEnd={handleStageTouchEnd}
        data-stage-sheet="true"
        className={`flex-1 overflow-y-auto ${isWideLayout ? 'px-3 sm:px-6 lg:px-8' : 'px-3 sm:px-8 md:px-12'} pt-1.5 sm:pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-28 ${stageSettings.isAutoScrolling ? 'scroll-auto' : 'scroll-smooth'} print-sheet print:p-0 print:m-0 print:overflow-visible print:h-auto print:w-full print:max-w-none`}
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
                <span className="font-mono font-bold text-black">{effectiveTempo} BPM</span>
              </div>
              {(song.timeSignature || parsedData.timeSignature) && (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Mesure :</span>
                  <span className="font-mono font-bold text-black">{song.timeSignature || parsedData.timeSignature}</span>
                </div>
              )}
              {effectiveDuration && (
                <div
                  className="flex items-center gap-1"
                  title={isDefaultDuration ? `Durée par défaut : ${effectiveDuration} (non définie)` : `Durée : ${effectiveDuration}`}
                >
                  <span className="font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">Durée :</span>
                  <span className={`font-mono tabular-nums font-bold ${isDefaultDuration ? 'text-amber-700' : 'text-black'}`}>{effectiveDuration}</span>
                </div>
              )}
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

          {/* Song Sheet Header : Mode Ultra-Compact ou Déplié */}
          {isHeaderCollapsed ? (
            <div className="no-print border-b border-slate-200 dark:border-[#222224] pb-2 mb-2 sm:mb-3">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 py-1 px-2 sm:px-2.5 rounded-lg bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#26262E] text-xs">
                {/* Left: Bouton déplier + Titre */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={toggleHeaderCollapsed}
                    className="p-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282830] text-blue-600 dark:text-blue-400 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer shrink-0 flex items-center justify-center"
                    title="Agrandir l'en-tête complète"
                    aria-label="Agrandir l'en-tête"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {metaVis.title !== false && (
                    <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                      {stripParentheses(parsedData.title || song.title)}
                    </span>
                  )}
                  {hasAudioLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAudioPlayer(!showAudioPlayer);
                        setIsAudioPlayerMinimized(false);
                      }}
                      className={`p-1 rounded-md text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center justify-center border ${
                        showAudioPlayer
                          ? 'bg-red-600 border-red-500 text-white shadow-xs'
                          : 'bg-red-500/15 hover:bg-red-500/25 text-red-600 dark:text-red-400 border-red-500/40 hover:border-red-400'
                      }`}
                      title={`Écouter l'enregistrement (${effectiveYoutubeUrl ? 'YouTube' : 'Audio'})`}
                      aria-label="Écouter l'enregistrement"
                    >
                      <Play className="w-3 h-3 fill-current" />
                    </button>
                  )}
                </div>

                {/* Right: Tonalité + Métronome + Actions */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  {metaVis.controlsBar && (
                    <>
                      <div className="relative inline-block shrink-0">
                        <button
                          ref={keyButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showKeyMenu;
                            setShowKeyMenu(next);
                            setShowCapoMenu(false);
                            setShowTempoMenu(false);
                            if (next) setKeyEditScope((canManageSetlistKeys && !isGuest) ? 'shared' : 'personal');
                          }}
                          className={`px-2 py-1 sm:py-0.5 rounded border font-mono font-bold cursor-pointer text-xs transition-colors ${
                            hasPersonalKey
                              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500/50 text-amber-700 dark:text-amber-300'
                              : 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E36] text-blue-600 dark:text-blue-400 hover:border-blue-500/50'
                          }`}
                          title={
                            hasPersonalKey
                              ? `Tonalité personnelle : ${baseKeyDisplay} (Groupe : ${defaultBaseKeyDisplay})`
                              : 'Tonalité (cliquer pour modifier)'
                          }
                        >
                          {baseKeyDisplay}
                          {hasPersonalKey && (
                            <span className="ml-1 text-[10px] font-sans font-semibold opacity-90">
                              (Perso)
                            </span>
                          )}
                        </button>
                        {renderKeyMenuSheet()}
                      </div>

                      <div className="relative inline-block shrink-0">
                        <button
                          ref={capoButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showCapoMenu;
                            setShowCapoMenu(next);
                            setShowKeyMenu(false);
                            setShowTempoMenu(false);
                            if (next) {
                              setCapoPopoverStyle(calculatePopoverPos(capoButtonRef.current));
                            }
                          }}
                          className={`px-2 py-1 sm:py-0.5 rounded border font-mono font-bold cursor-pointer text-xs flex items-center gap-1 transition-colors ${
                            showCapoMenu || effectiveCapo > 0
                              ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500/50 text-purple-700 dark:text-purple-300'
                              : 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E36] text-purple-600 dark:text-purple-400 hover:border-purple-500/50'
                          }`}
                          title={effectiveCapo > 0 && capoPlayedKey ? `Capodastre ${effectiveCapo} (Joué ${capoPlayedKey})` : 'Capodastre (cliquer pour modifier)'}
                          aria-label={`Capodastre ${effectiveCapo > 0 ? effectiveCapo : '0'}`}
                        >
                          <SlidersHorizontal className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                          <span>{effectiveCapo > 0 ? effectiveCapo : '0'}</span>
                        </button>
                        {renderCapoMenuSheet()}
                      </div>

                      <div className="relative inline-block shrink-0">
                        <button
                          ref={tempoButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showTempoMenu;
                            setShowTempoMenu(next);
                            setShowKeyMenu(false);
                            setShowCapoMenu(false);
                            if (!next) setIsEditingTempoPopover(false);
                          }}
                          className="px-2 py-1 sm:py-0.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2E2E36] font-mono font-bold text-emerald-600 dark:text-emerald-400 hover:border-emerald-500/50 cursor-pointer text-xs flex items-center gap-1 transition-colors"
                          title="Tempo / BPM (cliquer pour modifier)"
                        >
                          <Gauge className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{effectiveTempo}</span>
                        </button>
                        {renderTempoMenuSheet()}
                      </div>
                    </>
                  )}

                  {metaVis.actions && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowShortcutsModal(true)}
                        className="hidden sm:flex p-1.5 rounded-lg border bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer items-center justify-center"
                        title="Raccourcis clavier & pédales (Touche ?)"
                        aria-label="Afficher les raccourcis clavier"
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
                        className={`w-11 h-11 sm:w-auto sm:h-auto sm:p-1.5 rounded-xl sm:rounded-lg border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shadow-xs cursor-pointer flex items-center justify-center ${
                          showSettingsDrawer
                            ? 'bg-blue-600 border-blue-500 text-white shadow-blue-500/20'
                            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title={wakeLock.isActive ? 'Options et réglages (écran maintenu actif)' : 'Ouvrir les options et réglages'}
                        aria-label="Options et réglages du chant"
                      >
                        <Settings2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="no-print border-b border-slate-200 dark:border-[#222224] pb-1.5 sm:pb-2 mb-1.5 sm:mb-2.5">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-1">
                {/* Left: Title (truncated 1 line), Language & Duration */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-nowrap gap-1.5 min-w-0">
                    {metaVis.title !== false && (
                      <h1 
                        className="font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate min-w-0"
                        style={{ fontSize: `clamp(16px, 3.6vw, ${displaySettings.typography.titleSize}px)` }}
                      >
                        {stripParentheses(parsedData.title || song.title)}
                      </h1>
                    )}

                  {/* Liste dépliante : Langue et versions (langues & artistes) à la suite du titre */}
                  {(metaVis.language || linkedVersions.length > 0) && (() => {
                    const lMeta = getLanguageMeta(song.language);

                    return (
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            id="btn-song-language"
                            onClick={() => {
                              if ((isInSetlist || isSetlistMode) && currentSetlist) {
                                setShowSetlistVersionModal(true);
                              } else {
                                setShowLanguageMenu(!showLanguageMenu);
                              }
                            }}
                            className={`inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-0.5 rounded-lg sm:rounded-md border text-xs font-bold transition-all shadow-xs hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${lMeta.badgeClass}`}
                            title={`Langue : ${lMeta.name} (${lMeta.code})${linkedVersions.length > 0 ? ` • ${linkedVersions.length} version(s) liée(s)` : ''}`}
                          >
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="leading-none text-[11px] font-bold tracking-tight">{lMeta.code}</span>
                            {linkedVersions.length > 0 && (
                              <span className="leading-none text-[10px] font-mono tabular-nums opacity-90 pl-0.5 border-l border-current/30">
                                +{linkedVersions.length}
                              </span>
                            )}
                          </button>

                          {showLanguageMenu && (
                            <ResponsivePopoverSheet
                              onClose={() => setShowLanguageMenu(false)}
                              ariaLabel="Langue et versions du chant"
                              mobileTitle="Langue & Versions"
                              desktopClassName="absolute left-0 top-full mt-1.5 z-50 w-76 max-w-[calc(100vw-32px)] bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md"
                            >
                                {/* Bannière mode setlist si actif */}
                                {(isInSetlist || isSetlistMode) && currentSetlist && (
                                  <div className="mb-2.5 p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-500/30 flex items-center justify-between">
                                    <div className="min-w-0 pr-1">
                                      <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Setlist active</div>
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{currentSetlist.name}</div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowLanguageMenu(false);
                                        setShowSetlistVersionModal(true);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
                                    >
                                      Options
                                    </button>
                                  </div>
                                )}

                              {/* Section: Langue du chant actuel & Sélecteur rapide */}
                              <div className="mb-2.5 pb-2.5 border-b border-slate-300 dark:border-[#282830]">
                                <div className="flex items-center justify-between mb-1.5 px-1">
                                  <span className="text-[10px] font-bold text-slate-600 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1">
                                    <Globe className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                    <span>Langue actuelle</span>
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                                    {lMeta.name} ({lMeta.code})
                                  </span>
                                </div>

                                {canManageSongs ? (
                                  <div className="mt-1">
                                    <AppSelect
                                      id="select-quick-song-language"
                                      value={song.language || 'Français'}
                                      ariaLabel="Langue du chant"
                                      onChange={async (newLang) => {
                                        await updateSong(song.id, { language: newLang });
                                      }}
                                      options={[
                                        ...PRESET_LANGUAGES.map((lang) => ({
                                          value: lang.name,
                                          label: `${lang.name} (${lang.code})`
                                        })),
                                        ...(song.language &&
                                        !PRESET_LANGUAGES.some(
                                          p =>
                                            p.name.toLowerCase() === song.language?.toLowerCase() ||
                                            p.code.toLowerCase() === song.language?.toLowerCase()
                                        )
                                          ? [{ value: song.language, label: `${song.language} (${lMeta.code})` }]
                                          : [])
                                      ]}
                                      triggerClassName="w-full h-8 bg-white dark:bg-[#121215] border border-slate-300 dark:border-[#333] hover:border-blue-500/60 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white font-medium"
                                    />
                                  </div>
                                ) : (
                                  <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141417] border border-slate-200 dark:border-[#25252D] text-[11px] text-slate-600 dark:text-gray-400 flex items-center justify-between">
                                    <span>{lMeta.name}</span>
                                    <span className="text-[10px] text-gray-500">Lecture seule</span>
                                  </div>
                                )}
                              </div>

                              {/* En-tête versions disponibles */}
                              <div className="text-[10px] font-bold text-slate-600 dark:text-gray-400 uppercase tracking-wider px-1 pb-1 flex items-center justify-between mb-1.5">
                                <span>Versions disponibles</span>
                                {linkedVersions.length > 0 && (
                                  <span className="text-[10px] font-mono font-normal text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded border border-indigo-500/30">
                                    {linkedVersions.length}
                                  </span>
                                )}
                              </div>

                              {/* Autres versions liées disponibles */}
                              {linkedVersions.length > 0 ? (
                                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                                  {linkedVersions.map((lv) => {
                                    const lvMeta = getLanguageMeta(lv.language);
                                    const inSetlist = Boolean((isInSetlist || isSetlistMode) && currentSetlist);

                                    return (
                                      <div
                                        key={lv.id}
                                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#26262E] hover:border-slate-400 dark:hover:border-[#33333E] transition-colors"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lvMeta.badgeClass}`}>
                                            {lvMeta.code}
                                          </span>
                                          <div className="min-w-0">
                                            <span className="truncate font-semibold text-slate-900 dark:text-white text-xs block leading-tight" title={lv.title}>
                                              {lv.title}
                                            </span>
                                            <span className="truncate text-[10px] text-slate-600 dark:text-gray-400 block leading-tight">
                                              {lv.artist || 'Auteur inconnu'} · <span className="tabular-nums">{lv.key || '—'}</span>
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => handleViewOnlyVersion(lv)}
                                            className="min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-xl sm:rounded-lg bg-blue-50 dark:bg-blue-600/20 hover:bg-blue-600 text-blue-700 dark:text-blue-300 hover:text-white text-[11px] font-semibold border border-blue-500/40 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                                            title="Consulter cette version"
                                          >
                                            Consulter
                                          </button>
                                          {inSetlist && canManageSongs && (
                                            <button
                                              type="button"
                                              onClick={() => handleReplaceCurrentSongInSetlist(lv)}
                                              className="min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-xl sm:rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-[11px] font-semibold shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                                            >
                                              Remplacer
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="py-2 px-2 text-center text-xs text-slate-600 dark:text-gray-400 bg-slate-50 dark:bg-[#141416] rounded-lg border border-slate-300 dark:border-[#26262E]">
                                  Aucune autre version disponible
                                </div>
                              )}

                              {/* Bouton pour ouvrir la gestion des versions : réservé aux personnes autorisées */}
                              {canManageSongs ? (
                                <div className="pt-2 mt-2 border-t border-slate-300 dark:border-[#282830]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowLanguageMenu(false);
                                      setShowLanguageModal(true);
                                    }}
                                    className="w-full py-1.5 px-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Gérer les versions</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="pt-2 mt-2 border-t border-slate-300 dark:border-[#282830] text-center text-[10px] text-gray-500">
                                  Mode consultation • Gestion des versions réservée aux responsables
                                </div>
                              )}
                            </ResponsivePopoverSheet>
                          )}
                      </div>


                    </div>
                  );
                })()}

                  {/* Durée : icône + valeur (sans libellé texte) */}
                  {metaVis.duration && (
                    <div
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border shadow-xs shrink-0 ${
                        isDefaultDuration
                          ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-400/50 dark:border-amber-500/40 text-amber-700 dark:text-amber-400'
                          : 'bg-slate-50 dark:bg-[#18181C] border-slate-300 dark:border-[#2A2A30] text-slate-700 dark:text-gray-300'
                      }`}
                      style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                      title={isDefaultDuration ? `Durée par défaut : ${effectiveDuration} (non définie)` : `Durée : ${effectiveDuration}`}
                    >
                      <Clock className={`w-3 h-3 shrink-0 ${isDefaultDuration ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-700 dark:text-cyan-400'}`} />
                      <span className={`font-bold font-mono tabular-nums text-[11px] leading-none ${isDefaultDuration ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-700 dark:text-cyan-300'}`}>
                        {effectiveDuration}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Bouton Raccourcis & Réglages */}
              {metaVis.actions && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowShortcutsModal(true)}
                    className="hidden sm:flex p-1.5 rounded-lg border bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer items-center justify-center"
                    title="Raccourcis clavier & pédales (Touche ?)"
                    aria-label="Afficher les raccourcis clavier"
                  >
                    <Keyboard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
                    className={`w-11 h-11 sm:w-auto sm:h-auto sm:p-1.5 rounded-xl sm:rounded-lg border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shadow-xs cursor-pointer flex items-center justify-center ${
                      showSettingsDrawer
                        ? 'bg-blue-600 border-blue-500 text-white shadow-blue-500/20'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={wakeLock.isActive ? 'Options et réglages du chant (écran maintenu actif)' : 'Ouvrir les options et réglages du chant'}
                    aria-label="Options et réglages du chant"
                  >
                    <Settings2 className="w-4 h-4 sm:w-4 sm:h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Ligne Artiste, Album & Lead Setlist (compacte sur 1 ligne) */}
            {((metaVis.artist && song.artist) || (metaVis.album !== false && (song.album || parsedData.album)) || effectiveSongLeadName) && (
              <div className="w-full flex items-center gap-1.5 flex-nowrap overflow-hidden mb-1 text-xs">
                {metaVis.artist && song.artist && (
                  <div 
                    className="text-slate-700 dark:text-gray-300 font-medium truncate min-w-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  >
                    {song.artist}
                  </div>
                )}
                {metaVis.artist && song.artist && metaVis.album !== false && (song.album || parsedData.album) && (
                  <span className="text-slate-500 dark:text-gray-600 select-none shrink-0">·</span>
                )}
                {metaVis.album !== false && (song.album || parsedData.album) && (
                  <div
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-gray-400 truncate min-w-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                    title={`Album : ${(song.album || parsedData.album || '').trim()}`}
                  >
                    <Disc className="w-3 h-3 text-gray-500 shrink-0" />
                    <span className="truncate">{(song.album || parsedData.album || '').trim()}</span>
                  </div>
                )}
                {((metaVis.artist && song.artist) || (metaVis.album !== false && (song.album || parsedData.album))) && effectiveSongLeadName && (
                  <span className="text-slate-500 dark:text-gray-600 select-none shrink-0">·</span>
                )}
                {effectiveSongLeadName && (
                  <div
                    className="text-slate-600 dark:text-gray-400 truncate shrink-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  >
                    Lead : <span className="font-semibold text-slate-800 dark:text-gray-200">{effectiveSongLeadName}</span>
                  </div>
                )}
              </div>
            )}

            {/* Single Line Toolbar: Icon + Short Value Controls for Tonalité, Capo & BPM */}
            {metaVis.controlsBar && (
              <div className="flex items-center gap-1.5 flex-nowrap text-xs">
                {hasModulations && (
                  <button
                    type="button"
                    onClick={handleResetModulations}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-0 py-0.5 inline-flex items-center justify-center px-2 rounded-xl sm:rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-medium transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer shadow-xs shrink-0"
                    title="Réinitialiser toutes les modulations (Capo / Tonalité)"
                    aria-label="Réinitialiser toutes les modulations"
                  >
                    <X className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  </button>
                )}
                {/* Tonalité : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={keyButtonRef}
                  type="button"
                  onClick={() => {
                    const next = !showKeyMenu;
                    setShowKeyMenu(next);
                    setShowCapoMenu(false);
                    setShowTempoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setKeyPopoverStyle(calculatePopoverPos(keyButtonRef.current, 325));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer whitespace-nowrap ${
                    showKeyMenu
                      ? 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-blue-500 text-slate-900 dark:text-white ring-1 ring-blue-500/40'
                      : hasPersonalKey
                        ? 'bg-amber-500/15 dark:bg-amber-500/20 border-amber-500/70 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/25'
                        : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-blue-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={
                    hasPersonalKey
                      ? `Tonalité personnelle : ${baseKeyDisplay} (${isSetlistMode ? 'Setlist' : 'Répertoire'} : ${defaultBaseKeyDisplay})`
                      : 'Cliquer pour choisir la tonalité'
                  }
                  aria-label={`Tonalité ${baseKeyDisplay}${hasPersonalKey ? `, ${isSetlistMode ? 'Setlist' : 'Répertoire'} ${defaultBaseKeyDisplay}` : ''}`}
                >
                  <Music className={`w-3.5 h-3.5 shrink-0 ${hasPersonalKey ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`} style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className={`font-bold font-mono ${hasPersonalKey ? 'text-amber-800 dark:text-amber-200' : 'text-blue-600 dark:text-blue-400'}`} style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>{baseKeyDisplay}</span>
                  {hasPersonalKey && (
                    <span className="text-[10px] font-sans font-semibold text-amber-700/90 dark:text-amber-300/90 whitespace-nowrap">
                      · {isSetlistMode ? 'Setlist' : 'Répert.'} : <span className="font-mono">{defaultBaseKeyDisplay}</span>
                    </span>
                  )}
                  <ChevronDown className={`w-3 h-3 transition-transform ${hasPersonalKey ? 'text-amber-600 dark:text-amber-400/80' : 'text-blue-600 dark:text-blue-400/80'} ${showKeyMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderKeyMenuSheet()}
              </div>

              {/* Capodastre : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={capoButtonRef}
                  id="btn-song-capo"
                  type="button"
                  onClick={() => {
                    const next = !showCapoMenu;
                    setShowCapoMenu(next);
                    setShowKeyMenu(false);
                    setShowTempoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setCapoPopoverStyle(calculatePopoverPos(capoButtonRef.current));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 cursor-pointer ${
                    showCapoMenu
                      ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 text-purple-700 dark:text-purple-300 ring-1 ring-purple-500/40'
                      : effectiveCapo > 0
                      ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500/50 text-purple-700 dark:text-purple-300'
                      : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-purple-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={effectiveCapo > 0 && capoPlayedKey ? `Capodastre ${effectiveCapo} (Joué ${capoPlayedKey})` : 'Cliquer pour afficher et régler le capodastre'}
                  aria-label={`Capodastre ${effectiveCapo > 0 ? effectiveCapo : '0'}`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className="text-purple-600 dark:text-purple-400 font-bold font-mono tabular-nums" style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>
                    {effectiveCapo > 0 ? effectiveCapo : '0'}
                  </span>
                  <ChevronDown className={`w-3 h-3 text-purple-600 dark:text-purple-400/80 transition-transform ${showCapoMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderCapoMenuSheet()}
              </div>

              {/* Tempo / BPM : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={tempoButtonRef}
                  id="btn-song-tempo"
                  type="button"
                  onClick={() => {
                    const next = !showTempoMenu;
                    setShowTempoMenu(next);
                    setShowKeyMenu(false);
                    setShowCapoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setTempoPopoverStyle(calculatePopoverPos(tempoButtonRef.current));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer ${
                    showTempoMenu
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                      : isMetronomePlaying
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500/60 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40 shadow-xs'
                        : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-emerald-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={`Tempo : ${effectiveTempo} BPM — Cliquer pour régler`}
                  aria-label={`Tempo ${effectiveTempo} BPM`}
                >
                  <Gauge className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ${isMetronomePlaying ? 'animate-pulse' : ''}`} style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono tabular-nums" style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>{effectiveTempo}</span>
                  {isMetronomePlaying && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block shrink-0" />
                  )}
                  <ChevronDown className={`w-3 h-3 text-emerald-600 dark:text-emerald-400/80 transition-transform ${showTempoMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderTempoMenuSheet()}
              </div>
            </div>
            )}

            {/* Note / Instructions Section (Lecture seule) */}
            {metaVis.notes && effectiveNotes ? (
              <div 
                className="no-print mt-2 p-2 rounded-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] flex items-start gap-2.5 transition-all text-xs"
                style={{ fontSize: `${Math.max(11, displaySettings.typography.metadataSize)}px` }}
              >
                <div className="text-slate-700 dark:text-gray-300 font-sans italic flex-1">
                  <span className="text-amber-600 dark:text-amber-400/90 font-semibold not-italic mr-1.5">Note :</span>
                  {effectiveNotes}
                </div>
              </div>
            ) : null}
          </div>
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
                  className="h-9 w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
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
                  className="h-9 w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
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
                className="hidden min-[360px]:inline font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-gray-300 px-1 whitespace-nowrap shrink-0 select-none"
              >
                {remainingTimeLabel}
              </span>

              <div aria-hidden="true" className="w-px h-6 bg-slate-300/80 dark:bg-[#2E2E38] shrink-0" />

              {/* Quick Metronome / BPM Pulse Toggle */}
              <button
                type="button"
                onClick={() => {
                  handleToggleMetronome();
                  wakeDock();
                }}
                aria-pressed={isMetronomePlaying}
                aria-label={isMetronomePlaying ? `Arrêter le métronome (${effectiveTempo} BPM)` : `Lancer le métronome (${effectiveTempo} BPM)`}
                title={isMetronomePlaying ? `Arrêter le métronome (${effectiveTempo} BPM)` : `Lancer le métronome (${effectiveTempo} BPM)`}
                className={`h-11 px-2.5 sm:h-9 sm:px-2.5 rounded-xl border text-xs font-mono tabular-nums font-bold flex items-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer whitespace-nowrap shrink-0 ${
                  isMetronomePlaying
                    ? isMetronomeBeatPulse && !stageSettings.reduceMotion
                      ? 'bg-teal-600 border-teal-400 text-white scale-[1.04] ring-2 ring-teal-400/50'
                      : 'bg-teal-600/15 dark:bg-teal-500/20 hover:bg-teal-600/25 border-teal-500/60 text-teal-700 dark:text-teal-300'
                    : 'bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200'
                }`}
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span>{effectiveTempo}</span>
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
                  className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer shrink-0"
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

      {/* Modals & Popups (Hidden in Print) */}
      <div className="no-print">
        {showPdfModal && song && (
          <SetlistPdfModal
          setlist={{
            id: 'single-song',
            groupId: song.groupId,
            name: song.title,
            date: new Date().toISOString().split('T')[0],
            songIds: [song.id],
            targetDuration: 5
          }}
          songs={[song]}
          mode="song"
          allowCover={isInSetlist}
          onClose={() => setShowPdfModal(false)}
        />
      )}





      {/* Chord Library Modal */}
      <ChordModal
        isOpen={chordModalData.isOpen}
        onClose={() => setChordModalData(prev => ({ ...prev, isOpen: false }))}
        initialChord={chordModalData.chord}
        songChords={allSongChords}
        notation={stageSettings.notation}
        onSelectChord={(ch) => setChordModalData(prev => ({ ...prev, chord: ch }))}
        capo={effectiveCapo}
      />

      {/* Language Version & Relations Modal */}
      {song && (
        <LanguageVersionModal
          song={song}
          isOpen={showLanguageModal}
          onClose={() => setShowLanguageModal(false)}
        />
      )}

      {/* Quick Add Translation Modal (Bilingual Mode) */}
      {showAddTranslationModal && song && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-100"
          onClick={() => setShowAddTranslationModal(false)}
        >
          <div 
            className="w-full max-w-md bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#EDF1F5] dark:bg-[#1C1C22] border-b border-slate-300 dark:border-[#282832] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Ajouter une version traduite</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTranslationModal(false)}
                className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              {/* Option 1: Lier un chant */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#282834] space-y-2">
                <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider block">
                  1. Lier un chant existant
                </span>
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
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {availableSongsToLinkBilingual.length === 0 ? (
                    <div className="text-center py-2 text-[11px] text-gray-500">
                      Aucun chant disponible
                    </div>
                  ) : (
                    availableSongsToLinkBilingual.map((item) => {
                      const lMeta = getLanguageMeta(item.language);
                      return (
                        <div key={item.id} className="p-2 rounded-lg bg-white dark:bg-[#111115] hover:bg-slate-200/70 dark:hover:bg-[#1A1A22] border border-slate-200 dark:border-[#22222C] flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lMeta.badgeClass}`}>
                              {lMeta.code}
                            </span>
                            <span className="truncate text-slate-900 dark:text-white font-medium">{item.title}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLinkExistingAsTranslation(item.id)}
                            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            Afficher
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Option 2: Créer une nouvelle version */}
              {canManageSongs && (
                <form onSubmit={handleCreateNewTranslationFromReader} className="p-3 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#282834] space-y-2.5">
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
        </div>
      )}

      {/* Setlist Language Version Modal (Liste simpliste avec boutons Afficher et Remplacer) */}
      {showSetlistVersionModal && song && currentSetlist && (() => {
        const currentLangMeta = getLanguageMeta(song.language);
        const linkedVersions = getLinkedSongVersions(song, songs);

        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-100"
            onClick={() => setShowSetlistVersionModal(false)}
          >
            <div 
              className="w-full max-w-md bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header simple */}
              <div className="px-4 py-3.5 bg-[#EDF1F5] dark:bg-[#1B1B20] border-b border-slate-300 dark:border-[#282832] flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                      Versions disponibles
                    </h3>
                    <p className="text-[10px] text-slate-600 dark:text-gray-400 truncate mt-0.5">
                      Setlist : {currentSetlist.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSetlistVersionModal(false)}
                  className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Contenu : Mode Bilingue et Liste des versions */}
              <div className="p-3 sm:p-4 space-y-3 max-h-[calc(80vh-90px)] overflow-y-auto custom-scrollbar">

                {linkedVersions.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      {linkedVersions.map((lv) => {
                        const lvMeta = getLanguageMeta(lv.language);
                        return (
                          <div
                            key={lv.id}
                            className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#121215] border border-slate-300 dark:border-[#26262E] hover:border-slate-400 dark:hover:border-[#363642] transition-colors"
                          >
                            {/* Version info */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lvMeta.badgeClass}`}>
                                {lvMeta.code}
                              </span>
                              <div className="min-w-0">
                                <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate block leading-tight" title={lv.title}>
                                  {lv.title}
                                </span>
                                <span className="text-[10px] text-slate-600 dark:text-gray-400 truncate block leading-tight">
                                  {lv.artist || 'Auteur inconnu'} · <span className="tabular-nums">Tonalité {lv.key || '—'}</span>
                                </span>
                              </div>
                            </div>

                            {/* Boutons : « Afficher » et « Remplacer » */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleViewOnlyVersion(lv)}
                                className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222228] hover:bg-slate-200 dark:hover:bg-[#2C2C34] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white text-xs font-semibold border border-slate-300 dark:border-[#33333E] transition-colors cursor-pointer"
                              >
                                Afficher
                              </button>
                              {canManageSongs && (
                                <button
                                  type="button"
                                  onClick={() => handleReplaceCurrentSongInSetlist(lv)}
                                  className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                                >
                                  Remplacer
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Option secondaire : ajouter à la suite ou gérer */}
                    <div className="pt-2 border-t border-slate-200 dark:border-[#24242C] flex items-center justify-between gap-2 text-[11px] flex-wrap">
                      {canManageSongs && linkedVersions.length === 1 ? (
                        <button
                          type="button"
                          onClick={() => handleAddAfterCurrentSongInSetlist(linkedVersions[0], true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ajouter à la suite du chant</span>
                        </button>
                      ) : (
                        <span className="text-slate-500 dark:text-gray-400 tabular-nums">
                          {linkedVersions.length} version{linkedVersions.length > 1 ? 's' : ''} liée{linkedVersions.length > 1 ? 's' : ''}
                        </span>
                      )}

                      {canManageSongs && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowSetlistVersionModal(false);
                            setShowLanguageModal(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222228] hover:bg-slate-200 dark:hover:bg-[#2C2C34] border border-slate-300 dark:border-[#33333E] text-slate-700 dark:text-gray-200 font-semibold transition-colors cursor-pointer"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          <span>Gérer les versions</span>
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  /* Aucune version liée */
                  <div className="text-center py-5 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed max-w-xs mx-auto">
                      Ce chant ({currentLangMeta.name}) n'a pas encore d'autre version liée (langue ou artiste) dans le répertoire.
                    </p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setIsBilingualMode(true);
                          setShowSetlistVersionModal(false);
                          showFeedbackToast('Mode bilingue activé : ajoutez ou liez la version traduite à droite.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 border border-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                      >
                        <Columns className="w-3.5 h-3.5" />
                        <span>Ouvrir en 2 colonnes & traduire</span>
                      </button>
                      {canManageSongs && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowSetlistVersionModal(false);
                            setShowLanguageModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#202028] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-800 dark:text-gray-200 text-xs font-semibold border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Lier une version</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      </div>

      {/* Floating Toast Feedback for setlist modifications */}
      {feedbackToast && (
        <div className="no-print fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] sm:bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#EDF1F5]/95 dark:bg-[#1A1A20]/95 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-md text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200 max-w-[calc(100vw-24px)]">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">{feedbackToast}</span>
        </div>
      )}

      {/* Floating Audio, YouTube & Spotify Player */}
      {showAudioPlayer && (
        isAudioPlayerMinimized ? (
          <div className={`no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.5rem,var(--safe-bottom))] sm:right-[max(1.5rem,var(--safe-right))] z-50 flex items-center gap-2 p-1.5 pl-3 rounded-full bg-[#16161A]/95 shadow-2xl backdrop-blur-md animate-in fade-in duration-150 border ${
            activeAudioSource === 'spotify' ? 'border-emerald-500/50' : 'border-red-500/50'
          }`}>
            <span className={`w-2 h-2 rounded-full animate-ping shrink-0 ${
              activeAudioSource === 'spotify' ? 'bg-emerald-400' : 'bg-red-500'
            }`} />
            <span className="text-xs font-bold text-slate-900 dark:text-white max-w-[130px] truncate">{song.title}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
              activeAudioSource === 'spotify' 
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' 
                : 'bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/30'
            }`}>
              {activeAudioSource === 'spotify' ? 'Spotify' : (activeAudioSource === 'youtube' ? 'YouTube' : 'Audio')}
            </span>
            <button
              type="button"
              onClick={() => setIsAudioPlayerMinimized(false)}
              className="p-1 rounded-full text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Agrandir le lecteur"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowAudioPlayer(false)}
              className="p-1 rounded-full text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Fermer le lecteur"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.5rem,var(--safe-bottom))] sm:right-[max(1.5rem,var(--safe-right))] z-50 w-[calc(100vw-24px-var(--safe-left)-var(--safe-right))] sm:w-96 max-w-sm bg-slate-50/95 dark:bg-[#16161A]/95 border border-slate-300 dark:border-[#333] shadow-2xl rounded-2xl p-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-300 dark:border-[#282830]">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  activeAudioSource === 'spotify' 
                    ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400' 
                    : 'bg-red-600/20 text-red-600 dark:text-red-400'
                }`}>
                  {activeAudioSource === 'spotify' ? (
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{song.title}</div>
                  <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                    {activeAudioSource === 'spotify' 
                      ? 'Lecteur Spotify' 
                      : (activeAudioSource === 'youtube' ? 'Vidéo YouTube' : 'Piste Audio')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeAudioSource === 'spotify' && effectiveSpotifyUrl && (
                  <a
                    href={effectiveSpotifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir dans Spotify (nouvel onglet)"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeAudioSource === 'youtube' && (
                  <a
                    href={effectiveYoutubeUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent([parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' '))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir sur YouTube (nouvel onglet)"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeAudioSource === 'audio' && effectiveAudioUrl && (
                  <a
                    href={effectiveAudioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir dans un nouvel onglet"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setIsAudioPlayerMinimized(true)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Réduire"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAudioPlayer(false)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Switcher de source si plusieurs sources configurées */}
            {[Boolean(effectiveYoutubeUrl), hasSpotifyEmbed, Boolean(effectiveAudioUrl)].filter(Boolean).length > 1 && (
              <div className="flex items-center gap-1 mb-2 p-1 bg-white dark:bg-[#101014] rounded-lg border border-slate-200 dark:border-[#25252E]">
                {effectiveYoutubeUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('youtube')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'youtube'
                        ? 'bg-red-600/30 text-red-700 dark:text-red-200 border border-red-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <svg className="w-3 h-3 text-red-500 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                    <span>YouTube</span>
                  </button>
                )}
                {hasSpotifyEmbed && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('spotify')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'spotify'
                        ? 'bg-emerald-600/30 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <svg className="w-3 h-3 text-emerald-600 dark:text-emerald-400 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                    <span>Spotify</span>
                  </button>
                )}
                {effectiveAudioUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('audio')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'audio'
                        ? 'bg-blue-600/30 text-blue-700 dark:text-blue-200 border border-blue-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Music className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>Audio</span>
                  </button>
                )}
              </div>
            )}

            {/* Spotify Player Embed */}
            {activeAudioSource === 'spotify' && hasSpotifyEmbed && (
              <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-white dark:bg-[#121212] mb-1.5 shadow-md">
                <iframe
                  src={getSpotifyEmbedUrl(effectiveSpotifyUrl)!}
                  title={`Spotify: ${song.title}`}
                  className="w-full h-[152px] border-0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              </div>
            )}

            {/* Video Embed YouTube */}
            {activeAudioSource === 'youtube' && (() => {
              const query = [parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' ');
              const embedUrl = effectiveYoutubeUrl 
                ? getYouTubeEmbedUrl(effectiveYoutubeUrl) 
                : `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(query)}&autoplay=1`;
              
              if (embedUrl) {
                return (
                  <div>
                    <div className="rounded-lg overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-black aspect-video mb-2 shadow-md">
                      <iframe
                        src={embedUrl}
                        title={song.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                    {!effectiveYoutubeUrl && (
                      <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-gray-400 px-1 mb-1">
                        <span className="flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                          Recherche automatique YouTube
                        </span>
                        <a
                          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:underline flex items-center gap-0.5"
                        >
                          <span>Voir sur YouTube</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <div className="p-3 bg-white dark:bg-[#111114] rounded-lg text-center mb-2">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Ouvrir sur YouTube</span>
                  </a>
                </div>
              );
            })()}

            {/* Direct Audio Stream */}
            {activeAudioSource === 'audio' && effectiveAudioUrl && (
              <div>
                <div className="text-[10px] text-slate-600 dark:text-gray-400 font-medium mb-1 flex items-center justify-between">
                  <span>Piste audio directe</span>
                  {isDirectAudioUrl(effectiveAudioUrl) && <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">Fichier direct</span>}
                </div>
                <audio
                  controls
                  autoPlay
                  src={effectiveAudioUrl}
                  className="w-full h-9 rounded"
                />
              </div>
            )}
          </div>
        )
      )}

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
