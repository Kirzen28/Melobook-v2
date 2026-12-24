import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Gauge,
  Loader2,
  Pencil,
  Save,
  Search,
  Trash2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AppSelect } from '../AppSelect';
import {
  formatDurationToMMSS,
  parseDurationToSeconds,
  resolveSongDurationInfo
} from '../../utils/chordUtils';

type SongCleanupMode = 'bpm100' | 'duration0400' | 'incomplete';
type IncompleteFilter = 'all' | 'key' | 'bpm' | 'duration';

const TEMPO_100_DIRECTIVE_RE = /^\s*\{(?:tempo|bpm)\s*:\s*100\s*\}\s*\r?\n?/gim;
const DURATION_0400_DIRECTIVE_RE = /^\s*\{duration\s*:\s*0?4:00\s*\}\s*\r?\n?/gim;

const STANDARD_KEY_OPTIONS = [
  { value: '', label: '—' },
  { value: 'C', label: 'C' },
  { value: 'C#', label: 'C#' },
  { value: 'Db', label: 'Db' },
  { value: 'D', label: 'D' },
  { value: 'Eb', label: 'Eb' },
  { value: 'E', label: 'E' },
  { value: 'F', label: 'F' },
  { value: 'F#', label: 'F#' },
  { value: 'Gb', label: 'Gb' },
  { value: 'G', label: 'G' },
  { value: 'Ab', label: 'Ab' },
  { value: 'A', label: 'A' },
  { value: 'Bb', label: 'Bb' },
  { value: 'B', label: 'B' },
  { value: 'Cm', label: 'Cm' },
  { value: 'C#m', label: 'C#m' },
  { value: 'Dm', label: 'Dm' },
  { value: 'Ebm', label: 'Ebm' },
  { value: 'Em', label: 'Em' },
  { value: 'Fm', label: 'Fm' },
  { value: 'F#m', label: 'F#m' },
  { value: 'Gm', label: 'Gm' },
  { value: 'Abm', label: 'Abm' },
  { value: 'Am', label: 'Am' },
  { value: 'Bbm', label: 'Bbm' },
  { value: 'Bm', label: 'Bm' }
];

const hasSongTempo100 = (song: { tempo?: number | null; bpm?: number | null; contentChordPro?: string; content?: string }) => {
  if (Number(song.tempo) === 100 || Number(song.bpm) === 100) return true;
  const text = song.contentChordPro || song.content || '';
  return /^\s*\{(?:tempo|bpm)\s*:\s*100\s*\}\s*$/im.test(text);
};

const hasSongDuration0400 = (song: { duration?: string | null; contentChordPro?: string; content?: string }) => {
  const raw = (song.duration || '').trim();
  if (/^0?4:00$/.test(raw)) return true;
  const text = song.contentChordPro || song.content || '';
  return /^\s*\{duration\s*:\s*0?4:00\s*\}\s*$/im.test(text);
};

const getSongMissingFields = (song: {
  key?: string | null;
  tempo?: number | null;
  bpm?: number | null;
  duration?: string | null;
  durationMode?: 'auto' | 'custom';
  youtubeUrl?: string;
  contentChordPro?: string;
  content?: string;
}) => {
  const text = song.contentChordPro || song.content || '';
  const missingKey = !(song.key || '').trim();
  const missingBpm = !(
    Number(song.tempo) > 0 ||
    Number(song.bpm) > 0 ||
    /^\s*\{(?:tempo|bpm)\s*:\s*[1-9]\d*(?:\.\d+)?\s*\}\s*$/im.test(text)
  );
  const missingDuration = resolveSongDurationInfo({
    duration: song.duration || undefined,
    durationMode: song.durationMode,
    youtubeUrl: song.youtubeUrl,
    contentChordPro: song.contentChordPro || song.content
  }).isDefault;
  return { missingKey, missingBpm, missingDuration };
};

