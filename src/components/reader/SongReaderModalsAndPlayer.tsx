import React, { useEffect, useState } from 'react';
import { Song, StageSettings } from '../../types';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { getSpotifyEmbedUrl, getYouTubeEmbedUrl, isDirectAudioUrl } from '../../utils/chordUtils';
import { PRESET_LANGUAGES, getLanguageMeta, getLinkedSongVersions } from '../../utils/languageUtils';
import { AppSelect } from '../AppSelect';
import { AnchorRect, ChordModal } from '../ChordModal';
import { ChordProFormattedPreview } from '../ChordProFormattedPreview';
import { LanguageVersionModal } from '../LanguageVersionModal';
import { SetlistPdfModal } from '../SetlistPdfModal';
import { Check, Columns, ExternalLink, Eye, Globe, Maximize2, Minimize2, Music, Play, Plus, Search, Settings2, X } from 'lucide-react';

export interface SongReaderModalsAndPlayerProps {
  activeAudioSource: 'youtube' | 'spotify' | 'audio';
  allSongChords: any;
  availableSongsToLinkBilingual: any;
  bilingualNewLang: string;
  bilingualNewTitle: string;
  bilingualSearchQuery: string;
  canManageSongs: boolean;
  chordModalData: {
    isOpen: boolean;
    chord: string;
    anchorRect?: AnchorRect | null;
  };
  currentSetlist: any;
  effectiveAudioUrl: any;
  effectiveCapo: any;
  effectiveSpotifyUrl: any;
  effectiveYoutubeUrl: any;
  feedbackToast: string | null;
  handleAddAfterCurrentSongInSetlist: any;
  handleCreateNewTranslationFromReader: any;
  handleLinkExistingAsTranslation: any;
  handleReplaceCurrentSongInSetlist: any;
  handleViewOnlyVersion: any;
  hasSpotifyEmbed: boolean;
  isAudioPlayerMinimized: boolean;
  isCreatingTranslation: boolean;
  isInSetlist: boolean;
  parsedData: any;
  setActiveAudioSource: React.Dispatch<React.SetStateAction<'youtube' | 'spotify' | 'audio'>>;
  setBilingualNewLang: React.Dispatch<React.SetStateAction<string>>;
  setBilingualNewTitle: React.Dispatch<React.SetStateAction<string>>;
  setBilingualSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setChordModalData: React.Dispatch<React.SetStateAction<{
    isOpen: boolean;
    chord: string;
    anchorRect?: AnchorRect | null;
  }>>;
  setIsAudioPlayerMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  setIsBilingualMode: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAddTranslationModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAudioPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowLanguageModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowPdfModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSetlistVersionModal: React.Dispatch<React.SetStateAction<boolean>>;
  showAddTranslationModal: boolean;
  showAudioPlayer: boolean;
  showFeedbackToast: any;
  showLanguageModal: boolean;
  showPdfModal: boolean;
  showSetlistVersionModal: boolean;
  song: Song | null;
  songs: Song[];
  stageSettings: StageSettings;
}

