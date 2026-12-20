import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Song, Setlist } from '../types';
import { 
  buildPresentationSlides, 
  buildBilingualPresentationSlides,
  buildBiblePresentationSlides,
  buildBilingualBiblePresentationSlides,
  cleanBibleVerseText,
  broadcastPresentationState, 
  pushPresentationStateToServer,
  PresentationSlide,
  PresentationState,
  PresentationQueueItem,
  PersistedPresentationSession,
  getSavedPresentationQueueSession,
  savePresentationQueueSession,
  groupPupitreSlidesForDisplay,
  getSavedFontScale,
  saveFontScale,
  getSavedBaseFontSize,
  saveBaseFontSize,
  DEFAULT_BASE_FONT_SIZE_PX,
  MIN_BASE_FONT_SIZE_PX,
  MAX_BASE_FONT_SIZE_PX,
  getSavedAutoLayout,
  saveAutoLayout,
  getSavedBackgroundImage,
  saveBackgroundImage,
  getSavedBackgroundOverlay,
  saveBackgroundOverlay,
  getTargetTimestampFromTime,
  formatRemainingTime,
  CountdownState,
  CountdownThemeId,
  COUNTDOWN_THEMES,
  getCountdownTheme,
  MediaPresentationState,
  DEFAULT_TEXT_ANIMATION,
  PresentationTextAnimationConfig,
  getSavedTextAnimation,
  saveTextAnimation,
  areTextAnimationsEqual,
  SectionJumpTarget,
  getSectionStartSlideIndices,
  resolveNextSectionSlideIndex,
  resolveDirectSlideIndex,
  ExternalDisplayStatus,
  resolveExternalDisplayStatus,
  subscribeToDisplayPresence,
  resolveFrozenBroadcastPayload
} from '../utils/presentationUtils';
import { stripParentheses } from '../utils/chordUtils';
import { AppSelect } from './AppSelect';
import { getLinkedSongVersions, getLanguageMeta, PRESET_LANGUAGES } from '../utils/languageUtils';
import { includesIgnoreAccents, getSongSearchScore } from '../utils/songSearchUtils';
import { PresentationBackgroundModal } from './PresentationBackgroundModal';
import { TextAnimationSettingsPanel } from './TextAnimationSettingsPanel';
import { BibleProjectionModule, BibleProjectionHandle } from './BibleProjectionModule';
import { MediaProjectionModule, MediaProjectionHandle } from './MediaProjectionModule';
import { AiTranslationModal } from './AiTranslationModal';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { shouldIgnoreShortcutEvent } from '../utils/keyboardShortcuts';
import { requestFullscreenSafe, exitFullscreenSafe, getIsNativeFullscreen } from '../utils/fullscreen';
import {
  AiSongTranslation,
  LinkedSongAlignment,
  buildChordProFromTranslation,
  toVirtualTranslatedSong,
  getSavedAiTranslations,
  saveAiTranslationToStorage,
  deleteAiTranslationFromStorage,
  extractSongBlocksForTranslation,
  buildLinkedPairKey,
  hashSongLyrics,
  hasIdenticalLyricsStructure,
  toVirtualAlignedLinkedSong,
  getSavedLinkedAlignments,
  saveLinkedAlignmentToStorage,
  deleteLinkedAlignmentFromStorage
} from '../utils/aiTranslationUtils';
import { alignSongAndTranslation } from '../services/songAlignmentService';
import { BiblePassageData } from '../types';
import { 
  Tv, 
  Film,
  ExternalLink, 
  EyeOff, 
  Eraser,
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Trash2, 
  ListMusic, 
  Search, 
  ArrowUp, 
  ArrowDown, 
  Music, 
  Check, 
  Sparkles,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Type,
  Image as ImageIcon,
  Sliders,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Timer,
  Clock,
  Play,
  Square,
  Palette,
  BookOpen,
  Columns,
  Globe,
  Lock,
  Languages,
  Edit3,
  LayoutGrid,
  Loader2,
  Keyboard,
  Repeat,
  AlertTriangle,
  CheckCircle2,
  Snowflake
} from 'lucide-react';

export type QueueItem = PresentationQueueItem;


