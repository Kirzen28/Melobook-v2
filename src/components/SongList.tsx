import React, { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { Song, Setlist } from '../types';
import { POPOVER_MOTION, SHEET_PANEL_MOTION } from '../utils/motionPresets';
import {
  parseDurationToSeconds,
  formatSetlistDuration,
  getSongDuration,
  stripParentheses,
  getYouTubeEmbedUrl,
  getSpotifyEmbedUrl,
  fetchYouTubeDuration,
  calculateSongAutoDuration,
  normalizeYouTubeUrl,
  getYouTubeVideoId,
  syncYoutubeDirectiveInChordPro
} from '../utils/chordUtils';
import { generateSetlistPdf, DEFAULT_PDF_OPTIONS } from '../utils/pdfExport';
import { SongImportModal } from './SongImportModal';
import { SetlistPdfModal } from './SetlistPdfModal';
import { LanguageVersionModal } from './LanguageVersionModal';
import { VoiceSearchControl } from './VoiceSearchControl';
import { PRESET_LANGUAGES, getLanguageMeta, detectSongLanguage } from '../utils/languageUtils';
import { 
  DEFAULT_CATEGORY_SUGGESTIONS, 
  getCustomCategories, 
  saveCustomCategories, 
  getHiddenCategories, 
  saveHiddenCategories 
} from '../utils/categoryUtils';
import { parseArtistsString } from '../utils/artistUtils';
import { getSongSearchScore, includesIgnoreAccents } from '../utils/songSearchUtils';
import { 
  Search, 
  Plus, 
  PlayCircle, 
  FileEdit, 
  Trash2, 
  ListPlus, 
  Music, 
  Tag, 
  User, 
  Check, 
  X,
  Gauge,
  ChevronDown,
  Globe,
  Upload,
  FileCode,
  Calendar,
  ArrowUpDown,
  CheckSquare,
  Square,
  Clock,
  Sparkles,
  RotateCcw,
  Pen,
  LayoutGrid,
  List,
  FileDown,
  FileText,
  Share2,
  Download,
  Loader2,
  Users,
  Eye,
  ListMusic,
  ArrowRight,
  Shield,
  Copyright,
  Play,
  Radio,
  ExternalLink,
  Minimize2,
  Maximize2,
  MoreVertical
} from 'lucide-react';

const toSortableDateString = (val: unknown): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? new Date(val).toISOString() : '';
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? '' : val.toISOString();
  if (typeof val === 'object') {
    const maybe = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') {
      const d = maybe.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
    }
    if (typeof maybe.seconds === 'number') {
      return new Date(maybe.seconds * 1000).toISOString();
    }
  }
  return String(val);
};

