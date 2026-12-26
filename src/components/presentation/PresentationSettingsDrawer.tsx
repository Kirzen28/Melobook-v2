import React, { useEffect } from 'react';
import {
  COUNTDOWN_THEMES,
  CountdownThemeId,
  DEFAULT_BASE_FONT_SIZE_PX,
  DEFAULT_TEXT_ANIMATION,
  MAX_BASE_FONT_SIZE_PX,
  MIN_BASE_FONT_SIZE_PX,
  PresentationTextAnimationConfig,
  areTextAnimationsEqual,
  getCountdownTheme,
  saveFontScale,
} from '../../utils/presentationUtils';
import { TextAnimationSettingsPanel } from '../TextAnimationSettingsPanel';
import {
  Clock,
  Image as ImageIcon,
  Palette,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Timer,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface PresentationSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: 'text' | 'background' | 'countdown' | 'animation';
  onChangeTab: React.Dispatch<React.SetStateAction<'text' | 'background' | 'countdown' | 'animation'>>;
  backgroundImage: string;
  backgroundOverlay: number;
  baseFontSize: number;
  fontScale: number;
  setFontScale: React.Dispatch<React.SetStateAction<number>>;
  cdInfo: { formatted: string; hasHours: boolean; isExpired: boolean; hours: number; minutes: number; seconds: number };
  countdownActive: boolean;
  countdownThemeId: CountdownThemeId;
  countdownTime: string;
  countdownTitle: string;
  textAnimation: PresentationTextAnimationConfig;
  handleAddMinutes: (mins: number) => void;
  handleAdjustBaseFontSize: (delta: number) => void;
  handleAdjustFontScale: (delta: number) => void;
  handleChangeTextAnimation: (config: PresentationTextAnimationConfig) => void;
  handleResetFontScale: () => void;
  handleResetTextAnimation: () => void;
  handleSelectCountdownTheme: (themeId: CountdownThemeId) => void;
  handleSetBaseFontSize: (px: number) => void;
  handleSetCountdownTime: (time: string) => void;
  handleSetCountdownTitle: (title: string) => void;
  handleSetFontScalePreset: (scale: number) => void;
  handleToggleCountdown: () => void;
  onOpenBackgroundModal: () => void;
}

