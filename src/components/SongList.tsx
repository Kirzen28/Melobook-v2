import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Song, Setlist } from '../types';
import { resolveSongDurationInfo, fetchYouTubeDuration, normalizeYouTubeUrl, getYouTubeVideoId, syncYoutubeDirectiveInChordPro } from '../utils/chordUtils';
import { generateSetlistPdf, DEFAULT_PDF_OPTIONS } from '../utils/pdfExport';
import { SongListCard } from './SongListCard';
import { SongAlphabetRail } from './SongAlphabetRail';
import { PRESET_LANGUAGES, getLanguageMeta, detectSongLanguage } from '../utils/languageUtils';
import { 
  DEFAULT_CATEGORY_SUGGESTIONS,
  collectExcludedTagUsage
} from '../utils/categoryUtils';
import { parseArtistsString } from '../utils/artistUtils';
import { getSongSearchScore, includesIgnoreAccents } from '../utils/songSearchUtils';
import {
  PersistedSongSort,
  readScopedStoragePref,
  resolveSongSortPref,
  writeScopedStoragePref
} from '../utils/viewPrefsUtils';
import { Music } from 'lucide-react';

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

const SONG_SORT_OPTIONS: { value: PersistedSongSort; label: string }[] = [
  { value: 'title', label: 'Titre' },
  { value: 'artist', label: 'Auteur' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'duration', label: 'Durée' },
  { value: 'recent', label: 'Récents' }
];