export const SongCleanupTab: React.FC = () => {
  const {
    currentGroup,
    groups,
    switchGroup,
    songs,
    updateSong,
    setSelectedSong,
    setEditorReturnTarget,
    setActiveTab,
    showNotification
  } = useApp();

  const [cleanupMode, setCleanupMode] = useState<SongCleanupMode>('bpm100');
  const [bpmCleanupExcludedIds, setBpmCleanupExcludedIds] = useState<string[]>([]);
  const [bpmCleanupConfirming, setBpmCleanupConfirming] = useState(false);
  const [isCleaningBpm, setIsCleaningBpm] = useState(false);
  const [durationCleanupExcludedIds, setDurationCleanupExcludedIds] = useState<string[]>([]);
  const [durationCleanupConfirming, setDurationCleanupConfirming] = useState(false);
  const [isCleaningDuration, setIsCleaningDuration] = useState(false);
  const [incompleteFilter, setIncompleteFilter] = useState<IncompleteFilter>('all');
  const [bpmCleanupSearch, setBpmCleanupSearch] = useState('');
  const [inlineEditDrafts, setInlineEditDrafts] = useState<Record<string, { key: string; bpm: string; duration: string }>>({});
  const [savingInlineSongId, setSavingInlineSongId] = useState<string | null>(null);

  const songsAt100Bpm = useMemo(() => (songs || []).filter(hasSongTempo100), [songs]);

  const filteredSongsAt100Bpm = useMemo(() => {
    const q = bpmCleanupSearch.trim().toLowerCase();
    if (!q) return songsAt100Bpm;
    return songsAt100Bpm.filter(
      s => s.title.toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q)
    );
  }, [songsAt100Bpm, bpmCleanupSearch]);

  const selectedSongsAt100Bpm = useMemo(
    () => songsAt100Bpm.filter(s => !bpmCleanupExcludedIds.includes(s.id)),
    [songsAt100Bpm, bpmCleanupExcludedIds]
  );

  const songsAt0400Duration = useMemo(() => (songs || []).filter(hasSongDuration0400), [songs]);

  const filteredSongsAt0400Duration = useMemo(() => {
    const q = bpmCleanupSearch.trim().toLowerCase();
    if (!q) return songsAt0400Duration;
    return songsAt0400Duration.filter(
      s => s.title.toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q)
    );
  }, [songsAt0400Duration, bpmCleanupSearch]);

  const selectedSongsAt0400Duration = useMemo(
    () => songsAt0400Duration.filter(s => !durationCleanupExcludedIds.includes(s.id)),
    [songsAt0400Duration, durationCleanupExcludedIds]
  );

  const incompleteSongs = useMemo(
    () =>
      (songs || [])
        .map(song => ({ song, missing: getSongMissingFields(song) }))
        .filter(item => item.missing.missingKey || item.missing.missingBpm || item.missing.missingDuration),
    [songs]
  );

  const incompleteCounts = useMemo(() => {
    let key = 0;
    let bpm = 0;
    let duration = 0;
    for (const item of incompleteSongs) {
      if (item.missing.missingKey) key += 1;
      if (item.missing.missingBpm) bpm += 1;
      if (item.missing.missingDuration) duration += 1;
    }
    return { all: incompleteSongs.length, key, bpm, duration };
  }, [incompleteSongs]);

  const filteredIncompleteSongs = useMemo(() => {
    const q = bpmCleanupSearch.trim().toLowerCase();
    return incompleteSongs.filter(({ song, missing }) => {
      if (incompleteFilter === 'key' && !missing.missingKey) return false;
      if (incompleteFilter === 'bpm' && !missing.missingBpm) return false;
      if (incompleteFilter === 'duration' && !missing.missingDuration) return false;
      if (!q) return true;
      return song.title.toLowerCase().includes(q) || (song.artist || '').toLowerCase().includes(q);
    });
  }, [incompleteSongs, incompleteFilter, bpmCleanupSearch]);

  const handleClearSelected100Bpm = async () => {
    if (selectedSongsAt100Bpm.length === 0 || isCleaningBpm) return;
    setIsCleaningBpm(true);
    try {
      let cleaned = 0;
      for (const s of selectedSongsAt100Bpm) {
        const nextChordPro = (s.contentChordPro || '').replace(TEMPO_100_DIRECTIVE_RE, '');
        const nextContent = typeof s.content === 'string'
          ? s.content.replace(TEMPO_100_DIRECTIVE_RE, '')
          : undefined;
        await updateSong(s.id, {
          tempo: null as any,
          bpm: null as any,
          contentChordPro: nextChordPro,
          ...(nextContent !== undefined ? { content: nextContent } : {})
        });
        cleaned += 1;
      }
      setBpmCleanupExcludedIds([]);
      setBpmCleanupConfirming(false);
      showNotification({
        title: 'BPM nettoyés',
        message: `${cleaned} chant${cleaned > 1 ? 's' : ''} mis à jour sans BPM.`,
        type: 'success'
      });
    } catch (err) {
      showNotification({
        title: 'Erreur de nettoyage BPM',
        message: err instanceof Error ? err.message : 'Impossible de mettre à jour certains chants.',
        type: 'error'
      });
    } finally {
      setIsCleaningBpm(false);
    }
  };

  const handleClearSelected0400Duration = async () => {
    if (selectedSongsAt0400Duration.length === 0 || isCleaningDuration) return;
    setIsCleaningDuration(true);
    try {
      let cleaned = 0;
      for (const s of selectedSongsAt0400Duration) {
        const nextChordPro = (s.contentChordPro || '').replace(DURATION_0400_DIRECTIVE_RE, '');
        const nextContent = typeof s.content === 'string'
          ? s.content.replace(DURATION_0400_DIRECTIVE_RE, '')
          : undefined;
        await updateSong(s.id, {
          duration: '',
          contentChordPro: nextChordPro,
          ...(nextContent !== undefined ? { content: nextContent } : {})
        });
        cleaned += 1;
      }
      setDurationCleanupExcludedIds([]);
      setDurationCleanupConfirming(false);
      showNotification({
        title: 'Durées nettoyées',
        message: `${cleaned} chant${cleaned > 1 ? 's' : ''} mis à jour sans durée 04:00.`,
        type: 'success'
      });
    } catch (err) {
      showNotification({
        title: 'Erreur de nettoyage des durées',
        message: err instanceof Error ? err.message : 'Impossible de mettre à jour certains chants.',
        type: 'error'
      });
    } finally {
      setIsCleaningDuration(false);
    }
  };

  const getInlineDraft = (s: { id: string; key?: string | null; tempo?: number | null; bpm?: number | null; duration?: string | null }) => {
    const existing = inlineEditDrafts[s.id];
    if (existing) return existing;
    const rawBpm = Number(s.tempo) || Number(s.bpm) || 0;
    return {
      key: (s.key || '').trim(),
      bpm: rawBpm > 0 ? String(Math.round(rawBpm)) : '',
      duration: (s.duration || '').trim()
    };
  };

  const updateInlineDraft = (
    s: { id: string; key?: string | null; tempo?: number | null; bpm?: number | null; duration?: string | null },
    patch: Partial<{ key: string; bpm: string; duration: string }>
  ) => {
    setInlineEditDrafts(prev => ({
      ...prev,
      [s.id]: { ...getInlineDraft(s), ...patch }
    }));
  };

  const handleSaveInlineIncomplete = async (s: { id: string; title: string; key?: string | null; tempo?: number | null; bpm?: number | null; duration?: string | null }) => {
    const draft = getInlineDraft(s);
    const nextKey = draft.key.trim();
    const rawBpm = draft.bpm.trim();
    let nextBpm: number | null = null;
    if (rawBpm) {
      const parsed = Math.round(Number(rawBpm));
      if (!Number.isFinite(parsed) || parsed < 30 || parsed > 260) {
        showNotification({
          title: 'BPM invalide',
          message: 'Indiquez une valeur entre 30 et 260 BPM.',
          type: 'error'
        });
        return;
      }
      nextBpm = parsed;
    }
    const rawDur = draft.duration.trim();
    let nextDuration = '';
    if (rawDur) {
      const secs = parseDurationToSeconds(rawDur);
      if (secs <= 0) {
        showNotification({
          title: 'Durée invalide',
          message: 'Utilisez le format MM:SS (ex. 03:45).',
          type: 'error'
        });
        return;
      }
      nextDuration = formatDurationToMMSS(secs);
    }

    setSavingInlineSongId(s.id);
    try {
      await updateSong(s.id, {
        key: nextKey,
        tempo: nextBpm as any,
        bpm: nextBpm as any,
        duration: nextDuration,
        durationMode: nextDuration ? 'custom' : 'auto'
      });
      setInlineEditDrafts(prev => {
        const next = { ...prev };
        delete next[s.id];
        return next;
      });
      showNotification({
        title: 'Chant mis à jour',
        message: `Métadonnées enregistrées pour « ${s.title} ».`,
        type: 'success'
      });
    } catch (err) {
      showNotification({
        title: 'Erreur d’enregistrement',
        message: err instanceof Error ? err.message : `Impossible d’enregistrer « ${s.title} ».`,
        type: 'error'
      });
    } finally {
      setSavingInlineSongId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#222224]">
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Nettoyage des chants
            </h2>
            <p className="text-xs text-slate-600 dark:text-gray-400">
              {cleanupMode === 'bpm100'
                ? 'Détecte les chants enregistrés à 100 BPM (ancienne valeur par défaut) pour vider leur tempo.'
                : cleanupMode === 'duration0400'
                  ? 'Détecte les chants enregistrés à 04:00 (ancienne durée par défaut) pour vider leur durée.'
                  : 'Repère les chants auxquels il manque une tonalité, un BPM ou une durée.'}
            </p>
          </div>
          <div className="w-full sm:w-64 shrink-0">
            <AppSelect
              value={currentGroup?.id || ''}
              onChange={(groupId) => {
                if (groupId && groupId !== currentGroup?.id) {
                  switchGroup(groupId);
                  setBpmCleanupExcludedIds([]);
                  setBpmCleanupConfirming(false);
                  setDurationCleanupExcludedIds([]);
                  setDurationCleanupConfirming(false);
                }
              }}
              ariaLabel="Bibliothèque à analyser"
              options={groups.map(g => ({ value: g.id, label: g.name }))}
            />
          </div>
        </div>

        {/* Sélecteur de mode */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#18181C] border border-slate-200 dark:border-[#2A2A32] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => {
              setCleanupMode('bpm100');
              setDurationCleanupConfirming(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              cleanupMode === 'bpm100'
                ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#34343E]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            <Gauge className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>100 BPM</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">({songsAt100Bpm.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCleanupMode('duration0400');
              setBpmCleanupConfirming(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              cleanupMode === 'duration0400'
                ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#34343E]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Durées 04:00</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">({songsAt0400Duration.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCleanupMode('incomplete');
              setBpmCleanupConfirming(false);
              setDurationCleanupConfirming(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              cleanupMode === 'incomplete'
                ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#34343E]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
            <span>Incomplets</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">({incompleteCounts.all})</span>
          </button>
        </div>

        {cleanupMode === 'bpm100' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                <span>
                  <strong className="text-slate-900 dark:text-white">{songsAt100Bpm.length}</strong> chant{songsAt100Bpm.length > 1 ? 's' : ''} détecté{songsAt100Bpm.length > 1 ? 's' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-blue-600 dark:text-blue-400">{selectedSongsAt100Bpm.length}</strong> sélectionné{selectedSongsAt100Bpm.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {songsAt100Bpm.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedSongsAt100Bpm.length === songsAt100Bpm.length) {
                        setBpmCleanupExcludedIds(songsAt100Bpm.map(s => s.id));
                      } else {
                        setBpmCleanupExcludedIds([]);
                      }
                      setBpmCleanupConfirming(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer"
                  >
                    {selectedSongsAt100Bpm.length === songsAt100Bpm.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                  </button>
                )}

                {!bpmCleanupConfirming ? (
                  <button
                    type="button"
                    disabled={selectedSongsAt100Bpm.length === 0 || isCleaningBpm}
                    onClick={() => setBpmCleanupConfirming(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed border border-rose-500/40 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider le BPM ({selectedSongsAt100Bpm.length})</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isCleaningBpm}
                      onClick={() => void handleClearSelected100Bpm()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 border border-rose-500/40 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {isCleaningBpm ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>Confirmer ({selectedSongsAt100Bpm.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isCleaningBpm}
                      onClick={() => setBpmCleanupConfirming(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            </div>

            {songsAt100Bpm.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bpmCleanupSearch}
                  onChange={(e) => setBpmCleanupSearch(e.target.value)}
                  placeholder="Filtrer par titre ou artiste..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E36] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            {songsAt100Bpm.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Aucun chant à 100 BPM dans « {currentGroup?.name || 'cette bibliothèque'} ».
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  Utilisez le sélecteur ci-dessus pour inspecter une autre bibliothèque.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-[#242428] rounded-xl divide-y divide-slate-200 dark:divide-[#242428] max-h-[420px] overflow-y-auto">
                {filteredSongsAt100Bpm.map(s => {
                  const checked = !bpmCleanupExcludedIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setBpmCleanupConfirming(false);
                            setBpmCleanupExcludedIds(prev =>
                              prev.includes(s.id) ? prev.filter(id => id !== s.id) : [...prev, s.id]
                            );
                          }}
                          className="w-4 h-4 rounded border-slate-300 dark:border-[#3A3A44] text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {s.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                            {s.artist || 'Artiste non renseigné'} · Tonalité {s.key || '—'}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                        100 BPM
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </>
        )}

        {cleanupMode === 'duration0400' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                <span>
                  <strong className="text-slate-900 dark:text-white">{songsAt0400Duration.length}</strong> chant{songsAt0400Duration.length > 1 ? 's' : ''} détecté{songsAt0400Duration.length > 1 ? 's' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-blue-600 dark:text-blue-400">{selectedSongsAt0400Duration.length}</strong> sélectionné{selectedSongsAt0400Duration.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {songsAt0400Duration.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedSongsAt0400Duration.length === songsAt0400Duration.length) {
                        setDurationCleanupExcludedIds(songsAt0400Duration.map(s => s.id));
                      } else {
                        setDurationCleanupExcludedIds([]);
                      }
                      setDurationCleanupConfirming(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer"
                  >
                    {selectedSongsAt0400Duration.length === songsAt0400Duration.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                  </button>
                )}

                {!durationCleanupConfirming ? (
                  <button
                    type="button"
                    disabled={selectedSongsAt0400Duration.length === 0 || isCleaningDuration}
                    onClick={() => setDurationCleanupConfirming(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed border border-rose-500/40 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider la durée ({selectedSongsAt0400Duration.length})</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isCleaningDuration}
                      onClick={() => void handleClearSelected0400Duration()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 border border-rose-500/40 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {isCleaningDuration ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>Confirmer ({selectedSongsAt0400Duration.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isCleaningDuration}
                      onClick={() => setDurationCleanupConfirming(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            </div>

            {songsAt0400Duration.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bpmCleanupSearch}
                  onChange={(e) => setBpmCleanupSearch(e.target.value)}
                  placeholder="Filtrer par titre ou artiste..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E36] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            {songsAt0400Duration.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Aucun chant à 04:00 dans « {currentGroup?.name || 'cette bibliothèque'} ».
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  Utilisez le sélecteur ci-dessus pour inspecter une autre bibliothèque.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-[#242428] rounded-xl divide-y divide-slate-200 dark:divide-[#242428] max-h-[420px] overflow-y-auto">
                {filteredSongsAt0400Duration.map(s => {
                  const checked = !durationCleanupExcludedIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setDurationCleanupConfirming(false);
                            setDurationCleanupExcludedIds(prev =>
                              prev.includes(s.id) ? prev.filter(id => id !== s.id) : [...prev, s.id]
                            );
                          }}
                          className="w-4 h-4 rounded border-slate-300 dark:border-[#3A3A44] text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {s.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                            {s.artist || 'Artiste non renseigné'} · Tonalité {s.key || '—'}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-semibold text-cyan-700 dark:text-cyan-400 shrink-0">
                        04:00
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </>
        )}

        {cleanupMode === 'incomplete' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: 'Tous', count: incompleteCounts.all },
                { id: 'key', label: 'Sans tonalité', count: incompleteCounts.key },
                { id: 'bpm', label: 'Sans BPM', count: incompleteCounts.bpm },
                { id: 'duration', label: 'Sans durée', count: incompleteCounts.duration }
              ] as Array<{ id: IncompleteFilter; label: string; count: number }>).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIncompleteFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    incompleteFilter === opt.id
                      ? 'bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#27272F]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">{opt.count}</span>
                </button>
              ))}
            </div>

            {incompleteSongs.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bpmCleanupSearch}
                  onChange={(e) => setBpmCleanupSearch(e.target.value)}
                  placeholder="Filtrer par titre ou artiste..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E36] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            {filteredIncompleteSongs.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  Aucun chant incomplet pour ce filtre dans « {currentGroup?.name || 'cette bibliothèque'} ».
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-[#242428] rounded-xl divide-y divide-slate-200 dark:divide-[#242428] max-h-[420px] overflow-y-auto">
                {filteredIncompleteSongs.map(({ song: s, missing }) => {
                  const missingLabels: string[] = [];
                  if (missing.missingKey) missingLabels.push('Tonalité');
                  if (missing.missingBpm) missingLabels.push('BPM');
                  if (missing.missingDuration) missingLabels.push('Durée');
                  const draft = getInlineDraft(s);
                  const isDirty = Boolean(inlineEditDrafts[s.id]);
                  const isSavingRow = savingInlineSongId === s.id;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#18181B] transition-colors"
                    >
                      <div className="min-w-0 lg:flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {s.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                          {s.artist || 'Artiste non renseigné'} · Manquant : {missingLabels.join(', ')}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <div className="w-24">
                          <AppSelect
                            value={draft.key}
                            onChange={(val) => updateInlineDraft(s, { key: val })}
                            placeholder="Ton"
                            ariaLabel={`Tonalité pour ${s.title}`}
                            options={
                              draft.key && !STANDARD_KEY_OPTIONS.some(o => o.value === draft.key)
                                ? [{ value: draft.key, label: draft.key }, ...STANDARD_KEY_OPTIONS]
                                : STANDARD_KEY_OPTIONS
                            }
                            menuMinWidth={110}
                            triggerClassName="w-full px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-slate-300 dark:border-[#32323C] text-[11px] font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <input
                          type="number"
                          min={30}
                          max={260}
                          value={draft.bpm}
                          onChange={(e) => updateInlineDraft(s, { bpm: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && isDirty && !isSavingRow) {
                              e.preventDefault();
                              void handleSaveInlineIncomplete(s);
                            }
                          }}
                          placeholder="BPM"
                          aria-label={`BPM pour ${s.title}`}
                          className="w-20 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-slate-300 dark:border-[#32323C] text-[11px] font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          value={draft.duration}
                          onChange={(e) => updateInlineDraft(s, { duration: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && isDirty && !isSavingRow) {
                              e.preventDefault();
                              void handleSaveInlineIncomplete(s);
                            }
                          }}
                          placeholder="MM:SS"
                          aria-label={`Durée pour ${s.title}`}
                          maxLength={8}
                          className="w-20 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-slate-300 dark:border-[#32323C] text-[11px] font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          disabled={!isDirty || isSavingRow}
                          onClick={() => void handleSaveInlineIncomplete(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-500/40 text-white transition-colors cursor-pointer"
                        >
                          {isSavingRow ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                          <span>OK</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSong(s);
                            setEditorReturnTarget(null);
                            setActiveTab('editor');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                          title="Ouvrir dans l'éditeur complet"
                        >
                          <Pencil className="w-3 h-3" />
                          <span className="hidden sm:inline">Éditeur</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
