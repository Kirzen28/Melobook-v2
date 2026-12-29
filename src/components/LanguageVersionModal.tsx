import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Song } from '../types';
import { PRESET_LANGUAGES, getLanguageMeta, getLinkedSongVersions, getSuggestedVersionMatches } from '../utils/languageUtils';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import { useModalEscape } from '../hooks/useModalEscape';
import { AppSelect } from './AppSelect';
import { 
  X, 
  Plus, 
  Unlink, 
  Check, 
  Search, 
  Copy,
  Link2,
  ArrowRight
} from 'lucide-react';

interface LanguageVersionModalProps {
  song: Song;
  isOpen: boolean;
  onClose: () => void;
  onSelectSong?: (song: Song) => void;
}

export const LanguageVersionModal: React.FC<LanguageVersionModalProps> = ({
  song: initialSong,
  isOpen,
  onClose,
  onSelectSong
}) => {
  const { 
    songs, 
    updateSong, 
    linkSongs, 
    unlinkSongs, 
    createLanguageVersion,
    setSelectedSong,
    setActiveTab,
    canManageSongs
  } = useApp();

  // Always resolve the freshest version of current song from state
  const currentSong = useMemo(() => {
    return songs.find(s => s.id === initialSong.id) || initialSong;
  }, [songs, initialSong]);

  const [searchSongQuery, setSearchSongQuery] = useState('');
  const [newVersionLanguage, setNewVersionLanguage] = useState(() => initialSong.language || 'Français');
  const [newVersionArtist, setNewVersionArtist] = useState('');
  const [newVersionTitle, setNewVersionTitle] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Get all linked versions
  const linkedVersions = useMemo(() => {
    return getLinkedSongVersions(currentSong, songs);
  }, [currentSong, songs]);

  const linkedIdsSet = useMemo(
    () => new Set([currentSong.id, ...linkedVersions.map(s => s.id)]),
    [currentSong.id, linkedVersions]
  );

  // Auto-suggested unlinked songs with same normalized title (different artists first)
  const suggestedMatches = useMemo(() => {
    return getSuggestedVersionMatches(currentSong, songs, linkedIdsSet);
  }, [currentSong, songs, linkedIdsSet]);

  const filteredSuggestedMatches = useMemo(() => {
    if (!searchSongQuery.trim()) return suggestedMatches;
    return suggestedMatches.filter(({ song: s }) =>
      includesIgnoreAccents(s.title, searchSongQuery) ||
      includesIgnoreAccents(s.artist, searchSongQuery) ||
      includesIgnoreAccents(s.language, searchSongQuery)
    );
  }, [suggestedMatches, searchSongQuery]);

  // Available songs to link manually (exclude current, already linked, and suggestions)
  const availableSongsToLink = useMemo(() => {
    const suggestedIds = new Set(suggestedMatches.map(m => m.song.id));
    const filtered = songs.filter(s => !linkedIdsSet.has(s.id) && !suggestedIds.has(s.id));
    if (!searchSongQuery.trim()) return filtered;
    return filtered.filter(s =>
      includesIgnoreAccents(s.title, searchSongQuery) ||
      includesIgnoreAccents(s.artist, searchSongQuery) ||
      includesIgnoreAccents(s.language, searchSongQuery)
    );
  }, [songs, linkedIdsSet, suggestedMatches, searchSongQuery]);

  useModalEscape(isOpen, onClose, isProcessing);

  if (!isOpen) return null;

  const currentSongLangMeta = getLanguageMeta(currentSong.language);

  const handleUpdateCurrentLanguage = async (newLang: string) => {
    await updateSong(currentSong.id, { language: newLang });
    setSuccessMessage(`Langue définie sur ${newLang}`);
    setTimeout(() => setSuccessMessage(null), 2000);
  };

  const handleLink = async (targetSongId: string) => {
    setIsProcessing(true);
    try {
      const linked = await linkSongs(currentSong.id, targetSongId);
      if (linked !== false) {
        setSuccessMessage('Chant lié avec succès');
        setTimeout(() => setSuccessMessage(null), 2000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnlink = async (targetSongId: string) => {
    setIsProcessing(true);
    try {
      await unlinkSongs(currentSong.id, targetSongId);
      setSuccessMessage('Lien supprimé');
      setTimeout(() => setSuccessMessage(null), 2000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateNewTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    try {
      const trimmedArtist = newVersionArtist.trim();
      const isDiffArtist = Boolean(trimmedArtist && trimmedArtist.toLowerCase() !== (currentSong.artist || '').toLowerCase());
      const defaultTitle = isDiffArtist ? currentSong.title : `${currentSong.title} - ${newVersionLanguage}`;
      const generatedTitle = newVersionTitle.trim() || defaultTitle;
      await createLanguageVersion(currentSong.id, newVersionLanguage, generatedTitle, trimmedArtist || undefined);
      setSuccessMessage(isDiffArtist ? `Version ${trimmedArtist} créée` : `Version ${newVersionLanguage} créée`);
      setNewVersionTitle('');
      setNewVersionArtist('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenSong = (targetSong: Song) => {
    if (onSelectSong) {
      onSelectSong(targetSong);
    } else {
      setSelectedSong(targetSong);
    }
    onClose();
  };

  return (
    <div 
      role="dialog"
      aria-modal="true"
      aria-labelledby="language-version-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isProcessing) onClose();
      }}
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-100"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#171719] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="language-version-modal-title" className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                Versions et Langues du chant
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                {currentSong.title}{currentSong.artist ? ` · ${currentSong.artist}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les versions du chant"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white rounded-xl bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#222225] border border-transparent hover:border-slate-300 dark:hover:border-[#333] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Song Language Selector */}
        <div className="p-3.5 bg-slate-50 dark:bg-[#18181C] border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-gray-400 font-medium">Langue de ce chant :</span>
            <span className={`px-2 py-0.5 rounded text-xs font-bold border ${currentSongLangMeta.badgeClass}`}>
              {currentSongLangMeta.name}
            </span>
          </div>

          {canManageSongs ? (
            <div className="min-w-[140px]">
              <AppSelect
                value={currentSong.language || 'Français'}
                onChange={handleUpdateCurrentLanguage}
                ariaLabel="Langue de ce chant"
                menuAlign="right"
                menuMinWidth={170}
                options={PRESET_LANGUAGES.map(lang => ({
                  value: lang.name,
                  label: lang.name
                }))}
                triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#202024] hover:bg-slate-200 dark:hover:bg-[#28282E] text-xs text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] rounded-lg px-2.5 py-1 font-medium"
              />
            </div>
          ) : (
            <span className="text-[10px] text-gray-500 font-medium">
              Mode consultation
            </span>
          )}
        </div>

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 animate-in fade-in duration-100">
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 flex-1 min-h-0 overflow-y-auto space-y-5">
          
          {/* Section 1: Linked Versions List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h4 className="text-xs font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{canManageSongs ? 'Versions liées' : 'Versions disponibles'}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-[#EDF1F5] dark:bg-[#202024] border border-slate-300 dark:border-[#333] text-[10px] font-mono tabular-nums text-slate-700 dark:text-gray-300">
                  {linkedVersions.length}
                </span>
              </h4>
              {!canManageSongs && (
                <span className="text-[10px] text-gray-500 font-medium">
                  Consultation seule
                </span>
              )}
            </div>

            {linkedVersions.length === 0 ? (
              <div className="text-center py-5 bg-slate-50 dark:bg-[#18181C] rounded-lg border border-slate-200 dark:border-[#242428] px-4">
                <Link2 className="w-6 h-6 text-slate-500 dark:text-gray-600 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Aucune autre version liée pour l'instant
                </p>
                <p className="text-[11px] text-gray-500 mt-1 max-w-xs mx-auto">
                  {canManageSongs
                    ? suggestedMatches.length > 0
                      ? `${suggestedMatches.length} chant${suggestedMatches.length > 1 ? 's portent' : ' porte'} déjà un titre identique ci-dessous.`
                      : "Reliez une version existante ou créez-en une nouvelle ci-dessous."
                    : "Ce chant ne possède pas encore d'autre version liée."}
                </p>
              </div>
            ) : (
                <div className="space-y-2">
                  <div className="text-[11px] text-slate-600 dark:text-gray-400 font-medium px-1">
                    Versions disponibles (langues & artistes) :
                  </div>

                  {/* Current Active Song Row */}
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-500/40 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${currentSongLangMeta.badgeClass}`}>
                        {currentSongLangMeta.name}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span>{currentSong.title}</span>
                          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal">version actuelle</span>
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                          {currentSong.artist || 'Auteur inconnu'} • Tonalité {currentSong.key}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Linked Songs List */}
                  {linkedVersions.map((linkedSong) => {
                    const lMeta = getLanguageMeta(linkedSong.language);
                    return (
                      <div
                        key={linkedSong.id}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-[#18181C] hover:bg-slate-200/70 dark:hover:bg-[#1E1E22] border border-slate-300 dark:border-[#28282C] hover:border-slate-400 dark:hover:border-[#38383E] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${lMeta.badgeClass}`}>
                            {lMeta.name}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 dark:text-gray-200 truncate">
                              {linkedSong.title}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                              {linkedSong.artist || 'Auteur inconnu'} • Tonalité {linkedSong.key}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenSong(linkedSong)}
                            className="px-2.5 py-1 rounded bg-blue-600/20 hover:bg-blue-600/40 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Consulter cette version"
                          >
                            <span>Consulter</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>

                          {canManageSongs && (
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleUnlink(linkedSong.id)}
                              className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#242428] hover:bg-rose-100 dark:hover:bg-rose-950/40 text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 border border-slate-300 dark:border-[#333] hover:border-rose-500/30 transition-colors cursor-pointer"
                              title="Délier cette version"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
          </section>

          {/* Section 2: Link Existing Song */}
          {canManageSongs && (
            <section className="pt-4 border-t border-slate-200 dark:border-[#222224] space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h4 className="text-xs font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Lier un chant</span>
                  {suggestedMatches.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500/15 border border-amber-500/40 text-[10px] font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300" title={`${suggestedMatches.length} suggestion(s) au même titre`}>
                      {suggestedMatches.length}
                    </span>
                  )}
                </h4>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Rechercher par titre, artiste ou langue..."
                  value={searchSongQuery}
                  onChange={(e) => setSearchSongQuery(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E32] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {filteredSuggestedMatches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Versions suggérées (même titre)
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                        {filteredSuggestedMatches.length}
                      </span>
                    </div>
                    {filteredSuggestedMatches.map(({ song: item, isDifferentArtist, isDifferentLanguage }) => {
                      const lMeta = getLanguageMeta(item.language);
                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 hover:bg-amber-100/70 dark:hover:bg-amber-950/35 border border-amber-400/50 dark:border-amber-500/35 flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lMeta.badgeClass}`}>
                              {lMeta.code}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {item.title}
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                                {item.artist || 'Auteur inconnu'}
                                {' · '}
                                <span className="tabular-nums">Tonalité {item.key || '—'}</span>
                                {isDifferentArtist && ' · Artiste différent'}
                                {isDifferentLanguage && ' · Autre langue'}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleLink(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors shadow-xs shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Lier</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  {filteredSuggestedMatches.length > 0 && (
                    <div className="px-1 pt-1 text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                      Autres chants du répertoire
                    </div>
                  )}
                  {availableSongsToLink.length === 0 && filteredSuggestedMatches.length === 0 ? (
                    <div className="text-center py-6 text-gray-500 text-xs">
                      Aucun chant correspondant disponible
                    </div>
                  ) : (
                    availableSongsToLink.map((item) => {
                      const lMeta = getLanguageMeta(item.language);
                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#18181C] hover:bg-slate-200/70 dark:hover:bg-[#1F1F24] border border-slate-300 dark:border-[#28282C] flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lMeta.badgeClass}`}>
                              {lMeta.code}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                                {item.title}
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-gray-400 truncate">
                                {item.artist || 'Auteur inconnu'} · <span className="tabular-nums">{item.key || '—'}</span> · {lMeta.name}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleLink(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors shadow-xs shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Lier</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Section 3: Create New Version (Language or Artist) */}
          {canManageSongs && (
            <section className="pt-4 border-t border-slate-200 dark:border-[#222224] space-y-3">
              <div className="flex items-center gap-1.5 px-0.5">
                <Copy className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <h4 className="text-xs font-bold text-slate-800 dark:text-gray-200">
                  Nouvelle version
                </h4>
              </div>

              <form onSubmit={handleCreateNewTranslation} className="space-y-3">
                <div className="p-3 bg-blue-50 dark:bg-blue-950/20 border border-blue-500/30 rounded-lg text-xs text-blue-700 dark:text-blue-200">
                  Crée une copie liée avec les mêmes accords, tempo et tonalité que <span className="font-bold text-slate-900 dark:text-white">{currentSong.title}</span> (langue différente ou version d'un autre artiste).
                </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                  Artiste / Version (optionnel)
                </label>
                <input
                  type="text"
                  placeholder={currentSong.artist ? `ex: autre artiste que ${currentSong.artist}` : 'ex: Hillsong, Exo, Impact...'}
                  value={newVersionArtist}
                  onChange={(e) => setNewVersionArtist(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                  Langue cible *
                </label>
                <AppSelect
                  value={newVersionLanguage}
                  onChange={setNewVersionLanguage}
                  ariaLabel="Langue cible"
                  size="md"
                  options={PRESET_LANGUAGES.map(lang => ({
                    value: lang.name,
                    label: lang.name
                  }))}
                  triggerClassName="w-full bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                  Titre de la nouvelle version
                </label>
                <input
                  type="text"
                  placeholder={newVersionArtist.trim() ? currentSong.title : `ex: ${currentSong.title} - ${newVersionLanguage}`}
                  value={newVersionTitle}
                  onChange={(e) => setNewVersionTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-xs font-bold text-white shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Créer la version liée</span>
                </button>
              </div>
            </form>
            </section>
          )}

        </div>

        {/* Footer */}
        <div className="p-3 bg-white dark:bg-[#111113] border-t border-slate-200 dark:border-[#222224] flex items-center justify-between text-xs text-slate-600 dark:text-gray-400">
          <span>{linkedVersions.length + 1} version{linkedVersions.length > 0 ? 's' : ''} au total</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 transition-colors font-medium cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
