import React from 'react';
import { SetlistSongOverride, Song } from '../../types';
import { KeySelectorKeypad } from '../KeySelectorKeypad';
import { ResponsivePopoverSheet } from '../ResponsivePopoverSheet';
import { Check, Gauge, Loader2, Minus, Pause, Play, Plus, RotateCcw, Save, Search, SlidersHorizontal, User, Users, Vibrate, Zap } from 'lucide-react';
import { AppSelect, AppSelectOption } from '../AppSelect';
import { BpmLookupList } from '../BpmLookupList';
import { BpmRulerWheel, MAX_BPM, MIN_BPM } from './BpmRulerWheel';
import { lookupBpmOnline, type BpmLookupItem } from '../../services/bpmLookupClient';
import { parseTimeSignatureToBeats } from '../../utils/chordUtils';

const SCENE_SIGNATURE_OPTIONS: AppSelectOption[] = [
  { value: '2/4', label: '2/4 — 2 temps', selectedLabel: '2/4', searchText: '2 temps marche polka' },
  { value: '3/4', label: '3/4 — 3 temps', selectedLabel: '3/4', searchText: '3 temps valse ballade' },
  { value: '4/4', label: '4/4 — 4 temps', selectedLabel: '4/4', searchText: '4 temps standard pop rock' },
  { value: '5/4', label: '5/4 — 5 temps', selectedLabel: '5/4', searchText: '5 temps asymétrique' },
  { value: '6/8', label: '6/8 — 6 temps', selectedLabel: '6/8', searchText: '6 temps ternaire' },
  { value: '7/8', label: '7/8 — 7 temps', selectedLabel: '7/8', searchText: '7 temps complexe' },
  { value: '9/8', label: '9/8 — 9 temps', selectedLabel: '9/8', searchText: '9 temps ternaire composé' },
  { value: '12/8', label: '12/8 — 12 temps', selectedLabel: '12/8', searchText: '12 temps blues gospel soul' },
];

export interface SongReaderKeyMenuSheetProps {
  baseKey: any;
  canEditSharedKey: boolean;
  capoStorageKey: string;
  catalogBaseKey: any;
  currentSetlist: any;
  defaultBaseKey: any;
  defaultBaseKeyDisplay: any;
  handleSetBaseKey: (targetKey: string, scopeOverride?: "personal" | "shared") => Promise<void>;
  hasPersonalKey: boolean;
  isGuest: boolean;
  isSetlistMode: boolean;
  isSongOriginallyMinor: any;
  keyEditScope: 'personal' | 'shared';
  keyPopoverStyle: React.CSSProperties;
  setKeyEditScope: React.Dispatch<React.SetStateAction<'personal' | 'shared'>>;
  setPersonalKey: (storageKey: string, keyValue: string | null) => Promise<void>;
  setShowKeyMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setlistOverride: any;
  showFeedbackToast: any;
  showKeyMenu: boolean;
  song: Song | null;
  updateSetlistSongOverride: (setlistId: string, songId: string, override: Partial<SetlistSongOverride>) => Promise<void>;
}

