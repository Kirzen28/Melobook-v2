import React from 'react';
import { SetlistSongOverride, Song } from '../../types';
import { KeySelectorKeypad } from '../KeySelectorKeypad';
import { ResponsivePopoverSheet } from '../ResponsivePopoverSheet';
import { Check, Gauge, Loader2, Minus, Pause, Play, Plus, RotateCcw, Search, SlidersHorizontal, User, Users, Zap } from 'lucide-react';
import { BpmLookupList } from '../BpmLookupList';
import { lookupBpmOnline, type BpmLookupItem } from '../../services/bpmLookupClient';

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
  commitTempoInput: any;
  effectiveTempo: any;
  enableScreenFlash: boolean;
  handleTapTempo: () => void;
  handleToggleMetronome: any;
  handleToggleScreenFlash: any;
  handleUpdateTempo: (newBpm: number) => Promise<void>;
  isEditingTempoPopover: boolean;
  isMetronomePlaying: boolean;
  setIsEditingTempoPopover: React.Dispatch<React.SetStateAction<boolean>>;
  setShowTempoMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setTempoInputValue: any;
  showTempoMenu: boolean;
  tempoInputRef: React.RefObject<HTMLInputElement>;
  tempoInputValue: any;
  tempoPopoverStyle: React.CSSProperties;
  songTitle?: string;
  songArtist?: string;
}

export const SongReaderTempoMenuSheet: React.FC<SongReaderTempoMenuSheetProps> = ({
  commitTempoInput,
  effectiveTempo,
  enableScreenFlash,
  handleTapTempo,
  handleToggleMetronome,
  handleToggleScreenFlash,
  handleUpdateTempo,
  isEditingTempoPopover,
  isMetronomePlaying,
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

  return (
    showTempoMenu ? (
      <ResponsivePopoverSheet
        onClose={() => {
          setShowTempoMenu(false);
          setIsEditingTempoPopover(false);
        }}
        ariaLabel="Tempo et métronome"
        mobileTitle="Tempo & Métronome"
        desktopStyle={tempoPopoverStyle}
        desktopClassName="absolute top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-3 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border"
      >
        {/* En-tête */}
        <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 pb-2 mb-2 border-b border-slate-300 dark:border-[#282830] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Métronome Scène (Chant)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {isMetronomePlaying && (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Actif
              </span>
            )}
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">{effectiveTempo ? `${effectiveTempo} BPM` : '— BPM'}</span>
          </div>
        </div>

        {/* Stepper rapide avec Tempo Éditable au clic */}
        <div className="flex items-center justify-between gap-1 mb-2.5">
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.max(30, (effectiveTempo ?? 100) - 5))}
            className="px-2 py-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 text-xs font-mono border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="-5 BPM"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.max(30, (effectiveTempo ?? 100) - 1))}
            className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="-1 BPM"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {/* Valeur du tempo : Clic pour éditer directement */}
          {isEditingTempoPopover ? (
            <div className="flex flex-col items-center justify-center min-w-20">
              <div className="flex items-center gap-1">
                <input
                  ref={tempoInputRef}
                  type="number"
                  min="30"
                  max="280"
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
                  onBlur={commitTempoInput}
                  autoFocus
                  className="w-16 px-1 py-0.5 text-center font-mono font-bold text-base text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#0E0E12] border-2 border-emerald-500 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-400 shadow-inner"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitTempoInput();
                  }}
                  className="p-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs"
                  title="Valider"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
              <span className="text-[8px] text-emerald-600 dark:text-emerald-400/80 font-sans tracking-tight mt-0.5">
                Entrée pour valider
              </span>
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
                }, 50);
              }}
              className="group flex flex-col items-center justify-center px-2 py-0.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#202028] border border-transparent hover:border-emerald-500/40 transition-all cursor-pointer min-w-16"
              title="Cliquer pour saisir directement une valeur de tempo"
            >
              <div className="flex items-center gap-1">
                <span className="font-mono font-bold text-lg text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                  {effectiveTempo ?? '—'}
                </span>
              </div>
              <div className="text-[9px] text-gray-500 group-hover:text-gray-400 font-sans uppercase">
                BPM
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.min(260, (effectiveTempo ?? 100) + 1))}
            className="p-1.5 rounded bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#30303A] cursor-pointer shrink-0"
            title="+1 BPM"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleUpdateTempo(Math.min(260, (effectiveTempo ?? 100) + 5))}
            className="min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1.5 rounded-xl sm:rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 text-xs font-mono border border-slate-300 dark:border-[#30303A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0 transition-all active:scale-95"
            title="+5 BPM"
          >
            +5
          </button>
        </div>

        {/* Boutons Play Métronome & Flash Écran */}
        <div className="grid grid-cols-2 gap-2 mb-2.5">
          <button
            type="button"
            onClick={handleToggleMetronome}
            className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl sm:rounded-lg border font-semibold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer ${
              isMetronomePlaying
                ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-white shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400/40 animate-pulse'
                : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            }`}
            title={isMetronomePlaying ? 'Arrêter le métronome' : 'Lancer le métronome'}
          >
            {isMetronomePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleScreenFlash}
            className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl sm:rounded-lg border font-medium text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer ${
              enableScreenFlash
                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border-amber-500/50 shadow-xs'
                : 'bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 border-slate-300 dark:border-[#30303A]'
            }`}
            title={enableScreenFlash ? 'Flash d’écran actif (cliquer pour désactiver)' : 'Activer le flash d’écran sur le tempo'}
          >
            <Zap className={`w-3.5 h-3.5 ${enableScreenFlash ? 'fill-amber-400 text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-gray-400'}`} />
            <span>{enableScreenFlash ? 'Flash actif' : 'Flash écran'}</span>
          </button>
        </div>

        {/* Tap Tempo */}
        <button
          type="button"
          onClick={handleTapTempo}
          className="w-full min-h-[44px] sm:min-h-0 py-1.5 px-3 rounded-xl sm:rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 hover:text-emerald-800 dark:hover:text-emerald-300 border border-slate-300 dark:border-[#30303A] hover:border-emerald-500/40 font-medium text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer"
        >
          <Gauge className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Tapez le tempo (Tap)</span>
        </button>

        {/* Free Web BPM Search (zero AI credit) */}
        <button
          type="button"
          onClick={handleSearchBpm}
          disabled={isLookingUpBpm}
          className="mt-2 w-full min-h-[44px] sm:min-h-0 py-1.5 px-3 rounded-xl sm:rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 disabled:opacity-70 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 hover:border-emerald-500/60 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer disabled:cursor-wait"
          title="Rechercher le BPM sur des sources musicales gratuites (sans crédit IA)"
        >
          {isLookingUpBpm ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{isLookingUpBpm ? 'Recherche…' : 'Rechercher le BPM'}</span>
        </button>

        <BpmLookupList
          className="mt-2"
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
          onRetry={handleSearchBpm}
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
