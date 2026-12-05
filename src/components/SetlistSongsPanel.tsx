import React, { useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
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
  readOnly?: boolean;
}

export const SetlistSongsPanel: React.FC<SetlistSongsPanelProps> = ({
  setlist,
  onLaunchLive,
  onOpenAddSongs,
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
  const trimmedNotes = setlist.notes?.trim() || '';

  return (
    <div className="divide-y divide-slate-200/80 dark:divide-[#222226]">
      {/* Direction & Setlist Notes (open section matching Équipe & Planning) */}
      <div className="pb-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs font-medium text-slate-600 dark:text-gray-400 inline-flex items-center gap-1.5 shrink-0">
            <UserCheck className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500" />
            <span>Direction</span>
          </span>
          {allowEdit ? (
            <div className="flex-1 min-w-[180px] max-w-[260px]">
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
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {setlist.directorName?.trim() || 'Non définie'}
            </span>
          )}
        </div>

        {trimmedNotes && (
          <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
            {trimmedNotes}
          </p>
        )}
      </div>

      {/* Live Action & Songs List */}
      <div className="pt-5 space-y-4">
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

        {resolvedSongs.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-3">
            <ListMusic className="w-7 h-7 text-slate-400 dark:text-gray-500 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-gray-400">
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
          <div className="divide-y divide-slate-100 dark:divide-[#1D1D23]">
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
                  className="py-3.5 first:pt-1 last:pb-1 space-y-2.5"
                >
                  {/* Line 1: Index + Title + Metadata */}
                  <button
                    type="button"
                    onClick={() => onLaunchLive(setlist, idx)}
                    className="w-full flex items-start gap-3 text-left cursor-pointer group rounded-lg -mx-1.5 px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-[#19191E] transition-colors"
                    title="Ouvrir ce chant dans la setlist"
                  >
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-gray-500 w-5 text-right shrink-0 pt-0.5">
                      {idx + 1}.
                    </span>

                    <span className="min-w-0 flex-1 space-y-0.5 block">
                      <span className="block text-[13px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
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

                  {/* Line 2: Lead selector + Spaced reorder/remove controls */}
                  {allowEdit && (
                    <div className="pl-8 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400 shrink-0">
                          Lead
                        </span>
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
                          className={`w-full max-w-[210px] border rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer truncate ${
                            hasExplicitLead
                              ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700/60 text-slate-900 dark:text-white font-medium'
                              : 'bg-[#F4F6F9] dark:bg-[#1C1C1E] border-slate-200 dark:border-[#303036] text-slate-800 dark:text-gray-200'
                          }`}
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveSong(idx, -1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] disabled:opacity-25 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default transition-colors"
                          title="Monter"
                          aria-label="Monter le chant"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === resolvedSongs.length - 1}
                          onClick={() => handleMoveSong(idx, 1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] disabled:opacity-25 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default transition-colors"
                          title="Descendre"
                          aria-label="Descendre le chant"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSong(song.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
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
    </div>
  );
};

