import React, { useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Pencil,
  Play,
  Plus,
  UserCheck,
  X
} from 'lucide-react';
import { Setlist, Song } from '../types';
import { useApp } from '../context/AppContext';
import {
  getSongDuration,
  stripParentheses,
  transposeChord
} from '../utils/chordUtils';
import { buildSongLeadOverridePatch, resolveSetlistSongLead } from '../utils/planningUtils';
import { PlanningLeadMemberSelect } from './PlanningLogisticsControls';

interface SetlistSongsPanelProps {
  setlist: Setlist;
  onLaunchLive: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  onEditNotes?: (setlist: Setlist) => void;
  readOnly?: boolean;
}

export const SetlistSongsPanel: React.FC<SetlistSongsPanelProps> = ({
  setlist,
  onLaunchLive,
  onOpenAddSongs,
  onEditNotes,
  readOnly = false
}) => {
  const {
    songs,
    allUsers,
    planningAvailabilities,
    updateSetlist,
    updateSetlistSongOverride,
    canManageSetlists,
    canAccessStage,
    stageSettings
  } = useApp();

  const allowEdit = canManageSetlists && !readOnly;

  const songsById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);

  const availabilitiesForDate = useMemo(
    () => (setlist.date ? planningAvailabilities.filter(a => a.date === setlist.date) : []),
    [planningAvailabilities, setlist.date]
  );

  const resolvedSongs = useMemo(
    () =>
      setlist.songIds
        .map(id => songsById.get(id))
        .filter((s): s is Song => Boolean(s)),
    [setlist.songIds, songsById]
  );

  const handleMoveSong = async (idx: number, delta: -1 | 1) => {
    const validIds = resolvedSongs.map(s => s.id);
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= validIds.length) return;
    const nextIds = [...validIds];
    const [moved] = nextIds.splice(idx, 1);
    nextIds.splice(targetIdx, 0, moved);
    await updateSetlist(setlist.id, { songIds: nextIds });
  };

  const handleRemoveSong = async (songId: string) => {
    const nextIds = resolvedSongs.filter(s => s.id !== songId).map(s => s.id);
    await updateSetlist(setlist.id, { songIds: nextIds });
  };

  const directorEmptyLabel = 'Aucune direction assignée';
  const hasDirector = Boolean(setlist.directorUid || setlist.directorName?.trim());

  return (
    <div className="space-y-3">
      {/* Direction & Setlist Notes (kept in a single top card so songs list stays div:nth-of-type(2)) */}
      <div className="bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl px-3.5 py-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 shrink-0">
            <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Direction</span>
          </span>
          {allowEdit ? (
            <div className="flex-1 min-w-[170px]">
              <PlanningLeadMemberSelect
                valueUid={setlist.directorUid}
                valueName={setlist.directorName}
                users={allUsers}
                availabilitiesForDate={availabilitiesForDate}
                emptyLabel={directorEmptyLabel}
                ariaLabel="Direction de la setlist"
                onChange={(next) =>
                  void updateSetlist(setlist.id, {
                    directorUid: next.uid,
                    directorName: next.name
                  })
                }
              />
            </div>
          ) : (
            <span className="text-xs font-medium text-slate-800 dark:text-gray-200 truncate">
              {setlist.directorName?.trim() || 'Non définie'}
            </span>
          )}
        </div>

        {(setlist.notes || onEditNotes) && (
          <div className="pt-2 border-t border-slate-200 dark:border-[#222226] flex items-start justify-between gap-2">
            <div className="text-xs text-slate-700 dark:text-gray-300 whitespace-pre-wrap min-w-0">
              {setlist.notes ? (
                setlist.notes
              ) : (
                <span className="text-slate-400 dark:text-gray-500">Aucune note pour cette setlist</span>
              )}
            </div>
            {onEditNotes && (
              <button
                type="button"
                onClick={() => onEditNotes(setlist)}
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#24242A] cursor-pointer shrink-0"
                title="Modifier les notes"
                aria-label="Modifier les notes"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Primary Live Action */}
      {resolvedSongs.length > 0 && canAccessStage && (
        <button
          type="button"
          onClick={() => onLaunchLive(setlist, 0)}
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Lancer le mode Live ({resolvedSongs.length})</span>
        </button>
      )}

      {/* Songs List or Empty State */}
      {resolvedSongs.length === 0 ? (
        <div className="bg-[#F4F6F9] dark:bg-[#16161A] border border-slate-200 dark:border-[#242429] rounded-xl p-6 text-center space-y-3">
          <ListMusic className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-xs text-slate-600 dark:text-gray-400">
            Aucun chant dans cette setlist.
          </p>
          {onOpenAddSongs && (
            <button
              type="button"
              onClick={() => onOpenAddSongs(setlist)}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter des chants</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#151518] border border-slate-200 dark:border-[#222226] rounded-xl divide-y divide-slate-200 dark:divide-[#202026]">
          {resolvedSongs.map((song, idx) => {
            const override = setlist.songOverrides?.[song.id];
            const rawKey = override?.key || song.key;
            const offset = override?.key ? 0 : (override?.transposeOffset ?? 0);
            const effectiveKey = rawKey
              ? transposeChord(rawKey, offset, stageSettings.notation)
              : '';
            const effectiveTempo = override?.tempo ?? song.bpm ?? song.tempo;
            const effectiveDuration = override?.duration || getSongDuration(song);
            const cleanTitle = stripParentheses(song.title) || song.title;
            const resolvedLead = resolveSetlistSongLead(setlist, song.id);
            const hasExplicitLead = !resolvedLead.isInherited && Boolean(resolvedLead.name);

            const subtitleParts: React.ReactNode[] = [];
            if (song.artist) {
              subtitleParts.push(<span key="artist" className="truncate">{song.artist}</span>);
            }
            if (effectiveKey) {
              subtitleParts.push(
                <span key="key" className="font-mono font-semibold text-slate-700 dark:text-gray-300">
                  {effectiveKey}
                </span>
              );
            }
            if (effectiveTempo) {
              subtitleParts.push(<span key="tempo">{effectiveTempo} BPM</span>);
            }
            if (effectiveDuration) {
              subtitleParts.push(<span key="duration">{effectiveDuration}</span>);
            }
            if (!allowEdit && resolvedLead.name) {
              subtitleParts.push(
                <span key="lead" className="text-slate-600 dark:text-gray-300">
                  Lead : {resolvedLead.name}
                </span>
              );
            }

            return (
              <div
                key={`${song.id}-${idx}`}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap hover:bg-slate-50 dark:hover:bg-[#19191E] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onLaunchLive(setlist, idx)}
                  className="flex items-center gap-2.5 min-w-[160px] flex-1 text-left cursor-pointer group"
                  title="Ouvrir ce chant dans la setlist"
                >
                  <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-gray-500 w-5 text-right shrink-0">
                    {idx + 1}.
                  </span>

                  <span className="min-w-0 flex-1 block">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {cleanTitle}
                    </span>
                    {subtitleParts.length > 0 && (
                      <span className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                        {subtitleParts.map((part, pIdx) => (
                          <React.Fragment key={pIdx}>
                            {pIdx > 0 && <span aria-hidden="true">·</span>}
                            {part}
                          </React.Fragment>
                        ))}
                      </span>
                    )}
                  </span>
                </button>

                {allowEdit && (
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <PlanningLeadMemberSelect
                      valueUid={resolvedLead.uid}
                      valueName={resolvedLead.name}
                      users={allUsers}
                      availabilitiesForDate={availabilitiesForDate}
                      emptyLabel="Aucun lead"
                      allowEmpty={!hasDirector}
                      ariaLabel={`Lead pour ${cleanTitle}`}
                      onChange={(next) =>
                        void updateSetlistSongOverride(
                          setlist.id,
                          song.id,
                          buildSongLeadOverridePatch(setlist, next)
                        )
                      }
                      className={`w-[140px] sm:w-[155px] border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer truncate ${
                        hasExplicitLead
                          ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700/60 text-slate-900 dark:text-white font-medium'
                          : 'bg-[#F4F6F9] dark:bg-[#1C1C1E] border-slate-200 dark:border-[#303036] text-slate-800 dark:text-gray-200'
                      }`}
                    />
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveSong(idx, -1)}
                        className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        title="Monter"
                        aria-label="Monter le chant"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === resolvedSongs.length - 1}
                        onClick={() => handleMoveSong(idx, 1)}
                        className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        title="Descendre"
                        aria-label="Descendre le chant"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSong(song.id)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        title="Retirer de la setlist"
                        aria-label="Retirer de la setlist"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

