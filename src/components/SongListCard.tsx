import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Clock, Link2, MoreHorizontal, Share2, FileEdit } from 'lucide-react';
import { Song } from '../types';
import { POPOVER_MOTION } from '../utils/motionPresets';
import { resolveSongDurationInfo, stripParentheses } from '../utils/chordUtils';
import { MediaPlayerActionButton } from './MediaPlayerActionButton';

export interface SongListCardProps {
  song: Song;
  isSelected: boolean;
  isMultiSelectMode: boolean;
  isMobileActionsOpen: boolean;
  showAlbum: boolean;
  canManageSongs: boolean;
  linkedVersionCount?: number;
  onTouchStart: (songId: string, e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onCancelLongPress: () => void;
  onMouseDown: (songId: string, e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onCardClick: (song: Song, e: React.MouseEvent) => void;
  onToggleSelection: (songId: string) => void;
  onToggleMobileActions: (songId: string) => void;
  onCloseMobileActions: () => void;
  onExportPdf: (song: Song) => void;
  onEditSong: (song: Song) => void;
  onOpenVersions?: (song: Song) => void;
}

export const SongListCard: React.FC<SongListCardProps> = React.memo(({
  song,
  isSelected,
  isMultiSelectMode,
  isMobileActionsOpen,
  showAlbum,
  canManageSongs,
  linkedVersionCount = 0,
  onTouchStart,
  onTouchMove,
  onCancelLongPress,
  onMouseDown,
  onMouseMove,
  onCardClick,
  onToggleSelection,
  onToggleMobileActions,
  onCloseMobileActions,
  onExportPdf,
  onEditSong,
  onOpenVersions
}) => {
  const showSelectionCheckbox = isMultiSelectMode || isSelected;
  const displayTitle = stripParentheses(song.title);
  const durInfo = resolveSongDurationInfo(song);

  return (
    <div
      id={`song-card-${song.id}`}
      onTouchStart={(e) => onTouchStart(song.id, e)}
      onTouchMove={onTouchMove}
      onTouchEnd={onCancelLongPress}
      onTouchCancel={onCancelLongPress}
      onMouseDown={(e) => onMouseDown(song.id, e)}
      onMouseMove={onMouseMove}
      onMouseUp={onCancelLongPress}
      onMouseLeave={onCancelLongPress}
      onClick={(e) => onCardClick(song, e)}
      className={`group/card relative border rounded-lg p-3 sm:p-3.5 transition-all duration-150 flex items-center cursor-pointer shadow-xs hover:shadow-md select-none w-full ${
        isMobileActionsOpen ? 'z-30' : 'hover:-translate-y-0.5'
      } ${
        isSelected
          ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/40 shadow-blue-900/20'
          : 'bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#151518] border-slate-200 dark:border-[#222224] hover:border-blue-500/40'
      }`}
    >
      {/* Checkbox hidden at rest; shown in multi-select mode, on mobile long-press, or on desktop pointer hover */}
      <button
        type="button"
        tabIndex={showSelectionCheckbox ? 0 : -1}
        aria-hidden={!showSelectionCheckbox}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelection(song.id);
        }}
        className={`h-5 rounded flex items-center justify-center transition-all duration-150 shrink-0 min-w-0 overflow-hidden ${
          showSelectionCheckbox
            ? 'w-5 mr-2.5 sm:mr-3 border opacity-100 pointer-events-auto cursor-pointer'
            : 'w-0 mr-0 border-0 p-0 opacity-0 pointer-events-none [@media(hover:hover)]:md:group-hover/card:w-5 [@media(hover:hover)]:md:group-hover/card:mr-2.5 sm:[@media(hover:hover)]:md:group-hover/card:mr-3 [@media(hover:hover)]:md:group-hover/card:border [@media(hover:hover)]:md:group-hover/card:opacity-100 [@media(hover:hover)]:md:group-hover/card:pointer-events-auto [@media(hover:hover)]:md:group-hover/card:cursor-pointer'
        } ${
          isSelected
            ? 'bg-blue-600 border-blue-500 text-white shadow-xs ring-2 ring-blue-500/30'
            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#444] text-transparent hover:border-blue-400 hover:bg-slate-200/70 dark:hover:bg-[#252528]'
        }`}
        title={isSelected ? 'Désélectionner ce chant' : 'Sélectionner ce chant'}
        aria-label={isSelected ? 'Désélectionner ce chant' : 'Sélectionner ce chant'}
      >
        <Check className={`w-3.5 h-3.5 stroke-[2.5] shrink-0 transition-all duration-150 ${isSelected ? 'opacity-100 scale-100' : 'opacity-0 scale-75 hover:opacity-40 text-blue-600 dark:text-blue-400'}`} />
      </button>

      {/* Div unique alignant le titre, l'artiste, les badges et les boutons */}
      <div className="flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 flex-1">
        {/* Title, Artist & Metadata */}
        <div className="min-w-0 flex-1 flex flex-col gap-0.5 sm:gap-1">
          <div className="min-w-0 flex items-center gap-1.5">
            <h3
              className="text-[17px] sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400 transition-colors truncate leading-tight"
              title={displayTitle}
            >
              {displayTitle}
            </h3>
            {linkedVersionCount > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  if (isMultiSelectMode) return;
                  e.stopPropagation();
                  onOpenVersions?.(song);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-500/35 text-blue-700 dark:text-blue-300 text-[10px] font-bold tabular-nums shrink-0 transition-colors cursor-pointer"
                title={`${linkedVersionCount} autre${linkedVersionCount > 1 ? 's' : ''} version${linkedVersionCount > 1 ? 's' : ''} liée${linkedVersionCount > 1 ? 's' : ''} (langue ou artiste)`}
                aria-label={`${linkedVersionCount} autre${linkedVersionCount > 1 ? 's' : ''} version${linkedVersionCount > 1 ? 's' : ''} liée${linkedVersionCount > 1 ? 's' : ''}`}
              >
                <Link2 className="w-2.5 h-2.5 shrink-0" />
                <span>+{linkedVersionCount}</span>
              </button>
            )}
          </div>

          <span
            className="text-xs sm:text-[13px] font-medium text-slate-600 dark:text-gray-400 truncate leading-snug"
            title={song.artist || 'Auteur inconnu'}
          >
            {song.artist || 'Auteur inconnu'}
          </span>

          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-gray-400 flex items-center gap-1.5 flex-nowrap whitespace-nowrap overflow-hidden min-w-0">
            <span className="shrink-0">Tonalité : <strong className="text-blue-600 dark:text-blue-400">{song.key || '—'}</strong></span>
            <span className="text-slate-500 dark:text-gray-600 shrink-0">•</span>
            <span className="font-mono tabular-nums shrink-0">{(song.tempo || song.bpm) ? `${song.tempo || song.bpm} BPM` : '— BPM'}</span>
            <span className="text-slate-500 dark:text-gray-600 shrink-0">•</span>
            <span
              title={durInfo.isDefault ? 'Durée non renseignée' : `Durée : ${durInfo.duration}`}
              className={`inline-flex items-center gap-1 font-mono tabular-nums font-medium shrink-0 ${
                durInfo.isDefault ? 'text-slate-500 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-400'
              }`}
            >
              <Clock className={`w-2.5 h-2.5 ${durInfo.isDefault ? 'text-slate-400 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-400'}`} />
              {durInfo.isDefault ? '—' : durInfo.duration}
            </span>
            {showAlbum && song.album ? (
              <>
                <span className="text-slate-500 dark:text-gray-600 shrink-0">•</span>
                <span className="min-w-0 truncate" title={`Album : ${song.album}`}>
                  {song.album}
                </span>
              </>
            ) : null}
          </p>
        </div>

        {/* Badges et boutons d'action directement alignés sur la même ligne */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="flex items-center shrink-0">
            {/* Mobile (< md): bouton trois petits points */}
            <div
              className="relative md:hidden"
              data-song-actions-menu
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  if (isMultiSelectMode) return;
                  e.stopPropagation();
                  onToggleMobileActions(song.id);
                }}
                className={`p-1.5 rounded border transition-colors flex items-center justify-center cursor-pointer ${
                  isMobileActionsOpen
                    ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                    : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#28282C]'
                }`}
                title="Actions du chant"
                aria-label="Actions du chant"
                aria-expanded={isMobileActionsOpen}
                aria-haspopup="menu"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {isMobileActionsOpen && (
                  <motion.div
                    {...POPOVER_MOTION}
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-[#141416] border border-slate-300 dark:border-[#2E2E36] rounded-lg shadow-2xl py-1 z-40 text-xs origin-top-right"
                  >
                    <MediaPlayerActionButton
                      song={song}
                      variant="menu"
                      onAction={onCloseMobileActions}
                    />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseMobileActions();
                        onExportPdf(song);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span>Partager / PDF</span>
                    </button>

                    {canManageSongs && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseMobileActions();
                          onEditSong(song);
                        }}
                        className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1F1F24] transition-colors cursor-pointer"
                      >
                        <FileEdit className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>Éditer le chant</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Desktop / Tablette (>= md): boutons en ligne */}
            <div className="hidden md:flex items-center gap-1 shrink-0">
              <MediaPlayerActionButton
                song={song}
                disabled={isMultiSelectMode}
              />

              <button
                type="button"
                onClick={(e) => {
                  if (isMultiSelectMode) return;
                  e.stopPropagation();
                  onExportPdf(song);
                }}
                className="p-1 sm:p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-500/15 text-slate-700 dark:text-gray-300 hover:text-blue-800 dark:hover:text-blue-300 border border-slate-300 dark:border-[#333] hover:border-blue-500/50 transition-colors flex items-center justify-center cursor-pointer group"
                title={isMultiSelectMode ? undefined : 'Partager (QR code, lien ou PDF)'}
                aria-label="Partager"
              >
                <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
              </button>

              {canManageSongs && (
                <button
                  type="button"
                  onClick={(e) => {
                    if (isMultiSelectMode) return;
                    e.stopPropagation();
                    onEditSong(song);
                  }}
                  className="p-1 sm:p-1.5 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-amber-500/15 text-slate-700 dark:text-gray-300 hover:text-amber-800 dark:hover:text-amber-300 border border-slate-300 dark:border-[#333] hover:border-amber-500/50 transition-colors flex items-center justify-center cursor-pointer group"
                  title={isMultiSelectMode ? undefined : 'Éditer le chant'}
                  aria-label="Éditer le chant"
                >
                  <FileEdit className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