export const SongReaderModalsAndPlayer: React.FC<SongReaderModalsAndPlayerProps> = ({
  activeAudioSource,
  allSongChords,
  availableSongsToLinkBilingual,
  bilingualNewLang,
  bilingualNewTitle,
  bilingualSearchQuery,
  canManageSongs,
  chordModalData,
  currentSetlist,
  effectiveAudioUrl,
  effectiveCapo,
  effectiveSpotifyUrl,
  effectiveYoutubeUrl,
  feedbackToast,
  handleAddAfterCurrentSongInSetlist,
  handleCreateNewTranslationFromReader,
  handleLinkExistingAsTranslation,
  handleReplaceCurrentSongInSetlist,
  handleViewOnlyVersion,
  hasSpotifyEmbed,
  isAudioPlayerMinimized,
  isCreatingTranslation,
  isInSetlist,
  parsedData,
  setActiveAudioSource,
  setBilingualNewLang,
  setBilingualNewTitle,
  setBilingualSearchQuery,
  setChordModalData,
  setIsAudioPlayerMinimized,
  setIsBilingualMode,
  setShowAddTranslationModal,
  setShowAudioPlayer,
  setShowLanguageModal,
  setShowPdfModal,
  setShowSetlistVersionModal,
  showAddTranslationModal,
  showAudioPlayer,
  showFeedbackToast,
  showLanguageModal,
  showPdfModal,
  showSetlistVersionModal,
  song,
  songs,
  stageSettings,
}) => {
  const [previewVersion, setPreviewVersion] = useState<Song | null>(null);
  useEffect(() => {
    if (!showSetlistVersionModal) setPreviewVersion(null);
  }, [showSetlistVersionModal]);
  useEscapeKey(showAddTranslationModal, () => setShowAddTranslationModal(false));
  useEscapeKey(Boolean(previewVersion), () => setPreviewVersion(null));
  useEscapeKey(showSetlistVersionModal && !previewVersion, () => setShowSetlistVersionModal(false));
  return (
    <>
      {/* Modals & Popups (Hidden in Print) */}
      <div className="no-print">
        {showPdfModal && song && (
          <SetlistPdfModal
          setlist={{
            id: 'single-song',
            groupId: song.groupId,
            name: song.title,
            date: new Date().toISOString().split('T')[0],
            songIds: [song.id],
            targetDuration: 5
          }}
          songs={[song]}
          mode="song"
          allowCover={isInSetlist}
          onClose={() => setShowPdfModal(false)}
        />
      )}





      {/* Chord Diagram Floating Bubble */}
      <ChordModal
        isOpen={chordModalData.isOpen}
        onClose={() => setChordModalData(prev => ({ ...prev, isOpen: false }))}
        initialChord={chordModalData.chord}
        songChords={allSongChords}
        notation={stageSettings.notation}
        onSelectChord={(ch) => setChordModalData(prev => ({ ...prev, chord: ch }))}
        capo={effectiveCapo}
        anchorRect={chordModalData.anchorRect}
        defaultInstrument={stageSettings.chordDiagramInstrument || 'guitar'}
      />

      {/* Language Version & Relations Modal */}
      {song && (
        <LanguageVersionModal
          song={song}
          isOpen={showLanguageModal}
          onClose={() => setShowLanguageModal(false)}
        />
      )}

      {/* Quick Add Translation Modal (Bilingual Mode) */}
      {showAddTranslationModal && song && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-100"
          role="dialog"
          aria-modal="true"
          aria-label="Ajouter une version traduite"
          onClick={() => setShowAddTranslationModal(false)}
        >
          <div 
            className="w-full max-w-md bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#EDF1F5] dark:bg-[#1C1C22] border-b border-slate-300 dark:border-[#282832] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Ajouter une version traduite</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTranslationModal(false)}
                className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              {/* Option 1: Lier un chant */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#282834] space-y-2">
                <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider block">
                  1. Lier un chant existant
                </span>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Rechercher par titre ou langue..."
                    value={bilingualSearchQuery}
                    onChange={(e) => setBilingualSearchQuery(e.target.value)}
                    className="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {availableSongsToLinkBilingual.length === 0 ? (
                    <div className="text-center py-2 text-[11px] text-gray-500">
                      Aucun chant disponible
                    </div>
                  ) : (
                    availableSongsToLinkBilingual.map((item) => {
                      const lMeta = getLanguageMeta(item.language);
                      return (
                        <div key={item.id} className="p-2 rounded-lg bg-white dark:bg-[#111115] hover:bg-slate-200/70 dark:hover:bg-[#1A1A22] border border-slate-200 dark:border-[#22222C] flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lMeta.badgeClass}`}>
                              {lMeta.code}
                            </span>
                            <span className="truncate text-slate-900 dark:text-white font-medium">{item.title}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLinkExistingAsTranslation(item.id)}
                            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            Afficher
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Option 2: Créer une nouvelle version */}
              {canManageSongs && (
                <form onSubmit={handleCreateNewTranslationFromReader} className="p-3 rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#282834] space-y-2.5">
                  <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block">
                    2. Ou créer une nouvelle version traduite
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-medium text-slate-600 dark:text-gray-400 block mb-1">Langue cible</label>
                      <AppSelect
                        value={bilingualNewLang}
                        onChange={setBilingualNewLang}
                        ariaLabel="Langue cible"
                        options={PRESET_LANGUAGES.filter(l => l.name.toLowerCase() !== song.language?.toLowerCase()).map((lang) => ({
                          value: lang.name,
                          label: `${lang.name} (${lang.code})`
                        }))}
                        triggerClassName="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-medium text-slate-600 dark:text-gray-400 block mb-1">Titre de la nouvelle version</label>
                      <input
                        type="text"
                        placeholder={`${song.title} - ${bilingualNewLang}`}
                        value={bilingualNewTitle}
                        onChange={(e) => setBilingualNewTitle(e.target.value)}
                        className="w-full bg-white dark:bg-[#111116] border border-slate-300 dark:border-[#333] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isCreatingTranslation}
                    className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isCreatingTranslation ? 'Création en cours...' : 'Créer et afficher à droite'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Setlist Language Version Modal (Liste simpliste avec boutons Afficher et Remplacer) */}
      {showSetlistVersionModal && song && currentSetlist && (() => {
        const currentLangMeta = getLanguageMeta(song.language);
        const linkedVersions = getLinkedSongVersions(song, songs);

        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-100"
            role="dialog"
            aria-modal="true"
            aria-label="Changer de version de langue"
            onClick={() => setShowSetlistVersionModal(false)}
          >
            <div 
              className="w-full max-w-md bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header simple */}
              <div className="px-4 py-3.5 bg-[#EDF1F5] dark:bg-[#1B1B20] border-b border-slate-300 dark:border-[#282832] flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                      Versions disponibles
                    </h3>
                    <p className="text-[10px] text-slate-600 dark:text-gray-400 truncate mt-0.5">
                      Setlist : {currentSetlist.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSetlistVersionModal(false)}
                  className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Contenu : Mode Bilingue et Liste des versions */}
              <div className="p-3 sm:p-4 space-y-3 max-h-[calc(80vh-90px)] overflow-y-auto custom-scrollbar">

                {linkedVersions.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      {linkedVersions.map((lv) => {
                        const lvMeta = getLanguageMeta(lv.language);
                        return (
                          <div
                            key={lv.id}
                            className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#121215] border border-slate-300 dark:border-[#26262E] hover:border-slate-400 dark:hover:border-[#363642] transition-colors"
                          >
                            {/* Version info */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lvMeta.badgeClass}`}>
                                {lvMeta.code}
                              </span>
                              <div className="min-w-0">
                                <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate block leading-tight" title={lv.title}>
                                  {lv.title}
                                </span>
                                <span className="text-[10px] text-slate-600 dark:text-gray-400 truncate block leading-tight">
                                  {lv.artist || 'Auteur inconnu'} · <span className="tabular-nums">Tonalité {lv.key || '—'}</span>
                                </span>
                              </div>
                            </div>

                            {/* Boutons : « Afficher » et « Remplacer » */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewVersion(lv)}
                                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222228] hover:bg-slate-200 dark:hover:bg-[#2C2C34] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white text-xs font-semibold border border-slate-300 dark:border-[#33333E] transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>Aperçu</span>
                              </button>
                              {canManageSongs && (
                                <button
                                  type="button"
                                  onClick={() => handleReplaceCurrentSongInSetlist(lv)}
                                  className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                                >
                                  Remplacer
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Option secondaire : ajouter à la suite ou gérer */}
                    <div className="pt-2 border-t border-slate-200 dark:border-[#24242C] flex items-center justify-between gap-2 text-[11px] flex-wrap">
                      {canManageSongs && linkedVersions.length === 1 ? (
                        <button
                          type="button"
                          onClick={() => handleAddAfterCurrentSongInSetlist(linkedVersions[0], true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ajouter à la suite du chant</span>
                        </button>
                      ) : (
                        <span className="text-slate-500 dark:text-gray-400 tabular-nums">
                          {linkedVersions.length} version{linkedVersions.length > 1 ? 's' : ''} liée{linkedVersions.length > 1 ? 's' : ''}
                        </span>
                      )}

                      {canManageSongs && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowSetlistVersionModal(false);
                            setShowLanguageModal(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#222228] hover:bg-slate-200 dark:hover:bg-[#2C2C34] border border-slate-300 dark:border-[#33333E] text-slate-700 dark:text-gray-200 font-semibold transition-colors cursor-pointer"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          <span>Gérer les versions</span>
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  /* Aucune version liée */
                  <div className="text-center py-5 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed max-w-xs mx-auto">
                      Ce chant ({currentLangMeta.name}) n'a pas encore d'autre version liée (langue ou artiste) dans le répertoire.
                    </p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setIsBilingualMode(true);
                          setShowSetlistVersionModal(false);
                          showFeedbackToast('Mode bilingue activé : ajoutez ou liez la version traduite à droite.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 border border-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                      >
                        <Columns className="w-3.5 h-3.5" />
                        <span>Ouvrir en 2 colonnes & traduire</span>
                      </button>
                      {canManageSongs && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowSetlistVersionModal(false);
                            setShowLanguageModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#202028] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-800 dark:text-gray-200 text-xs font-semibold border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Lier une version</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Formatted preview modal for a linked version in setlist */}
      {previewVersion && (() => {
        const pvMeta = getLanguageMeta(previewVersion.language);
        return (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-sm animate-in fade-in duration-100"
            role="dialog"
            aria-modal="true"
            aria-label={`Aperçu de ${previewVersion.title}`}
            onClick={() => setPreviewVersion(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#333] rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#18181A] shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${pvMeta.badgeClass}`}>
                      {pvMeta.code}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {previewVersion.title}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate mt-0.5">
                    {previewVersion.artist || 'Auteur inconnu'} • Tonalité : <strong className="text-blue-600 dark:text-blue-400">{previewVersion.key || '—'}</strong> • <span className="font-mono tabular-nums">{previewVersion.tempo ? `${previewVersion.tempo} BPM` : '— BPM'}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewVersion(null)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#222] transition-colors cursor-pointer shrink-0"
                  aria-label="Fermer l'aperçu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F4F6F9] dark:bg-[#0A0A0B] custom-scrollbar">
                <ChordProFormattedPreview chordPro={previewVersion.contentChordPro || previewVersion.content || ''} />
              </div>

              <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#18181A] shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewVersion(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 hover:bg-slate-200/70 dark:hover:bg-[#222] transition-colors cursor-pointer"
                >
                  Retour
                </button>
                {canManageSongs && (
                  <button
                    type="button"
                    onClick={() => {
                      handleReplaceCurrentSongInSetlist(previewVersion);
                      setPreviewVersion(null);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md transition-colors cursor-pointer"
                  >
                    Remplacer dans la setlist
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      </div>

      {/* Floating Toast Feedback for setlist modifications */}
      {feedbackToast && (
        <div className="no-print fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] sm:bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#EDF1F5]/95 dark:bg-[#1A1A20]/95 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-md text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200 max-w-[calc(100vw-24px)]">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">{feedbackToast}</span>
        </div>
      )}

      {/* Floating Audio, YouTube & Spotify Player */}
      {showAudioPlayer && (
        isAudioPlayerMinimized ? (
          <div className={`no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.5rem,var(--safe-bottom))] sm:right-[max(1.5rem,var(--safe-right))] z-50 flex items-center gap-2 p-1.5 pl-3 rounded-full bg-[#16161A]/95 shadow-2xl backdrop-blur-md animate-in fade-in duration-150 border ${
            activeAudioSource === 'spotify' ? 'border-emerald-500/50' : 'border-red-500/50'
          }`}>
            <span className={`w-2 h-2 rounded-full animate-ping shrink-0 ${
              activeAudioSource === 'spotify' ? 'bg-emerald-400' : 'bg-red-500'
            }`} />
            <span className="text-xs font-bold text-slate-900 dark:text-white max-w-[130px] truncate">{song.title}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
              activeAudioSource === 'spotify' 
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' 
                : 'bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/30'
            }`}>
              {activeAudioSource === 'spotify' ? 'Spotify' : (activeAudioSource === 'youtube' ? 'YouTube' : 'Audio')}
            </span>
            <button
              type="button"
              onClick={() => setIsAudioPlayerMinimized(false)}
              className="p-1 rounded-full text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Agrandir le lecteur"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowAudioPlayer(false)}
              className="p-1 rounded-full text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282830] transition-colors cursor-pointer"
              title="Fermer le lecteur"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.5rem,var(--safe-bottom))] sm:right-[max(1.5rem,var(--safe-right))] z-50 w-[calc(100vw-24px-var(--safe-left)-var(--safe-right))] sm:w-96 max-w-sm bg-slate-50/95 dark:bg-[#16161A]/95 border border-slate-300 dark:border-[#333] shadow-2xl rounded-2xl p-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-300 dark:border-[#282830]">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  activeAudioSource === 'spotify' 
                    ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400' 
                    : 'bg-red-600/20 text-red-600 dark:text-red-400'
                }`}>
                  {activeAudioSource === 'spotify' ? (
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{song.title}</div>
                  <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                    {activeAudioSource === 'spotify' 
                      ? 'Lecteur Spotify' 
                      : (activeAudioSource === 'youtube' ? 'Vidéo YouTube' : 'Piste Audio')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeAudioSource === 'spotify' && effectiveSpotifyUrl && (
                  <a
                    href={effectiveSpotifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir dans Spotify (nouvel onglet)"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeAudioSource === 'youtube' && (
                  <a
                    href={effectiveYoutubeUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent([parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' '))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir sur YouTube (nouvel onglet)"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeAudioSource === 'audio' && effectiveAudioUrl && (
                  <a
                    href={effectiveAudioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors"
                    title="Ouvrir dans un nouvel onglet"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setIsAudioPlayerMinimized(true)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Réduire"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAudioPlayer(false)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer"
                  title="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Switcher de source si plusieurs sources configurées */}
            {[Boolean(effectiveYoutubeUrl), hasSpotifyEmbed, Boolean(effectiveAudioUrl)].filter(Boolean).length > 1 && (
              <div className="flex items-center gap-1 mb-2 p-1 bg-white dark:bg-[#101014] rounded-lg border border-slate-200 dark:border-[#25252E]">
                {effectiveYoutubeUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('youtube')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'youtube'
                        ? 'bg-red-600/30 text-red-700 dark:text-red-200 border border-red-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <svg className="w-3 h-3 text-red-500 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                    <span>YouTube</span>
                  </button>
                )}
                {hasSpotifyEmbed && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('spotify')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'spotify'
                        ? 'bg-emerald-600/30 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <svg className="w-3 h-3 text-emerald-600 dark:text-emerald-400 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                    <span>Spotify</span>
                  </button>
                )}
                {effectiveAudioUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveAudioSource('audio')}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeAudioSource === 'audio'
                        ? 'bg-blue-600/30 text-blue-700 dark:text-blue-200 border border-blue-500/40'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Music className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>Audio</span>
                  </button>
                )}
              </div>
            )}

            {/* Spotify Player Embed */}
            {activeAudioSource === 'spotify' && hasSpotifyEmbed && (
              <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-white dark:bg-[#121212] mb-1.5 shadow-md">
                <iframe
                  src={getSpotifyEmbedUrl(effectiveSpotifyUrl)!}
                  title={`Spotify: ${song.title}`}
                  className="w-full h-[152px] border-0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              </div>
            )}

            {/* Video Embed YouTube */}
            {activeAudioSource === 'youtube' && (() => {
              const query = [parsedData.title || song.title, parsedData.artist || song.artist].filter(Boolean).join(' ');
              const embedUrl = effectiveYoutubeUrl 
                ? getYouTubeEmbedUrl(effectiveYoutubeUrl) 
                : `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(query)}&autoplay=1`;
              
              if (embedUrl) {
                return (
                  <div>
                    <div className="rounded-lg overflow-hidden border border-slate-300 dark:border-[#2A2A32] bg-black aspect-video mb-2 shadow-md">
                      <iframe
                        src={embedUrl}
                        title={song.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                    {!effectiveYoutubeUrl && (
                      <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-gray-400 px-1 mb-1">
                        <span className="flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                          Recherche automatique YouTube
                        </span>
                        <a
                          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 font-medium transition-colors inline-flex items-center gap-0.5"
                        >
                          <span>Voir sur YouTube</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <div className="p-3 bg-white dark:bg-[#111114] rounded-lg text-center mb-2">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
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

            {/* Direct Audio Stream */}
            {activeAudioSource === 'audio' && effectiveAudioUrl && (
              <div>
                <div className="text-[10px] text-slate-600 dark:text-gray-400 font-medium mb-1 flex items-center justify-between">
                  <span>Piste audio directe</span>
                  {isDirectAudioUrl(effectiveAudioUrl) && <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">Fichier direct</span>}
                </div>
                <audio
                  controls
                  autoPlay
                  src={effectiveAudioUrl}
                  className="w-full h-9 rounded"
                />
              </div>
            )}
          </div>
        )
      )}
    </>
  );
};