export const SongList: React.FC = () => {
  const { 
    songs, 
    setlists, 
    setSelectedSong, 
    setActiveTab, 
    setEditorReturnTarget,
    currentUser, 
    deleteSong, 
    updateSong,
    updateSetlist,
    selectedSetlist,
    showNotification,
    createSetlist,
    createSong,
    importSong,
    songCardMetadata,
    autoDetectSongLanguages,
    canManageSongs
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'title' | 'artist' | 'tempo' | 'duration' | 'recent'>('title');
  const existingSongIdsSet = useMemo(() => new Set(songs.map(s => s.id)), [songs]);

  // Key filter state (multi-select dropdown with checkboxes)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [isKeyFilterOpen, setIsKeyFilterOpen] = useState(false);
  const [keyFilterSearch, setKeyFilterSearch] = useState('');

  // Language filter state (multi-select dropdown with checkboxes)
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [isLanguageFilterOpen, setIsLanguageFilterOpen] = useState(false);
  const [languageFilterSearch, setLanguageFilterSearch] = useState('');

  // Mode affichage: grille ou alphabetique avec alphabetique par defaut
  const [viewMode, setViewMode] = useState<'grid' | 'alphabetical'>(() => {
    const saved = localStorage.getItem('songbook_view_mode');
    if (saved === 'grid' || saved === 'alphabetical') {
      return saved;
    }
    return 'alphabetical';
  });

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const effectiveViewMode: 'grid' | 'alphabetical' = isMobile ? 'alphabetical' : viewMode;

  const handleSetViewMode = (mode: 'grid' | 'alphabetical') => {
    if (isMobile && mode === 'grid') return;
    setViewMode(mode);
    localStorage.setItem('songbook_view_mode', mode);
  };

  // Active letter indicator, scrubber loupe & A-Z grid modal state
  const [activeLetter, setActiveLetter] = useState<string>('A');
  const [isAlphabetGridOpen, setIsAlphabetGridOpen] = useState(false);
  const [scrubbingInfo, setScrubbingInfo] = useState<{ letter: string; topPercent: number } | null>(null);
  const alphabetRailRef = useRef<HTMLDivElement | null>(null);
  const isMouseScrubbingRef = useRef(false);
  const lastScrubbedLetterRef = useRef<string | null>(null);

  // Alphabet letters
  const ALL_LETTERS = useMemo(() => [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#'
  ], []);

  // Category filter state & custom categories synced via localStorage
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [isCategoryFilterOpen, setIsCategoryFilterOpen] = useState(false);
  const [categoryFilterSearch, setCategoryFilterSearch] = useState('');
  const [customCategories, setCustomCategories] = useState<string[]>(() => getCustomCategories());
  const [hiddenCategories, setHiddenCategories] = useState<string[]>(() => getHiddenCategories());

  // Author filter state (multi-select dropdown with checkboxes)
  const [selectedAuthors, setSelectedAuthors] = useState<string[]>([]);
  const [isAuthorFilterOpen, setIsAuthorFilterOpen] = useState(false);
  const [authorFilterSearch, setAuthorFilterSearch] = useState('');
  
  // Language modal state
  const [languageModalSong, setLanguageModalSong] = useState<Song | null>(null);

  // Quick category management bubble state (per song)
  const [openCategorySongId, setOpenCategorySongId] = useState<string | null>(null);
  const [openMobileActionsSongId, setOpenMobileActionsSongId] = useState<string | null>(null);
  const [quickCatInput, setQuickCatInput] = useState('');
  const [quickCatSearch, setQuickCatSearch] = useState('');
  const [deletingCatName, setDeletingCatName] = useState<string | null>(null);

  // Multi-select mode state
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);

  // Multi-select modal states for Category assignment
  const [isAssignCategoryModalOpen, setIsAssignCategoryModalOpen] = useState(false);
  const [selectedBatchCategories, setSelectedBatchCategories] = useState<string[]>([]);
  const [initialBatchCategories, setInitialBatchCategories] = useState<string[]>([]);
  const [multiCategoryInput, setMultiCategoryInput] = useState('');
  const [multiCategorySearch, setMultiCategorySearch] = useState('');
  const [isSavingBatchCategories, setIsSavingBatchCategories] = useState(false);
  const [batchDeletingCatName, setBatchDeletingCatName] = useState<string | null>(null);

  // Multi-select modal states for Language assignment
  const [isAssignLanguageModalOpen, setIsAssignLanguageModalOpen] = useState(false);
  const [selectedBatchLanguage, setSelectedBatchLanguage] = useState<string>('');
  const [customBatchLanguageInput, setCustomBatchLanguageInput] = useState<string>('');
  const [batchLanguageSearch, setBatchLanguageSearch] = useState<string>('');
  const [isSavingBatchLanguages, setIsSavingBatchLanguages] = useState(false);

  // Multi-select modal states for Setlist assignment
  const [isAssignSetlistModalOpen, setIsAssignSetlistModalOpen] = useState(false);
  const [selectedBatchSetlistIds, setSelectedBatchSetlistIds] = useState<string[]>([]);
  const [initialBatchSetlistIds, setInitialBatchSetlistIds] = useState<string[]>([]);
  const [multiSetlistNameInput, setMultiSetlistNameInput] = useState('');
  const [multiSetlistDateInput, setMultiSetlistDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [multiSetlistSearch, setMultiSetlistSearch] = useState('');
  const [batchSetlistSortBy, setBatchSetlistSortBy] = useState<'recent' | 'name' | 'count'>('recent');
  const [isBatchCreatingSetlist, setIsBatchCreatingSetlist] = useState(false);
  const [isSavingBatchSetlists, setIsSavingBatchSetlists] = useState(false);

  // Multi-delete confirmation modal
  const [isMultiDeleteModalOpen, setIsMultiDeleteModalOpen] = useState(false);
  const [isDeletingMultiple, setIsDeletingMultiple] = useState(false);

  // Multi-export modal & generation state
  const [isMultiExportModalOpen, setIsMultiExportModalOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportNotification, setExportNotification] = useState<string | null>(null);
  const [songToExportPdf, setSongToExportPdf] = useState<Song | null>(null);

  // Quick Media Popup State (YouTube & Spotify)
  const [quickMediaSong, setQuickMediaSong] = useState<Song | null>(null);
  const [quickYoutubeInput, setQuickYoutubeInput] = useState('');
  const [quickSpotifyInput, setQuickSpotifyInput] = useState('');
  const [activeQuickEditSource, setActiveQuickEditSource] = useState<'youtube' | 'spotify' | null>(null);
  const [isSavingQuickMedia, setIsSavingQuickMedia] = useState(false);

  // Floating Media Player State in SongList
  const [floatingPlayer, setFloatingPlayer] = useState<{
    song: Song;
    source: 'youtube' | 'spotify';
  } | null>(null);
  const [isFloatingPlayerMinimized, setIsFloatingPlayerMinimized] = useState(false);

  const handleOpenQuickMediaPopup = (song: Song) => {
    setQuickMediaSong(song);
    setQuickYoutubeInput(song.youtubeUrl || '');
    setQuickSpotifyInput(song.spotifyUrl || '');
    if (!song.youtubeUrl) {
      setActiveQuickEditSource('youtube');
    } else if (!song.spotifyUrl) {
      setActiveQuickEditSource('spotify');
    } else {
      setActiveQuickEditSource(null);
    }
  };

  const handleSaveYoutubeLink = async () => {
    if (!quickMediaSong) return;
    setIsSavingQuickMedia(true);
    try {
      const rawUrl = quickYoutubeInput.trim();
      const url = rawUrl ? normalizeYouTubeUrl(rawUrl) : '';
      const updates: Partial<Song> = { youtubeUrl: url };
      if (quickMediaSong.contentChordPro) {
        const synced = syncYoutubeDirectiveInChordPro(quickMediaSong.contentChordPro, url);
        if (synced !== quickMediaSong.contentChordPro) {
          updates.contentChordPro = synced;
        }
      }
      const prevYt = (quickMediaSong.youtubeUrl || '').trim();
      const shouldAutoDuration = quickMediaSong.durationMode !== 'custom' || !quickMediaSong.duration || quickMediaSong.duration === '03:30' || url !== prevYt;
      if (url && getYouTubeVideoId(url) && shouldAutoDuration) {
        const ytDur = await fetchYouTubeDuration(url);
        if (ytDur?.formatted) {
          updates.duration = ytDur.formatted;
          updates.durationMode = 'auto';
        }
      } else if (!url && quickMediaSong.durationMode !== 'custom') {
        updates.duration = calculateSongAutoDuration(
          updates.contentChordPro || quickMediaSong.contentChordPro,
          quickMediaSong.bpm || quickMediaSong.tempo,
          quickMediaSong.timeSignature
        ).formatted;
        updates.durationMode = 'auto';
      }
      await updateSong(quickMediaSong.id, updates);
      setQuickMediaSong(prev => prev ? { ...prev, ...updates } : null);
      if (!quickMediaSong.spotifyUrl) {
        setActiveQuickEditSource('spotify');
      } else {
        setActiveQuickEditSource(null);
      }
      showNotification('Lien YouTube enregistré');
    } catch (err) {
      console.error(err);
      showNotification('Erreur lors de l’enregistrement');
    } finally {
      setIsSavingQuickMedia(false);
    }
  };

  const handleSaveSpotifyLink = async () => {
    if (!quickMediaSong) return;
    setIsSavingQuickMedia(true);
    try {
      const url = quickSpotifyInput.trim();
      await updateSong(quickMediaSong.id, { spotifyUrl: url });
      setQuickMediaSong(prev => prev ? { ...prev, spotifyUrl: url } : null);
      setActiveQuickEditSource(null);
      showNotification('Lien Spotify enregistré');
    } catch (err) {
      console.error(err);
      showNotification('Erreur lors de l’enregistrement');
    } finally {
      setIsSavingQuickMedia(false);
    }
  };

  const handleLaunchPlayer = (source: 'youtube' | 'spotify') => {
    if (!quickMediaSong) return;
    setFloatingPlayer({
      song: quickMediaSong,
      source
    });
    setIsFloatingPlayerMinimized(false);
    setQuickMediaSong(null);
  };

  // External YouTube, Spotify & Audio Link Modal State
  const [audioLinkSong, setAudioLinkSong] = useState<Song | null>(null);
  const [audioLinkYoutubeInput, setAudioLinkYoutubeInput] = useState('');
  const [audioLinkSpotifyInput, setAudioLinkSpotifyInput] = useState('');
  const [audioLinkAudioInput, setAudioLinkAudioInput] = useState('');
  const [isSavingAudioLink, setIsSavingAudioLink] = useState(false);

  const handleOpenAudioLinkModal = (song: Song) => {
    setAudioLinkSong(song);
    setAudioLinkYoutubeInput(song.youtubeUrl || '');
    setAudioLinkSpotifyInput(song.spotifyUrl || '');
    setAudioLinkAudioInput(song.audioUrl || '');
  };

  const handleSaveAudioLinks = async () => {
    if (!audioLinkSong) return;
    setIsSavingAudioLink(true);
    try {
      const rawYt = audioLinkYoutubeInput.trim();
      const cleanYt = rawYt ? normalizeYouTubeUrl(rawYt) : '';
      const updates: Partial<Song> = {
        youtubeUrl: cleanYt,
        spotifyUrl: audioLinkSpotifyInput.trim(),
        audioUrl: audioLinkAudioInput.trim()
      };
      if (audioLinkSong.contentChordPro) {
        const synced = syncYoutubeDirectiveInChordPro(audioLinkSong.contentChordPro, cleanYt);
        if (synced !== audioLinkSong.contentChordPro) {
          updates.contentChordPro = synced;
        }
      }
      const prevYt = (audioLinkSong.youtubeUrl || '').trim();
      const shouldAutoDuration = audioLinkSong.durationMode !== 'custom' || !audioLinkSong.duration || audioLinkSong.duration === '03:30' || cleanYt !== prevYt;
      if (cleanYt && getYouTubeVideoId(cleanYt) && shouldAutoDuration) {
        const ytDur = await fetchYouTubeDuration(cleanYt);
        if (ytDur?.formatted) {
          updates.duration = ytDur.formatted;
          updates.durationMode = 'auto';
        }
      } else if (!cleanYt && audioLinkSong.durationMode !== 'custom') {
        updates.duration = calculateSongAutoDuration(
          updates.contentChordPro || audioLinkSong.contentChordPro,
          audioLinkSong.bpm || audioLinkSong.tempo,
          audioLinkSong.timeSignature
        ).formatted;
        updates.durationMode = 'auto';
      }
      await updateSong(audioLinkSong.id, updates);
      showNotification('Liens multimédias enregistrés');
      setAudioLinkSong(null);
    } catch (err) {
      console.error('Error saving audio links:', err);
      showNotification('Erreur lors de l’enregistrement');
    } finally {
      setIsSavingAudioLink(false);
    }
  };

  const handleClearAudioLinks = async () => {
    if (!audioLinkSong) return;
    setIsSavingAudioLink(true);
    try {
      await updateSong(audioLinkSong.id, {
        youtubeUrl: '',
        spotifyUrl: '',
        audioUrl: ''
      });
      showNotification('Liens retirés');
      setAudioLinkYoutubeInput('');
      setAudioLinkSpotifyInput('');
      setAudioLinkAudioInput('');
      setAudioLinkSong(null);
    } catch (err) {
      console.error('Error clearing audio links:', err);
      showNotification('Erreur');
    } finally {
      setIsSavingAudioLink(false);
    }
  };

  const categoryFilterRef = useRef<HTMLDivElement>(null);
  const authorFilterRef = useRef<HTMLDivElement>(null);
  const keyFilterRef = useRef<HTMLDivElement>(null);
  const languageFilterRef = useRef<HTMLDivElement>(null);
  const importDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (categoryFilterRef.current && !categoryFilterRef.current.contains(target)) {
        setIsCategoryFilterOpen(false);
      }
      if (authorFilterRef.current && !authorFilterRef.current.contains(target)) {
        setIsAuthorFilterOpen(false);
      }
      if (keyFilterRef.current && !keyFilterRef.current.contains(target)) {
        setIsKeyFilterOpen(false);
      }
      if (languageFilterRef.current && !languageFilterRef.current.contains(target)) {
        setIsLanguageFilterOpen(false);
      }
      if (importDropdownRef.current && !importDropdownRef.current.contains(target)) {
        setIsImportDropdownOpen(false);
      }
      if (!target.closest('[data-song-actions-menu]')) {
        setOpenMobileActionsSongId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMobileActionsSongId(null);
        if (openCategorySongId) {
          setOpenCategorySongId(null);
          setDeletingCatName(null);
        }
        if (isAssignCategoryModalOpen) {
          setIsAssignCategoryModalOpen(false);
          setMultiCategoryInput('');
          setMultiCategorySearch('');
        }
        if (isAssignLanguageModalOpen) {
          setIsAssignLanguageModalOpen(false);
          setCustomBatchLanguageInput('');
          setBatchLanguageSearch('');
        }
        if (isAssignSetlistModalOpen) {
          setIsAssignSetlistModalOpen(false);
          setMultiSetlistNameInput('');
          setMultiSetlistSearch('');
        }
        if (isMultiSelectMode) {
          setIsMultiSelectMode(false);
          setSelectedSongIds([]);
        }
        if (audioLinkSong) {
          setAudioLinkSong(null);
        }
        setIsCategoryFilterOpen(false);
        setIsAuthorFilterOpen(false);
        setIsKeyFilterOpen(false);
        setIsLanguageFilterOpen(false);
        setIsImportDropdownOpen(false);
        setIsAlphabetGridOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openCategorySongId, isAssignCategoryModalOpen, isAssignLanguageModalOpen, isAssignSetlistModalOpen, isMultiSelectMode]);
  
  // Setlist modal state (Search, Sort, Multi-select, Quick-create)
  const [addToSetlistSong, setAddToSetlistSong] = useState<Song | null>(null);
  const [selectedSetlistIds, setSelectedSetlistIds] = useState<string[]>([]);
  const [setlistSearchQuery, setSetlistSearchQuery] = useState<string>('');
  const [setlistSortBy, setSetlistSortBy] = useState<'recent' | 'name' | 'count'>('recent');
  const [isCreatingNewSetlist, setIsCreatingNewSetlist] = useState<boolean>(false);
  const [newSetlistName, setNewSetlistName] = useState<string>('');
  const [newSetlistDate, setNewSetlistDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isSavingSetlists, setIsSavingSetlists] = useState<boolean>(false);
  
  // Importer state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImportDropdownOpen, setIsImportDropdownOpen] = useState(false);
  const [importSource, setImportSource] = useState<'search' | 'file' | 'chordpro' | 'shir' | 'webchords'>('search');

  // Key filter counts and filtering logic
  const allKeysWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    songs.forEach(s => {
      const k = (s.key || '').trim().toUpperCase();
      const keyName = k || 'Sans tonalité';
      counts.set(keyName, (counts.get(keyName) || 0) + 1);
    });

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === 'Sans tonalité') return 1;
        if (b.name === 'Sans tonalité') return -1;
        return a.name.localeCompare(b.name);
      });
  }, [songs]);

  const filteredKeysInDropdown = useMemo(() => {
    if (!keyFilterSearch.trim()) return allKeysWithCounts;
    return allKeysWithCounts.filter(k => includesIgnoreAccents(k.name, keyFilterSearch));
  }, [allKeysWithCounts, keyFilterSearch]);

  const toggleKeyFilter = (keyName: string) => {
    setSelectedKeys(prev =>
      prev.includes(keyName) ? prev.filter(k => k !== keyName) : [...prev, keyName]
    );
  };

  // Language filter counts and filtering logic
  const allLanguagesWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    songs.forEach(s => {
      const l = (s.language || '').trim();
      const langName = l || 'Français';
      counts.set(langName, (counts.get(langName) || 0) + 1);
    });

    PRESET_LANGUAGES.forEach(pl => {
      if (!counts.has(pl.name)) {
        counts.set(pl.name, 0);
      }
    });

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === 'Non spécifiée') return 1;
        if (b.name === 'Non spécifiée') return -1;
        return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
      });
  }, [songs]);

  const filteredLanguagesInDropdown = useMemo(() => {
    if (!languageFilterSearch.trim()) return allLanguagesWithCounts;
    return allLanguagesWithCounts.filter(l => includesIgnoreAccents(l.name, languageFilterSearch));
  }, [allLanguagesWithCounts, languageFilterSearch]);

  const toggleLanguageFilter = (langName: string) => {
    setSelectedLanguages(prev =>
      prev.includes(langName) ? prev.filter(l => l !== langName) : [...prev, langName]
    );
  };

  // Aggregate all unique categories and their song counts
  const allCategoriesWithCounts = useMemo(() => {
    const counts: Record<string, { count: number; isCustom: boolean; isDefault: boolean }> = {};
    
    // Preset suggestions not hidden
    DEFAULT_CATEGORY_SUGGESTIONS.forEach(c => {
      if (!hiddenCategories.includes(c)) {
        counts[c] = { count: 0, isCustom: false, isDefault: true };
      }
    });

    // Custom added categories
    customCategories.forEach(c => {
      if (!counts[c]) {
        counts[c] = { count: 0, isCustom: true, isDefault: false };
      } else {
        counts[c].isCustom = true;
      }
    });

    // Song categories
    songs.forEach(s => {
      s.tags?.forEach(t => {
        const trimmed = t?.trim();
        if (trimmed) {
          if (!counts[trimmed]) {
            counts[trimmed] = { count: 1, isCustom: false, isDefault: false };
          } else {
            counts[trimmed].count += 1;
          }
        }
      });
    });

    return Object.entries(counts)
      .map(([name, meta]) => ({ 
        name, 
        count: meta.count,
        isCustom: meta.isCustom,
        isDefault: meta.isDefault
      }))
      .sort((a, b) => {
        if (b.count !== a.count && (a.count === 0 || b.count === 0)) {
          return b.count - a.count;
        }
        return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
      });
  }, [songs, customCategories, hiddenCategories]);

  const filteredCategoriesInDropdown = useMemo(() => {
    if (!categoryFilterSearch.trim()) return allCategoriesWithCounts;
    return allCategoriesWithCounts.filter(c => includesIgnoreAccents(c.name, categoryFilterSearch));
  }, [allCategoriesWithCounts, categoryFilterSearch]);

  const filteredQuickCategories = useMemo(() => {
    if (!quickCatSearch.trim()) return allCategoriesWithCounts;
    return allCategoriesWithCounts.filter(c => includesIgnoreAccents(c.name, quickCatSearch));
  }, [allCategoriesWithCounts, quickCatSearch]);

  const toggleCategoryFilter = (catName: string) => {
    setSelectedCategories(prev =>
      prev.includes(catName) ? prev.filter(c => c !== catName) : [...prev, catName]
    );
  };

  // Author filter counts and filtering logic
  const allAuthorsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    songs.forEach(s => {
      const raw = (s.artist || '').trim();
      const parsed = parseArtistsString(raw);
      if (parsed.length === 0) {
        counts.set('Sans auteur', (counts.get('Sans auteur') || 0) + 1);
      } else {
        parsed.forEach(art => {
          counts.set(art, (counts.get(art) || 0) + 1);
        });
      }
    });

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === 'Sans auteur') return 1;
        if (b.name === 'Sans auteur') return -1;
        return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
      });
  }, [songs]);

  const filteredAuthorsInDropdown = useMemo(() => {
    if (!authorFilterSearch.trim()) return allAuthorsWithCounts;
    return allAuthorsWithCounts.filter(a => includesIgnoreAccents(a.name, authorFilterSearch));
  }, [allAuthorsWithCounts, authorFilterSearch]);

  const toggleAuthorFilter = (authorName: string) => {
    setSelectedAuthors(prev =>
      prev.includes(authorName) ? prev.filter(a => a !== authorName) : [...prev, authorName]
    );
  };

  const toggleTagOnSong = async (songId: string, tag: string) => {
    const targetSong = songs.find(s => s.id === songId);
    if (!targetSong) return;
    const currentTags = targetSong.tags || [];
    const exists = currentTags.some(t => t.trim().toLowerCase() === tag.trim().toLowerCase());
    const updatedTags = exists
      ? currentTags.filter(t => t.trim().toLowerCase() !== tag.trim().toLowerCase())
      : [...currentTags, tag.trim()];
    await updateSong(songId, { tags: updatedTags });
  };

  const handleCreateCategory = (nameToCreate?: string) => {
    const trimmed = (nameToCreate || categoryFilterSearch).trim();
    if (!trimmed) return;
    
    // Unhide if was hidden
    if (hiddenCategories.includes(trimmed)) {
      const updatedHidden = hiddenCategories.filter(c => c !== trimmed);
      setHiddenCategories(updatedHidden);
      saveHiddenCategories(updatedHidden);
    }

    if (!customCategories.includes(trimmed)) {
      const updated = [...customCategories, trimmed];
      setCustomCategories(updated);
      saveCustomCategories(updated);
    }
    if (!selectedCategories.includes(trimmed)) {
      setSelectedCategories(prev => [...prev, trimmed]);
    }
    setCategoryFilterSearch('');
  };

  const handleQuickCreateCategoryForSong = async (songId: string, nameToCreate?: string) => {
    const trimmed = (nameToCreate || quickCatInput).trim();
    if (!trimmed) return;

    // Unhide if was hidden
    if (hiddenCategories.includes(trimmed)) {
      const updatedHidden = hiddenCategories.filter(c => c !== trimmed);
      setHiddenCategories(updatedHidden);
      saveHiddenCategories(updatedHidden);
    }

    if (!customCategories.includes(trimmed)) {
      const updated = [...customCategories, trimmed];
      setCustomCategories(updated);
      saveCustomCategories(updated);
    }

    const targetSong = songs.find(s => s.id === songId);
    if (targetSong) {
      const currentTags = targetSong.tags || [];
      if (!currentTags.some(t => t.trim().toLowerCase() === trimmed.toLowerCase())) {
        await updateSong(songId, { tags: [...currentTags, trimmed] });
      }
    }

    setQuickCatInput('');
  };

  const handleQuickDeleteCategory = async (catName: string) => {
    // 1. Remove from custom categories
    if (customCategories.includes(catName)) {
      const updatedCustom = customCategories.filter(c => c !== catName);
      setCustomCategories(updatedCustom);
      saveCustomCategories(updatedCustom);
    }

    // 2. If default category, hide it
    if (DEFAULT_CATEGORY_SUGGESTIONS.includes(catName)) {
      const updatedHidden = Array.from(new Set([...hiddenCategories, catName]));
      setHiddenCategories(updatedHidden);
      saveHiddenCategories(updatedHidden);
    }

    // 3. Remove tag from any song that has it
    const songsWithTag = songs.filter(s => s.tags?.some(t => t.trim().toLowerCase() === catName.toLowerCase()));
    for (const s of songsWithTag) {
      const updatedTags = (s.tags || []).filter(t => t.trim().toLowerCase() !== catName.toLowerCase());
      await updateSong(s.id, { tags: updatedTags });
    }

    // 4. Remove from selected categories
    setSelectedCategories(prev => prev.filter(c => c.toLowerCase() !== catName.toLowerCase()));
    setDeletingCatName(null);
  };

  const handleResetDefaultCategories = () => {
    setHiddenCategories([]);
    saveHiddenCategories([]);
  };

  // Filtered & Sorted Songs
  const filteredSongs = useMemo(() => {
    const isSearching = !!searchQuery.trim();
    const matched: { song: Song; searchScore: number }[] = [];

    for (const song of songs) {
      // Key filter (support single or multiple selection with checkboxes)
      if (selectedKeys.length > 0) {
        const songKey = (song.key || '').trim().toUpperCase();
        const effectiveKey = songKey || 'Sans tonalité';
        const hasMatch = selectedKeys.some(k => effectiveKey.toUpperCase() === k.toUpperCase());
        if (!hasMatch) continue;
      }
      // Language filter (support single or multiple selection with checkboxes)
      if (selectedLanguages.length > 0) {
        const songLang = (song.language || 'Français').trim();
        const effectiveLang = songLang || 'Non spécifiée';
        const hasMatch = selectedLanguages.some(l => effectiveLang.toLowerCase() === l.toLowerCase());
        if (!hasMatch) continue;
      }
      // Categories filter (support single or multiple selection - union match)
      if (selectedCategories.length > 0) {
        const songCats = (song.tags || []).map(t => t.trim().toLowerCase());
        const hasMatch = selectedCategories.some(cat => songCats.includes(cat.trim().toLowerCase()));
        if (!hasMatch) continue;
      }
      // Authors filter (support single or multiple selection with checkboxes)
      if (selectedAuthors.length > 0) {
        const rawArtist = (song.artist || '').trim();
        const artists = rawArtist ? parseArtistsString(rawArtist) : ['Sans auteur'];
        const hasMatch = selectedAuthors.some(author => 
          artists.some(a => a.toLowerCase() === author.toLowerCase())
        );
        if (!hasMatch) continue;
      }
      // Search query avec tolérance aux accents et aux fautes de frappe
      let searchScore = 0;
      if (isSearching) {
        searchScore = getSongSearchScore(song, searchQuery);
        if (searchScore <= 0) continue;
      }

      matched.push({ song, searchScore });
    }

    matched.sort((itemA, itemB) => {
      // Si recherche active, trier par pertinence (chanson la plus proche en premier)
      if (isSearching && itemB.searchScore !== itemA.searchScore) {
        return itemB.searchScore - itemA.searchScore;
      }
      const a = itemA.song;
      const b = itemB.song;
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' });
      if (sortBy === 'artist') {
        const artistA = (a.artist || '').trim();
        const artistB = (b.artist || '').trim();
        const comp = artistA.localeCompare(artistB, 'fr', { sensitivity: 'base' });
        if (comp !== 0) return comp;
        return (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' });
      }
      if (sortBy === 'tempo') return (a.tempo || 0) - (b.tempo || 0);
      if (sortBy === 'duration') return parseDurationToSeconds(b) - parseDurationToSeconds(a);
      if (sortBy === 'recent') return toSortableDateString(b.createdAt).localeCompare(toSortableDateString(a.createdAt));
      return 0;
    });

    return matched.map(m => m.song);
  }, [songs, selectedKeys, selectedLanguages, selectedCategories, selectedAuthors, searchQuery, sortBy]);

  // Group songs alphabetically by first letter of title or author
  const alphabeticalGroups = useMemo(() => {
    const isArtistSort = sortBy === 'artist';
    const sorted = [...filteredSongs].sort((a, b) => {
      if (isArtistSort) {
        const artistA = (a.artist || '').trim();
        const artistB = (b.artist || '').trim();
        const comp = artistA.localeCompare(artistB, 'fr', { sensitivity: 'base' });
        if (comp !== 0) return comp;
        return (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' });
      }
      return (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' });
    });

    const map = new Map<string, Song[]>();
    sorted.forEach(song => {
      const sourceStr = isArtistSort ? ((song.artist || '').trim() || 'Sans auteur') : (song.title || '');
      const raw = sourceStr.trim().replace(/^[¡¿"'«(\s]+/, '').charAt(0).toUpperCase();
      const ligatureBase = raw === 'Œ' ? 'O' : raw === 'Æ' ? 'A' : raw;
      const normalized = ligatureBase.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const letter = /[A-Z]/.test(normalized) ? normalized : '#';
      if (!map.has(letter)) {
        map.set(letter, []);
      }
      map.get(letter)!.push(song);
    });

    const sortedKeys = Array.from(map.keys()).sort((a, b) => {
      if (a === '#') return 1;
      if (b === '#') return -1;
      return a.localeCompare(b);
    });

    return sortedKeys.map(letter => ({
      letter,
      songs: map.get(letter)!
    }));
  }, [filteredSongs, sortBy]);

  const availableLettersSet = useMemo(() => {
    return new Set(alphabeticalGroups.map(g => g.letter));
  }, [alphabeticalGroups]);

  const letterSongCounts = useMemo(() => {
    const counts = new Map<string, number>();
    alphabeticalGroups.forEach(g => counts.set(g.letter, g.songs.length));
    return counts;
  }, [alphabeticalGroups]);

  // Scroll listener to update active letter when scrolling in alphabetical view
  useEffect(() => {
    if (effectiveViewMode !== 'alphabetical' || alphabeticalGroups.length === 0) return;

    const handleScroll = () => {
      const headerOffset = 140;
      const sections = document.querySelectorAll<HTMLElement>('[data-letter-section]');
      let current = '';

      sections.forEach(sec => {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= headerOffset) {
          const l = sec.getAttribute('data-letter-section');
          if (l) current = l;
        }
      });

      if (current) {
        setActiveLetter(prev => prev !== current ? current : prev);
      } else if (sections.length > 0) {
        const first = sections[0].getAttribute('data-letter-section');
        if (first) setActiveLetter(prev => prev !== first ? first : prev);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [effectiveViewMode, alphabeticalGroups]);

  // Scroll to a target letter (instant during continuous scrub, smooth on click)
  const scrollToLetter = (letter: string, behavior: ScrollBehavior = 'smooth') => {
    const elem = document.getElementById(`section-letter-${letter}`);
    if (elem) {
      const yOffset = -90;
      const y = elem.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior });
      setActiveLetter(letter);
    }
  };

  // Resolve letter geometrically along the alphabet rail for jitter-free scrubbing
  const resolveLetterAtClientY = (clientY: number) => {
    const rail = alphabetRailRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratio = Math.min(0.9999, Math.max(0, (clientY - rect.top) / rect.height));
    const index = Math.floor(ratio * ALL_LETTERS.length);
    const letter = ALL_LETTERS[index];
    if (!letter) return;
    const topPercent = ((index + 0.5) / ALL_LETTERS.length) * 100;
    setScrubbingInfo({ letter, topPercent });
    if (availableLettersSet.has(letter) && lastScrubbedLetterRef.current !== letter) {
      lastScrubbedLetterRef.current = letter;
      scrollToLetter(letter, 'auto');
    }
  };

  // Global mouse-drag scrubber listeners for laptop/desktop
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isMouseScrubbingRef.current) return;
      resolveLetterAtClientY(e.clientY);
    };
    const handleMouseUp = () => {
      if (!isMouseScrubbingRef.current) return;
      isMouseScrubbingRef.current = false;
      lastScrubbedLetterRef.current = null;
      setScrubbingInfo(null);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [ALL_LETTERS, availableLettersSet]);

  const handleScrubberTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches[0]) {
      resolveLetterAtClientY(e.touches[0].clientY);
    }
  };

  const handleScrubberTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches[0]) {
      resolveLetterAtClientY(e.touches[0].clientY);
    }
  };

  const handleScrubberTouchEnd = () => {
    lastScrubbedLetterRef.current = null;
    setScrubbingInfo(null);
  };

  const handleOpenStage = (song: Song) => {
    setSelectedSong(song);
    setActiveTab('stage');
  };

  const handleEditSong = (song: Song) => {
    setSelectedSong(song);
    setEditorReturnTarget(null);
    setActiveTab('editor');
  };

  const handleCreateNewSong = () => {
    setSelectedSong(null);
    setEditorReturnTarget(null);
    setActiveTab('editor');
  };

  // Filter & Sort Setlists inside the Add-to-Setlist Modal
  const filteredAndSortedSetlists = useMemo(() => {
    if (!addToSetlistSong) return [];
    return setlists
      .filter(st => {
        if (!setlistSearchQuery.trim()) return true;
        return (
          includesIgnoreAccents(st.name, setlistSearchQuery) ||
          includesIgnoreAccents(st.date, setlistSearchQuery) ||
          includesIgnoreAccents(st.notes, setlistSearchQuery)
        );
      })
      .sort((a, b) => {
        if (setlistSortBy === 'recent') {
          const dateA = toSortableDateString(a.date || a.createdAt);
          const dateB = toSortableDateString(b.date || b.createdAt);
          return dateB.localeCompare(dateA);
        }
        if (setlistSortBy === 'name') {
          return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
        }
        if (setlistSortBy === 'count') {
          const countA = (a.songIds || []).filter(id => existingSongIdsSet.has(id)).length;
          const countB = (b.songIds || []).filter(id => existingSongIdsSet.has(id)).length;
          return countB - countA;
        }
        return 0;
      });
  }, [setlists, addToSetlistSong, setlistSearchQuery, setlistSortBy, existingSongIdsSet]);

  const handleToggleSetlistSelection = (setlistId: string) => {
    setSelectedSetlistIds(prev => 
      prev.includes(setlistId)
        ? prev.filter(id => id !== setlistId)
        : [...prev, setlistId]
    );
  };

  const handleQuickCreateSetlist = async () => {
    if (!newSetlistName.trim() || !addToSetlistSong) return;
    try {
      const createdId = await createSetlist({
        name: newSetlistName.trim(),
        date: newSetlistDate || new Date().toISOString().split('T')[0],
        songIds: [addToSetlistSong.id],
        notes: '',
        targetDuration: 25
      });
      setSelectedSetlistIds(prev => [...prev, createdId]);
      setNewSetlistName('');
      setIsCreatingNewSetlist(false);
    } catch (e) {
      console.error('Error creating setlist:', e);
    }
  };

  const handleSaveSetlistSelection = async () => {
    if (!addToSetlistSong) return;
    setIsSavingSetlists(true);
    const songId = addToSetlistSong.id;

    try {
      for (const st of setlists) {
        const isSelected = selectedSetlistIds.includes(st.id);
        const hasSong = st.songIds.includes(songId);

        if (isSelected && !hasSong) {
          await updateSetlist(st.id, {
            songIds: [...st.songIds, songId]
          });
        } else if (!isSelected && hasSong) {
          await updateSetlist(st.id, {
            songIds: st.songIds.filter(id => id !== songId)
          });
        }
      }
    } catch (e) {
      console.error('Error updating setlists:', e);
    } finally {
      setIsSavingSetlists(false);
      setAddToSetlistSong(null);
    }
  };

  // Multi-Select and Long Press State & Handlers
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressTriggeredRef = useRef(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastTouchTimeRef = useRef(0);

  const startLongPress = (songId: string, clientX: number, clientY: number) => {
    if (isMultiSelectMode) return;
    isLongPressTriggeredRef.current = false;
    touchStartPosRef.current = { x: clientX, y: clientY };
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      isLongPressTriggeredRef.current = true;
      setIsMultiSelectMode(true);
      setSelectedSongIds(prev => prev.includes(songId) ? prev : [...prev, songId]);
      if (typeof window !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(50);
        } catch {
          // ignore
        }
      }
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchStart = (songId: string, e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (e.touches.length > 0) {
      startLongPress(songId, e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!longPressTimerRef.current || !touchStartPosRef.current || e.touches.length === 0) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  };

  const handleMouseDown = (songId: string, e: React.MouseEvent) => {
    // Avoid double trigger if mouse event immediately follows touch
    if (Date.now() - lastTouchTimeRef.current < 800) return;
    startLongPress(songId, e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!longPressTimerRef.current || !touchStartPosRef.current) return;
    const dx = Math.abs(e.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  };

  const toggleSongSelection = (songId: string) => {
    const next = selectedSongIds.includes(songId)
      ? selectedSongIds.filter(id => id !== songId)
      : [...selectedSongIds, songId];
    setSelectedSongIds(next);
    setIsMultiSelectMode(next.length > 0);
  };

  const toggleSelectAll = () => {
    if (selectedSongIds.length === filteredSongs.length && filteredSongs.length > 0) {
      setSelectedSongIds([]);
      setIsMultiSelectMode(false);
    } else {
      setSelectedSongIds(filteredSongs.map(s => s.id));
      setIsMultiSelectMode(true);
    }
  };

  const handleCardClick = (song: Song, e: React.MouseEvent) => {
    if (isLongPressTriggeredRef.current) {
      isLongPressTriggeredRef.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isMultiSelectMode) {
      e.preventDefault();
      e.stopPropagation();
      toggleSongSelection(song.id);
      return;
    }
    handleOpenStage(song);
  };

  // Filter categories for the multi-assign category modal
  const filteredMultiCategories = useMemo(() => {
    if (!multiCategorySearch.trim()) return allCategoriesWithCounts;
    return allCategoriesWithCounts.filter(c => includesIgnoreAccents(c.name, multiCategorySearch));
  }, [allCategoriesWithCounts, multiCategorySearch]);

  // Filter and sort setlists for the multi-assign setlist modal
  const filteredAndSortedMultiSetlists = useMemo(() => {
    return setlists
      .filter(st => {
        if (!multiSetlistSearch.trim()) return true;
        return (
          includesIgnoreAccents(st.name, multiSetlistSearch) ||
          includesIgnoreAccents(st.date, multiSetlistSearch) ||
          includesIgnoreAccents(st.notes, multiSetlistSearch)
        );
      })
      .sort((a, b) => {
        if (batchSetlistSortBy === 'recent') {
          const dateA = toSortableDateString(a.date || a.createdAt);
          const dateB = toSortableDateString(b.date || b.createdAt);
          return dateB.localeCompare(dateA);
        }
        if (batchSetlistSortBy === 'name') {
          return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
        }
        if (batchSetlistSortBy === 'count') {
          const countA = (a.songIds || []).filter(id => existingSongIdsSet.has(id)).length;
          const countB = (b.songIds || []).filter(id => existingSongIdsSet.has(id)).length;
          return countB - countA;
        }
        return 0;
      });
  }, [setlists, multiSetlistSearch, batchSetlistSortBy, existingSongIdsSet]);

  // Open the batch category assignment modal
  const handleOpenBatchCategoryModal = () => {
    if (selectedSongIds.length === 0) return;
    const selectedSongsList = songs.filter(s => selectedSongIds.includes(s.id));
    let initialCats: string[] = [];

    if (selectedSongIds.length === 1) {
      initialCats = [...(selectedSongsList[0]?.tags || [])];
    } else {
      initialCats = Array.from(
        new Set(selectedSongsList.flatMap(s => s.tags || []).map(t => t.trim()).filter(Boolean))
      );
    }

    setSelectedBatchCategories(initialCats);
    setInitialBatchCategories(initialCats);
    setMultiCategoryInput('');
    setMultiCategorySearch('');
    setBatchDeletingCatName(null);
    setIsAssignCategoryModalOpen(true);
  };

  // Toggle a category in batch mode
  const toggleBatchCategory = (catName: string) => {
    const trimmed = catName.trim();
    setSelectedBatchCategories(prev => {
      const exists = prev.some(c => c.toLowerCase() === trimmed.toLowerCase());
      if (exists) {
        return prev.filter(c => c.toLowerCase() !== trimmed.toLowerCase());
      } else {
        return [...prev, trimmed];
      }
    });
  };

  // Quick create category in batch modal
  const handleQuickCreateBatchCategory = (catNameToCreate?: string) => {
    const trimmed = (catNameToCreate || multiCategoryInput).trim();
    if (!trimmed) return;

    if (hiddenCategories.includes(trimmed)) {
      const updatedHidden = hiddenCategories.filter(c => c !== trimmed);
      setHiddenCategories(updatedHidden);
      saveHiddenCategories(updatedHidden);
    }

    if (!customCategories.includes(trimmed)) {
      const updated = [...customCategories, trimmed];
      setCustomCategories(updated);
      saveCustomCategories(updated);
    }

    if (!selectedBatchCategories.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedBatchCategories(prev => [...prev, trimmed]);
    }
    setMultiCategoryInput('');
  };

  // Save batch category selections
  const handleSaveBatchCategories = async () => {
    if (selectedSongIds.length === 0) return;
    setIsSavingBatchCategories(true);
    try {
      if (selectedSongIds.length === 1) {
        // Single song: set tags directly to selectedBatchCategories
        await updateSong(selectedSongIds[0], { tags: selectedBatchCategories });
      } else {
        // Multiple songs:
        // Checked categories get added to all selected songs
        // Categories that were in initialBatchCategories but are now unchecked get removed from all selected songs
        const categoriesToRemove = initialBatchCategories.filter(
          initCat => !selectedBatchCategories.some(c => c.toLowerCase() === initCat.toLowerCase())
        );

        for (const songId of selectedSongIds) {
          const targetSong = songs.find(s => s.id === songId);
          if (!targetSong) continue;
          let currentTags = targetSong.tags || [];

          if (categoriesToRemove.length > 0) {
            currentTags = currentTags.filter(
              t => !categoriesToRemove.some(rem => rem.toLowerCase() === t.trim().toLowerCase())
            );
          }

          for (const newCat of selectedBatchCategories) {
            if (!currentTags.some(t => t.trim().toLowerCase() === newCat.trim().toLowerCase())) {
              currentTags = [...currentTags, newCat.trim()];
            }
          }

          await updateSong(songId, { tags: currentTags });
        }
      }

      setExportNotification(
        selectedSongIds.length === 1
          ? `Catégories mises à jour pour "${songs.find(s => s.id === selectedSongIds[0])?.title || 'le chant'}"`
          : `Catégories mises à jour pour ${selectedSongIds.length} chants`
      );
      setTimeout(() => setExportNotification(null), 2500);
      setIsAssignCategoryModalOpen(false);
    } catch (e) {
      console.error('Error saving batch categories:', e);
    } finally {
      setIsSavingBatchCategories(false);
    }
  };

  // Available languages list for batch selection
  const allBatchAvailableLanguages = useMemo(() => {
    const list: { name: string; code: string; badgeClass: string }[] = [];
    const addedNames = new Set<string>();

    PRESET_LANGUAGES.forEach(pl => {
      if (pl.code !== 'OTHER') {
        list.push({ name: pl.name, code: pl.code, badgeClass: pl.badgeClass });
        addedNames.add(pl.name.toLowerCase());
      }
    });

    songs.forEach(s => {
      const l = (s.language || '').trim();
      if (l && !addedNames.has(l.toLowerCase())) {
        const meta = getLanguageMeta(l);
        list.push({ name: l, code: meta.code, badgeClass: meta.badgeClass });
        addedNames.add(l.toLowerCase());
      }
    });

    return list;
  }, [songs]);

  // Filtered languages for batch modal search
  const filteredBatchLanguages = useMemo(() => {
    if (!batchLanguageSearch.trim()) return allBatchAvailableLanguages;
    return allBatchAvailableLanguages.filter(l =>
      includesIgnoreAccents(l.name, batchLanguageSearch) || includesIgnoreAccents(l.code, batchLanguageSearch)
    );
  }, [allBatchAvailableLanguages, batchLanguageSearch]);

  // Open the batch language assignment modal
  const handleOpenBatchLanguageModal = () => {
    if (selectedSongIds.length === 0) return;
    const selectedSongsList = songs.filter(s => selectedSongIds.includes(s.id));

    const firstLang = selectedSongsList[0]?.language?.trim() || '';
    const allSame = firstLang && selectedSongsList.every(
      s => (s.language || '').trim().toLowerCase() === firstLang.toLowerCase()
    );

    setSelectedBatchLanguage(allSame ? firstLang : '');
    setCustomBatchLanguageInput('');
    setBatchLanguageSearch('');
    setIsAssignLanguageModalOpen(true);
  };

  // Save batch language selection
  const handleSaveBatchLanguage = async (explicitLanguage?: string) => {
    if (selectedSongIds.length === 0) return;
    const targetLang = (explicitLanguage !== undefined 
      ? explicitLanguage 
      : (customBatchLanguageInput.trim() || selectedBatchLanguage)
    ).trim();

    setIsSavingBatchLanguages(true);
    try {
      if (targetLang === '__AUTO_DETECT__') {
        let count = 0;
        for (const songId of selectedSongIds) {
          const s = songs.find(x => x.id === songId);
          if (s) {
            const detected = detectSongLanguage(s.title, s.contentChordPro || s.content);
            await updateSong(songId, { language: detected });
            count++;
          }
        }
        setExportNotification(
          selectedSongIds.length === 1
            ? `Langue devinée et assignée pour 1 chant`
            : `Langues devinées et assignées pour ${count} chants`
        );
      } else {
        for (const songId of selectedSongIds) {
          await updateSong(songId, { language: targetLang === '__NONE__' ? undefined : (targetLang || undefined) });
        }

        const msg = targetLang && targetLang !== '__NONE__'
          ? `Langue définie sur ${targetLang}`
          : 'Langue retirée';

        setExportNotification(
          selectedSongIds.length === 1
            ? `${msg} pour 1 chant`
            : `${msg} pour ${selectedSongIds.length} chants`
        );
      }
      setTimeout(() => setExportNotification(null), 2500);
      setIsAssignLanguageModalOpen(false);
      setCustomBatchLanguageInput('');
      setBatchLanguageSearch('');
    } catch (e) {
      console.error('Error saving batch language:', e);
    } finally {
      setIsSavingBatchLanguages(false);
    }
  };

  // Open the batch setlist assignment modal
  const handleOpenBatchSetlistModal = () => {
    if (selectedSongIds.length === 0) return;
    let initialIds: string[] = [];

    if (selectedSongIds.length === 1) {
      initialIds = setlists.filter(st => st.songIds.includes(selectedSongIds[0])).map(st => st.id);
    } else {
      initialIds = setlists.filter(st => selectedSongIds.some(songId => st.songIds.includes(songId))).map(st => st.id);
    }

    setSelectedBatchSetlistIds(initialIds);
    setInitialBatchSetlistIds(initialIds);
    setIsBatchCreatingSetlist(false);
    setMultiSetlistNameInput('');
    setMultiSetlistDateInput(new Date().toISOString().split('T')[0]);
    setMultiSetlistSearch('');
    setBatchSetlistSortBy('recent');
    setIsAssignSetlistModalOpen(true);
  };

  // Toggle a setlist selection in batch mode
  const toggleBatchSetlistSelection = (setlistId: string) => {
    setSelectedBatchSetlistIds(prev =>
      prev.includes(setlistId) ? prev.filter(id => id !== setlistId) : [...prev, setlistId]
    );
  };

  // Quick create setlist in batch modal
  const handleQuickCreateBatchSetlist = async () => {
    const trimmed = multiSetlistNameInput.trim();
    if (!trimmed || selectedSongIds.length === 0) return;

    try {
      const createdId = await createSetlist({
        name: trimmed,
        date: multiSetlistDateInput || new Date().toISOString().split('T')[0],
        songIds: selectedSongIds,
        notes: '',
        targetDuration: 25
      });

      setSelectedBatchSetlistIds(prev => [...prev, createdId]);
      setInitialBatchSetlistIds(prev => [...prev, createdId]);
      setMultiSetlistNameInput('');
      setMultiSetlistDateInput(new Date().toISOString().split('T')[0]);
      setIsBatchCreatingSetlist(false);
    } catch (e) {
      console.error('Error creating setlist in batch modal:', e);
    }
  };

  // Save batch setlist assignments
  const handleSaveBatchSetlists = async () => {
    if (selectedSongIds.length === 0) return;
    setIsSavingBatchSetlists(true);
    try {
      if (selectedSongIds.length === 1) {
        const songId = selectedSongIds[0];
        for (const st of setlists) {
          const isSelected = selectedBatchSetlistIds.includes(st.id);
          const hasSong = st.songIds.includes(songId);

          if (isSelected && !hasSong) {
            await updateSetlist(st.id, {
              songIds: [...st.songIds, songId]
            });
          } else if (!isSelected && hasSong) {
            await updateSetlist(st.id, {
              songIds: st.songIds.filter(id => id !== songId)
            });
          }
        }
      } else {
        for (const st of setlists) {
          const isSelected = selectedBatchSetlistIds.includes(st.id);
          const hadSomeSongs = initialBatchSetlistIds.includes(st.id) || selectedSongIds.some(id => st.songIds.includes(id));

          if (isSelected) {
            const songsToAdd = selectedSongIds.filter(id => !st.songIds.includes(id));
            if (songsToAdd.length > 0) {
              await updateSetlist(st.id, {
                songIds: [...st.songIds, ...songsToAdd]
              });
            }
          } else if (!isSelected && hadSomeSongs) {
            const newSongIds = st.songIds.filter(id => !selectedSongIds.includes(id));
            if (newSongIds.length !== st.songIds.length) {
              await updateSetlist(st.id, {
                songIds: newSongIds
              });
            }
          }
        }
      }

      setExportNotification(
        selectedSongIds.length === 1
          ? `Setlists mises à jour pour "${songs.find(s => s.id === selectedSongIds[0])?.title || 'le chant'}"`
          : `Setlists mises à jour pour ${selectedSongIds.length} chants`
      );
      setTimeout(() => setExportNotification(null), 2500);
      setIsAssignSetlistModalOpen(false);
    } catch (e) {
      console.error('Error saving batch setlists:', e);
    } finally {
      setIsSavingBatchSetlists(false);
    }
  };

  // Delete all selected songs
  const handleBatchDelete = async () => {
    if (selectedSongIds.length === 0) return;
    setIsDeletingMultiple(true);
    try {
      for (const songId of selectedSongIds) {
        await deleteSong(songId);
      }
      setSelectedSongIds([]);
      setIsMultiSelectMode(false);
      setIsMultiDeleteModalOpen(false);
    } catch (e) {
      console.error('Error deleting selected songs:', e);
    } finally {
      setIsDeletingMultiple(false);
    }
  };

  // Export selected songs as unified PDF
  const handleExportSelectedPdf = async () => {
    if (selectedSongIds.length === 0) return;
    const selectedSongsList = selectedSongIds
      .map(id => songs.find(s => s.id === id))
      .filter((s): s is Song => s !== undefined);

    if (selectedSongsList.length === 0) return;

    setIsExportingPdf(true);
    setExportNotification('Génération du livret PDF des chansons sélectionnées...');
    try {
      const virtualSetlist: Setlist = {
        id: `export-${Date.now()}`,
        groupId: '',
        name: `Sélection ${selectedSongsList.length} chants`,
        date: new Date().toISOString().split('T')[0],
        songIds: selectedSongIds
      };

      const { doc, fileName } = await generateSetlistPdf(virtualSetlist, selectedSongsList, DEFAULT_PDF_OPTIONS);
      doc.save(fileName || `selection-${selectedSongsList.length}-chants.pdf`);
      setExportNotification(`PDF téléchargé avec succès pour ${selectedSongsList.length} chants`);
      setTimeout(() => {
        setExportNotification(null);
        setIsMultiExportModalOpen(false);
      }, 2500);
    } catch (err) {
      console.error('Error exporting songs to PDF:', err);
      setExportNotification('Erreur lors de la création du PDF.');
      setTimeout(() => setExportNotification(null), 3500);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Export selected songs as ChordPro / Text file
  const handleExportSelectedChordPro = () => {
    if (selectedSongIds.length === 0) return;
    const selectedSongsList = selectedSongIds
      .map(id => songs.find(s => s.id === id))
      .filter((s): s is Song => s !== undefined);

    if (selectedSongsList.length === 0) return;

    const content = selectedSongsList.map(song => {
      const raw = (song.contentChordPro || '').trim();
      if (/\{(?:title|t)\s*:/i.test(raw)) return raw;
      const headerLines = [
        `{title: ${song.title}}`,
        song.artist ? `{artist: ${song.artist}}` : '',
        song.album ? `{album: ${song.album}}` : '',
        song.key ? `{key: ${song.key}}` : '',
        song.tempo ? `{tempo: ${song.tempo}}` : '',
        song.timeSignature ? `{time: ${song.timeSignature}}` : '',
        song.capo ? `{capo: ${song.capo}}` : '',
        song.tags && song.tags.length > 0 ? `{comment: Catégories: ${song.tags.join(', ')}}` : '',
      ].filter(Boolean);
      return `${headerLines.join('\n')}\n\n${raw}`;
    }).join('\n\n{new_song}\n\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `selection-${selectedSongsList.length}-chants.cho`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportNotification(`Fichier ChordPro (.cho) téléchargé pour ${selectedSongsList.length} chants`);
    setTimeout(() => {
      setExportNotification(null);
      setIsMultiExportModalOpen(false);
    }, 2000);
  };

  // Export selected songs as JSON
  const handleExportSelectedJson = () => {
    if (selectedSongIds.length === 0) return;
    const selectedSongsList = selectedSongIds
      .map(id => songs.find(s => s.id === id))
      .filter((s): s is Song => s !== undefined);

    if (selectedSongsList.length === 0) return;

    const exportData = {
      exportDate: new Date().toISOString(),
      count: selectedSongsList.length,
      songs: selectedSongsList
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `selection-${selectedSongsList.length}-chants.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportNotification(`Export JSON téléchargé pour ${selectedSongsList.length} chants`);
    setTimeout(() => {
      setExportNotification(null);
      setIsMultiExportModalOpen(false);
    }, 2000);
  };

  // Reusable unified Song Card Renderer
  const renderSongCard = (song: Song) => {
    const isSelected = selectedSongIds.includes(song.id);
    const showSelectionCheckbox = isMultiSelectMode || isSelected;

    return (
      <div
        key={song.id}
        id={`song-card-${song.id}`}
        onTouchStart={(e) => handleTouchStart(song.id, e)}
        onTouchMove={handleTouchMove}
        onTouchEnd={cancelLongPress}
        onTouchCancel={cancelLongPress}
        onMouseDown={(e) => handleMouseDown(song.id, e)}
        onMouseMove={handleMouseMove}
        onMouseUp={cancelLongPress}
        onMouseLeave={cancelLongPress}
        onClick={(e) => handleCardClick(song, e)}
        className={`group/card relative border rounded-lg p-2.5 sm:p-3 transition-all duration-150 flex items-center cursor-pointer shadow-xs hover:shadow-md select-none w-full ${
          openMobileActionsSongId === song.id ? 'z-30' : 'hover:-translate-y-0.5'
        } ${
          isSelected
            ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/40 shadow-blue-900/20'
            : 'bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#151518] border-slate-200 dark:border-[#222224] hover:border-blue-500/40'
        }`}
      >
        {/* Checkbox hidden at rest; shown in multi-select mode, on mobile long-press, or on desktop pointer hover */}
        <button
          type="button"
          tabIndex={showSelectionCheckbox ? 0 : -1}
          aria-hidden={!showSelectionCheckbox}
          onClick={(e) => {
            e.stopPropagation();
            toggleSongSelection(song.id);
          }}
          className={`h-5 rounded flex items-center justify-center transition-all duration-150 shrink-0 min-w-0 overflow-hidden ${
            showSelectionCheckbox
              ? 'w-5 mr-2.5 sm:mr-3 border opacity-100 pointer-events-auto cursor-pointer'
              : 'w-0 mr-0 border-0 p-0 opacity-0 pointer-events-none [@media(hover:hover)]:md:group-hover/card:w-5 [@media(hover:hover)]:md:group-hover/card:mr-2.5 sm:[@media(hover:hover)]:md:group-hover/card:mr-3 [@media(hover:hover)]:md:group-hover/card:border [@media(hover:hover)]:md:group-hover/card:opacity-100 [@media(hover:hover)]:md:group-hover/card:pointer-events-auto [@media(hover:hover)]:md:group-hover/card:cursor-pointer'
          } ${
            isSelected
              ? 'bg-blue-600 border-blue-500 text-white shadow-xs ring-2 ring-blue-500/30'
              : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#444] text-transparent hover:border-blue-400 hover:bg-slate-200/70 dark:hover:bg-[#252528]'
          }`}
          title={isSelected ? "Désélectionner ce chant" : "Sélectionner ce chant"}
          aria-label={isSelected ? "Désélectionner ce chant" : "Sélectionner ce chant"}
        >
          <Check className={`w-3.5 h-3.5 stroke-[2.5] shrink-0 transition-all duration-150 ${isSelected ? 'opacity-100 scale-100' : 'opacity-0 scale-75 hover:opacity-40 text-blue-600 dark:text-blue-400'}`} />
        </button>

        {/* Div unique alignant le titre, l'artiste, les badges et les boutons */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 flex-1">
          {/* Title, Artist & Metadata */}
          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
            <div className="min-w-0 flex items-center gap-1.5">
              <h3 
                className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400 transition-colors truncate leading-snug"
                title={stripParentheses(song.title)}
              >
                {stripParentheses(song.title)}
              </h3>
              <span
                className="text-[11px] sm:text-xs font-normal text-slate-600 dark:text-gray-400 truncate"
                title={song.artist || 'Auteur inconnu'}
              >
                — {song.artist || 'Auteur inconnu'}
              </span>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate flex items-center gap-1.5 flex-wrap">
              <span>Tonalité : <strong className="text-blue-600 dark:text-blue-400">{song.key || '—'}</strong></span>
              {(song.tempo || song.bpm) ? (
                <>
                  <span className="text-slate-500 dark:text-gray-600">•</span>
                  <span>{song.tempo || song.bpm} BPM</span>
                </>
              ) : null}
              {getSongDuration(song) ? (
                <>
                  <span className="text-slate-500 dark:text-gray-600">•</span>
                  <span className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-mono font-medium">
                    <Clock className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-400" />
                    {getSongDuration(song)}
                  </span>
                </>
              ) : null}
              {songCardMetadata.showAlbum !== false && song.album ? (
                <>
                  <span className="text-slate-500 dark:text-gray-600">•</span>
                  <span className="truncate" title={`Album : ${song.album}`}>
                    {song.album}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          {/* Badges et boutons d'action directement alignés sur la même ligne */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">


            {/* Buttons in the right corner */}
            <div className="flex items-center shrink-0">
              {/* Mobile (< md): bouton trois petits points */}
              <div
                className="relative md:hidden"
                data-song-actions-menu
                onTouchStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    if (isMultiSelectMode) return;
                    e.stopPropagation();
                    setOpenMobileActionsSongId(prev => prev === song.id ? null : song.id);
                  }}
                  className={`p-1.5 rounded border transition-colors flex items-center justify-center cursor-pointer ${
                    openMobileActionsSongId === song.id
                      ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#28282C]'
                  }`}
                  title="Actions du chant"
                  aria-label="Actions du chant"
                  aria-expanded={openMobileActionsSongId === song.id}
                  aria-haspopup="menu"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {openMobileActionsSongId === song.id && (
                    <motion.div
                      {...POPOVER_MOTION}
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-[#141416] border border-slate-300 dark:border-[#2E2E36] rounded-lg shadow-2xl py-1 z-40 text-xs origin-top-right"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMobileActionsSongId(null);
                          handleOpenQuickMediaPopup(song);
                        }}
                        className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer"
                      >
                        <Play className={`w-3.5 h-3.5 shrink-0 ${
                          (song.youtubeUrl || song.spotifyUrl)
                            ? 'text-blue-600 dark:text-blue-400 fill-blue-400/20'
                            : 'text-slate-600 dark:text-gray-400'
                        }`} />
                        <span className="truncate">
                          {song.youtubeUrl || song.spotifyUrl ? 'Écouter (YouTube / Spotify)' : 'Écouter le chant'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMobileActionsSongId(null);
                          setSongToExportPdf(song);
                        }}
                        className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>Partager / PDF</span>
                      </button>

                      {canManageSongs && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMobileActionsSongId(null);
                            handleEditSong(song);
                          }}
                          className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          <span>Éditer le chant</span>
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Desktop / Tablette (>= md): boutons en ligne */}
              <div className="hidden md:flex items-center gap-1 shrink-0">
                {/* Bouton Lecteur YouTube / Spotify harmonisé */}
                <button
                  type="button"
                  id={`btn-media-player-${song.id}`}
                  onClick={(e) => {
                    if (isMultiSelectMode) return;
                    e.stopPropagation();
                    handleOpenQuickMediaPopup(song);
                  }}
                  className={`p-1 sm:p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] transition-colors flex items-center justify-center cursor-pointer group ${
                    (song.youtubeUrl || song.spotifyUrl)
                      ? 'hover:bg-blue-500/15 text-slate-700 dark:text-gray-300 hover:text-blue-800 dark:hover:text-blue-300 hover:border-blue-500/50'
                      : 'hover:bg-slate-200 dark:hover:bg-[#28282C] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:border-slate-400 dark:hover:border-gray-500'
                  }`}
                  title={
                    song.youtubeUrl || song.spotifyUrl
                      ? `Lecteurs (${[song.youtubeUrl && 'YouTube', song.spotifyUrl && 'Spotify'].filter(Boolean).join(', ')})`
                      : "Écouter le chant (lecteurs YouTube / Spotify)"
                  }
                  aria-label="Lecteurs multimédias"
                >
                  <Play className={`w-3.5 h-3.5 group-hover:scale-110 transition-transform ${
                    (song.youtubeUrl || song.spotifyUrl)
                      ? 'text-blue-600 dark:text-blue-400 fill-blue-400/20'
                      : 'text-slate-600 dark:text-gray-400'
                  }`} />
                </button>

                {/* Share & PDF Export button */}
                <button
                  type="button"
                  onClick={(e) => {
                    if (isMultiSelectMode) return;
                    e.stopPropagation();
                    setSongToExportPdf(song);
                  }}
                  className="p-1 sm:p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-500/15 text-slate-700 dark:text-gray-300 hover:text-blue-800 dark:hover:text-blue-300 border border-slate-300 dark:border-[#333] hover:border-blue-500/50 transition-colors flex items-center justify-center cursor-pointer group"
                  title={isMultiSelectMode ? undefined : "Partager (QR code, lien ou PDF)"}
                  aria-label="Partager"
                >
                  <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
                </button>

                {canManageSongs && (
                  <button
                    type="button"
                    onClick={(e) => {
                      if (isMultiSelectMode) return;
                      e.stopPropagation();
                      handleEditSong(song);
                    }}
                    className="p-1 sm:p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-amber-500/15 text-slate-700 dark:text-gray-300 hover:text-amber-800 dark:hover:text-amber-300 border border-slate-300 dark:border-[#333] hover:border-amber-500/50 transition-colors flex items-center justify-center cursor-pointer group"
                    title={isMultiSelectMode ? undefined : "Éditer le chant"}
                    aria-label="Éditer le chant"
                  >
                    <FileEdit className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Open import modal for specific option
  const handleOpenImport = (source: 'search' | 'file' | 'chordpro' | 'shir' | 'webchords' = 'search') => {
    setImportSource(source);
    setIsImportDropdownOpen(false);
    setIsImportModalOpen(true);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-12 text-slate-900 dark:text-[#E0E0E0]">
      
      {/* Header Actions: Multi-select toggle + Nouveau Chant Dropdown */}
      <div className="flex items-center justify-end gap-2 flex-wrap mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="header-toggle-multiselect-btn"
            onClick={() => {
              if (isMultiSelectMode) {
                setIsMultiSelectMode(false);
                setSelectedSongIds([]);
              } else {
                setIsMultiSelectMode(true);
              }
            }}
            aria-pressed={isMultiSelectMode}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border shadow-xs transition-all active:scale-95 cursor-pointer ${
              isMultiSelectMode
                ? 'bg-blue-600/15 dark:bg-blue-500/20 border-blue-500/50 text-blue-700 dark:text-blue-300 hover:bg-blue-600/25'
                : 'bg-white dark:bg-[#161618] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#222226]'
            }`}
            title={isMultiSelectMode ? 'Fermer la multi-sélection' : 'Activer la multi-sélection'}
          >
            {isMultiSelectMode ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Fermer</span>
              </>
            ) : (
              <>
                <CheckSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Sélectionner</span>
              </>
            )}
          </button>

          {canManageSongs && (
            <div className="relative" ref={importDropdownRef}>
              <button
                type="button"
                onClick={() => setIsImportDropdownOpen(prev => !prev)}
                aria-expanded={isImportDropdownOpen}
                aria-haspopup="menu"
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm transition-all active:scale-95 cursor-pointer"
                title="Créer ou importer un chant"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouveau Chant</span>
                <ChevronDown className={`w-3.5 h-3.5 ml-0.5 transition-transform ${isImportDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Nouveau Chant Dropdown Menu */}
              <AnimatePresence>
                {isImportDropdownOpen && (
                  <motion.div
                    {...POPOVER_MOTION}
                    role="menu"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-lg shadow-2xl z-30 py-1.5 text-xs origin-top-right"
                  >
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-gray-400 border-b border-slate-200 dark:border-[#222224]">
                    Ajouter un chant
                  </div>

                  {/* Option 1: Create from scratch */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsImportDropdownOpen(false);
                      handleCreateNewSong();
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] flex items-start gap-2.5 transition-colors group bg-blue-50 dark:bg-blue-950/20 border-b border-slate-200 dark:border-[#222224] cursor-pointer"
                  >
                    <div className="p-1.5 rounded bg-blue-600/20 border border-blue-500/30 text-blue-400 mt-0.5 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      <Pen className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400">
                        Créer à partir de zéro
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                        Composer un nouveau chant directement dans l'éditeur de l'app
                      </p>
                    </div>
                  </button>

                  {/* Option 2: Online Search */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleOpenImport('search')}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] flex items-start gap-2.5 transition-colors group border-b border-slate-200 dark:border-[#222224] cursor-pointer"
                  >
                    <div className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-blue-600 dark:text-blue-400 mt-0.5 group-hover:border-blue-500">
                      <Search className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400 flex items-center gap-1.5">
                        <span>Recherche en ligne</span>
                        <span className="px-1.5 py-0.2 text-[9px] font-bold uppercase rounded bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30">Nouveau</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                        Cherchez parmi des milliers de chants chrétiens comme Shir.fr ou WorshipTogether et importez en 1 clic
                      </p>
                    </div>
                  </button>

                  {/* Option 3: File upload */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleOpenImport('file')}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] flex items-start gap-2.5 transition-colors group border-b border-slate-200 dark:border-[#222224] cursor-pointer"
                  >
                    <div className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-blue-600 dark:text-blue-400 mt-0.5 group-hover:border-blue-500">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400">
                        Importer un fichier
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                        Fichiers locaux (.cho, .pro, .txt, .crd) par glisser-déposer
                      </p>
                    </div>
                  </button>

                  {/* Option 4: ChordPro Text */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleOpenImport('chordpro')}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] flex items-start gap-2.5 transition-colors group cursor-pointer"
                  >
                    <div className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-blue-600 dark:text-blue-400 mt-0.5 group-hover:border-blue-500">
                      <FileCode className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400">
                        Écrire / Coller ChordPro
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                        Saisie directe de paroles et accords ou texte brut
                      </p>
                    </div>
                  </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>



      {/* Search & Filter Controls Bar */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-lg p-2.5 mb-3 flex flex-col md:flex-row items-center gap-2.5">
        
        {/* Search Bar */}
        <div className="relative flex-1 w-full">
          <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher par titre, artiste, paroles ou catégorie..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-9 pr-16 py-1.5 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-all"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchQuery && (
              <button 
                type="button"
                onClick={() => setSearchQuery('')}
                className="w-5 h-5 flex items-center justify-center text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <VoiceSearchControl
              songs={songs}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectSong={handleOpenStage}
              onClearFilters={() => {
                setSearchQuery('');
                setSelectedCategories([]);
                setSelectedAuthors([]);
                setSelectedKeys([]);
                setSelectedLanguages([]);
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 w-full md:flex md:items-center md:gap-2 md:w-auto md:justify-end">
          {/* Category Filter Dropdown */}
          <div className="relative w-full md:w-auto min-w-0" ref={categoryFilterRef}>
            <div
              onClick={() => setIsCategoryFilterOpen(!isCategoryFilterOpen)}
              className={`h-[34px] w-full border hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 sm:px-2.5 py-1 text-xs text-slate-800 dark:text-gray-200 cursor-pointer flex items-center justify-between gap-1 sm:gap-1.5 transition-colors ${
                selectedCategories.length > 0
                  ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/20'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 truncate">
                <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                {selectedCategories.length === 0 ? (
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">Catégories</span>
                ) : (
                  <span className="text-blue-700 dark:text-blue-300 font-semibold truncate text-[11px] sm:text-xs">
                    {selectedCategories.length === 1 ? selectedCategories[0] : `${selectedCategories.length} cat.`}
                  </span>
                )}
              </div>
              
              <ChevronDown className={`w-3 h-3 text-slate-600 dark:text-gray-400 shrink-0 transition-transform ml-0.5 ${isCategoryFilterOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown Popover */}
            {isCategoryFilterOpen && (
              <div className="absolute left-0 mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
                
                {/* Header with Title & Selection Counter */}
                <div className="flex items-center justify-between mb-2 px-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
                    <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Catégories</span>
                  </div>
                  {selectedCategories.length > 0 ? (
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                      {selectedCategories.length} sélectionnée{selectedCategories.length > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-500">Toutes</span>
                  )}
                </div>

                {/* Search & Quick Creation Field */}
                <div className="flex items-center gap-1.5 mb-2">
                  <input
                    type="text"
                    placeholder="Rechercher ou créer une catégorie..."
                    value={categoryFilterSearch}
                    onChange={(e) => setCategoryFilterSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCategory();
                      }
                    }}
                    className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  {categoryFilterSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => handleCreateCategory()}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                      title="Créer cette nouvelle catégorie"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Créer</span>
                    </button>
                  )}
                </div>

                {/* Category List */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                  {filteredCategoriesInDropdown.length === 0 ? (
                    <div className="py-3 text-center text-gray-500 text-xs">
                      {categoryFilterSearch.trim() ? (
                        <div>
                          <span>Aucune catégorie correspondante.</span>
                          <button
                            type="button"
                            onClick={() => handleCreateCategory()}
                            className="block mx-auto mt-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                          >
                            + Créer &quot;{categoryFilterSearch.trim()}&quot;
                          </button>
                        </div>
                      ) : (
                        'Aucune catégorie disponible'
                      )}
                    </div>
                  ) : (
                    filteredCategoriesInDropdown.map((cat) => {
                      const isSelected = selectedCategories.includes(cat.name);
                      return (
                        <div
                          key={cat.name}
                          onClick={() => toggleCategoryFilter(cat.name)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300 font-medium'
                              : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className="truncate">{cat.name}</span>
                            {cat.count > 0 && (
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                                {cat.count}
                              </span>
                            )}
                          </div>
                          <div className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
                            isSelected 
                              ? 'bg-blue-600 border-blue-500 text-white' 
                              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer bar */}
                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
                  {selectedCategories.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedCategories([])}
                      className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors"
                    >
                      Tout désélectionner
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setIsCategoryFilterOpen(false)}
                    className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Fermer
                  </button>
                </div>

              </div>
            )}
          </div>

          {/* Author Filter Dropdown */}
          <div className="relative w-full md:w-auto min-w-0" ref={authorFilterRef}>
            <div
              onClick={() => setIsAuthorFilterOpen(!isAuthorFilterOpen)}
              className={`h-[34px] w-full border hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 sm:px-2.5 py-1 text-xs text-slate-800 dark:text-gray-200 cursor-pointer flex items-center justify-between gap-1 sm:gap-1.5 transition-colors ${
                selectedAuthors.length > 0
                  ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/20'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 truncate">
                <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                {selectedAuthors.length === 0 ? (
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">Auteurs</span>
                ) : (
                  <span className="text-blue-700 dark:text-blue-300 font-semibold truncate text-[11px] sm:text-xs">
                    {selectedAuthors.length === 1 ? selectedAuthors[0] : `${selectedAuthors.length} aut.`}
                  </span>
                )}
              </div>
              
              <ChevronDown className={`w-3 h-3 text-slate-600 dark:text-gray-400 shrink-0 transition-transform ml-0.5 ${isAuthorFilterOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown Popover */}
            {isAuthorFilterOpen && (
              <div className="absolute left-0 mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
                
                {/* Header with Title & Selection Counter */}
                <div className="flex items-center justify-between mb-2 px-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
                    <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Auteurs</span>
                  </div>
                  {selectedAuthors.length > 0 ? (
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                      {selectedAuthors.length} sélectionné{selectedAuthors.length > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-500">Tous</span>
                  )}
                </div>

                {/* Search Field */}
                <div className="flex items-center gap-1.5 mb-2">
                  <input
                    type="text"
                    placeholder="Rechercher un auteur..."
                    value={authorFilterSearch}
                    onChange={(e) => setAuthorFilterSearch(e.target.value)}
                    className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  {authorFilterSearch && (
                    <button
                      type="button"
                      onClick={() => setAuthorFilterSearch('')}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1"
                      title="Effacer la recherche"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Author List with checkboxes */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                  {filteredAuthorsInDropdown.length === 0 ? (
                    <div className="py-3 text-center text-gray-500 text-xs">
                      Aucun auteur trouvé
                    </div>
                  ) : (
                    filteredAuthorsInDropdown.map((authorItem) => {
                      const isSelected = selectedAuthors.includes(authorItem.name);
                      return (
                        <div
                          key={authorItem.name}
                          onClick={() => toggleAuthorFilter(authorItem.name)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300 font-medium'
                              : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className="truncate">{authorItem.name}</span>
                            {authorItem.count > 0 && (
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                                {authorItem.count}
                              </span>
                            )}
                          </div>
                          <div className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
                            isSelected 
                              ? 'bg-blue-600 border-blue-500 text-white' 
                              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer bar */}
                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
                  {selectedAuthors.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedAuthors([])}
                      className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors"
                    >
                      Tout désélectionner
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setIsAuthorFilterOpen(false)}
                    className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Fermer
                  </button>
                </div>

              </div>
            )}
          </div>

          {/* Key Filter Dropdown with Checkboxes */}
          <div className="relative w-full md:w-auto min-w-0" ref={keyFilterRef}>
            <div
              onClick={() => setIsKeyFilterOpen(!isKeyFilterOpen)}
              className={`h-[34px] w-full border hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 sm:px-2.5 py-1 text-xs text-slate-800 dark:text-gray-200 cursor-pointer flex items-center justify-between gap-1 sm:gap-1.5 transition-colors ${
                selectedKeys.length > 0
                  ? 'border-amber-500/50 bg-amber-50 dark:bg-amber-950/20'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 truncate">
                <Music className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                {selectedKeys.length === 0 ? (
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">Tonalités</span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-300 font-semibold truncate text-[11px] sm:text-xs">
                    {selectedKeys.length === 1 ? selectedKeys[0] : `${selectedKeys.length} ton.`}
                  </span>
                )}
              </div>
              
              <ChevronDown className={`w-3 h-3 text-slate-600 dark:text-gray-400 shrink-0 transition-transform ml-0.5 ${isKeyFilterOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown Popover */}
            {isKeyFilterOpen && (
              <div className="absolute left-0 mt-1.5 w-64 sm:w-72 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
                
                {/* Header with Title & Selection Counter */}
                <div className="flex items-center justify-between mb-2 px-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
                    <Music className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Tonalités</span>
                  </div>
                  {selectedKeys.length > 0 ? (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                      {selectedKeys.length} sélectionnée{selectedKeys.length > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-500">Toutes</span>
                  )}
                </div>

                {/* Search Field */}
                <div className="flex items-center gap-1.5 mb-2">
                  <input
                    type="text"
                    placeholder="Rechercher une tonalité..."
                    value={keyFilterSearch}
                    onChange={(e) => setKeyFilterSearch(e.target.value)}
                    className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-amber-500"
                    autoFocus
                  />
                  {keyFilterSearch && (
                    <button
                      type="button"
                      onClick={() => setKeyFilterSearch('')}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1"
                      title="Effacer la recherche"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Keys List with checkboxes */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                  {filteredKeysInDropdown.length === 0 ? (
                    <div className="py-3 text-center text-gray-500 text-xs">
                      Aucune tonalité trouvée
                    </div>
                  ) : (
                    filteredKeysInDropdown.map((keyItem) => {
                      const isSelected = selectedKeys.includes(keyItem.name);
                      return (
                        <div
                          key={keyItem.name}
                          onClick={() => toggleKeyFilter(keyItem.name)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium'
                              : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className="truncate font-semibold">{keyItem.name}</span>
                            {keyItem.count > 0 && (
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                                {keyItem.count}
                              </span>
                            )}
                          </div>
                          <div className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
                            isSelected 
                              ? 'bg-amber-500 border-amber-400 text-black font-bold' 
                              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer bar */}
                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
                  {selectedKeys.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedKeys([])}
                      className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors"
                    >
                      Tout désélectionner
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setIsKeyFilterOpen(false)}
                    className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Fermer
                  </button>
                </div>

              </div>
            )}
          </div>

          {/* Language Filter Dropdown with Checkboxes */}
          <div className="relative w-full md:w-auto min-w-0" ref={languageFilterRef}>
            <div
              onClick={() => setIsLanguageFilterOpen(!isLanguageFilterOpen)}
              className={`h-[34px] w-full border hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 sm:px-2.5 py-1 text-xs text-slate-800 dark:text-gray-200 cursor-pointer flex items-center justify-between gap-1 sm:gap-1.5 transition-colors ${
                selectedLanguages.length > 0
                  ? 'border-indigo-500/50 bg-indigo-50 dark:bg-indigo-950/20'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 truncate">
                <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                {selectedLanguages.length === 0 ? (
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">Langues</span>
                ) : (
                  <span className="text-indigo-700 dark:text-indigo-300 font-semibold truncate text-[11px] sm:text-xs">
                    {selectedLanguages.length === 1 ? selectedLanguages[0] : `${selectedLanguages.length} lang.`}
                  </span>
                )}
              </div>
              
              <ChevronDown className={`w-3 h-3 text-slate-600 dark:text-gray-400 shrink-0 transition-transform ml-0.5 ${isLanguageFilterOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown Popover */}
            {isLanguageFilterOpen && (
              <div className="absolute left-0 mt-1.5 w-64 sm:w-72 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
                
                {/* Header with Title & Selection Counter */}
                <div className="flex items-center justify-between mb-2 px-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
                    <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Langues</span>
                  </div>
                  {selectedLanguages.length > 0 ? (
                    <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                      {selectedLanguages.length} sélectionnée{selectedLanguages.length > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-500">Toutes</span>
                  )}
                </div>

                {/* Search Field */}
                <div className="flex items-center gap-1.5 mb-2">
                  <input
                    type="text"
                    placeholder="Rechercher une langue..."
                    value={languageFilterSearch}
                    onChange={(e) => setLanguageFilterSearch(e.target.value)}
                    className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                    autoFocus
                  />
                  {languageFilterSearch && (
                    <button
                      type="button"
                      onClick={() => setLanguageFilterSearch('')}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1"
                      title="Effacer la recherche"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Languages List with checkboxes */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                  {filteredLanguagesInDropdown.length === 0 ? (
                    <div className="py-3 text-center text-gray-500 text-xs">
                      Aucune langue trouvée
                    </div>
                  ) : (
                    filteredLanguagesInDropdown.map((langItem) => {
                      const isSelected = selectedLanguages.includes(langItem.name);
                      return (
                        <div
                          key={langItem.name}
                          onClick={() => toggleLanguageFilter(langItem.name)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 font-medium'
                              : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className="truncate">{langItem.name}</span>
                            {langItem.count > 0 && (
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                                {langItem.count}
                              </span>
                            )}
                          </div>
                          <div className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
                            isSelected 
                              ? 'bg-indigo-600 border-indigo-500 text-white' 
                              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer bar */}
                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-[#222224] gap-2">
                  <div className="flex items-center gap-2">
                    {selectedLanguages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedLanguages([])}
                        className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors"
                      >
                        Tout désélectionner
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await autoDetectSongLanguages();
                        setExportNotification(
                          updated > 0 
                            ? `Langues devinées et mises à jour pour ${updated} chant${updated > 1 ? 's' : ''}`
                            : 'Toutes les langues sont déjà synchronisées'
                        );
                        setTimeout(() => setExportNotification(null), 3000);
                      }}
                      className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 font-medium flex items-center gap-1 transition-colors"
                      title="Deviner et actualiser automatiquement la langue de tous les chants du répertoire"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Tout deviner</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLanguageFilterOpen(false)}
                    className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Fermer
                  </button>
                </div>

              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {(selectedCategories.length > 0 || selectedAuthors.length > 0 || selectedKeys.length > 0 || selectedLanguages.length > 0) && (
        <div className="flex items-center flex-wrap gap-1.5 mb-4 px-1">
          {selectedKeys.length > 0 && (
            <>
              <span className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1 mr-1">
                <Music className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Tonalité{selectedKeys.length > 1 ? 's' : ''} :</span>
              </span>
              {selectedKeys.map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-medium"
                >
                  <span>{k}</span>
                  <button
                    onClick={() => toggleKeyFilter(k)}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Supprimer ce filtre de tonalité"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </>
          )}
          {selectedLanguages.length > 0 && (
            <>
              <span className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1 mr-1 ml-1">
                <Globe className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                <span>Langue{selectedLanguages.length > 1 ? 's' : ''} :</span>
              </span>
              {selectedLanguages.map((lang) => (
                <span
                  key={lang}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600/20 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium"
                >
                  <span>{lang}</span>
                  <button
                    onClick={() => toggleLanguageFilter(lang)}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Supprimer ce filtre de langue"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </>
          )}
          {selectedCategories.length > 0 && (
            <>
              <span className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1 mr-1 ml-1">
                <Tag className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                <span>Catégorie{selectedCategories.length > 1 ? 's' : ''} :</span>
              </span>
              {selectedCategories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-700 dark:text-blue-300 text-xs font-medium"
                >
                  <span>{cat}</span>
                  <button
                    onClick={() => toggleCategoryFilter(cat)}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Supprimer ce filtre"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </>
          )}
          {selectedAuthors.length > 0 && (
            <>
              <span className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1 mr-1 ml-1">
                <User className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                <span>Auteur{selectedAuthors.length > 1 ? 's' : ''} :</span>
              </span>
              {selectedAuthors.map((author) => (
                <span
                  key={author}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-700 dark:text-blue-300 text-xs font-medium"
                >
                  <span>{author}</span>
                  <button
                    onClick={() => toggleAuthorFilter(author)}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Supprimer ce filtre d'auteur"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </>
          )}
          <button
            onClick={() => {
              setSelectedCategories([]);
              setSelectedAuthors([]);
              setSelectedKeys([]);
              setSelectedLanguages([]);
            }}
            className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white ml-2 underline"
          >
            Tout effacer
          </button>
        </div>
      )}

      {/* Song List Cards or Alphabetical List */}
      {filteredSongs.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#111112] rounded-lg border border-slate-200 dark:border-[#222224] p-6">
          <Music className="w-10 h-10 text-slate-500 dark:text-gray-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-gray-300">Aucun chant trouvé</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
            {searchQuery || selectedKeys.length > 0 || selectedLanguages.length > 0 || selectedCategories.length > 0 || selectedAuthors.length > 0
              ? "Essayez de modifier vos critères de recherche ou vos filtres."
              : "Commencez par ajouter votre premier chant."}
          </p>
        </div>
      ) : (
        /* Vue Liste - Une seule chanson par ligne maximum */
        <div className="relative">
          {/* Sleek Alphabet Rail with Scrub Loupe & A-Z Grid Trigger */}
          {(sortBy === 'title' || sortBy === 'artist') && !searchQuery.trim() && (
            <div
              className="fixed right-1.5 sm:right-3 lg:right-[max(1rem,calc((100vw-56rem)/2-3rem))] top-1/2 -translate-y-1/2 z-30 flex items-center select-none pointer-events-auto"
              aria-label="Barre alphabétique"
            >
              {/* Glass/Minimalist Vertical Rail */}
              <div
                className={`relative flex flex-col items-center py-1.5 px-1 rounded-2xl transition-all duration-150 border max-h-[78dvh] ${
                  scrubbingInfo
                    ? 'bg-white/95 dark:bg-[#141416]/95 backdrop-blur-md border-slate-200 dark:border-white/15 shadow-xl'
                    : 'bg-white/75 dark:bg-[#111112]/75 sm:bg-transparent sm:dark:bg-transparent backdrop-blur-xs sm:backdrop-blur-none border-slate-200/70 dark:border-white/10 sm:border-transparent hover:bg-white/90 dark:hover:bg-[#141416]/90 hover:backdrop-blur-md hover:border-slate-200 dark:hover:border-white/10 hover:shadow-lg'
                }`}
              >
                {/* Quick A-Z Grid Trigger */}
                <button
                  type="button"
                  onClick={() => setIsAlphabetGridOpen(true)}
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 mb-1 transition-colors cursor-pointer shrink-0"
                  title="Ouvrir la grille A–Z"
                  aria-label="Ouvrir la grille A–Z"
                >
                  <LayoutGrid className="w-3 h-3" />
                </button>

                {/* Scrubbable A-Z Track */}
                <div
                  ref={alphabetRailRef}
                  onTouchStart={handleScrubberTouchStart}
                  onTouchMove={handleScrubberTouchMove}
                  onTouchEnd={handleScrubberTouchEnd}
                  onTouchCancel={handleScrubberTouchEnd}
                  onMouseDown={(e) => {
                    isMouseScrubbingRef.current = true;
                    resolveLetterAtClientY(e.clientY);
                  }}
                  className="relative touch-none flex flex-col items-center justify-between flex-1 min-h-0 w-full cursor-ns-resize"
                >
                  {/* Floating Loupe Indicator during Touch/Mouse Scrub */}
                  {scrubbingInfo && (
                    <div
                      style={{ top: `${scrubbingInfo.topPercent}%` }}
                      className={`absolute right-full mr-3 -translate-y-1/2 w-12 h-12 rounded-2xl flex flex-col items-center justify-center shadow-2xl border pointer-events-none transition-transform duration-75 ${
                        availableLettersSet.has(scrubbingInfo.letter)
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-800/95 dark:bg-[#1C1C21]/95 border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="text-xl font-black leading-none">{scrubbingInfo.letter}</span>
                      {availableLettersSet.has(scrubbingInfo.letter) && (
                        <span className="text-[9px] font-mono tabular-nums opacity-85 mt-0.5 leading-none">
                          {letterSongCounts.get(scrubbingInfo.letter) ?? 0}
                        </span>
                      )}
                    </div>
                  )}

                  {ALL_LETTERS.map((letter) => {
                    const hasSongs = availableLettersSet.has(letter);
                    const isActive = (scrubbingInfo?.letter ?? activeLetter) === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        data-letter={letter}
                        onClick={() => hasSongs && scrollToLetter(letter)}
                        disabled={!hasSongs}
                        className={`w-5 sm:w-6 h-[15px] sm:h-[19px] rounded-md text-[9.5px] sm:text-[10.5px] leading-none font-semibold flex items-center justify-center transition-all duration-100 ${
                          isActive
                            ? 'bg-blue-600 text-white font-bold shadow-xs scale-110 z-10'
                            : hasSongs
                              ? 'text-slate-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 cursor-pointer'
                              : 'text-slate-400/45 dark:text-gray-600/45 cursor-default'
                        }`}
                        title={hasSongs ? `${letter} (${letterSongCounts.get(letter) ?? 0})` : `Aucun chant en ${letter}`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Single-Column List of Chants - Une chanson par ligne maximum */}
          <div className="space-y-4 pr-7 sm:pr-10 lg:pr-0 w-full">
            {(sortBy === 'title' || sortBy === 'artist') && !searchQuery.trim() ? (
              alphabeticalGroups.map((group) => (
                <div
                  key={group.letter}
                  id={`section-letter-${group.letter}`}
                  data-letter-section={group.letter}
                  className="scroll-mt-24"
                >
                  {/* Sticky Letter Header */}
                  <div className="sticky top-16 z-20 py-1.5 px-3 bg-[#F4F6F9]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#222224] flex items-center justify-between mb-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAlphabetGridOpen(true)}
                        className="w-7 h-7 rounded-md bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-black text-sm flex items-center justify-center shadow-xs transition-all cursor-pointer"
                        title="Ouvrir la grille A–Z"
                        aria-label={`Lettre ${group.letter} — ouvrir la grille alphabétique`}
                      >
                        {group.letter}
                      </button>
                      {sortBy === 'artist' && (
                        <span className="text-xs text-slate-600 dark:text-gray-400 font-medium">
                          Auteurs commençant par {group.letter}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* List of songs - 1 chanson par ligne */}
                  <div className="grid grid-cols-1 gap-2 w-full">
                    {group.songs.map((song) => renderSongCard(song))}
                  </div>
                </div>
              ))
            ) : (
              /* Non-alphabetical sort - 1 chanson par ligne */
              <div className="grid grid-cols-1 gap-2 w-full">
                {filteredSongs.map((song) => renderSongCard(song))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Gérer les catégories du chant */}
      {(() => {
        const currentSongForCategories = openCategorySongId ? songs.find(s => s.id === openCategorySongId) : null;
        if (!currentSongForCategories) return null;

        return (
          <div 
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={() => {
              setOpenCategorySongId(null);
              setDeletingCatName(null);
            }}
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-100"
            >
              {/* Modal Header */}
              <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                      Catégories du chant
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                      {currentSongForCategories.title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenCategorySongId(null);
                    setDeletingCatName(null);
                  }}
                  className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#222225] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto">
                {/* Add/Create Input Row */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Nouvelle catégorie..."
                    value={quickCatInput}
                    onChange={(e) => setQuickCatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickCreateCategoryForSong(currentSongForCategories.id);
                      }
                    }}
                    className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickCreateCategoryForSong(currentSongForCategories.id)}
                    disabled={!quickCatInput.trim()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Créer</span>
                  </button>
                </div>

                {/* Quick Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filtrer les catégories..."
                    value={quickCatSearch}
                    onChange={(e) => setQuickCatSearch(e.target.value)}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1A1A1D] border border-slate-300 dark:border-[#2A2A2D] rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-800 dark:text-gray-200 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  />
                  {quickCatSearch && (
                    <button
                      type="button"
                      onClick={() => setQuickCatSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-slate-900 dark:hover:text-white p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Category List with Checkbox for this song & Delete Action */}
                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                  {filteredQuickCategories.length === 0 ? (
                    <div className="py-6 text-center text-gray-500 text-xs bg-[#EDF1F5]/40 dark:bg-[#1A1A1D]/40 rounded-lg border border-slate-200 dark:border-[#222224]">
                      {quickCatSearch.trim() ? (
                        <div>
                          <span>Aucune catégorie trouvée</span>
                          <button
                            type="button"
                            onClick={() => handleQuickCreateCategoryForSong(currentSongForCategories.id, quickCatSearch)}
                            className="block mx-auto mt-1.5 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                          >
                            + Créer &quot;{quickCatSearch.trim()}&quot;
                          </button>
                        </div>
                      ) : (
                        'Aucune catégorie disponible'
                      )}
                    </div>
                  ) : (
                    filteredQuickCategories.map((cat) => {
                      const isAssigned = (currentSongForCategories.tags || []).some(
                        t => t.trim().toLowerCase() === cat.name.toLowerCase()
                      );
                      const isDeleting = deletingCatName === cat.name;

                      return (
                        <div
                          key={cat.name}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg border transition-colors ${
                            isAssigned
                              ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500/50 text-blue-700 dark:text-blue-200'
                              : 'bg-slate-50 dark:bg-[#18181B] border-slate-200 dark:border-[#262629] text-slate-700 dark:text-gray-300 hover:border-slate-400 dark:hover:border-[#38383C]'
                          }`}
                        >
                          <div 
                            onClick={() => toggleTagOnSong(currentSongForCategories.id, cat.name)}
                            className="flex items-center gap-2.5 truncate pr-1 cursor-pointer flex-1 min-w-0"
                            title={isAssigned ? "Retirer ce tag du chant" : "Ajouter ce tag au chant"}
                          >
                            <div className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
                              isAssigned 
                                ? 'bg-blue-600 border-blue-500 text-white' 
                                : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                            }`}>
                              {isAssigned && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </div>

                            <span className="truncate text-xs sm:text-sm font-medium">{cat.name}</span>

                            {cat.count > 0 ? (
                              <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-white dark:bg-[#0E0E10] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#222224] shrink-0">
                                {cat.count} {cat.count > 1 ? 'chants' : 'chant'}
                              </span>
                            ) : (
                              <span className="text-[10px] text-gray-500 shrink-0 italic">
                                0 chant
                              </span>
                            )}
                          </div>

                          {/* Delete action with confirmation */}
                          <div className="flex items-center gap-1 shrink-0 ml-1.5">
                            {isDeleting ? (
                              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/70 p-1 rounded-md border border-rose-800/50 animate-in fade-in">
                                <button
                                  type="button"
                                  onClick={() => handleQuickDeleteCategory(cat.name)}
                                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold transition-colors"
                                >
                                  Supprimer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingCatName(null)}
                                  className="px-1.5 py-0.5 rounded bg-[#EDF1F5] dark:bg-[#222] hover:bg-slate-200 dark:hover:bg-[#333] text-slate-700 dark:text-gray-300 text-[10px] transition-colors"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeletingCatName(cat.name)}
                                className="p-1 rounded text-gray-500 hover:text-rose-800 dark:hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/30 transition-colors"
                                title={`Supprimer définitivement la catégorie ${cat.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-3 sm:p-3.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between">
                {hiddenCategories.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleResetDefaultCategories}
                    className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurer par défaut</span>
                  </button>
                ) : (
                  <span className="text-xs text-gray-500">
                    {allCategoriesWithCounts.length} catégories
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenCategorySongId(null);
                    setDeletingCatName(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2E2E32] text-slate-800 dark:text-gray-200 text-xs font-semibold border border-slate-300 dark:border-[#333] transition-colors"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Add / Manage Song in Setlists (Multi-select, Search, Sort & Quick Create) */}
      {addToSetlistSong && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#141416] flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="p-1 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    <ListPlus className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                    Ajouter aux Setlists
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-400">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{addToSetlistSong.title}</span>
                  {addToSetlistSong.artist && (
                    <>
                      <span>•</span>
                      <span className="truncate">{addToSetlistSong.artist}</span>
                    </>
                  )}
                  {addToSetlistSong.key && (
                    <span className="px-1.5 py-0.2 bg-[#EDF1F5] dark:bg-[#222] text-amber-700 dark:text-amber-300 rounded text-[10px] font-bold border border-slate-300 dark:border-[#333]">
                      {addToSetlistSong.key}
                    </span>
                  )}
                </div>
              </div>
              <button 
                onClick={() => setAddToSetlistSong(null)}
                className="p-1 rounded-md text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#222] transition-colors"
                title="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Toolbar: Search, Sort & Quick Create Toggle */}
            <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-[#222224] bg-[#F4F6F9] dark:bg-[#0D0D0E] space-y-3">
              {/* Search Bar & Quick Create Button */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={setlistSearchQuery}
                    onChange={(e) => setSetlistSearchQuery(e.target.value)}
                    placeholder="Rechercher une setlist (nom, date)..."
                    className="w-full bg-slate-50 dark:bg-[#171719] border border-slate-300 dark:border-[#2A2A2D] focus:border-blue-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none transition-colors"
                  />
                  {setlistSearchQuery && (
                    <button
                      onClick={() => setSetlistSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsCreatingNewSetlist(!isCreatingNewSetlist)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap ${
                    isCreatingNewSetlist
                      ? 'bg-blue-600/20 text-blue-600 dark:text-blue-400 border-blue-500/50 shadow-sm'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200/70 dark:hover:bg-[#252528] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444]'
                  }`}
                >
                  <Plus className={`w-3.5 h-3.5 transition-transform ${isCreatingNewSetlist ? 'rotate-45' : ''}`} />
                  <span>Nouvelle</span>
                </button>
              </div>

              {/* Quick Create Inline Panel */}
              {isCreatingNewSetlist && (
                <div className="p-3 bg-slate-50 dark:bg-[#151518] border border-blue-500/30 rounded-lg space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>Créer &amp; Ajouter directement</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewSetlist(false)}
                      className="text-[10px] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      Annuler
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newSetlistName}
                      onChange={(e) => setNewSetlistName(e.target.value)}
                      placeholder="Nom (ex: Culte Dimanche)"
                      className="sm:col-span-2 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] focus:border-blue-500 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickCreateSetlist();
                        }
                      }}
                    />
                    <input
                      type="date"
                      value={newSetlistDate}
                      onChange={(e) => setNewSetlistDate(e.target.value)}
                      className="bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] focus:border-blue-500 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleQuickCreateSetlist}
                      disabled={!newSetlistName.trim()}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded transition-colors shadow-sm"
                    >
                      Créer &amp; Sélectionner
                    </button>
                  </div>
                </div>
              )}

              {/* Sorting Filter Pills */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-gray-400">
                  <ArrowUpDown className="w-3 h-3 text-gray-500" />
                  <span>Trier par :</span>
                </div>
                <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#141416] p-0.5 rounded-lg border border-slate-200 dark:border-[#222]">
                  <button
                    type="button"
                    onClick={() => setSetlistSortBy('recent')}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                      setlistSortBy === 'recent'
                        ? 'bg-[#EDF1F5] dark:bg-[#252528] text-slate-900 dark:text-white shadow-sm font-semibold'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    Récent
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetlistSortBy('name')}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                      setlistSortBy === 'name'
                        ? 'bg-[#EDF1F5] dark:bg-[#252528] text-slate-900 dark:text-white shadow-sm font-semibold'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    A-Z
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetlistSortBy('count')}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                      setlistSortBy === 'count'
                        ? 'bg-[#EDF1F5] dark:bg-[#252528] text-slate-900 dark:text-white shadow-sm font-semibold'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    Nb Chants
                  </button>
                </div>
              </div>
            </div>

            {/* Setlists Multi-select List */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 min-h-[220px] max-h-[380px]">
              {setlists.length === 0 ? (
                <div className="text-center py-8 bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-200 dark:border-[#222224] rounded-xl p-4">
                  <ListPlus className="w-8 h-8 text-slate-500 dark:text-gray-600 mx-auto mb-2" />
                  <p className="text-xs text-slate-700 dark:text-gray-300 font-semibold">Aucune setlist disponible</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Créez votre première setlist pour y inclure ce chant.</p>
                  <button
                    type="button"
                    onClick={() => setIsCreatingNewSetlist(true)}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition-all shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Créer une setlist</span>
                  </button>
                </div>
              ) : filteredAndSortedSetlists.length === 0 ? (
                <div className="text-center py-8 bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-200 dark:border-[#222224] rounded-xl p-4">
                  <p className="text-xs text-slate-600 dark:text-gray-400">
                    Aucune setlist ne correspond à « <strong className="text-slate-900 dark:text-white">{setlistSearchQuery}</strong> »
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewSetlistName(setlistSearchQuery.trim());
                      setIsCreatingNewSetlist(true);
                    }}
                    className="mt-2.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold hover:underline flex items-center justify-center gap-1 mx-auto"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Créer la setlist « {setlistSearchQuery.trim()} »</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-1 pb-1">
                    <span>Sélectionnez les setlists ({filteredAndSortedSetlists.length} disponible{filteredAndSortedSetlists.length > 1 ? 's' : ''})</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const allIds = filteredAndSortedSetlists.map(s => s.id);
                          setSelectedSetlistIds(prev => Array.from(new Set([...prev, ...allIds])));
                        }}
                        className="text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Tout cocher
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => {
                          const visibleIds = new Set(filteredAndSortedSetlists.map(s => s.id));
                          setSelectedSetlistIds(prev => prev.filter(id => !visibleIds.has(id)));
                        }}
                        className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:underline"
                      >
                        Décocher
                      </button>
                    </div>
                  </div>

                  {filteredAndSortedSetlists.map(st => {
                    const isSelected = selectedSetlistIds.includes(st.id);
                    const wasAlreadyIn = st.songIds.includes(addToSetlistSong.id);

                    return (
                      <div
                        key={st.id}
                        onClick={() => handleToggleSetlistSelection(st.id)}
                        className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#EDF1F5] dark:bg-[#181C28] border-blue-500/60 shadow-sm text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-[#0E0E10] border-slate-200 dark:border-[#222224] text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#151518] hover:border-slate-400 dark:hover:border-[#333]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="shrink-0 text-blue-600 dark:text-blue-400">
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 fill-blue-500/20 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className={`text-xs font-bold truncate ${isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-gray-200'}`}>
                                {st.name}
                              </p>
                              {wasAlreadyIn && (
                                <span className="shrink-0 text-[9px] px-1.5 py-0.2 rounded bg-[#EDF1F5] dark:bg-[#1F1F23] text-slate-600 dark:text-gray-400 border border-slate-300 dark:border-[#333]">
                                  Déjà présent
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-gray-400 mt-0.5 flex-wrap">
                              <span className="flex items-center gap-1">
                                <Music className="w-2.5 h-2.5 text-gray-500" />
                                {(() => {
                                  const validCount = st.songIds.filter(id => existingSongIdsSet.has(id)).length;
                                  return <span>{validCount} chant{validCount > 1 ? 's' : ''}</span>;
                                })()}
                              </span>
                              {(() => {
                                const totalSecs = st.songIds.reduce((tot, sId) => {
                                  const targetSong = songs.find(s => s.id === sId);
                                  return tot + parseDurationToSeconds(targetSong?.duration);
                                }, 0);
                                return totalSecs > 0 ? (
                                  <>
                                    <span>•</span>
                                    <span className="flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-mono">
                                      <Clock className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-400" />
                                      <span>{formatSetlistDuration(totalSecs)}</span>
                                    </span>
                                  </>
                                ) : null;
                              })()}
                              {st.date && (
                                <>
                                  <span>•</span>
                                  <span className="flex items-center gap-1">
                                    <Calendar className="w-2.5 h-2.5 text-gray-500" />
                                    <span>{st.date}</span>
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 pl-2">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border transition-colors ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-500'
                              : 'bg-[#EDF1F5] dark:bg-[#1A1A1D] text-gray-500 border-slate-300 dark:border-[#2A2A2D]'
                          }`}>
                            {isSelected ? 'Inclus' : 'Non inclus'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#141416] flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-gray-400">
                <span className="font-bold text-slate-900 dark:text-white">{selectedSetlistIds.length}</span> setlist{selectedSetlistIds.length > 1 ? 's' : ''} sélectionnée{selectedSetlistIds.length > 1 ? 's' : ''}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddToSetlistSong(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#222] transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleSaveSetlistSelection}
                  disabled={isSavingSetlists}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-all shadow-sm active:scale-95"
                >
                  {isSavingSetlists ? (
                    <span>Enregistrement...</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Enregistrer</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Modal: Universal In-App Song Importer & External Search */}
      <SongImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportSong={async (songData) => {
          const newId = await importSong(songData);
          setSearchQuery('');
          setSelectedCategories([]);
          setSelectedAuthors([]);
          setSelectedKeys([]);
          setSelectedLanguages([]);
          return newId;
        }}
        onImportAndEdit={async (songData) => {
          const newId = await importSong(songData);
          const createdSong: Song = {
            ...songData,
            id: newId,
            groupId: currentUser?.currentGroupId || 'default-group',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          setSearchQuery('');
          setSelectedCategories([]);
          setSelectedAuthors([]);
          setSelectedKeys([]);
          setSelectedLanguages([]);
          setSelectedSong(createdSong);
          setEditorReturnTarget(null);
          setActiveTab('editor');
        }}
        initialSource={importSource}
      />

      {/* Modal: Language Versions & Relations */}
      {languageModalSong && (
        <LanguageVersionModal
          song={languageModalSong}
          isOpen={!!languageModalSong}
          onClose={() => setLanguageModalSong(null)}
        />
      )}

      {/* Floating Multi-Select Action Bar - Appears only when at least one song is selected */}
      <AnimatePresence>
        {selectedSongIds.length > 0 && (
          <div className="fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] sm:max-w-fit">
            <motion.div
              {...SHEET_PANEL_MOTION}
              id="floating-selection-toolbar"
              className="bg-slate-50/95 dark:bg-[#161618]/95 backdrop-blur-md border border-slate-300 dark:border-[#333] shadow-2xl rounded-2xl px-2 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-1.5 sm:gap-2.5 text-slate-900 dark:text-white flex-nowrap overflow-x-auto scrollbar-none select-none"
            >
          {/* Badge count */}
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-700 dark:text-blue-300 shrink-0">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse shrink-0" />
            <span className="text-xs font-bold font-mono whitespace-nowrap">
              {selectedSongIds.length}
            </span>
            <span className="hidden sm:inline text-[11px] font-medium text-blue-700 dark:text-blue-200/90 whitespace-nowrap">
              {selectedSongIds.length > 1 ? 'sélectionnés' : 'sélectionné'}
            </span>
          </div>

          <div className="h-5 w-px bg-white/10 shrink-0" />

          {/* Action Buttons - strictly single line (flex-nowrap) */}
          <div className="flex items-center gap-1 sm:gap-1.5 flex-nowrap shrink-0">
            {/* Setlist Button */}
            <button
              type="button"
              id="toolbar-assign-setlist-btn"
              onClick={handleOpenBatchSetlistModal}
              className="h-8 sm:h-8.5 px-2 sm:px-3 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white shadow-sm border border-indigo-500/60 cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0"
              title="Ajouter à une setlist"
              aria-label="Ajouter à une setlist"
            >
              <ListPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Setlist</span>
            </button>

            {/* Category Button */}
            <button
              type="button"
              id="toolbar-assign-category-btn"
              onClick={handleOpenBatchCategoryModal}
              className="h-8 sm:h-8.5 px-2 sm:px-3 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 active:scale-95 text-white shadow-sm border border-blue-500/60 cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0"
              title="Assigner à une catégorie"
              aria-label="Assigner à une catégorie"
            >
              <Tag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Catégorie</span>
            </button>

            {/* Language Button */}
            <button
              type="button"
              id="toolbar-assign-language-btn"
              onClick={handleOpenBatchLanguageModal}
              className="h-8 sm:h-8.5 px-2 sm:px-3 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 active:scale-95 text-white shadow-sm border border-violet-500/60 cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0"
              title="Déterminer la langue des chants sélectionnés"
              aria-label="Déterminer la langue des chants sélectionnés"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Langue</span>
            </button>

            {/* Export Button */}
            <button
              type="button"
              id="toolbar-export-btn"
              onClick={() => setIsMultiExportModalOpen(true)}
              className="h-8 sm:h-8.5 px-2 sm:px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-sm border border-emerald-500/60 cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0"
              title="Exporter les chants sélectionnés"
              aria-label="Exporter les chants sélectionnés"
            >
              <FileDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Exporter</span>
            </button>

            {/* Delete Button */}
            <button
              type="button"
              id="toolbar-delete-btn"
              onClick={() => setIsMultiDeleteModalOpen(true)}
              className="h-8 sm:h-8.5 px-2 sm:px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 active:scale-95 text-white shadow-sm border border-rose-500/60 cursor-pointer transition-all flex items-center justify-center gap-1.5 shrink-0"
              title="Supprimer les chants sélectionnés"
              aria-label="Supprimer les chants sélectionnés"
            >
              <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Supprimer</span>
            </button>
          </div>

          <div className="h-5 w-px bg-white/10 shrink-0" />

          {/* Utility Buttons: Toggle Select All & Close */}
          <div className="flex items-center gap-1 flex-nowrap shrink-0">
            {/* Toggle Select All */}
            <button
              type="button"
              id="toolbar-toggle-all-btn"
              onClick={toggleSelectAll}
              className="h-8 sm:h-8.5 px-2 sm:px-2.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] active:scale-95 text-xs font-semibold text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#3A3A40] transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
              title={selectedSongIds.length === filteredSongs.length && filteredSongs.length > 0 ? "Tout désélectionner" : "Tout sélectionner"}
              aria-label={selectedSongIds.length === filteredSongs.length && filteredSongs.length > 0 ? "Tout désélectionner" : "Tout sélectionner"}
            >
              <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="hidden md:inline">
                {selectedSongIds.length === filteredSongs.length && filteredSongs.length > 0
                  ? 'Tout désélectionner'
                  : 'Tout sélectionner'}
              </span>
            </button>

            {/* Close / Deselect */}
            <button
              type="button"
              id="toolbar-close-selection-btn"
              onClick={() => {
                setIsMultiSelectMode(false);
                setSelectedSongIds([]);
              }}
              className="h-8 sm:h-8.5 w-8 sm:w-8.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] active:scale-95 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#3A3A40] transition-colors cursor-pointer flex items-center justify-center shrink-0"
              title="Désélectionner et fermer"
              aria-label="Désélectionner et fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Grille alphabétique A-Z rapide */}
      <AnimatePresence>
        {isAlphabetGridOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="alphabet-grid-modal-title"
            onClick={() => setIsAlphabetGridOpen(false)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <motion.div
              {...POPOVER_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-[#141416] border border-slate-200 dark:border-[#2A2A2D] rounded-2xl shadow-2xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h3
                    id="alphabet-grid-modal-title"
                    className="text-sm font-bold text-slate-900 dark:text-white tracking-tight"
                  >
                    Index alphabétique
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400 tabular-nums mt-0.5">
                    {filteredSongs.length} chants · {alphabeticalGroups.length} lettres actives
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAlphabetGridOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#222226] flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Fermer l'index alphabétique"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-7 gap-1.5">
                {ALL_LETTERS.map((letter) => {
                  const count = letterSongCounts.get(letter) ?? 0;
                  const hasSongs = count > 0;
                  const isActive = activeLetter === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={!hasSongs}
                      onClick={() => {
                        if (!hasSongs) return;
                        setIsAlphabetGridOpen(false);
                        scrollToLetter(letter, 'smooth');
                      }}
                      className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center transition-all duration-150 ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-500/30 cursor-pointer'
                          : hasSongs
                            ? 'bg-slate-100 dark:bg-[#1E1E22] text-slate-900 dark:text-white hover:bg-blue-600 hover:text-white cursor-pointer active:scale-95'
                            : 'text-slate-400/40 dark:text-gray-600/40 cursor-not-allowed'
                      }`}
                      title={hasSongs ? `${letter} : ${count} chant${count > 1 ? 's' : ''}` : `Aucun chant en ${letter}`}
                    >
                      <span className="text-sm font-bold leading-none">{letter}</span>
                      {hasSongs && (
                        <span className={`text-[9px] font-mono tabular-nums mt-1 leading-none ${
                          isActive ? 'text-blue-100' : 'opacity-60'
                        }`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Assigner à une catégorie (Multi-sélection) */}
      {isAssignCategoryModalOpen && (
        <div
          id="batch-assign-category-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-assign-category-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isSavingBatchCategories) {
              setIsAssignCategoryModalOpen(false);
              setMultiCategoryInput('');
              setMultiCategorySearch('');
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-100"
          >
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="batch-assign-category-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    Catégories • {selectedSongIds.length} chant{selectedSongIds.length > 1 ? 's' : ''}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {selectedSongIds.length === 1
                      ? songs.find(s => s.id === selectedSongIds[0])?.title || 'Chant sélectionné'
                      : `${selectedSongIds.length} chants à catégoriser`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="batch-category-close-btn"
                disabled={isSavingBatchCategories}
                onClick={() => {
                  setIsAssignCategoryModalOpen(false);
                  setMultiCategoryInput('');
                  setMultiCategorySearch('');
                }}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto flex-1">
              {/* Quick create category form */}
              <div className="bg-slate-50 dark:bg-[#19191C] border border-slate-200 dark:border-[#262629] p-2.5 rounded-lg">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300 mb-1.5 uppercase tracking-wider">
                  Nouvelle catégorie
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    id="batch-category-new-input"
                    value={multiCategoryInput}
                    onChange={(e) => setMultiCategoryInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickCreateBatchCategory();
                      }
                    }}
                    placeholder="Nom de la nouvelle catégorie..."
                    className="flex-1 bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#333] focus:border-blue-500 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    id="batch-category-create-btn"
                    disabled={!multiCategoryInput.trim() || isSavingBatchCategories}
                    onClick={() => handleQuickCreateBatchCategory()}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold transition-all cursor-pointer shrink-0 flex items-center gap-1 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Créer</span>
                  </button>
                </div>
              </div>

              {/* Search & Actions Bar */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="batch-category-search-input"
                      value={multiCategorySearch}
                      onChange={(e) => setMultiCategorySearch(e.target.value)}
                      placeholder="Filtrer les catégories..."
                      className="w-full bg-slate-50 dark:bg-[#18181A] border border-slate-300 dark:border-[#2E2E32] focus:border-blue-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                    />
                    {multiCategorySearch && (
                      <button
                        type="button"
                        onClick={() => setMultiCategorySearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      id="batch-category-select-all-btn"
                      onClick={() => {
                        const namesToAdd = filteredMultiCategories.map(c => c.name);
                        setSelectedBatchCategories(prev => Array.from(new Set([...prev, ...namesToAdd])));
                      }}
                      className="px-2 py-1 rounded text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] transition-colors"
                    >
                      Tout cocher
                    </button>
                    <button
                      type="button"
                      id="batch-category-deselect-all-btn"
                      onClick={() => {
                        const namesToRemove = new Set(filteredMultiCategories.map(c => c.name.toLowerCase()));
                        setSelectedBatchCategories(prev => prev.filter(c => !namesToRemove.has(c.toLowerCase())));
                      }}
                      className="px-2 py-1 rounded text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] transition-colors"
                    >
                      Décocher
                    </button>
                  </div>
                </div>

                {/* Selected count info */}
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-0.5">
                  <span>
                    {selectedBatchCategories.length} catégorie{selectedBatchCategories.length > 1 ? 's' : ''} cochée{selectedBatchCategories.length > 1 ? 's' : ''}
                  </span>
                  <span>{filteredMultiCategories.length} disponible{filteredMultiCategories.length > 1 ? 's' : ''}</span>
                </div>
              </div>

              {/* Categories list with checkboxes */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {filteredMultiCategories.length === 0 ? (
                  <div className="text-center py-6 text-gray-500 text-xs">
                    Aucune catégorie trouvée
                  </div>
                ) : (
                  filteredMultiCategories.map((cat) => {
                    const isChecked = selectedBatchCategories.some(c => c.toLowerCase() === cat.name.toLowerCase());
                    const inSelectedCount = selectedSongIds.filter(id => {
                      const s = songs.find(x => x.id === id);
                      return (s?.tags || []).some(t => t.toLowerCase() === cat.name.toLowerCase());
                    }).length;

                    return (
                      <div
                        key={cat.name}
                        id={`batch-category-item-${cat.name.toLowerCase().replace(/\s+/g, '-')}`}
                        onClick={() => toggleBatchCategory(cat.name)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none ${
                          isChecked
                            ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500/50 text-blue-100 shadow-sm'
                            : 'bg-slate-50 dark:bg-[#18181A] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border-slate-200 dark:border-[#26262A] text-slate-700 dark:text-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Checkbox */}
                          <div
                            className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-all ${
                              isChecked
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'border-slate-300 dark:border-[#444] bg-slate-50 dark:bg-[#161618]'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <Tag className={`w-3.5 h-3.5 shrink-0 ${isChecked ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500'}`} />
                          <span className={`text-xs font-medium truncate ${isChecked ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-gray-200'}`}>
                            {cat.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {selectedSongIds.length > 1 && inSelectedCount > 0 && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                inSelectedCount === selectedSongIds.length
                                  ? 'bg-blue-50 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-700/50'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-800/40'
                              }`}
                            >
                              {inSelectedCount === selectedSongIds.length ? 'Sur tous' : `${inSelectedCount}/${selectedSongIds.length}`}
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-slate-600 dark:text-gray-400 bg-[#EDF1F5] dark:bg-[#222226] px-1.5 py-0.5 rounded border border-slate-300 dark:border-[#2D2D32]">
                            {cat.count}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-3.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 dark:text-gray-400 truncate hidden xs:inline">
                {selectedBatchCategories.length} sélectionnée{selectedBatchCategories.length > 1 ? 's' : ''}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  id="batch-category-cancel-btn"
                  disabled={isSavingBatchCategories}
                  onClick={() => {
                    setIsAssignCategoryModalOpen(false);
                    setMultiCategoryInput('');
                    setMultiCategorySearch('');
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  id="batch-category-save-btn"
                  disabled={isSavingBatchCategories}
                  onClick={handleSaveBatchCategories}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow-sm border border-blue-500 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingBatchCategories ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Enregistrer</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Déterminer la langue (Multi-sélection) */}
      {isAssignLanguageModalOpen && (
        <div
          id="batch-assign-language-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-assign-language-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isSavingBatchLanguages) {
              setIsAssignLanguageModalOpen(false);
              setCustomBatchLanguageInput('');
              setBatchLanguageSearch('');
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-100"
          >
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="batch-assign-language-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    Langue • {selectedSongIds.length} chant{selectedSongIds.length > 1 ? 's' : ''}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {selectedSongIds.length === 1
                      ? songs.find(s => s.id === selectedSongIds[0])?.title || 'Chant sélectionné'
                      : `Attribuer une langue aux ${selectedSongIds.length} chants sélectionnés`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="batch-language-close-btn"
                disabled={isSavingBatchLanguages}
                onClick={() => {
                  setIsAssignLanguageModalOpen(false);
                  setCustomBatchLanguageInput('');
                  setBatchLanguageSearch('');
                }}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto flex-1">
              {/* Quick Custom Language Input */}
              <div className="bg-slate-50 dark:bg-[#19191C] border border-slate-200 dark:border-[#262629] p-2.5 rounded-lg">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300 mb-1.5 uppercase tracking-wider">
                  Autre langue personnalisée
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    id="batch-language-custom-input"
                    value={customBatchLanguageInput}
                    onChange={(e) => {
                      setCustomBatchLanguageInput(e.target.value);
                      if (e.target.value.trim()) {
                        setSelectedBatchLanguage('');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (customBatchLanguageInput.trim()) {
                          handleSaveBatchLanguage(customBatchLanguageInput.trim());
                        }
                      }
                    }}
                    placeholder="Exemple : Malgache, Latin, Néerlandais..."
                    className="flex-1 bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#333] focus:border-violet-500 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    id="batch-language-apply-custom-btn"
                    disabled={!customBatchLanguageInput.trim() || isSavingBatchLanguages}
                    onClick={() => handleSaveBatchLanguage(customBatchLanguageInput.trim())}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold transition-all cursor-pointer shrink-0 flex items-center gap-1 shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Appliquer</span>
                  </button>
                </div>
              </div>

              {/* Search Filter */}
              <div className="space-y-2 pt-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    id="batch-language-search-input"
                    value={batchLanguageSearch}
                    onChange={(e) => setBatchLanguageSearch(e.target.value)}
                    placeholder="Filtrer les langues..."
                    className="w-full bg-slate-50 dark:bg-[#18181A] border border-slate-300 dark:border-[#2E2E32] focus:border-violet-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                  />
                  {batchLanguageSearch && (
                    <button
                      type="button"
                      onClick={() => setBatchLanguageSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-0.5">
                  <span>Sélectionnez une langue à attribuer</span>
                  <span>{filteredBatchLanguages.length} disponibles</span>
                </div>
              </div>

              {/* Language Options List */}
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {/* Option to Auto-Detect Language automatically */}
                <div
                  id="batch-lang-item-autodetect"
                  onClick={() => {
                    setSelectedBatchLanguage('__AUTO_DETECT__');
                    setCustomBatchLanguageInput('');
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none mb-1.5 ${
                    selectedBatchLanguage === '__AUTO_DETECT__' && !customBatchLanguageInput.trim()
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/50 text-emerald-100 shadow-sm'
                      : 'bg-slate-50 dark:bg-[#18181A] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border-slate-200 dark:border-[#26262A] text-slate-700 dark:text-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-all ${
                        selectedBatchLanguage === '__AUTO_DETECT__' && !customBatchLanguageInput.trim()
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-slate-300 dark:border-[#444] bg-slate-50 dark:bg-[#161618]'
                      }`}
                    >
                      {selectedBatchLanguage === '__AUTO_DETECT__' && !customBatchLanguageInput.trim() && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="flex flex-col text-left">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Deviner automatiquement la langue
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-gray-400">
                        Analyse individuelle du titre et des paroles pour chaque chant
                      </span>
                    </div>
                  </div>
                </div>

                {filteredBatchLanguages.length === 0 ? (
                  <div className="text-center py-6 text-gray-500 text-xs">
                    Aucune langue correspondante
                  </div>
                ) : (
                  filteredBatchLanguages.map((langItem) => {
                    const isSelected = !customBatchLanguageInput.trim() && selectedBatchLanguage.toLowerCase() === langItem.name.toLowerCase();
                    const inSelectedCount = selectedSongIds.filter(id => {
                      const s = songs.find(x => x.id === id);
                      return (s?.language || '').trim().toLowerCase() === langItem.name.toLowerCase();
                    }).length;

                    return (
                      <div
                        key={langItem.name}
                        id={`batch-lang-item-${langItem.code.toLowerCase()}`}
                        onClick={() => {
                          setSelectedBatchLanguage(langItem.name);
                          setCustomBatchLanguageInput('');
                        }}
                        className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none ${
                          isSelected
                            ? 'bg-violet-50 dark:bg-violet-950/30 border-violet-500/50 text-violet-100 shadow-sm'
                            : 'bg-slate-50 dark:bg-[#18181A] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border-slate-200 dark:border-[#26262A] text-slate-700 dark:text-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Radio circle indicator */}
                          <div
                            className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-all ${
                              isSelected
                                ? 'border-violet-500 bg-violet-600 text-white'
                                : 'border-slate-300 dark:border-[#444] bg-slate-50 dark:bg-[#161618]'
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>

                          {/* Language Code Badge */}
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${langItem.badgeClass}`}>
                            {langItem.code}
                          </span>

                          <span className={`text-xs font-medium truncate ${isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-gray-200'}`}>
                            {langItem.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {inSelectedCount > 0 && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                inSelectedCount === selectedSongIds.length
                                  ? 'bg-violet-50 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 border border-violet-700/50'
                                  : 'bg-[#EDF1F5] dark:bg-[#222226] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#333]'
                              }`}
                            >
                              {inSelectedCount === selectedSongIds.length
                                ? 'Sur tous'
                                : `${inSelectedCount} sur ${selectedSongIds.length}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Option to clear language */}
                <div
                  id="batch-lang-item-clear"
                  onClick={() => {
                    setSelectedBatchLanguage('__NONE__');
                    setCustomBatchLanguageInput('');
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none mt-2 ${
                    selectedBatchLanguage === '__NONE__' && !customBatchLanguageInput.trim()
                      ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-500/40 text-rose-700 dark:text-rose-200 shadow-sm'
                      : 'bg-slate-50 dark:bg-[#18181A] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border-slate-200 dark:border-[#26262A] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-all ${
                        selectedBatchLanguage === '__NONE__' && !customBatchLanguageInput.trim()
                          ? 'border-rose-500 bg-rose-600 text-white'
                          : 'border-slate-300 dark:border-[#444] bg-slate-50 dark:bg-[#161618]'
                      }`}
                    >
                      {selectedBatchLanguage === '__NONE__' && !customBatchLanguageInput.trim() && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <span className="text-xs font-medium">
                      Sans langue • Effacer la langue assignée
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-3.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 dark:text-gray-400 truncate hidden xs:inline">
                {customBatchLanguageInput.trim()
                  ? `Langue : ${customBatchLanguageInput.trim()}`
                  : selectedBatchLanguage === '__AUTO_DETECT__'
                  ? 'Deviner selon titre & paroles'
                  : selectedBatchLanguage === '__NONE__'
                  ? 'Effacement de la langue'
                  : selectedBatchLanguage
                  ? `Langue : ${selectedBatchLanguage}`
                  : 'Aucune langue choisie'}
              </span>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  id="batch-language-cancel-btn"
                  disabled={isSavingBatchLanguages}
                  onClick={() => {
                    setIsAssignLanguageModalOpen(false);
                    setCustomBatchLanguageInput('');
                    setBatchLanguageSearch('');
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  id="batch-language-save-btn"
                  disabled={
                    isSavingBatchLanguages ||
                    (!selectedBatchLanguage && !customBatchLanguageInput.trim())
                  }
                  onClick={() => {
                    if (customBatchLanguageInput.trim()) {
                      handleSaveBatchLanguage(customBatchLanguageInput.trim());
                    } else if (selectedBatchLanguage === '__AUTO_DETECT__') {
                      handleSaveBatchLanguage('__AUTO_DETECT__');
                    } else if (selectedBatchLanguage === '__NONE__') {
                      handleSaveBatchLanguage('');
                    } else {
                      handleSaveBatchLanguage();
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white shadow-sm border border-violet-500 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingBatchLanguages ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Appliquer</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {isAssignSetlistModalOpen && (
        <div
          id="batch-assign-setlist-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-assign-setlist-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isSavingBatchSetlists) {
              setIsAssignSetlistModalOpen(false);
              setMultiSetlistNameInput('');
              setMultiSetlistSearch('');
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-100"
          >
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shrink-0">
                  <ListPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="batch-assign-setlist-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    Ajouter aux Setlists
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {selectedSongIds.length === 1
                      ? songs.find(s => s.id === selectedSongIds[0])?.title || 'Chant sélectionné'
                      : `${selectedSongIds.length} chants sélectionnés`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="batch-setlist-close-btn"
                disabled={isSavingBatchSetlists}
                onClick={() => {
                  setIsAssignSetlistModalOpen(false);
                  setMultiSetlistNameInput('');
                  setMultiSetlistSearch('');
                }}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto flex-1">
              {/* Search & New Setlist Row */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    id="batch-setlist-search-input"
                    value={multiSetlistSearch}
                    onChange={(e) => setMultiSetlistSearch(e.target.value)}
                    placeholder="Rechercher une setlist par nom ou date..."
                    className="w-full bg-slate-50 dark:bg-[#18181A] border border-slate-300 dark:border-[#2E2E32] focus:border-indigo-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                  />
                  {multiSetlistSearch && (
                    <button
                      type="button"
                      onClick={() => setMultiSetlistSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  id="batch-setlist-toggle-new-btn"
                  onClick={() => setIsBatchCreatingSetlist(!isBatchCreatingSetlist)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 border ${
                    isBatchCreatingSetlist
                      ? 'bg-indigo-700 border-indigo-500 text-white'
                      : 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border-indigo-500/40'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouvelle</span>
                </button>
              </div>

              {/* Inline Quick Create Setlist */}
              {isBatchCreatingSetlist && (
                <div className="p-3 rounded-lg bg-[#EDF1F5] dark:bg-[#19191D] border border-indigo-500/30 space-y-2.5 animate-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-200">Créer une nouvelle setlist</span>
                    <button
                      type="button"
                      onClick={() => setIsBatchCreatingSetlist(false)}
                      className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white text-xs"
                    >
                      Fermer
                    </button>
                  </div>
                  <input
                    type="text"
                    id="batch-setlist-new-name-input"
                    value={multiSetlistNameInput}
                    onChange={(e) => setMultiSetlistNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickCreateBatchSetlist();
                      }
                    }}
                    placeholder="Nom (ex: Culte Dimanche, Répétition...)"
                    className="w-full bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#333] focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none transition-all"
                    autoFocus
                  />
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="date"
                        id="batch-setlist-new-date-input"
                        value={multiSetlistDateInput}
                        onChange={(e) => setMultiSetlistDateInput(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#333] focus:border-indigo-500 rounded-lg pl-8 pr-2 py-1.5 text-xs text-slate-900 dark:text-white outline-none transition-all"
                      />
                    </div>
                    <button
                      type="button"
                      id="batch-setlist-create-save-btn"
                      disabled={!multiSetlistNameInput.trim()}
                      onClick={handleQuickCreateBatchSetlist}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition-all cursor-pointer shrink-0 flex items-center gap-1 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Créer & Cocher</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Sort Tabs & Select All / Deselect All */}
              <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                {/* Sort tabs */}
                <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#18181A] p-0.5 rounded-lg border border-slate-300 dark:border-[#2E2E32]">
                  <span className="text-[10px] text-gray-500 px-1.5 flex items-center gap-0.5">
                    <ArrowUpDown className="w-2.5 h-2.5" /> Tri :
                  </span>
                  <button
                    type="button"
                    id="batch-setlist-sort-recent"
                    onClick={() => setBatchSetlistSortBy('recent')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      batchSetlistSortBy === 'recent'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    Récent
                  </button>
                  <button
                    type="button"
                    id="batch-setlist-sort-name"
                    onClick={() => setBatchSetlistSortBy('name')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      batchSetlistSortBy === 'name'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    A-Z
                  </button>
                  <button
                    type="button"
                    id="batch-setlist-sort-count"
                    onClick={() => setBatchSetlistSortBy('count')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      batchSetlistSortBy === 'count'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    Nb Chants
                  </button>
                </div>

                {/* Select / Deselect All */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    id="batch-setlist-select-all-btn"
                    onClick={() => {
                      const idsToAdd = filteredAndSortedMultiSetlists.map(s => s.id);
                      setSelectedBatchSetlistIds(prev => Array.from(new Set([...prev, ...idsToAdd])));
                    }}
                    className="px-2 py-1 rounded text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Tout cocher
                  </button>
                  <button
                    type="button"
                    id="batch-setlist-deselect-all-btn"
                    onClick={() => {
                      const idsToRemove = new Set(filteredAndSortedMultiSetlists.map(s => s.id));
                      setSelectedBatchSetlistIds(prev => prev.filter(id => !idsToRemove.has(id)));
                    }}
                    className="px-2 py-1 rounded text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] transition-colors"
                  >
                    Décocher
                  </button>
                </div>
              </div>

              {/* Setlists count info */}
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-0.5">
                <span>
                  {selectedBatchSetlistIds.length} setlist{selectedBatchSetlistIds.length > 1 ? 's' : ''} cochée{selectedBatchSetlistIds.length > 1 ? 's' : ''}
                </span>
                <span>{filteredAndSortedMultiSetlists.length} disponible{filteredAndSortedMultiSetlists.length > 1 ? 's' : ''}</span>
              </div>

              {/* Scrollable Setlist list with checkboxes */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {filteredAndSortedMultiSetlists.length === 0 ? (
                  <div className="text-center py-6 text-gray-500 text-xs">
                    Aucune setlist trouvée
                  </div>
                ) : (
                  filteredAndSortedMultiSetlists.map((st) => {
                    const isChecked = selectedBatchSetlistIds.includes(st.id);
                    const inCount = selectedSongIds.filter(id => st.songIds.includes(id)).length;
                    const isSingleSong = selectedSongIds.length === 1;

                    return (
                      <div
                        key={st.id}
                        id={`batch-setlist-item-${st.id}`}
                        onClick={() => toggleBatchSetlistSelection(st.id)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none ${
                          isChecked
                            ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-500/50 text-indigo-100 shadow-sm'
                            : 'bg-slate-50 dark:bg-[#18181A] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border-slate-200 dark:border-[#26262A] text-slate-700 dark:text-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Checkbox */}
                          <div className="shrink-0">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 fill-indigo-500/20 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-medium truncate ${isChecked ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-gray-200'}`}>
                                {st.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-gray-400 mt-0.5">
                              <span className="flex items-center gap-1">
                                <Music className="w-2.5 h-2.5 text-gray-500" />
                                {(() => {
                                  const validCount = (st.songIds || []).filter(id => existingSongIdsSet.has(id)).length;
                                  return <span>{validCount} chant{validCount > 1 ? 's' : ''}</span>;
                                })()}
                              </span>
                              {(() => {
                                const totalSecs = (st.songIds || []).reduce((tot, sId) => {
                                  const targetSong = songs.find(s => s.id === sId);
                                  return tot + parseDurationToSeconds(targetSong?.duration);
                                }, 0);
                                return totalSecs > 0 ? (
                                  <>
                                    <span>•</span>
                                    <span className="flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-mono">
                                      <Clock className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-400" />
                                      <span>{formatSetlistDuration(totalSecs)}</span>
                                    </span>
                                  </>
                                ) : null;
                              })()}
                              {st.date && (
                                <>
                                  <span>•</span>
                                  <span>{st.date}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Status badge */}
                          {isSingleSong ? (
                            st.songIds.includes(selectedSongIds[0]) ? (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#EDF1F5] dark:bg-[#202024] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#333]">
                                Déjà présent
                              </span>
                            ) : null
                          ) : inCount === selectedSongIds.length ? (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-800/60">
                              Tous présents
                            </span>
                          ) : inCount > 0 ? (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-800/50">
                              {inCount}/{selectedSongIds.length} présents
                            </span>
                          ) : null}

                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                              isChecked
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-700/50 text-indigo-700 dark:text-indigo-300'
                                : 'bg-[#EDF1F5] dark:bg-[#1D1D20] border-slate-300 dark:border-[#2A2A2E] text-gray-500'
                            }`}
                          >
                            {isChecked ? 'Inclus' : 'Non inclus'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-3.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 dark:text-gray-400 truncate hidden xs:inline">
                {selectedBatchSetlistIds.length} sélectionnée{selectedBatchSetlistIds.length > 1 ? 's' : ''}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  id="batch-setlist-cancel-btn"
                  disabled={isSavingBatchSetlists}
                  onClick={() => {
                    setIsAssignSetlistModalOpen(false);
                    setMultiSetlistNameInput('');
                    setMultiSetlistSearch('');
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  id="batch-setlist-save-btn"
                  disabled={isSavingBatchSetlists}
                  onClick={handleSaveBatchSetlists}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-sm border border-indigo-500 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingBatchSetlists ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Enregistrer</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmation de suppression multiple */}
      {isMultiDeleteModalOpen && (
        <div
          id="bulk-delete-confirmation-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-delete-dialog-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isDeletingMultiple) setIsMultiDeleteModalOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !isDeletingMultiple) {
              setIsMultiDeleteModalOpen(false);
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#3A2226] rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-100"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#2A1C1E] bg-slate-50 dark:bg-[#1A1214] flex items-center gap-3">
              <div className="p-2 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="bulk-delete-dialog-title" className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                  Supprimer les chants sélectionnés
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-300/80 font-medium">
                  Attention : cette action est irréversible
                </p>
              </div>
            </div>

            {/* Body content */}
            <div className="p-4 space-y-3.5 text-sm text-slate-700 dark:text-gray-300">
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/25 border border-rose-900/40 text-xs text-rose-700 dark:text-rose-200/90 leading-relaxed">
                Êtes-vous sûr de vouloir supprimer définitivement <strong className="text-slate-900 dark:text-white font-bold">{selectedSongIds.length} chant{selectedSongIds.length > 1 ? 's' : ''}</strong> ? Ils seront retirés de votre bibliothèque et de toutes les setlists.
              </div>

              {/* List of songs being deleted */}
              <div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Chants concernés</span>
                  <span className="text-slate-600 dark:text-gray-400 font-mono text-[11px]">{selectedSongIds.length} sélectionné{selectedSongIds.length > 1 ? 's' : ''}</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 bg-[#EDF1F5] dark:bg-[#1A1A1D] border border-slate-300 dark:border-[#28282B] rounded-lg p-2.5 divide-y divide-slate-200 dark:divide-[#242428]">
                  {selectedSongIds.map(id => {
                    const s = songs.find(item => item.id === id);
                    if (!s) return null;
                    return (
                      <div key={id} className="text-xs text-slate-700 dark:text-gray-300 flex items-center justify-between py-1.5 first:pt-0 last:pb-0">
                        <span className="font-medium text-slate-900 dark:text-white truncate max-w-[240px]">{s.title}</span>
                        {s.artist && <span className="text-slate-600 dark:text-gray-400 text-[11px] truncate max-w-[130px]">{s.artist}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer with confirmation actions */}
            <div className="p-3.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-end gap-2.5">
              <button
                type="button"
                id="cancel-bulk-delete-btn"
                disabled={isDeletingMultiple}
                onClick={() => setIsMultiDeleteModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                id="confirm-bulk-delete-btn"
                disabled={isDeletingMultiple}
                onClick={handleBatchDelete}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-sm border border-rose-500 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95"
              >
                {isDeletingMultiple ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Suppression en cours...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer définitivement</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Exporter les chansons sélectionnées */}
      {isMultiExportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isExportingPdf) setIsMultiExportModalOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-100"
          >
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                  <FileDown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                    Exporter la sélection
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400">
                    {selectedSongIds.length} chant{selectedSongIds.length > 1 ? 's' : ''} sélectionné{selectedSongIds.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMultiExportModalOpen(false)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-700 dark:text-gray-300">
                Choisissez le format d'export souhaité pour vos chants sélectionnés :
              </p>

              {/* Export Option 1: PDF */}
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportSelectedPdf}
                className="w-full p-3 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A1D] hover:bg-slate-200/70 dark:hover:bg-[#222226] border border-slate-300 dark:border-[#2D2D32] hover:border-emerald-500/50 transition-all text-left flex items-start gap-3 cursor-pointer group disabled:opacity-50"
              >
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500 group-hover:text-white transition-all shrink-0">
                  {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Livret PDF imprimable</span>
                    <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-800/60 px-1.5 py-0.2 rounded">Recommandé</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5 leading-relaxed">
                    Mise en page A4 élégante avec accords transposés, structure et grille soignée.
                  </p>
                </div>
              </button>

              {/* Export Option 2: ChordPro / TXT */}
              <button
                type="button"
                onClick={handleExportSelectedChordPro}
                className="w-full p-3 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A1D] hover:bg-slate-200/70 dark:hover:bg-[#222226] border border-slate-300 dark:border-[#2D2D32] hover:border-blue-500/50 transition-all text-left flex items-start gap-3 cursor-pointer group"
              >
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-all shrink-0">
                  <FileCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Format ChordPro texte brut
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5 leading-relaxed">
                    Fichier .txt standard avec métadonnées et balises ChordPro, compatible avec d'autres applications.
                  </p>
                </div>
              </button>

              {/* Export Option 3: JSON */}
              <button
                type="button"
                onClick={handleExportSelectedJson}
                className="w-full p-3 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A1D] hover:bg-slate-200/70 dark:hover:bg-[#222226] border border-slate-300 dark:border-[#2D2D32] hover:border-amber-500/50 transition-all text-left flex items-start gap-3 cursor-pointer group"
              >
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-white transition-all shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Sauvegarde JSON structurée
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5 leading-relaxed">
                    Données complètes pour sauvegarde ou réimportation directe dans SongBook.
                  </p>
                </div>
              </button>
            </div>

            <div className="p-3 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex justify-end">
              <button
                type="button"
                onClick={() => setIsMultiExportModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#252528] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification for Export */}
      {exportNotification && (
        <div className="fixed top-6 left-6 z-50 bg-slate-50 dark:bg-[#18181B] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333] shadow-2xl rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs font-medium animate-in fade-in slide-in-from-top-3 duration-200">
          <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{exportNotification}</span>
        </div>
      )}

      {/* Single Song PDF Export & Share Modal */}
      {songToExportPdf && (
        <SetlistPdfModal
          setlist={{
            id: `single-song-${songToExportPdf.id}`,
            groupId: songToExportPdf.groupId,
            name: songToExportPdf.title,
            date: new Date().toISOString().split('T')[0],
            songIds: [songToExportPdf.id],
            targetDuration: 5
          }}
          songs={[songToExportPdf]}
          mode="song"
          onClose={() => setSongToExportPdf(null)}
        />
      )}

      {/* Modal d'édition des liens Audio et YouTube externes */}
      {audioLinkSong && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="w-full max-w-lg bg-slate-50 dark:bg-[#141417] border border-slate-300 dark:border-[#2A2A32] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#222228] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Play className="w-5 h-5 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    Liens Audio & Vidéo
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {audioLinkSong.title} {audioLinkSong.artist ? `• ${audioLinkSong.artist}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAudioLinkSong(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202026] transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-4 text-xs">
              <p className="text-slate-600 dark:text-gray-400 text-xs leading-relaxed">
                Configurez une vidéo YouTube ou une piste audio externe pour ce chant. Un bouton de lecture (Play) apparaîtra automatiquement dans le lecteur de partition.
              </p>

              {/* Champ Lien YouTube */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-red-500 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                    </svg>
                    <span>Lien vidéo YouTube</span>
                  </label>
                  {audioLinkYoutubeInput.trim() && (
                    <a
                      href={audioLinkYoutubeInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 flex items-center gap-1 text-[11px] font-medium hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://www.youtube.com/watch?v=... ou https://youtu.be/..."
                  value={audioLinkYoutubeInput}
                  onChange={(e) => setAudioLinkYoutubeInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-red-500 rounded-lg px-3 text-xs text-red-700 dark:text-red-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>

              {/* Champ Lien Spotify */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>
                    </svg>
                    <span>Lien Spotify (morceau, album)</span>
                  </label>
                  {audioLinkSpotifyInput.trim() && (
                    <a
                      href={audioLinkSpotifyInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1 text-[11px] font-medium hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://open.spotify.com/track/..."
                  value={audioLinkSpotifyInput}
                  onChange={(e) => setAudioLinkSpotifyInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-emerald-500 rounded-lg px-3 text-xs text-emerald-700 dark:text-emerald-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>

              {/* Champ Lien Audio externe */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Lien Audio direct (MP3 / flux)</span>
                  </label>
                  {audioLinkAudioInput.trim() && (
                    <a
                      href={audioLinkAudioInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1 text-[11px] font-medium hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://domaine.com/enregistrement.mp3 ou lien streaming..."
                  value={audioLinkAudioInput}
                  onChange={(e) => setAudioLinkAudioInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-emerald-500 rounded-lg px-3 text-xs text-emerald-700 dark:text-emerald-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-3.5 border-t border-slate-200 dark:border-[#222228] bg-white dark:bg-[#101013] flex items-center justify-between">
              {(audioLinkSong.youtubeUrl || audioLinkSong.spotifyUrl || audioLinkSong.audioUrl) ? (
                <button
                  type="button"
                  onClick={handleClearAudioLinks}
                  disabled={isSavingAudioLink}
                  className="text-xs text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 hover:underline flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer les liens</span>
                </button>
              ) : <div />}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAudioLinkSong(null)}
                  disabled={isSavingAudioLink}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202026] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleSaveAudioLinks}
                  disabled={isSavingAudioLink}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-blue-600/20"
                >
                  {isSavingAudioLink ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Enregistrer</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Petit Pop-up de sélection et configuration rapide YouTube / Spotify */}
      {quickMediaSong && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setQuickMediaSong(null)}
        >
          <div 
            className="w-full max-w-sm sm:max-w-md bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-[#24242C] bg-[#EDF1F5] dark:bg-[#1A1A20] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    Lecteur & Liens Multimédias
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {quickMediaSong.title} {quickMediaSong.artist ? `• ${quickMediaSong.artist}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickMediaSong(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#262630] transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Contenu : Design identique à la capture d'écran */}
            <div className="p-4 space-y-3.5">
              {/* En-tête : ÉCOUTER LE CHANT + LECTEURS */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-gray-200 tracking-wider uppercase">
                  <Play className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 fill-blue-400/20" />
                  <span>Écouter le chant</span>
                </div>
                <span className="text-[10px] text-slate-600 dark:text-gray-400 font-medium bg-[#EDF1F5] dark:bg-[#1F1F27] px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-[#2D2D38] tracking-wider">
                  Lecteurs
                </span>
              </div>

              {/* Cartes 2 colonnes YouTube & Spotify (Design identique) */}
              <div className="grid grid-cols-2 gap-2.5">
                {/* Carte YouTube */}
                <button
                  type="button"
                  onClick={() => {
                    if (quickMediaSong.youtubeUrl) {
                      handleLaunchPlayer('youtube');
                    } else {
                      setActiveQuickEditSource(activeQuickEditSource === 'youtube' ? null : 'youtube');
                    }
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl bg-gradient-to-br from-red-50 dark:from-red-600/25 via-red-50 dark:via-red-900/15 to-white dark:to-[#16161C] hover:from-red-100 dark:hover:from-red-600/35 hover:via-red-100 dark:hover:via-red-900/25 border border-red-500/40 hover:border-red-400 text-slate-900 dark:text-white font-bold text-xs transition-all cursor-pointer group shadow-md shadow-red-950/30 hover:shadow-red-950/50 active:scale-98 text-left"
                  title={quickMediaSong.youtubeUrl ? "Lancer le lecteur YouTube" : "Ajouter un lien YouTube"}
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
                    <div className="text-[10px] text-red-700 dark:text-red-300/80 font-medium truncate flex items-center gap-1">
                      {quickMediaSong.youtubeUrl ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                          <span>Lecteur prêt</span>
                        </>
                      ) : (
                        <span>+ Lier la vidéo</span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Carte Spotify */}
                <button
                  type="button"
                  onClick={() => {
                    if (quickMediaSong.spotifyUrl) {
                      handleLaunchPlayer('spotify');
                    } else {
                      setActiveQuickEditSource(activeQuickEditSource === 'spotify' ? null : 'spotify');
                    }
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl bg-gradient-to-br from-emerald-50 dark:from-emerald-600/25 via-emerald-50 dark:via-emerald-900/15 to-white dark:to-[#16161C] hover:from-emerald-100 dark:hover:from-emerald-600/35 hover:via-emerald-100 dark:hover:via-emerald-900/25 border border-emerald-500/40 hover:border-emerald-400 text-slate-900 dark:text-white font-bold text-xs transition-all cursor-pointer group shadow-md shadow-emerald-950/30 hover:shadow-emerald-950/50 active:scale-98 text-left"
                  title={quickMediaSong.spotifyUrl ? "Lancer le lecteur Spotify" : "Ajouter un lien Spotify"}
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
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-medium truncate flex items-center gap-1">
                      {quickMediaSong.spotifyUrl ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Lecteur prêt</span>
                        </>
                      ) : (
                        <span>+ Lier le morceau</span>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              {/* Raccourcis de modification ou ouverture externe si des liens existent */}
              {(quickMediaSong.youtubeUrl || quickMediaSong.spotifyUrl) && (
                <div className="flex items-center justify-between text-[11px] px-1 text-slate-600 dark:text-gray-400 pt-1 border-t border-slate-200 dark:border-[#222228]">
                  <div className="flex items-center gap-2">
                    {quickMediaSong.youtubeUrl && (
                      <button
                        type="button"
                        onClick={() => setActiveQuickEditSource(activeQuickEditSource === 'youtube' ? null : 'youtube')}
                        className="text-red-600 dark:text-red-400/90 hover:text-red-800 dark:hover:text-red-300 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Pen className="w-2.5 h-2.5" />
                        <span>Modifier YouTube</span>
                      </button>
                    )}
                    {quickMediaSong.youtubeUrl && quickMediaSong.spotifyUrl && <span>•</span>}
                    {quickMediaSong.spotifyUrl && (
                      <button
                        type="button"
                        onClick={() => setActiveQuickEditSource(activeQuickEditSource === 'spotify' ? null : 'spotify')}
                        className="text-emerald-600 dark:text-emerald-400/90 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Pen className="w-2.5 h-2.5" />
                        <span>Modifier Spotify</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {quickMediaSong.youtubeUrl && (
                      <a
                        href={quickMediaSong.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-0.5 hover:underline"
                        title="Ouvrir sur YouTube"
                      >
                        <span>YouTube</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                    {quickMediaSong.spotifyUrl && (
                      <a
                        href={quickMediaSong.spotifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-0.5 hover:underline"
                        title="Ouvrir sur Spotify"
                      >
                        <span>Spotify</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Champ de saisie rapide s'il n'y a pas de lien ou si l'utilisateur clique pour lier/modifier */}
              {activeQuickEditSource && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#121216] border border-slate-300 dark:border-[#262630] space-y-2 animate-in slide-in-from-top-1 duration-150">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                      {activeQuickEditSource === 'youtube' ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-red-500" />
                          <span>Lien YouTube</span>
                        </>
                      ) : (
                        <>
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span>Lien Spotify</span>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveQuickEditSource(null)}
                      className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      placeholder={
                        activeQuickEditSource === 'youtube'
                          ? "https://www.youtube.com/watch?v=..."
                          : "https://open.spotify.com/track/..."
                      }
                      value={activeQuickEditSource === 'youtube' ? quickYoutubeInput : quickSpotifyInput}
                      onChange={(e) => {
                        if (activeQuickEditSource === 'youtube') setQuickYoutubeInput(e.target.value);
                        else setQuickSpotifyInput(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (activeQuickEditSource === 'youtube') handleSaveYoutubeLink();
                          else handleSaveSpotifyLink();
                        }
                      }}
                      className="flex-1 bg-[#EDF1F5] dark:bg-[#1A1A20] border border-slate-300 dark:border-[#333] focus:border-blue-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (activeQuickEditSource === 'youtube') handleSaveYoutubeLink();
                        else handleSaveSpotifyLink();
                      }}
                      disabled={
                        isSavingQuickMedia ||
                        (activeQuickEditSource === 'youtube' ? !quickYoutubeInput.trim() : !quickSpotifyInput.trim())
                      }
                      className={`px-3 py-1.5 rounded-lg text-white text-xs font-bold transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                        activeQuickEditSource === 'youtube'
                          ? 'bg-red-600 hover:bg-red-500'
                          : 'bg-emerald-600 hover:bg-emerald-500'
                      }`}
                    >
                      {isSavingQuickMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Enregistrer'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-gray-400 pt-0.5">
                    {activeQuickEditSource === 'youtube' ? (
                      <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent([quickMediaSong.title, quickMediaSong.artist].filter(Boolean).join(' '))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                      >
                        <Search className="w-2.5 h-2.5" />
                        <span>Chercher sur YouTube</span>
                      </a>
                    ) : (
                      <a
                        href={`https://open.spotify.com/search/${encodeURIComponent([quickMediaSong.title, quickMediaSong.artist].filter(Boolean).join(' '))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        <Search className="w-2.5 h-2.5" />
                        <span>Chercher sur Spotify</span>
                      </a>
                    )}

                    {(activeQuickEditSource === 'youtube' ? quickMediaSong.youtubeUrl : quickMediaSong.spotifyUrl) && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (activeQuickEditSource === 'youtube') {
                            setQuickYoutubeInput('');
                            const updates: Partial<Song> = { youtubeUrl: '' };
                            if (quickMediaSong.contentChordPro) {
                              const synced = syncYoutubeDirectiveInChordPro(quickMediaSong.contentChordPro, '');
                              if (synced !== quickMediaSong.contentChordPro) {
                                updates.contentChordPro = synced;
                              }
                            }
                            if (quickMediaSong.durationMode !== 'custom') {
                              updates.duration = calculateSongAutoDuration(
                                updates.contentChordPro || quickMediaSong.contentChordPro,
                                quickMediaSong.bpm || quickMediaSong.tempo,
                                quickMediaSong.timeSignature
                              ).formatted;
                              updates.durationMode = 'auto';
                            }
                            await updateSong(quickMediaSong.id, updates);
                            setQuickMediaSong(prev => prev ? { ...prev, ...updates } : null);
                          } else {
                            setQuickSpotifyInput('');
                            await updateSong(quickMediaSong.id, { spotifyUrl: '' });
                            setQuickMediaSong(prev => prev ? { ...prev, spotifyUrl: '' } : null);
                          }
                          showNotification('Lien retiré');
                        }}
                        className="text-gray-500 hover:text-red-800 dark:hover:text-red-400 transition-colors cursor-pointer"
                      >
                        Retirer ce lien
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-200 dark:border-[#24242C] bg-slate-50 dark:bg-[#16161A] flex justify-end">
              <button
                type="button"
                onClick={() => setQuickMediaSong(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#24242E] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lecteur Multimédia Flottant en bas de page pour SongList */}
      {floatingPlayer && (
        isFloatingPlayerMinimized ? (
          <div className={`no-print fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50 flex items-center gap-2 p-1.5 pl-3 rounded-full bg-[#16161A]/95 shadow-2xl backdrop-blur-md animate-in fade-in duration-150 border ${
            floatingPlayer.source === 'spotify' ? 'border-emerald-500/50' : 'border-red-500/50'
          }`}>
            <span className={`w-2 h-2 rounded-full animate-ping shrink-0 ${
              floatingPlayer.source === 'spotify' ? 'bg-emerald-400' : 'bg-red-500'
            }`} />
            <span className="text-xs font-bold text-slate-900 dark:text-white max-w-[130px] truncate">{floatingPlayer.song.title}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
              floatingPlayer.source === 'spotify' 
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' 
                : 'bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/30'
            }`}>
              {floatingPlayer.source === 'spotify' ? 'Spotify' : 'YouTube'}
            </span>
            <button
              type="button"
              onClick={() => setIsFloatingPlayerMinimized(false)}
              className="p-1 rounded-full text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Agrandir le lecteur"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFloatingPlayer(null)}
              className="p-1 rounded-full text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Fermer le lecteur"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="no-print fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50 w-[calc(100vw-24px)] sm:w-96 max-w-sm bg-slate-50/95 dark:bg-[#16161A]/95 border border-slate-300 dark:border-[#333] shadow-2xl rounded-2xl p-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-300 dark:border-[#282830]">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  floatingPlayer.source === 'spotify' 
                    ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400' 
                    : 'bg-red-600/20 text-red-600 dark:text-red-400'
                }`}>
                  {floatingPlayer.source === 'spotify' ? (
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{floatingPlayer.song.title}</div>
                  <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                    {floatingPlayer.source === 'spotify' ? 'Lecteur Spotify' : 'Lecteur YouTube'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsFloatingPlayerMinimized(true)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Réduire"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFloatingPlayer(null)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Switch source si les deux liens existent */}
            {floatingPlayer.song.youtubeUrl && floatingPlayer.song.spotifyUrl && (
              <div className="flex items-center gap-1 mb-2 p-1 bg-white dark:bg-[#101014] rounded-lg border border-slate-200 dark:border-[#25252E]">
                <button
                  type="button"
                  onClick={() => setFloatingPlayer(prev => prev ? { ...prev, source: 'youtube' } : null)}
                  className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    floatingPlayer.source === 'youtube'
                      ? 'bg-red-600/30 text-red-700 dark:text-red-200 border border-red-500/40'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>YouTube</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFloatingPlayer(prev => prev ? { ...prev, source: 'spotify' } : null)}
                  className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    floatingPlayer.source === 'spotify'
                      ? 'bg-emerald-600/30 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Spotify</span>
                </button>
              </div>
            )}

            {/* Player content */}
            {floatingPlayer.source === 'spotify' && (
              <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-white dark:bg-[#121212] shadow-md">
                {getSpotifyEmbedUrl(floatingPlayer.song.spotifyUrl) ? (
                  <iframe
                    src={getSpotifyEmbedUrl(floatingPlayer.song.spotifyUrl)!}
                    title={`Spotify: ${floatingPlayer.song.title}`}
                    className="w-full h-[152px] border-0"
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                  />
                ) : (
                  <div className="p-4 text-center text-xs text-slate-600 dark:text-gray-400">
                    <p className="mb-2">Lien Spotify externe :</p>
                    <a
                      href={floatingPlayer.song.spotifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      <span>Ouvrir sur Spotify</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {floatingPlayer.source === 'youtube' && (() => {
              const query = [floatingPlayer.song.title, floatingPlayer.song.artist].filter(Boolean).join(' ');
              const embedUrl = floatingPlayer.song.youtubeUrl
                ? getYouTubeEmbedUrl(floatingPlayer.song.youtubeUrl)
                : `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(query)}&autoplay=1`;

              if (embedUrl) {
                return (
                  <div className="rounded-lg overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-black aspect-video shadow-md">
                    <iframe
                      src={embedUrl}
                      title={floatingPlayer.song.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                );
              }
              return (
                <div className="p-3 bg-white dark:bg-[#111114] rounded-lg text-center">
                  <a
                    href={floatingPlayer.song.youtubeUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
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
          </div>
        )
      )}

    </div>
  );
};
