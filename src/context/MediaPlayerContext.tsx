import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';
import {
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Pen,
  Play,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { Song } from '../types';
import { useApp } from './AppContext';
import {
  fetchYouTubeDuration,
  getSpotifyEmbedUrl,
  getYouTubeEmbedUrl,
  getYouTubeVideoId,
  normalizeSpotifyUrl,
  normalizeYouTubeUrl,
  stripParentheses,
  syncYoutubeDirectiveInChordPro
} from '../utils/chordUtils';

/** Matches firebase-blueprint.json Song.youtubeUrl and Song.spotifyUrl maxLength. */
export const MAX_MEDIA_URL_LENGTH = 1000;

export type MediaSource = 'youtube' | 'spotify';

export const YouTubeGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={`${className} fill-current shrink-0`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const SpotifyGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={`${className} fill-current shrink-0`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
  </svg>
);

export function sanitizeExternalHttpUrl(raw?: string | null, normalizeYoutube = false): string | null {
  if (!raw) return null;
  const candidate = normalizeYoutube ? normalizeYouTubeUrl(raw) : raw.trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildYoutubeSearchUrl(song: Pick<Song, 'title' | 'artist'>): string {
  const cleanTitle = stripParentheses(song.title) || song.title;
  const query = [cleanTitle, song.artist].filter(Boolean).join(' ').trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function buildSpotifySearchUrl(song: Pick<Song, 'title' | 'artist'>): string {
  const cleanTitle = stripParentheses(song.title) || song.title;
  const query = [cleanTitle, song.artist].filter(Boolean).join(' ').trim();
  return `https://open.spotify.com/search/${encodeURIComponent(query)}`;
}

export function validateYouTubeLinkInput(raw: string): {
  valid: boolean;
  normalized: string;
  videoId: string | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, normalized: '', videoId: null, error: null };
  const normalized = normalizeYouTubeUrl(trimmed);
  if (normalized.length > MAX_MEDIA_URL_LENGTH) {
    return {
      valid: false,
      normalized,
      videoId: null,
      error: `Le lien dépasse la limite de ${MAX_MEDIA_URL_LENGTH} caractères.`
    };
  }
  const videoId = getYouTubeVideoId(normalized);
  if (!videoId) {
    return {
      valid: false,
      normalized,
      videoId: null,
      error: 'Lien YouTube invalide (ex. youtube.com/watch?v=... ou youtu.be/...).'
    };
  }
  return { valid: true, normalized, videoId, error: null };
}

export function validateSpotifyLinkInput(raw: string): {
  valid: boolean;
  normalized: string;
  embedUrl: string | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, normalized: '', embedUrl: null, error: null };
  if (trimmed.length > MAX_MEDIA_URL_LENGTH) {
    return {
      valid: false,
      normalized: trimmed,
      embedUrl: null,
      error: `Le lien dépasse la limite de ${MAX_MEDIA_URL_LENGTH} caractères.`
    };
  }
  const embedUrl = getSpotifyEmbedUrl(trimmed);
  const normalizedUrl = normalizeSpotifyUrl(trimmed);
  if (!normalizedUrl) {
    return {
      valid: false,
      normalized: trimmed,
      embedUrl: null,
      error: 'Lien Spotify invalide (ex. https://open.spotify.com/track/...).'
    };
  }
  return {
    valid: true,
    normalized: normalizedUrl,
    embedUrl,
    error: null
  };
}

interface MediaPlayerContextValue {
  activePlayerSongId: string | null;
  activePlayerSource: MediaSource | null;
  openMediaSelector: (song: Song) => void;
  closeFloatingPlayer: () => void;
}

const MediaPlayerContext = createContext<MediaPlayerContextValue | null>(null);

export const useMediaPlayer = (): MediaPlayerContextValue => {
  const ctx = useContext(MediaPlayerContext);
  if (!ctx) {
    throw new Error('useMediaPlayer must be used inside MediaPlayerProvider');
  }
  return ctx;
};

export const MediaPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { songs, canManageSongs, updateSong, showNotification } = useApp();

  // Selector / link editor modal
  const [selectorSongId, setSelectorSongId] = useState<string | null>(null);
  const [selectorSnapshot, setSelectorSnapshot] = useState<Song | null>(null);
  const [activeEditSource, setActiveEditSource] = useState<MediaSource | null>(null);
  const [youtubeInput, setYoutubeInput] = useState('');
  const [spotifyInput, setSpotifyInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);

  // Persistent floating mini-player
  const [playerSongId, setPlayerSongId] = useState<string | null>(null);
  const [playerSnapshot, setPlayerSnapshot] = useState<Song | null>(null);
  const [playerSource, setPlayerSource] = useState<MediaSource>('youtube');
  const [isMinimized, setIsMinimized] = useState(false);

  const selectorSong = useMemo(() => {
    if (!selectorSongId) return null;
    return songs.find((s) => s.id === selectorSongId) || selectorSnapshot;
  }, [selectorSongId, songs, selectorSnapshot]);

  const playerSong = useMemo(() => {
    if (!playerSongId) return null;
    return songs.find((s) => s.id === playerSongId) || playerSnapshot;
  }, [playerSongId, songs, playerSnapshot]);

  const openMediaSelector = useCallback(
    (song: Song, preferredEdit?: MediaSource | null) => {
      setSelectorSongId(song.id);
      setSelectorSnapshot(song);
      setYoutubeInput(song.youtubeUrl || '');
      setSpotifyInput(song.spotifyUrl || '');
      setSaveError(null);
      setThumbFailed(false);
      if (canManageSongs) {
        if (preferredEdit !== undefined) {
          setActiveEditSource(preferredEdit);
        } else if (!song.youtubeUrl?.trim()) {
          setActiveEditSource('youtube');
        } else if (!song.spotifyUrl?.trim()) {
          setActiveEditSource('spotify');
        } else {
          setActiveEditSource(null);
        }
      } else {
        setActiveEditSource(null);
      }
    },
    [canManageSongs]
  );

  const closeSelector = useCallback(() => {
    if (isSaving) return;
    setSelectorSongId(null);
    setSelectorSnapshot(null);
    setActiveEditSource(null);
    setSaveError(null);
  }, [isSaving]);

  const launchPlayer = useCallback((song: Song, source: MediaSource) => {
    if (source === 'spotify') return;
    setPlayerSongId(song.id);
    setPlayerSnapshot(song);
    setPlayerSource(source);
    setIsMinimized(false);
    setSelectorSongId(null);
    setSelectorSnapshot(null);
    setActiveEditSource(null);
    setSaveError(null);
  }, []);

  const closeFloatingPlayer = useCallback(() => {
    setPlayerSongId(null);
    setPlayerSnapshot(null);
    setIsMinimized(false);
  }, []);

  useEffect(() => {
    if (!selectorSongId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSelector();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectorSongId, closeSelector]);

  const youtubeValidation = useMemo(() => validateYouTubeLinkInput(youtubeInput), [youtubeInput]);
  const spotifyValidation = useMemo(() => validateSpotifyLinkInput(spotifyInput), [spotifyInput]);

  useEffect(() => {
    setThumbFailed(false);
  }, [youtubeValidation.videoId]);

  const activeValidation = activeEditSource === 'spotify' ? spotifyValidation : youtubeValidation;

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectorSong || !canManageSongs || !activeEditSource || isSaving) return;

    if (!activeValidation.valid) {
      setSaveError(
        activeValidation.error ||
          (activeEditSource === 'youtube'
            ? 'Veuillez saisir un lien YouTube valide.'
            : 'Veuillez saisir un lien Spotify valide.')
      );
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      if (activeEditSource === 'youtube') {
        const nextUrl = youtubeValidation.normalized;
        const updates: Partial<Song> = { youtubeUrl: nextUrl };
        if (selectorSong.contentChordPro) {
          const synced = syncYoutubeDirectiveInChordPro(selectorSong.contentChordPro, nextUrl);
          if (synced !== selectorSong.contentChordPro) {
            updates.contentChordPro = synced;
          }
        }
        const prevUrl = (selectorSong.youtubeUrl || '').trim();
        const shouldAutoDuration =
          selectorSong.durationMode !== 'custom' ||
          !selectorSong.duration ||
          selectorSong.duration === '03:30' ||
          nextUrl !== prevUrl;
        if (shouldAutoDuration) {
          const ytDur = await fetchYouTubeDuration(nextUrl);
          if (ytDur?.formatted) {
            updates.duration = ytDur.formatted;
            updates.durationMode = 'auto';
          }
        }
        await updateSong(selectorSong.id, updates);
        const updatedSong = { ...selectorSong, ...updates };
        setSelectorSnapshot(updatedSong);
        if (playerSongId === selectorSong.id) setPlayerSnapshot(updatedSong);
        setActiveEditSource(null);
        showNotification('Lien YouTube enregistré', 'success');
      } else {
        const nextUrl = spotifyValidation.normalized;
        const updates: Partial<Song> = { spotifyUrl: nextUrl };
        await updateSong(selectorSong.id, updates);
        const updatedSong = { ...selectorSong, ...updates };
        setSelectorSnapshot(updatedSong);
        if (playerSongId === selectorSong.id) setPlayerSnapshot(updatedSong);
        setActiveEditSource(null);
        showNotification('Lien Spotify enregistré', 'success');
      }
    } catch (err) {
      console.error('Erreur enregistrement lien média:', err);
      setSaveError("Impossible d'enregistrer le lien.");
      showNotification("Erreur lors de l'enregistrement", 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async (source: MediaSource) => {
    if (!selectorSong || !canManageSongs || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const updates: Partial<Song> =
        source === 'youtube' ? { youtubeUrl: '' } : { spotifyUrl: '' };
      if (source === 'youtube') {
        if (selectorSong.contentChordPro) {
          const synced = syncYoutubeDirectiveInChordPro(selectorSong.contentChordPro, '');
          if (synced !== selectorSong.contentChordPro) {
            updates.contentChordPro = synced;
          }
        }
        if (selectorSong.durationMode === 'auto') {
          updates.duration = '';
        }
      }
      await updateSong(selectorSong.id, updates);
      const updatedSong = { ...selectorSong, ...updates };
      setSelectorSnapshot(updatedSong);
      if (source === 'youtube') setYoutubeInput('');
      else setSpotifyInput('');

      if (playerSongId === selectorSong.id && playerSource === source) {
        const other: MediaSource = source === 'youtube' ? 'spotify' : 'youtube';
        const otherUrl = other === 'youtube' ? updatedSong.youtubeUrl : updatedSong.spotifyUrl;
        if (otherUrl?.trim()) {
          setPlayerSnapshot(updatedSong);
          setPlayerSource(other);
        } else {
          closeFloatingPlayer();
        }
      } else if (playerSongId === selectorSong.id) {
        setPlayerSnapshot(updatedSong);
      }
      showNotification(source === 'youtube' ? 'Lien YouTube retiré' : 'Lien Spotify retiré', 'success');
    } catch (err) {
      console.error('Erreur suppression lien média:', err);
      setSaveError('Impossible de retirer ce lien.');
      showNotification('Erreur lors de la suppression', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const contextValue = useMemo<MediaPlayerContextValue>(
    () => ({
      activePlayerSongId: playerSongId,
      activePlayerSource: playerSongId ? playerSource : null,
      openMediaSelector: (song: Song) => openMediaSelector(song),
      closeFloatingPlayer
    }),
    [playerSongId, playerSource, openMediaSelector, closeFloatingPlayer]
  );

  const selectorTitle = selectorSong ? stripParentheses(selectorSong.title) || selectorSong.title : '';
  const selectorYoutubeHref = sanitizeExternalHttpUrl(selectorSong?.youtubeUrl, true);
  const selectorSpotifyHref = normalizeSpotifyUrl(selectorSong?.spotifyUrl);
  const hasSelectorYoutube = Boolean(selectorSong?.youtubeUrl?.trim());
  const hasSelectorSpotify = Boolean(selectorSong?.spotifyUrl?.trim());

  const playerTitle = playerSong ? stripParentheses(playerSong.title) || playerSong.title : '';
  const playerHasYoutube = Boolean(playerSong?.youtubeUrl?.trim());
  const playerSpotifyHref = normalizeSpotifyUrl(playerSong?.spotifyUrl);
  const playerHasSpotify = Boolean(playerSpotifyHref);
  const playerYoutubeEmbed = playerSong?.youtubeUrl ? getYouTubeEmbedUrl(playerSong.youtubeUrl) : null;
  const playerExternalUrl =
    playerSource === 'youtube'
      ? sanitizeExternalHttpUrl(playerSong?.youtubeUrl, true)
      : playerSpotifyHref;

  return (
    <MediaPlayerContext.Provider value={contextValue}>
      {children}

      {/* Unified YouTube / Spotify selector modal */}
      {selectorSong && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
          onClick={closeSelector}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="media-selector-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E38] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="p-4 border-b border-slate-200 dark:border-[#24242C] bg-[#EDF1F5] dark:bg-[#1A1A20] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="media-selector-modal-title"
                    className="text-sm font-bold text-slate-900 dark:text-white truncate"
                  >
                    Lecteurs multimédias
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
                    {selectorTitle}
                    {selectorSong.artist ? ` · ${selectorSong.artist}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSelector}
                disabled={isSaving}
                className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer disabled:opacity-50"
                title="Fermer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Two-source chooser */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!hasSelectorYoutube && !canManageSongs}
                  onClick={() => {
                    if (hasSelectorYoutube) {
                      launchPlayer(selectorSong, 'youtube');
                    } else if (canManageSongs) {
                      setSaveError(null);
                      setActiveEditSource(activeEditSource === 'youtube' ? null : 'youtube');
                    }
                  }}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                    hasSelectorYoutube
                      ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-red-500/10 border-red-500/45 hover:border-red-500 text-slate-900 dark:text-white cursor-pointer'
                      : canManageSongs
                        ? `bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262E] text-slate-700 dark:text-gray-200 cursor-pointer ${
                            activeEditSource === 'youtube'
                              ? 'border-red-500/60'
                              : 'border-slate-300 dark:border-[#333]'
                          }`
                        : 'bg-slate-100/70 dark:bg-[#141417] border-slate-200 dark:border-[#24242C] text-slate-400 dark:text-gray-500 cursor-not-allowed'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                      hasSelectorYoutube
                        ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
                        : 'bg-white dark:bg-[#141417] border-slate-300 dark:border-[#333] text-slate-400 dark:text-gray-500'
                    }`}
                  >
                    <YouTubeGlyph className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">YouTube</div>
                    <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                      {hasSelectorYoutube ? 'Écouter' : canManageSongs ? 'Ajouter un lien' : 'Aucun lien'}
                    </div>
                  </div>
                </button>

                {hasSelectorSpotify && selectorSpotifyHref ? (
                  <a
                    href={selectorSpotifyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeSelector}
                    title="Ouvrir sur Spotify"
                    aria-label="Ouvrir sur Spotify"
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-emerald-500/10 border-emerald-500/45 hover:border-emerald-500 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                      <SpotifyGlyph className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">Spotify</div>
                      <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                        Ouvrir l&apos;app
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600/80 dark:text-emerald-400/80 shrink-0" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={!canManageSongs}
                    onClick={() => {
                      if (canManageSongs) {
                        setSaveError(null);
                        setActiveEditSource(activeEditSource === 'spotify' ? null : 'spotify');
                      }
                    }}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                      canManageSongs
                        ? `bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262E] text-slate-700 dark:text-gray-200 cursor-pointer ${
                            activeEditSource === 'spotify'
                              ? 'border-emerald-500/60'
                              : 'border-slate-300 dark:border-[#333]'
                          }`
                        : 'bg-slate-100/70 dark:bg-[#141417] border-slate-200 dark:border-[#24242C] text-slate-400 dark:text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 bg-white dark:bg-[#141417] border-slate-300 dark:border-[#333] text-slate-400 dark:text-gray-500">
                      <SpotifyGlyph className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">Spotify</div>
                      <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                        {canManageSongs ? 'Ajouter un lien' : 'Aucun lien'}
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Quick edit & external links row when links exist */}
              {(hasSelectorYoutube || hasSelectorSpotify) && (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200 dark:border-[#24242C] text-xs">
                  {canManageSongs ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {hasSelectorYoutube && (
                        <button
                          type="button"
                          onClick={() => {
                            setSaveError(null);
                            setActiveEditSource(activeEditSource === 'youtube' ? null : 'youtube');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-red-500/15 border border-slate-300 dark:border-[#333] hover:border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pen className="w-3 h-3 shrink-0" />
                          <span>Modifier YouTube</span>
                        </button>
                      )}
                      {hasSelectorSpotify && (
                        <button
                          type="button"
                          onClick={() => {
                            setSaveError(null);
                            setActiveEditSource(activeEditSource === 'spotify' ? null : 'spotify');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-emerald-500/15 border border-slate-300 dark:border-[#333] hover:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pen className="w-3 h-3 shrink-0" />
                          <span>Modifier Spotify</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">Ouvrir en externe</span>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto">
                    {selectorYoutubeHref && (
                      <a
                        href={selectorYoutubeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <span>YouTube</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                    {selectorSpotifyHref && (
                      <a
                        href={selectorSpotifyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <span>Spotify</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Quick URL editor for editors */}
              {canManageSongs && activeEditSource && (
                <form
                  onSubmit={handleSave}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-300 dark:border-[#2A2A34] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="quick-media-url-input"
                      className="text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5"
                    >
                      {activeEditSource === 'youtube' ? (
                        <>
                          <YouTubeGlyph className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                          <span>Lien YouTube</span>
                        </>
                      ) : (
                        <>
                          <SpotifyGlyph className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Lien Spotify</span>
                        </>
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setSaveError(null);
                        setActiveEditSource(null);
                      }}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-[11px] font-medium text-slate-600 dark:text-gray-300 transition-colors cursor-pointer"
                    >
                      Masquer
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      id="quick-media-url-input"
                      type="text"
                      inputMode="url"
                      autoFocus
                      autoComplete="off"
                      value={activeEditSource === 'youtube' ? youtubeInput : spotifyInput}
                      onChange={(e) => {
                        if (activeEditSource === 'youtube') setYoutubeInput(e.target.value);
                        else setSpotifyInput(e.target.value);
                        if (saveError) setSaveError(null);
                      }}
                      placeholder={
                        activeEditSource === 'youtube'
                          ? 'https://www.youtube.com/watch?v=...'
                          : 'https://open.spotify.com/track/...'
                      }
                      aria-invalid={Boolean(saveError || activeValidation.error)}
                      className={`flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-[#1A1A20] border text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 transition-colors ${
                        saveError || activeValidation.error
                          ? 'border-rose-500 focus:ring-rose-500/30'
                          : activeEditSource === 'youtube'
                            ? 'border-slate-300 dark:border-[#333] focus:border-red-500 focus:ring-red-500/25'
                            : 'border-slate-300 dark:border-[#333] focus:border-emerald-500 focus:ring-emerald-500/25'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={isSaving || !activeValidation.valid}
                      className={`px-3 py-1.5 rounded-lg border text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                        activeEditSource === 'youtube'
                          ? 'bg-red-600 hover:bg-red-500 border-red-600'
                          : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600'
                      }`}
                    >
                      {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span>Enregistrer</span>
                    </button>
                  </div>

                  {(saveError || activeValidation.error) && (
                    <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {saveError || activeValidation.error}
                    </p>
                  )}

                  {activeEditSource === 'youtube' && youtubeValidation.valid && youtubeValidation.videoId && (
                    <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#2A2A32] bg-slate-100 dark:bg-[#111114] aspect-video flex items-center justify-center">
                      {!thumbFailed ? (
                        <img
                          src={`https://img.youtube.com/vi/${youtubeValidation.videoId}/hqdefault.jpg`}
                          alt={`Aperçu YouTube : ${selectorTitle}`}
                          referrerPolicy="no-referrer"
                          onError={() => setThumbFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-500 dark:text-gray-400">
                          <YouTubeGlyph className="w-6 h-6 text-red-500" />
                          <span className="text-[11px] font-medium">Vidéo YouTube détectée</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                    {activeEditSource === 'youtube' ? (
                      <a
                        href={buildYoutubeSearchUrl(selectorSong)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-red-500/15 border border-slate-300 dark:border-[#333] hover:border-red-500/45 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Search className="w-3 h-3 shrink-0" />
                        <span>Rechercher sur YouTube</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    ) : (
                      <a
                        href={buildSpotifySearchUrl(selectorSong)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-emerald-500/15 border border-slate-300 dark:border-[#333] hover:border-emerald-500/45 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Search className="w-3 h-3 shrink-0" />
                        <span>Rechercher sur Spotify</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    )}

                    {(activeEditSource === 'youtube' ? hasSelectorYoutube : hasSelectorSpotify) && (
                      <button
                        type="button"
                        onClick={() => void handleRemove(activeEditSource)}
                        disabled={isSaving}
                        className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-rose-500/15 border border-slate-300 dark:border-[#333] hover:border-rose-500/45 text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Trash2 className="w-3 h-3 shrink-0" />
                        <span>Retirer</span>
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>

            <div className="p-3 sm:px-4 border-t border-slate-200 dark:border-[#24242C] bg-[#EDF1F5]/70 dark:bg-[#1A1A20] flex justify-end">
              <button
                type="button"
                onClick={closeSelector}
                disabled={isSaving}
                className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent floating mini-player (YouTube & Spotify) */}
      {playerSong && (
        isMinimized ? (
          <div className="no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.25rem,var(--safe-bottom))] sm:right-[max(1.25rem,var(--safe-right))] z-50 flex items-center gap-2 p-1.5 pl-2.5 rounded-xl bg-white/95 dark:bg-[#16161A]/95 border border-slate-300 dark:border-[#333] shadow-2xl backdrop-blur-md">
            <span
              className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                playerSource === 'spotify'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              {playerSource === 'spotify' ? (
                <SpotifyGlyph className="w-3.5 h-3.5" />
              ) : (
                <YouTubeGlyph className="w-3.5 h-3.5" />
              )}
            </span>
            <span
              className="text-xs font-semibold text-slate-900 dark:text-white max-w-[160px] truncate"
              title={playerTitle}
            >
              {playerTitle}
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400 shrink-0">
              {playerSource === 'spotify' ? 'Spotify' : 'YouTube'}
            </span>
            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Agrandir le lecteur"
              aria-label="Agrandir le lecteur"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={closeFloatingPlayer}
              className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-rose-500/15 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 text-slate-700 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
              title="Fermer le lecteur"
              aria-label="Fermer le lecteur"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="no-print fixed bottom-[max(0.75rem,var(--safe-bottom))] right-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.25rem,var(--safe-bottom))] sm:right-[max(1.25rem,var(--safe-right))] z-50 w-[calc(100vw-24px-var(--safe-left)-var(--safe-right))] sm:w-96 max-w-sm bg-white/95 dark:bg-[#16161A]/95 border border-slate-300 dark:border-[#2E2E38] shadow-2xl rounded-2xl p-3 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-[#282830]">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                    playerSource === 'spotify'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      : 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
                  }`}
                >
                  {playerSource === 'spotify' ? (
                    <SpotifyGlyph className="w-3.5 h-3.5" />
                  ) : (
                    <YouTubeGlyph className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate" title={playerTitle}>
                    {playerTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                    {playerSource === 'spotify' ? 'Lecteur Spotify' : 'Lecteur YouTube'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {canManageSongs && (
                  <button
                    type="button"
                    onClick={() => openMediaSelector(playerSong, playerSource)}
                    className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-amber-500/15 border border-slate-300 dark:border-[#333] hover:border-amber-500/50 text-slate-700 dark:text-gray-300 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                    title="Modifier les liens média"
                    aria-label="Modifier les liens média"
                  >
                    <Pen className="w-3.5 h-3.5" />
                  </button>
                )}
                {playerExternalUrl && (
                  <a
                    href={playerExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-colors inline-flex items-center justify-center"
                    title={`Ouvrir sur ${playerSource === 'spotify' ? 'Spotify' : 'YouTube'}`}
                    aria-label={`Ouvrir sur ${playerSource === 'spotify' ? 'Spotify' : 'YouTube'}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setIsMinimized(true)}
                  className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Réduire le lecteur"
                  aria-label="Réduire le lecteur"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={closeFloatingPlayer}
                  className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-rose-500/15 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 text-slate-700 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                  title="Fermer le lecteur"
                  aria-label="Fermer le lecteur"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {playerHasYoutube && playerHasSpotify && playerSpotifyHref && (
              <div className="flex items-center gap-1 mb-2 p-1 bg-[#EDF1F5] dark:bg-[#101014] rounded-lg border border-slate-200 dark:border-[#25252E]">
                <button
                  type="button"
                  onClick={() => setPlayerSource('youtube')}
                  className={`flex-1 py-1 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    playerSource === 'youtube'
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                      : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <YouTubeGlyph className="w-3 h-3" />
                  <span>YouTube</span>
                </button>
                <a
                  href={playerSpotifyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Ouvrir sur Spotify"
                  aria-label="Ouvrir sur Spotify"
                  className="flex-1 py-1 px-2 rounded-md border border-transparent text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors"
                >
                  <SpotifyGlyph className="w-3 h-3" />
                  <span>Spotify</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                </a>
              </div>
            )}

            {playerSource === 'spotify' ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111114] border border-slate-200 dark:border-[#262630] text-center space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-gray-400">
                  La lecture complète s&apos;ouvre directement dans l&apos;application Spotify.
                </p>
                {playerSpotifyHref && (
                  <a
                    href={playerSpotifyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ouvrir sur Spotify</span>
                  </a>
                )}
              </div>
            ) : playerYoutubeEmbed ? (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#2A2A32] bg-black aspect-video">
                <iframe
                  key={playerYoutubeEmbed}
                  src={playerYoutubeEmbed}
                  title={`YouTube : ${playerTitle}`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111114] border border-slate-200 dark:border-[#262630] text-center space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-gray-400">
                  Ce lien YouTube ne peut pas être lu dans le lecteur intégré.
                </p>
                {playerExternalUrl && (
                  <a
                    href={playerExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 border border-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ouvrir sur YouTube</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )
      )}
    </MediaPlayerContext.Provider>
  );
};
