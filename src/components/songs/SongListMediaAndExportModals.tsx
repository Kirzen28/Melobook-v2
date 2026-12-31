import React, { useEffect, useState } from 'react';
import { Song } from '../../types';
import { ArtistManagerModal } from '../ArtistManagerModal';
import { CategoryManagerModal } from '../CategoryManagerModal';
import { SetlistPdfModal } from '../SetlistPdfModal';
import { MediaLinkSearchPanel } from '../MediaLinkSearchPanel';
import { Check, ExternalLink, Loader2, Music, Play, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useEscapeKey } from '../../utils/useEscapeKey';

export interface SongListMediaAndExportModalsProps {
  audioLinkAudioInput: string;
  audioLinkSong: Song | null;
  audioLinkSpotifyInput: string;
  audioLinkYoutubeInput: string;
  exportNotification: string | null;
  handleClearAudioLinks: () => Promise<void>;
  handleSaveAudioLinks: () => Promise<void>;
  isArtistManagerOpen: boolean;
  isCategoryManagerOpen: boolean;
  isSavingAudioLink: boolean;
  selectedAuthors: string[];
  selectedCategories: string[];
  setAudioLinkAudioInput: React.Dispatch<React.SetStateAction<string>>;
  setAudioLinkSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setAudioLinkSpotifyInput: React.Dispatch<React.SetStateAction<string>>;
  setAudioLinkYoutubeInput: React.Dispatch<React.SetStateAction<string>>;
  setIsArtistManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCategoryManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSongToExportPdf: React.Dispatch<React.SetStateAction<Song | null>>;
  songToExportPdf: Song | null;
  toggleAuthorFilter: (authorName: string) => void;
  toggleCategoryFilter: (catName: string) => void;
}