export const SongReaderKeyMenuSheet: React.FC<SongReaderKeyMenuSheetProps> = ({
  baseKey,
  canEditSharedKey,
  capoStorageKey,
  catalogBaseKey,
  currentSetlist,
  defaultBaseKey,
  defaultBaseKeyDisplay,
  handleSetBaseKey,
  hasPersonalKey,
  isGuest,
  isSetlistMode,
  isSongOriginallyMinor,
  keyEditScope,
  keyPopoverStyle,
  setKeyEditScope,
  setPersonalKey,
  setShowKeyMenu,
  setlistOverride,
  showFeedbackToast,
  showKeyMenu,
  song,
  updateSetlistSongOverride,
}) => {
  return (
    showKeyMenu ? (
      <ResponsivePopoverSheet
        onClose={() => setShowKeyMenu(false)}
        ariaLabel="Tonalité du chant"
        mobileTitle="Tonalité"
        desktopStyle={keyPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-[295px] sm:w-[325px] max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2E] rounded-xl shadow-2xl p-2.5 animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        {canEditSharedKey ? (
          <div className="mb-2 grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2A2A32]">
            <button
              type="button"
              onClick={() => setKeyEditScope('personal')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                keyEditScope === 'personal'
                  ? 'bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <User className="w-3 h-3 shrink-0" />
              <span>Pour moi</span>
            </button>
            <button
              type="button"
              onClick={() => setKeyEditScope('shared')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                keyEditScope === 'shared'
                  ? 'bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3 h-3 shrink-0" />
              <span>{isSetlistMode ? 'Pour tous (Setlist)' : 'Pour tous (Répert.)'}</span>
            </button>
          </div>
        ) : (
          <div className="mb-2 px-1 flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
              <User className="w-3 h-3 shrink-0" />
              <span>Transposition personnelle</span>
            </span>
            <span>{isSetlistMode ? 'Setlist' : 'Répertoire'} : <strong className="font-mono text-slate-800 dark:text-gray-200">{defaultBaseKeyDisplay}</strong></span>
          </div>
        )}

        <KeySelectorKeypad
          currentKey={(canEditSharedKey && keyEditScope === 'shared') ? defaultBaseKey : baseKey}
          onKeyChange={(targetKey) => {
            void handleSetBaseKey(targetKey);
          }}
          onClose={() => setShowKeyMenu(false)}
          modeLock={isSongOriginallyMinor ? 'minor' : 'major'}
          title={(canEditSharedKey && keyEditScope === 'shared')
            ? (isSetlistMode ? 'Tonalité setlist :' : 'Tonalité répertoire :')
            : 'Ma tonalité :'}
          className="!w-full !bg-transparent !border-0 !shadow-none !p-0 !rounded-none"
        />

        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
          <p className="text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
            {canEditSharedKey && keyEditScope === 'shared'
              ? (isSetlistMode
                ? 'Synchronise tous les musiciens en direct et réinitialise les capos.'
                : 'Modifie la tonalité de la fiche dans le répertoire partagé.')
              : (isGuest
                ? 'Affichage personnel sur cet appareil uniquement.'
                : 'Sauvegardé sur votre compte sans modifier la tonalité du groupe.')}
          </p>
          {canEditSharedKey && keyEditScope === 'shared' && isSetlistMode && currentSetlist && setlistOverride?.key && setlistOverride.key !== catalogBaseKey && (
            <button
              type="button"
              onClick={async () => {
                await updateSetlistSongOverride(currentSetlist.id, song.id, { key: null });
                showFeedbackToast(`Tonalité setlist rétablie sur le catalogue (${catalogBaseKey})`);
              }}
              className="w-full py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-200 dark:border-[#32323A] text-slate-700 dark:text-gray-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Rétablir la tonalité du chant ({catalogBaseKey})</span>
            </button>
          )}
          {hasPersonalKey && (
            <button
              type="button"
              onClick={async () => {
                if (!capoStorageKey) return;
                await setPersonalKey(capoStorageKey, null);
                showFeedbackToast(`Tonalité rétablie sur ${defaultBaseKeyDisplay}`);
              }}
              className="w-full py-1.5 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Revenir à la tonalité {isSetlistMode ? 'de la setlist' : 'du répertoire'} ({defaultBaseKeyDisplay})</span>
            </button>
          )}
        </div>
      </ResponsivePopoverSheet>
    ) : null
  );
};
export interface SongReaderTempoMenuSheetProps {
  baseTempo: number | null;
  baseTimeSignature: string;
  commitTempoInput: () => void | Promise<void>;
  currentBeat: number | null;
  effectiveTempo: number | null;
  effectiveTimeSignature: string;
  anchor?: 'header' | 'dock';
  enableBeatFlash: boolean;
  enableBeatVibration: boolean;
  handleResetTempoSession: () => void;
  handleSaveTempoSession: () => Promise<void>;
  handleSelectTimeSignature: (sig: string) => void;
  handleTapTempo: () => void;
  handleToggleBeatFlash: () => void;
  handleToggleBeatVibration: () => void;
  handleToggleMetronome: () => void;
  handleUpdateTempo: (newBpm: number) => void;
  isEditingTempoPopover: boolean;
  isMetronomePlaying: boolean;
  isSavingTempoSession: boolean;
  isTempoSessionDirty: boolean;
  setIsEditingTempoPopover: React.Dispatch<React.SetStateAction<boolean>>;
  setShowTempoMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setTempoInputValue: React.Dispatch<React.SetStateAction<string>>;
  showTempoMenu: boolean;
  tempoInputRef: React.RefObject<HTMLInputElement>;
  tempoInputValue: string;
  tempoPopoverStyle: React.CSSProperties;
  songTitle?: string;
  songArtist?: string;
}

export const SongReaderTempoMenuSheet: React.FC<SongReaderTempoMenuSheetProps> = ({
  baseTempo,
  baseTimeSignature,
  commitTempoInput,
  currentBeat,
  effectiveTempo,
  effectiveTimeSignature,
  anchor = 'header',
  enableBeatFlash,
  enableBeatVibration,
  handleResetTempoSession,
  handleSaveTempoSession,
  handleSelectTimeSignature,
  handleTapTempo,
  handleToggleBeatFlash,
  handleToggleBeatVibration,
  handleToggleMetronome,
  handleUpdateTempo,
  isEditingTempoPopover,
  isMetronomePlaying,
  isSavingTempoSession,
  isTempoSessionDirty,
  setIsEditingTempoPopover,
  setShowTempoMenu,
  setTempoInputValue,
  showTempoMenu,
  tempoInputRef,
  tempoInputValue,
  tempoPopoverStyle,
  songTitle = '',
  songArtist = '',
}) => {
  const [bpmResults, setBpmResults] = React.useState<BpmLookupItem[]>([]);
  const [isLookingUpBpm, setIsLookingUpBpm] = React.useState(false);
  const [bpmLookupError, setBpmLookupError] = React.useState<string | null>(null);
  const [hasSearchedBpm, setHasSearchedBpm] = React.useState(false);
  const bpmAbortRef = React.useRef<AbortController | null>(null);
  const bpmReqIdRef = React.useRef(0);

  React.useEffect(() => {
    bpmReqIdRef.current += 1;
    bpmAbortRef.current?.abort();
    bpmAbortRef.current = null;
    setBpmResults([]);
    setBpmLookupError(null);
    setHasSearchedBpm(false);
    setIsLookingUpBpm(false);
  }, [songTitle, songArtist]);

  React.useEffect(() => {
    if (!showTempoMenu) {
      bpmAbortRef.current?.abort();
    }
  }, [showTempoMenu]);

  const handleSearchBpm = async () => {
    if (hasSearchedBpm && !isLookingUpBpm) {
      bpmAbortRef.current?.abort();
      setHasSearchedBpm(false);
      setBpmLookupError(null);
      return;
    }
    const cleanTitle = songTitle.trim();
    if (!cleanTitle) {
      setBpmLookupError('Titre du chant manquant pour la recherche.');
      setHasSearchedBpm(true);
      return;
    }
    bpmAbortRef.current?.abort();
    const controller = new AbortController();
    bpmAbortRef.current = controller;
    const reqId = ++bpmReqIdRef.current;

    setIsLookingUpBpm(true);
    setBpmLookupError(null);
    setHasSearchedBpm(true);

    const res = await lookupBpmOnline(cleanTitle, songArtist.trim(), controller.signal);
    if (reqId !== bpmReqIdRef.current) return;

    setIsLookingUpBpm(false);
    setBpmResults(res.results);
    setBpmLookupError(res.error || null);
  };

  const displayBpm = effectiveTempo ?? 100;
  const sigInfo = React.useMemo(
    () => parseTimeSignatureToBeats(effectiveTimeSignature || '4/4'),
    [effectiveTimeSignature]
  );
  const signatureOptions = React.useMemo<AppSelectOption[]>(() => {
    const cleanCurrent = (effectiveTimeSignature || '4/4').trim();
    if (SCENE_SIGNATURE_OPTIONS.some((o) => o.value === cleanCurrent)) {
      return SCENE_SIGNATURE_OPTIONS;
    }
    return [
      { value: cleanCurrent, label: `${cleanCurrent} — Actuelle`, selectedLabel: cleanCurrent },
      ...SCENE_SIGNATURE_OPTIONS,
    ];
  }, [effectiveTimeSignature]);

  const resetTitle = React.useMemo(() => {
    const parts: string[] = [];
    if (baseTempo) parts.push(`${baseTempo} BPM`);
    if (baseTimeSignature) parts.push(baseTimeSignature);
    return parts.length > 0
      ? `Réinitialiser (${parts.join(' · ')})`
      : 'Réinitialiser aux valeurs du chant';
  }, [baseTempo, baseTimeSignature]);

  return (
    showTempoMenu ? (
      <ResponsivePopoverSheet
        onClose={() => {
          setShowTempoMenu(false);
          setIsEditingTempoPopover(false);
        }}
        ariaLabel="Tempo et métronome"
        mobileTitle="Tempo"
        desktopStyle={anchor === 'dock' ? undefined : tempoPopoverStyle}
        desktopClassName={
          anchor === 'dock'
            ? 'fixed bottom-[88px] left-1/2 -translate-x-1/2 z-[60] w-[320px] max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-2xl shadow-2xl p-3.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border'
            : 'absolute top-full mt-1.5 z-50 w-[320px] max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-2xl shadow-2xl p-3.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border'
        }
      >
        {/* Top bar: Tempo + beat indicator | Signature + Flash icon + Search icon */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-600 dark:text-gray-400 whitespace-nowrap shrink-0">
              Tempo
            </span>
            {sigInfo.beatsPerMeasure <= 8 ? (
              <div
                aria-label={`Temps ${currentBeat !== null && isMetronomePlaying ? currentBeat + 1 : 0} sur ${sigInfo.beatsPerMeasure}`}
                className="flex items-center gap-1.5"
              >
                {Array.from({ length: sigInfo.beatsPerMeasure }).map((_, idx) => {
                  const isActive = isMetronomePlaying && currentBeat === idx;
                  const isAccent = sigInfo.accents.includes(idx);
                  return (
                    <span
                      key={idx}
                      className={`rounded-full transition-transform duration-100 shrink-0 ${
                        isActive
                          ? isAccent
                            ? 'w-2.5 h-2.5 bg-emerald-500 dark:bg-emerald-400 scale-110'
                            : 'w-2 h-2 bg-emerald-500 dark:bg-emerald-400 scale-110'
                          : isAccent
                            ? 'w-2 h-2 bg-slate-400/80 dark:bg-[#52525E]'
                            : 'w-1.5 h-1.5 bg-slate-300 dark:bg-[#3A3A44]'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
                {isMetronomePlaying && currentBeat !== null ? `${currentBeat + 1}/${sigInfo.beatsPerMeasure}` : `—/${sigInfo.beatsPerMeasure}`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <AppSelect
              value={effectiveTimeSignature || '4/4'}
              onChange={handleSelectTimeSignature}
              options={signatureOptions}
              searchable={false}
              ariaLabel="Signature rythmique"
              title="Choisir la signature rythmique"
              size="xs"
              menuAlign="right"
              menuMinWidth={168}
              className="w-auto"
              triggerClassName="h-9 sm:h-8 px-2.5 rounded-xl bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300 dark:border-[#30303A] text-xs font-mono font-bold text-slate-800 dark:text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer"
            />

            <button
              type="button"
              onClick={handleToggleBeatVibration}
              aria-pressed={enableBeatVibration}
              aria-label={enableBeatVibration ? 'Désactiver la vibration au battement' : 'Activer la vibration au battement'}
              title={enableBeatVibration ? 'Vibration active (Android)' : 'Activer la vibration au battement (Android)'}
              className={`h-9 w-9 sm:h-8 sm:w-8 rounded-xl border flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0 ${
                enableBeatVibration
                  ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-700 dark:text-emerald-300 border-emerald-500/50'
                  : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-600 dark:text-gray-300 border-slate-300 dark:border-[#30303A]'
              }`}
            >
              <Vibrate className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleBeatFlash}
              aria-pressed={enableBeatFlash}
              aria-label={enableBeatFlash ? "Désactiver le flash écran au battement" : "Activer le flash écran au battement"}
              title={enableBeatFlash ? "Flash écran actif" : "Flash visuel à chaque battement (utile sur iPhone/iPad)"}
              className={`h-9 w-9 sm:h-8 sm:w-8 rounded-xl border flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer shrink-0 ${
                enableBeatFlash
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border-amber-500/50'
                  : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-600 dark:text-gray-300 border-slate-300 dark:border-[#30303A]'
              }`}
            >
              <Zap className={`w-4 h-4 ${enableBeatFlash ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleSearchBpm}
              disabled={isLookingUpBpm}
              aria-expanded={hasSearchedBpm}
              aria-label="Rechercher le BPM en ligne"
              title="Rechercher le BPM en ligne"
              className={`h-9 w-9 sm:h-8 sm:w-8 rounded-xl border flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer disabled:cursor-wait shrink-0 ${
                hasSearchedBpm || isLookingUpBpm
                  ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-700 dark:text-emerald-300 border-emerald-500/50'
                  : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-600 dark:text-gray-300 border-slate-300 dark:border-[#30303A]'
              }`}
            >
              {isLookingUpBpm ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Center row: Round -1 | Giant editable BPM | Round +1 */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.max(MIN_BPM, displayBpm - 1))}
            disabled={displayBpm <= MIN_BPM}
            aria-label="Diminuer le tempo de 1 BPM"
            title="-1 BPM"
            className="h-11 w-11 rounded-full bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] disabled:opacity-35 disabled:cursor-default text-slate-800 dark:text-gray-100 border border-slate-300 dark:border-[#30303A] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0"
          >
            <Minus className="w-4 h-4" />
          </button>

          {isEditingTempoPopover ? (
            <div className="flex flex-col items-center justify-center min-w-28">
              <div className="flex items-center gap-1.5">
                <input
                  ref={tempoInputRef}
                  type="number"
                  min={MIN_BPM}
                  max={MAX_BPM}
                  value={tempoInputValue}
                  onChange={(e) => setTempoInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTempoInput();
                    } else if (e.key === 'Escape') {
                      setIsEditingTempoPopover(false);
                      setTempoInputValue(effectiveTempo ? String(effectiveTempo) : '');
                    }
                  }}
                  onBlur={() => {
                    void commitTempoInput();
                  }}
                  autoFocus
                  className="w-20 px-1.5 py-1 text-center font-mono tabular-nums font-bold text-2xl text-emerald-700 dark:text-emerald-400 bg-white dark:bg-[#0E0E12] border-2 border-emerald-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400/40"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void commitTempoInput();
                  }}
                  aria-label="Valider le tempo"
                  title="Valider"
                  className="h-9 w-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-500 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTempoInputValue(effectiveTempo ? String(effectiveTempo) : '');
                setIsEditingTempoPopover(true);
                setTimeout(() => {
                  tempoInputRef.current?.focus();
                  tempoInputRef.current?.select();
                }, 40);
              }}
              className="group flex items-baseline justify-center gap-1.5 px-3 py-1 rounded-xl bg-transparent hover:bg-[#EDF1F5] dark:hover:bg-[#202026] border border-transparent hover:border-slate-300 dark:hover:border-[#30303A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
              title="Cliquer pour saisir directement un BPM"
              aria-label={`Tempo actuel : ${effectiveTempo ?? 'non défini'} BPM. Cliquer pour modifier.`}
            >
              <span className="font-mono tabular-nums font-bold text-4xl leading-none tracking-tight text-slate-900 dark:text-white">
                {effectiveTempo ?? '—'}
              </span>
              <span className="text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400">
                BPM
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.min(MAX_BPM, displayBpm + 1))}
            disabled={displayBpm >= MAX_BPM}
            aria-label="Augmenter le tempo de 1 BPM"
            title="+1 BPM"
            className="h-11 w-11 rounded-full bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] disabled:opacity-35 disabled:cursor-default text-slate-800 dark:text-gray-100 border border-slate-300 dark:border-[#30303A] flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive BPM Ruler Wheel */}
        <div className="mb-3">
          <BpmRulerWheel
            value={displayBpm}
            min={MIN_BPM}
            max={MAX_BPM}
            onChange={handleUpdateTempo}
            ariaLabel="Roulette de réglage du tempo en BPM"
          />
        </div>

        {/* Bottom row: Play compact | Reset & Save (only when dirty) | Tap */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMetronome}
            aria-pressed={isMetronomePlaying}
            aria-label={isMetronomePlaying ? 'Mettre en pause le métronome' : 'Lancer le métronome'}
            title={isMetronomePlaying ? 'Pause' : 'Play'}
            className={`h-11 w-11 rounded-xl border flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0 ${
              isMetronomePlaying
                ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white shadow-xs'
                : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-emerald-700 dark:text-emerald-400 border-slate-300 dark:border-[#30303A]'
            }`}
          >
            {isMetronomePlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          {isTempoSessionDirty && (
            <>
              <button
                type="button"
                onClick={handleResetTempoSession}
                aria-label={resetTitle}
                title={resetTitle}
                className="h-11 px-2.5 rounded-xl bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-800 dark:text-gray-100 border border-slate-300 dark:border-[#30303A] text-xs font-mono tabular-nums font-bold flex items-center justify-center gap-1 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{baseTempo ?? '—'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleSaveTempoSession();
                }}
                disabled={isSavingTempoSession}
                aria-label="Enregistrer le tempo et la signature sur le chant"
                title="Enregistrer sur le chant"
                className="h-11 w-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 border border-emerald-500 text-white flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer disabled:cursor-wait shrink-0"
              >
                {isSavingTempoSession ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleTapTempo}
            className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300 font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer whitespace-nowrap"
            title="Taper en rythme pour régler le tempo"
          >
            <Gauge className="w-4 h-4 shrink-0" />
            <span>Tap</span>
          </button>
        </div>

        {/* BPM Lookup Results (only shown after clicking loupe) */}
        <BpmLookupList
          className="mt-2.5"
          results={bpmResults}
          isLoading={isLookingUpBpm}
          error={bpmLookupError}
          hasSearched={hasSearchedBpm}
          currentBpm={effectiveTempo}
          queryTitle={songTitle}
          queryArtist={songArtist}
          onSelect={(bpm) => {
            handleUpdateTempo(bpm);
            setHasSearchedBpm(false);
            setBpmLookupError(null);
          }}
          onRetry={() => {
            void handleSearchBpm();
          }}
          onClose={() => {
            bpmAbortRef.current?.abort();
            setHasSearchedBpm(false);
            setBpmLookupError(null);
            setIsLookingUpBpm(false);
          }}
        />
      </ResponsivePopoverSheet>
    ) : null
  );
};
export interface SongReaderCapoMenuSheetProps {
  baseKeyDisplay: any;
  capoPlayedKey: any;
  capoPopoverStyle: React.CSSProperties;
  effectiveCapo: any;
  handleSetCapo: (fret: number) => Promise<void>;
  isGuest: boolean;
  isSetlistMode: boolean;
  setShowCapoMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showCapoMenu: boolean;
}

export const SongReaderCapoMenuSheet: React.FC<SongReaderCapoMenuSheetProps> = ({
  baseKeyDisplay,
  capoPlayedKey,
  capoPopoverStyle,
  effectiveCapo,
  handleSetCapo,
  isGuest,
  isSetlistMode,
  setShowCapoMenu,
  showCapoMenu,
}) => {
  return (
    showCapoMenu ? (
      <ResponsivePopoverSheet
        onClose={() => setShowCapoMenu(false)}
        ariaLabel="Capodastre personnel"
        mobileTitle="Capodastre"
        desktopStyle={capoPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 pb-2 mb-2 border-b border-slate-300 dark:border-[#282830] flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Capodastre (Personnel)</span>
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-xs">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((fret) => {
            const isSelected = effectiveCapo === fret;
            return (
              <button
                key={fret}
                type="button"
                onClick={() => handleSetCapo(fret)}
                className={`min-h-[44px] sm:min-h-0 py-2 px-1.5 rounded-xl sm:rounded-lg border font-mono transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 cursor-pointer flex items-center justify-center whitespace-nowrap ${
                  isSelected
                    ? 'bg-purple-600 border-purple-500 text-white font-bold shadow-xs'
                    : 'bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#25252D] hover:text-slate-900 dark:hover:text-white border-slate-300 dark:border-[#2E2E36]'
                }`}
              >
                <span className={`font-bold ${fret === 0 ? 'text-[11px] font-sans' : 'text-xs'}`}>
                  {fret === 0 ? 'Sans capo' : fret}
                </span>
              </button>
            );
          })}
        </div>

        {effectiveCapo > 0 && capoPlayedKey && (
          <div className="mt-2 p-1.5 rounded bg-purple-500/10 border border-purple-500/25 text-[10px] text-purple-700 dark:text-purple-200 leading-tight">
            Capo {effectiveCapo} : accords affichés en <strong className="font-mono text-slate-900 dark:text-white">{capoPlayedKey}</strong> (sonne en <strong className="font-mono text-blue-700 dark:text-blue-300">{baseKeyDisplay}</strong>).
          </div>
        )}
        <p className="mt-2 pt-1.5 border-t border-slate-200 dark:border-[#282830] text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
          {isSetlistMode
            ? 'Réglage individuel sauvegardé • Réinitialisé si la tonalité de la setlist change.'
            : (isGuest ? 'Réglage individuel sur cet appareil.' : 'Réglage individuel sauvegardé sur votre compte.')}
        </p>
      </ResponsivePopoverSheet>
    ) : null
  );
};