export const PresentationSettingsDrawer: React.FC<PresentationSettingsDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  onChangeTab,
  backgroundImage,
  backgroundOverlay,
  baseFontSize,
  fontScale,
  setFontScale,
  cdInfo,
  countdownActive,
  countdownThemeId,
  countdownTime,
  countdownTitle,
  textAnimation,
  handleAddMinutes,
  handleAdjustBaseFontSize,
  handleAdjustFontScale,
  handleChangeTextAnimation,
  handleResetFontScale,
  handleResetTextAnimation,
  handleSelectCountdownTheme,
  handleSetBaseFontSize,
  handleSetCountdownTime,
  handleSetCountdownTitle,
  handleSetFontScalePreset,
  handleToggleCountdown,
  onOpenBackgroundModal,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasCustomAnimation = !areTextAnimationsEqual(textAnimation, DEFAULT_TEXT_ANIMATION);
  const hasCustomText = Math.abs(fontScale - 1.0) > 0.02 || baseFontSize !== DEFAULT_BASE_FONT_SIZE_PX;

  const tabs: Array<{
    id: 'text' | 'background' | 'countdown' | 'animation';
    label: string;
    icon: React.ReactNode;
    hasIndicator?: boolean;
    indicatorClass?: string;
  }> = [
    {
      id: 'text',
      label: 'Texte',
      icon: <Type className="w-3.5 h-3.5 shrink-0" />,
      hasIndicator: hasCustomText,
      indicatorClass: 'bg-blue-500',
    },
    {
      id: 'background',
      label: 'Fond',
      icon: <ImageIcon className="w-3.5 h-3.5 shrink-0" />,
      hasIndicator: Boolean(backgroundImage),
      indicatorClass: 'bg-purple-500',
    },
    {
      id: 'countdown',
      label: 'Décompte',
      icon: <Timer className={`w-3.5 h-3.5 shrink-0 ${countdownActive ? 'text-blue-500' : ''}`} />,
      hasIndicator: countdownActive,
      indicatorClass: 'bg-blue-500',
    },
    {
      id: 'animation',
      label: 'Animation',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
      hasIndicator: hasCustomAnimation,
      indicatorClass: 'bg-purple-500',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Réglages de projection"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Fermer les réglages"
        data-no-press="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] cursor-pointer transition-opacity animate-in fade-in duration-150"
      />

      {/* Drawer panel */}
      <aside className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#121216] border-l border-slate-200 dark:border-[#262632] shadow-2xl flex flex-col animate-in fade-in duration-150">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#22222E] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                Réglages de projection
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-gray-400 leading-tight mt-0.5 truncate">
                Texte, fond d'écran, décompte et transitions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#1C1C24] border border-slate-300 dark:border-[#2B2B38] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#262632] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            title="Fermer (Échap)"
            aria-label="Fermer le panneau de réglages"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="px-5 pt-3.5 pb-3 border-b border-slate-200 dark:border-[#22222E] shrink-0">
          <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-[#181820] p-1 rounded-xl border border-slate-200 dark:border-[#262632]">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isSelected
                      ? 'bg-white dark:bg-[#262634] text-slate-900 dark:text-white border border-slate-200/80 dark:border-[#343446] shadow-xs'
                      : 'border border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#20202B]'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                  {tab.hasIndicator && !isSelected && (
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.indicatorClass}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar text-xs text-slate-800 dark:text-gray-200">
          {/* Onglet Texte */}
          {activeTab === 'text' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#262632] bg-slate-50 dark:bg-[#17171E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Échelle du texte</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm text-blue-600 dark:text-blue-400 font-bold tabular-nums">
                      {Math.round(fontScale * 100)}%
                    </span>
                    {hasCustomText && (
                      <button
                        type="button"
                        onClick={handleResetFontScale}
                        className="h-7 px-2 rounded-lg bg-white dark:bg-[#22222C] border border-slate-300 dark:border-[#323242] text-[11px] font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#2A2A36] flex items-center gap-1 cursor-pointer transition-colors"
                        title={`Réinitialiser (100% · ${DEFAULT_BASE_FONT_SIZE_PX}px)`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-relaxed">
                  Taille uniforme appliquée aux paroles, au mode bilingue et aux versets bibliques.
                </p>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Petit', val: 0.8 },
                    { label: 'Normal', val: 1.0 },
                    { label: 'Grand', val: 1.35 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleSetFontScalePreset(preset.val)}
                      className={`h-9 text-xs font-semibold rounded-lg border transition-colors cursor-pointer text-center ${
                        Math.abs(fontScale - preset.val) < 0.06
                          ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                          : 'bg-white dark:bg-[#1E1E28] border-slate-300 dark:border-[#2E2E3E] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#252532]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAdjustFontScale(-0.1)}
                    disabled={fontScale <= 0.5}
                    className="w-9 h-9 rounded-lg bg-white dark:bg-[#20202C] hover:bg-slate-100 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer shrink-0 transition-colors"
                    title="Diminuer (-)"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>

                  <input
                    type="range"
                    min="0.5"
                    max="2.2"
                    step="0.05"
                    value={fontScale}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setFontScale(val);
                      saveFontScale(val);
                    }}
                    className="flex-1 h-2 bg-slate-200 dark:bg-[#262634] rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />

                  <button
                    type="button"
                    onClick={() => handleAdjustFontScale(0.1)}
                    disabled={fontScale >= 2.2}
                    className="w-9 h-9 rounded-lg bg-white dark:bg-[#20202C] hover:bg-slate-100 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer shrink-0 transition-colors"
                    title="Agrandir (+)"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#262632] bg-slate-50 dark:bg-[#17171E] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-700 dark:text-gray-300">
                  <span className="font-bold text-slate-900 dark:text-white">Taille de base</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                    {baseFontSize} px
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdjustBaseFontSize(-2)}
                    disabled={baseFontSize <= MIN_BASE_FONT_SIZE_PX}
                    className="w-9 h-9 rounded-lg bg-white dark:bg-[#20202C] hover:bg-slate-100 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer text-sm font-bold shrink-0 transition-colors"
                    title="Réduire la taille de base"
                  >
                    −
                  </button>
                  <div className="grid grid-cols-3 gap-1.5 flex-1">
                    {[36, DEFAULT_BASE_FONT_SIZE_PX, 56].map((px) => (
                      <button
                        key={px}
                        type="button"
                        onClick={() => handleSetBaseFontSize(px)}
                        className={`h-9 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums ${
                          baseFontSize === px
                            ? 'bg-amber-500/20 border-amber-500/60 text-amber-700 dark:text-amber-200'
                            : 'bg-white dark:bg-[#1E1E28] border-slate-300 dark:border-[#2E2E3E] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#252532]'
                        }`}
                      >
                        {px}px
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdjustBaseFontSize(2)}
                    disabled={baseFontSize >= MAX_BASE_FONT_SIZE_PX}
                    className="w-9 h-9 rounded-lg bg-white dark:bg-[#20202C] hover:bg-slate-100 dark:hover:bg-[#2A2A3A] disabled:opacity-30 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-300 dark:border-[#2D2D3E] cursor-pointer text-sm font-bold shrink-0 transition-colors"
                    title="Augmenter la taille de base"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Onglet Fond */}
          {activeTab === 'background' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#262632] bg-slate-50 dark:bg-[#17171E] p-4 space-y-3">
                <div
                  className="w-full aspect-[16/9] rounded-lg bg-black border border-slate-300 dark:border-[#2D2D3B] bg-cover bg-center relative overflow-hidden flex items-center justify-center"
                  style={backgroundImage ? { backgroundImage: `url("${backgroundImage}")` } : undefined}
                >
                  {backgroundImage && (
                    <div className="absolute inset-0 bg-black" style={{ opacity: backgroundOverlay }} />
                  )}
                  <span className="relative z-10 text-white font-bold text-sm drop-shadow">
                    Aperçu du texte sur fond
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {backgroundImage ? 'Image d\'arrière-plan active' : 'Fond noir par défaut'}
                  </span>
                  <span className="text-slate-600 dark:text-gray-400 font-mono tabular-nums shrink-0">
                    Voile {Math.round(backgroundOverlay * 100)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBackgroundModal();
                  }}
                  className="w-full h-10 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 border border-purple-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>Choisir ou modifier l'arrière-plan</span>
                </button>
              </div>
            </div>
          )}

          {/* Onglet Décompte */}
          {activeTab === 'countdown' && (
            <div className="flex flex-col gap-4">
              <div
                className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                  countdownActive
                    ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500/40'
                    : 'bg-slate-50 dark:bg-[#17171E] border-slate-200 dark:border-[#262632]'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block">
                    {countdownActive ? 'Diffusion en direct' : 'Prêt à diffuser'}
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                    <span className="font-mono font-black text-2xl text-slate-900 dark:text-white tracking-wider tabular-nums">
                      {cdInfo.formatted}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-gray-400 truncate tabular-nums">
                      {cdInfo.isExpired ? '· Événement commencé' : `· Prévu à ${countdownTime}`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleCountdown}
                  className={`h-9 px-3.5 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap ${
                    countdownActive
                      ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 text-white'
                      : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
                  }`}
                  title={countdownActive ? 'Arrêter la projection du décompte' : 'Projeter ce décompte sur le grand écran'}
                >
                  {countdownActive ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Arrêter</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Diffuser</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="countdown-time-input"
                    className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Heure de début</span>
                  </label>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-gray-500">HH:MM</span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="countdown-time-input"
                    type="time"
                    value={countdownTime}
                    onChange={(e) => handleSetCountdownTime(e.target.value)}
                    className="flex-1 h-9 bg-slate-50 dark:bg-[#18181E] border border-slate-300 dark:border-[#2B2B38] rounded-xl px-3 text-slate-900 dark:text-white font-mono text-sm tabular-nums focus:outline-none focus:border-blue-500 transition-colors"
                  />

                  <div className="flex items-center gap-1 shrink-0">
                    {[5, 10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => handleAddMinutes(mins)}
                        className="h-9 px-2 rounded-lg bg-slate-100 dark:bg-[#1C1C24] hover:bg-slate-200 dark:hover:bg-[#252530] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#2D2D3A] text-[11px] font-semibold font-mono tabular-nums transition-colors cursor-pointer"
                        title={`Régler l'heure à dans ${mins} minutes`}
                      >
                        +{mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="countdown-title-input"
                  className="text-xs font-semibold text-slate-700 dark:text-gray-300 block"
                >
                  Message affiché
                </label>
                <input
                  id="countdown-title-input"
                  type="text"
                  value={countdownTitle}
                  onChange={(e) => handleSetCountdownTitle(e.target.value)}
                  placeholder="Ex: Le culte commence dans"
                  className="w-full h-9 bg-slate-50 dark:bg-[#18181E] border border-slate-300 dark:border-[#2B2B38] rounded-xl px-3 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 transition-colors placeholder:text-slate-400 dark:placeholder:text-gray-600"
                />

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {[
                    'Le culte commence dans',
                    'Début de la célébration',
                    'Bienvenue',
                    'Début du concert',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSetCountdownTitle(preset)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-medium ${
                        countdownTitle === preset
                          ? 'bg-blue-600/15 border-blue-500/45 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'bg-slate-100 dark:bg-[#181820] border-slate-300 dark:border-[#262630] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#202028]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#22222B]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Style & lueur ({COUNTDOWN_THEMES.length})</span>
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-gray-400 font-medium">
                    {getCountdownTheme(countdownThemeId).name}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {COUNTDOWN_THEMES.map((th) => {
                    const isSelected = countdownThemeId === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => handleSelectCountdownTheme(th.id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'bg-blue-600/15 border-blue-500/70 ring-1 ring-blue-500/35 text-slate-900 dark:text-white'
                            : 'bg-slate-50 dark:bg-[#181820] border-slate-300 dark:border-[#272733] text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#20202A] hover:border-slate-400 dark:hover:border-gray-600'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                          style={{
                            backgroundColor: th.accentHex,
                            boxShadow: isSelected ? `0 0 10px ${th.accentHex}` : 'none',
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-bold block truncate leading-tight">
                            {th.name}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-gray-500 block truncate leading-tight">
                            {th.category}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Onglet Animation */}
          {activeTab === 'animation' && (
            <TextAnimationSettingsPanel
              config={textAnimation}
              onChange={handleChangeTextAnimation}
              onReset={handleResetTextAnimation}
              backgroundImage={backgroundImage}
              backgroundOverlay={backgroundOverlay}
            />
          )}
        </div>
      </aside>
    </div>
  );
};