import { SongListFilterToolbar } from './songs/SongListFilterToolbar';
import { SongListSingleModals } from './songs/SongListSingleModals';
import { SongListBulkBarAndAz } from './songs/SongListBulkBarAndAz';
import { SongListBulkModals } from './songs/SongListBulkModals';
import { SongListMediaAndExportModals } from './songs/SongListMediaAndExportModals';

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
    libraryCustomCategories: customCategories,
    libraryHiddenCategories: hiddenCategories,
    songCategoriesConfig,
    createLibraryCategory,
    deleteLibraryCategory,
    restoreDefaultLibraryCategories,
    updateSetlist,
    selectedSetlist,
    showNotification,
    createSetlist,
    createSong,
    importSong,
    songCardMetadata,
    autoDetectSongLanguages,
    canManageSongs,
    isGuest
  } = useApp();

  const prefUid = !isGuest ? currentUser?.uid || null : null;

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<PersistedSongSort>(() =>
    resolveSongSortPref(readScopedStoragePref('melobook_songs_sort', prefUid))
  );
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
    const saved = readScopedStoragePref('songbook_view_mode', prefUid);
    if (saved === 'grid' || saved === 'alphabetical') {
      return saved;
    }
    return 'alphabetical';
  });
  const loadedViewModeScopeRef = useRef<string>(prefUid || 'guest');
  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedViewModeScopeRef.current === scope) return;
    loadedViewModeScopeRef.current = scope;
    const saved = readScopedStoragePref('songbook_view_mode', prefUid);
    setViewMode(saved === 'grid' || saved === 'alphabetical' ? saved : 'alphabetical');
    setSortBy(resolveSongSortPref(readScopedStoragePref('melobook_songs_sort', prefUid)));
  }, [prefUid]);

  const handleSetSortBy = useCallback((nextSort: PersistedSongSort) => {
    setSortBy(nextSort);
    writeScopedStoragePref('melobook_songs_sort', prefUid, nextSort);
  }, [prefUid]);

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
    writeScopedStoragePref('songbook_view_mode', prefUid, mode);
  };

  // A-Z grid modal state (rail activeLetter/scrubbingInfo isolated in SongAlphabetRail)
  const [gridActiveLetter, setGridActiveLetter] = useState<string>('A');
  const [isAlphabetGridOpen, setIsAlphabetGridOpen] = useState(false);

  // Alphabet letters
  const ALL_LETTERS = useMemo(() => [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#'
  ], []);

  // Category filter state (shared per library in Firestore)
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [isCategoryFilterOpen, setIsCategoryFilterOpen] = useState(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [categoryFilterSearch, setCategoryFilterSearch] = useState('');

  const excludedCategoryUsageCount = useMemo(
    () => collectExcludedTagUsage(songs, songCategoriesConfig.excludedTags).affectedSongs.length,
    [songs, songCategoriesConfig.excludedTags]
  );

  // Author filter state (multi-select dropdown with checkboxes)
  const [selectedAuthors, setSelectedAuthors] = useState<string[]>([]);
  const [isAuthorFilterOpen, setIsAuthorFilterOpen] = useState(false);
  const [isArtistManagerOpen, setIsArtistManagerOpen] = useState(false);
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
  const selectedSongIdsSet = useMemo(() => new Set(selectedSongIds), [selectedSongIds]);
  const isMultiSelectModeRef = useRef(isMultiSelectMode);
  isMultiSelectModeRef.current = isMultiSelectMode;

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
      } else if (!cleanYt && audioLinkSong.durationMode === 'auto') {
        updates.duration = '';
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
  const [importSource, setImportSource] = useState<'search' | 'file' | 'pdf' | 'chordpro' | 'shir' | 'webchords'>('search');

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

  const handleCreateCategory = async (nameToCreate?: string) => {
    const trimmed = (nameToCreate || categoryFilterSearch).trim();
    if (!trimmed) return;
    await createLibraryCategory(trimmed);
    if (!selectedCategories.includes(trimmed)) {
      setSelectedCategories(prev => [...prev, trimmed]);
    }
    setCategoryFilterSearch('');
  };

  const handleQuickCreateCategoryForSong = async (songId: string, nameToCreate?: string) => {
    const trimmed = (nameToCreate || quickCatInput).trim();
    if (!trimmed) return;

    await createLibraryCategory(trimmed);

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
    await deleteLibraryCategory(catName, true);
    setSelectedCategories(prev => prev.filter(c => c.toLowerCase() !== catName.toLowerCase()));
    setDeletingCatName(null);
  };

  const handleResetDefaultCategories = async () => {
    await restoreDefaultLibraryCategories();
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
      if (sortBy === 'duration') return resolveSongDurationInfo(b).seconds - resolveSongDurationInfo(a).seconds;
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

  // Scroll to a target letter (instant during continuous scrub, smooth on click)
  const scrollToLetter = useCallback((letter: string, behavior: ScrollBehavior = 'smooth') => {
    const elem = document.getElementById(`section-letter-${letter}`);
    if (elem) {
      const yOffset = -90;
      const y = elem.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior });
    }
  }, []);

  const handleOpenAlphabetGrid = useCallback((letter: string) => {
    setGridActiveLetter(letter);
    setIsAlphabetGridOpen(true);
  }, []);

  const handleOpenStage = useCallback((song: Song) => {
    setSelectedSong(song);
    setActiveTab('stage');
  }, [setSelectedSong, setActiveTab]);

  const handleEditSong = useCallback((song: Song) => {
    setSelectedSong(song);
    setEditorReturnTarget(null);
    setActiveTab('editor');
  }, [setSelectedSong, setEditorReturnTarget, setActiveTab]);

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
      if (!createdId) return;
      setSelectedSetlistIds(prev => [...prev, createdId]);
      setNewSetlistName('');
      setIsCreatingNewSetlist(false);
    } catch (e) {
      console.error('Error creating setlist:', e);
      showNotification('Impossible de créer la setlist.', 'error', 5000);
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
      showNotification('Impossible de mettre à jour les setlists.', 'error', 5000);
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

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const startLongPress = useCallback((songId: string, clientX: number, clientY: number) => {
    if (isMultiSelectModeRef.current) return;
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
  }, []);

  const handleTouchStart = useCallback((songId: string, e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (e.touches.length > 0) {
      startLongPress(songId, e.touches[0].clientX, e.touches[0].clientY);
    }
  }, [startLongPress]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!longPressTimerRef.current || !touchStartPosRef.current || e.touches.length === 0) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  }, [cancelLongPress]);

  const handleMouseDown = useCallback((songId: string, e: React.MouseEvent) => {
    // Avoid double trigger if mouse event immediately follows touch
    if (Date.now() - lastTouchTimeRef.current < 800) return;
    startLongPress(songId, e.clientX, e.clientY);
  }, [startLongPress]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!longPressTimerRef.current || !touchStartPosRef.current) return;
    const dx = Math.abs(e.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  }, [cancelLongPress]);

  const toggleSongSelection = useCallback((songId: string) => {
    setSelectedSongIds(prev => {
      const next = prev.includes(songId)
        ? prev.filter(id => id !== songId)
        : [...prev, songId];
      setIsMultiSelectMode(next.length > 0);
      return next;
    });
  }, []);

  const toggleSelectAll = () => {
    if (selectedSongIds.length === filteredSongs.length && filteredSongs.length > 0) {
      setSelectedSongIds([]);
      setIsMultiSelectMode(false);
    } else {
      setSelectedSongIds(filteredSongs.map(s => s.id));
      setIsMultiSelectMode(true);
    }
  };

  const handleCardClick = useCallback((song: Song, e: React.MouseEvent) => {
    if (isLongPressTriggeredRef.current) {
      isLongPressTriggeredRef.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isMultiSelectModeRef.current) {
      e.preventDefault();
      e.stopPropagation();
      toggleSongSelection(song.id);
      return;
    }
    handleOpenStage(song);
  }, [toggleSongSelection, handleOpenStage]);

  const handleToggleMobileActions = useCallback((songId: string) => {
    setOpenMobileActionsSongId(prev => prev === songId ? null : songId);
  }, []);

  const handleCloseMobileActions = useCallback(() => {
    setOpenMobileActionsSongId(null);
  }, []);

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
  const handleQuickCreateBatchCategory = async (catNameToCreate?: string) => {
    const trimmed = (catNameToCreate || multiCategoryInput).trim();
    if (!trimmed) return;
    await createLibraryCategory(trimmed);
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
      showNotification('Impossible de mettre à jour les catégories.', 'error', 5000);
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
      showNotification('Impossible de mettre à jour la langue des chants.', 'error', 5000);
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
      if (!createdId) return;

      setSelectedBatchSetlistIds(prev => [...prev, createdId]);
      setInitialBatchSetlistIds(prev => [...prev, createdId]);
      setMultiSetlistNameInput('');
      setMultiSetlistDateInput(new Date().toISOString().split('T')[0]);
      setIsBatchCreatingSetlist(false);
    } catch (e) {
      console.error('Error creating setlist in batch modal:', e);
      showNotification('Impossible de créer la setlist.', 'error', 5000);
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
      showNotification('Impossible de mettre à jour les setlists.', 'error', 5000);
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
      showNotification('Impossible de supprimer la sélection.', 'error', 5000);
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
      showNotification('Erreur lors de la création du PDF.', 'error', 5000);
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

  const showAlbumMetadata = songCardMetadata.showAlbum !== false;

  const linkedVersionCountMap = useMemo(() => {
    const existingIds = new Set(songs.map(s => s.id));
    const adjacency = new Map<string, Set<string>>();
    for (const s of songs) {
      if (!s.linkedSongIds?.length) continue;
      for (const targetId of s.linkedSongIds) {
        if (!targetId || targetId === s.id || !existingIds.has(targetId)) continue;
        if (!adjacency.has(s.id)) adjacency.set(s.id, new Set());
        if (!adjacency.has(targetId)) adjacency.set(targetId, new Set());
        adjacency.get(s.id)!.add(targetId);
        adjacency.get(targetId)!.add(s.id);
      }
    }
    const counts = new Map<string, number>();
    adjacency.forEach((peers, id) => counts.set(id, peers.size));
    return counts;
  }, [songs]);

  const renderSongCard = (song: Song) => (
    <SongListCard
      key={song.id}
      song={song}
      isSelected={selectedSongIdsSet.has(song.id)}
      isMultiSelectMode={isMultiSelectMode}
      isMobileActionsOpen={openMobileActionsSongId === song.id}
      showAlbum={showAlbumMetadata}
      canManageSongs={canManageSongs}
      linkedVersionCount={linkedVersionCountMap.get(song.id) || 0}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onCancelLongPress={cancelLongPress}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onCardClick={handleCardClick}
      onToggleSelection={toggleSongSelection}
      onToggleMobileActions={handleToggleMobileActions}
      onCloseMobileActions={handleCloseMobileActions}
      onExportPdf={setSongToExportPdf}
      onEditSong={handleEditSong}
      onOpenVersions={setLanguageModalSong}
    />
  );

  // Open import modal for specific option
  const handleOpenImport = (source: 'search' | 'file' | 'pdf' | 'chordpro' | 'shir' | 'webchords' = 'search') => {
    setImportSource(source);
    setIsImportDropdownOpen(false);
    setIsImportModalOpen(true);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-12 text-slate-900 dark:text-[#E0E0E0]">
      
      <SongListFilterToolbar
        SONG_SORT_OPTIONS={SONG_SORT_OPTIONS}
        authorFilterRef={authorFilterRef}
        authorFilterSearch={authorFilterSearch}
        autoDetectSongLanguages={autoDetectSongLanguages}
        canManageSongs={canManageSongs}
        categoryFilterRef={categoryFilterRef}
        categoryFilterSearch={categoryFilterSearch}
        excludedCategoryUsageCount={excludedCategoryUsageCount}
        filteredAuthorsInDropdown={filteredAuthorsInDropdown}
        filteredCategoriesInDropdown={filteredCategoriesInDropdown}
        filteredKeysInDropdown={filteredKeysInDropdown}
        filteredLanguagesInDropdown={filteredLanguagesInDropdown}
        filteredSongs={filteredSongs}
        handleCreateCategory={handleCreateCategory}
        handleCreateNewSong={handleCreateNewSong}
        handleOpenImport={handleOpenImport}
        handleOpenStage={handleOpenStage}
        handleSetSortBy={handleSetSortBy}
        importDropdownRef={importDropdownRef}
        isAuthorFilterOpen={isAuthorFilterOpen}
        isCategoryFilterOpen={isCategoryFilterOpen}
        isImportDropdownOpen={isImportDropdownOpen}
        isKeyFilterOpen={isKeyFilterOpen}
        isLanguageFilterOpen={isLanguageFilterOpen}
        isMultiSelectMode={isMultiSelectMode}
        keyFilterRef={keyFilterRef}
        keyFilterSearch={keyFilterSearch}
        languageFilterRef={languageFilterRef}
        languageFilterSearch={languageFilterSearch}
        searchQuery={searchQuery}
        selectedAuthors={selectedAuthors}
        selectedCategories={selectedCategories}
        selectedKeys={selectedKeys}
        selectedLanguages={selectedLanguages}
        setAuthorFilterSearch={setAuthorFilterSearch}
        setCategoryFilterSearch={setCategoryFilterSearch}
        setExportNotification={setExportNotification}
        setIsArtistManagerOpen={setIsArtistManagerOpen}
        setIsAuthorFilterOpen={setIsAuthorFilterOpen}
        setIsCategoryFilterOpen={setIsCategoryFilterOpen}
        setIsCategoryManagerOpen={setIsCategoryManagerOpen}
        setIsImportDropdownOpen={setIsImportDropdownOpen}
        setIsKeyFilterOpen={setIsKeyFilterOpen}
        setIsLanguageFilterOpen={setIsLanguageFilterOpen}
        setIsMultiSelectMode={setIsMultiSelectMode}
        setKeyFilterSearch={setKeyFilterSearch}
        setLanguageFilterSearch={setLanguageFilterSearch}
        setSearchQuery={setSearchQuery}
        setSelectedAuthors={setSelectedAuthors}
        setSelectedCategories={setSelectedCategories}
        setSelectedKeys={setSelectedKeys}
        setSelectedLanguages={setSelectedLanguages}
        setSelectedSongIds={setSelectedSongIds}
        songs={songs}
        sortBy={sortBy}
        toggleAuthorFilter={toggleAuthorFilter}
        toggleCategoryFilter={toggleCategoryFilter}
        toggleKeyFilter={toggleKeyFilter}
        toggleLanguageFilter={toggleLanguageFilter}
      />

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
          {/* Sleek Alphabet Rail isolated in SongAlphabetRail (zero SongList re-renders on scroll/scrub) */}
          {(sortBy === 'title' || sortBy === 'artist') && !searchQuery.trim() && (
            <SongAlphabetRail
              letters={ALL_LETTERS}
              availableLettersSet={availableLettersSet}
              letterSongCounts={letterSongCounts}
              isAlphabeticalMode={effectiveViewMode === 'alphabetical'}
              hasAlphabetGroups={alphabeticalGroups.length > 0}
              onScrollToLetter={scrollToLetter}
              onOpenAlphabetGrid={handleOpenAlphabetGrid}
            />
          )}

          {/* Single-Column List of Chants - Une chanson par ligne maximum */}
          <div className="space-y-4 pr-7 sm:pr-10 lg:pr-0 w-full">
            {(sortBy === 'title' || sortBy === 'artist') && !searchQuery.trim() ? (
              alphabeticalGroups.map((group) => (
                <div
                  key={group.letter}
                  id={`section-letter-${group.letter}`}
                  data-letter-section={group.letter}
                  className="scroll-mt-24 [content-visibility:auto] [contain-intrinsic-size:auto_220px]"
                >
                  {/* Sticky Letter Header */}
                  <div className="sticky top-[var(--app-header-offset)] z-20 py-1.5 px-3 bg-[#F4F6F9]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#222224] flex items-center justify-between mb-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenAlphabetGrid(group.letter)}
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

      <SongListSingleModals
        addToSetlistSong={addToSetlistSong}
        allCategoriesWithCounts={allCategoriesWithCounts}
        currentUser={currentUser}
        deletingCatName={deletingCatName}
        existingSongIdsSet={existingSongIdsSet}
        filteredAndSortedSetlists={filteredAndSortedSetlists}
        filteredQuickCategories={filteredQuickCategories}
        handleQuickCreateCategoryForSong={handleQuickCreateCategoryForSong}
        handleQuickCreateSetlist={handleQuickCreateSetlist}
        handleQuickDeleteCategory={handleQuickDeleteCategory}
        handleResetDefaultCategories={handleResetDefaultCategories}
        handleSaveSetlistSelection={handleSaveSetlistSelection}
        handleToggleSetlistSelection={handleToggleSetlistSelection}
        hiddenCategories={hiddenCategories}
        importSong={importSong}
        importSource={importSource}
        isCreatingNewSetlist={isCreatingNewSetlist}
        isImportModalOpen={isImportModalOpen}
        isSavingSetlists={isSavingSetlists}
        languageModalSong={languageModalSong}
        newSetlistDate={newSetlistDate}
        newSetlistName={newSetlistName}
        openCategorySongId={openCategorySongId}
        quickCatInput={quickCatInput}
        quickCatSearch={quickCatSearch}
        selectedSetlistIds={selectedSetlistIds}
        setActiveTab={setActiveTab}
        setAddToSetlistSong={setAddToSetlistSong}
        setDeletingCatName={setDeletingCatName}
        setEditorReturnTarget={setEditorReturnTarget}
        setIsCreatingNewSetlist={setIsCreatingNewSetlist}
        setIsImportModalOpen={setIsImportModalOpen}
        setLanguageModalSong={setLanguageModalSong}
        setNewSetlistDate={setNewSetlistDate}
        setNewSetlistName={setNewSetlistName}
        setOpenCategorySongId={setOpenCategorySongId}
        setQuickCatInput={setQuickCatInput}
        setQuickCatSearch={setQuickCatSearch}
        setSearchQuery={setSearchQuery}
        setSelectedAuthors={setSelectedAuthors}
        setSelectedCategories={setSelectedCategories}
        setSelectedKeys={setSelectedKeys}
        setSelectedLanguages={setSelectedLanguages}
        setSelectedSetlistIds={setSelectedSetlistIds}
        setSelectedSong={setSelectedSong}
        setSetlistSearchQuery={setSetlistSearchQuery}
        setSetlistSortBy={setSetlistSortBy}
        setlistSearchQuery={setlistSearchQuery}
        setlistSortBy={setlistSortBy}
        setlists={setlists}
        songs={songs}
        toggleTagOnSong={toggleTagOnSong}
      />

      <SongListBulkBarAndAz
        ALL_LETTERS={ALL_LETTERS}
        alphabeticalGroups={alphabeticalGroups}
        filteredSongs={filteredSongs}
        gridActiveLetter={gridActiveLetter}
        handleOpenBatchCategoryModal={handleOpenBatchCategoryModal}
        handleOpenBatchLanguageModal={handleOpenBatchLanguageModal}
        handleOpenBatchSetlistModal={handleOpenBatchSetlistModal}
        isAlphabetGridOpen={isAlphabetGridOpen}
        letterSongCounts={letterSongCounts}
        scrollToLetter={scrollToLetter}
        selectedSongIds={selectedSongIds}
        setIsAlphabetGridOpen={setIsAlphabetGridOpen}
        setIsMultiDeleteModalOpen={setIsMultiDeleteModalOpen}
        setIsMultiExportModalOpen={setIsMultiExportModalOpen}
        setIsMultiSelectMode={setIsMultiSelectMode}
        setSelectedSongIds={setSelectedSongIds}
        toggleSelectAll={toggleSelectAll}
      />

      <SongListBulkModals
        batchLanguageSearch={batchLanguageSearch}
        batchSetlistSortBy={batchSetlistSortBy}
        customBatchLanguageInput={customBatchLanguageInput}
        existingSongIdsSet={existingSongIdsSet}
        filteredAndSortedMultiSetlists={filteredAndSortedMultiSetlists}
        filteredBatchLanguages={filteredBatchLanguages}
        filteredMultiCategories={filteredMultiCategories}
        handleBatchDelete={handleBatchDelete}
        handleExportSelectedChordPro={handleExportSelectedChordPro}
        handleExportSelectedJson={handleExportSelectedJson}
        handleExportSelectedPdf={handleExportSelectedPdf}
        handleQuickCreateBatchCategory={handleQuickCreateBatchCategory}
        handleQuickCreateBatchSetlist={handleQuickCreateBatchSetlist}
        handleSaveBatchCategories={handleSaveBatchCategories}
        handleSaveBatchLanguage={handleSaveBatchLanguage}
        handleSaveBatchSetlists={handleSaveBatchSetlists}
        isAssignCategoryModalOpen={isAssignCategoryModalOpen}
        isAssignLanguageModalOpen={isAssignLanguageModalOpen}
        isAssignSetlistModalOpen={isAssignSetlistModalOpen}
        isBatchCreatingSetlist={isBatchCreatingSetlist}
        isDeletingMultiple={isDeletingMultiple}
        isExportingPdf={isExportingPdf}
        isMultiDeleteModalOpen={isMultiDeleteModalOpen}
        isMultiExportModalOpen={isMultiExportModalOpen}
        isSavingBatchCategories={isSavingBatchCategories}
        isSavingBatchLanguages={isSavingBatchLanguages}
        isSavingBatchSetlists={isSavingBatchSetlists}
        multiCategoryInput={multiCategoryInput}
        multiCategorySearch={multiCategorySearch}
        multiSetlistDateInput={multiSetlistDateInput}
        multiSetlistNameInput={multiSetlistNameInput}
        multiSetlistSearch={multiSetlistSearch}
        selectedBatchCategories={selectedBatchCategories}
        selectedBatchLanguage={selectedBatchLanguage}
        selectedBatchSetlistIds={selectedBatchSetlistIds}
        selectedSongIds={selectedSongIds}
        setBatchLanguageSearch={setBatchLanguageSearch}
        setBatchSetlistSortBy={setBatchSetlistSortBy}
        setCustomBatchLanguageInput={setCustomBatchLanguageInput}
        setIsAssignCategoryModalOpen={setIsAssignCategoryModalOpen}
        setIsAssignLanguageModalOpen={setIsAssignLanguageModalOpen}
        setIsAssignSetlistModalOpen={setIsAssignSetlistModalOpen}
        setIsBatchCreatingSetlist={setIsBatchCreatingSetlist}
        setIsMultiDeleteModalOpen={setIsMultiDeleteModalOpen}
        setIsMultiExportModalOpen={setIsMultiExportModalOpen}
        setMultiCategoryInput={setMultiCategoryInput}
        setMultiCategorySearch={setMultiCategorySearch}
        setMultiSetlistDateInput={setMultiSetlistDateInput}
        setMultiSetlistNameInput={setMultiSetlistNameInput}
        setMultiSetlistSearch={setMultiSetlistSearch}
        setSelectedBatchCategories={setSelectedBatchCategories}
        setSelectedBatchLanguage={setSelectedBatchLanguage}
        setSelectedBatchSetlistIds={setSelectedBatchSetlistIds}
        songs={songs}
        toggleBatchCategory={toggleBatchCategory}
        toggleBatchSetlistSelection={toggleBatchSetlistSelection}
      />

      <SongListMediaAndExportModals
        audioLinkAudioInput={audioLinkAudioInput}
        audioLinkSong={audioLinkSong}
        audioLinkSpotifyInput={audioLinkSpotifyInput}
        audioLinkYoutubeInput={audioLinkYoutubeInput}
        exportNotification={exportNotification}
        handleClearAudioLinks={handleClearAudioLinks}
        handleSaveAudioLinks={handleSaveAudioLinks}
        isArtistManagerOpen={isArtistManagerOpen}
        isCategoryManagerOpen={isCategoryManagerOpen}
        isSavingAudioLink={isSavingAudioLink}
        selectedAuthors={selectedAuthors}
        selectedCategories={selectedCategories}
        setAudioLinkAudioInput={setAudioLinkAudioInput}
        setAudioLinkSong={setAudioLinkSong}
        setAudioLinkSpotifyInput={setAudioLinkSpotifyInput}
        setAudioLinkYoutubeInput={setAudioLinkYoutubeInput}
        setIsArtistManagerOpen={setIsArtistManagerOpen}
        setIsCategoryManagerOpen={setIsCategoryManagerOpen}
        setSongToExportPdf={setSongToExportPdf}
        songToExportPdf={songToExportPdf}
        toggleAuthorFilter={toggleAuthorFilter}
        toggleCategoryFilter={toggleCategoryFilter}
      />

    </div>
  );
};
