import React from 'react';
import { Song } from '../../types';
import { POPOVER_MOTION } from '../../utils/motionPresets';
import { PersistedSongSort, resolveSongSortPref } from '../../utils/viewPrefsUtils';
import { canAutoFocusSearch } from '../../utils/autoFocusUtils';
import { AppSelect } from '../AppSelect';
import { SongSearchBar } from '../SongSearchBar';
import { ArrowUpDown, Check, CheckSquare, ChevronDown, FileCode, FileText, Globe, Music, Pen, Plus, Search, Sparkles, Tag, Upload, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface SongListFilterToolbarProps {
  SONG_SORT_OPTIONS: { value: PersistedSongSort; label: string; }[];
  authorFilterRef: React.RefObject<HTMLDivElement>;
  authorFilterSearch: string;
  autoDetectSongLanguages: (songIds?: string[]) => Promise<number>;
  canManageSongs: boolean;
  categoryFilterRef: React.RefObject<HTMLDivElement>;
  categoryFilterSearch: string;
  excludedCategoryUsageCount: any;
  filteredAuthorsInDropdown: any;
  filteredCategoriesInDropdown: any;
  filteredKeysInDropdown: any;
  filteredLanguagesInDropdown: any;
  filteredSongs: any;
  handleCreateCategory: (nameToCreate?: string) => Promise<void>;
  handleCreateNewSong: () => void;
  handleOpenImport: (source?: "search" | "file" | "pdf" | "chordpro" | "shir" | "webchords") => void;
  handleOpenStage: any;
  handleSetSortBy: any;
  importDropdownRef: React.RefObject<HTMLDivElement>;
  isAuthorFilterOpen: boolean;
  isCategoryFilterOpen: boolean;
  isImportDropdownOpen: boolean;
  isKeyFilterOpen: boolean;
  isLanguageFilterOpen: boolean;
  isMultiSelectMode: boolean;
  keyFilterRef: React.RefObject<HTMLDivElement>;
  keyFilterSearch: string;
  languageFilterRef: React.RefObject<HTMLDivElement>;
  languageFilterSearch: string;
  searchQuery: string;
  selectedAuthors: string[];
  selectedCategories: string[];
  selectedKeys: string[];
  selectedLanguages: string[];
  setAuthorFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  setCategoryFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  setExportNotification: React.Dispatch<React.SetStateAction<string | null>>;
  setIsArtistManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAuthorFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCategoryFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCategoryManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsImportDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsKeyFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLanguageFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiSelectMode: React.Dispatch<React.SetStateAction<boolean>>;
  setKeyFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  setLanguageFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setSelectedAuthors: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedCategories: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedKeys: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedLanguages: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedSongIds: React.Dispatch<React.SetStateAction<string[]>>;
  songs: Song[];
  sortBy: PersistedSongSort;
  toggleAuthorFilter: (authorName: string) => void;
  toggleCategoryFilter: (catName: string) => void;
  toggleKeyFilter: (keyName: string) => void;
  toggleLanguageFilter: (langName: string) => void;
}

export const SongListFilterToolbar: React.FC<SongListFilterToolbarProps> = ({
  SONG_SORT_OPTIONS,
  authorFilterRef,
  authorFilterSearch,
  autoDetectSongLanguages,
  canManageSongs,
  categoryFilterRef,
  categoryFilterSearch,
  excludedCategoryUsageCount,
  filteredAuthorsInDropdown,
  filteredCategoriesInDropdown,
  filteredKeysInDropdown,
  filteredLanguagesInDropdown,
  filteredSongs,
  handleCreateCategory,
  handleCreateNewSong,
  handleOpenImport,
  handleOpenStage,
  handleSetSortBy,
  importDropdownRef,
  isAuthorFilterOpen,
  isCategoryFilterOpen,
  isImportDropdownOpen,
  isKeyFilterOpen,
  isLanguageFilterOpen,
  isMultiSelectMode,
  keyFilterRef,
  keyFilterSearch,
  languageFilterRef,
  languageFilterSearch,
  searchQuery,
  selectedAuthors,
  selectedCategories,
  selectedKeys,
  selectedLanguages,
  setAuthorFilterSearch,
  setCategoryFilterSearch,
  setExportNotification,
  setIsArtistManagerOpen,
  setIsAuthorFilterOpen,
  setIsCategoryFilterOpen,
  setIsCategoryManagerOpen,
  setIsImportDropdownOpen,
  setIsKeyFilterOpen,
  setIsLanguageFilterOpen,
  setIsMultiSelectMode,
  setKeyFilterSearch,
  setLanguageFilterSearch,
  setSearchQuery,
  setSelectedAuthors,
  setSelectedCategories,
  setSelectedKeys,
  setSelectedLanguages,
  setSelectedSongIds,
  songs,
  sortBy,
  toggleAuthorFilter,
  toggleCategoryFilter,
  toggleKeyFilter,
  toggleLanguageFilter,
}) => {
  return (
    <>
      {/* Header Actions: Song Counter (left) + Multi-select toggle & Nouveau Chant (right) */}
      <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs text-slate-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
            {filteredSongs.length !== songs.length
              ? `${filteredSongs.length} / ${songs.length} ${songs.length > 1 ? 'chants' : 'chant'}`
              : `${filteredSongs.length} ${filteredSongs.length > 1 ? 'chants' : 'chant'}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0 ml-auto">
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
            className={`h-8 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-md font-semibold text-xs border shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
              isMultiSelectMode
                ? 'bg-blue-600/15 dark:bg-blue-500/20 border-blue-500/50 text-blue-700 dark:text-blue-300 hover:bg-blue-600/25'
                : 'bg-white dark:bg-[#161618] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#222226]'
            }`}
            title={isMultiSelectMode ? 'Fermer la multi-sélection' : 'Activer la multi-sélection'}
          >
            {isMultiSelectMode ? (
              <>
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>Fermer</span>
              </>
            ) : (
              <>
                <CheckSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Sélectionner</span>
              </>
            )}
          </button>

          {canManageSongs && (
            <div className="relative shrink-0" ref={importDropdownRef}>
              <button
                type="button"
                onClick={() => setIsImportDropdownOpen(prev => !prev)}
                aria-expanded={isImportDropdownOpen}
                aria-haspopup="menu"
                className="h-8 flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                title="Créer ou importer un chant"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Nouveau<span className="hidden min-[400px]:inline"> Chant</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 ml-0.5 shrink-0 transition-transform ${isImportDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Nouveau Chant Dropdown Menu */}
              <AnimatePresence>
                {isImportDropdownOpen && (
                  <motion.div
                    {...POPOVER_MOTION}
                    role="menu"
                    className="absolute right-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-lg shadow-2xl z-30 py-1.5 text-xs origin-top-right"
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
                        Fichiers locaux (.cho, .pro, .txt, .crd, .pdf) par glisser-déposer
                      </p>
                    </div>
                  </button>

                  {/* Option 4: PDF to Melobook */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleOpenImport('pdf')}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] flex items-start gap-2.5 transition-colors group border-b border-slate-200 dark:border-[#222224] cursor-pointer"
                  >
                    <div className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-blue-600 dark:text-blue-400 mt-0.5 group-hover:border-blue-500">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400">
                        Convertir un PDF
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                        Extraction locale (sans IA) ou IA Gemini avec comparaison côte à côte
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
        <SongSearchBar
          className="w-full"
          value={searchQuery}
          onChange={setSearchQuery}
          songs={songs}
          onSelectSong={handleOpenStage}
          onClearFilters={() => {
            setSearchQuery('');
            setSelectedCategories([]);
            setSelectedAuthors([]);
            setSelectedKeys([]);
            setSelectedLanguages([]);
          }}
        />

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
                    autoFocus={canAutoFocusSearch()}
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
                            className="mx-auto mt-1.5 inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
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
                <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCategoryFilterOpen(false);
                      setIsCategoryManagerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold border border-blue-300 dark:border-blue-800/50 transition-colors cursor-pointer"
                  >
                    <Tag className="w-3 h-3" />
                    <span>Gérer</span>
                    {excludedCategoryUsageCount > 0 && (
                      <span className="px-1 rounded bg-amber-500 text-white text-[9px] font-bold">
                        {excludedCategoryUsageCount}
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-1.5">
                    {selectedCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategories([])}
                        className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-[11px] font-medium text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800/40 transition-colors cursor-pointer"
                      >
                        Effacer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsCategoryFilterOpen(false)}
                      className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>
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
                    autoFocus={canAutoFocusSearch()}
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
                <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAuthorFilterOpen(false);
                      setIsArtistManagerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold border border-blue-300 dark:border-blue-800/50 transition-colors cursor-pointer"
                  >
                    <User className="w-3 h-3" />
                    <span>Gérer</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {selectedAuthors.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedAuthors([])}
                        className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-[11px] font-medium text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800/40 transition-colors cursor-pointer"
                      >
                        Effacer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAuthorFilterOpen(false)}
                      className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>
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
                    autoFocus={canAutoFocusSearch()}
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
                    autoFocus={canAutoFocusSearch()}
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

          {/* Sort Dropdown */}
          <div className="col-span-2 md:col-span-1 w-full md:w-auto min-w-0">
            <AppSelect
              value={sortBy}
              onChange={(val) => handleSetSortBy(resolveSongSortPref(val))}
              options={SONG_SORT_OPTIONS}
              ariaLabel="Trier les chants"
              title="Trier les chants"
              menuAlign="right"
              menuMinWidth={160}
              searchable={false}
              className="w-full md:w-auto"
              leftIcon={
                <ArrowUpDown
                  className={`w-3.5 h-3.5 shrink-0 ${
                    sortBy !== 'title'
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                />
              }
              labelClassName={`truncate text-[11px] sm:text-xs ${
                sortBy !== 'title'
                  ? 'text-blue-700 dark:text-blue-300 font-semibold'
                  : 'text-slate-700 dark:text-gray-300'
              }`}
              triggerClassName={`h-[34px] w-full border hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 sm:px-2.5 py-1 text-xs ${
                sortBy !== 'title'
                  ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300'
                  : 'border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-800 dark:text-gray-200'
              }`}
            />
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
    </>
  );
};
