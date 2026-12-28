import React from 'react';
import { Check, Loader2, RotateCcw, SearchX, X } from 'lucide-react';
import type { BpmLookupItem } from '../services/bpmLookupClient';

export interface BpmLookupListProps {
  results: BpmLookupItem[];
  isLoading: boolean;
  error: string | null;
  hasSearched: boolean;
  currentBpm?: number | '' | null;
  onSelect: (bpm: number) => void;
  onRetry?: () => void;
  onClose?: () => void;
  className?: string;
  queryTitle?: string;
  queryArtist?: string;
}

const SOURCE_BADGE_CLASSES: Record<BpmLookupItem['source'], string> = {
  SongBPM: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  Deezer: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/35',
  AcousticBrainz: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/35',
  WorshipTogether: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  'Shir.fr': 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35',
};

export const BpmLookupList: React.FC<BpmLookupListProps> = ({
  results,
  isLoading,
  error,
  hasSearched,
  currentBpm,
  onSelect,
  onRetry,
  onClose,
  className = '',
  queryTitle = '',
  queryArtist = '',
}) => {
  if (!isLoading && !error && !hasSearched) return null;

  const querySummary = [queryTitle.trim(), queryArtist.trim()].filter(Boolean).join(' · ');

  return (
    <div
      className={`rounded-xl bg-[#EDF1F5] dark:bg-[#1E1E24] border border-slate-300 dark:border-[#30303A] shadow-inner overflow-hidden ${className}`}
      role="region"
      aria-label="Résultats de recherche BPM"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-300/80 dark:border-[#2C2C34] bg-slate-200/50 dark:bg-[#17171C]">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-gray-400">
            {isLoading
              ? 'Recherche en cours…'
              : error
                ? 'Recherche indisponible'
                : results.length > 0
                  ? `${results.length} résultat${results.length > 1 ? 's' : ''} trouvé${results.length > 1 ? 's' : ''}`
                  : 'Aucun résultat fiable'}
          </div>
          {querySummary && (
            <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate" title={querySummary}>
              {querySummary}
            </div>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la liste BPM"
            title="Fermer"
            className="p-0.5 rounded-md bg-white/70 dark:bg-[#26262E] hover:bg-slate-200 dark:hover:bg-[#32323C] border border-slate-300/80 dark:border-[#383844] text-slate-600 dark:text-gray-300 cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-4 px-3 text-xs text-slate-600 dark:text-gray-300">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Interrogation des sources…</span>
        </div>
      ) : error ? (
        <div className="p-2.5 flex flex-col gap-2 text-xs">
          <p className="text-red-700 dark:text-red-300 leading-snug">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="self-start inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#26262E] hover:bg-slate-100 dark:hover:bg-[#32323C] border border-slate-300 dark:border-[#383844] text-slate-700 dark:text-gray-200 font-medium text-[11px] cursor-pointer transition-all active:scale-95"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Réessayer</span>
            </button>
          )}
        </div>
      ) : results.length === 0 ? (
        <div className="p-3 flex items-start gap-2 text-[11px] text-slate-600 dark:text-gray-400 leading-snug">
          <SearchX className="w-4 h-4 shrink-0 text-slate-500 dark:text-gray-500 mt-0.5" />
          <span>Aucun BPM fiable trouvé pour ce titre et cet artiste. Utilisez le Tap Tempo.</span>
        </div>
      ) : (
        <div className="max-h-48 overflow-y-auto p-1.5 flex flex-col gap-1" role="listbox" aria-label="Propositions de BPM">
          {results.map((item, idx) => {
            const isSelected = typeof currentBpm === 'number' && currentBpm === item.bpm;
            return (
              <button
                key={`${item.source}-${item.bpm}-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelect(item.bpm)}
                className={`w-full text-left px-2.5 py-2 rounded-lg border transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer flex items-center gap-2 ${
                  isSelected
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-900 dark:text-emerald-100 shadow-xs'
                    : 'bg-white dark:bg-[#141418] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border-slate-300/80 dark:border-[#2C2C36] hover:border-emerald-500/50 text-slate-800 dark:text-gray-200'
                }`}
              >
                <span className="shrink-0 min-w-[3.4rem] px-1.5 py-1 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/35 text-center font-mono tabular-nums font-bold text-xs text-emerald-700 dark:text-emerald-300">
                  {item.bpm}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold truncate text-slate-800 dark:text-gray-100">
                    {item.title}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                      {item.artist}
                    </span>
                    <span
                      className={`shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded border leading-none ${SOURCE_BADGE_CLASSES[item.source]}`}
                    >
                      {item.source}
                    </span>
                  </div>
                </div>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
