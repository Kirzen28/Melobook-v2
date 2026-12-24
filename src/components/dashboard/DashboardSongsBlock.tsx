import React from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Music2, Pause, Play } from 'lucide-react';

export interface DashboardSongsBlockProps {
  canAccessStage: boolean;
  effectiveHeight: any;
  effectiveWidth: any;
  index: number;
  isRegieOnly: boolean;
  openDashboardSongInStage: (songId: string, setlistId?: string | null) => void;
  padClass: string;
  playingAudioSongId: string | null;
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  sectionHeightClass: string;
  selectedRehearsalSetlistId: string;
  setSelectedRehearsalSetlistId: React.Dispatch<React.SetStateAction<string>>;
  setShowAllSongsToRehearse: React.Dispatch<React.SetStateAction<boolean>>;
  showAllSongsToRehearse: boolean;
  songsToRehearse: any;
  toggleInlineAudio: (songId: string, audioUrl?: string) => void;
  upcomingAssignedSetlists: any;
}

export const DashboardSongsBlock: React.FC<DashboardSongsBlockProps> = ({
  canAccessStage,
  effectiveHeight,
  effectiveWidth,
  index,
  isRegieOnly,
  openDashboardSongInStage,
  padClass,
  playingAudioSongId,
  renderBlockCustomizeBar,
  sectionHeightClass,
  selectedRehearsalSetlistId,
  setSelectedRehearsalSetlistId,
  setShowAllSongsToRehearse,
  showAllSongsToRehearse,
  songsToRehearse,
  toggleInlineAudio,
  upcomingAssignedSetlists,
}) => {
      const songCap = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 20 : 7;
      const visibleSongs = showAllSongsToRehearse ? songsToRehearse : songsToRehearse.slice(0, songCap);
      const hiddenSongsCount = Math.max(0, songsToRehearse.length - visibleSongs.length);

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Music2 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Chants à répéter
              </h2>
              {songsToRehearse.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-slate-100 dark:bg-[#1F1F23] text-slate-700 dark:text-gray-300">
                  {songsToRehearse.length}
                </span>
              )}
            </div>

            {upcomingAssignedSetlists.length > 1 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedRehearsalSetlistId('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    selectedRehearsalSetlistId === 'all'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Toutes
                </button>
                {upcomingAssignedSetlists.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedRehearsalSetlistId(st.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      selectedRehearsalSetlistId === st.id
                        ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {songsToRehearse.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                Aucun chant à préparer pour le moment
              </p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Les chants apparaîtront dès qu'une setlist sera liée à un prochain service.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                {visibleSongs.map((item, idx) => {
                  const hasCustomKey = Boolean(item.personalKey && item.personalKey !== item.setlistKey);
                  const isPlayingThis = playingAudioSongId === item.song.id;
                  const externalMediaUrl =
                    item.song.youtubeUrl || item.song.spotifyUrl || undefined;

                  return (
                    <div
                      key={`${item.setlistId}-${item.song.id}`}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-[#161618] px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono text-slate-400 dark:text-gray-500 tabular-nums w-5 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.song.title}
                          </span>
                          {item.song.artist && (
                            <span className="text-xs text-slate-500 dark:text-gray-400 truncate hidden sm:inline">
                              · {item.song.artist}
                            </span>
                          )}
                        </div>
                        <div className="pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          <span>{item.setlistName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-slate-800 dark:text-gray-200">
                            Ton {item.setlistKey}
                          </span>
                          {hasCustomKey && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                                Perso {item.personalKey}
                              </span>
                            </>
                          )}
                          {item.effectiveCapo > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                Capo {item.effectiveCapo}
                                {item.personalCapo > 0 ? ' (perso)' : ''}
                              </span>
                            </>
                          )}
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {item.bpm && item.bpm > 0 ? `${item.bpm} BPM` : '— BPM'}
                            </span>
                          </>
                          {item.leadName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Lead : {item.leadName}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0 shrink-0">
                        {item.song.audioUrl && (
                          <button
                            type="button"
                            onClick={() => toggleInlineAudio(item.song.id, item.song.audioUrl)}
                            className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer transition-colors"
                            title={isPlayingThis ? 'Mettre en pause' : 'Écouter la piste audio'}
                          >
                            {isPlayingThis ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{isPlayingThis ? 'Pause' : 'Audio'}</span>
                          </button>
                        )}
                        {externalMediaUrl && (
                          <a
                            href={externalMediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 transition-colors"
                            title="Ouvrir le lien d'écoute"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Écouter</span>
                          </a>
                        )}
                        {canAccessStage && !isRegieOnly && (
                          <button
                            type="button"
                            onClick={() => openDashboardSongInStage(item.song.id, item.setlistId)}
                            className="px-2.5 py-1.5 rounded-md bg-blue-600/10 hover:bg-blue-600 hover:text-white border border-blue-500/30 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Mode Scène
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(hiddenSongsCount > 0 || (showAllSongsToRehearse && songsToRehearse.length > songCap)) && (
                <button
                  type="button"
                  onClick={() => setShowAllSongsToRehearse((v) => !v)}
                  className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {showAllSongsToRehearse ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Réduire la liste</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Afficher les {hiddenSongsCount} autres chants</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </section>
      );
};