export const SongListMediaAndExportModals: React.FC<SongListMediaAndExportModalsProps> = ({
  audioLinkAudioInput,
  audioLinkSong,
  audioLinkSpotifyInput,
  audioLinkYoutubeInput,
  exportNotification,
  handleClearAudioLinks,
  handleSaveAudioLinks,
  isArtistManagerOpen,
  isCategoryManagerOpen,
  isSavingAudioLink,
  selectedAuthors,
  selectedCategories,
  setAudioLinkAudioInput,
  setAudioLinkSong,
  setAudioLinkSpotifyInput,
  setAudioLinkYoutubeInput,
  setIsArtistManagerOpen,
  setIsCategoryManagerOpen,
  setSongToExportPdf,
  songToExportPdf,
  toggleAuthorFilter,
  toggleCategoryFilter,
}) => {
  const [showInternetSearch, setShowInternetSearch] = useState(false);

  useEffect(() => {
    setShowInternetSearch(false);
  }, [audioLinkSong?.id]);

  useEscapeKey(Boolean(audioLinkSong && !isSavingAudioLink), () => setAudioLinkSong(null));
  return (
    <>
      {/* Toast Notification for Export */}
      {exportNotification && (
        <div className="fixed top-[calc(var(--app-header-offset)+0.75rem)] left-[max(1rem,var(--safe-left))] z-50 bg-slate-50 dark:bg-[#18181B] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333] shadow-2xl rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs font-medium animate-in fade-in slide-in-from-top-3 duration-200">
          <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{exportNotification}</span>
        </div>
      )}

      {/* Single Song PDF Export & Share Modal */}
      {songToExportPdf && (
        <SetlistPdfModal
          setlist={{
            id: `single-song-${songToExportPdf.id}`,
            groupId: songToExportPdf.groupId,
            name: songToExportPdf.title,
            date: new Date().toISOString().split('T')[0],
            songIds: [songToExportPdf.id],
            targetDuration: 5
          }}
          songs={[songToExportPdf]}
          mode="song"
          onClose={() => setSongToExportPdf(null)}
        />
      )}

      {/* Modal d'édition des liens Audio et YouTube externes */}
      {audioLinkSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-label="Liens Audio et Vidéo"
          onClick={() => { if (!isSavingAudioLink) setAudioLinkSong(null); }}
        >
          <div 
            className="w-full max-w-lg max-h-[90dvh] bg-slate-50 dark:bg-[#141417] border border-slate-300 dark:border-[#2A2A32] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#222228] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Play className="w-5 h-5 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    Liens Audio & Vidéo
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {audioLinkSong.title} {audioLinkSong.artist ? `• ${audioLinkSong.artist}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAudioLinkSong(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202026] transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-4 text-xs overflow-y-auto custom-scrollbar">
              <p className="text-slate-600 dark:text-gray-400 text-xs leading-relaxed">
                Configurez une vidéo YouTube ou une piste audio externe pour ce chant. Un bouton de lecture (Play) apparaîtra automatiquement dans le lecteur de partition.
              </p>

              {/* Recherche internet combinée YouTube & Spotify */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowInternetSearch((prev) => !prev)}
                  aria-expanded={showInternetSearch}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    showInternetSearch
                      ? 'bg-blue-600/15 border-blue-500/50 text-blue-700 dark:text-blue-300'
                      : 'bg-[#EDF1F5] dark:bg-[#1B1B1E] hover:bg-blue-500/10 border-slate-300 dark:border-[#333] hover:border-blue-500/45 text-slate-800 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>Rechercher sur internet (YouTube &amp; Spotify)</span>
                </button>

                {showInternetSearch && (
                  <MediaLinkSearchPanel
                    title={audioLinkSong.title}
                    artist={audioLinkSong.artist}
                    currentYoutubeUrl={audioLinkYoutubeInput}
                    currentSpotifyUrl={audioLinkSpotifyInput}
                    onSelectYoutube={(url) => setAudioLinkYoutubeInput(url)}
                    onSelectSpotify={(url) => setAudioLinkSpotifyInput(url)}
                    onClose={() => setShowInternetSearch(false)}
                  />
                )}
              </div>

              {/* Champ Lien YouTube */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-red-500 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                    </svg>
                    <span>Lien vidéo YouTube</span>
                  </label>
                  {audioLinkYoutubeInput.trim() && (
                    <a
                      href={audioLinkYoutubeInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://www.youtube.com/watch?v=... ou https://youtu.be/..."
                  value={audioLinkYoutubeInput}
                  onChange={(e) => setAudioLinkYoutubeInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-red-500 rounded-lg px-3 text-xs text-red-700 dark:text-red-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>

              {/* Champ Lien Spotify */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>
                    </svg>
                    <span>Lien Spotify (morceau, album)</span>
                  </label>
                  {audioLinkSpotifyInput.trim() && (
                    <a
                      href={audioLinkSpotifyInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://open.spotify.com/track/..."
                  value={audioLinkSpotifyInput}
                  onChange={(e) => setAudioLinkSpotifyInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-emerald-500 rounded-lg px-3 text-xs text-emerald-700 dark:text-emerald-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>

              {/* Champ Lien Audio externe */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Lien Audio direct (MP3 / flux)</span>
                  </label>
                  {audioLinkAudioInput.trim() && (
                    <a
                      href={audioLinkAudioInput.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tester</span>
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="ex: https://domaine.com/enregistrement.mp3 ou lien streaming..."
                  value={audioLinkAudioInput}
                  onChange={(e) => setAudioLinkAudioInput(e.target.value)}
                  className="w-full h-9 bg-[#EDF1F5] dark:bg-[#1B1B1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] focus:border-emerald-500 rounded-lg px-3 text-xs text-emerald-700 dark:text-emerald-200 placeholder-slate-400 dark:placeholder-gray-500 font-mono focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-3.5 border-t border-slate-200 dark:border-[#222228] bg-white dark:bg-[#101013] flex items-center justify-between">
              {(audioLinkSong.youtubeUrl || audioLinkSong.spotifyUrl || audioLinkSong.audioUrl) ? (
                <button
                  type="button"
                  onClick={handleClearAudioLinks}
                  disabled={isSavingAudioLink}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 transition-colors inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer les liens</span>
                </button>
              ) : <div />}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAudioLinkSong(null)}
                  disabled={isSavingAudioLink}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202026] border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleSaveAudioLinks}
                  disabled={isSavingAudioLink}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-blue-600/20"
                >
                  {isSavingAudioLink ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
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

      <ArtistManagerModal
        isOpen={isArtistManagerOpen}
        onClose={() => setIsArtistManagerOpen(false)}
        selectedAuthors={selectedAuthors}
        onToggleAuthor={toggleAuthorFilter}
      />

      <CategoryManagerModal
        isOpen={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
        selectedCategories={selectedCategories}
        onToggleCategory={toggleCategoryFilter}
      />
    </>
  );
};
