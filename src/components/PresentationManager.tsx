import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from '../utils/safeStorage';
import { useApp } from '../context/AppContext';
import { Song } from '../types';
import { buildPresentationSlides, buildBilingualPresentationSlides, buildBiblePresentationSlides, buildBilingualBiblePresentationSlides, broadcastPresentationState, buildPresentationDisplayUrl, ensurePresentationSessionKey, pushPresentationStateToServer, rotatePresentationSessionKey, PresentationSlide, PresentationState, PresentationQueueItem, PersistedPresentationSession, getSavedPresentationQueueSession, savePresentationQueueSession, groupPupitreSlidesForDisplay, getSavedFontScale, saveFontScale, getSavedBaseFontSize, saveBaseFontSize, DEFAULT_BASE_FONT_SIZE_PX, MIN_BASE_FONT_SIZE_PX, MAX_BASE_FONT_SIZE_PX, getSavedAutoLayout, saveAutoLayout, PupitreViewMode, getSavedPupitreViewMode, savePupitreViewMode, remapSlideIndexForViewMode, getSavedBackgroundImage, saveBackgroundImage, getSavedBackgroundOverlay, saveBackgroundOverlay, getTargetTimestampFromTime, formatRemainingTime, CountdownState, CountdownThemeId, COUNTDOWN_THEMES, MediaPresentationState, clampMediaPageIndex, getMediaActiveUrl, getMediaPageCount, DEFAULT_TEXT_ANIMATION, PresentationTextAnimationConfig, getSavedTextAnimation, saveTextAnimation, areTextAnimationsEqual, SectionJumpTarget, getSectionStartSlideIndices, resolveNextSectionSlideIndex, resolveDirectSlideIndex, ExternalDisplayStatus, resolveExternalDisplayStatus, subscribeToDisplayPresence, resolveFrozenBroadcastPayload } from '../utils/presentationUtils';
import { importFilesToMediaStates } from '../utils/mediaImportUtils';
import { stripParentheses } from '../utils/chordUtils';
import { getLinkedSongVersions } from '../utils/languageUtils';
import { includesIgnoreAccents, getSongSearchScore } from '../utils/songSearchUtils';
import { BibleProjectionHandle } from './BibleProjectionModule';
import { MediaProjectionHandle } from './MediaProjectionModule';
import { shouldIgnoreShortcutEvent } from '../utils/keyboardShortcuts';
import { authFetch } from '../utils/authFetch';
import { requestFullscreenSafe, exitFullscreenSafe, getIsNativeFullscreen } from '../utils/fullscreen';
import {
  auth,
  db,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  logFirestoreError,
  OperationType
} from '../firebase';
import {
  AiSongTranslation,
  LinkedSongAlignment,
  buildSongTranslationDocId,
  toVirtualTranslatedSong,
  getSavedAiTranslations,
  replaceAiTranslationsInStorage,
  saveAiTranslationToStorage,
  deleteAiTranslationFromStorage,
  getTranslationsForSong,
  sanitizeTranslationForFirestore,
  normalizeTargetLangCode,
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

import { PresentationControlBar } from './presentation/PresentationControlBar';
import { PresentationModulePanel } from './presentation/PresentationModulePanel';
import { PresentationLiveMonitor } from './presentation/PresentationLiveMonitor';
import { PresentationQueuePanel } from './presentation/PresentationQueuePanel';
import { PresentationModals } from './presentation/PresentationModals';
import { PresentationPairingModal } from './presentation/PresentationPairingModal';
import { PresentationSettingsDrawer } from './presentation/PresentationSettingsDrawer';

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
    currentUser,
    currentGroup,
    isGuest
  } = useApp();

  const activeGroupId = currentGroup?.id || currentUser?.currentGroupId || undefined;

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
        if (songsById.size > 0 && item.type !== 'bible' && item.type !== 'media' && (!item.songId || !songsById.has(item.songId))) {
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
      const saved = safeStorageGet('presentation_media_active');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const bibleModuleRef = useRef<BibleProjectionHandle | null>(null);
  const mediaModuleRef = useRef<MediaProjectionHandle | null>(null);
  const [canProjectMedia, setCanProjectMedia] = useState<boolean>(false);
  const [isImportingMedia, setIsImportingMedia] = useState<boolean>(false);
  const [importProgressLabel, setImportProgressLabel] = useState<string | null>(null);
  const [canAddBibleToQueue, setCanAddBibleToQueue] = useState<boolean>(false);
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

  // Slide-over drawer Réglages (Texte, Arrière-plan, Décompte, Animation)
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState<boolean>(false);
  const [settingsMenuTab, setSettingsMenuTab] = useState<'text' | 'background' | 'countdown' | 'animation'>('text');

  // Modale Moniteur pour écrans mobiles / tablettes (< lg)
  const [isMobileMonitorOpen, setIsMobileMonitorOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!isMobileMonitorOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileMonitorOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isMobileMonitorOpen]);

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
      return safeStorageGet('melobook_presentation_bilingual_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [bilingualFormat, setBilingualFormat] = useState<'stacked' | 'columns'>(() => {
    try {
      const saved = safeStorageGet('melobook_presentation_bilingual_format');
      if (saved === 'columns' || saved === 'stacked') return saved;
    } catch {}
    return 'stacked';
  });

  const [selectedSecondarySongId, setSelectedSecondarySongId] = useState<string | null>(null);
  const [showBilingualModal, setShowBilingualModal] = useState<boolean>(false);
  const [bilingualSearchQuery, setBilingualSearchQuery] = useState<string>('');
  const [isTranslationMenuOpen, setIsTranslationMenuOpen] = useState<boolean>(false);

  // Traductions de projection (Firestore + cache localStorage hors-ligne, une entrée par chant et langue)
  const [aiTranslations, setAiTranslations] = useState<Record<string, AiSongTranslation>>(() =>
    getSavedAiTranslations(activeGroupId)
  );
  const [linkedAlignments, setLinkedAlignments] = useState<Record<string, LinkedSongAlignment>>(() =>
    getSavedLinkedAlignments()
  );
  const [isAligningLinked, setIsAligningLinked] = useState<boolean>(false);
  const [alignLinkedError, setAlignLinkedError] = useState<string | null>(null);
  const autoAlignAttemptedRef = useRef<Set<string>>(new Set());
  const autoAlignDisabledRef = useRef<boolean>(false);
  const [isAiTranslateModalOpen, setIsAiTranslateModalOpen] = useState<boolean>(false);
  const [aiTranslateInitialEdit, setAiTranslateInitialEdit] = useState<boolean>(false);

  const canTranslateWithAi = Boolean(
    !isGuest &&
    currentUser &&
    auth.currentUser &&
    !auth.currentUser.isAnonymous &&
    activeGroupId
  );

  // Hydratation immédiate depuis localStorage puis synchronisation temps réel Firestore (membres + invités si guestEnabled)
  useEffect(() => {
    setAiTranslations(getSavedAiTranslations(activeGroupId));
    if (!activeGroupId) return;
    if (isGuest && !currentGroup?.guestEnabled) return;

    const path = `groups/${activeGroupId}/song_translations`;
    const q = query(collection(db, path), limit(500));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const nextMap: Record<string, AiSongTranslation> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, any>;
          if (!data?.sourceSongId || !data?.targetLanguage || !Array.isArray(data?.blocks)) return;
          const langCode = normalizeTargetLangCode(data.targetLangCode || data.targetLanguage);
          const id = typeof data.id === 'string' && data.id ? data.id : docSnap.id;
          const updatedAtMs =
            typeof data.updatedAt?.toMillis === 'function'
              ? data.updatedAt.toMillis()
              : typeof data.updatedAt === 'number'
              ? data.updatedAt
              : Date.now();
          nextMap[id] = {
            id,
            groupId: activeGroupId,
            sourceSongId: String(data.sourceSongId),
            targetLanguage: String(data.targetLanguage),
            targetLangCode: langCode,
            translatedTitle: String(data.translatedTitle || ''),
            blocks: data.blocks,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
            updatedAt: updatedAtMs
          };
        });
        setAiTranslations(nextMap);
        replaceAiTranslationsInStorage(nextMap, activeGroupId);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [activeGroupId, isGuest, currentGroup?.guestEnabled]);

  // Mise en page automatique équilibrée (divise selon la longueur du texte)
  const [autoLayout, setAutoLayout] = useState<boolean>(() => getSavedAutoLayout());
  // Mode d'affichage du pupitre : structure complète ou liste simple de sections uniques
  const [pupitreViewMode, setPupitreViewMode] = useState<PupitreViewMode>(() => getSavedPupitreViewMode());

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
        safeStorageSet('melobook_presentation_bilingual_mode', String(next));
      } catch {}
      return next;
    });
  }, []);

  const handleSetBilingualFormat = useCallback((format: 'stacked' | 'columns') => {
    setBilingualFormat(format);
    try {
      safeStorageSet('melobook_presentation_bilingual_format', format);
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
  const [showPairingModal, setShowPairingModal] = useState<boolean>(false);
  const [pairingKeyVersion, setPairingKeyVersion] = useState<number>(0);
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
      const saved = safeStorageGet('presentation_queue_collapsed');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const toggleQueueCollapse = useCallback(() => {
    setIsQueueCollapsed(prev => {
      const next = !prev;
      try { safeStorageSet('presentation_queue_collapsed', String(next)); } catch {}
      return next;
    });
  }, []);

  // Décompte avant événement
  const [countdownActive, setCountdownActive] = useState<boolean>(() => {
    try {
      return safeStorageGet('presentation_countdown_active') === 'true';
    } catch {
      return false;
    }
  });

  const [countdownTime, setCountdownTime] = useState<string>(() => {
    try {
      const saved = safeStorageGet('presentation_countdown_time');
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
      const saved = safeStorageGet('presentation_countdown_title');
      if (saved) return saved;
    } catch {}
    return 'Le culte commence dans';
  });

  // Thème visuel / style du décompte
  const [countdownThemeId, setCountdownThemeId] = useState<CountdownThemeId>(() => {
    try {
      const saved = safeStorageGet('presentation_countdown_theme');
      if (saved && COUNTDOWN_THEMES.some(t => t.id === saved)) {
        return saved as CountdownThemeId;
      }
    } catch {}
    return 'neon-cyan';
  });

  const handleSelectCountdownTheme = useCallback((themeId: CountdownThemeId) => {
    setCountdownThemeId(themeId);
    try { safeStorageSet('presentation_countdown_theme', themeId); } catch {}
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
    try { safeStorageSet('presentation_countdown_active', String(next)); } catch {}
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
    try { safeStorageSet('presentation_countdown_time', time); } catch {}
  }, []);

  const handleAddMinutes = useCallback((mins: number) => {
    const target = new Date(Date.now() + mins * 60 * 1000);
    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');
    const formatted = `${hh}:${mm}`;
    setCountdownTime(formatted);
    try { safeStorageSet('presentation_countdown_time', formatted); } catch {}
  }, []);

  const handleSetCountdownTitle = useCallback((title: string) => {
    setCountdownTitle(title);
    try { safeStorageSet('presentation_countdown_title', title); } catch {}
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
      item.type === 'bible'
        ? Boolean(item.bibleData)
        : item.type === 'media'
        ? Boolean(item.mediaData)
        : Boolean(item.songId && songsById.has(item.songId))
    ).length;
  }, [queueItems, songsById]);

  // Chants résolus dans la file
  const queueSongs: Song[] = useMemo(() => {
    return queueItems
      .filter(item => item.type !== 'bible' && item.type !== 'media' && Boolean(item.songId))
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
    if (!currentQueueItem || currentQueueItem.type === 'bible' || currentQueueItem.type === 'media' || !currentQueueItem.songId) return null;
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

  const currentSongAiTranslations = useMemo(() => {
    if (!currentSong) return [];
    return getTranslationsForSong(aiTranslations, currentSong.id);
  }, [currentSong, aiTranslations]);

  const activeAiTranslation = useMemo(() => {
    if (!currentSong) return null;
    if (selectedSecondarySongId?.startsWith('ai_')) {
      const targetId = selectedSecondarySongId.slice(3);
      if (aiTranslations[targetId]?.sourceSongId === currentSong.id) {
        return aiTranslations[targetId];
      }
    }
    return currentSongAiTranslations[0] || aiTranslations[currentSong.id] || null;
  }, [currentSong, selectedSecondarySongId, aiTranslations, currentSongAiTranslations]);

  // Version traduite brute sélectionnée pour la projection bilingue (liée ou traduction IA)
  const rawSecondarySong: Song | null = useMemo(() => {
    if (!isBilingualMode || !currentSong) return null;
    if (selectedSecondarySongId?.startsWith('ai_')) {
      const targetId = selectedSecondarySongId.slice(3);
      const exact = aiTranslations[targetId];
      if (exact && exact.sourceSongId === currentSong.id) {
        return toVirtualTranslatedSong(currentSong, exact);
      }
      if (activeAiTranslation) {
        return toVirtualTranslatedSong(currentSong, activeAiTranslation);
      }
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
  }, [isBilingualMode, currentSong, selectedSecondarySongId, songs, availableLinkedVersions, aiTranslations, activeAiTranslation]);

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

    if (options?.force) {
      autoAlignDisabledRef.current = false;
    }

    setIsAligningLinked(true);
    setAlignLinkedError(null);
    try {
      const response = await authFetch('/api/align-linked-lyrics', {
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
        if (response.status === 402) {
          autoAlignDisabledRef.current = true;
        }
        throw new Error(data?.error || `Erreur serveur (${response.status})`);
      }

      autoAlignDisabledRef.current = false;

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
    if (autoAlignDisabledRef.current || linkedAlignmentMeta.structuresMatch || linkedAlignmentMeta.alignment || isAligningLinked) {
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

  const handleSaveProjectionTranslation = useCallback(async (translation: AiSongTranslation): Promise<void> => {
    const langCode = normalizeTargetLangCode(translation.targetLangCode || translation.targetLanguage);
    const docId = translation.id || buildSongTranslationDocId(translation.sourceSongId, langCode);
    const localCopy: AiSongTranslation = {
      ...translation,
      id: docId,
      groupId: activeGroupId,
      targetLangCode: langCode,
      updatedAt: Date.now()
    };

    const nextMap = saveAiTranslationToStorage(localCopy, activeGroupId);
    setAiTranslations(nextMap);

    const uid = auth.currentUser?.uid || currentUser?.uid;
    if (!canTranslateWithAi || !activeGroupId || !uid) return;

    const clean = sanitizeTranslationForFirestore(localCopy, activeGroupId, uid);
    const docPath = `groups/${activeGroupId}/song_translations/${clean.id}`;
    const docRef = doc(db, 'groups', activeGroupId, 'song_translations', clean.id);
    const existsLocally = Boolean(aiTranslations[clean.id]);

    try {
      if (existsLocally) {
        try {
          await updateDoc(docRef, {
            targetLanguage: clean.targetLanguage,
            translatedTitle: clean.translatedTitle,
            blocks: clean.blocks,
            updatedBy: clean.updatedBy,
            updatedAt: serverTimestamp()
          });
          return;
        } catch (updateErr: any) {
          if (updateErr?.code !== 'not-found') {
            throw updateErr;
          }
        }
      }
      await setDoc(docRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, docPath);
      showNotification?.({
        title: 'Traduction enregistrée localement',
        message: 'Sauvegarde distante impossible pour le moment (hors-ligne ou droits insuffisants).',
        type: 'info'
      });
    }
  }, [activeGroupId, aiTranslations, canTranslateWithAi, currentUser?.uid, showNotification]);

  const handleApplyAiTranslation = useCallback(async (translation: AiSongTranslation) => {
    const langCode = normalizeTargetLangCode(translation.targetLangCode || translation.targetLanguage);
    const docId = translation.id || buildSongTranslationDocId(translation.sourceSongId, langCode);
    if (canTranslateWithAi) {
      await handleSaveProjectionTranslation({ ...translation, id: docId, targetLangCode: langCode });
    }
    setSelectedSecondarySongId(`ai_${docId}`);
    setIsBilingualMode(true);
    try {
      safeStorageSet('melobook_presentation_bilingual_mode', 'true');
    } catch {}
    showNotification?.({
      title: 'Traduction appliquée en projection',
      message: `${translation.translatedTitle} (${translation.targetLanguage})`,
      type: 'success'
    });
  }, [canTranslateWithAi, handleSaveProjectionTranslation, showNotification]);

  const handleDeleteProjectionTranslation = useCallback(async (translationId: string) => {
    if (!canTranslateWithAi) return;
    const nextMap = deleteAiTranslationFromStorage(translationId, activeGroupId);
    setAiTranslations(nextMap);
    if (selectedSecondarySongId === `ai_${translationId}`) {
      setSelectedSecondarySongId(null);
    }

    if (activeGroupId) {
      const docPath = `groups/${activeGroupId}/song_translations/${translationId}`;
      try {
        await deleteDoc(doc(db, 'groups', activeGroupId, 'song_translations', translationId));
      } catch (error) {
        logFirestoreError(error, OperationType.DELETE, docPath);
      }
    }

    showNotification?.({
      title: 'Traduction supprimée',
      message: 'Vous pouvez relancer une traduction IA à tout moment.',
      type: 'info'
    });
  }, [activeGroupId, canTranslateWithAi, selectedSecondarySongId, showNotification]);

  const activeSongOverride = useMemo(() => {
    if (!currentQueueItem?.setlistId || !currentSong) return undefined;
    return setlistsById.get(currentQueueItem.setlistId)?.songOverrides?.[currentSong.id];
  }, [currentQueueItem?.setlistId, currentSong, setlistsById]);
  const activeSectionRepeatsOverride = activeSongOverride?.sectionRepeats;
  const activeSectionStructureOverride = activeSongOverride?.sectionStructure;

  // Slides calculées pour l'élément actif de la file
  const queueItemSlides: PresentationSlide[] = useMemo(() => {
    if (!currentQueueItem) return [];
    if (currentQueueItem.type === 'media') return [];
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
          {
            autoLayout,
            sectionRepeatsOverride: activeSectionRepeatsOverride,
            sectionStructureOverride: activeSectionStructureOverride,
            viewMode: pupitreViewMode,
          }
        );
      }
      return buildPresentationSlides(
        currentSong.contentChordPro || currentSong.content || '',
        currentSong.title,
        undefined,
        {
          autoLayout,
          sectionRepeatsOverride: activeSectionRepeatsOverride,
          sectionStructureOverride: activeSectionStructureOverride,
          viewMode: pupitreViewMode,
        }
      );
    }
    return [];
  }, [currentQueueItem, currentSong, isBilingualMode, secondarySong, bilingualFormat, autoLayout, activeSectionRepeatsOverride, activeSectionStructureOverride, pupitreViewMode]);

  const handleChangePupitreViewMode = useCallback((nextMode: PupitreViewMode) => {
    if (nextMode === pupitreViewMode) return;
    if (currentSong && currentQueueItem?.type !== 'bible' && currentQueueItem?.type !== 'media') {
      const nextSlides = (isBilingualMode && secondarySong)
        ? buildBilingualPresentationSlides(
            currentSong.contentChordPro || currentSong.content || '',
            secondarySong.contentChordPro || secondarySong.content || '',
            currentSong.title,
            secondarySong.title,
            currentSong.language || 'Français',
            secondarySong.language || 'Anglais',
            bilingualFormat,
            bilingualFormat === 'stacked' ? 3 : 4,
            {
              autoLayout,
              sectionRepeatsOverride: activeSectionRepeatsOverride,
              sectionStructureOverride: activeSectionStructureOverride,
              viewMode: nextMode,
            }
          )
        : buildPresentationSlides(
            currentSong.contentChordPro || currentSong.content || '',
            currentSong.title,
            undefined,
            {
              autoLayout,
              sectionRepeatsOverride: activeSectionRepeatsOverride,
              sectionStructureOverride: activeSectionStructureOverride,
              viewMode: nextMode,
            }
          );
      setActiveSlideIndex(prev => remapSlideIndexForViewMode(prev, queueItemSlides, nextSlides));
    }
    setPupitreViewMode(nextMode);
    savePupitreViewMode(nextMode);
  }, [
    pupitreViewMode,
    currentSong,
    currentQueueItem,
    isBilingualMode,
    secondarySong,
    bilingualFormat,
    autoLayout,
    activeSectionRepeatsOverride,
    activeSectionStructureOverride,
    queueItemSlides,
  ]);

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

  const emitPresentationState = useCallback((statePayload: PresentationState, forceResync: boolean = false) => {
    if (!isFrozenRef.current) {
      lastLiveStateRef.current = statePayload;
    } else if (!frozenStateRef.current) {
      frozenStateRef.current = statePayload;
      setFrozenState(statePayload);
    }

    const decision = resolveFrozenBroadcastPayload(
      activeGroupId && !statePayload.groupId ? { ...statePayload, groupId: activeGroupId } : statePayload,
      isFrozenRef.current,
      frozenStateRef.current,
      { forceResync }
    );
    if (!decision.shouldEmit || !decision.payloadToEmit) return;

    broadcastPresentationState(decision.payloadToEmit);
    try {
      if (popupRef.current && !popupRef.current.closed) {
        popupRef.current.postMessage({
          type: 'MELOBOOK_PRESENTATION_UPDATE',
          state: decision.payloadToEmit
        }, window.location.origin);
      }
    } catch {}
  }, [activeGroupId]);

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
      const isPdfMedia = liveMedia.type === 'pdf';
      const pdfPageCount = isPdfMedia ? getMediaPageCount(liveMedia) : 1;
      const pdfPageIndex = isPdfMedia ? clampMediaPageIndex(liveMedia, liveMedia.pageIndex ?? 0) : 0;
      const normalizedMedia: MediaPresentationState = isPdfMedia
        ? {
            ...liveMedia,
            pageIndex: pdfPageIndex,
            pageCount: pdfPageCount,
            url: getMediaActiveUrl(liveMedia, pdfPageIndex),
          }
        : liveMedia;
      const statePayload: PresentationState = {
        songTitle: normalizedMedia.title,
        sectionTitle: isPdfMedia && pdfPageCount > 1 ? `PDF · ${pdfPageIndex + 1}/${pdfPageCount}` : normalizedMedia.type.toUpperCase(),
        lines: [],
        slideIndex: pdfPageIndex,
        totalSlides: pdfPageCount,
        isBlackout: blackout,
        isTextHidden: textHidden,
        fontScale: scale,
        baseFontSize,
        backgroundImage: bgImg,
        backgroundOverlay: bgOverlay,
        countdown: cdPayload,
        textAnimation,
        media: normalizedMedia,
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
    if (targetItem?.type === 'media') {
      return;
    }
    if (!liveBible && pupitreTab === 'bible' && targetItem?.type === 'bible') {
      return;
    }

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

    const targetOverride = targetItem?.setlistId
      ? setlistsById.get(targetItem.setlistId)?.songOverrides?.[targetSong.id]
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
          {
            autoLayout,
            sectionRepeatsOverride: targetOverride?.sectionRepeats,
            sectionStructureOverride: targetOverride?.sectionStructure,
            viewMode: pupitreViewMode,
          }
        )
      : buildPresentationSlides(
          targetSong.contentChordPro || targetSong.content || '',
          targetSong.title,
          undefined,
          {
            autoLayout,
            sectionRepeatsOverride: targetOverride?.sectionRepeats,
            sectionStructureOverride: targetOverride?.sectionStructure,
            viewMode: pupitreViewMode,
          }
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
  }, [isBilingualMode, secondarySong, bilingualFormat, autoLayout, pupitreViewMode, baseFontSize, textAnimation, setlistsById, emitPresentationState]);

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
    pupitreViewMode,
    isFrozen,
    broadcastCurrentState
  ]);

  // Sélection d'une page d'un PDF actif (met à jour direct, file et moniteur)
  const handleSelectMediaPage = useCallback((pageIndex: number) => {
    setLiveDirectMedia(prev => {
      if (!prev || prev.type !== 'pdf') return prev;
      const nextIdx = clampMediaPageIndex(prev, pageIndex);
      const updated: MediaPresentationState = {
        ...prev,
        pageIndex: nextIdx,
        pageCount: getMediaPageCount(prev),
        url: getMediaActiveUrl(prev, nextIdx),
      };
      try { safeStorageSet('presentation_media_active', JSON.stringify(updated)); } catch {}
      setQueueItems(qPrev =>
        qPrev.map((it, idx) =>
          idx === activeSongIndex && it.type === 'media' && it.mediaData?.type === 'pdf'
            ? {
                ...it,
                mediaData: {
                  ...it.mediaData,
                  pageIndex: nextIdx,
                  pageCount: getMediaPageCount(it.mediaData),
                  url: getMediaActiveUrl(it.mediaData, nextIdx),
                },
              }
            : it
        )
      );
      setActiveSlideIndex(nextIdx);
      return updated;
    });
    setIsTextHidden(false);
  }, [activeSongIndex]);

  // Écoute des messages venant de la pop-up (postMessage + BroadcastChannel présence)
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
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
          } else if (liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf') {
            handleSelectMediaPage(e.data.slideIndex);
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
  }, [currentQueueItem, currentSong, activeSlideIndex, isBlackout, isTextHidden, fontScale, backgroundImage, backgroundOverlay, countdownActive, countdownTime, countdownTitle, countdownThemeId, liveDirectBible, liveDirectSecondaryBible, liveDirectBibleFormat, liveDirectSlideIndex, liveDirectMedia, activePupitreTab, broadcastCurrentState, handleSelectMediaPage]);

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
    if (showShortcutsModal || showPairingModal || isAddSongModalOpen || isBackgroundModalOpen || isAiTranslateModalOpen) return;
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
      const isLivePdfMedia = Boolean(liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf' && !liveDirectBible);
      if (activePupitreTab === 'bible' || (activePupitreTab === 'media' && !isLivePdfMedia)) return;
      e.preventDefault();
      goToNextSlide();
    } else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key)) {
      const isLivePdfMedia = Boolean(liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf' && !liveDirectBible);
      if (activePupitreTab === 'bible' || (activePupitreTab === 'media' && !isLivePdfMedia)) return;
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

  // Navigation dans les slides (gère à la fois le direct biblique, les PDF multi-pages et la file)
  const goToNextSlide = () => {
    if (liveDirectBible) {
      if (liveDirectSlideIndex < liveDirectSlides.length - 1) {
        setLiveDirectSlideIndex(i => i + 1);
        setIsTextHidden(false);
      }
      return;
    }
    if (liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf') {
      const pageCount = getMediaPageCount(liveDirectMedia);
      const currentPageIdx = clampMediaPageIndex(liveDirectMedia, liveDirectMedia.pageIndex ?? 0);
      if (currentPageIdx < pageCount - 1) {
        handleSelectMediaPage(currentPageIdx + 1);
        return;
      }
    }
    if (activeSlideIndex < currentSlides.length - 1) {
      setActiveSlideIndex(i => i + 1);
      setIsTextHidden(false);
    } else if (activeSongIndex < queueItems.length - 1) {
      // Passer au chant / élément suivant
      const nextIdx = activeSongIndex + 1;
      const nextItem = queueItems[nextIdx];
      let nextSlideIdx = 0;
      if (nextItem.type === 'media' && nextItem.mediaData) {
        const activeMedia: MediaPresentationState =
          nextItem.mediaData.type === 'pdf'
            ? {
                ...nextItem.mediaData,
                isActive: true,
                pageIndex: 0,
                pageCount: getMediaPageCount(nextItem.mediaData),
                url: getMediaActiveUrl(nextItem.mediaData, 0),
              }
            : { ...nextItem.mediaData, isActive: true };
        setLiveDirectMedia(activeMedia);
        try { safeStorageSet('presentation_media_active', JSON.stringify(activeMedia)); } catch {}
      } else if (liveDirectMedia) {
        setLiveDirectMedia(null);
        try { safeStorageRemove('presentation_media_active'); } catch {}
      }
      setActiveSongIndex(nextIdx);
      setActiveSlideIndex(nextSlideIdx);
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
    if (liveDirectMedia?.isActive && liveDirectMedia.type === 'pdf') {
      const currentPageIdx = clampMediaPageIndex(liveDirectMedia, liveDirectMedia.pageIndex ?? 0);
      if (currentPageIdx > 0) {
        handleSelectMediaPage(currentPageIdx - 1);
        return;
      }
    }
    if (activeSlideIndex > 0) {
      setActiveSlideIndex(i => i - 1);
      setIsTextHidden(false);
    } else if (activeSongIndex > 0) {
      const prevIdx = activeSongIndex - 1;
      const prevItem = queueItems[prevIdx];
      let prevSlidesCount = 1;
      if (prevItem.type === 'media' && prevItem.mediaData) {
        const isPrevPdf = prevItem.mediaData.type === 'pdf';
        prevSlidesCount = isPrevPdf ? getMediaPageCount(prevItem.mediaData) : 1;
        const lastPageIdx = Math.max(0, prevSlidesCount - 1);
        const activeMedia: MediaPresentationState = isPrevPdf
          ? {
              ...prevItem.mediaData,
              isActive: true,
              pageIndex: lastPageIdx,
              pageCount: prevSlidesCount,
              url: getMediaActiveUrl(prevItem.mediaData, lastPageIdx),
            }
          : { ...prevItem.mediaData, isActive: true };
        setLiveDirectMedia(activeMedia);
        try { safeStorageSet('presentation_media_active', JSON.stringify(activeMedia)); } catch {}
      } else {
        if (liveDirectMedia) {
          setLiveDirectMedia(null);
          try { safeStorageRemove('presentation_media_active'); } catch {}
        }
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
            const prevOverride = prevItem.setlistId
              ? setlistsById.get(prevItem.setlistId)?.songOverrides?.[prevSong.id]
              : undefined;
            prevSlidesCount = buildPresentationSlides(
              prevSong.contentChordPro || prevSong.content || '',
              prevSong.title,
              undefined,
              {
                autoLayout,
                sectionRepeatsOverride: prevOverride?.sectionRepeats,
                sectionStructureOverride: prevOverride?.sectionStructure,
                viewMode: pupitreViewMode,
              }
            ).length;
          }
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
  const handleAddMediaToQueue = useCallback((media: MediaPresentationState) => {
    const newItem: QueueItem = {
      uid: `media_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      type: 'media',
      mediaData: { ...media, isActive: false },
      setlistName: 'Médias'
    };
    setQueueItems(prev => [...prev, newItem]);
    showNotification?.({
      title: 'Média ajouté à la file',
      message: `${media.title} (${media.type.toUpperCase()}) ajouté sans interrompre le direct.`,
      type: 'success'
    });
  }, [showNotification]);

  const handleImportFilesToQueue = useCallback(async (files: File[], insertAtIndex?: number) => {
    if (!files.length) return;
    setIsImportingMedia(true);
    setImportProgressLabel(`Préparation (${files.length} fichier${files.length > 1 ? 's' : ''})…`);

    try {
      const { items, rejectedNames, failedNames, warnings } = await importFilesToMediaStates(files, {
        onProgress: (label) => setImportProgressLabel(label),
      });

      if (items.length > 0) {
        const newQueueItems: QueueItem[] = items.map((media, idx) => ({
          uid: `media_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
          type: 'media',
          mediaData: { ...media, isActive: false },
          setlistName: 'Médias',
        }));

        setQueueItems(prev => {
          if (typeof insertAtIndex === 'number' && insertAtIndex >= 0 && insertAtIndex <= prev.length) {
            const next = [...prev];
            next.splice(insertAtIndex, 0, ...newQueueItems);
            return next;
          }
          return [...prev, ...newQueueItems];
        });

        if (typeof insertAtIndex === 'number') {
          setActiveSongIndex(prev => (insertAtIndex <= prev ? prev + newQueueItems.length : prev));
        }

        const first = items[0];
        showNotification?.({
          title:
            items.length === 1
              ? first.type === 'pdf'
                ? 'PDF ajouté à la file'
                : 'Média ajouté à la file'
              : `${items.length} médias ajoutés à la file`,
          message:
            items.length === 1
              ? first.type === 'pdf'
                ? `${first.title} (${getMediaPageCount(first)} page${getMediaPageCount(first) > 1 ? 's' : ''}) prêt à projeter.`
                : `${first.title} (${first.type.toUpperCase()}) ajouté sans interrompre le direct.`
              : items.map(it => it.title).join(', '),
          type: 'success',
        });
      }

      if (warnings.length > 0) {
        showNotification?.({
          title: 'Import partiel (limite de pages)',
          message: warnings[0],
          type: 'info',
        });
      }

      if (rejectedNames.length > 0) {
        showNotification?.({
          title: rejectedNames.length === 1 ? 'Format non pris en charge' : `${rejectedNames.length} formats non pris en charge`,
          message: `${rejectedNames.join(', ')} — formats acceptés : PDF, images (PNG/JPG/WEBP/GIF), vidéos, audio.`,
          type: 'warning',
        });
      }

      if (failedNames.length > 0) {
        showNotification?.({
          title: failedNames.length === 1 ? 'Échec de l’import' : `${failedNames.length} imports échoués`,
          message: failedNames.join(', '),
          type: 'error',
        });
      }
    } finally {
      setIsImportingMedia(false);
      setImportProgressLabel(null);
    }
  }, [showNotification]);

  const handleProjectMedia = useCallback((media: MediaPresentationState) => {
    setLiveDirectMedia(media);
    setIsBlackout(false);
    setIsTextHidden(false);
    try { safeStorageSet('presentation_media_active', JSON.stringify(media)); } catch {}
    showNotification?.({
      title: 'Média diffusé sur l\'écran',
      message: `${media.title} (${media.type.toUpperCase()})`,
      type: 'info'
    });
  }, [showNotification]);

  const handleStopMedia = useCallback(() => {
    setLiveDirectMedia(null);
    try { safeStorageRemove('presentation_media_active'); } catch {}
    showNotification?.({
      title: 'Diffusion du média arrêtée',
      message: 'Retour à l\'affichage standard',
      type: 'info'
    });
  }, [showNotification]);

  // Ouvrir la pop-up de projection
  const handleOpenProjectionWindow = () => {
    const targetUrl = buildPresentationDisplayUrl({
      origin: window.location.origin,
      pathname: window.location.pathname,
      groupId: activeGroupId,
      songId: currentSong?.id,
      sessionKey: ensurePresentationSessionKey(activeGroupId),
    });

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
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(targetUrl).then(
          () => {
            showNotification?.({
              title: 'Pop-up bloquée — lien copié',
              message: "Collez le lien de projection dans un nouvel onglet ou autorisez les pop-ups puis cliquez sur « Rouvrir l'écran ».",
              type: 'warning',
            });
          },
          () => {
            showNotification?.({
              title: 'Fenêtre de projection bloquée',
              message: "Autorisez les pop-ups ou utilisez le QR code d'appairage pour ouvrir l'écran.",
              type: 'error',
            });
          }
        );
      } else {
        showNotification?.({
          title: 'Fenêtre de projection bloquée',
          message: "Autorisez les pop-ups ou utilisez le QR code d'appairage pour ouvrir l'écran.",
          type: 'error',
        });
      }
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

  // Liste filtrée et triée par pertinence pour le modal d'ajout de chant séparé
  const filteredModalSongs = useMemo(() => {
    const q = songModalSearch.trim();
    if (!q) return songs;
    return songs
      .map(song => ({
        song,
        score: getSongSearchScore(song, q) || (
          includesIgnoreAccents(song.title, q) ||
          includesIgnoreAccents(song.artist, q) ||
          includesIgnoreAccents(song.content, q)
            ? 1
            : 0
        )
      }))
      .filter(entry => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (a.song.title || '').localeCompare(b.song.title || '', 'fr', { sensitivity: 'base' });
      })
      .map(entry => entry.song);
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

  const hasCustomSettings =
    countdownActive ||
    Math.abs(fontScale - 1.0) > 0.05 ||
    baseFontSize !== DEFAULT_BASE_FONT_SIZE_PX ||
    Boolean(backgroundImage) ||
    !areTextAnimationsEqual(textAnimation, DEFAULT_TEXT_ANIMATION);

  const liveMonitorElement = (
    <PresentationLiveMonitor
      activeSlide={activeSlide}
      activeSlideIndex={activeSlideIndex}
      activeSongIndex={activeSongIndex}
      backgroundImage={backgroundImage}
      backgroundOverlay={backgroundOverlay}
      cdInfo={cdInfo}
      clampedSlideIndex={clampedSlideIndex}
      countdownActive={countdownActive}
      countdownThemeId={countdownThemeId}
      countdownTime={countdownTime}
      countdownTitle={countdownTitle}
      currentQueueItem={currentQueueItem}
      currentSlides={currentSlides}
      currentSong={currentSong}
      fontScale={fontScale}
      frozenState={frozenState}
      goToNextSlide={goToNextSlide}
      goToPrevSlide={goToPrevSlide}
      isBlackout={isBlackout}
      isFrozen={isFrozen}
      isTextHidden={isTextHidden}
      liveDirectBible={liveDirectBible}
      liveDirectMedia={liveDirectMedia}
      liveDirectSecondaryBible={liveDirectSecondaryBible}
      liveDirectSlideIndex={liveDirectSlideIndex}
      liveDirectSlides={liveDirectSlides}
      queueItems={queueItems}
      regieNow={regieNow}
      setActiveSlideIndex={setActiveSlideIndex}
      setIsBlackout={setIsBlackout}
      setIsTextHidden={setIsTextHidden}
      setLiveDirectSlideIndex={setLiveDirectSlideIndex}
      toggleBlackout={toggleBlackout}
      toggleTextHidden={toggleTextHidden}
      toggleFreeze={toggleFreeze}
      isSettingsOpen={isSettingsMenuOpen}
      hasCustomSettings={hasCustomSettings}
      onToggleSettings={() => {
        setIsMobileMonitorOpen(false);
        setIsSettingsMenuOpen((prev) => {
          const next = !prev;
          if (next && countdownActive) {
            setSettingsMenuTab('countdown');
          }
          return next;
        });
      }}
      onSelectMediaPage={handleSelectMediaPage}
    />
  );

  return (
    <div ref={regieContainerRef} className="max-w-[1520px] mx-auto px-3 sm:px-5 py-4 sm:py-5 pb-12 text-slate-900 dark:text-[#E0E0E0] min-h-[calc(100dvh-var(--app-header-offset))] bg-[#F7F9FB] dark:bg-[#0D0D0F]">
      
      <PresentationControlBar
        externalScreenStatus={externalScreenStatus}
        handleOpenProjectionWindow={handleOpenProjectionWindow}
        onOpenPairing={() => setShowPairingModal(true)}
        isClosedAlertDismissed={isClosedAlertDismissed}
        setIsClosedAlertDismissed={setIsClosedAlertDismissed}
        setShowShortcutsModal={setShowShortcutsModal}
        isBlackout={isBlackout}
        isTextHidden={isTextHidden}
        isFrozen={isFrozen}
        countdownActive={countdownActive}
        isMediaLive={Boolean(liveDirectMedia?.isActive)}
        isBibleLive={Boolean(liveDirectBible || currentQueueItem?.type === 'bible')}
        isMobileMonitorOpen={isMobileMonitorOpen}
        onToggleMobileMonitor={() => setIsMobileMonitorOpen((prev) => !prev)}
      />

      {/* 2-column layout: Pupitre/Module (left) -> Live Monitor + Queue sidebar (right) */}
      <div className={`flex flex-col lg:flex-row gap-4 items-stretch ${activePupitreTab === 'songs' ? 'lg:h-[calc(100dvh-var(--app-header-offset)-5rem)] lg:min-h-[560px]' : ''}`}>
        {/* Left: Pupitre (ordered text rows) / Bible / Média */}
        <div className="w-full lg:flex-1 lg:min-w-0 lg:h-full lg:min-h-0 flex flex-col">
          <PresentationModulePanel
            activeAiTranslation={activeAiTranslation}
            activePupitreTab={activePupitreTab}
            activeSlideIndex={activeSlideIndex}
            alignLinkedError={alignLinkedError}
            autoLayout={autoLayout}
            availableLinkedVersions={availableLinkedVersions}
            backgroundImage={backgroundImage}
            backgroundOverlay={backgroundOverlay}
            bibleBilingualState={bibleBilingualState}
            bibleModuleRef={bibleModuleRef}
            bilingualFormat={bilingualFormat}
            broadcastCurrentState={broadcastCurrentState}
            canAddBibleToQueue={canAddBibleToQueue}
            canProjectMedia={canProjectMedia}
            canTranslateWithAi={canTranslateWithAi}
            clampedSlideIndex={clampedSlideIndex}
            countdownActive={countdownActive}
            countdownThemeId={countdownThemeId}
            countdownTime={countdownTime}
            countdownTitle={countdownTitle}
            currentQueueItem={currentQueueItem}
            currentSlides={currentSlides}
            currentSong={currentSong}
            currentSongAiTranslations={currentSongAiTranslations}
            fontScale={fontScale}
            handleAddBibleToQueue={handleAddBibleToQueue}
            handleAddMediaToQueue={handleAddMediaToQueue}
            handleAlignLinkedLyrics={handleAlignLinkedLyrics}
            handleBibleBilingualStateChange={handleBibleBilingualStateChange}
            handleNextLiveVerse={handleNextLiveVerse}
            handlePrevLiveVerse={handlePrevLiveVerse}
            handleProjectLiveBible={handleProjectLiveBible}
            handleProjectMedia={handleProjectMedia}
            handleResetLinkedAlignment={handleResetLinkedAlignment}
            handleSetBilingualFormat={handleSetBilingualFormat}
            handleStopLiveBible={handleStopLiveBible}
            handleStopMedia={handleStopMedia}
            handleToggleAutoLayout={handleToggleAutoLayout}
            handleToggleBilingualMode={handleToggleBilingualMode}
            pupitreViewMode={pupitreViewMode}
            onChangePupitreViewMode={handleChangePupitreViewMode}
            isAligningLinked={isAligningLinked}
            isBilingualMode={isBilingualMode}
            isPupitreSongView={isPupitreSongView}
            isRealLinkedSecondary={isRealLinkedSecondary}
            isTranslationMenuOpen={isTranslationMenuOpen}
            linkedAlignmentMeta={linkedAlignmentMeta}
            liveDirectBible={liveDirectBible}
            liveDirectBibleFormat={liveDirectBibleFormat}
            liveDirectMedia={liveDirectMedia}
            liveDirectSecondaryBible={liveDirectSecondaryBible}
            liveDirectSlideIndex={liveDirectSlideIndex}
            liveDirectSlides={liveDirectSlides}
            mediaModuleRef={mediaModuleRef}
            pupitreCardShortcuts={pupitreCardShortcuts}
            pupitreSlideGroups={pupitreSlideGroups}
            pupitreSlideRefs={pupitreSlideRefs}
            rawSecondarySong={rawSecondarySong}
            secondarySong={secondarySong}
            setActivePupitreTab={setActivePupitreTab}
            setActiveSlideIndex={setActiveSlideIndex}
            setAiTranslateInitialEdit={setAiTranslateInitialEdit}
            setCanAddBibleToQueue={setCanAddBibleToQueue}
            setCanProjectMedia={setCanProjectMedia}
            setIsAiTranslateModalOpen={setIsAiTranslateModalOpen}
            setIsBlackout={setIsBlackout}
            setIsTextHidden={setIsTextHidden}
            setIsTranslationMenuOpen={setIsTranslationMenuOpen}
            setLiveDirectBible={setLiveDirectBible}
            setLiveDirectMedia={setLiveDirectMedia}
            setLiveDirectSecondaryBible={setLiveDirectSecondaryBible}
            setLiveDirectSlideIndex={setLiveDirectSlideIndex}
            setSelectedSecondarySongId={setSelectedSecondarySongId}
            setShowBilingualModal={setShowBilingualModal}
            handleAddSetlist={handleAddSetlist}
            queuedSetlistIds={queuedSetlistIds}
            setIsAddSongModalOpen={setIsAddSongModalOpen}
            setSongModalSearch={setSongModalSearch}
            setlists={setlists}
            songsById={songsById}
            visibleQueueCount={visibleQueueCount}
            onImportFilesToQueue={handleImportFilesToQueue}
            isImportingMedia={isImportingMedia}
            importProgressLabel={importProgressLabel}
          />
        </div>

        {/* Right: Combined sidebar with Live Monitor (desktop only) on top + Queue below */}
        <div className="w-full lg:w-[348px] xl:w-[380px] lg:shrink-0 flex flex-col gap-4 lg:h-full lg:min-h-0">
          <div className="hidden lg:block shrink-0">
            {liveMonitorElement}
          </div>

          <PresentationQueuePanel
            activeSongIndex={activeSongIndex}
            dragOverIndex={dragOverIndex}
            draggedIndex={draggedIndex}
            handleAddSetlist={handleAddSetlist}
            handleDragOver={handleDragOver}
            handleDragStart={handleDragStart}
            handleDrop={handleDrop}
            handleMoveSetlist={handleMoveSetlist}
            handleMoveSong={handleMoveSong}
            handleRemoveSetlistFromQueue={handleRemoveSetlistFromQueue}
            handleRemoveSong={handleRemoveSong}
            handleSetlistDragStart={handleSetlistDragStart}
            isQueueCollapsed={isQueueCollapsed}
            isSetlistDropdownOpen={isSetlistDropdownOpen}
            liveDirectBible={liveDirectBible}
            liveDirectMedia={liveDirectMedia}
            queueItems={queueItems}
            queuedSetlistIds={queuedSetlistIds}
            setActivePupitreTab={setActivePupitreTab}
            setActiveSlideIndex={setActiveSlideIndex}
            setActiveSongIndex={setActiveSongIndex}
            setDragOverIndex={setDragOverIndex}
            setDraggedIndex={setDraggedIndex}
            setIsAddSongModalOpen={setIsAddSongModalOpen}
            setIsBlackout={setIsBlackout}
            setIsSetlistDropdownOpen={setIsSetlistDropdownOpen}
            setIsTextHidden={setIsTextHidden}
            setLiveDirectBible={setLiveDirectBible}
            setLiveDirectMedia={setLiveDirectMedia}
            setQueueItems={setQueueItems}
            setSongModalSearch={setSongModalSearch}
            setlistDropdownRef={setlistDropdownRef}
            setlists={setlists}
            songsById={songsById}
            toggleQueueCollapse={toggleQueueCollapse}
            visibleQueueCount={visibleQueueCount}
            onImportFilesToQueue={handleImportFilesToQueue}
            isImportingMedia={isImportingMedia}
            importProgressLabel={importProgressLabel}
          />
        </div>
      </div>

      {/* Mobile / Tablet on-demand Live Monitor modal */}
      {isMobileMonitorOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Moniteur en direct"
          onClick={() => setIsMobileMonitorOpen(false)}
        >
          <div
            className="w-full max-w-lg flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/90">
                Moniteur en direct
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMonitorOpen(false)}
                aria-label="Fermer le moniteur"
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {liveMonitorElement}
          </div>
        </div>
      )}

      <PresentationSettingsDrawer
        isOpen={isSettingsMenuOpen}
        onClose={() => setIsSettingsMenuOpen(false)}
        activeTab={settingsMenuTab}
        onChangeTab={setSettingsMenuTab}
        backgroundImage={backgroundImage}
        backgroundOverlay={backgroundOverlay}
        baseFontSize={baseFontSize}
        fontScale={fontScale}
        setFontScale={setFontScale}
        cdInfo={cdInfo}
        countdownActive={countdownActive}
        countdownThemeId={countdownThemeId}
        countdownTime={countdownTime}
        countdownTitle={countdownTitle}
        textAnimation={textAnimation}
        handleAddMinutes={handleAddMinutes}
        handleAdjustBaseFontSize={handleAdjustBaseFontSize}
        handleAdjustFontScale={handleAdjustFontScale}
        handleChangeTextAnimation={handleChangeTextAnimation}
        handleResetFontScale={handleResetFontScale}
        handleResetTextAnimation={handleResetTextAnimation}
        handleSelectCountdownTheme={handleSelectCountdownTheme}
        handleSetBaseFontSize={handleSetBaseFontSize}
        handleSetCountdownTime={handleSetCountdownTime}
        handleSetCountdownTitle={handleSetCountdownTitle}
        handleSetFontScalePreset={handleSetFontScalePreset}
        handleToggleCountdown={handleToggleCountdown}
        onOpenBackgroundModal={() => setIsBackgroundModalOpen(true)}
      />

      <PresentationModals
        activeAiTranslation={activeAiTranslation}
        aiTranslateInitialEdit={aiTranslateInitialEdit}
        availableLinkedVersions={availableLinkedVersions}
        backgroundImage={backgroundImage}
        backgroundOverlay={backgroundOverlay}
        bilingualSearchQuery={bilingualSearchQuery}
        canTranslateWithAi={canTranslateWithAi}
        currentSong={currentSong}
        currentSongAiTranslations={currentSongAiTranslations}
        filteredModalSongs={filteredModalSongs}
        handleAddIndividualSong={handleAddIndividualSong}
        handleAdjustBackgroundOverlay={handleAdjustBackgroundOverlay}
        handleApplyAiTranslation={handleApplyAiTranslation}
        handleDeleteProjectionTranslation={handleDeleteProjectionTranslation}
        handleSaveProjectionTranslation={handleSaveProjectionTranslation}
        handleSelectBackground={handleSelectBackground}
        isAddSongModalOpen={isAddSongModalOpen}
        isAiTranslateModalOpen={isAiTranslateModalOpen}
        isBackgroundModalOpen={isBackgroundModalOpen}
        linkSongs={linkSongs}
        linkedAlignmentMeta={linkedAlignmentMeta}
        rawSecondarySong={rawSecondarySong}
        secondarySong={secondarySong}
        setAiTranslateInitialEdit={setAiTranslateInitialEdit}
        setBilingualSearchQuery={setBilingualSearchQuery}
        setIsAddSongModalOpen={setIsAddSongModalOpen}
        setIsAiTranslateModalOpen={setIsAiTranslateModalOpen}
        setIsBackgroundModalOpen={setIsBackgroundModalOpen}
        setIsBilingualMode={setIsBilingualMode}
        setSelectedSecondarySongId={setSelectedSecondarySongId}
        setShowBilingualModal={setShowBilingualModal}
        setShowShortcutsModal={setShowShortcutsModal}
        setSongModalSearch={setSongModalSearch}
        showBilingualModal={showBilingualModal}
        showNotification={showNotification}
        showShortcutsModal={showShortcutsModal}
        songModalSearch={songModalSearch}
        songs={songs}
      />

      <PresentationPairingModal
        isOpen={showPairingModal}
        onClose={() => setShowPairingModal(false)}
        pairingUrl={
          typeof window !== 'undefined' && pairingKeyVersion >= 0
            ? buildPresentationDisplayUrl({
                origin: window.location.origin,
                pathname: window.location.pathname,
                groupId: activeGroupId,
                songId: currentSong?.id,
                sessionKey: ensurePresentationSessionKey(activeGroupId),
              })
            : ''
        }
        onOpenWindow={() => {
          setShowPairingModal(false);
          handleOpenProjectionWindow();
        }}
        onRotateKey={() => {
          const rotation = rotatePresentationSessionKey(activeGroupId);
          setPairingKeyVersion((v) => v + 1);
          const payload = lastLiveStateRef.current;
          if (payload && activeGroupId) {
            void pushPresentationStateToServer(
              { ...payload, groupId: activeGroupId, updatedAt: Date.now() },
              activeGroupId,
              rotation
            );
          }
          showNotification?.({
            title: 'Clé de projection régénérée',
            message: 'Les anciens écrans doivent rouvrir le nouveau lien ou QR code.',
            type: 'info',
          });
        }}
      />

    </div>
  );
};
