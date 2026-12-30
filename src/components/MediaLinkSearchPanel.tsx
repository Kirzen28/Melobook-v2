import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Loader2, Play, RotateCcw, Search, SearchX, X } from 'lucide-react';
import {
  buildDefaultMediaSearchQuery,
  searchSingleMediaSource,
  type MediaSearchSource,
  type SpotifyLinkResult,
  type YouTubeLinkResult,
} from '../services/mediaLinkSearchClient';
import {
  getSpotifyEmbedUrl,
  getYouTubeEmbedUrl,
  getYouTubeVideoId,
  normalizeSpotifyUrl,
} from '../utils/chordUtils';

export interface MediaLinkSearchPanelProps {
  title?: string;
  artist?: string;
  currentYoutubeUrl?: string;
  currentSpotifyUrl?: string;
  initialSource?: MediaSearchSource;
  hideTabs?: boolean;
  onSelectYoutube: (url: string) => void;
  onSelectSpotify: (url: string) => void;
  onClose?: () => void;
  className?: string;
}

interface SourceState<T> {
  isLoading: boolean;
  items: T[];
  error: string | null;
  hasSearched: boolean;
  lastQuery: string;
}

const createInitialSourceState = <T,>(): SourceState<T> => ({
  isLoading: false,
  items: [],
  error: null,
  hasSearched: false,
  lastQuery: '',
});

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={`${className} fill-current shrink-0`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

const SpotifyIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={`${className} fill-current shrink-0`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
  </svg>
);

const SPOTIFY_KIND_BADGE: Record<'track' | 'album' | 'playlist', string> = {
  track: 'Titre',
  album: 'Album',
  playlist: 'Playlist',
};

function getSafeYouTubePreviewEmbed(url: string): string | null {
  const embed = getYouTubeEmbedUrl(url);
  if (!embed) return null;
  try {
    const parsed = new URL(embed);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'www.youtube-nocookie.com') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function getSafeSpotifyPreviewEmbed(url: string): string | null {
  const normalized = normalizeSpotifyUrl(url);
  if (!normalized) return null;
  const embed = getSpotifyEmbedUrl(normalized);
  if (!embed) return null;
  try {
    const parsed = new URL(embed);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'open.spotify.com') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export const MediaLinkSearchPanel: React.FC<MediaLinkSearchPanelProps> = ({
  title = '',
  artist = '',
  currentYoutubeUrl = '',
  currentSpotifyUrl = '',
  initialSource = 'youtube',
  hideTabs = false,
  onSelectYoutube,
  onSelectSpotify,
  onClose,
  className = '',
}) => {
  const defaultQuery = buildDefaultMediaSearchQuery(title, artist);
  const [query, setQuery] = useState(defaultQuery);
  const [activeSource, setActiveSource] = useState<MediaSearchSource>(initialSource);
  const [youtubeState, setYoutubeState] = useState<SourceState<YouTubeLinkResult>>(createInitialSourceState);
  const [spotifyState, setSpotifyState] = useState<SourceState<SpotifyLinkResult>>(createInitialSourceState);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const abortRefs = useRef<Record<MediaSearchSource, AbortController | null>>({
    youtube: null,
    spotify: null,
  });

  useEffect(() => {
    setActiveSource(initialSource);
    setPreviewKey(null);
  }, [initialSource]);

  useEffect(() => {
    setQuery(defaultQuery);
  }, [defaultQuery]);

  useEffect(() => {
    return () => {
      abortRefs.current.youtube?.abort();
      abortRefs.current.spotify?.abort();
    };
  }, []);

  const cancelSearch = useCallback((source: MediaSearchSource) => {
    abortRefs.current[source]?.abort();
    abortRefs.current[source] = null;
    if (source === 'youtube') {
      setYoutubeState((prev) => ({ ...prev, isLoading: false }));
    } else {
      setSpotifyState((prev) => ({ ...prev, isLoading: false }));
    }
  }, []);

  const runSearch = useCallback(async (source: MediaSearchSource, rawQuery: string) => {
    const clean = rawQuery.trim();
    if (!clean) return;

    abortRefs.current[source]?.abort();
    const controller = new AbortController();
    abortRefs.current[source] = controller;

    setPreviewKey(null);
    setActiveSource(source);

    if (source === 'youtube') {
      setYoutubeState((prev) => ({ ...prev, isLoading: true, error: null, lastQuery: clean }));
      const result = await searchSingleMediaSource(clean, 'youtube', controller.signal);
      if (result.aborted) return;
      if (abortRefs.current.youtube === controller) abortRefs.current.youtube = null;
      setYoutubeState({
        isLoading: false,
        items: result.items,
        error: result.error || null,
        hasSearched: true,
        lastQuery: result.query || clean,
      });
    } else {
      setSpotifyState((prev) => ({ ...prev, isLoading: true, error: null, lastQuery: clean }));
      const result = await searchSingleMediaSource(clean, 'spotify', controller.signal);
      if (result.aborted) return;
      if (abortRefs.current.spotify === controller) abortRefs.current.spotify = null;
      setSpotifyState({
        isLoading: false,
        items: result.items,
        error: result.error || null,
        hasSearched: true,
        lastQuery: result.query || clean,
      });
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void runSearch(activeSource, query);
  };

  const handleSwitchTab = (source: MediaSearchSource) => {
    setActiveSource(source);
    setPreviewKey(null);
  };

  const activeState = activeSource === 'youtube' ? youtubeState : spotifyState;
  const currentYtId = currentYoutubeUrl ? getYouTubeVideoId(currentYoutubeUrl) : null;
  const currentSpNormalized = currentSpotifyUrl ? normalizeSpotifyUrl(currentSpotifyUrl) : null;
  const isYoutube = activeSource === 'youtube';

  return (
    <div
      className={`space-y-2 text-xs ${className}`}
      role="region"
      aria-label={`Recherche ${isYoutube ? 'YouTube' : 'Spotify'}`}
    >
      {/* Compact tabs (only when not already embedded inside a platform tab) */}
      {!hideTabs && (
        <div className="flex items-center gap-1.5">
          <div className="flex-1 grid grid-cols-2 gap-1.5" role="tablist" aria-label="Plateforme">
            <button
              type="button"
              role="tab"
              aria-selected={isYoutube}
              onClick={() => handleSwitchTab('youtube')}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isYoutube
                  ? 'bg-red-500/15 border-red-500/50 text-red-700 dark:text-red-300'
                  : 'bg-[#EDF1F5] dark:bg-[#1A1A22] hover:bg-red-500/10 border-slate-300 dark:border-[#343440] text-slate-600 dark:text-gray-300'
              }`}
            >
              <YouTubeIcon className={`w-3.5 h-3.5 ${isYoutube ? 'text-red-600 dark:text-red-400' : 'text-slate-400 dark:text-gray-500'}`} />
              <span>YouTube</span>
              {youtubeState.hasSearched && !youtubeState.isLoading && !youtubeState.error && (
                <span className="text-[10px] opacity-75">{youtubeState.items.length}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isYoutube}
              onClick={() => handleSwitchTab('spotify')}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                !isYoutube
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#EDF1F5] dark:bg-[#1A1A22] hover:bg-emerald-500/10 border-slate-300 dark:border-[#343440] text-slate-600 dark:text-gray-300'
              }`}
            >
              <SpotifyIcon className={`w-3.5 h-3.5 ${!isYoutube ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-gray-500'}`} />
              <span>Spotify</span>
              {spotifyState.hasSearched && !spotifyState.isLoading && !spotifyState.error && (
                <span className="text-[10px] opacity-75">{spotifyState.items.length}</span>
              )}
            </button>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              title="Fermer"
              className="h-8 w-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1A1A22] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300 dark:border-[#343440] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Single compact search line */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Titre, artiste..."
          aria-label={`Rechercher sur ${isYoutube ? 'YouTube' : 'Spotify'}`}
          maxLength={200}
          className={`flex-1 min-w-0 h-9 rounded-lg px-2.5 text-xs bg-white dark:bg-[#1A1A22] border border-slate-300 dark:border-[#343440] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 transition-colors ${
            isYoutube
              ? 'focus:border-red-500 focus:ring-red-500/20'
              : 'focus:border-emerald-500 focus:ring-emerald-500/20'
          }`}
        />
        <button
          type="submit"
          disabled={activeState.isLoading || !query.trim()}
          title={`Chercher sur ${isYoutube ? 'YouTube' : 'Spotify'}`}
          aria-label={`Chercher sur ${isYoutube ? 'YouTube' : 'Spotify'}`}
          className={`h-9 px-3 rounded-lg border text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
            isYoutube
              ? 'bg-red-600 hover:bg-red-500 border-red-600'
              : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600'
          }`}
        >
          {activeState.isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Search className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">Chercher</span>
        </button>
      </form>

      {/* Loading state with Cancel */}
      {activeState.isLoading && (
        <div className="flex items-center justify-between gap-2 py-2 px-2.5 rounded-lg bg-white/80 dark:bg-[#18181E] border border-slate-200 dark:border-[#2A2A34] text-slate-700 dark:text-gray-300">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2
              className={`w-3.5 h-3.5 animate-spin shrink-0 ${
                isYoutube ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            <span className="truncate text-[11px]">
              {isYoutube ? 'YouTube…' : 'Spotify…'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => cancelSearch(activeSource)}
            className="px-2 py-0.5 rounded-md bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-slate-200 dark:hover:bg-[#2E2E38] border border-slate-300 dark:border-[#363642] text-slate-700 dark:text-gray-200 text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
          >
            Annuler
          </button>
        </div>
      )}

      {/* Error state with Retry */}
      {!activeState.isLoading && activeState.error && (
        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 leading-snug">
            {activeState.error}
          </p>
          <button
            type="button"
            onClick={() => void runSearch(activeSource, activeState.lastQuery || query)}
            className="px-2 py-1 rounded-md bg-white dark:bg-[#22222A] hover:bg-slate-100 dark:hover:bg-[#2E2E38] border border-slate-300 dark:border-[#363642] text-slate-700 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Réessayer</span>
          </button>
        </div>
      )}

      {/* YouTube Results */}
      {isYoutube && !youtubeState.isLoading && !youtubeState.error && youtubeState.hasSearched && (
        <div className="rounded-lg bg-white/80 dark:bg-[#17171D] border border-slate-200 dark:border-[#2A2A34] overflow-hidden max-h-[20rem] overflow-y-auto custom-scrollbar">
          {youtubeState.items.length === 0 ? (
            <div className="p-2.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-gray-400">
              <SearchX className="w-3.5 h-3.5 shrink-0" />
              <span>Aucun résultat</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-[#24242E]">
              {youtubeState.items.map((item) => {
                const isSelected = Boolean(currentYtId && currentYtId === item.id);
                const rowPreviewKey = `yt:${item.id}`;
                const isPreviewing = previewKey === rowPreviewKey;
                const embedUrl = isPreviewing ? getSafeYouTubePreviewEmbed(item.url) : null;
                return (
                  <div
                    key={item.id}
                    className={`p-1.5 space-y-1.5 transition-colors ${
                      isSelected
                        ? 'bg-red-500/10'
                        : 'hover:bg-slate-100/80 dark:hover:bg-[#1E1E26]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewKey(isPreviewing ? null : rowPreviewKey)}
                        title="Aperçu"
                        aria-label={`Aperçu de ${item.title}`}
                        className="relative w-14 aspect-video rounded overflow-hidden bg-slate-200 dark:bg-[#101014] border border-slate-300/70 dark:border-[#2E2E38] shrink-0 cursor-pointer group"
                      >
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/30 group-hover:bg-black/50 flex items-center justify-center transition-colors">
                          {isPreviewing ? (
                            <X className="w-3 h-3 text-white drop-shadow" />
                          ) : (
                            <Play className="w-3 h-3 text-white fill-current drop-shadow" />
                          )}
                        </span>
                        {item.duration && (
                          <span className="absolute bottom-0 right-0 px-0.5 bg-black/80 text-white text-[8px] font-semibold leading-tight">
                            {item.duration}
                          </span>
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[11px] font-semibold text-slate-900 dark:text-white truncate"
                          title={item.title}
                        >
                          {item.title}
                        </div>
                        {item.channel && (
                          <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                            {item.channel}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewKey(isPreviewing ? null : rowPreviewKey)}
                          title={isPreviewing ? 'Fermer' : 'Aperçu'}
                          aria-label={isPreviewing ? 'Fermer' : `Écouter ${item.title}`}
                          className={`p-1.5 rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center ${
                            isPreviewing
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-red-500/15 border-slate-300 dark:border-[#363642] text-red-700 dark:text-red-300'
                          }`}
                        >
                          {isPreviewing ? <X className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                        </button>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Ouvrir"
                          aria-label={`Ouvrir ${item.title}`}
                          className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-slate-200 dark:hover:bg-[#2E2E38] border border-slate-300 dark:border-[#363642] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewKey(null);
                            onSelectYoutube(item.url);
                          }}
                          className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-red-500/10 hover:bg-red-600 border-red-500/40 hover:border-red-600 text-red-700 dark:text-red-300 hover:text-white'
                          }`}
                        >
                          {isSelected ? <Check className="w-3 h-3 shrink-0" /> : <span>Choisir</span>}
                        </button>
                      </div>
                    </div>

                    {isPreviewing && embedUrl && (
                      <div className="rounded-md overflow-hidden border border-red-500/35 bg-black aspect-video">
                        <iframe
                          key={embedUrl}
                          src={embedUrl}
                          title={`Aperçu : ${item.title}`}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          loading="lazy"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Spotify Results */}
      {!isYoutube && !spotifyState.isLoading && !spotifyState.error && spotifyState.hasSearched && (
        <div className="rounded-lg bg-white/80 dark:bg-[#17171D] border border-slate-200 dark:border-[#2A2A34] overflow-hidden max-h-[20rem] overflow-y-auto custom-scrollbar">
          {spotifyState.items.length === 0 ? (
            <div className="p-2.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-gray-400">
              <SearchX className="w-3.5 h-3.5 shrink-0" />
              <span>Aucun résultat</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-[#24242E]">
              {spotifyState.items.map((item) => {
                const isSelected = Boolean(currentSpNormalized && currentSpNormalized === item.url);
                const rowPreviewKey = `sp:${item.id}`;
                const isPreviewing = previewKey === rowPreviewKey;
                const embedUrl = isPreviewing ? getSafeSpotifyPreviewEmbed(item.url) : null;
                const embedHeight = item.kind === 'track' ? 80 : 152;
                return (
                  <div
                    key={item.url}
                    className={`p-1.5 space-y-1.5 transition-colors ${
                      isSelected
                        ? 'bg-emerald-500/10'
                        : 'hover:bg-slate-100/80 dark:hover:bg-[#1E1E26]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewKey(isPreviewing ? null : rowPreviewKey)}
                        title="Aperçu"
                        aria-label={`Aperçu de ${item.title}`}
                        className="relative w-9 h-9 rounded overflow-hidden bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 cursor-pointer group"
                      >
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <SpotifyIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          {isPreviewing ? (
                            <X className="w-3 h-3 text-white drop-shadow" />
                          ) : (
                            <Play className="w-3 h-3 text-white fill-current drop-shadow" />
                          )}
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[11px] font-semibold text-slate-900 dark:text-white truncate"
                          title={item.title}
                        >
                          {item.title}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                          {SPOTIFY_KIND_BADGE[item.kind]} · {item.subtitle}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewKey(isPreviewing ? null : rowPreviewKey)}
                          title={isPreviewing ? 'Fermer' : 'Aperçu'}
                          aria-label={isPreviewing ? 'Fermer' : `Écouter ${item.title}`}
                          className={`p-1.5 rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center ${
                            isPreviewing
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-emerald-500/15 border-slate-300 dark:border-[#363642] text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isPreviewing ? <X className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                        </button>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Ouvrir"
                          aria-label={`Ouvrir ${item.title}`}
                          className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-slate-200 dark:hover:bg-[#2E2E38] border border-slate-300 dark:border-[#363642] text-slate-600 dark:text-gray-300 inline-flex items-center justify-center transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewKey(null);
                            onSelectSpotify(item.url);
                          }}
                          className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-emerald-500/10 hover:bg-emerald-600 border-emerald-500/40 hover:border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white'
                          }`}
                        >
                          {isSelected ? <Check className="w-3 h-3 shrink-0" /> : <span>Choisir</span>}
                        </button>
                      </div>
                    </div>

                    {isPreviewing && embedUrl && (
                      <div className="rounded-md overflow-hidden border border-emerald-500/35 bg-[#121216]">
                        <iframe
                          key={embedUrl}
                          src={embedUrl}
                          title={`Aperçu : ${item.title}`}
                          width="100%"
                          height={embedHeight}
                          className="w-full border-0 block"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
