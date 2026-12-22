import React from 'react';
import { POPOVER_MOTION, SHEET_PANEL_MOTION } from '../../utils/motionPresets';
import { CheckSquare, FileDown, Globe, ListPlus, Tag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface SongListBulkBarAndAzProps {
  ALL_LETTERS: any;
  alphabeticalGroups: any;
  filteredSongs: any;
  gridActiveLetter: string;
  handleOpenBatchCategoryModal: () => void;
  handleOpenBatchLanguageModal: () => void;
  handleOpenBatchSetlistModal: () => void;
  isAlphabetGridOpen: boolean;
  letterSongCounts: any;
  scrollToLetter: any;
  selectedSongIds: string[];
  setIsAlphabetGridOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiExportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMultiSelectMode: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedSongIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleSelectAll: () => void;
}

export const SongListBulkBarAndAz: React.FC<SongListBulkBarAndAzProps> = ({
  ALL_LETTERS,
  alphabeticalGroups,
  filteredSongs,
  gridActiveLetter,
  handleOpenBatchCategoryModal,
  handleOpenBatchLanguageModal,
  handleOpenBatchSetlistModal,
  isAlphabetGridOpen,
  letterSongCounts,
  scrollToLetter,
  selectedSongIds,
  setIsAlphabetGridOpen,
  setIsMultiDeleteModalOpen,
  setIsMultiExportModalOpen,
  setIsMultiSelectMode,
  setSelectedSongIds,
  toggleSelectAll,
}) => {
  return (
    <>
      {/* Floating Multi-Select Action Bar - Appears only when at least one song is selected */}
      <AnimatePresence>
        {selectedSongIds.length > 0 && (
          <div className="fixed bottom-[max(1rem,var(--safe-bottom))] sm:bottom-[max(1.25rem,var(--safe-bottom))] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px-var(--safe-left)-var(--safe-right))] sm:max-w-fit">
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
                  const isActive = gridActiveLetter === letter;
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
    </>
  );
};