const getTodayDateString = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const PresentationManager: React.FC = () => {
  const {
    songs,
    setlists,
    showNotification,
    linkSongs,
    createSong,
    updateSong,
    currentUser,
    isGuest,
    canManageSongs
  } = useApp();

  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);
  const setlistsById = useMemo(() => new Map(setlists.map(st => [st.id, st])), [setlists]);

  const initialSessionRef = useRef<PersistedPresentationSession | null | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    initialSessionRef.current = getSavedPresentationQueueSession(getTodayDateString());
  }

  // File de chants pour la projection avec support multi-setlists (restaurée si session du jour existante)
  const [queueItems, setQueueItems] = useState<QueueItem[]>(() => {
    if (initialSessionRef.current !== null && initialSessionRef.current !== undefined) {
      return initialSessionRef.current.queueItems;
    }

    const todayStr = getTodayDateString();
    const initialSongIds = new Set(songs.map(s => s.id));
    const todaySetlists = setlists.filter(st => 
      st.date && 
      (st.date === todayStr || st.date.startsWith(todayStr)) && 
      st.songIds && 
      st.songIds.length > 0
    );

    if (todaySetlists.length > 0) {
      const items: QueueItem[] = [];
      todaySetlists.forEach(st => {
        const validIds = initialSongIds.size > 0
          ? st.songIds.filter(songId => initialSongIds.has(songId))
          : st.songIds;
        validIds.forEach((songId, idx) => {
          items.push({
            uid: `${st.id}_${songId}_${idx}`,
            songId,
            setlistName: st.name,
            setlistId: st.id
          });
        });
      });
      return items;
    }

    return [];
  });

  // Suivi de l'empreinte synchronisée des setlists du jour pour déclencher la notification toast
  const lastSyncedTodaySigRef = useRef<string>(initialSessionRef.current?.lastSyncedTodaySig ?? '');
  const lastContinuousQueueSigRef = useRef<string>('');

  const queueSyncSignature = useMemo(() => {
    const setlistSig = setlists
      .map(st => `${st.id}:${st.date || ''}:${st.name}:${(st.songIds || []).join(',')}`)
      .join('|');
    const songIdsSig = songs.map(s => s.id).join(',');
    return `${setlistSig}::${songIdsSig}`;
  }, [setlists, songs]);

  // Synchronisation automatique des setlists pour la date du jour vers la file de projection
  useEffect(() => {
    const todayStr = getTodayDateString();
    const todaySetlists = setlists
      .filter(st => st.date && (st.date === todayStr || st.date.startsWith(todayStr)))
      .map(st => ({
        ...st,
        validSongIds: songsById.size > 0
          ? (st.songIds || []).filter(id => songsById.has(id))
          : (st.songIds || [])
      }))
      .filter(st => st.validSongIds.length > 0);

    if (todaySetlists.length === 0) return;

    const todaySig = todaySetlists
      .map(st => `${st.id}:${st.name}:${st.validSongIds.join(',')}`)
      .join('|');

    if (lastSyncedTodaySigRef.current !== todaySig) {
      lastSyncedTodaySigRef.current = todaySig;

      const todayItems: QueueItem[] = [];
      todaySetlists.forEach(st => {
        st.validSongIds.forEach((songId, idx) => {
          todayItems.push({
            uid: `${st.id}_${songId}_${idx}`,
            songId,
            setlistName: st.name,
            setlistId: st.id
          });
        });
      });

      setQueueItems(prev => {
        if (prev.length === 0) {
          return todayItems;
        }

        const todaySetlistIds = new Set(todaySetlists.map(s => s.id));
        const nonTodayItems = prev.filter(item => !item.setlistId || !todaySetlistIds.has(item.setlistId));
        const hadTodayItems = prev.some(item => item.setlistId && todaySetlistIds.has(item.setlistId));

        if (hadTodayItems) {
          return [...nonTodayItems, ...todayItems];
        }

        return [...prev, ...todayItems];
      });

      showNotification?.({
        title: 'File de projection mise à jour pour la date du jour',
        message: 'Projection queue updated for the current date',
        type: 'info'
      });
    }
  }, [setlists, songsById, showNotification]);

  // Synchronisation continue des autres setlists et purge des chants supprimés dans la file
  useEffect(() => {
    if (lastContinuousQueueSigRef.current === queueSyncSignature) return;
    lastContinuousQueueSigRef.current = queueSyncSignature;

    setQueueItems(prev => {
      if (prev.length === 0) return prev;
      const todayStr = getTodayDateString();
      const todaySetlistIds = new Set(
        setlists
          .filter(st => st.date && (st.date === todayStr || st.date.startsWith(todayStr)))
          .map(st => st.id)
      );

      const otherSetlistIdsInQueue: string[] = Array.from(
        new Set<string>(prev.map(i => i.setlistId).filter((id): id is string => Boolean(id) && !todaySetlistIds.has(id)))
      );

      let hasChanges = false;
      const rebuiltSetlists = new Map<string, QueueItem[]>();
      for (const sId of otherSetlistIdsInQueue) {
        const foundSetlist = setlists.find(s => s.id === sId);
        const validSetlistSongIds = foundSetlist
          ? (songsById.size > 0 ? (foundSetlist.songIds || []).filter(id => songsById.has(id)) : (foundSetlist.songIds || []))
          : [];

        if (foundSetlist && validSetlistSongIds.length > 0) {
          const currentItemsForSetlist = prev.filter(
            i => i.setlistId === sId && (songsById.size === 0 || (i.songId && songsById.has(i.songId)))
          );
          const currentSongIds = currentItemsForSetlist.map(i => i.songId);
          const isIdentical =
            currentSongIds.length === validSetlistSongIds.length &&
            currentSongIds.every((id, idx) => id === validSetlistSongIds[idx]);

          if (isIdentical) {
            rebuiltSetlists.set(sId, currentItemsForSetlist);
          } else {
            hasChanges = true;
            rebuiltSetlists.set(
              sId,
              validSetlistSongIds.map((songId, idx) => ({
                uid: `${foundSetlist.id}_${songId}_${idx}`,
                songId,
                setlistName: foundSetlist.name,
                setlistId: foundSetlist.id
              }))
            );
          }
        } else {
          hasChanges = true;
        }
      }

      let nextQueue: QueueItem[] = [];
      const insertedSetlistIds = new Set<string>();

      for (const item of prev) {
        if (songsById.size > 0 && item.type !== 'bible' && (!item.songId || !songsById.has(item.songId))) {
          hasChanges = true;
          continue;
        }
        if (!item.setlistId || todaySetlistIds.has(item.setlistId)) {
          nextQueue.push(item);
        } else if (!insertedSetlistIds.has(item.setlistId)) {
          insertedSetlistIds.add(item.setlistId);
          const replacement = rebuiltSetlists.get(item.setlistId);
          if (replacement) nextQueue.push(...replacement);
        }
      }

      return hasChanges ? nextQueue : prev;
    });
  }, [queueSyncSignature, setlists, songsById]);

  const [activeSongIndex, setActiveSongIndex] = useState<number>(() => initialSessionRef.current?.activeSongIndex ?? 0);
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(() => initialSessionRef.current?.activeSlideIndex ?? 0);
  const [isBlackout, setIsBlackout] = useState<boolean>(false);
  const [isTextHidden, setIsTextHidden] = useState<boolean>(false);

  // Persistance automatique de la file personnalisée et de la position active entre onglets / rechargements
  useEffect(() => {
    savePresentationQueueSession({
      queueItems,
      activeSongIndex,
      activeSlideIndex,
      lastSyncedTodaySig: lastSyncedTodaySigRef.current,
      savedDate: getTodayDateString()
    });
  }, [queueItems, activeSongIndex, activeSlideIndex, queueSyncSignature]);

  // Projection directe biblique & Onglet pupitre
  const [liveDirectBible, setLiveDirectBible] = useState<BiblePassageData | null>(null);
  const [liveDirectSecondaryBible, setLiveDirectSecondaryBible] = useState<BiblePassageData | null>(null);
  const [liveDirectBibleFormat, setLiveDirectBibleFormat] = useState<'stacked' | 'columns'>('stacked');
  const [liveDirectSlideIndex, setLiveDirectSlideIndex] = useState<number>(0);
  const [activePupitreTab, setActivePupitreTab] = useState<'songs' | 'bible' | 'media'>('songs');

  // Projection directe de Médias (Vidéos, Images, Audio)
  const [liveDirectMedia, setLiveDirectMedia] = useState<MediaPresentationState | null>(() => {
    try {
      const saved = localStorage.getItem('presentation_media_active');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const bibleModuleRef = useRef<BibleProjectionHandle | null>(null);
  const mediaModuleRef = useRef<MediaProjectionHandle | null>(null);
  const [canProjectMedia, setCanProjectMedia] = useState<boolean>(false);
  const [bibleBilingualState, setBibleBilingualState] = useState<{ enabled: boolean; format: 'stacked' | 'columns' }>({
    enabled: false,
    format: 'stacked'
  });
  const handleBibleBilingualStateChange = useCallback((enabled: boolean, format: 'stacked' | 'columns') => {
    setBibleBilingualState(prev => (prev.enabled === enabled && prev.format === format ? prev : { enabled, format }));
  }, []);


  // Échelle et taille de base de police globales pour l'écran externe (pilotées depuis la régie)
  const [fontScale, setFontScale] = useState<number>(() => getSavedFontScale());
  const [baseFontSize, setBaseFontSize] = useState<number>(() => getSavedBaseFontSize());

  // Micro-animations d'entrée / sortie des textes projetés
  const [textAnimation, setTextAnimation] = useState<PresentationTextAnimationConfig>(() => getSavedTextAnimation());

  const handleChangeTextAnimation = useCallback((next: PresentationTextAnimationConfig) => {
    setTextAnimation(next);
    saveTextAnimation(next);
  }, []);

  const handleResetTextAnimation = useCallback(() => {
    setTextAnimation(DEFAULT_TEXT_ANIMATION);
    saveTextAnimation(DEFAULT_TEXT_ANIMATION);
  }, []);

  // Menu unifié Réglages (Texte, Arrière-plan, Décompte, Animation)
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState<boolean>(false);
  const [settingsMenuTab, setSettingsMenuTab] = useState<'text' | 'background' | 'countdown' | 'animation'>('text');
  const settingsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSettingsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setIsSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSettingsMenuOpen]);

  // Référence de la colonne droite pour limiter la hauteur max de la file de projection
  const rightColRef = useRef<HTMLDivElement>(null);
  const [maxQueueHeight, setMaxQueueHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const el = rightColRef.current;
    if (!el) return;

    const updateHeight = () => {
      if (window.innerWidth >= 1024) {
        setMaxQueueHeight(el.offsetHeight);
      } else {
        setMaxQueueHeight(undefined);
      }
    };

    updateHeight();

    const observer = new ResizeObserver(() => {
      updateHeight();
    });
    observer.observe(el);
    window.addEventListener('resize', updateHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, []);

  // Image d'arrière-plan personnalisée et filtre sombre automatique
  const [backgroundImage, setBackgroundImage] = useState<string>(() => getSavedBackgroundImage());
  const [backgroundOverlay, setBackgroundOverlay] = useState<number>(() => getSavedBackgroundOverlay());
  const [isBackgroundModalOpen, setIsBackgroundModalOpen] = useState<boolean>(false);

  // Mode Bilingue en projection (chant original + version traduite)
  const [isBilingualMode, setIsBilingualMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('melobook_presentation_bilingual_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [bilingualFormat, setBilingualFormat] = useState<'stacked' | 'columns'>(() => {
    try {
      const saved = localStorage.getItem('melobook_presentation_bilingual_format');
      if (saved === 'columns' || saved === 'stacked') return saved;
    } catch {}
    return 'stacked';
  });

  const [selectedSecondarySongId, setSelectedSecondarySongId] = useState<string | null>(null);
  const [showBilingualModal, setShowBilingualModal] = useState<boolean>(false);
  const [bilingualSearchQuery, setBilingualSearchQuery] = useState<string>('');
  const [isTranslationMenuOpen, setIsTranslationMenuOpen] = useState<boolean>(false);

  // Traduction automatique par IA & édition manuelle locale (persistance localStorage)
  const [aiTranslations, setAiTranslations] = useState<Record<string, AiSongTranslation>>(() =>
    getSavedAiTranslations()
  );
  const [linkedAlignments, setLinkedAlignments] = useState<Record<string, LinkedSongAlignment>>(() =>
    getSavedLinkedAlignments()
  );
  const [isAligningLinked, setIsAligningLinked] = useState<boolean>(false);
  const [alignLinkedError, setAlignLinkedError] = useState<string | null>(null);
  const autoAlignAttemptedRef = useRef<Set<string>>(new Set());
  const [isAiTranslateModalOpen, setIsAiTranslateModalOpen] = useState<boolean>(false);
  const [aiTranslateInitialEdit, setAiTranslateInitialEdit] = useState<boolean>(false);

  const canSaveTranslationToLibrary = Boolean(!isGuest && currentUser && canManageSongs);

  // Mise en page automatique équilibrée (divise selon la longueur du texte)
  const [autoLayout, setAutoLayout] = useState<boolean>(() => getSavedAutoLayout());

  const handleToggleAutoLayout = useCallback(() => {
    const next = !autoLayout;
    setAutoLayout(next);
    saveAutoLayout(next);
    setActiveSlideIndex(0);
    showNotification?.({
      title: next ? 'Mise en page auto activée' : 'Mise en page standard (4 lignes max)',
      message: next
        ? 'Les paroles sont divisées en slides équilibrées selon la longueur du chant.'
        : 'Découpage fixe classique par blocs de 4 lignes.',
      type: 'info'
    });
  }, [autoLayout, showNotification]);

  const handleToggleBilingualMode = useCallback(() => {
    setIsBilingualMode(prev => {
      const next = !prev;
      try {
        localStorage.setItem('melobook_presentation_bilingual_mode', String(next));
      } catch {}
      return next;
    });
  }, []);

  const handleSetBilingualFormat = useCallback((format: 'stacked' | 'columns') => {
    setBilingualFormat(format);
    try {
      localStorage.setItem('melobook_presentation_bilingual_format', format);
    } catch {}
  }, []);

  const handleAdjustFontScale = useCallback((delta: number) => {
    setFontScale(prev => {
      const next = Math.max(0.5, Math.min(2.5, Math.round((prev + delta) * 20) / 20));
      saveFontScale(next);
      return next;
    });
  }, []);

  const handleResetFontScale = useCallback(() => {
    setFontScale(1.0);
    saveFontScale(1.0);
    setBaseFontSize(DEFAULT_BASE_FONT_SIZE_PX);
    saveBaseFontSize(DEFAULT_BASE_FONT_SIZE_PX);
  }, []);

  const handleSetFontScalePreset = useCallback((preset: number) => {
    setFontScale(preset);
    saveFontScale(preset);
  }, []);

  const handleAdjustBaseFontSize = useCallback((deltaPx: number) => {
    setBaseFontSize(prev => {
      const next = Math.max(MIN_BASE_FONT_SIZE_PX, Math.min(MAX_BASE_FONT_SIZE_PX, Math.round(prev + deltaPx)));
      saveBaseFontSize(next);
      return next;
    });
  }, []);

  const handleSetBaseFontSize = useCallback((sizePx: number) => {
    const next = Math.max(MIN_BASE_FONT_SIZE_PX, Math.min(MAX_BASE_FONT_SIZE_PX, Math.round(sizePx)));
    setBaseFontSize(next);
    saveBaseFontSize(next);
  }, []);

  const handleSelectBackground = useCallback((url: string) => {
    setBackgroundImage(url);
    saveBackgroundImage(url);
  }, []);

  const handleAdjustBackgroundOverlay = useCallback((overlay: number) => {
    setBackgroundOverlay(overlay);
    saveBackgroundOverlay(overlay);
  }, []);

  // Modal d'ajout d'un chant séparé (hors-setlist)
  const [isAddSongModalOpen, setIsAddSongModalOpen] = useState<boolean>(false);
  const [songModalSearch, setSongModalSearch] = useState<string>('');
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const regieContainerRef = useRef<HTMLDivElement>(null);
  const pupitreSlideRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const jumpToPupitreSlide = useCallback((targetIdx: number) => {
    setActiveSlideIndex(targetIdx);
    setIsBlackout(false);
    setIsTextHidden(false);
    requestAnimationFrame(() => {
      pupitreSlideRefs.current[targetIdx]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }, []);

  const toggleRegieFullscreen = useCallback(() => {
    if (getIsNativeFullscreen()) {
      exitFullscreenSafe();
    } else {
      requestFullscreenSafe(regieContainerRef.current || document.documentElement);
    }
  }, []);

  // Sélecteur de setlist
  const [isSetlistDropdownOpen, setIsSetlistDropdownOpen] = useState<boolean>(false);
  const setlistDropdownRef = useRef<HTMLDivElement>(null);

  const queuedSetlistIds = useMemo(() => {
    const ids = new Set<string>();
    queueItems.forEach(item => {
      if (item.setlistId) ids.add(item.setlistId);
    });
    return ids;
  }, [queueItems]);

  useEffect(() => {
    if (!isSetlistDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (setlistDropdownRef.current && !setlistDropdownRef.current.contains(e.target as Node)) {
        setIsSetlistDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSetlistDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isSetlistDropdownOpen]);

  // État pliable de la file de projection
  const [isQueueCollapsed, setIsQueueCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('presentation_queue_collapsed');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const toggleQueueCollapse = useCallback(() => {
    setIsQueueCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('presentation_queue_collapsed', String(next)); } catch {}
      return next;
    });
  }, []);

  // Décompte avant événement
  const [countdownActive, setCountdownActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem('presentation_countdown_active') === 'true';
    } catch {
      return false;
    }
  });

  const [countdownTime, setCountdownTime] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('presentation_countdown_time');
      if (saved) return saved;
    } catch {}
    const now = new Date();
    now.setMinutes(Math.ceil((now.getMinutes() + 10) / 5) * 5, 0, 0);
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  const [countdownTitle, setCountdownTitle] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('presentation_countdown_title');
      if (saved) return saved;
    } catch {}
    return 'Le culte commence dans';
  });

  // Thème visuel / style du décompte
  const [countdownThemeId, setCountdownThemeId] = useState<CountdownThemeId>(() => {
    try {
      const saved = localStorage.getItem('presentation_countdown_theme');
      if (saved && COUNTDOWN_THEMES.some(t => t.id === saved)) {
        return saved as CountdownThemeId;
      }
    } catch {}
    return 'neon-cyan';
  });

  const handleSelectCountdownTheme = useCallback((themeId: CountdownThemeId) => {
    setCountdownThemeId(themeId);
    try { localStorage.setItem('presentation_countdown_theme', themeId); } catch {}
  }, []);

  // Horloge locale régie pour rafraîchir l'affichage du décompte chaque seconde
  const [regieNow, setRegieNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setRegieNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleToggleCountdown = useCallback(() => {
    const next = !countdownActive;
    setCountdownActive(next);
    try { localStorage.setItem('presentation_countdown_active', String(next)); } catch {}
    if (next) {
      showNotification?.({
        title: 'Décompte diffusé sur l\'écran',
        message: `Début prévu à ${countdownTime}`,
        type: 'info'
      });
    } else {
      showNotification?.({
        title: 'Décompte arrêté',
        message: 'Diffusion standard des paroles',
        type: 'info'
      });
    }
  }, [countdownActive, countdownTime, showNotification]);

  const handleSetCountdownTime = useCallback((time: string) => {
    setCountdownTime(time);
    try { localStorage.setItem('presentation_countdown_time', time); } catch {}
  }, []);

  const handleAddMinutes = useCallback((mins: number) => {
    const target = new Date(Date.now() + mins * 60 * 1000);
    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');
    const formatted = `${hh}:${mm}`;
    setCountdownTime(formatted);
    try { localStorage.setItem('presentation_countdown_time', formatted); } catch {}
  }, []);

  const handleSetCountdownTitle = useCallback((title: string) => {
    setCountdownTitle(title);
    try { localStorage.setItem('presentation_countdown_title', title); } catch {}
  }, []);


  // Référence et présence de la pop-up / fenêtre de projection externe
  const popupRef = useRef<Window | null>(null);
  const [hasEverConnectedScreen, setHasEverConnectedScreen] = useState<boolean>(false);
  const [lastScreenHeartbeatAt, setLastScreenHeartbeatAt] = useState<number | null>(null);
  const [isScreenBlocked, setIsScreenBlocked] = useState<boolean>(false);
  const [popupClosedExplicitly, setPopupClosedExplicitly] = useState<boolean>(false);
  const [isClosedAlertDismissed, setIsClosedAlertDismissed] = useState<boolean>(false);
  const [screenPresenceNow, setScreenPresenceNow] = useState<number>(() => Date.now());
  const [isFrozen, setIsFrozen] = useState<boolean>(false);
  const [frozenState, setFrozenState] = useState<PresentationState | null>(null);
  const isFrozenRef = useRef<boolean>(false);
  const frozenStateRef = useRef<PresentationState | null>(null);
  const lastLiveStateRef = useRef<PresentationState | null>(null);
  isFrozenRef.current = isFrozen;
  frozenStateRef.current = frozenState;

  // Éléments visibles (résolus) dans la file de projection
  const visibleQueueCount = useMemo(() => {
    return queueItems.filter(item =>
      item.type === 'bible' ? Boolean(item.bibleData) : Boolean(item.songId && songsById.has(item.songId))
    ).length;
  }, [queueItems, songsById]);

  // Chants résolus dans la file
  const queueSongs: Song[] = useMemo(() => {
    return queueItems
      .filter(item => item.type !== 'bible' && Boolean(item.songId))
      .map(item => songsById.get(item.songId!))
      .filter((s): s is Song => Boolean(s));
  }, [queueItems, songsById]);

  // Élément actif dans la file de projection
  const currentQueueItem: QueueItem | null = useMemo(() => {
    if (queueItems.length === 0) return null;
    const clamped = Math.max(0, Math.min(queueItems.length - 1, activeSongIndex));
    return queueItems[clamped] || null;
  }, [queueItems, activeSongIndex]);

  // Chant actuellement sélectionné (si l'élément est un chant)
  const currentSong: Song | null = useMemo(() => {
    if (!currentQueueItem || currentQueueItem.type === 'bible' || !currentQueueItem.songId) return null;
    return songs.find(s => s.id === currentQueueItem.songId) || null;
  }, [currentQueueItem, songs]);

  useEffect(() => {
    setSelectedSecondarySongId(null);
  }, [currentSong?.id]);

  // Slides calculées pour le live direct biblique
  const liveDirectSlides: PresentationSlide[] = useMemo(() => {
    if (!liveDirectBible) return [];
    if (liveDirectSecondaryBible) {
      return buildBilingualBiblePresentationSlides(
        liveDirectBible,
        liveDirectSecondaryBible,
        liveDirectBibleFormat
      );
    }
    return buildBiblePresentationSlides(liveDirectBible);
  }, [liveDirectBible, liveDirectSecondaryBible, liveDirectBibleFormat]);

  // Versions liées linguistiques disponibles pour le chant actif
  const availableLinkedVersions = useMemo(() => {
    if (!currentSong) return [];
    return getLinkedSongVersions(currentSong, songs);
  }, [currentSong, songs]);

  const activeAiTranslation = useMemo(() => {
    if (!currentSong) return null;
    return aiTranslations[currentSong.id] || null;
  }, [currentSong, aiTranslations]);

  // Version traduite brute sélectionnée pour la projection bilingue (liée ou traduction IA)
  const rawSecondarySong: Song | null = useMemo(() => {
    if (!isBilingualMode || !currentSong) return null;
    if (selectedSecondarySongId === `ai_${currentSong.id}` && activeAiTranslation) {
      return toVirtualTranslatedSong(currentSong, activeAiTranslation);
    }
    if (selectedSecondarySongId) {
      const found = songs.find(s => s.id === selectedSecondarySongId);
      if (found) return found;
    }
    if (availableLinkedVersions.length > 0) {
      return availableLinkedVersions[0];
    }
    if (activeAiTranslation) {
      return toVirtualTranslatedSong(currentSong, activeAiTranslation);
    }
    return null;
  }, [isBilingualMode, currentSong, selectedSecondarySongId, songs, availableLinkedVersions, activeAiTranslation]);

  const isRealLinkedSecondary = Boolean(rawSecondarySong && !rawSecondarySong.id.startsWith('ai_'));

  const linkedAlignmentMeta = useMemo(() => {
    if (!currentSong || !rawSecondarySong || !isRealLinkedSecondary) {
      return {
        pairKey: '',
        primaryHash: '',
        secondaryHash: '',
        structuresMatch: true,
        alignment: null as LinkedSongAlignment | null
      };
    }
    const pairKey = buildLinkedPairKey(currentSong.id, rawSecondarySong.id);
    const primaryHash = hashSongLyrics(currentSong);
    const secondaryHash = hashSongLyrics(rawSecondarySong);
    const structuresMatch = hasIdenticalLyricsStructure(currentSong, rawSecondarySong);
    const saved = linkedAlignments[pairKey];
    const isValid = Boolean(
      saved &&
      saved.primaryHash === primaryHash &&
      saved.secondaryHash === secondaryHash &&
      Array.isArray(saved.blocks) &&
      saved.blocks.length > 0
    );
    return {
      pairKey,
      primaryHash,
      secondaryHash,
      structuresMatch,
      alignment: isValid ? saved : null
    };
  }, [currentSong, rawSecondarySong, isRealLinkedSecondary, linkedAlignments]);

  const secondarySong: Song | null = useMemo(() => {
    if (!rawSecondarySong) return null;
    if (currentSong && isRealLinkedSecondary) {
      if (linkedAlignmentMeta.alignment) {
        return toVirtualAlignedLinkedSong(currentSong, rawSecondarySong, linkedAlignmentMeta.alignment.blocks);
      }
      if (!linkedAlignmentMeta.structuresMatch) {
        return alignSongAndTranslation(currentSong, rawSecondarySong).alignedSong;
      }
    }
    return rawSecondarySong;
  }, [rawSecondarySong, currentSong, isRealLinkedSecondary, linkedAlignmentMeta.alignment, linkedAlignmentMeta.structuresMatch]);

  const handleAlignLinkedLyrics = useCallback(async (
    primary: Song,
    linked: Song,
    options?: { force?: boolean; silent?: boolean }
  ) => {
    const primaryBlocks = extractSongBlocksForTranslation(primary);
    const secondaryBlocks = extractSongBlocksForTranslation(linked);
    if (primaryBlocks.length === 0 || secondaryBlocks.length === 0) return;

    const pairKey = buildLinkedPairKey(primary.id, linked.id);
    const primaryHash = hashSongLyrics(primary);
    const secondaryHash = hashSongLyrics(linked);

    setIsAligningLinked(true);
    setAlignLinkedError(null);
    try {
      const response = await fetch('/api/align-linked-lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primaryTitle: primary.title,
          primaryLanguage: primary.language || 'Français',
          primaryBlocks: primaryBlocks.map(b => ({
            sectionTitle: b.sectionTitle,
            lines: b.originalLines
          })),
          secondaryTitle: linked.title,
          secondaryLanguage: linked.language || 'Anglais',
          secondaryBlocks: secondaryBlocks.map(b => ({
            sectionTitle: b.sectionTitle,
            lines: b.originalLines
          }))
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok || !Array.isArray(data?.blocks)) {
        throw new Error(data?.error || `Erreur serveur (${response.status})`);
      }

      const alignment: LinkedSongAlignment = {
        pairKey,
        primarySongId: primary.id,
        secondarySongId: linked.id,
        primaryHash,
        secondaryHash,
        blocks: data.blocks,
        updatedAt: Date.now()
      };
      const nextMap = saveLinkedAlignmentToStorage(alignment);
      setLinkedAlignments(nextMap);

      if (!options?.silent) {
        showNotification?.({
          title: 'Paroles alignées par IA',
          message: `« ${linked.title} » synchronisé avec « ${primary.title} »`,
          type: 'success'
        });
      }
    } catch (err: any) {
      const msg = err?.message || 'Impossible d’aligner les paroles par IA.';
      setAlignLinkedError(msg);
      if (!options?.silent) {
        showNotification?.({
          title: 'Échec de l’alignement IA',
          message: msg,
          type: 'error'
        });
      }
    } finally {
      setIsAligningLinked(false);
    }
  }, [showNotification]);

  const handleResetLinkedAlignment = useCallback((pairKey: string) => {
    if (!pairKey) return;
    const nextMap = deleteLinkedAlignmentFromStorage(pairKey);
    setLinkedAlignments(nextMap);
    setAlignLinkedError(null);
    showNotification?.({
      title: 'Alignement IA réinitialisé',
      message: 'Retour à la structure d’origine du chant lié.',
      type: 'info'
    });
  }, [showNotification]);

  // Alignement automatique par IA lorsqu'un chant lié a une structure différente
  useEffect(() => {
    if (!isBilingualMode || !currentSong || !rawSecondarySong || !isRealLinkedSecondary) {
      setAlignLinkedError(null);
      return;
    }
    if (linkedAlignmentMeta.structuresMatch || linkedAlignmentMeta.alignment || isAligningLinked) {
      return;
    }
    const attemptKey = `${linkedAlignmentMeta.pairKey}__${linkedAlignmentMeta.primaryHash}__${linkedAlignmentMeta.secondaryHash}`;
    if (autoAlignAttemptedRef.current.has(attemptKey)) {
      return;
    }
    autoAlignAttemptedRef.current.add(attemptKey);
    void handleAlignLinkedLyrics(currentSong, rawSecondarySong, { silent: false });
  }, [
    isBilingualMode,
    currentSong,
    rawSecondarySong,
    isRealLinkedSecondary,
    linkedAlignmentMeta,
    isAligningLinked,
    handleAlignLinkedLyrics
  ]);

  const handleApplyAiTranslation = useCallback((translation: AiSongTranslation) => {
    const nextMap = saveAiTranslationToStorage(translation);
    setAiTranslations(nextMap);
    setSelectedSecondarySongId(`ai_${translation.sourceSongId}`);
    setIsBilingualMode(true);
    try {
      localStorage.setItem('melobook_presentation_bilingual_mode', 'true');
    } catch {}
    showNotification?.({
      title: 'Traduction appliquée en projection',
      message: `${translation.translatedTitle} (${translation.targetLanguage})`,
      type: 'success'
    });
  }, [showNotification]);

  const handleSaveAiTranslationToLibrary = useCallback(async (translation: AiSongTranslation) => {
    if (!currentSong) return;
    const chordPro = buildChordProFromTranslation(translation.translatedTitle, translation.blocks);
    const existingLinkedId =
      translation.linkedSongId ||
      (secondarySong && !secondarySong.id.startsWith('ai_') ? secondarySong.id : undefined);

    if (!existingLinkedId) {
      showNotification?.({
        title: 'Traduction pour la projection',
        message: 'Cette traduction est enregistrée pour la projection (aucun nouveau chant créé dans le répertoire).',
        type: 'info'
      });
      const savedMap = saveAiTranslationToStorage(translation);
      setAiTranslations(savedMap);
      setIsBilingualMode(true);
      return;
    }

    await updateSong(existingLinkedId, {
      title: translation.translatedTitle,
      language: translation.targetLanguage,
      contentChordPro: chordPro
    });

    const savedMap = saveAiTranslationToStorage({
      ...translation,
      linkedSongId: existingLinkedId
    });
    setAiTranslations(savedMap);
    setSelectedSecondarySongId(existingLinkedId);
    setIsBilingualMode(true);
    try {
      localStorage.setItem('melobook_presentation_bilingual_mode', 'true');
    } catch {}
    showNotification?.({
      title: 'Chant lié mis à jour',
      message: `${translation.translatedTitle} (${translation.targetLanguage})`,
      type: 'success'
    });
  }, [currentSong, secondarySong, updateSong, showNotification]);

  const handleDeleteLocalAiTranslation = useCallback((sourceSongId: string) => {
    const nextMap = deleteAiTranslationFromStorage(sourceSongId);
    setAiTranslations(nextMap);
    if (selectedSecondarySongId === `ai_${sourceSongId}`) {
      setSelectedSecondarySongId(null);
    }
    showNotification?.({
      title: 'Traduction locale supprimée',
      message: 'Vous pouvez relancer une traduction IA à tout moment.',
      type: 'info'
    });
  }, [selectedSecondarySongId, showNotification]);

  const activeSectionRepeatsOverride = useMemo(() => {
    if (!currentQueueItem?.setlistId || !currentSong) return undefined;
    return setlistsById.get(currentQueueItem.setlistId)?.songOverrides?.[currentSong.id]?.sectionRepeats;
  }, [currentQueueItem?.setlistId, currentSong, setlistsById]);

  // Slides calculées pour l'élément actif de la file
  const queueItemSlides: PresentationSlide[] = useMemo(() => {
    if (!currentQueueItem) return [];
    if (currentQueueItem.type === 'bible' && currentQueueItem.bibleData) {
      if (currentQueueItem.secondaryBibleData) {
        return buildBilingualBiblePresentationSlides(
          currentQueueItem.bibleData,
          currentQueueItem.secondaryBibleData,
          currentQueueItem.bilingualBibleFormat || 'stacked'
        );
      }
      return buildBiblePresentationSlides(currentQueueItem.bibleData);
    }
    if (currentSong) {
      if (isBilingualMode && secondarySong) {
        return buildBilingualPresentationSlides(
          currentSong.contentChordPro || currentSong.content || '',
          secondarySong.contentChordPro || secondarySong.content || '',
          currentSong.title,
          secondarySong.title,
          currentSong.language || 'Français',
          secondarySong.language || 'Anglais',
          bilingualFormat,
          bilingualFormat === 'stacked' ? 3 : 4,
          { autoLayout, sectionRepeatsOverride: activeSectionRepeatsOverride }
        );
      }
      return buildPresentationSlides(
        currentSong.contentChordPro || currentSong.content || '',
        currentSong.title,
        undefined,
        { autoLayout, sectionRepeatsOverride: activeSectionRepeatsOverride }
      );
    }
    return [];
  }, [currentQueueItem, currentSong, isBilingualMode, secondarySong, bilingualFormat, autoLayout, activeSectionRepeatsOverride]);

  // Slides actuellement diffusées : priorité au Live Direct Biblique si actif
  const currentSlides: PresentationSlide[] = liveDirectBible ? liveDirectSlides : queueItemSlides;
  const effectiveSlideIndex = liveDirectBible ? liveDirectSlideIndex : activeSlideIndex;
  const clampedSlideIndex = Math.max(0, Math.min(Math.max(0, currentSlides.length - 1), effectiveSlideIndex));
  const activeSlide: PresentationSlide | null = currentSlides[clampedSlideIndex] || currentSlides[0] || null;

  const isPupitreSongView =
    activePupitreTab === 'songs' &&
    !liveDirectBible &&
    currentQueueItem?.type !== 'bible' &&
    currentSlides.length > 0;

  const pupitreCardShortcuts = useMemo(() => {
    if (!isPupitreSongView) {
      return {
        chorusStarts: new Set<number>(),
        bridgeStarts: new Set<number>(),
        verseStarts: new Set<number>(),
      };
    }
    return {
      chorusStarts: new Set(getSectionStartSlideIndices(currentSlides, 'chorus')),
      bridgeStarts: new Set(getSectionStartSlideIndices(currentSlides, 'bridge')),
      verseStarts: new Set(getSectionStartSlideIndices(currentSlides, 'verse')),
    };
  }, [isPupitreSongView, currentSlides]);

  const pupitreSlideGroups = useMemo(() => groupPupitreSlidesForDisplay(currentSlides), [currentSlides]);

  const nextSlidePreview = useMemo<{
    label: string;
    title: string;
    lines: string[];
    secondaryLine?: string;
    isNextQueueItem: boolean;
  } | null>(() => {
    if (countdownActive || liveDirectMedia?.isActive) return null;
    if (liveDirectBible) {
      const next = liveDirectSlides[liveDirectSlideIndex + 1];
      if (!next) return null;
      return {
        label: 'Diapo suivante',
        title: next.sectionTitle || `Diapo ${liveDirectSlideIndex + 2}`,
        lines: next.lines.map(l => cleanBibleVerseText(l)).filter(Boolean).slice(0, 2),
        secondaryLine: next.secondaryLines?.[0] ? cleanBibleVerseText(next.secondaryLines[0]) : undefined,
        isNextQueueItem: false,
      };
    }
    if (currentSlides.length > 0 && clampedSlideIndex + 1 < currentSlides.length) {
      const next = currentSlides[clampedSlideIndex + 1];
      const isBible = next.itemType === 'bible';
      return {
        label: 'Diapo suivante',
        title: next.sectionTitle || `Slide ${clampedSlideIndex + 2}`,
        lines: next.lines.map(l => (isBible ? cleanBibleVerseText(l) : l)).filter(Boolean).slice(0, 2),
        secondaryLine: next.secondaryLines?.[0]
          ? (isBible ? cleanBibleVerseText(next.secondaryLines[0]) : next.secondaryLines[0])
          : undefined,
        isNextQueueItem: false,
      };
    }
    if (activeSongIndex + 1 < queueItems.length) {
      const nextItem = queueItems[activeSongIndex + 1];
      if (nextItem.type === 'bible' && nextItem.bibleData) {
        const nextSlides = nextItem.secondaryBibleData
          ? buildBilingualBiblePresentationSlides(
              nextItem.bibleData,
              nextItem.secondaryBibleData,
              nextItem.bilingualBibleFormat || 'stacked'
            )
          : buildBiblePresentationSlides(nextItem.bibleData);
        const first = nextSlides[0];
        if (!first) return null;
        return {
          label: 'Élément suivant',
          title: `${nextItem.bibleData.referenceText} · ${first.sectionTitle}`,
          lines: first.lines.map(l => cleanBibleVerseText(l)).filter(Boolean).slice(0, 2),
          secondaryLine: first.secondaryLines?.[0] ? cleanBibleVerseText(first.secondaryLines[0]) : undefined,
          isNextQueueItem: true,
        };
      }
      if (nextItem.songId) {
        const nextSong = songsById.get(nextItem.songId);
        if (!nextSong) return null;
        const nextRepeats = nextItem.setlistId
          ? setlistsById.get(nextItem.setlistId)?.songOverrides?.[nextSong.id]?.sectionRepeats
          : undefined;
        const nextSlides = buildPresentationSlides(
          nextSong.contentChordPro || nextSong.content || '',
          nextSong.title,
          undefined,
          { autoLayout, sectionRepeatsOverride: nextRepeats }
        );
        const first = nextSlides[0];
        return {
          label: 'Chant suivant',
          title: `${stripParentheses(nextSong.title)}${first?.sectionTitle ? ` · ${first.sectionTitle}` : ''}`,
          lines: first ? first.lines.slice(0, 2) : [],
          isNextQueueItem: true,
        };
      }
    }
    return null;
  }, [
    countdownActive,
    liveDirectMedia?.isActive,
    liveDirectBible,
    liveDirectSlides,
    liveDirectSlideIndex,
    currentSlides,
    clampedSlideIndex,
    activeSongIndex,
    queueItems,
    songsById,
    setlistsById,
    autoLayout,
  ]);

  const emitPresentationState = useCallback((statePayload: PresentationState, forceResync: boolean = false) => {
    if (!isFrozenRef.current) {
      lastLiveStateRef.current = statePayload;
    } else if (!frozenStateRef.current) {
      frozenStateRef.current = statePayload;
      setFrozenState(statePayload);
    }

    const decision = resolveFrozenBroadcastPayload(
      statePayload,
      isFrozenRef.current,
      frozenStateRef.current,
      { forceResync }
    );
    if (!decision.shouldEmit || !decision.payloadToEmit) return;

    broadcastPresentationState(decision.payloadToEmit);
    pushPresentationStateToServer(decision.payloadToEmit);
    try {
      if (popupRef.current && !popupRef.current.closed) {
        popupRef.current.postMessage({
          type: 'MELOBOOK_PRESENTATION_UPDATE',
          state: decision.payloadToEmit
        }, '*');
      }
    } catch {}
  }, []);

  // Diffusion de l'état vers tous les canaux
  const broadcastCurrentState = useCallback((
    targetItem: QueueItem | null,
    targetSong: Song | null,
    slideIdx: number,
    blackout: boolean,
    scale: number,
    bgImg: string,
    bgOverlay: number,
    isCdActive: boolean,
    cdTime: string,
    cdTitle: string,
    cdThemeId: CountdownThemeId,
    liveBible: BiblePassageData | null,
    liveSecondaryBible: BiblePassageData | null,
    liveBibleFmt: 'stacked' | 'columns',
    liveBibleIdx: number,
    liveMedia: MediaPresentationState | null,
    pupitreTab: 'songs' | 'bible' | 'media',
    textHidden: boolean = false,
    forceResync: boolean = false
  ) => {
    const cdPayload: CountdownState | undefined = isCdActive ? {
      isActive: true,
      targetTime: cdTime,
      targetTimestamp: getTargetTimestampFromTime(cdTime),
      title: cdTitle.trim() || 'Le culte commence dans',
      themeId: cdThemeId
    } : undefined;

    // Priorité 0 : Live Direct Média si actif
    if (liveMedia?.isActive) {
      const statePayload: PresentationState = {
        songTitle: liveMedia.title,
        sectionTitle: liveMedia.type.toUpperCase(),
        lines: [],
        slideIndex: 0,
        totalSlides: 1,
        isBlackout: blackout,
        isTextHidden: textHidden,
        fontScale: scale,
        baseFontSize,
        backgroundImage: bgImg,
        backgroundOverlay: bgOverlay,
        countdown: cdPayload,
        textAnimation,
        media: liveMedia,
        itemType: 'media',
        updatedAt: Date.now()
      };

      emitPresentationState(statePayload, forceResync);
      return;
    }

    // Priorité 1 : Live Direct Biblique
    if (liveBible) {
      const bSlides = liveSecondaryBible
        ? buildBilingualBiblePresentationSlides(liveBible, liveSecondaryBible, liveBibleFmt)
        : buildBiblePresentationSlides(liveBible);
      const validIdx = Math.max(0, Math.min(Math.max(0, bSlides.length - 1), liveBibleIdx));
      const slide = bSlides[validIdx] || bSlides[0];

      const statePayload: PresentationState = {
        songTitle: liveBible.referenceText,
        sectionTitle: slide?.sectionTitle || '',
        lines: slide?.lines || [],
        slideIndex: validIdx,
        totalSlides: bSlides.length,
        isBlackout: blackout,
        isTextHidden: textHidden,
        fontScale: scale,
        baseFontSize,
        backgroundImage: bgImg,
        backgroundOverlay: bgOverlay,
        countdown: cdPayload,
        textAnimation,
        itemType: 'bible',
        bibleReference: slide?.bibleReference || `${liveBible.referenceText} (${liveBible.version})`,
        bibleVersion: slide?.version || liveBible.version,
        isBilingual: Boolean(liveSecondaryBible && slide?.isBilingual),
        bilingualFormat: slide?.bilingualFormat || liveBibleFmt,
        primaryLanguage: slide?.primaryLanguage || liveBible.version,
        secondaryLanguage: slide?.secondaryLanguage || liveSecondaryBible?.version,
        secondarySongTitle: liveSecondaryBible?.referenceText,
        secondaryLines: slide?.secondaryLines,
        updatedAt: Date.now()
      };

      emitPresentationState(statePayload, forceResync);
      return;
    }

    // Onglets Bible / Média sans diffusion directe active : laisser l'écran live intact jusqu'au clic sur Projeter


    // Priorité 2 : Élément de file de type Bible
    if (targetItem?.type === 'bible' && targetItem.bibleData) {
      const bSlides = targetItem.secondaryBibleData
        ? buildBilingualBiblePresentationSlides(
            targetItem.bibleData,
            targetItem.secondaryBibleData,
            targetItem.bilingualBibleFormat || 'stacked'
          )
        : buildBiblePresentationSlides(targetItem.bibleData);
      const validIdx = Math.max(0, Math.min(Math.max(0, bSlides.length - 1), slideIdx));
      const slide = bSlides[validIdx] || bSlides[0];

      const statePayload: PresentationState = {
        songTitle: targetItem.bibleData.referenceText,
        sectionTitle: slide?.sectionTitle || '',
        lines: slide?.lines || [],
        slideIndex: validIdx,
        totalSlides: bSlides.length,
        isBlackout: blackout,
        isTextHidden: textHidden,
        fontScale: scale,
        baseFontSize,
        backgroundImage: bgImg,
        backgroundOverlay: bgOverlay,
        countdown: cdPayload,
        textAnimation,
        itemType: 'bible',
        bibleReference: slide?.bibleReference || `${targetItem.bibleData.referenceText} (${targetItem.bibleData.version})`,
        bibleVersion: slide?.version || targetItem.bibleData.version,
        isBilingual: Boolean(targetItem.secondaryBibleData && slide?.isBilingual),
        bilingualFormat: slide?.bilingualFormat || targetItem.bilingualBibleFormat || 'stacked',
        primaryLanguage: slide?.primaryLanguage || targetItem.bibleData.version,
        secondaryLanguage: slide?.secondaryLanguage || targetItem.secondaryBibleData?.version,
        secondarySongTitle: targetItem.secondaryBibleData?.referenceText,
        secondaryLines: slide?.secondaryLines,
        updatedAt: Date.now()
      };

      emitPresentationState(statePayload, forceResync);
      return;
    }

    // Priorité 3 : Chant
    if (!targetSong) {
      const emptyState: PresentationState = {
        songTitle: '',
        sectionTitle: '',
        lines: [],
        slideIndex: 0,
        totalSlides: 0,
        isBlackout: blackout,
        isTextHidden: textHidden,
        fontScale: scale,
        baseFontSize,
        backgroundImage: bgImg,
        backgroundOverlay: bgOverlay,
        countdown: cdPayload,
        textAnimation,
        itemType: 'song',
        updatedAt: Date.now()
      };
      emitPresentationState(emptyState, forceResync);
      return;
    }

    const targetRepeatsOverride = targetItem?.setlistId
      ? setlistsById.get(targetItem.setlistId)?.songOverrides?.[targetSong.id]?.sectionRepeats
      : undefined;

    const slides = (isBilingualMode && secondarySong)
      ? buildBilingualPresentationSlides(
          targetSong.contentChordPro || targetSong.content || '',
          secondarySong.contentChordPro || secondarySong.content || '',
          targetSong.title,
          secondarySong.title,
          targetSong.language || 'Français',
          secondarySong.language || 'Anglais',
          bilingualFormat,
          bilingualFormat === 'stacked' ? 3 : 4,
          { autoLayout, sectionRepeatsOverride: targetRepeatsOverride }
        )
      : buildPresentationSlides(
          targetSong.contentChordPro || targetSong.content || '',
          targetSong.title,
          undefined,
          { autoLayout, sectionRepeatsOverride: targetRepeatsOverride }
        );
    const validIdx = Math.max(0, Math.min(Math.max(0, slides.length - 1), slideIdx));
    const slide = slides[validIdx] || slides[0];

    const statePayload: PresentationState = {
      songTitle: stripParentheses(targetSong.title),
      sectionTitle: slide?.sectionTitle || '',
      lines: slide?.lines || [],
      slideIndex: validIdx,
      totalSlides: slides.length,
      isBlackout: blackout,
      isTextHidden: textHidden,
      fontScale: scale,
      baseFontSize,
      backgroundImage: bgImg,
      backgroundOverlay: bgOverlay,
      countdown: cdPayload,
      textAnimation,
      itemType: 'song',
      isBilingual: Boolean(isBilingualMode && secondarySong),
      bilingualFormat: bilingualFormat,
      primaryLanguage: targetSong.language || 'Français',
      secondarySongTitle: secondarySong ? stripParentheses(secondarySong.title) : undefined,
      secondaryLanguage: secondarySong?.language || undefined,
      secondaryLines: slide?.secondaryLines || undefined,
      updatedAt: Date.now()
    };

    emitPresentationState(statePayload, forceResync);
  }, [isBilingualMode, secondarySong, bilingualFormat, autoLayout, baseFontSize, textAnimation, setlistsById, emitPresentationState]);

  // Synchronisation continue dès que le chant, la slide, l'échelle, le fond, le décompte, le live biblique ou le média change
  useEffect(() => {
    broadcastCurrentState(
      currentQueueItem,
      currentSong, 
      activeSlideIndex, 
      isBlackout, 
      fontScale, 
      backgroundImage, 
      backgroundOverlay, 
      countdownActive, 
      countdownTime, 
      countdownTitle, 
      countdownThemeId,
      liveDirectBible,
      liveDirectSecondaryBible,
      liveDirectBibleFormat,
      liveDirectSlideIndex,
      liveDirectMedia,
      activePupitreTab,
      isTextHidden
    );
  }, [
    currentQueueItem,
    currentSong, 
    activeSlideIndex, 
    isBlackout, 
    isTextHidden,
    fontScale, 
    backgroundImage, 
    backgroundOverlay, 
    countdownActive, 
    countdownTime, 
    countdownTitle, 
    countdownThemeId,
    liveDirectBible,
    liveDirectSecondaryBible,
    liveDirectBibleFormat,
    liveDirectSlideIndex,
    liveDirectMedia,
    activePupitreTab,
    isBilingualMode,
    secondarySong,
    bilingualFormat,
    autoLayout,
    isFrozen,
    broadcastCurrentState
  ]);

  // Écoute des messages venant de la pop-up (postMessage + BroadcastChannel présence)
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'MELOBOOK_PRESENTATION_READY' || e.data?.type === 'REQUEST_SYNC') {
        if (e.source) {
          popupRef.current = e.source as Window;
        }
        setHasEverConnectedScreen(true);
        setLastScreenHeartbeatAt(Date.now());
        setIsScreenBlocked(false);
        setPopupClosedExplicitly(false);
        setIsClosedAlertDismissed(false);
        broadcastCurrentState(
          currentQueueItem,
          currentSong, 
          activeSlideIndex, 
          isBlackout, 
          fontScale, 
          backgroundImage, 
          backgroundOverlay, 
          countdownActive, 
          countdownTime, 
          countdownTitle, 
          countdownThemeId,
          liveDirectBible,
          liveDirectSecondaryBible,
          liveDirectBibleFormat,
          liveDirectSlideIndex,
          liveDirectMedia,
          activePupitreTab,
          isTextHidden,
          true
        );
      } else if (e.data?.type === 'MELOBOOK_PRESENTATION_HEARTBEAT') {
        setHasEverConnectedScreen(true);
        setLastScreenHeartbeatAt(typeof e.data.timestamp === 'number' ? e.data.timestamp : Date.now());
        setIsScreenBlocked(false);
        setPopupClosedExplicitly(false);
        setIsClosedAlertDismissed(false);
      } else if (e.data?.type === 'MELOBOOK_PRESENTATION_CLOSED') {
        popupRef.current = null;
        setLastScreenHeartbeatAt(null);
        setPopupClosedExplicitly(true);
      } else if (e.data?.type === 'MELOBOOK_PRESENTATION_NAV') {
        if (typeof e.data.slideIndex === 'number') {
          if (liveDirectBible) {
            setLiveDirectSlideIndex(e.data.slideIndex);
          } else {
            setActiveSlideIndex(e.data.slideIndex);
          }
        }
        if (typeof e.data.isBlackout === 'boolean') {
          setIsBlackout(e.data.isBlackout);
        }
        if (typeof e.data.isTextHidden === 'boolean') {
          setIsTextHidden(e.data.isTextHidden);
        } else if (typeof e.data.slideIndex === 'number') {
          setIsTextHidden(false);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [currentQueueItem, currentSong, activeSlideIndex, isBlackout, isTextHidden, fontScale, backgroundImage, backgroundOverlay, countdownActive, countdownTime, countdownTitle, countdownThemeId, liveDirectBible, liveDirectSecondaryBible, liveDirectBibleFormat, liveDirectSlideIndex, liveDirectMedia, activePupitreTab, broadcastCurrentState]);

  useEffect(() => {
    const unsub = subscribeToDisplayPresence({
      onAlive: (ts) => {
        setHasEverConnectedScreen(true);
        setLastScreenHeartbeatAt(ts);
        setIsScreenBlocked(false);
        setPopupClosedExplicitly(false);
        setIsClosedAlertDismissed(false);
      },
      onClosed: () => {
        if (!popupRef.current || popupRef.current.closed) {
          popupRef.current = null;
          setLastScreenHeartbeatAt(null);
          setPopupClosedExplicitly(true);
        }
      },
    });
    const timer = setInterval(() => {
      if (popupRef.current && popupRef.current.closed) {
        popupRef.current = null;
        setLastScreenHeartbeatAt(null);
        setPopupClosedExplicitly(true);
      }
      setScreenPresenceNow(Date.now());
    }, 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  const externalScreenStatus: ExternalDisplayStatus = resolveExternalDisplayStatus({
    hasEverConnected: hasEverConnectedScreen,
    lastHeartbeatAt: lastScreenHeartbeatAt,
    now: screenPresenceNow,
    popupOpen: Boolean(popupRef.current && !popupRef.current.closed),
    popupClosedExplicitly,
    isBlocked: isScreenBlocked,
  });

  const prevExternalScreenStatusRef = useRef<ExternalDisplayStatus>('idle');
  useEffect(() => {
    if (prevExternalScreenStatusRef.current === 'connected' && externalScreenStatus === 'disconnected') {
      setIsClosedAlertDismissed(false);
      showNotification?.({
        title: 'Écran externe fermé',
        message: 'La fenêtre de projection est fermée. Cliquez sur « Rouvrir l\'écran ».',
        type: 'warning',
      });
    }
    prevExternalScreenStatusRef.current = externalScreenStatus;
  }, [externalScreenStatus, showNotification]);

  const toggleBlackout = useCallback(() => {
    setIsBlackout(prev => {
      const next = !prev;
      if (next) setIsTextHidden(false);
      return next;
    });
  }, []);

  const toggleTextHidden = useCallback(() => {
    setIsTextHidden(prev => {
      const next = !prev;
      if (next) setIsBlackout(false);
      return next;
    });
  }, []);

  const toggleFreeze = useCallback(() => {
    if (!isFrozenRef.current) {
      const snapshot = lastLiveStateRef.current;
      isFrozenRef.current = true;
      frozenStateRef.current = snapshot;
      setIsFrozen(true);
      setFrozenState(snapshot);
      showNotification?.({
        title: 'Écran salle figé',
        message: 'La sortie reste verrouillée pendant votre préparation (G pour dégeler).',
        type: 'info',
      });
    } else {
      isFrozenRef.current = false;
      frozenStateRef.current = null;
      setIsFrozen(false);
      setFrozenState(null);
      showNotification?.({
        title: 'Écran salle dégelé',
        message: 'La diapo préparée est maintenant diffusée en direct.',
        type: 'success',
      });
    }
  }, [showNotification]);

  // Raccourcis clavier pour naviguer dans la régie (écouteur stable via ref)
  const handleRegieKeyDownRef = useRef<(e: KeyboardEvent) => void>(() => {});
  handleRegieKeyDownRef.current = (e: KeyboardEvent) => {
    if (showShortcutsModal || isAddSongModalOpen || isBackgroundModalOpen || isAiTranslateModalOpen) return;
    if (shouldIgnoreShortcutEvent(e)) return;

    if (e.key === '?') {
      e.preventDefault();
      setShowShortcutsModal(true);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleRegieFullscreen();
    } else if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      toggleBlackout();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      toggleTextHidden();
    } else if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      toggleFreeze();
    } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
      e.preventDefault();
      handleAdjustFontScale(0.1);
    } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      handleAdjustFontScale(-0.1);
    } else if (e.key === '0' || e.code === 'Numpad0') {
      e.preventDefault();
      handleResetFontScale();
    } else if (['ArrowRight', ' ', 'PageDown', 'ArrowDown'].includes(e.key)) {
      if (activePupitreTab === 'bible' || activePupitreTab === 'media') return;
      e.preventDefault();
      goToNextSlide();
    } else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key)) {
      if (activePupitreTab === 'bible' || activePupitreTab === 'media') return;
      e.preventDefault();
      goToPrevSlide();
    } else if (isPupitreSongView) {
      const lowerKey = e.key.toLowerCase();
      if (lowerKey === 'r' || lowerKey === 'p' || lowerKey === 'v') {
        const target: SectionJumpTarget =
          lowerKey === 'r' ? 'chorus' : lowerKey === 'p' ? 'bridge' : 'verse';
        const targetIdx = resolveNextSectionSlideIndex(currentSlides, clampedSlideIndex, target);
        if (targetIdx !== null) {
          e.preventDefault();
          jumpToPupitreSlide(targetIdx);
        }
        return;
      }

      let digit: number | null = null;
      if (/^[1-9]$/.test(e.key)) {
        digit = parseInt(e.key, 10);
      } else {
        const numpadMatch = /^Numpad([1-9])$/.exec(e.code);
        if (numpadMatch) {
          digit = parseInt(numpadMatch[1], 10);
        }
      }
      if (digit !== null) {
        const targetIdx = resolveDirectSlideIndex(currentSlides.length, digit);
        if (targetIdx !== null) {
          e.preventDefault();
          jumpToPupitreSlide(targetIdx);
        }
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => handleRegieKeyDownRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Navigation dans les slides (gère à la fois le direct biblique et la file)
  const goToNextSlide = () => {
    if (liveDirectBible) {
      if (liveDirectSlideIndex < liveDirectSlides.length - 1) {
        setLiveDirectSlideIndex(i => i + 1);
        setIsTextHidden(false);
      }
      return;
    }
    if (activeSlideIndex < currentSlides.length - 1) {
      setActiveSlideIndex(i => i + 1);
      setIsTextHidden(false);
    } else if (activeSongIndex < queueItems.length - 1) {
      // Passer au chant / élément suivant
      setActiveSongIndex(i => i + 1);
      setActiveSlideIndex(0);
      setIsTextHidden(false);
    }
  };

  const goToPrevSlide = () => {
    if (liveDirectBible) {
      if (liveDirectSlideIndex > 0) {
        setLiveDirectSlideIndex(i => i - 1);
        setIsTextHidden(false);
      }
      return;
    }
    if (activeSlideIndex > 0) {
      setActiveSlideIndex(i => i - 1);
      setIsTextHidden(false);
    } else if (activeSongIndex > 0) {
      const prevIdx = activeSongIndex - 1;
      const prevItem = queueItems[prevIdx];
      let prevSlidesCount = 1;
      if (prevItem.type === 'bible' && prevItem.bibleData) {
        prevSlidesCount = prevItem.secondaryBibleData
          ? buildBilingualBiblePresentationSlides(
              prevItem.bibleData,
              prevItem.secondaryBibleData,
              prevItem.bilingualBibleFormat || 'stacked'
            ).length
          : buildBiblePresentationSlides(prevItem.bibleData).length;
      } else if (prevItem.songId) {
        const prevSong = songs.find(s => s.id === prevItem.songId);
        if (prevSong) {
          const prevRepeatsOverride = prevItem.setlistId
            ? setlistsById.get(prevItem.setlistId)?.songOverrides?.[prevSong.id]?.sectionRepeats
            : undefined;
          prevSlidesCount = buildPresentationSlides(
            prevSong.contentChordPro || prevSong.content || '',
            prevSong.title,
            undefined,
            { autoLayout, sectionRepeatsOverride: prevRepeatsOverride }
          ).length;
        }
      }
      setActiveSongIndex(prevIdx);
      setActiveSlideIndex(Math.max(0, prevSlidesCount - 1));
      setIsTextHidden(false);
    }
  };

  // Actions Bibliques pour le Module
  const handleProjectLiveBible = useCallback((
    passage: BiblePassageData,
    secondaryPassage?: BiblePassageData | null,
    format?: 'stacked' | 'columns'
  ) => {
    const chosenFormat = format || 'stacked';
    const chosenSecondary = secondaryPassage || null;
    setLiveDirectBible(passage);
    setLiveDirectSecondaryBible(chosenSecondary);
    setLiveDirectBibleFormat(chosenFormat);
    setLiveDirectSlideIndex(0);
    setIsBlackout(false);
    setIsTextHidden(false);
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
      passage,
      chosenSecondary,
      chosenFormat,
      0,
      liveDirectMedia,
      'bible'
    );
    showNotification?.({
      title: secondaryPassage ? 'Passage biblique bilingue en direct' : 'Passage biblique diffusé en direct',
      message: secondaryPassage 
        ? `${passage.referenceText} (${passage.version} • ${secondaryPassage.version}) est à l'écran`
        : `${passage.referenceText} (${passage.version}) est à l'écran`,
      type: 'info'
    });
  }, [
    currentQueueItem,
    currentSong,
    activeSlideIndex,
    fontScale,
    backgroundImage,
    backgroundOverlay,
    countdownActive,
    countdownTime,
    countdownTitle,
    countdownThemeId,
    liveDirectMedia,
    broadcastCurrentState,
    showNotification
  ]);

  const handleStopLiveBible = useCallback(() => {
    setLiveDirectBible(null);
    setLiveDirectSecondaryBible(null);
    setLiveDirectSlideIndex(0);
    broadcastCurrentState(
      currentQueueItem,
      currentSong,
      activeSlideIndex,
      isBlackout,
      fontScale,
      backgroundImage,
      backgroundOverlay,
      countdownActive,
      countdownTime,
      countdownTitle,
      countdownThemeId,
      null,
      null,
      'stacked',
      0,
      liveDirectMedia,
      activePupitreTab
    );
    showNotification?.({
      title: 'Diffusion biblique terminée',
      message: 'Retour au pupitre',
      type: 'info'
    });
  }, [
    currentQueueItem,
    currentSong,
    activeSlideIndex,
    isBlackout,
    fontScale,
    backgroundImage,
    backgroundOverlay,
    countdownActive,
    countdownTime,
    countdownTitle,
    countdownThemeId,
    liveDirectMedia,
    activePupitreTab,
    broadcastCurrentState,
    showNotification
  ]);

  const handleNextLiveVerse = useCallback(() => {
    if (liveDirectBible && liveDirectSlideIndex < liveDirectSlides.length - 1) {
      setLiveDirectSlideIndex(i => i + 1);
      setIsTextHidden(false);
    }
  }, [liveDirectBible, liveDirectSlideIndex, liveDirectSlides.length]);

  const handlePrevLiveVerse = useCallback(() => {
    if (liveDirectBible && liveDirectSlideIndex > 0) {
      setLiveDirectSlideIndex(i => i - 1);
      setIsTextHidden(false);
    }
  }, [liveDirectBible, liveDirectSlideIndex]);

  const handleAddBibleToQueue = useCallback((
    passage: BiblePassageData,
    secondaryPassage?: BiblePassageData | null,
    format?: 'stacked' | 'columns'
  ) => {
    const newItems: QueueItem[] = [];

    // Si le passage contient plusieurs versets sélectionnés, on ajoute chaque verset individuellement
    // pour que l'utilisateur puisse déplacer chaque verset où il le souhaite dans la file de projection !
    if (passage.verses && passage.verses.length > 1) {
      passage.verses.forEach((v) => {
        const singleVersePassage: BiblePassageData = {
          bookId: passage.bookId,
          bookName: passage.bookName,
          chapter: passage.chapter,
          verseStart: v.verseNumber,
          verseEnd: v.verseNumber,
          version: passage.version,
          referenceText: `${passage.bookName} ${passage.chapter}:${v.verseNumber}`,
          text: `${v.verseNumber}. ${v.text}`,
          verses: [v]
        };

        let singleSecondaryPassage: BiblePassageData | undefined = undefined;
        if (secondaryPassage) {
          const secV = secondaryPassage.verses.find(sv => sv.verseNumber === v.verseNumber);
          singleSecondaryPassage = {
            bookId: secondaryPassage.bookId,
            bookName: secondaryPassage.bookName,
            chapter: secondaryPassage.chapter,
            verseStart: v.verseNumber,
            verseEnd: v.verseNumber,
            version: secondaryPassage.version,
            referenceText: `${secondaryPassage.bookName} ${secondaryPassage.chapter}:${v.verseNumber}`,
            text: secV ? `${v.verseNumber}. ${secV.text}` : '',
            verses: secV ? [secV] : []
          };
        }

        newItems.push({
          uid: `bible_${passage.bookId}_${passage.chapter}_${v.verseNumber}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          type: 'bible',
          bibleData: singleVersePassage,
          secondaryBibleData: singleSecondaryPassage,
          bilingualBibleFormat: format || 'stacked',
          setlistName: 'Passages bibliques'
        });
      });
    } else {
      newItems.push({
        uid: `bible_${passage.bookId}_${passage.chapter}_${passage.verseStart}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'bible',
        bibleData: passage,
        secondaryBibleData: secondaryPassage || undefined,
        bilingualBibleFormat: format || 'stacked',
        setlistName: 'Passages bibliques'
      });
    }

    setQueueItems(prev => [...prev, ...newItems]);
    if (queueItems.length === 0) {
      setActiveSongIndex(0);
      setActiveSlideIndex(0);
    }

    showNotification?.({
      title: newItems.length > 1 ? `${newItems.length} versets ajoutés à la file` : 'Verset ajouté à la file',
      message: secondaryPassage
        ? `${passage.referenceText} (${passage.version} • ${secondaryPassage.version}) ajouté en mode bilingue.`
        : (newItems.length > 1 
          ? `${newItems.length} éléments individuels ajoutés. Vous pouvez les déplacer librement dans la file.`
          : `${passage.referenceText} (${passage.version}) ajouté comme élément individuel repositionnable.`),
      type: 'success'
    });
  }, [queueItems.length, showNotification]);

  // Actions Média pour le Module Média
  const handleProjectMedia = useCallback((media: MediaPresentationState) => {
    setLiveDirectMedia(media);
    setIsBlackout(false);
    setIsTextHidden(false);
    try { localStorage.setItem('presentation_media_active', JSON.stringify(media)); } catch {}
    showNotification?.({
      title: 'Média diffusé sur l\'écran',
      message: `${media.title} (${media.type.toUpperCase()})`,
      type: 'info'
    });
  }, [showNotification]);

  const handleStopMedia = useCallback(() => {
    setLiveDirectMedia(null);
    try { localStorage.removeItem('presentation_media_active'); } catch {}
    showNotification?.({
      title: 'Diffusion du média arrêtée',
      message: 'Retour à l\'affichage standard',
      type: 'info'
    });
  }, [showNotification]);

  // Ouvrir la pop-up de projection
  const handleOpenProjectionWindow = () => {
    const targetUrl = currentSong 
      ? `${window.location.origin}${window.location.pathname}?mode=presentation&songId=${encodeURIComponent(currentSong.id)}`
      : `${window.location.origin}${window.location.pathname}?mode=presentation`;

    broadcastCurrentState(
      currentQueueItem,
      currentSong, 
      activeSlideIndex, 
      isBlackout, 
      fontScale, 
      backgroundImage, 
      backgroundOverlay, 
      countdownActive, 
      countdownTime, 
      countdownTitle,
      countdownThemeId,
      liveDirectBible,
      liveDirectSecondaryBible,
      liveDirectBibleFormat,
      liveDirectSlideIndex,
      liveDirectMedia,
      activePupitreTab,
      isTextHidden,
      true
    );

    const win = window.open(
      targetUrl,
      'melobook_presentation_window',
      'width=1280,height=720,menubar=no,toolbar=no,location=no'
    );
    if (win) {
      popupRef.current = win;
      setHasEverConnectedScreen(true);
      setLastScreenHeartbeatAt(Date.now());
      setIsScreenBlocked(false);
      setPopupClosedExplicitly(false);
      setIsClosedAlertDismissed(false);
      try {
        win.focus();
      } catch {}
    } else {
      setIsScreenBlocked(true);
      setIsClosedAlertDismissed(false);
      showNotification?.({
        title: 'Fenêtre de projection bloquée',
        message: 'Autorisez les pop-ups pour ce site puis cliquez sur « Rouvrir l\'écran ».',
        type: 'error',
      });
    }
  };

  // Ajouter une setlist entière à la file
  const handleAddSetlist = (setlistId: string) => {
    const target = setlists.find(s => s.id === setlistId);
    if (!target || !target.songIds || target.songIds.length === 0) return;

    const validSongIds = target.songIds.filter(songId => songsById.has(songId));
    if (validSongIds.length === 0) {
      showNotification?.({
        title: target.name,
        message: 'Cette setlist ne contient aucun chant disponible.',
        type: 'info'
      });
      return;
    }

    const newItems: QueueItem[] = validSongIds.map((songId, idx) => ({
      uid: `${target.id}_${songId}_${Date.now()}_${idx}`,
      songId,
      setlistName: target.name,
      setlistId: target.id
    }));

    setQueueItems(prev => [...prev, ...newItems]);
    if (queueItems.length === 0) {
      setActiveSongIndex(0);
      setActiveSlideIndex(0);
    }
  };

  // Retirer une setlist entière de la file
  const handleRemoveSetlistFromQueue = (setlistName: string, setlistId?: string) => {
    const next = queueItems.filter(item =>
      setlistId ? item.setlistId !== setlistId : item.setlistName !== setlistName
    );
    setQueueItems(next);
    if (activeSongIndex >= next.length) {
      setActiveSongIndex(Math.max(0, next.length - 1));
      setActiveSlideIndex(0);
    }
  };

  // Liste filtrée pour le modal d'ajout de chant séparé
  const filteredModalSongs = useMemo(() => {
    const q = songModalSearch.trim();
    if (!q) return songs;
    return songs.filter(s =>
      getSongSearchScore(s, q) > 0 ||
      includesIgnoreAccents(s.title, q) ||
      includesIgnoreAccents(s.artist, q) ||
      includesIgnoreAccents(s.content, q)
    );
  }, [songs, songModalSearch]);

  // Ajouter un chant individuel séparé (hors-setlist)
  const handleAddIndividualSong = useCallback((song: Song) => {
    const newItem: QueueItem = {
      uid: `manual_${song.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'song',
      songId: song.id,
      setlistName: ''
    };
    setQueueItems(prev => [...prev, newItem]);
    if (queueItems.length === 0) {
      setActiveSongIndex(0);
      setActiveSlideIndex(0);
    }
    setIsAddSongModalOpen(false);
    setSongModalSearch('');
    showNotification?.({
      title: 'Chant séparé ajouté',
      message: `"${song.title}" ajouté à la file de projection (déplaçable et retirable).`,
      type: 'success'
    });
  }, [queueItems.length, showNotification]);

  // Retirer un chant de la file
  const handleRemoveSong = (indexToRemove: number) => {
    const next = queueItems.filter((_, idx) => idx !== indexToRemove);
    setQueueItems(next);
    if (activeSongIndex >= next.length) {
      setActiveSongIndex(Math.max(0, next.length - 1));
      setActiveSlideIndex(0);
    }
  };

  // Déplacer une setlist entière vers le haut ou vers le bas dans la file (préserve l'ordre interne des chants)
  const handleMoveSetlist = (setlistName: string, setlistId: string | undefined, direction: 'up' | 'down') => {
    const isTarget = (item: QueueItem) =>
      setlistId ? item.setlistId === setlistId : item.setlistName === setlistName;

    const startIndex = queueItems.findIndex(isTarget);
    if (startIndex === -1) return;

    let endIndex = startIndex;
    while (endIndex < queueItems.length - 1 && isTarget(queueItems[endIndex + 1])) {
      endIndex++;
    }

    const setlistSongs = queueItems.slice(startIndex, endIndex + 1);
    const count = setlistSongs.length;
    const currentUid = queueItems[activeSongIndex]?.uid;

    if (direction === 'up') {
      if (startIndex === 0) return;
      const prevIndex = startIndex - 1;
      const prevItem = queueItems[prevIndex];
      let targetInsertIndex = prevIndex;

      // Si l'élément précédent appartient à une autre setlist, remonter avant toute cette autre setlist
      if (prevItem.type !== 'bible' && (prevItem.setlistId || prevItem.setlistName)) {
        let otherStart = prevIndex;
        const isPrevSetlist = (i: QueueItem) =>
          prevItem.setlistId ? i.setlistId === prevItem.setlistId : i.setlistName === prevItem.setlistName;
        while (otherStart > 0 && isPrevSetlist(queueItems[otherStart - 1])) {
          otherStart--;
        }
        targetInsertIndex = otherStart;
      }

      const remaining = queueItems.filter((_, i) => i < startIndex || i > endIndex);
      remaining.splice(targetInsertIndex, 0, ...setlistSongs);
      const newActive = remaining.findIndex(i => i.uid === currentUid);
      setQueueItems(remaining);
      if (newActive !== -1) setActiveSongIndex(newActive);
    } else {
      if (endIndex >= queueItems.length - 1) return;
      const nextIndex = endIndex + 1;
      const nextItem = queueItems[nextIndex];
      let targetInsertAfterIndex = nextIndex;

      // Si l'élément suivant appartient à une autre setlist, descendre après toute cette autre setlist
      if (nextItem.type !== 'bible' && (nextItem.setlistId || nextItem.setlistName)) {
        let otherEnd = nextIndex;
        const isNextSetlist = (i: QueueItem) =>
          nextItem.setlistId ? i.setlistId === nextItem.setlistId : i.setlistName === nextItem.setlistName;
        while (otherEnd < queueItems.length - 1 && isNextSetlist(queueItems[otherEnd + 1])) {
          otherEnd++;
        }
        targetInsertAfterIndex = otherEnd;
      }

      const remaining = queueItems.filter((_, i) => i < startIndex || i > endIndex);
      const insertAt = targetInsertAfterIndex - count + 1;
      remaining.splice(insertAt, 0, ...setlistSongs);
      const newActive = remaining.findIndex(i => i.uid === currentUid);
      setQueueItems(remaining);
      if (newActive !== -1) setActiveSongIndex(newActive);
    }
  };

  // Déplacer un élément individuel (ex: verset biblique) dans la file
  const handleMoveSong = (index: number, direction: 'up' | 'down') => {
    const currentUid = queueItems[activeSongIndex]?.uid;
    const item = queueItems[index];
    if (!item) return;

    if (direction === 'up') {
      if (index <= 0) return;
      const prevIndex = index - 1;
      const prevItem = queueItems[prevIndex];
      let targetIndex = prevIndex;

      // Si l'élément précédent appartient à une setlist, sauter par-dessus toute la setlist pour ne pas la diviser
      if (prevItem.type !== 'bible' && (prevItem.setlistId || prevItem.setlistName)) {
        let otherStart = prevIndex;
        const isSetlist = (i: QueueItem) =>
          prevItem.setlistId ? i.setlistId === prevItem.setlistId : i.setlistName === prevItem.setlistName;
        while (otherStart > 0 && isSetlist(queueItems[otherStart - 1])) {
          otherStart--;
        }
        targetIndex = otherStart;
      }

      const next = [...queueItems];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      const newActive = next.findIndex(i => i.uid === currentUid);
      setQueueItems(next);
      if (newActive !== -1) setActiveSongIndex(newActive);
    } else {
      if (index >= queueItems.length - 1) return;
      const nextIndex = index + 1;
      const nextItem = queueItems[nextIndex];
      let targetIndex = nextIndex;

      // Si l'élément suivant appartient à une setlist, sauter après toute la setlist pour ne pas la diviser
      if (nextItem.type !== 'bible' && (nextItem.setlistId || nextItem.setlistName)) {
        let otherEnd = nextIndex;
        const isSetlist = (i: QueueItem) =>
          nextItem.setlistId ? i.setlistId === nextItem.setlistId : i.setlistName === nextItem.setlistName;
        while (otherEnd < queueItems.length - 1 && isSetlist(queueItems[otherEnd + 1])) {
          otherEnd++;
        }
        targetIndex = otherEnd;
      }

      const next = [...queueItems];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      const newActive = next.findIndex(i => i.uid === currentUid);
      setQueueItems(next);
      if (newActive !== -1) setActiveSongIndex(newActive);
    }
  };

  // Support du glisser-déposer (Drag & Drop) pour les versets individuels et les setlists entières
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggedSetlistKey, setDraggedSetlistKey] = useState<string | null>(null);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedIndex(index);
  };

  const handleSetlistDragStart = (e: React.DragEvent, setlistName: string, setlistId?: string) => {
    const key = setlistId || setlistName;
    e.dataTransfer.setData('text/plain', `setlist:${key}`);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedSetlistKey(key);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    setDragOverIndex(null);
    const rawData = e.dataTransfer.getData('text/plain');
    setDraggedIndex(null);
    setDraggedSetlistKey(null);

    if (!rawData) return;

    const currentUid = queueItems[activeSongIndex]?.uid;

    if (rawData.startsWith('setlist:')) {
      const draggedKey = rawData.replace('setlist:', '');
      const isTarget = (item: QueueItem) =>
        (item.setlistId || item.setlistName) === draggedKey;

      const startIndex = queueItems.findIndex(isTarget);
      if (startIndex === -1) return;

      let endIndex = startIndex;
      while (endIndex < queueItems.length - 1 && isTarget(queueItems[endIndex + 1])) {
        endIndex++;
      }

      const setlistSongs = queueItems.slice(startIndex, endIndex + 1);

      const remaining = queueItems.filter((_, i) => i < startIndex || i > endIndex);
      const adjustedTarget = targetIndex > startIndex 
        ? Math.max(0, targetIndex - setlistSongs.length)
        : targetIndex;
      remaining.splice(adjustedTarget, 0, ...setlistSongs);
      const newActive = remaining.findIndex(i => i.uid === currentUid);
      setQueueItems(remaining);
      if (newActive !== -1) setActiveSongIndex(newActive);
      return;
    }

    // Déplacement d'un élément individuel (ex: verset biblique)
    const sourceIndex = parseInt(rawData, 10);
    if (isNaN(sourceIndex) || sourceIndex === targetIndex) return;

    const next = [...queueItems];
    const [moved] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, moved);
    const newActive = next.findIndex(i => i.uid === currentUid);
    setQueueItems(next);
    if (newActive !== -1) setActiveSongIndex(newActive);
  };

  const cdRemaining = Math.max(0, getTargetTimestampFromTime(countdownTime) - regieNow);
  const cdInfo = formatRemainingTime(cdRemaining);

  return (
    <div ref={regieContainerRef} className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-12 text-slate-900 dark:text-[#E0E0E0] min-h-[calc(100dvh-var(--app-header-offset))] bg-[#F7F9FB] dark:bg-[#0D0D0F]">
      
      {/* 1. Barre d'action de régie */}
      <div className="flex items-center justify-end gap-2 flex-wrap mb-4">
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border font-semibold text-xs whitespace-nowrap ${
            externalScreenStatus === 'connected'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/70 text-emerald-700 dark:text-emerald-300'
              : externalScreenStatus === 'disconnected'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300'
              : externalScreenStatus === 'blocked'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300'
              : 'bg-white dark:bg-[#16161D] border-slate-300 dark:border-[#2A2A35] text-slate-600 dark:text-gray-400'
          }`}
          title={
            externalScreenStatus === 'connected'
              ? 'Une fenêtre de projection externe est active'
              : externalScreenStatus === 'disconnected'
              ? 'La fenêtre de projection a été fermée'
              : externalScreenStatus === 'blocked'
              ? 'L\'ouverture automatique a été bloquée par le navigateur'
              : 'Aucune fenêtre de projection ouverte'
          }
        >
          {externalScreenStatus === 'connected' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Tv className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {externalScreenStatus === 'connected'
              ? 'Écran connecté'
              : externalScreenStatus === 'disconnected'
              ? 'Écran fermé'
              : externalScreenStatus === 'blocked'
              ? 'Pop-up bloquée'
              : 'Écran non ouvert'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowShortcutsModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#16161D] border border-slate-300 dark:border-[#2A2A35] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222B] font-semibold text-xs transition-colors cursor-pointer"
          title="Raccourcis clavier de la régie (?)"
          aria-label="Afficher les raccourcis clavier de la régie"
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Raccourcis</span>
          <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#22222A] border border-slate-300 dark:border-[#343440] text-[10px] font-mono">?</kbd>
        </button>

        <button
          type="button"
          onClick={handleOpenProjectionWindow}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-md border font-semibold text-xs shadow-sm transition-all active:scale-95 whitespace-nowrap cursor-pointer ${
            externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
              ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
              : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
          }`}
          title="Ouvrir ou mettre au premier plan la fenêtre d'affichage pour l'écran externe"
        >
          <Tv className="w-3.5 h-3.5" />
          <span>
            {externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
              ? "Rouvrir l'écran"
              : externalScreenStatus === 'connected'
              ? "Focus écran externe"
              : "Ouvrir l'écran de projection"}
          </span>
          <ExternalLink className="w-3.5 h-3.5 opacity-80" />
        </button>
      </div>

      {(externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked') && !isClosedAlertDismissed && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 flex-wrap px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700/70 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              {externalScreenStatus === 'blocked'
                ? "L'ouverture de la fenêtre de projection a été bloquée par le navigateur. Autorisez les pop-ups puis réessayez."
                : "L'écran externe a été fermé. La régie reste active — rouvrez la fenêtre pour reprendre l'affichage en salle."}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenProjectionWindow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Rouvrir l'écran</span>
            </button>
            <button
              type="button"
              onClick={() => setIsClosedAlertDismissed(true)}
              className="p-1.5 rounded-md bg-white/80 dark:bg-[#1A1A22] border border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
              title="Masquer l'alerte"
              aria-label="Masquer l'alerte d'écran fermé"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Corps principal : 2/3 Choix des slides + 1/3 (Moniteur en direct & File de projection) */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 items-start ${activePupitreTab === 'songs' ? 'lg:items-stretch' : ''}`}>
        {/* Module Actif : Pupitre (Chants) OU Bible OU Média (pleine largeur) */}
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
                className="bg-transparent border-0 p-0 shadow-none"
              />
            ) : activePupitreTab === 'media' ? (
              <MediaProjectionModule
                ref={mediaModuleRef}
                activeMedia={liveDirectMedia}
                onProjectMedia={handleProjectMedia}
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

        {/* Colonne 1/3 (4 cols) : Aperçu en direct & File de projection */}
        <div className="col-span-1 lg:col-span-4 flex flex-col gap-4">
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

          {/* File de projection */}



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
                          const song = !isBible && item.songId ? songsById.get(item.songId) || null : null;
                          if (!isBible && !song) return null;
                          return { item, idx: rawIdx, isBible, song };
                        })
                        .filter((e): e is { item: QueueItem; idx: number; isBible: boolean; song: Song | null } => e !== null);

                      return visibleEntries.map(({ item, idx, isBible, song }, visibleIdx) => {
                      const isSetlistSong = !isBible && Boolean(item.setlistId);
                      const isIndividualItem = isBible || !item.setlistId;
                      const prevEntry = visibleIdx > 0 ? visibleEntries[visibleIdx - 1] : null;
                      const prevItem = prevEntry ? prevEntry.item : null;
                      const isFirstOfSetlist = isSetlistSong && (
                        !prevItem || 
                        prevItem.type === 'bible' || 
                        prevItem.setlistId !== item.setlistId
                      );

                      const isActive = idx === activeSongIndex && !liveDirectBible;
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
                              setLiveDirectBible(null);
                              setActiveSongIndex(idx);
                              setActiveSlideIndex(0);
                              setIsBlackout(false);
                              setIsTextHidden(false);
                              setActivePupitreTab('songs');
                            }}
                            className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer group select-none ${
                              isBeingDragged ? 'opacity-40 border-dashed border-gray-500' : ''
                            } ${
                              isDraggedOver ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-400' : ''
                            } ${
                              isActive
                                ? isBible
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/70 text-slate-900 dark:text-white shadow-md'
                                  : 'bg-blue-50 dark:bg-blue-950/40 border-blue-500/70 text-slate-900 dark:text-white shadow-md'
                                : isBible
                                ? 'bg-[#EDF1F5] dark:bg-[#181824] hover:bg-slate-200/70 dark:hover:bg-[#202030] border-amber-500/30 hover:border-amber-500/60 text-slate-800 dark:text-gray-200'
                                : isIndividualItem
                                ? 'bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200/70 dark:hover:bg-[#1E1E2C] border-emerald-500/25 hover:border-emerald-500/40 text-slate-800 dark:text-gray-200'
                                : 'bg-slate-50 dark:bg-[#18181D] hover:bg-slate-200/70 dark:hover:bg-[#202026] border-slate-300 dark:border-[#26262E] text-slate-700 dark:text-gray-300'
                            }`}
                            title={
                              isBible 
                                ? "Verset individuel - Glisser pour déplacer dans la file" 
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
                                  ? isBible ? 'bg-amber-500 text-black font-extrabold' : 'bg-blue-600 text-white' 
                                  : isBible ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30' : isIndividualItem ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' : 'bg-[#EDF1F5] dark:bg-[#25252D] text-slate-600 dark:text-gray-400'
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
                                    title={isBible ? "Retirer ce verset de la file" : "Retirer ce chant de la file"}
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
        </div>
      </div>

      {/* Modal de sélection d'arrière-plan et filtre sombre */}
      <PresentationBackgroundModal
        isOpen={isBackgroundModalOpen}
        onClose={() => setIsBackgroundModalOpen(false)}
        currentBackground={backgroundImage}
        onSelectBackground={handleSelectBackground}
        currentOverlay={backgroundOverlay}
        onAdjustOverlay={handleAdjustBackgroundOverlay}
      />

      {/* Modal de sélection de chant traduit pour la projection bilingue */}
      {showBilingualModal && currentSong && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowBilingualModal(false)}
        >
          <div 
            className="w-full max-w-lg bg-slate-50 dark:bg-[#14141A] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-5 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#22222E]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Columns className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Projection Bilingue</h3>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400">
                    Chant principal : <strong className="text-slate-900 dark:text-white">{currentSong.title}</strong> ({getLanguageMeta(currentSong.language).name})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBilingualModal(false)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Versions déjà liées */}
            <div className="py-3 border-b border-slate-200 dark:border-[#22222E] space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400 tracking-wider">
                Versions traduites liées
              </span>
              {availableLinkedVersions.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-gray-500 italic">Aucune version n'est encore liée à ce chant.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBilingualModal(false);
                      setAiTranslateInitialEdit(false);
                      setIsAiTranslateModalOpen(true);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-50 dark:from-cyan-600/25 to-indigo-600/25 hover:from-cyan-100 dark:hover:from-cyan-600/40 hover:to-indigo-600/40 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                    <span>Traduire automatiquement par IA</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                  {availableLinkedVersions.map((lv) => {
                    const lMeta = getLanguageMeta(lv.language);
                    const isSelected = secondarySong?.id === lv.id;
                    return (
                      <div
                        key={lv.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-slate-900 dark:text-white shadow-xs'
                            : 'bg-[#EDF1F5] dark:bg-[#181822] border-slate-300 dark:border-[#2A2A38] text-slate-800 dark:text-gray-200 hover:border-indigo-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{lv.title}</div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400">{lMeta.name}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSecondarySongId(lv.id);
                            setIsBilingualMode(true);
                            setShowBilingualModal(false);
                            showNotification?.({
                              title: 'Projection bilingue activée',
                              message: `Version ${lMeta.name} sélectionnée`,
                              type: 'info'
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-[#EDF1F5] dark:bg-[#222232] hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/40'
                          }`}
                        >
                          {isSelected ? 'Sélectionné' : 'Projeter'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rechercher et lier un autre chant du répertoire */}
            <div className="pt-3 flex-1 flex flex-col min-h-0 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400 tracking-wider">
                Ou choisir un chant du répertoire à projeter / lier
              </span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Rechercher par titre ou langue..."
                  value={bilingualSearchQuery}
                  onChange={(e) => setBilingualSearchQuery(e.target.value)}
                  className="w-full bg-[#EDF1F5] dark:bg-[#181820] border border-slate-300 dark:border-[#2E2E3C] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5 pr-1 max-h-52">
                {songs
                  .filter(s => s.id !== currentSong.id)
                  .filter(s => {
                    if (!bilingualSearchQuery.trim()) return true;
                    return (
                      includesIgnoreAccents(s.title, bilingualSearchQuery) ||
                      includesIgnoreAccents(s.language, bilingualSearchQuery)
                    );
                  })
                  .slice(0, 15)
                  .map(songItem => {
                    const lMeta = getLanguageMeta(songItem.language);
                    return (
                      <div
                        key={songItem.id}
                        className="p-2 rounded-xl bg-slate-50 dark:bg-[#16161E] hover:bg-slate-200/70 dark:hover:bg-[#1E1E28] border border-slate-300 dark:border-[#252532] flex items-center justify-between gap-2 text-xs transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{songItem.title}</div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400">{lMeta.name}</div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (linkSongs) {
                              try {
                                await linkSongs(currentSong.id, songItem.id);
                              } catch {}
                            }
                            setSelectedSecondarySongId(songItem.id);
                            setIsBilingualMode(true);
                            setShowBilingualModal(false);
                            showNotification?.({
                              title: 'Traduction liée et projetée',
                              message: `${songItem.title} affiché en mode bilingue`,
                              type: 'info'
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors shrink-0 shadow-xs cursor-pointer"
                        >
                          Lier & Projeter
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal d'ajout d'un chant séparé (hors-setlist) */}
      {isAddSongModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setIsAddSongModalOpen(false)}
        >
          <div 
            className="w-full max-w-lg bg-slate-50 dark:bg-[#14141A] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-5 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#22222E]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ajouter un chant séparé</h3>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400">
                    Chant individuel hors-liste (librement repositionnable et retirable)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSongModalOpen(false)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Barre de recherche */}
            <div className="pt-3 pb-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={songModalSearch}
                  onChange={(e) => setSongModalSearch(e.target.value)}
                  placeholder="Rechercher par titre, artiste, paroles..."
                  className="w-full bg-[#EDF1F5] dark:bg-[#1A1A24] border border-slate-300 dark:border-[#303042] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>
            </div>

            {/* Liste des chants */}
            <div className="space-y-1.5 overflow-y-auto custom-scrollbar flex-1 min-h-0 py-2">
              {filteredModalSongs.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-xs">
                  Aucun chant trouvé pour "{songModalSearch}"
                </div>
              ) : (
                filteredModalSongs.map((song) => {
                  const lMeta = getLanguageMeta(song.language);
                  return (
                    <div
                      key={song.id}
                      onClick={() => handleAddIndividualSong(song)}
                      className="p-2.5 rounded-xl border border-slate-300 dark:border-[#252532] hover:border-emerald-500/50 bg-slate-50 dark:bg-[#16161F] hover:bg-slate-200/70 dark:hover:bg-[#1E1E2B] transition-all flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors truncate">
                            {song.title}
                          </span>
                        </div>
                        {song.artist && (
                          <div className="text-[10px] text-slate-600 dark:text-gray-400 mt-0.5 truncate pl-7">
                            {song.artist}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddIndividualSong(song);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 group-hover:bg-emerald-600 text-emerald-300 group-hover:text-white border border-emerald-500/40 text-xs font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de traduction automatique par IA et d'édition manuelle */}
      {currentSong && (
        <AiTranslationModal
          isOpen={isAiTranslateModalOpen}
          onClose={() => setIsAiTranslateModalOpen(false)}
          song={currentSong}
          existingAiTranslation={activeAiTranslation}
          existingLinkedSong={
            rawSecondarySong && !rawSecondarySong.id.startsWith('ai_') ? rawSecondarySong : null
          }
          existingAlignedBlocks={linkedAlignmentMeta.alignment?.blocks || null}
          initialEditMode={aiTranslateInitialEdit}
          canSaveToLibrary={canSaveTranslationToLibrary}
          onApplyForProjection={handleApplyAiTranslation}
          onSaveToLibrary={handleSaveAiTranslationToLibrary}
          onDeleteLocalTranslation={handleDeleteLocalAiTranslation}
        />
      )}

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        mode="presentation"
      />

    </div>
  );
};
