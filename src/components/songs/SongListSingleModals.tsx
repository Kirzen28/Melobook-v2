import React from 'react';
import { Setlist, Song, UserProfile } from '../../types';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../../utils/chordUtils';
import { LanguageVersionModal } from '../LanguageVersionModal';
import { SongImportModal } from '../SongImportModal';
import { ArrowUpDown, Calendar, Check, CheckSquare, Clock, ListPlus, Music, Plus, RotateCcw, Search, Sparkles, Square, Tag, Trash2, X } from 'lucide-react';

export interface SongListSingleModalsProps {
  addToSetlistSong: Song | null;
  allCategoriesWithCounts: any;
  currentUser: UserProfile | null;
  deletingCatName: string | null;
  existingSongIdsSet: any;
  filteredAndSortedSetlists: any;
  filteredQuickCategories: any;
  handleQuickCreateCategoryForSong: (songId: string, nameToCreate?: string) => Promise<void>;
  handleQuickCreateSetlist: () => Promise<void>;
  handleQuickDeleteCategory: (catName: string) => Promise<void>;
  handleResetDefaultCategories: () => Promise<void>;
  handleSaveSetlistSelection: () => Promise<void>;
  handleToggleSetlistSelection: (setlistId: string) => void;
  hiddenCategories: string[];
  importSong: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  importSource: 'search' | 'file' | 'pdf' | 'chordpro' | 'shir' | 'webchords';
  isCreatingNewSetlist: boolean;
  isImportModalOpen: boolean;
  isSavingSetlists: boolean;
  languageModalSong: Song | null;
  newSetlistDate: string;
  newSetlistName: string;
  openCategorySongId: string | null;
  quickCatInput: string;
  quickCatSearch: string;
  selectedSetlistIds: string[];
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setAddToSetlistSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setDeletingCatName: React.Dispatch<React.SetStateAction<string | null>>;
  setEditorReturnTarget: (target: 'stage' | 'setlistLive' | 'repertoire' | null) => void;
  setIsCreatingNewSetlist: React.Dispatch<React.SetStateAction<boolean>>;
  setIsImportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLanguageModalSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setNewSetlistDate: React.Dispatch<React.SetStateAction<string>>;
  setNewSetlistName: React.Dispatch<React.SetStateAction<string>>;
  setOpenCategorySongId: React.Dispatch<React.SetStateAction<string | null>>;
  setQuickCatInput: React.Dispatch<React.SetStateAction<string>>;
  setQuickCatSearch: React.Dispatch<React.SetStateAction<string>>;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setSelectedAuthors: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedCategories: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedKeys: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedLanguages: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedSetlistIds: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedSong: (song: Song | null) => void;
  setSetlistSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setSetlistSortBy: React.Dispatch<React.SetStateAction<'recent' | 'name' | 'count'>>;
  setlistSearchQuery: string;
  setlistSortBy: 'recent' | 'name' | 'count';
  setlists: Setlist[];
  songs: Song[];
  toggleTagOnSong: (songId: string, tag: string) => Promise<void>;
}

export const SongListSingleModals: React.FC<SongListSingleModalsProps> = ({
  addToSetlistSong,
  allCategoriesWithCounts,
  currentUser,
  deletingCatName,
  existingSongIdsSet,
  filteredAndSortedSetlists,
  filteredQuickCategories,
  handleQuickCreateCategoryForSong,
  handleQuickCreateSetlist,
  handleQuickDeleteCategory,
  handleResetDefaultCategories,
  handleSaveSetlistSelection,
  handleToggleSetlistSelection,
  hiddenCategories,
  importSong,
  importSource,
  isCreatingNewSetlist,
  isImportModalOpen,
  isSavingSetlists,
  languageModalSong,
  newSetlistDate,
  newSetlistName,
  openCategorySongId,
  quickCatInput,
  quickCatSearch,
  selectedSetlistIds,
  setActiveTab,
  setAddToSetlistSong,
  setDeletingCatName,
  setEditorReturnTarget,
  setIsCreatingNewSetlist,
  setIsImportModalOpen,
  setLanguageModalSong,
  setNewSetlistDate,
  setNewSetlistName,
  setOpenCategorySongId,
  setQuickCatInput,
  setQuickCatSearch,
  setSearchQuery,
  setSelectedAuthors,
  setSelectedCategories,
  setSelectedKeys,
  setSelectedLanguages,
  setSelectedSetlistIds,
  setSelectedSong,
  setSetlistSearchQuery,
  setSetlistSortBy,
  setlistSearchQuery,
  setlistSortBy,
  setlists,
  songs,
  toggleTagOnSong,
}) => {
  useEscapeKey(Boolean(openCategorySongId), () => {
    setOpenCategorySongId(null);
    setDeletingCatName(null);
  });
  useEscapeKey(Boolean(addToSetlistSong && !isSavingSetlists), () => {
    setAddToSetlistSong(null);
    setIsCreatingNewSetlist(false);
  });
  return (
    <>
      {/* Modal: Gérer les catégories du chant */}
      {(() => {
        const currentSongForCategories = openCategorySongId ? songs.find(s => s.id === openCategorySongId) : null;
        if (!currentSongForCategories) return null;

        return (
          <div 
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            aria-label={`Gérer les catégories de ${currentSongForCategories.title}`}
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
                            className="mx-auto mt-1.5 inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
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
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label={`Ajouter ${addToSetlistSong.title} à une setlist`}
          onClick={(e) => { if (e.target === e.currentTarget && !isSavingSetlists) setAddToSetlistSong(null); }}
        >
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
                    className="mt-2.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center justify-center gap-1 mx-auto cursor-pointer"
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
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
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
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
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
                                const durSummary = computeSetlistDurationSummary(
                                  st.songIds.map(sId => ({
                                    song: songs.find(s => s.id === sId),
                                    overrideDuration: st.songOverrides?.[sId]?.duration
                                  }))
                                );
                                return durSummary.label ? (
                                  <>
                                    <span>•</span>
                                    <span
                                      title={durSummary.isApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : `Durée : ${durSummary.label}`}
                                      className="flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-mono"
                                    >
                                      <Clock className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-400" />
                                      <span>{durSummary.label}</span>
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
    </>
  );
};
