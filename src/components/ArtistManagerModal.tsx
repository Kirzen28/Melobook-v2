import React, { useMemo, useState } from 'react';
import { Check, Loader2, Lock, Pencil, Search, ShieldAlert, Sparkles, Trash2, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_ARTIST_SUGGESTIONS, getCustomArtists, saveCustomArtists } from '../utils/artistUtils';
import { canAutoFocusSearch } from '../utils/autoFocusUtils';
import {
  buildArtistMergeUpdates,
  cleanCustomNameList,
  collectArtistVariants,
  findNameDuplicateGroups,
} from '../utils/duplicateUtils';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { useModalEscape } from '../hooks/useModalEscape';

const MAX_ARTIST_LENGTH = 100;

const normalizeArtistKey = (name: string) => name.trim().toLowerCase();

interface ArtistManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedAuthors?: string[];
  onToggleAuthor?: (author: string) => void;
}

export const ArtistManagerModal: React.FC<ArtistManagerModalProps> = ({
  isOpen,
  onClose,
  selectedAuthors = [],
  onToggleAuthor,
}) => {
  const { songs, canManageSongs, updateSong } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingArtist, setEditingArtist] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [deletingArtist, setDeletingArtist] = useState<string | null>(null);
  const [isConfirmingDedup, setIsConfirmingDedup] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  useModalEscape(
    isOpen,
    () => {
      if (editingArtist) {
        setEditingArtist(null);
        setEditingValue('');
      } else if (deletingArtist) {
        setDeletingArtist(null);
      } else if (isConfirmingDedup) {
        setIsConfirmingDedup(false);
      } else {
        onClose();
      }
    },
    isBusy
  );

  const allArtists = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const song of songs) {
      const trimmed = song.artist?.trim();
      if (!trimmed) continue;
      const key = normalizeArtistKey(trimmed);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { name: trimmed, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
    );
  }, [songs]);

  const filteredArtists = useMemo(() => {
    if (!searchQuery.trim()) return allArtists;
    return allArtists.filter(a => includesIgnoreAccents(a.name, searchQuery));
  }, [allArtists, searchQuery]);

  const duplicateGroups = useMemo(() => {
    const map = collectArtistVariants(songs, getCustomArtists(), DEFAULT_ARTIST_SUGGESTIONS);
    return findNameDuplicateGroups(map, 'similar', 'artist');
  }, [songs]);

  const duplicateCount = useMemo(
    () => duplicateGroups.reduce((sum, g) => sum + (g.variants.length - 1), 0),
    [duplicateGroups]
  );

  const showFeedback = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const commitArtistPatches = async (patches: Array<{ id: string; artist: string }>): Promise<number> => {
    let updated = 0;
    for (const patch of patches) {
      const ok = await updateSong(patch.id, { artist: patch.artist });
      if (ok) updated += 1;
    }
    return updated;
  };

  const batchUpdateArtist = async (oldName: string, nextValue: string): Promise<number> => {
    const oldKey = normalizeArtistKey(oldName);
    const patches = songs
      .filter(s => s.artist && normalizeArtistKey(s.artist) === oldKey)
      .map(s => ({ id: s.id, artist: nextValue }));
    return commitArtistPatches(patches);
  };

  const handleRemoveDuplicates = async () => {
    if (!canManageSongs || isBusy || duplicateGroups.length === 0) return;
    const replacementMap: Record<string, string> = {};
    for (const group of duplicateGroups) {
      for (const variant of group.variants) {
        if (variant.name !== group.recommendedKeepName) {
          replacementMap[variant.name] = group.recommendedKeepName;
        }
      }
    }
    const mergedCount = Object.keys(replacementMap).length;
    if (mergedCount === 0) return;

    setIsBusy(true);
    try {
      const patches = buildArtistMergeUpdates(songs, replacementMap);
      const updated = await commitArtistPatches(patches);
      saveCustomArtists(cleanCustomNameList(getCustomArtists(), replacementMap));
      for (const oldName of Object.keys(replacementMap)) {
        if (selectedAuthors.includes(oldName)) onToggleAuthor?.(oldName);
      }
      setIsConfirmingDedup(false);
      showFeedback(
        updated > 0
          ? `${mergedCount} doublon${mergedCount > 1 ? 's' : ''} fusionné${mergedCount > 1 ? 's' : ''} (${updated} chant${updated > 1 ? 's' : ''} mis à jour).`
          : 'Aucun chant mis à jour.',
        updated > 0 ? 'success' : 'error'
      );
    } catch {
      showFeedback('Erreur lors de la suppression des doublons.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmRename = async (oldName: string) => {
    if (!canManageSongs || isBusy) return;
    const trimmed = editingValue.trim().slice(0, MAX_ARTIST_LENGTH);
    if (!trimmed) return;
    if (trimmed === oldName) {
      setEditingArtist(null);
      setEditingValue('');
      return;
    }

    const isMerge =
      normalizeArtistKey(trimmed) !== normalizeArtistKey(oldName) &&
      allArtists.some(a => normalizeArtistKey(a.name) === normalizeArtistKey(trimmed));

    setIsBusy(true);
    try {
      const updated = await batchUpdateArtist(oldName, trimmed);
      setEditingArtist(null);
      setEditingValue('');
      if (selectedAuthors.includes(oldName)) onToggleAuthor?.(oldName);
      showFeedback(
        updated > 0
          ? isMerge
            ? `"${oldName}" fusionné dans "${trimmed}" (${updated} chant${updated > 1 ? 's' : ''} mis à jour).`
            : `"${oldName}" renommé en "${trimmed}" (${updated} chant${updated > 1 ? 's' : ''} mis à jour).`
          : 'Impossible de renommer cet artiste.',
        updated > 0 ? 'success' : 'error'
      );
    } catch {
      showFeedback('Impossible de renommer cet artiste.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async (artistName: string) => {
    if (!canManageSongs || isBusy) return;
    setIsBusy(true);
    try {
      const updated = await batchUpdateArtist(artistName, '');
      setDeletingArtist(null);
      if (selectedAuthors.includes(artistName)) onToggleAuthor?.(artistName);
      showFeedback(
        updated > 0
          ? `Artiste "${artistName}" retiré de ${updated} chant${updated > 1 ? 's' : ''}.`
          : 'Impossible de retirer cet artiste.',
        updated > 0 ? 'success' : 'error'
      );
    } catch {
      showFeedback('Impossible de retirer cet artiste.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="artist-manager-modal-title"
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
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="artist-manager-modal-title" className="font-bold text-sm text-slate-900 dark:text-white truncate">
                Gestion des Artistes
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                Renommer, fusionner (même nom) ou retirer des chants
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Fermer la gestion des artistes"
            className="h-8 w-8 flex items-center justify-center rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#2A2A30] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback banner */}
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

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {!canManageSongs && (
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-[#18181B] border border-slate-300 dark:border-[#2C2C32] flex items-center gap-2 text-xs text-slate-700 dark:text-gray-300">
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Mode lecture seule : l&apos;accès Membre ou Admin est requis pour modifier les artistes.</span>
            </div>
          )}

          {/* Duplicate artists detector banner */}
          {canManageSongs && duplicateGroups.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {duplicateCount} doublon{duplicateCount > 1 ? 's' : ''} d&apos;artiste détecté{duplicateCount > 1 ? 's' : ''} ({duplicateGroups.length} groupe{duplicateGroups.length > 1 ? 's' : ''})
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

          {/* Search bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrer les artistes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus={canAutoFocusSearch()}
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
              {filteredArtists.length} artiste{filteredArtists.length > 1 ? 's' : ''}
            </div>
          </div>

          {/* Artists list */}
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {filteredArtists.length === 0 ? (
              <div className="py-6 text-center text-gray-500 text-xs bg-slate-50/40 dark:bg-[#161619]/40 rounded-lg border border-slate-200 dark:border-[#222224]">
                Aucun artiste trouvé.
              </div>
            ) : (
              filteredArtists.map((artist) => {
                const isSelected = selectedAuthors.includes(artist.name);
                const isEditing = editingArtist === artist.name;
                const isDeleting = deletingArtist === artist.name;

                return (
                  <div
                    key={artist.name}
                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border transition-all ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-500/40 text-blue-700 dark:text-blue-200'
                        : 'bg-slate-50 dark:bg-[#161619] border-slate-200 dark:border-[#262629] text-slate-800 dark:text-gray-200 hover:border-slate-400 dark:hover:border-[#333]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          maxLength={MAX_ARTIST_LENGTH}
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleConfirmRename(artist.name);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingArtist(null);
                              setEditingValue('');
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 bg-white dark:bg-[#1C1C1E] border border-blue-500 rounded-md px-2 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={!editingValue.trim() || isBusy}
                          onClick={() => void handleConfirmRename(artist.name)}
                          aria-label="Valider le renommage"
                          className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 border border-emerald-500/40 text-white transition-colors cursor-pointer shrink-0"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingArtist(null);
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
                          {onToggleAuthor && (
                            <button
                              type="button"
                              onClick={() => onToggleAuthor(artist.name)}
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

                          <span className="text-xs font-medium truncate">{artist.name}</span>

                          <span className="text-[10px] text-slate-600 dark:text-gray-400 bg-white dark:bg-[#0E0E10] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#222224] shrink-0">
                            {artist.count} {artist.count > 1 ? 'chants' : 'chant'}
                          </span>
                        </div>

                        {canManageSongs && (
                          <div className="flex items-center gap-1 shrink-0">
                            {isDeleting ? (
                              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-md border border-rose-300 dark:border-rose-800/50 animate-in fade-in">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmDelete(artist.name)}
                                  className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 border border-rose-500/40 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                  title="Retirer cet artiste de tous les chants concernés"
                                >
                                  Retirer
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setDeletingArtist(null)}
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
                                  onClick={() => {
                                    setDeletingArtist(null);
                                    setEditingArtist(artist.name);
                                    setEditingValue(artist.name);
                                  }}
                                  className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#303036] text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400/60 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
                                  title={`Renommer ou fusionner "${artist.name}"`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setEditingArtist(null);
                                    setDeletingArtist(artist.name);
                                  }}
                                  className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E22] border border-slate-300 dark:border-[#303036] text-slate-600 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-400 hover:border-rose-400/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                  title={`Retirer l'artiste "${artist.name}" des chants`}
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
