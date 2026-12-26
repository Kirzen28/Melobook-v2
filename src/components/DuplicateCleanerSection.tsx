import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Song } from '../types';
import { useEscapeKey } from '../utils/useEscapeKey';
import {
  DEFAULT_ARTIST_SUGGESTIONS,
  getCustomArtists,
  saveCustomArtists
} from '../utils/artistUtils';
import {
  DEFAULT_CATEGORY_SUGGESTIONS
} from '../utils/categoryUtils';
import {
  NameDuplicateGroup,
  NameMatchMode,
  buildArtistMergeUpdates,
  buildCategoryMergeUpdates,
  cleanCustomNameList,
  collectArtistVariants,
  collectCategoryVariants,
  findNameDuplicateGroups
} from '../utils/duplicateUtils';
import { 
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Eye, 
  EyeOff,
  ChevronDown, 
  ChevronUp, 
  Copy, 
  ListMusic,
  Check,
  Music,
  Users,
  Tag,
  GitMerge
} from 'lucide-react';

// Normalisation du texte
const normalizeText = (text: string): string => {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

// Normalisation des paroles pour comparaison de contenu
const normalizeLyrics = (chordPro: string): string => {
  return (chordPro || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/\[.*?\]/g, ' ')
    .replace(/\{.*?\}/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

// Score de complétude d'un chant pour recommander la meilleure version à conserver
const getSongCompletenessScore = (song: Song): number => {
  let score = 0;
  score += Math.min((song.contentChordPro || '').length, 2000) / 10;
  if (song.artist && song.artist.trim().length > 0) score += 25;
  if (song.key && song.key.trim().length > 0) score += 20;
  if (song.tempo && song.tempo > 0) score += 15;
  if (song.tags && song.tags.length > 0) score += song.tags.length * 5;
  if (song.notes && song.notes.trim().length > 0) score += 10;
  if (song.updatedAt) {
    try {
      const time = typeof song.updatedAt === 'string' ? new Date(song.updatedAt).getTime() : 
                   song.updatedAt?.toMillis ? song.updatedAt.toMillis() : 0;
      if (time > 0) score += (time / 100000000000);
    } catch {}
  }
  return score;
};

type DetectionCriteria = 'title_only' | 'title_and_artist' | 'similar_content';
type CleanerTab = 'songs' | 'artists' | 'categories';

interface DuplicateGroup {
  id: string;
  matchKey: string;
  songs: Song[];
  recommendedKeepId: string;
}

interface DuplicateCleanerSectionProps {
  isOpen?: boolean;
  onToggle?: () => void;
}

export const DuplicateCleanerSection: React.FC<DuplicateCleanerSectionProps> = ({
  isOpen = true,
  onToggle
}) => {
  const {
    songs,
    setlists,
    updateSetlist,
    deleteSong,
    updateSong,
    libraryCustomCategories,
    libraryHiddenCategories,
    renameLibraryCategory
  } = useApp();

  const [activeTab, setActiveTab] = useState<CleanerTab>('songs');
  const [criteria, setCriteria] = useState<DetectionCriteria>('title_only');
  const [userKeepMap, setUserKeepMap] = useState<Record<string, string>>({});
  const [userDeleteOverrides, setUserDeleteOverrides] = useState<Record<string, boolean>>({});
  const [previewSongId, setPreviewSongId] = useState<string | null>(null);
  const [userCollapsedGroups, setUserCollapsedGroups] = useState<Record<string, boolean>>({});
  const [migrateSetlists, setMigrateSetlists] = useState<boolean>(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteProgress, setDeleteProgress] = useState<{ current: number; total: number } | null>(null);
  const [lastCleanResult, setLastCleanResult] = useState<string | null>(null);

  // État pour doublons Artistes / Catégories
  const [nameMatchMode, setNameMatchMode] = useState<NameMatchMode>('exact_norm');
  const [nameKeepMap, setNameKeepMap] = useState<Record<string, string>>({});
  const [nameMergeOverrides, setNameMergeOverrides] = useState<Record<string, boolean>>({});
  const [nameCollapsedGroups, setNameCollapsedGroups] = useState<Record<string, boolean>>({});
  const [customListVersion, setCustomListVersion] = useState<number>(0);
  const [isNameConfirmOpen, setIsNameConfirmOpen] = useState<boolean>(false);
  const [isMergingNames, setIsMergingNames] = useState<boolean>(false);
  const [nameMergeProgress, setNameMergeProgress] = useState<{ current: number; total: number } | null>(null);

  useEscapeKey(isConfirmModalOpen && !isDeleting, () => setIsConfirmModalOpen(false));
  useEscapeKey(isNameConfirmOpen && !isMergingNames, () => setIsNameConfirmOpen(false));

  // Détection des groupes de doublons selon le critère choisi
  const duplicateGroups = useMemo<DuplicateGroup[]>(() => {
    if (!songs || songs.length === 0) return [];

    const map = new Map<string, Song[]>();

    songs.forEach(song => {
      const normTitle = normalizeText(song.title);
      const normArtist = normalizeText(song.artist);

      if (!normTitle) return;

      let key = '';
      if (criteria === 'title_only') {
        key = normTitle;
      } else if (criteria === 'title_and_artist') {
        key = `${normTitle}___${normArtist || 'unknown'}`;
      } else if (criteria === 'similar_content') {
        const normContent = normalizeLyrics(song.contentChordPro).slice(0, 120);
        key = `${normTitle}___${normContent}`;
      }

      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key)!.push(song);
    });

    const groups: DuplicateGroup[] = [];
    let groupIdx = 1;

    map.forEach((groupedSongs, key) => {
      if (groupedSongs.length >= 2) {
        const sorted = [...groupedSongs].sort((a, b) => getSongCompletenessScore(b) - getSongCompletenessScore(a));
        const recommendedKeepId = sorted[0].id;

        groups.push({
          id: `group_${groupIdx++}`,
          matchKey: key,
          songs: groupedSongs,
          recommendedKeepId
        });
      }
    });

    return groups;
  }, [songs, criteria]);

  // Détermination du chant conservé dans un groupe
  const getKeepSongId = (group: DuplicateGroup): string => {
    const userChosen = userKeepMap[group.id];
    if (userChosen && group.songs.some(s => s.id === userChosen)) {
      return userChosen;
    }
    return group.recommendedKeepId;
  };

  // Détermination de l'état de suppression pour un chant
  const isSongMarkedForDelete = (songId: string, group: DuplicateGroup): boolean => {
    const keepId = getKeepSongId(group);
    if (songId === keepId) return false;
    if (userDeleteOverrides[songId] !== undefined) {
      return userDeleteOverrides[songId];
    }
    return true;
  };

  // Gestion du choix de conservation d'un chant dans un groupe
  const handleSelectSongToKeep = (groupId: string, songId: string) => {
    const group = duplicateGroups.find(g => g.id === groupId);
    if (!group) return;

    setUserKeepMap(prev => ({ ...prev, [groupId]: songId }));

    setUserDeleteOverrides(prev => {
      const updated = { ...prev };
      group.songs.forEach(s => {
        if (s.id === songId) {
          updated[s.id] = false;
        } else {
          updated[s.id] = true;
        }
      });
      return updated;
    });
  };

  // Toggle suppression d'un chant spécifique
  const handleToggleSongDelete = (songId: string, groupId: string) => {
    const group = duplicateGroups.find(g => g.id === groupId);
    if (!group) return;
    const keepId = getKeepSongId(group);
    if (songId === keepId) return;

    const currentMarked = isSongMarkedForDelete(songId, group);
    setUserDeleteOverrides(prev => ({
      ...prev,
      [songId]: !currentMarked
    }));
  };

  // Calcul du nombre total de chants cochés pour suppression
  const totalToDeleteCount = useMemo(() => {
    let count = 0;
    duplicateGroups.forEach(group => {
      const keepId = getKeepSongId(group);
      group.songs.forEach(song => {
        if (song.id !== keepId && isSongMarkedForDelete(song.id, group)) {
          count++;
        }
      });
    });
    return count;
  }, [duplicateGroups, userKeepMap, userDeleteOverrides]);

  // Toggle tout sélectionner / tout désélectionner
  const handleToggleSelectAll = (select: boolean) => {
    const newOverrides: Record<string, boolean> = {};
    duplicateGroups.forEach(group => {
      const keepId = getKeepSongId(group);
      group.songs.forEach(song => {
        if (song.id !== keepId) {
          newOverrides[song.id] = select;
        }
      });
    });
    setUserDeleteOverrides(newOverrides);
  };

  // Trouver dans quelles setlists se trouve un chant
  const getSongSetlists = (songId: string) => {
    return setlists.filter(st => st.songIds.includes(songId));
  };

  // Exécution de la suppression
  const handleExecuteDelete = async () => {
    const idsToDelete: string[] = [];
    const replacementMap: Record<string, string> = {};

    duplicateGroups.forEach(group => {
      const keepId = getKeepSongId(group);
      group.songs.forEach(song => {
        if (song.id !== keepId && isSongMarkedForDelete(song.id, group)) {
          idsToDelete.push(song.id);
          replacementMap[song.id] = keepId;
        }
      });
    });

    if (idsToDelete.length === 0) return;

    setIsDeleting(true);
    setDeleteProgress({ current: 0, total: idsToDelete.length });

    try {
      if (migrateSetlists) {
        for (const setlist of setlists) {
          let hasChanges = false;
          const updatedSongIds = setlist.songIds.map(sId => {
            if (replacementMap[sId]) {
              hasChanges = true;
              return replacementMap[sId];
            }
            return sId;
          });

          if (hasChanges) {
            const cleanedSongIds = updatedSongIds.filter((id, index) => updatedSongIds.indexOf(id) === index);
            await updateSetlist(setlist.id, { songIds: cleanedSongIds });
          }
        }
      }

      let count = 0;
      for (const id of idsToDelete) {
        await deleteSong(id);
        count++;
        setDeleteProgress({ current: count, total: idsToDelete.length });
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      setLastCleanResult(`${idsToDelete.length} doublons supprimés avec succès de l’espace.`);
      setTimeout(() => setLastCleanResult(null), 5000);
    } catch (err) {
      console.error('Erreur lors de la suppression des doublons:', err);
      setLastCleanResult('Une erreur est survenue lors de la suppression.');
    } finally {
      setIsDeleting(false);
      setDeleteProgress(null);
      setIsConfirmModalOpen(false);
    }
  };

  // --- Détection & nettoyage des doublons Artistes et Catégories ---
  const artistVariantsMap = useMemo(
    () => collectArtistVariants(songs, getCustomArtists(), DEFAULT_ARTIST_SUGGESTIONS),
    [songs, customListVersion]
  );

  const categoryVariantsMap = useMemo(
    () => collectCategoryVariants(songs, libraryCustomCategories, DEFAULT_CATEGORY_SUGGESTIONS, libraryHiddenCategories),
    [songs, libraryCustomCategories, libraryHiddenCategories]
  );

  const artistDuplicateGroups = useMemo<NameDuplicateGroup[]>(
    () => findNameDuplicateGroups(artistVariantsMap, nameMatchMode, 'artist'),
    [artistVariantsMap, nameMatchMode]
  );

  const categoryDuplicateGroups = useMemo<NameDuplicateGroup[]>(
    () => findNameDuplicateGroups(categoryVariantsMap, nameMatchMode, 'cat'),
    [categoryVariantsMap, nameMatchMode]
  );

  const activeNameGroups = activeTab === 'artists' ? artistDuplicateGroups : categoryDuplicateGroups;
  const activeUniqueCount = activeTab === 'artists' ? artistVariantsMap.size : categoryVariantsMap.size;

  const getKeepVariantName = (group: NameDuplicateGroup): string => {
    const chosen = nameKeepMap[group.id];
    if (chosen && group.variants.some(v => v.name === chosen)) {
      return chosen;
    }
    return group.recommendedKeepName;
  };

  const variantKey = (groupId: string, name: string) => `${groupId}::${name}`;

  const isVariantMarkedForMerge = (group: NameDuplicateGroup, name: string): boolean => {
    if (name === getKeepVariantName(group)) return false;
    const override = nameMergeOverrides[variantKey(group.id, name)];
    return override !== undefined ? override : true;
  };

  const handleSelectKeepVariant = (groupId: string, name: string) => {
    const group = activeNameGroups.find(g => g.id === groupId);
    if (!group) return;

    setNameKeepMap(prev => ({ ...prev, [groupId]: name }));
    setNameMergeOverrides(prev => {
      const next = { ...prev };
      group.variants.forEach(v => {
        next[variantKey(groupId, v.name)] = v.name !== name;
      });
      return next;
    });
  };

  const handleToggleVariantMerge = (groupId: string, name: string) => {
    const group = activeNameGroups.find(g => g.id === groupId);
    if (!group || name === getKeepVariantName(group)) return;
    const key = variantKey(groupId, name);
    const current = isVariantMarkedForMerge(group, name);
    setNameMergeOverrides(prev => ({ ...prev, [key]: !current }));
  };

  const handleToggleSelectAllVariants = (select: boolean) => {
    const updates: Record<string, boolean> = {};
    activeNameGroups.forEach(group => {
      const keepName = getKeepVariantName(group);
      group.variants.forEach(v => {
        if (v.name !== keepName) {
          updates[variantKey(group.id, v.name)] = select;
        }
      });
    });
    setNameMergeOverrides(prev => ({ ...prev, ...updates }));
  };

  const nameReplacementMap = useMemo(() => {
    const map: Record<string, string> = {};
    activeNameGroups.forEach(group => {
      const keepName = getKeepVariantName(group);
      group.variants.forEach(v => {
        if (v.name !== keepName && isVariantMarkedForMerge(group, v.name)) {
          map[v.name] = keepName;
        }
      });
    });
    return map;
  }, [activeNameGroups, nameKeepMap, nameMergeOverrides]);

  const totalVariantsToMergeCount = Object.keys(nameReplacementMap).length;

  const pendingNameSongUpdates = useMemo(() => {
    if (activeTab === 'artists') {
      return buildArtistMergeUpdates(songs, nameReplacementMap);
    }
    if (activeTab === 'categories') {
      return buildCategoryMergeUpdates(songs, nameReplacementMap);
    }
    return [];
  }, [activeTab, songs, nameReplacementMap]);

  const handleExecuteNameMerge = async () => {
    if (totalVariantsToMergeCount === 0) return;

    setIsMergingNames(true);
    const totalSteps = pendingNameSongUpdates.length || 1;
    setNameMergeProgress({ current: 0, total: totalSteps });

    try {
      if (activeTab === 'artists') {
        const updates = buildArtistMergeUpdates(songs, nameReplacementMap);
        let done = 0;
        for (const u of updates) {
          await updateSong(u.id, { artist: u.artist });
          done++;
          setNameMergeProgress({ current: done, total: updates.length });
        }
        saveCustomArtists(cleanCustomNameList(getCustomArtists(), nameReplacementMap));
        setLastCleanResult(
          `${totalVariantsToMergeCount} variante(s) d'artiste fusionnée(s) (${updates.length} chant(s) mis à jour).`
        );
      } else if (activeTab === 'categories') {
        const entries = Object.entries(nameReplacementMap);
        let updatedTotal = 0;
        let done = 0;
        for (const [fromName, toName] of entries) {
          const result = await renameLibraryCategory(fromName, toName);
          updatedTotal += result.updatedSongs;
          done++;
          setNameMergeProgress({ current: done, total: entries.length });
        }
        setLastCleanResult(
          `${totalVariantsToMergeCount} catégorie(s) en double fusionnée(s) (${updatedTotal} chant(s) mis à jour).`
        );
      }

      setCustomListVersion(v => v + 1);
      setNameKeepMap({});
      setNameMergeOverrides({});
      setTimeout(() => setLastCleanResult(null), 5000);
    } catch (err) {
      console.error('Erreur lors de la fusion des doublons:', err);
      setLastCleanResult('Une erreur est survenue lors de la fusion.');
    } finally {
      setIsMergingNames(false);
      setNameMergeProgress(null);
      setIsNameConfirmOpen(false);
    }
  };

  return (
    <section
      aria-label="Nettoyage des doublons"
      className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl overflow-hidden transition-colors"
    >
      {/* En-tête de section */}
      <button
        type="button"
        onClick={onToggle}
        disabled={!onToggle}
        aria-expanded={onToggle ? isOpen : undefined}
        className={`w-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 ${
          onToggle ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-[#151518]' : 'cursor-default'
        } transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/40`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <Copy className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Nettoyage des doublons
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400 truncate">
              Détectez et fusionnez les chants, artistes ou catégories en double.
            </p>
          </div>
        </div>

        {onToggle && (
          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 inline-flex items-center gap-1.5 transition-colors`}>
              <span className="hidden sm:inline">{isOpen ? 'Masquer' : 'Afficher'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180 text-rose-600 dark:text-rose-400' : ''}`} />
            </span>
          </div>
        )}
      </button>

      {/* Contenu de la section (pliable sur tous les appareils) */}
      <div className={`p-4 sm:p-5 pt-0 sm:pt-0 ${isOpen ? 'block' : 'hidden'}`}>
        <div className="border-t border-slate-200 dark:border-[#222224] mb-4" />

        {/* Sélecteur de cible : Chants / Artistes / Catégories */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-4 border-b border-slate-200 dark:border-[#222226]">
          <div className="inline-flex items-center bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('songs')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'songs'
                  ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white border border-slate-200 dark:border-[#34343E]'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>Chants</span>
              {duplicateGroups.length > 0 && (
                <span className={`font-mono tabular-nums text-[11px] font-bold ${
                  activeTab === 'songs' ? 'text-rose-600 dark:text-rose-400' : 'text-rose-600/80 dark:text-rose-400/80'
                }`}>
                  {duplicateGroups.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('artists')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'artists'
                  ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white border border-slate-200 dark:border-[#34343E]'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Artistes</span>
              {artistDuplicateGroups.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  {artistDuplicateGroups.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'categories'
                  ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white border border-slate-200 dark:border-[#34343E]'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Catégories</span>
              {categoryDuplicateGroups.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  {categoryDuplicateGroups.length}
                </span>
              )}
            </button>
          </div>

          {/* Critère de détection selon l'onglet */}
          {activeTab === 'songs' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-slate-500 dark:text-gray-400 font-medium">Critère :</span>
              <div className="inline-flex items-center bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCriteria('title_only')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    criteria === 'title_only'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Compare les titres uniquement sans tenir compte de la casse ni des accents"
                >
                  Même titre
                </button>
                <button
                  type="button"
                  onClick={() => setCriteria('title_and_artist')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    criteria === 'title_and_artist'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Compare le titre et l'artiste"
                >
                  Titre & Artiste
                </button>
                <button
                  type="button"
                  onClick={() => setCriteria('similar_content')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    criteria === 'similar_content'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Compare le début des paroles pour détecter les copies identiques"
                >
                  Paroles
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-slate-500 dark:text-gray-400 font-medium">Détection :</span>
              <div className="inline-flex items-center bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setNameMatchMode('exact_norm')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    nameMatchMode === 'exact_norm'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Détecte les différences de majuscules, accents, espaces ou tirets"
                >
                  Même nom
                </button>
                <button
                  type="button"
                  onClick={() => setNameMatchMode('similar')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    nameMatchMode === 'similar'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Inclut les pluriels et légères fautes de frappe"
                >
                  Noms proches
                </button>
              </div>
            </div>
          )}
        </div>

      {/* Notification de résultat */}
      {lastCleanResult && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{lastCleanResult}</span>
        </div>
      )}

      {/* CONTENU ONGLET CHANTS */}
      {activeTab === 'songs' && (
      duplicateGroups.length === 0 ? (
        <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#151518] border border-slate-200 dark:border-[#252528] text-center flex flex-col items-center justify-center">
          <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-2.5">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Aucun doublon détecté
          </h3>
          <p className="text-xs text-slate-600 dark:text-gray-400 max-w-md">
            L'analyse des {songs.length} chants de votre espace n'a révélé aucun titre en double avec le filtre actif.
          </p>
        </div>
      ) : (
        /* État 2 : DOUBLONS TROUVÉS */
        <div className="space-y-4">
          
          {/* Barre d'action supérieure */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#18181A] border border-slate-300 dark:border-[#28282D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-700 dark:text-gray-300 font-medium">
                <strong className="text-rose-600 dark:text-rose-400 font-bold">{totalToDeleteCount}</strong> doublons sélectionnés pour suppression
              </span>
              <span className="text-gray-500">•</span>
              <button
                type="button"
                onClick={() => handleToggleSelectAll(true)}
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
              >
                Tout cocher
              </button>
              <span className="text-slate-500 dark:text-gray-600">|</span>
              <button
                type="button"
                onClick={() => handleToggleSelectAll(false)}
                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
              >
                Tout décocher
              </button>
            </div>

            <div className="flex items-center gap-3">
              {/* Option préservation des listes */}
              <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-gray-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={migrateSetlists}
                  onChange={(e) => setMigrateSetlists(e.target.checked)}
                  className="rounded border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#222] text-blue-600 focus:ring-0 w-3.5 h-3.5"
                />
                <span>Préserver les listes en remplaçant par la version gardée</span>
              </label>

              {/* Bouton de suppression primaire */}
              <button
                type="button"
                disabled={totalToDeleteCount === 0 || isDeleting}
                onClick={() => setIsConfirmModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer {totalToDeleteCount}</span>
              </button>
            </div>
          </div>

          {/* Liste des groupes de doublons */}
          <div className="space-y-3">
            {duplicateGroups.map(group => {
              const keepSongId = getKeepSongId(group);
              const isExpanded = !userCollapsedGroups[group.id];

              return (
                <div
                  key={group.id}
                  className="rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#252528] overflow-hidden"
                >
                  {/* Barre de titre du groupe */}
                  <div
                    onClick={() => setUserCollapsedGroups(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                    className="px-3.5 py-2.5 bg-slate-50 dark:bg-[#18181C] border-b border-slate-200 dark:border-[#222226] flex items-center justify-between cursor-pointer hover:bg-slate-200/70 dark:hover:bg-[#1C1C20] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-5 h-5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                        {group.songs.length}
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">
                          {group.songs[0].title}
                        </span>
                        {group.songs[0].artist && (
                          <span className="text-[11px] text-slate-600 dark:text-gray-400 ml-2">
                            • {group.songs[0].artist}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-600 dark:text-gray-400 hidden sm:inline">
                        1 conservé • {group.songs.length - 1} doublons
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-600 dark:text-gray-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-600 dark:text-gray-400" />
                      )}
                    </div>
                  </div>

                  {/* Versions du groupe */}
                  {isExpanded && (
                    <div className="p-3 space-y-2">
                      {group.songs.map((song) => {
                        const isKept = song.id === keepSongId;
                        const isMarkedForDelete = isSongMarkedForDelete(song.id, group);
                        const isRecommended = song.id === group.recommendedKeepId;
                        const inSetlists = getSongSetlists(song.id);
                        const isPreviewOpen = previewSongId === song.id;

                        return (
                          <div
                            key={song.id}
                            className={`p-2.5 rounded-lg border transition-all ${
                              isKept
                                ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/40'
                                : isMarkedForDelete
                                ? 'bg-rose-50 dark:bg-rose-950/15 border-rose-500/30'
                                : 'bg-slate-50 dark:bg-[#18181A] border-slate-300 dark:border-[#2A2A2E]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              {/* Colonne gauche : infos du chant */}
                              <div className="flex items-start gap-2.5 min-w-0">
                                {/* Choix de conservation */}
                                <button
                                  type="button"
                                  onClick={() => handleSelectSongToKeep(group.id, song.id)}
                                  className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                    isKept
                                      ? 'bg-emerald-500 border-emerald-400 text-black shadow-xs'
                                      : 'border-gray-500 hover:border-gray-300'
                                  }`}
                                  title={isKept ? "Version conservée" : "Cliquer pour conserver cette version"}
                                >
                                  {isKept && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                                </button>

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                                      {song.title}
                                    </span>
                                    {isKept && (
                                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-bold">
                                        À CONSERVER
                                      </span>
                                    )}
                                    {isRecommended && (
                                      <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[9px] font-medium" title="Version la plus complète">
                                        Plus complet
                                      </span>
                                    )}
                                  </div>

                                  {/* Métadonnées */}
                                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-600 dark:text-gray-400 flex-wrap">
                                    {song.artist && <span>Artiste : <strong className="text-slate-700 dark:text-gray-300">{song.artist}</strong></span>}
                                    {song.key && <span>Tonalité : <strong className="text-amber-600 dark:text-amber-400 font-mono">{song.key}</strong></span>}
                                    {song.tempo ? <span>Tempo : <strong className="text-slate-700 dark:text-gray-300">{song.tempo} bpm</strong></span> : null}
                                    <span>Lignes : <strong className="text-slate-700 dark:text-gray-300">{(song.contentChordPro || '').split('\n').length}</strong></span>
                                    {inSetlists.length > 0 && (
                                      <span className="text-cyan-700 dark:text-cyan-400 flex items-center gap-0.5">
                                        <ListMusic className="w-2.5 h-2.5" />
                                        Dans {inSetlists.length} listes
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Colonne droite : Actions */}
                              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                {/* Bouton Aperçu paroles */}
                                <button
                                  type="button"
                                  onClick={() => setPreviewSongId(isPreviewOpen ? null : song.id)}
                                  className="p-1 rounded bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C30] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Aperçu du contenu"
                                >
                                  {isPreviewOpen ? <EyeOff className="w-3 h-3 text-blue-600 dark:text-blue-400" /> : <Eye className="w-3 h-3 text-slate-600 dark:text-gray-400" />}
                                  <span className="hidden sm:inline">Aperçu</span>
                                </button>

                                {/* Checkbox pour marquer pour suppression */}
                                {!isKept && (
                                  <label 
                                    onClick={() => handleToggleSongDelete(song.id, group.id)}
                                    className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                                      isMarkedForDelete
                                        ? 'bg-rose-600/20 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-600/30'
                                        : 'bg-[#EDF1F5] dark:bg-[#222] text-slate-600 dark:text-gray-400 border-slate-300 dark:border-[#333] hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isMarkedForDelete}
                                      onChange={() => {}}
                                      className="hidden"
                                    />
                                    <Trash2 className="w-3 h-3" />
                                    <span>{isMarkedForDelete ? 'Supprimer' : 'Ignorer'}</span>
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Tiroir d'aperçu paroles / accords */}
                            {isPreviewOpen && (
                              <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-[#26262B] text-xs font-mono text-slate-700 dark:text-gray-300 bg-white dark:bg-[#0E0E10] p-2.5 rounded-md max-h-48 overflow-y-auto leading-relaxed whitespace-pre-wrap select-text">
                                {song.contentChordPro || 'Aucun contenu'}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      ))}

      {/* CONTENU ONGLET ARTISTES / CATÉGORIES */}
      {(activeTab === 'artists' || activeTab === 'categories') && (
        activeNameGroups.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#151518] border border-slate-200 dark:border-[#252528] text-center flex flex-col items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-2.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              {activeTab === 'artists'
                ? "Aucun doublon d'artiste détecté"
                : 'Aucune catégorie en double détectée'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-gray-400 max-w-md">
              L'analyse de {activeUniqueCount} {activeTab === 'artists' ? 'artistes' : 'catégories'} sur {songs.length} chants n'a révélé aucune variante en double avec ce critère.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Barre d'action supérieure */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#18181A] border border-slate-300 dark:border-[#28282D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-700 dark:text-gray-300 font-medium">
                  <strong className="text-amber-600 dark:text-amber-400 font-bold">{totalVariantsToMergeCount}</strong> variante(s) sélectionnée(s) pour fusion
                </span>
                <span className="text-gray-500">•</span>
                <button
                  type="button"
                  onClick={() => handleToggleSelectAllVariants(true)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                >
                  Tout cocher
                </button>
                <span className="text-slate-500 dark:text-gray-600">|</span>
                <button
                  type="button"
                  onClick={() => handleToggleSelectAllVariants(false)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
                >
                  Tout décocher
                </button>
              </div>

              <button
                type="button"
                disabled={totalVariantsToMergeCount === 0 || isMergingNames}
                onClick={() => setIsNameConfirmOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Fusionner {totalVariantsToMergeCount}</span>
              </button>
            </div>

            {/* Groupes de variantes */}
            <div className="space-y-3">
              {activeNameGroups.map(group => {
                const keepName = getKeepVariantName(group);
                const isExpanded = !nameCollapsedGroups[group.id];

                return (
                  <div
                    key={group.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#252528] overflow-hidden"
                  >
                    <div
                      onClick={() => setNameCollapsedGroups(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                      className="px-3.5 py-2.5 bg-slate-50 dark:bg-[#18181C] border-b border-slate-200 dark:border-[#222226] flex items-center justify-between cursor-pointer hover:bg-slate-200/70 dark:hover:bg-[#1C1C20] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-5 h-5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                          {group.variants.length}
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                          {keepName}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-slate-600 dark:text-gray-400 hidden sm:inline">
                          1 conservé • {group.variants.length - 1} variante(s)
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-600 dark:text-gray-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-600 dark:text-gray-400" />
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-3 space-y-2">
                        {group.variants.map(variant => {
                          const isKept = variant.name === keepName;
                          const isMarked = isVariantMarkedForMerge(group, variant.name);
                          const isRecommended = variant.name === group.recommendedKeepName;

                          return (
                            <div
                              key={variant.name}
                              className={`p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                                isKept
                                  ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/40'
                                  : isMarked
                                  ? 'bg-rose-50 dark:bg-rose-950/15 border-rose-500/30'
                                  : 'bg-slate-50 dark:bg-[#18181A] border-slate-300 dark:border-[#2A2A2E]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handleSelectKeepVariant(group.id, variant.name)}
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                    isKept
                                      ? 'bg-emerald-500 border-emerald-400 text-black shadow-xs'
                                      : 'border-gray-500 hover:border-gray-300'
                                  }`}
                                  title={isKept ? 'Nom conservé' : 'Cliquer pour conserver cette écriture'}
                                >
                                  {isKept && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                                </button>

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                                      {variant.name}
                                    </span>
                                    {isKept && (
                                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-bold">
                                        À CONSERVER
                                      </span>
                                    )}
                                    {isRecommended && (
                                      <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[9px] font-medium">
                                        Recommandé
                                      </span>
                                    )}
                                    {variant.isDefault && (
                                      <span className="px-1.5 py-0.2 rounded bg-[#EDF1F5] dark:bg-[#222226] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#333] text-[9px]">
                                        Par défaut
                                      </span>
                                    )}
                                    {variant.isCustom && (
                                      <span className="px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-[9px]">
                                        Personnalisée
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-600 dark:text-gray-400 mt-0.5">
                                    Utilisé sur <strong className="text-slate-700 dark:text-gray-300">{variant.songCount}</strong> chant{variant.songCount > 1 ? 's' : ''}
                                  </div>
                                </div>
                              </div>

                              {!isKept && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleVariantMerge(group.id, variant.name)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                                    isMarked
                                      ? 'bg-rose-600/20 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-600/30'
                                      : 'bg-[#EDF1F5] dark:bg-[#222] text-slate-600 dark:text-gray-400 border-slate-300 dark:border-[#333] hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  <GitMerge className="w-3 h-3" />
                                  <span>{isMarked ? 'Fusionner' : 'Ignorer'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* MODAL DE CONFIRMATION DE SUPPRESSION */}
      {isConfirmModalOpen && (
        <div 
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirmer la suppression des doublons
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-gray-400">
                  Cette action retirera définitivement les versions sélectionnées.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#252528] text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                <span>Chants à supprimer :</span>
                <strong className="text-rose-600 dark:text-rose-400 font-bold">{totalToDeleteCount} chants</strong>
              </div>
              <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                <span>Groupes nettoyés :</span>
                <strong className="text-slate-900 dark:text-white font-bold">{duplicateGroups.length} groupes</strong>
              </div>
              {migrateSetlists && (
                <div className="pt-2 border-t border-slate-200 dark:border-[#202024] text-[11px] text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 shrink-0" />
                  <span>Les listes contenant des doublons seront automatiquement mises à jour avec la version conservée.</span>
                </div>
              )}
            </div>

            {isDeleting && deleteProgress && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-gray-400 font-mono">
                  <span>Suppression en cours...</span>
                  <span>{deleteProgress.current} / {deleteProgress.total}</span>
                </div>
                <div className="w-full h-1.5 bg-[#EDF1F5] dark:bg-[#252528] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-rose-500 transition-all duration-150"
                    style={{ width: `${(deleteProgress.current / deleteProgress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsConfirmModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222] hover:bg-slate-200 dark:hover:bg-[#28282D] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] text-xs font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleExecuteDelete}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Suppression...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirmer la suppression</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMATION DE FUSION ARTISTES / CATÉGORIES */}
      {isNameConfirmOpen && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
                <GitMerge className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirmer la fusion des {activeTab === 'artists' ? 'artistes' : 'catégories'}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-gray-400">
                  Les variantes sélectionnées seront remplacées par le nom conservé sur tous les chants concernés.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#252528] text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                <span>Variantes fusionnées :</span>
                <strong className="text-rose-600 dark:text-rose-400 font-bold">{totalVariantsToMergeCount}</strong>
              </div>
              <div className="flex items-center justify-between text-slate-700 dark:text-gray-300">
                <span>Chants mis à jour :</span>
                <strong className="text-slate-900 dark:text-white font-bold">{pendingNameSongUpdates.length}</strong>
              </div>
            </div>

            {isMergingNames && nameMergeProgress && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-gray-400 font-mono">
                  <span>Mise à jour en cours...</span>
                  <span>{nameMergeProgress.current} / {nameMergeProgress.total}</span>
                </div>
                <div className="w-full h-1.5 bg-[#EDF1F5] dark:bg-[#252528] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-150"
                    style={{ width: `${(nameMergeProgress.current / Math.max(1, nameMergeProgress.total)) * 100}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isMergingNames}
                onClick={() => setIsNameConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222] hover:bg-slate-200 dark:hover:bg-[#28282D] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#333] text-xs font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isMergingNames}
                onClick={handleExecuteNameMerge}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
              >
                {isMergingNames ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Fusion...</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>Confirmer la fusion</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
    </section>
  );
};
