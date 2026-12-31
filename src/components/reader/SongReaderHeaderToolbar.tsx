import React, { useState } from 'react';
import { DisplaySettings, Song } from '../../types';
import { WakeLockState } from '../../hooks/useWakeLock';
import { formatDurationToMMSS, parseDurationToSeconds, stripParentheses } from '../../utils/chordUtils';
import { estimateSongDurationSeconds } from '../../utils/durationEstimator';
import { canAutoFocusSearch } from '../../utils/autoFocusUtils';
import { PRESET_LANGUAGES, getLanguageMeta } from '../../utils/languageUtils';
import { AppSelect } from '../AppSelect';
import { MediaPlayerActionButton } from '../MediaPlayerActionButton';
import { ResponsivePopoverSheet } from '../ResponsivePopoverSheet';
import { Check, ChevronDown, Clock, Disc, Gauge, Globe, Keyboard, Music, Play, Plus, Settings2, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';

export interface SongReaderHeaderToolbarProps {
  baseKeyDisplay: any;
  calculatePopoverPos: (btn: HTMLButtonElement | null, customWidth?: number) => { right: number; width: number; left?: undefined; } | { left: string; width: string; right?: undefined; };
  canManageSetlistKeys: boolean;
  canManageSongs: boolean;
  capoButtonRef: React.RefObject<HTMLButtonElement>;
  capoPlayedKey: any;
  currentSetlist: any;
  defaultBaseKeyDisplay: any;
  displaySettings: DisplaySettings;
  effectiveCapo: any;
  effectiveDuration: any;
  effectiveNotes: any;
  effectiveSongLeadName: any;
  effectiveTempo: any;
  effectiveYoutubeUrl: any;
  handleReplaceCurrentSongInSetlist: any;
  handleResetModulations: any;
  handleViewOnlyVersion: any;
  hasAudioLink: boolean;
  hasModulations: boolean;
  hasPersonalKey: boolean;
  isDefaultDuration: any;
  isGuest: boolean;
  isHeaderCollapsed: boolean;
  isInSetlist: boolean;
  isMetronomePlaying: boolean;
  isSetlistMode: boolean;
  keyButtonRef: React.RefObject<HTMLButtonElement>;
  linkedVersions: any;
  metaVis: any;
  parsedData: any;
  renderCapoMenuSheet: () => React.ReactNode;
  renderKeyMenuSheet: () => React.ReactNode;
  renderTempoMenuSheet: () => React.ReactNode;
  setCapoPopoverStyle: React.Dispatch<React.SetStateAction<React.CSSProperties>>;
  setIsAudioPlayerMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  setIsEditingTempoPopover: React.Dispatch<React.SetStateAction<boolean>>;
  setKeyEditScope: React.Dispatch<React.SetStateAction<'personal' | 'shared'>>;
  setKeyPopoverStyle: React.Dispatch<React.SetStateAction<React.CSSProperties>>;
  setShowAudioPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowCapoMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowKeyMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowLanguageMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowLanguageModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSetlistVersionModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSettingsDrawer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowShortcutsModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowTempoMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowZoomMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setTempoPopoverStyle: React.Dispatch<React.SetStateAction<React.CSSProperties>>;
  showAudioPlayer: boolean;
  showCapoMenu: boolean;
  showKeyMenu: boolean;
  showLanguageMenu: boolean;
  showSettingsDrawer: boolean;
  showTempoMenu: boolean;
  song: Song | null;
  tempoButtonRef: React.RefObject<HTMLButtonElement>;
  toggleHeaderCollapsed: () => void;
  updateSong: (id: string, songData: Partial<Song>) => Promise<void>;
  wakeLock: WakeLockState;
}

export const SongReaderHeaderToolbar: React.FC<SongReaderHeaderToolbarProps> = ({
  baseKeyDisplay,
  calculatePopoverPos,
  canManageSetlistKeys,
  canManageSongs,
  capoButtonRef,
  capoPlayedKey,
  currentSetlist,
  defaultBaseKeyDisplay,
  displaySettings,
  effectiveCapo,
  effectiveDuration,
  effectiveNotes,
  effectiveSongLeadName,
  effectiveTempo,
  effectiveYoutubeUrl,
  handleReplaceCurrentSongInSetlist,
  handleResetModulations,
  handleViewOnlyVersion,
  hasAudioLink,
  hasModulations,
  hasPersonalKey,
  isDefaultDuration,
  isGuest,
  isHeaderCollapsed,
  isInSetlist,
  isMetronomePlaying,
  isSetlistMode,
  keyButtonRef,
  linkedVersions,
  metaVis,
  parsedData,
  renderCapoMenuSheet,
  renderKeyMenuSheet,
  renderTempoMenuSheet,
  setCapoPopoverStyle,
  setIsAudioPlayerMinimized,
  setIsEditingTempoPopover,
  setKeyEditScope,
  setKeyPopoverStyle,
  setShowAudioPlayer,
  setShowCapoMenu,
  setShowKeyMenu,
  setShowLanguageMenu,
  setShowLanguageModal,
  setShowSetlistVersionModal,
  setShowSettingsDrawer,
  setShowShortcutsModal,
  setShowTempoMenu,
  setShowZoomMenu,
  setTempoPopoverStyle,
  showAudioPlayer,
  showCapoMenu,
  showKeyMenu,
  showLanguageMenu,
  showSettingsDrawer,
  showTempoMenu,
  song,
  tempoButtonRef,
  toggleHeaderCollapsed,
  updateSong,
  wakeLock,
}) => {
  const [showDurationMenu, setShowDurationMenu] = useState(false);
  const [durationInput, setDurationInput] = useState('');
  const [durationError, setDurationError] = useState<string | null>(null);
  const [durationEstimated, setDurationEstimated] = useState(false);
  const [isSavingDuration, setIsSavingDuration] = useState(false);

  const openDurationEditor = () => {
    setDurationInput(isDefaultDuration ? '' : effectiveDuration || '');
    setDurationError(null);
    setDurationEstimated(false);
    setShowDurationMenu((prev) => !prev);
  };

  const handleEstimateDuration = () => {
    if (!song) return;
    const secs = estimateSongDurationSeconds({
      contentChordPro: song.contentChordPro || song.content,
      tempo: effectiveTempo,
    });
    if (secs <= 0) {
      setDurationError('Paroles ou accords requis pour estimer la durée.');
      setDurationEstimated(false);
      return;
    }
    setDurationInput(formatDurationToMMSS(secs));
    setDurationError(null);
    setDurationEstimated(true);
  };

  const handleSaveDuration = async () => {
    if (!song) return;
    const trimmed = durationInput.trim();
    if (!trimmed) {
      await handleClearDuration();
      return;
    }
    const secs = parseDurationToSeconds(trimmed);
    if (!secs || secs <= 0) {
      setDurationError('Format invalide (ex. 04:15, 4m30 ou 255s).');
      return;
    }
    const formatted = formatDurationToMMSS(secs);
    setIsSavingDuration(true);
    try {
      await updateSong(song.id, { duration: formatted, durationMode: 'custom' });
      setShowDurationMenu(false);
      setDurationError(null);
      setDurationEstimated(false);
    } catch (err) {
      setDurationError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setIsSavingDuration(false);
    }
  };

  const handleClearDuration = async () => {
    if (!song) return;
    setIsSavingDuration(true);
    try {
      await updateSong(song.id, { duration: '', durationMode: 'auto' });
      setShowDurationMenu(false);
      setDurationError(null);
      setDurationEstimated(false);
    } catch (err) {
      setDurationError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setIsSavingDuration(false);
    }
  };

  return (
    <>
          {/* Song Sheet Header : Mode Ultra-Compact ou Déplié */}
          {isHeaderCollapsed ? (
            <div className="no-print border-b border-slate-200 dark:border-[#222224] pb-2 mb-2 sm:mb-3">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 py-1 px-2 sm:px-2.5 rounded-lg bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#26262E] text-xs">
                {/* Left: Bouton déplier + Titre */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={toggleHeaderCollapsed}
                    className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg sm:rounded bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282830] text-blue-600 dark:text-blue-400 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer shrink-0 flex items-center justify-center"
                    title="Agrandir l'en-tête complète"
                    aria-label="Agrandir l'en-tête"
                  >
                    <ChevronDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  </button>
                  {metaVis.title !== false && (
                    <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                      {stripParentheses(parsedData.title || song.title)}
                    </span>
                  )}
                  {hasAudioLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAudioPlayer(!showAudioPlayer);
                        setIsAudioPlayerMinimized(false);
                      }}
                      className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg sm:rounded-md text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center justify-center border ${
                        showAudioPlayer
                          ? 'bg-red-600 border-red-500 text-white shadow-xs'
                          : 'bg-red-500/15 hover:bg-red-500/25 text-red-600 dark:text-red-400 border-red-500/40 hover:border-red-400'
                      }`}
                      title={`Écouter l'enregistrement (${effectiveYoutubeUrl ? 'YouTube' : 'Audio'})`}
                      aria-label="Écouter l'enregistrement"
                    >
                      <Play className="w-3.5 h-3.5 sm:w-3 sm:h-3 fill-current" />
                    </button>
                  )}
                </div>

                {/* Right: Tonalité + Métronome + Actions */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  {metaVis.controlsBar && (
                    <>
                      <div className="relative inline-block shrink-0">
                        <button
                          ref={keyButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showKeyMenu;
                            setShowKeyMenu(next);
                            setShowCapoMenu(false);
                            setShowTempoMenu(false);
                            if (next) setKeyEditScope((canManageSetlistKeys && !isGuest) ? 'shared' : 'personal');
                          }}
                          className={`min-h-[40px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-lg sm:rounded border font-mono font-bold cursor-pointer text-xs transition-colors ${
                            hasPersonalKey
                              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500/50 text-amber-700 dark:text-amber-300'
                              : 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E36] text-blue-600 dark:text-blue-400 hover:border-blue-500/50'
                          }`}
                          title={
                            hasPersonalKey
                              ? `Tonalité personnelle : ${baseKeyDisplay} (Groupe : ${defaultBaseKeyDisplay})`
                              : 'Tonalité (cliquer pour modifier)'
                          }
                        >
                          {baseKeyDisplay}
                          {hasPersonalKey && (
                            <span className="hidden sm:inline ml-1 text-[10px] font-sans font-semibold opacity-90">
                              (Perso)
                            </span>
                          )}
                        </button>
                        {renderKeyMenuSheet()}
                      </div>

                      <div className="relative inline-block shrink-0">
                        <button
                          ref={capoButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showCapoMenu;
                            setShowCapoMenu(next);
                            setShowKeyMenu(false);
                            setShowTempoMenu(false);
                            if (next) {
                              setCapoPopoverStyle(calculatePopoverPos(capoButtonRef.current));
                            }
                          }}
                          className={`min-h-[40px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-lg sm:rounded border font-mono font-bold cursor-pointer text-xs flex items-center gap-1 transition-colors ${
                            showCapoMenu || effectiveCapo > 0
                              ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500/50 text-purple-700 dark:text-purple-300'
                              : 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E36] text-purple-600 dark:text-purple-400 hover:border-purple-500/50'
                          }`}
                          title={effectiveCapo > 0 && capoPlayedKey ? `Capodastre ${effectiveCapo} (Joué ${capoPlayedKey})` : 'Capodastre (cliquer pour modifier)'}
                          aria-label={`Capodastre ${effectiveCapo > 0 ? effectiveCapo : '0'}`}
                        >
                          <SlidersHorizontal className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                          <span>{effectiveCapo > 0 ? effectiveCapo : '0'}</span>
                        </button>
                        {renderCapoMenuSheet()}
                      </div>

                      <div className="relative inline-block shrink-0">
                        <button
                          ref={tempoButtonRef}
                          type="button"
                          onClick={() => {
                            const next = !showTempoMenu;
                            setShowTempoMenu(next);
                            setShowKeyMenu(false);
                            setShowCapoMenu(false);
                            if (!next) setIsEditingTempoPopover(false);
                          }}
                          className="min-h-[40px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-lg sm:rounded bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2E2E36] font-mono font-bold text-emerald-600 dark:text-emerald-400 hover:border-emerald-500/50 cursor-pointer text-xs flex items-center gap-1 transition-colors"
                          title="Tempo / BPM (cliquer pour modifier)"
                        >
                          <Gauge className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{effectiveTempo ?? '—'}</span>
                        </button>
                        {renderTempoMenuSheet()}
                      </div>
                    </>
                  )}

                  {metaVis.actions && (
                    <div className="flex items-center gap-1 shrink-0">
                      <MediaPlayerActionButton song={song} />
                      <button
                        type="button"
                        onClick={() => setShowShortcutsModal(true)}
                        className="hidden sm:flex p-1.5 rounded-lg border bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer items-center justify-center"
                        title="Raccourcis clavier & pédales (Touche ?)"
                        aria-label="Afficher les raccourcis clavier"
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
                        className={`w-11 h-11 sm:w-auto sm:h-auto sm:p-1.5 rounded-xl sm:rounded-lg border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shadow-xs cursor-pointer flex items-center justify-center ${
                          showSettingsDrawer
                            ? 'bg-blue-600 border-blue-500 text-white shadow-blue-500/20'
                            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title={wakeLock.isActive ? 'Options et réglages (écran maintenu actif)' : 'Ouvrir les options et réglages'}
                        aria-label="Options et réglages du chant"
                      >
                        <Settings2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="no-print border-b border-slate-200 dark:border-[#222224] pb-1.5 sm:pb-2 mb-1.5 sm:mb-2.5">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-1">
                {/* Left: Title (truncated 1 line), Language & Duration */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-nowrap gap-1.5 min-w-0">
                    {metaVis.title !== false && (
                      <h1 
                        className="font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate min-w-0"
                        style={{ fontSize: `clamp(16px, 3.6vw, ${displaySettings.typography.titleSize}px)` }}
                      >
                        {stripParentheses(parsedData.title || song.title)}
                      </h1>
                    )}

                  {/* Liste dépliante : Langue et versions (langues & artistes) à la suite du titre */}
                  {(metaVis.language || linkedVersions.length > 0) && (() => {
                    const lMeta = getLanguageMeta(song.language);

                    return (
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            id="btn-song-language"
                            onClick={() => {
                              if ((isInSetlist || isSetlistMode) && currentSetlist) {
                                setShowSetlistVersionModal(true);
                              } else {
                                setShowLanguageMenu(!showLanguageMenu);
                              }
                            }}
                            className={`inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-0 px-2.5 sm:px-1.5 py-0.5 rounded-lg sm:rounded-md border text-xs font-bold transition-all shadow-xs hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${lMeta.badgeClass}`}
                            title={`Langue : ${lMeta.name} (${lMeta.code})${linkedVersions.length > 0 ? ` • ${linkedVersions.length} version(s) liée(s)` : ''}`}
                          >
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="leading-none text-[11px] font-bold tracking-tight">{lMeta.code}</span>
                            {linkedVersions.length > 0 && (
                              <span className="leading-none text-[10px] font-mono tabular-nums opacity-90 pl-0.5 border-l border-current/30">
                                +{linkedVersions.length}
                              </span>
                            )}
                          </button>

                          {showLanguageMenu && (
                            <ResponsivePopoverSheet
                              onClose={() => setShowLanguageMenu(false)}
                              ariaLabel="Langue et versions du chant"
                              mobileTitle="Langue & Versions"
                              desktopClassName="absolute left-0 top-full mt-1.5 z-50 w-76 max-w-[calc(100vw-32px)] bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md"
                            >
                                {/* Bannière mode setlist si actif */}
                                {(isInSetlist || isSetlistMode) && currentSetlist && (
                                  <div className="mb-2.5 p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-500/30 flex items-center justify-between">
                                    <div className="min-w-0 pr-1">
                                      <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Setlist active</div>
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{currentSetlist.name}</div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowLanguageMenu(false);
                                        setShowSetlistVersionModal(true);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
                                    >
                                      Options
                                    </button>
                                  </div>
                                )}

                              {/* Section: Langue du chant actuel & Sélecteur rapide */}
                              <div className="mb-2.5 pb-2.5 border-b border-slate-300 dark:border-[#282830]">
                                <div className="flex items-center justify-between mb-1.5 px-1">
                                  <span className="text-[10px] font-bold text-slate-600 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1">
                                    <Globe className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                    <span>Langue actuelle</span>
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${lMeta.badgeClass}`}>
                                    {lMeta.name} ({lMeta.code})
                                  </span>
                                </div>

                                {canManageSongs ? (
                                  <div className="mt-1">
                                    <AppSelect
                                      id="select-quick-song-language"
                                      value={song.language || 'Français'}
                                      ariaLabel="Langue du chant"
                                      onChange={async (newLang) => {
                                        await updateSong(song.id, { language: newLang });
                                      }}
                                      options={[
                                        ...PRESET_LANGUAGES.map((lang) => ({
                                          value: lang.name,
                                          label: `${lang.name} (${lang.code})`
                                        })),
                                        ...(song.language &&
                                        !PRESET_LANGUAGES.some(
                                          p =>
                                            p.name.toLowerCase() === song.language?.toLowerCase() ||
                                            p.code.toLowerCase() === song.language?.toLowerCase()
                                        )
                                          ? [{ value: song.language, label: `${song.language} (${lMeta.code})` }]
                                          : [])
                                      ]}
                                      triggerClassName="w-full h-8 bg-white dark:bg-[#121215] border border-slate-300 dark:border-[#333] hover:border-blue-500/60 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white font-medium"
                                    />
                                  </div>
                                ) : (
                                  <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141417] border border-slate-200 dark:border-[#25252D] text-[11px] text-slate-600 dark:text-gray-400 flex items-center justify-between">
                                    <span>{lMeta.name}</span>
                                    <span className="text-[10px] text-gray-500">Lecture seule</span>
                                  </div>
                                )}
                              </div>

                              {/* En-tête versions disponibles */}
                              <div className="text-[10px] font-bold text-slate-600 dark:text-gray-400 uppercase tracking-wider px-1 pb-1 flex items-center justify-between mb-1.5">
                                <span>Versions disponibles</span>
                                {linkedVersions.length > 0 && (
                                  <span className="text-[10px] font-mono font-normal text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded border border-indigo-500/30">
                                    {linkedVersions.length}
                                  </span>
                                )}
                              </div>

                              {/* Autres versions liées disponibles */}
                              {linkedVersions.length > 0 ? (
                                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                                  {linkedVersions.map((lv) => {
                                    const lvMeta = getLanguageMeta(lv.language);
                                    const inSetlist = Boolean((isInSetlist || isSetlistMode) && currentSetlist);

                                    return (
                                      <div
                                        key={lv.id}
                                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#26262E] hover:border-slate-400 dark:hover:border-[#33333E] transition-colors"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${lvMeta.badgeClass}`}>
                                            {lvMeta.code}
                                          </span>
                                          <div className="min-w-0">
                                            <span className="truncate font-semibold text-slate-900 dark:text-white text-xs block leading-tight" title={lv.title}>
                                              {lv.title}
                                            </span>
                                            <span className="truncate text-[10px] text-slate-600 dark:text-gray-400 block leading-tight">
                                              {lv.artist || 'Auteur inconnu'} · <span className="tabular-nums">{lv.key || '—'}</span>
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => handleViewOnlyVersion(lv)}
                                            className="min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-xl sm:rounded-lg bg-blue-50 dark:bg-blue-600/20 hover:bg-blue-600 text-blue-700 dark:text-blue-300 hover:text-white text-[11px] font-semibold border border-blue-500/40 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                                            title="Consulter cette version"
                                          >
                                            Consulter
                                          </button>
                                          {inSetlist && canManageSongs && (
                                            <button
                                              type="button"
                                              onClick={() => handleReplaceCurrentSongInSetlist(lv)}
                                              className="min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-xl sm:rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-[11px] font-semibold shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                                            >
                                              Remplacer
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="py-2 px-2 text-center text-xs text-slate-600 dark:text-gray-400 bg-slate-50 dark:bg-[#141416] rounded-lg border border-slate-300 dark:border-[#26262E]">
                                  Aucune autre version disponible
                                </div>
                              )}

                              {/* Bouton pour ouvrir la gestion des versions : réservé aux personnes autorisées */}
                              {canManageSongs ? (
                                <div className="pt-2 mt-2 border-t border-slate-300 dark:border-[#282830]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowLanguageMenu(false);
                                      setShowLanguageModal(true);
                                    }}
                                    className="w-full py-1.5 px-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Gérer les versions</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="pt-2 mt-2 border-t border-slate-300 dark:border-[#282830] text-center text-[10px] text-gray-500">
                                  Mode consultation • Gestion des versions réservée aux responsables
                                </div>
                              )}
                            </ResponsivePopoverSheet>
                          )}
                      </div>


                    </div>
                  );
                })()}

                  {/* Durée : icône + valeur, cliquable pour édition/estimation rapide si autorisé */}
                  {metaVis.duration && (
                    canManageSongs && !isGuest && song ? (
                      <div className="relative inline-block shrink-0">
                        <button
                          type="button"
                          onClick={openDurationEditor}
                          aria-expanded={showDurationMenu}
                          aria-haspopup="dialog"
                          aria-label={isDefaultDuration ? 'Définir la durée du chant' : `Modifier la durée : ${effectiveDuration}`}
                          title={isDefaultDuration ? 'Cliquer pour définir ou estimer la durée' : `Durée : ${effectiveDuration} (cliquer pour modifier)`}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border shadow-xs shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 cursor-pointer ${
                            showDurationMenu
                              ? 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-500/60 text-cyan-800 dark:text-cyan-200'
                              : 'bg-slate-50 dark:bg-[#18181C] border-slate-300 dark:border-[#2A2A30] hover:border-cyan-500/50 text-slate-700 dark:text-gray-300'
                          }`}
                          style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                        >
                          <Clock className={`w-3 h-3 shrink-0 ${isDefaultDuration ? 'text-slate-400 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-400'}`} />
                          <span className={`font-bold font-mono tabular-nums text-[11px] leading-none ${isDefaultDuration ? 'text-slate-500 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-300'}`}>
                            {isDefaultDuration ? '—' : effectiveDuration}
                          </span>
                        </button>

                        {showDurationMenu && (
                          <ResponsivePopoverSheet
                            onClose={() => setShowDurationMenu(false)}
                            ariaLabel="Modifier la durée du chant"
                            mobileTitle="Durée du chant"
                            desktopClassName="absolute right-0 sm:left-0 sm:right-auto top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-3 backdrop-blur-md text-xs"
                          >
                            <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-200 dark:border-[#282830]">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                                <span>Durée du chant</span>
                              </span>
                              {!isDefaultDuration && (
                                <span className="text-[10px] font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-300 px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-500/30">
                                  {effectiveDuration}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                inputMode="text"
                                value={durationInput}
                                onChange={(e) => {
                                  setDurationInput(e.target.value);
                                  setDurationError(null);
                                  setDurationEstimated(false);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveDuration();
                                  }
                                }}
                                placeholder="MM:SS (ex. 04:15)"
                                aria-label="Durée du chant en minutes et secondes"
                                autoFocus={canAutoFocusSearch()}
                                className="flex-1 min-w-0 h-9 sm:h-8 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-2.5 text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                              />
                              <button
                                type="button"
                                onClick={handleEstimateDuration}
                                disabled={isSavingDuration}
                                title="Estimer depuis les paroles et le tempo"
                                className="h-9 sm:h-8 px-2.5 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/35 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 text-cyan-800 dark:text-cyan-200 font-semibold text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>Estimer</span>
                              </button>
                            </div>

                            {durationEstimated && !durationError && (
                              <p className="mt-1.5 text-[10px] text-cyan-700 dark:text-cyan-300">
                                Estimation depuis paroles &amp; tempo{effectiveTempo ? ` (${effectiveTempo} BPM)` : ''} — validez pour enregistrer.
                              </p>
                            )}
                            {durationError && (
                              <p role="alert" className="mt-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                                {durationError}
                              </p>
                            )}

                            <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-200 dark:border-[#282830]">
                              {!isDefaultDuration ? (
                                <button
                                  type="button"
                                  onClick={() => void handleClearDuration()}
                                  disabled={isSavingDuration}
                                  className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#141417] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-800/60 hover:text-rose-700 dark:hover:text-rose-300 text-slate-700 dark:text-gray-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>Effacer</span>
                                </button>
                              ) : (
                                <span />
                              )}
                              <button
                                type="button"
                                onClick={() => void handleSaveDuration()}
                                disabled={isSavingDuration}
                                className="h-8 px-3 rounded-lg border border-blue-500 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>{isSavingDuration ? 'Enregistrement...' : 'Enregistrer'}</span>
                              </button>
                            </div>
                          </ResponsivePopoverSheet>
                        )}
                      </div>
                    ) : (
                      <div
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border shadow-xs shrink-0 bg-slate-50 dark:bg-[#18181C] border-slate-300 dark:border-[#2A2A30] text-slate-700 dark:text-gray-300"
                        style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                        title={isDefaultDuration ? 'Durée non renseignée' : `Durée : ${effectiveDuration}`}
                      >
                        <Clock className={`w-3 h-3 shrink-0 ${isDefaultDuration ? 'text-slate-400 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-400'}`} />
                        <span className={`font-bold font-mono tabular-nums text-[11px] leading-none ${isDefaultDuration ? 'text-slate-500 dark:text-gray-500' : 'text-cyan-700 dark:text-cyan-300'}`}>
                          {isDefaultDuration ? '—' : effectiveDuration}
                        </span>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Right: Bouton Écouter, Raccourcis & Réglages */}
              {metaVis.actions && (
                <div className="flex items-center gap-1 shrink-0">
                  <MediaPlayerActionButton song={song} />
                  <button
                    type="button"
                    onClick={() => setShowShortcutsModal(true)}
                    className="hidden sm:flex p-1.5 rounded-lg border bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer items-center justify-center"
                    title="Raccourcis clavier & pédales (Touche ?)"
                    aria-label="Afficher les raccourcis clavier"
                  >
                    <Keyboard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
                    className={`w-11 h-11 sm:w-auto sm:h-auto sm:p-1.5 rounded-xl sm:rounded-lg border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shadow-xs cursor-pointer flex items-center justify-center ${
                      showSettingsDrawer
                        ? 'bg-blue-600 border-blue-500 text-white shadow-blue-500/20'
                        : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#28282C] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={wakeLock.isActive ? 'Options et réglages du chant (écran maintenu actif)' : 'Ouvrir les options et réglages du chant'}
                    aria-label="Options et réglages du chant"
                  >
                    <Settings2 className="w-4 h-4 sm:w-4 sm:h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Ligne Artiste, Album & Lead Setlist (compacte sur 1 ligne) */}
            {((metaVis.artist && song.artist) || (metaVis.album !== false && (song.album || parsedData.album)) || effectiveSongLeadName) && (
              <div className="w-full flex items-center gap-1.5 flex-nowrap overflow-hidden mb-1 text-xs">
                {metaVis.artist && song.artist && (
                  <div 
                    className="text-slate-700 dark:text-gray-300 font-medium truncate min-w-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  >
                    {song.artist}
                  </div>
                )}
                {metaVis.artist && song.artist && metaVis.album !== false && (song.album || parsedData.album) && (
                  <span className="text-slate-500 dark:text-gray-600 select-none shrink-0">·</span>
                )}
                {metaVis.album !== false && (song.album || parsedData.album) && (
                  <div
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-gray-400 truncate min-w-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                    title={`Album : ${(song.album || parsedData.album || '').trim()}`}
                  >
                    <Disc className="w-3 h-3 text-gray-500 shrink-0" />
                    <span className="truncate">{(song.album || parsedData.album || '').trim()}</span>
                  </div>
                )}
                {((metaVis.artist && song.artist) || (metaVis.album !== false && (song.album || parsedData.album))) && effectiveSongLeadName && (
                  <span className="text-slate-500 dark:text-gray-600 select-none shrink-0">·</span>
                )}
                {effectiveSongLeadName && (
                  <div
                    className="text-slate-600 dark:text-gray-400 truncate shrink-0"
                    style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  >
                    Lead : <span className="font-semibold text-slate-800 dark:text-gray-200">{effectiveSongLeadName}</span>
                  </div>
                )}
              </div>
            )}

            {/* Single Line Toolbar: Icon + Short Value Controls for Tonalité, Capo & BPM */}
            {metaVis.controlsBar && (
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:overflow-visible text-xs -mx-0.5 px-0.5">
                {hasModulations && (
                  <button
                    type="button"
                    onClick={handleResetModulations}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-0 py-0.5 inline-flex items-center justify-center px-2 rounded-xl sm:rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-medium transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer shadow-xs shrink-0"
                    title="Réinitialiser toutes les modulations (Capo / Tonalité)"
                    aria-label="Réinitialiser toutes les modulations"
                  >
                    <X className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  </button>
                )}
                {/* Tonalité : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={keyButtonRef}
                  type="button"
                  onClick={() => {
                    const next = !showKeyMenu;
                    setShowKeyMenu(next);
                    setShowCapoMenu(false);
                    setShowTempoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setKeyPopoverStyle(calculatePopoverPos(keyButtonRef.current, 325));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer whitespace-nowrap ${
                    showKeyMenu
                      ? 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-blue-500 text-slate-900 dark:text-white ring-1 ring-blue-500/40'
                      : hasPersonalKey
                        ? 'bg-amber-500/15 dark:bg-amber-500/20 border-amber-500/70 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/25'
                        : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-blue-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={
                    hasPersonalKey
                      ? `Tonalité personnelle : ${baseKeyDisplay} (${isSetlistMode ? 'Setlist' : 'Répertoire'} : ${defaultBaseKeyDisplay})`
                      : 'Cliquer pour choisir la tonalité'
                  }
                  aria-label={`Tonalité ${baseKeyDisplay}${hasPersonalKey ? `, ${isSetlistMode ? 'Setlist' : 'Répertoire'} ${defaultBaseKeyDisplay}` : ''}`}
                >
                  <Music className={`w-3.5 h-3.5 shrink-0 ${hasPersonalKey ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`} style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className={`font-bold font-mono ${hasPersonalKey ? 'text-amber-800 dark:text-amber-200' : 'text-blue-600 dark:text-blue-400'}`} style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>{baseKeyDisplay}</span>
                  {hasPersonalKey && (
                    <span className="text-[10px] font-sans font-semibold text-amber-700/90 dark:text-amber-300/90 whitespace-nowrap">
                      · {isSetlistMode ? 'Setlist' : 'Répert.'} : <span className="font-mono">{defaultBaseKeyDisplay}</span>
                    </span>
                  )}
                  <ChevronDown className={`w-3 h-3 transition-transform ${hasPersonalKey ? 'text-amber-600 dark:text-amber-400/80' : 'text-blue-600 dark:text-blue-400/80'} ${showKeyMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderKeyMenuSheet()}
              </div>

              {/* Capodastre : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={capoButtonRef}
                  id="btn-song-capo"
                  type="button"
                  onClick={() => {
                    const next = !showCapoMenu;
                    setShowCapoMenu(next);
                    setShowKeyMenu(false);
                    setShowTempoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setCapoPopoverStyle(calculatePopoverPos(capoButtonRef.current));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 cursor-pointer ${
                    showCapoMenu
                      ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 text-purple-700 dark:text-purple-300 ring-1 ring-purple-500/40'
                      : effectiveCapo > 0
                      ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500/50 text-purple-700 dark:text-purple-300'
                      : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-purple-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={effectiveCapo > 0 && capoPlayedKey ? `Capodastre ${effectiveCapo} (Joué ${capoPlayedKey})` : 'Cliquer pour afficher et régler le capodastre'}
                  aria-label={`Capodastre ${effectiveCapo > 0 ? effectiveCapo : '0'}`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className="text-purple-600 dark:text-purple-400 font-bold font-mono tabular-nums" style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>
                    {effectiveCapo > 0 ? effectiveCapo : '0'}
                  </span>
                  <ChevronDown className={`w-3 h-3 text-purple-600 dark:text-purple-400/80 transition-transform ${showCapoMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderCapoMenuSheet()}
              </div>

              {/* Tempo / BPM : Icône + valeur courte */}
              <div className="relative inline-block shrink-0">
                <button
                  ref={tempoButtonRef}
                  id="btn-song-tempo"
                  type="button"
                  onClick={() => {
                    const next = !showTempoMenu;
                    setShowTempoMenu(next);
                    setShowKeyMenu(false);
                    setShowCapoMenu(false);
                    setShowZoomMenu(false);
                    if (next) {
                      setTempoPopoverStyle(calculatePopoverPos(tempoButtonRef.current));
                    }
                  }}
                  className={`min-h-[44px] sm:min-h-[28px] py-0.5 inline-flex items-center gap-1 px-2.5 sm:px-2 rounded-xl sm:rounded-lg border font-mono shadow-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer ${
                    showTempoMenu
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                      : isMetronomePlaying
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500/60 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40 shadow-xs'
                        : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-300 dark:border-[#2C2C34] hover:border-emerald-500/40 text-slate-700 dark:text-gray-300'
                  }`}
                  style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}
                  title={effectiveTempo ? `Tempo : ${effectiveTempo} BPM — Cliquer pour régler` : 'Tempo non renseigné — Cliquer pour définir'}
                  aria-label={effectiveTempo ? `Tempo ${effectiveTempo} BPM` : 'Tempo non renseigné'}
                >
                  <Gauge className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ${isMetronomePlaying ? 'animate-pulse' : ''}`} style={{ width: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px`, height: `${Math.max(12, Math.round(displaySettings.typography.metadataSize * 0.9))}px` }} />
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono tabular-nums" style={{ fontSize: `${displaySettings.typography.metadataSize}px` }}>{effectiveTempo ?? '—'}</span>
                  {isMetronomePlaying && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block shrink-0" />
                  )}
                  <ChevronDown className={`w-3 h-3 text-emerald-600 dark:text-emerald-400/80 transition-transform ${showTempoMenu ? 'rotate-180' : ''}`} style={{ width: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px`, height: `${Math.max(11, Math.round(displaySettings.typography.metadataSize * 0.8))}px` }} />
                </button>

                {renderTempoMenuSheet()}
              </div>
            </div>
            )}

            {/* Note / Instructions Section (Lecture seule) */}
            {metaVis.notes && effectiveNotes ? (
              <div 
                className="no-print mt-2 p-2 rounded-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] flex items-start gap-2.5 transition-all text-xs"
                style={{ fontSize: `${Math.max(11, displaySettings.typography.metadataSize)}px` }}
              >
                <div className="text-slate-700 dark:text-gray-300 font-sans italic flex-1">
                  <span className="text-amber-600 dark:text-amber-400/90 font-semibold not-italic mr-1.5">Note :</span>
                  {effectiveNotes}
                </div>
              </div>
            ) : null}
          </div>
        )}
    </>
  );
};
