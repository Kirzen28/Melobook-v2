import React from 'react';
import { Search, X } from 'lucide-react';
import { Song } from '../types';
import { VoiceSearchControl } from './VoiceSearchControl';
import { canAutoFocusSearch } from '../utils/autoFocusUtils';

export interface SongSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  songs?: Song[];
  onSelectSong?: (song: Song) => void;
  onClearFilters?: () => void;
  className?: string;
}

export const SongSearchBar: React.FC<SongSearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Rechercher par titre, artiste, paroles ou catégorie...',
  ariaLabel,
  autoFocus = false,
  songs,
  onSelectSong,
  onClearFilters,
  className = '',
}) => {
  const hasVoice = Array.isArray(songs);

  return (
    <div className={`relative flex-1 min-w-0 ${className}`}>
      <Search className="w-3.5 h-3.5 text-slate-600 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        value={value}
        autoFocus={autoFocus && canAutoFocusSearch()}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Efface d'abord la recherche avant de laisser une modale parente se fermer sur Échap
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            e.stopPropagation();
            onChange('');
          }
        }}
        className={`w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-9 ${
          hasVoice ? 'pr-16' : 'pr-8'
        } py-1.5 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-all`}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="w-5 h-5 flex items-center justify-center text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            title="Effacer la recherche"
            aria-label="Effacer la recherche"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {hasVoice && (
          <VoiceSearchControl
            songs={songs}
            searchQuery={value}
            onSearchChange={onChange}
            onSelectSong={onSelectSong}
            onClearFilters={onClearFilters || (() => onChange(''))}
          />
        )}
      </div>
    </div>
  );
};
