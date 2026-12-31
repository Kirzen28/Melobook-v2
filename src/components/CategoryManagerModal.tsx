import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { canAutoFocusSearch } from '../utils/autoFocusUtils';
import {
  X,
  Plus,
  Trash2,
  Tag,
  Check,
  RotateCcw,
  Sparkles,
  Search,
  Pencil,
  ShieldAlert,
  Loader2,
  Lock
} from 'lucide-react';
import {
  DEFAULT_CATEGORY_SUGGESTIONS,
  MAX_CATEGORY_LENGTH,
  collectExcludedTagUsage,
  getExcludedTagReason,
  normalizeCategoryKey
} from '../utils/categoryUtils';
import {
  collectCategoryVariants,
  findNameDuplicateGroups
} from '../utils/duplicateUtils';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { useModalEscape } from '../hooks/useModalEscape';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCategories?: string[];
  onToggleCategory?: (cat: string) => void;
  onCategoriesChanged?: () => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  onClose,
  selectedCategories = [],
  onToggleCategory,
  onCategoriesChanged
}) => {
  const {
    songs,
    canManageSongs,
    libraryCustomCategories,
    libraryHiddenCategories,
    songCategoriesConfig,
    createLibraryCategory,
    renameLibraryCategory,
    deleteLibraryCategory,
    restoreDefaultLibraryCategories,
    cleanExcludedTagsFromSongs
  } = useApp();

  const [newCatName, setNewCatName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null);
  const [isConfirmingClean, setIsConfirmingClean] = useState(false);
  const [isConfirmingDedup, setIsConfirmingDedup] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const excludedTags = songCategoriesConfig.excludedTags;

  useModalEscape(
    isOpen,
    () => {
      if (editingCategory) {
        setEditingCategory(null);
        setEditingValue('');
      } else if (deletingCategory) {
        setDeletingCategory(null);
      } else if (isConfirmingClean) {
        setIsConfirmingClean(false);
      } else if (isConfirmingDedup) {
        setIsConfirmingDedup(false);
      } else {
        onClose();
      }
    },
    isBusy
  );

  // Aggregate all unique categories and song counts
  const allCategories = useMemo(() => {
    const map = new Map<string, { name: string; count: number; isCustom: boolean; isDefault: boolean; excludedReason: 'version' | 'list' | null }>();

    const hiddenKeys = new Set(libraryHiddenCategories.map(normalizeCategoryKey));
    const customKeys = new Set(libraryCustomCategories.map(normalizeCategoryKey));

    DEFAULT_CATEGORY_SUGGESTIONS.forEach(c => {
      const key = normalizeCategoryKey(c);
      if (!hiddenKeys.has(key)) {
        map.set(key, {
          name: c,
          count: 0,
          isCustom: customKeys.has(key),
          isDefault: true,
          excludedReason: getExcludedTagReason(c, excludedTags)
        });
      }
    });

    libraryCustomCategories.forEach(c => {
      const key = normalizeCategoryKey(c);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: c,
          count: 0,
          isCustom: true,
          isDefault: false,
          excludedReason: getExcludedTagReason(c, excludedTags)
        });
      } else {
        existing.isCustom = true;
      }
    });

    songs.forEach(s => {
      s.tags?.forEach(t => {
        const trimmed = t?.trim();
        if (!trimmed) return;
        const key = normalizeCategoryKey(trimmed);
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            name: trimmed,
            count: 1,
            isCustom: false,
            isDefault: false,
            excludedReason: getExcludedTagReason(trimmed, excludedTags)
          });
        } else {
          existing.count += 1;
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count && (a.count === 0 || b.count === 0)) {
        return b.count - a.count;
      }
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    });
  }, [songs, libraryCustomCategories, libraryHiddenCategories, excludedTags]);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return allCategories;
    return allCategories.filter(c => includesIgnoreAccents(c.name, searchQuery));
  }, [allCategories, searchQuery]);

  const excludedUsage = useMemo(
    () => collectExcludedTagUsage(songs, excludedTags),
    [songs, excludedTags]
  );

  const duplicateGroups = useMemo(() => {
    const map = collectCategoryVariants(
      songs,
      libraryCustomCategories,
      DEFAULT_CATEGORY_SUGGESTIONS,
      libraryHiddenCategories
    );
    return findNameDuplicateGroups(map, 'similar', 'cat');
  }, [songs, libraryCustomCategories, libraryHiddenCategories]);

  const duplicateCount = useMemo(
    () => duplicateGroups.reduce((sum, g) => sum + (g.variants.length - 1), 0),
    [duplicateGroups]
  );

  const showFeedback = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const handleAddCategory = async () => {
    if (!canManageSongs || isBusy) return;
    const trimmed = newCatName.trim().slice(0, MAX_CATEGORY_LENGTH);
    if (!trimmed) return;

    const reason = getExcludedTagReason(trimmed, excludedTags);
    if (reason) {
      showFeedback(
        reason === 'version'
          ? `"${trimmed}" correspond à une étiquette de version exclue automatiquement.`
          : `"${trimmed}" fait partie de la liste globale des catégories exclues.`,
        'error'
      );
      return;
    }

    const exists = allCategories.some(c => normalizeCategoryKey(c.name) === normalizeCategoryKey(trimmed));
    setIsBusy(true);
    try {
      const ok = await createLibraryCategory(trimmed);
      if (ok) {
        setNewCatName('');
        showFeedback(
          exists ? `La catégorie "${trimmed}" existe déjà.` : `Catégorie "${trimmed}" créée et synchronisée !`,
          exists ? 'info' : 'success'
        );
        onCategoriesChanged?.();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartEdit = (catName: string) => {
    setDeletingCategory(null);
    setEditingCategory(catName);
    setEditingValue(catName);
  };

  const handleConfirmRename = async (oldName: string) => {
    if (!canManageSongs || isBusy) return;
    const trimmed = editingValue.trim().slice(0, MAX_CATEGORY_LENGTH);
    if (!trimmed) return;
    if (trimmed === oldName) {
      setEditingCategory(null);
      setEditingValue('');
      return;
    }

    setIsBusy(true);
    try {
      const result = await renameLibraryCategory(oldName, trimmed);
      if (result.ok) {
        setEditingCategory(null);
        setEditingValue('');
        showFeedback(
          result.updatedSongs > 0
            ? `"${oldName}" renommée en "${trimmed}" (${result.updatedSongs} chant${result.updatedSongs > 1 ? 's' : ''} mis à jour).`
            : `"${oldName}" renommée en "${trimmed}".`
        );
        onCategoriesChanged?.();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const confirmDeleteCategory = async (catName: string, removeTagFromSongs: boolean) => {
    if (!canManageSongs || isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteLibraryCategory(catName, removeTagFromSongs);
      if (result.ok) {
        setDeletingCategory(null);
        showFeedback(
          result.updatedSongs > 0
            ? `Catégorie "${catName}" supprimée (${result.updatedSongs} chant${result.updatedSongs > 1 ? 's' : ''} mis à jour).`
            : `Catégorie "${catName}" retirée.`
        );
        onCategoriesChanged?.();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!canManageSongs || isBusy) return;
    setIsBusy(true);
    try {
      await restoreDefaultLibraryCategories();
      showFeedback('Catégories par défaut restaurées.');
      onCategoriesChanged?.();
    } finally {
      setIsBusy(false);
    }
  };

  const handleCleanExcluded = async () => {
    if (!canManageSongs || isBusy) return;
    setIsBusy(true);
    try {
      const result = await cleanExcludedTagsFromSongs();
      setIsConfirmingClean(false);
      if (result.cleanedSongs > 0) {
        showFeedback(
          `${result.removedOccurrences} fausse(s) catégorie(s) supprimée(s) sur ${result.cleanedSongs} chant${result.cleanedSongs > 1 ? 's' : ''}.`
        );
        onCategoriesChanged?.();
      } else {
        showFeedback('Aucune fausse catégorie détectée.', 'info');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveDuplicates = async () => {
    if (!canManageSongs || isBusy || duplicateGroups.length === 0) return;
    setIsBusy(true);
    try {
      let merged = 0;
      let updatedSongs = 0;
      for (const group of duplicateGroups) {
        for (const variant of group.variants) {
          if (variant.name === group.recommendedKeepName) continue;
          const result = await renameLibraryCategory(variant.name, group.recommendedKeepName);
          if (result.ok) {
            merged += 1;
            updatedSongs += result.updatedSongs;
            if (selectedCategories.includes(variant.name)) onToggleCategory?.(variant.name);
          }
        }
      }
      setIsConfirmingDedup(false);
      showFeedback(
        merged > 0
          ? `${merged} doublon${merged > 1 ? 's' : ''} fusionné${merged > 1 ? 's' : ''} (${updatedSongs} chant${updatedSongs > 1 ? 's' : ''} mis à jour).`
          : 'Aucun doublon à supprimer.',
        merged > 0 ? 'success' : 'info'
      );
      onCategoriesChanged?.();
    } finally {
      setIsBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-manager-modal-title"
      onClick={() => {
        if (!isBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        className="bg-white dark:bg-[#111113] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between bg-slate-50 dark:bg-[#151518]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="category-manager-modal-title" className="font-bold text-sm text-slate-900 dark:text-white truncate">
                Gestion des Catégories
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                Partagées avec tout l’espace • Créer, renommer, supprimer ou nettoyer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Fermer la gestion des catégories"
            className="h-8 w-8 flex items-center justify-center rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#2A2A30] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback Alert banner */}
        {feedbackMsg && (
          <div
            className={`px-4 py-2 text-xs font-medium border-b flex items-center gap-2 ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300'
                : feedbackMsg.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/40 text-rose-700 dark:text-rose-300'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800/40 text-blue-700 dark:text-blue-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Read-only notice for members without chants/admin access */}
          {!canManageSongs && (
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-[#18181B] border border-slate-300 dark:border-[#2C2C32] flex items-center gap-2 text-xs text-slate-700 dark:text-gray-300">
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Mode lecture seule : l&apos;accès Membre ou Admin est requis pour modifier les catégories.</span>
            </div>
          )}

          {/* Cleanup banner for excluded / auto-version tags already present on songs */}
          {canManageSongs && excludedUsage.affectedSongs.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {excludedUsage.totalRemovedOccurrences} fausse{excludedUsage.totalRemovedOccurrences > 1 ? 's' : ''} catégorie{excludedUsage.totalRemovedOccurrences > 1 ? 's' : ''} détectée{excludedUsage.totalRemovedOccurrences > 1 ? 's' : ''} sur {excludedUsage.affectedSongs.length} chant{excludedUsage.affectedSongs.length > 1 ? 's' : ''}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {excludedUsage.removedTagCounts.slice(0, 8).map(item => (
                      <span
                        key={item.name}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-white dark:bg-[#141416] border border-amber-300 dark:border-amber-700/50 text-amber-800 dark:text-amber-200"
                      >
                        <span>{item.name}</span>
                        <span className="text-amber-600/80 dark:text-amber-400/80">×{item.count}</span>
                      </span>
                    ))}
                    {excludedUsage.removedTagCounts.length > 8 && (
                      <span className="px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                        +{excludedUsage.removedTagCounts.length - 8}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isConfirmingClean ? (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <span className="text-[11px] text-amber-900 dark:text-amber-200 mr-auto">Confirmer la suppression ?</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsConfirmingClean(false)}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#2A2A30] border border-slate-300 dark:border-[#3A3A40] text-slate-700 dark:text-gray-200 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleCleanExcluded}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-50 border border-amber-700/40 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Nettoyer maintenant</span>
                  </button>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsConfirmingClean(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-50 border border-amber-700/40 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Nettoyer les chants existants</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Duplicate categories detector banner */}
          {canManageSongs && duplicateGroups.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {duplicateCount} doublon{duplicateCount > 1 ? 's' : ''} de catégorie détecté{duplicateCount > 1 ? 's' : ''} ({duplicateGroups.length} groupe{duplicateGroups.length > 1 ? 's' : ''})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {duplicateGroups.slice(0, 6).map(group => {
                      const others = group.variants
                        .filter(v => v.name !== group.recommendedKeepName)
                        .map(v => v.name)
                        .join(', ');
                      return (
                        <span
                          key={group.id}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-white dark:bg-[#141416] border border-amber-300 dark:border-amber-700/50 text-amber-800 dark:text-amber-200"
                        >
                          <span>{others}</span>
                          <span className="opacity-60">→</span>
                          <span className="font-semibold">{group.recommendedKeepName}</span>
                        </span>
                      );
                    })}
                    {duplicateGroups.length > 6 && (
                      <span className="px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                        +{duplicateGroups.length - 6}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isConfirmingDedup ? (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <span className="text-[11px] text-amber-900 dark:text-amber-200 mr-auto">Fusionner vers les noms recommandés ?</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsConfirmingDedup(false)}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#2A2A30] border border-slate-300 dark:border-[#3A3A40] text-slate-700 dark:text-gray-200 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleRemoveDuplicates()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-50 border border-amber-700/40 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Confirmer</span>
                  </button>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsConfirmingDedup(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-50 border border-amber-700/40 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer les doublons</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Create / Add Section */}
          {canManageSongs && (
            <div className="p-3 bg-slate-50 dark:bg-[#161619] rounded-lg border border-slate-200 dark:border-[#262629] space-y-2">
              <label className="block text-xs font-semibold text-slate-800 dark:text-gray-200">
                Ajouter une nouvelle catégorie
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={MAX_CATEGORY_LENGTH}
                    placeholder="Ex: Évangélisation, Psaume, Sainte Cène..."
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                    autoFocus={canAutoFocusSearch()}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCategory}
                  disabled={!newCatName.trim() || isBusy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed border border-blue-500/40 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer</span>
                </button>
              </div>
            </div>
          )}

          {/* Search bar inside list */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrer les catégories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#161619] border border-slate-300 dark:border-[#2A2A2D] rounded-md pl-8 pr-8 py-1.5 text-xs text-slate-800 dark:text-gray-200 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer le filtre"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded bg-[#EDF1F5] dark:bg-[#222226] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-gray-400 whitespace-nowrap">
              {filteredCategories.length} catégorie{filteredCategories.length > 1 ? 's' : ''}
            </div>
          </div>

          {/* Categories List */}
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {filteredCategories.length === 0 ? (
              <div className="py-6 text-center text-gray-500 text-xs bg-slate-50/40 dark:bg-[#161619]/40 rounded-lg border border-slate-200 dark:border-[#222224]">
                Aucune catégorie trouvée.
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const isSelected = selectedCategories.includes(cat.name);
                const isDeleting = deletingCategory === cat.name;
                const isEditing = editingCategory === cat.name;

                return (
                  <div
                    key={cat.name}
                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border transition-all ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-500/40 text-blue-700 dark:text-blue-200'
                        : cat.excludedReason
                        ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/40 text-slate-800 dark:text-gray-200'
                        : 'bg-slate-50 dark:bg-[#161619] border-slate-200 dark:border-[#262629] text-slate-800 dark:text-gray-200 hover:border-slate-400 dark:hover:border-[#333]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          maxLength={MAX_CATEGORY_LENGTH}
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmRename(cat.name);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingCategory(null);
                              setEditingValue('');
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 bg-white dark:bg-[#1C1C1E] border border-blue-500 rounded-md px-2 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={!editingValue.trim() || isBusy}
                          onClick={() => handleConfirmRename(cat.name)}
                          aria-label="Valider le renommage"
                          className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 border border-emerald-500/40 text-white transition-colors cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingCategory(null);
                            setEditingValue('');
                          }}
                          aria-label="Annuler le renommage"
                          className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C32] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0 pr-1 flex-wrap">
                          {onToggleCategory && (
                            <button
                              type="button"
                              onClick={() => onToggleCategory(cat.name)}
                              className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-600 border-blue-500 text-white'
                                  : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E] text-transparent hover:border-gray-300'
                              }`}
                              title={isSelected ? 'Retirer du filtre actif' : 'Ajouter au filtre actif'}
                            >
                              <Check className="w-3 h-3 stroke-[2.5]" />
                            </button>
                          )}

                          <span className="text-xs font-medium truncate">{cat.name}</span>

                          {cat.count > 0 ? (
                            <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-white dark:bg-[#0E0E10] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#222224] shrink-0">
                              {cat.count} {cat.count > 1 ? 'chants' : 'chant'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-gray-500 shrink-0 italic">
                              inutilisée
                            </span>
                          )}

                          {cat.isCustom && (
                            <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded border border-blue-300 dark:border-blue-800/30 shrink-0">
                              Perso
                            </span>
                          )}

                          {cat.excludedReason && (
                            <span className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700/50 shrink-0">
                              {cat.excludedReason === 'version' ? 'Version auto' : 'Exclue'}
                            </span>
                          )}
                        </div>

                        {/* Action buttons */}
                        {canManageSongs && (
                          <div className="flex items-center gap-1 shrink-0">
                            {isDeleting ? (
                              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-md border border-rose-300 dark:border-rose-800/50 animate-in fade-in">
                                {cat.count > 0 ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => confirmDeleteCategory(cat.name, true)}
                                      className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 border border-rose-500/40 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                      title="Retirer de la liste et de tous les chants"
                                    >
                                      Tout retirer
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => confirmDeleteCategory(cat.name, false)}
                                      className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#2A2A30] border border-slate-300 dark:border-[#3A3A40] text-slate-700 dark:text-gray-200 text-[10px] font-medium transition-colors cursor-pointer"
                                      title="Masquer sans retirer des chants"
                                    >
                                      Liste seule
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => confirmDeleteCategory(cat.name, false)}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 border border-rose-500/40 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                  >
                                    Supprimer
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setDeletingCategory(null)}
                                  className="px-1.5 py-0.5 rounded bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#333] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-[10px] transition-colors cursor-pointer"
                                >
                                  Non
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleStartEdit(cat.name)}
                                  className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#303036] text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400/60 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
                                  title={`Renommer "${cat.name}"`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setEditingCategory(null);
                                    setDeletingCategory(cat.name);
                                  }}
                                  className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#303036] text-slate-600 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-400 hover:border-rose-400/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                  title={`Retirer la catégorie "${cat.name}"`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Reset suggestions option */}
          {canManageSongs && libraryHiddenCategories.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500">
                {libraryHiddenCategories.length} catégorie{libraryHiddenCategories.length > 1 ? 's' : ''} par défaut masquée{libraryHiddenCategories.length > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleResetDefaults}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 border border-blue-300 dark:border-blue-800/50 text-[11px] font-medium text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurer par défaut</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-[#151518] border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
          <span className="text-[11px] text-gray-500 truncate">
            Synchronisé en temps réel pour tout l’espace
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222226] hover:bg-slate-200 dark:hover:bg-[#2C2C30] text-slate-800 dark:text-gray-200 text-xs font-semibold border border-slate-300 dark:border-[#333] transition-colors cursor-pointer shrink-0"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
