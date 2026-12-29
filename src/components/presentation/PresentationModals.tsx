import React from 'react';
import { NotificationType, Song } from '../../types';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { getLanguageMeta } from '../../utils/languageUtils';
import { includesIgnoreAccents } from '../../utils/songSearchUtils';
import { AiTranslationModal } from '../AiTranslationModal';
import { KeyboardShortcutsModal } from '../KeyboardShortcutsModal';
import { PresentationBackgroundModal } from '../PresentationBackgroundModal';
import { SongSearchBar } from '../SongSearchBar';
import { Columns, Music, Plus, Search, Sparkles, X } from 'lucide-react';

export interface PresentationModalsProps {
  activeAiTranslation: any;
  aiTranslateInitialEdit: boolean;
  availableLinkedVersions: any;
  backgroundImage: string;
  backgroundOverlay: number;
  bilingualSearchQuery: string;
  canTranslateWithAi: boolean;
  currentSong: Song;
  currentSongAiTranslations: any[];
  filteredModalSongs: any;
  handleAddIndividualSong: any;
  handleAdjustBackgroundOverlay: any;
  handleApplyAiTranslation: any;
  handleDeleteProjectionTranslation: any;
  handleSaveProjectionTranslation: any;
  handleSelectBackground: any;
  isAddSongModalOpen: boolean;
  isAiTranslateModalOpen: boolean;
  isBackgroundModalOpen: boolean;
  linkSongs: (songId1: string, songId2: string) => Promise<boolean | void>;
  linkedAlignmentMeta: any;
  rawSecondarySong: Song;
  secondarySong: Song;
  setAiTranslateInitialEdit: React.Dispatch<React.SetStateAction<boolean>>;
  setBilingualSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setIsAddSongModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAiTranslateModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBackgroundModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBilingualMode: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedSecondarySongId: React.Dispatch<React.SetStateAction<string | null>>;
  setShowBilingualModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowShortcutsModal: React.Dispatch<React.SetStateAction<boolean>>;
  setSongModalSearch: React.Dispatch<React.SetStateAction<string>>;
  showBilingualModal: boolean;
  showNotification: (
    messageOrOptions: string | { title?: string; message: string; type?: NotificationType; duration?: number },
    type?: NotificationType,
    duration?: number
  ) => void;
  showShortcutsModal: boolean;
  songModalSearch: string;
  songs: Song[];
}

