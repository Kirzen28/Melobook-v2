import React from 'react';
import { Song } from '../../types';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../../utils/chordUtils';
import { ArrowUpDown, Calendar, Check, CheckSquare, Clock, Download, FileCode, FileDown, FileText, Globe, ListPlus, Loader2, Music, Plus, Search, Sparkles, Square, Tag, Trash2, X } from 'lucide-react';

export interface SongListBulkModalsProps {
  batchLanguageSearch: string;
  batchSetlistSortBy: 'recent' | 'name' | 'count';
  customBatchLanguageInput: string;
  existingSongIdsSet: any;
  filteredAndSortedMultiSetlists: any;
  filteredBatchLanguages: any;
  filteredMultiCategories: any;
  handleBatchDelete: () => Promise<void>;
  handleExportSelectedChordPro: () => void;
  handleExportSelectedJson: () => void;
  handleExportSelectedPdf: () => Promise<void>;
  handleQuickCreateBatchCategory: (catNameToCreate?: string) => Promise<void>;
  handleQuickCreateBatchSetlist: () => Promise<void>;
  handleSaveBatchCategories: () => Promise<void>;
  handleSaveBatchLanguage: (explicitLanguage?: string) => Promise<void>;
  handleSaveBatchSetlists: () => Promise<void>;
  isAssignCategoryModalOpen: boolean;
  isAssignLanguageModalOpen: boolean;
  isAssignSetlistModalOpen: boolean;
  isBatchCreatingSetlist: boolean;
  isDeletingMultiple: boolean;
  isExportingPdf: boolean;
  isMultiDeleteModalOpen: boolean;
  isMultiExportModalOpen: boolean;
  isSavingBatchCategories: boolean;
  isSavingBatchLanguages: boolean;
  isSavingBatchSetlists: boolean;
  multiCategoryInput: string;
  multiCategorySearch: string;
  multiSetlistDateInput: any;
  multiSetlistNameInput: string;
  multiSetlistSearch: string;
  selectedBatchCategories: string[];
  selectedBatchLanguage: string;
  selectedBatchSetlistIds: string[];
  selectedSongIds: string[];
  setBatchLanguageSearch: React.Dispatch<React.SetStateAction<string>>;
  setBatchSetlistSortBy: React.Dispatch<React.SetStateAction<'recent' | 'name' | 'count'>>;
  setCustomBatchLanguageInput: React.Dispatch<React.SetStateAction<string>>;
  setIsAssignCategoryModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAssignLanguageModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAssignSetlistModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBatchCreatingSetlist: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiExportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMultiCategoryInput: React.Dispatch<React.SetStateAction<string>>;
  setMultiCategorySearch: React.Dispatch<React.SetStateAction<string>>;
  setMultiSetlistDateInput: any;
  setMultiSetlistNameInput: React.Dispatch<React.SetStateAction<string>>;
  setMultiSetlistSearch: React.Dispatch<React.SetStateAction<string>>;
  setSelectedBatchCategories: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedBatchLanguage: React.Dispatch<React.SetStateAction<string>>;
  setSelectedBatchSetlistIds: React.Dispatch<React.SetStateAction<string[]>>;
  songs: Song[];
  toggleBatchCategory: (catName: string) => void;
  toggleBatchSetlistSelection: (setlistId: string) => void;
}

export const SongListBulkModals: React.FC<SongListBulkModalsProps> = ({
  batchLanguageSearch,
  batchSetlistSortBy,
  customBatchLanguageInput,
  existingSongIdsSet,
  filteredAndSortedMultiSetlists,
  filteredBatchLanguages,
  filteredMultiCategories,
  handleBatchDelete,
  handleExportSelectedChordPro,
  handleExportSelectedJson,
  handleExportSelectedPdf,
  handleQuickCreateBatchCategory,
  handleQuickCreateBatchSetlist,
  handleSaveBatchCategories,
  handleSaveBatchLanguage,
  handleSaveBatchSetlists,
  isAssignCategoryModalOpen,
  isAssignLanguageModalOpen,
  isAssignSetlistModalOpen,
  isBatchCreatingSetlist,
  isDeletingMultiple,
  isExportingPdf,
  isMultiDeleteModalOpen,
  isMultiExportModalOpen,
  isSavingBatchCategories,
  isSavingBatchLanguages,
  isSavingBatchSetlists,
  multiCategoryInput,
  multiCategorySearch,
  multiSetlistDateInput,
  multiSetlistNameInput,
  multiSetlistSearch,
  selectedBatchCategories,
  selectedBatchLanguage,
  selectedBatchSetlistIds,
  selectedSongIds,
  setBatchLanguageSearch,
  setBatchSetlistSortBy,
  setCustomBatchLanguageInput,
  setIsAssignCategoryModalOpen,
  setIsAssignLanguageModalOpen,
  setIsAssignSetlistModalOpen,
  setIsBatchCreatingSetlist,
  setIsMultiDeleteModalOpen,
  setIsMultiExportModalOpen,
  setMultiCategoryInput,
  setMultiCategorySearch,
  setMultiSetlistDateInput,
  setMultiSetlistNameInput,
  setMultiSetlistSearch,
  setSelectedBatchCategories,
  setSelectedBatchLanguage,
  setSelectedBatchSetlistIds,
  songs,
  toggleBatchCategory,
  toggleBatchSetlistSelection,
}) => {
  return (
    <>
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
                                const durSummary = computeSetlistDurationSummary(
                                  (st.songIds || []).map(sId => ({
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
    </>
  );
};
