import React from 'react';
import { Play } from 'lucide-react';
import { Song } from '../types';
import { useApp } from '../context/AppContext';
import { useMediaPlayer } from '../context/MediaPlayerContext';
import { stripParentheses } from '../utils/chordUtils';

export interface MediaPlayerActionButtonProps {
  song: Song;
  variant?: 'icon' | 'menu';
  disabled?: boolean;
  onAction?: () => void;
  className?: string;
}

export const MediaPlayerActionButton: React.FC<MediaPlayerActionButtonProps> = ({
  song,
  variant = 'icon',
  disabled = false,
  onAction,
  className = ''
}) => {
  const { canManageSongs } = useApp();
  const { openMediaSelector, activePlayerSongId } = useMediaPlayer();

  const hasYoutube = Boolean(song.youtubeUrl?.trim());
  const hasSpotify = Boolean(song.spotifyUrl?.trim());
  const hasAnyLink = hasYoutube || hasSpotify;

  if (!hasAnyLink && !canManageSongs) return null;

  const isPlayingThis = activePlayerSongId === song.id;
  const cleanTitle = stripParentheses(song.title) || song.title;
  const availableSources = [hasYoutube && 'YouTube', hasSpotify && 'Spotify'].filter(Boolean).join(', ');
  const label = hasAnyLink
    ? `Lecteurs (${availableSources}) — ${cleanTitle}`
    : `Ajouter un lien YouTube ou Spotify — ${cleanTitle}`;

  const handleClick = (e: React.MouseEvent) => {
    if (disabled) return;
    e.stopPropagation();
    onAction?.();
    openMediaSelector(song);
  };

  if (variant === 'menu') {
    return (
      <button
        type="button"
        role="menuitem"
        onClick={handleClick}
        className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer whitespace-nowrap ${className}`}
      >
        <Play
          className={`w-3.5 h-3.5 shrink-0 ${
            hasAnyLink
              ? 'text-blue-600 dark:text-blue-400 fill-blue-400/20'
              : 'text-slate-400 dark:text-gray-500'
          }`}
        />
        <span className="truncate">
          {hasAnyLink ? `Écouter (${availableSources})` : 'Ajouter YouTube / Spotify'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      disabled={disabled}
      title={disabled ? undefined : label}
      aria-label={label}
      className={`p-1 sm:p-1.5 rounded border transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 group ${
        hasAnyLink
          ? isPlayingThis
            ? 'bg-blue-500/15 border-blue-500/60 text-blue-700 dark:text-blue-300'
            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-500/15 border-slate-300 dark:border-[#333] hover:border-blue-500/50 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300'
          : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-gray-500 text-slate-400 dark:text-gray-500 hover:text-slate-700 dark:hover:text-gray-200'
      } ${className}`}
    >
      <Play
        className={`w-3.5 h-3.5 group-hover:scale-110 transition-transform ${
          hasAnyLink ? 'fill-blue-400/20' : ''
        }`}
      />
    </button>
  );
};