export const PresentationModals: React.FC<PresentationModalsProps> = ({
  activeAiTranslation,
  aiTranslateInitialEdit,
  availableLinkedVersions,
  backgroundImage,
  backgroundOverlay,
  bilingualSearchQuery,
  canTranslateWithAi,
  currentSong,
  currentSongAiTranslations,
  filteredModalSongs,
  handleAddIndividualSong,
  handleAdjustBackgroundOverlay,
  handleApplyAiTranslation,
  handleDeleteProjectionTranslation,
  handleSaveProjectionTranslation,
  handleSelectBackground,
  isAddSongModalOpen,
  isAiTranslateModalOpen,
  isBackgroundModalOpen,
  linkSongs,
  linkedAlignmentMeta,
  rawSecondarySong,
  secondarySong,
  setAiTranslateInitialEdit,
  setBilingualSearchQuery,
  setIsAddSongModalOpen,
  setIsAiTranslateModalOpen,
  setIsBackgroundModalOpen,
  setIsBilingualMode,
  setSelectedSecondarySongId,
  setShowBilingualModal,
  setShowShortcutsModal,
  setSongModalSearch,
  showBilingualModal,
  showNotification,
  showShortcutsModal,
  songModalSearch,
  songs,
}) => {
  useEscapeKey(showBilingualModal, () => setShowBilingualModal(false));
  useEscapeKey(isAddSongModalOpen, () => setIsAddSongModalOpen(false));
  return (
    <>
      {/* Modal de sélection d'arrière-plan et filtre sombre */}
      <PresentationBackgroundModal
        isOpen={isBackgroundModalOpen}
        onClose={() => setIsBackgroundModalOpen(false)}
        currentBackground={backgroundImage}
        onSelectBackground={handleSelectBackground}
        currentOverlay={backgroundOverlay}
        onAdjustOverlay={handleAdjustBackgroundOverlay}
      />

      {/* Modal de sélection de chant traduit pour la projection bilingue */}
      {showBilingualModal && currentSong && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Sélectionner un chant traduit"
          onClick={() => setShowBilingualModal(false)}
        >
          <div 
            className="w-full max-w-lg bg-slate-50 dark:bg-[#14141A] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-5 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#22222E]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Columns className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Projection Bilingue</h3>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400">
                    Chant principal : <strong className="text-slate-900 dark:text-white">{currentSong.title}</strong> ({getLanguageMeta(currentSong.language).name})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBilingualModal(false)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Versions déjà liées */}
            <div className="py-3 border-b border-slate-200 dark:border-[#22222E] space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400 tracking-wider">
                Versions traduites liées
              </span>
              {currentSongAiTranslations.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar pb-2">
                  {currentSongAiTranslations.map((tr) => {
                    const tMeta = getLanguageMeta(tr.targetLanguage);
                    const trId = tr.id || `${tr.sourceSongId}__${tMeta.code}`;
                    const isSelected = secondarySong?.id === `ai_${trId}`;
                    return (
                      <div
                        key={trId}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                          isSelected
                            ? 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-500 text-slate-900 dark:text-white shadow-xs'
                            : 'bg-[#EDF1F5] dark:bg-[#181822] border-slate-300 dark:border-[#2A2A38] text-slate-800 dark:text-gray-200 hover:border-cyan-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${tMeta.badgeClass}`}>
                            {tMeta.code}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{tr.translatedTitle}</div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400">
                              {tMeta.name} • Projection enregistrée
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSecondarySongId(`ai_${trId}`);
                            setIsBilingualMode(true);
                            setShowBilingualModal(false);
                            showNotification?.({
                              title: 'Projection bilingue activée',
                              message: `Traduction ${tMeta.name} sélectionnée`,
                              type: 'info'
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-600 text-white'
                              : 'bg-white dark:bg-[#222232] hover:bg-cyan-600 text-cyan-700 dark:text-cyan-300 hover:text-white border border-cyan-500/40'
                          }`}
                        >
                          {isSelected ? 'Sélectionné' : 'Projeter'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {availableLinkedVersions.length === 0 ? (
                <div className="space-y-2">
                  {currentSongAiTranslations.length === 0 && (
                    <p className="text-xs text-gray-500 italic">Aucune version n'est encore liée à ce chant.</p>
                  )}
                  {canTranslateWithAi && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowBilingualModal(false);
                        setAiTranslateInitialEdit(false);
                        setIsAiTranslateModalOpen(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-50 dark:from-cyan-600/25 to-indigo-600/25 hover:from-cyan-100 dark:hover:from-cyan-600/40 hover:to-indigo-600/40 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                      <span>Traduire automatiquement par IA</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                  {availableLinkedVersions.map((lv) => {
                    const lMeta = getLanguageMeta(lv.language);
                    const isSelected = secondarySong?.id === lv.id;
                    return (
                      <div
                        key={lv.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-slate-900 dark:text-white shadow-xs'
                            : 'bg-[#EDF1F5] dark:bg-[#181822] border-slate-300 dark:border-[#2A2A38] text-slate-800 dark:text-gray-200 hover:border-indigo-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{lv.title}</div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400">{lMeta.name}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSecondarySongId(lv.id);
                            setIsBilingualMode(true);
                            setShowBilingualModal(false);
                            showNotification?.({
                              title: 'Projection bilingue activée',
                              message: `Version ${lMeta.name} sélectionnée`,
                              type: 'info'
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-[#EDF1F5] dark:bg-[#222232] hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/40'
                          }`}
                        >
                          {isSelected ? 'Sélectionné' : 'Projeter'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rechercher et lier un autre chant du répertoire */}
            <div className="pt-3 flex-1 flex flex-col min-h-0 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400 tracking-wider">
                Ou choisir un chant du répertoire à projeter / lier
              </span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Rechercher par titre ou langue..."
                  value={bilingualSearchQuery}
                  onChange={(e) => setBilingualSearchQuery(e.target.value)}
                  className="w-full bg-[#EDF1F5] dark:bg-[#181820] border border-slate-300 dark:border-[#2E2E3C] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5 pr-1 max-h-52">
                {songs
                  .filter(s => s.id !== currentSong.id)
                  .filter(s => {
                    if (!bilingualSearchQuery.trim()) return true;
                    return (
                      includesIgnoreAccents(s.title, bilingualSearchQuery) ||
                      includesIgnoreAccents(s.language, bilingualSearchQuery)
                    );
                  })
                  .slice(0, 15)
                  .map(songItem => {
                    const lMeta = getLanguageMeta(songItem.language);
                    return (
                      <div
                        key={songItem.id}
                        className="p-2 rounded-xl bg-slate-50 dark:bg-[#16161E] hover:bg-slate-200/70 dark:hover:bg-[#1E1E28] border border-slate-300 dark:border-[#252532] flex items-center justify-between gap-2 text-xs transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{songItem.title}</div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400">{lMeta.name}</div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            let linkFailed = false;
                            if (linkSongs) {
                              try {
                                const linked = await linkSongs(currentSong.id, songItem.id);
                                if (linked === false) return;
                              } catch (err) {
                                linkFailed = true;
                                console.error('Failed to link translation song:', err);
                              }
                            }
                            setSelectedSecondarySongId(songItem.id);
                            setIsBilingualMode(true);
                            setShowBilingualModal(false);
                            showNotification?.(
                              linkFailed
                                ? {
                                    title: 'Projeté sans liaison permanente',
                                    message: `Impossible de lier « ${songItem.title} », mais il est affiché en mode bilingue.`,
                                    type: 'warning'
                                  }
                                : {
                                    title: 'Traduction liée et projetée',
                                    message: `${songItem.title} affiché en mode bilingue`,
                                    type: 'info'
                                  }
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors shrink-0 shadow-xs cursor-pointer"
                        >
                          Lier & Projeter
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal d'ajout d'un chant séparé (hors-setlist) */}
      {isAddSongModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Ajouter un chant hors setlist"
          onClick={() => setIsAddSongModalOpen(false)}
        >
          <div 
            className="w-full max-w-lg bg-slate-50 dark:bg-[#14141A] border border-slate-300 dark:border-[#2B2B38] rounded-2xl shadow-2xl p-5 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#22222E]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ajouter un chant séparé</h3>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400">
                    Chant individuel hors-liste (librement repositionnable et retirable)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSongModalOpen(false)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Barre de recherche */}
            <div className="pt-3 pb-2">
              <SongSearchBar
                className="w-full"
                value={songModalSearch}
                onChange={setSongModalSearch}
                placeholder="Rechercher par titre, artiste, paroles..."
                autoFocus
                songs={songs}
                onSelectSong={handleAddIndividualSong}
                onClearFilters={() => setSongModalSearch('')}
              />
            </div>

            {/* Liste des chants */}
            <div className="space-y-1.5 overflow-y-auto custom-scrollbar flex-1 min-h-0 py-2">
              {filteredModalSongs.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-xs">
                  Aucun chant trouvé pour "{songModalSearch}"
                </div>
              ) : (
                filteredModalSongs.map((song) => {
                  const lMeta = getLanguageMeta(song.language);
                  return (
                    <div
                      key={song.id}
                      onClick={() => handleAddIndividualSong(song)}
                      className="p-2.5 rounded-xl border border-slate-300 dark:border-[#252532] hover:border-emerald-500/50 bg-slate-50 dark:bg-[#16161F] hover:bg-slate-200/70 dark:hover:bg-[#1E1E2B] transition-all flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors truncate">
                            {song.title}
                          </span>
                        </div>
                        {song.artist && (
                          <div className="text-[10px] text-slate-600 dark:text-gray-400 mt-0.5 truncate pl-7">
                            {song.artist}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddIndividualSong(song);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 group-hover:bg-emerald-600 text-emerald-300 group-hover:text-white border border-emerald-500/40 text-xs font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de traduction automatique par IA et d'édition manuelle */}
      {currentSong && (
        <AiTranslationModal
          isOpen={isAiTranslateModalOpen}
          onClose={() => setIsAiTranslateModalOpen(false)}
          song={currentSong}
          existingAiTranslation={activeAiTranslation}
          existingTranslationsForSong={currentSongAiTranslations}
          existingLinkedSong={
            rawSecondarySong && !rawSecondarySong.id.startsWith('ai_') ? rawSecondarySong : null
          }
          existingAlignedBlocks={linkedAlignmentMeta.alignment?.blocks || null}
          initialEditMode={aiTranslateInitialEdit}
          canTranslateWithAi={canTranslateWithAi}
          onApplyForProjection={handleApplyAiTranslation}
          onSaveProjectionTranslation={handleSaveProjectionTranslation}
          onDeleteTranslation={handleDeleteProjectionTranslation}
        />
      )}

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        mode="presentation"
      />
    </>
  );
};
