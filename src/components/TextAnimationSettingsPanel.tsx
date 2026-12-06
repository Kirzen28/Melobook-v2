import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { RotateCcw, Sparkles } from 'lucide-react';
import {
  DEFAULT_TEXT_ANIMATION,
  PresentationTextAnimationConfig,
  TextAnimationEasing,
  TextAnimationEffect,
  TextAnimationGranularity,
  TextAnimationTriggerMode,
  areTextAnimationsEqual
} from '../utils/presentationUtils';
import { AnimatedProjectionSlide, AnimatedTextLines } from './AnimatedProjectionText';

interface TextAnimationSettingsPanelProps {
  config: PresentationTextAnimationConfig;
  onChange: (next: PresentationTextAnimationConfig) => void;
  onReset: () => void;
  backgroundImage?: string;
  backgroundOverlay?: number;
}

const TRIGGER_MODE_OPTIONS: { id: TextAnimationTriggerMode; label: string }[] = [
  { id: 'everySlide', label: 'Chaque diapo' },
  { id: 'textBoundaryOnly', label: 'Entrée / sortie texte' }
];

const GRANULARITY_OPTIONS: { id: TextAnimationGranularity; label: string }[] = [
  { id: 'letter', label: 'Lettre' },
  { id: 'word', label: 'Mot' },
  { id: 'line', label: 'Ligne' },
  { id: 'block', label: 'Bloc' }
];

const EFFECT_OPTIONS: { id: TextAnimationEffect; label: string }[] = [
  { id: 'none', label: 'Aucune' },
  { id: 'fade', label: 'Fondu' },
  { id: 'slideUp', label: 'Glissement ↑' },
  { id: 'slideDown', label: 'Glissement ↓' },
  { id: 'blur', label: 'Révélation floue' },
  { id: 'zoom', label: 'Zoom doux' },
  { id: 'rise', label: 'Élévation' }
];

const EASING_OPTIONS: { id: TextAnimationEasing; label: string }[] = [
  { id: 'smooth', label: 'Douce' },
  { id: 'balanced', label: 'Équilibrée' },
  { id: 'snappy', label: 'Dynamique' }
];

const SAMPLE_SLIDES = {
  song: [
    ['Grâce infinie, quel doux son', 'Qui sauva un pécheur'],
    ['J’étais perdu, Il m’a trouvé', 'Aveugle, et je vois']
  ],
  bible: [
    ['Car Dieu a tant aimé le monde qu’Il a donné son Fils unique.'],
    ['Afin que quiconque croit en Lui ait la vie éternelle.']
  ]
};

export const TextAnimationSettingsPanel: React.FC<TextAnimationSettingsPanelProps> = ({
  config,
  onChange,
  onReset,
  backgroundImage,
  backgroundOverlay = 0.65
}) => {
  const [sampleType, setSampleType] = useState<'song' | 'bible'>('song');
  const [previewCycle, setPreviewCycle] = useState<number>(0);
  const [boundarySlideIdx, setBoundarySlideIdx] = useState<number>(0);
  const [previewSessionSeq, setPreviewSessionSeq] = useState<number>(0);
  const [isPreviewHidden, setIsPreviewHidden] = useState<boolean>(false);
  const boundaryTimerRef = useRef<number | null>(null);

  const isModified = !areTextAnimationsEqual(config, DEFAULT_TEXT_ANIMATION);
  const isBlockMode = config.granularity === 'block';
  const isBoundaryOnly = config.triggerMode === 'textBoundaryOnly';

  const clearBoundaryTimer = useCallback(() => {
    if (boundaryTimerRef.current !== null) {
      window.clearTimeout(boundaryTimerRef.current);
      boundaryTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearBoundaryTimer(), [clearBoundaryTimer]);

  const triggerPreviewReplay = useCallback(() => {
    clearBoundaryTimer();
    if (isBoundaryOnly) {
      setIsPreviewHidden(true);
      const waitMs = (config.exitEffect === 'none' ? 40 : config.exitDurationMs) + 180;
      boundaryTimerRef.current = window.setTimeout(() => {
        setPreviewSessionSeq((s) => s + 1);
        setIsPreviewHidden(false);
        boundaryTimerRef.current = null;
      }, waitMs);
    } else {
      setIsPreviewHidden(false);
      setPreviewCycle((c) => c + 1);
    }
  }, [clearBoundaryTimer, isBoundaryOnly, config.exitEffect, config.exitDurationMs]);

  // Replay preview automatically after edits settle so both exit and enter can be observed
  useEffect(() => {
    const timer = window.setTimeout(() => {
      triggerPreviewReplay();
    }, 160);
    return () => window.clearTimeout(timer);
  }, [
    config.triggerMode,
    config.granularity,
    config.enterEffect,
    config.exitEffect,
    config.enterDurationMs,
    config.exitDurationMs,
    config.staggerMs,
    config.easing,
    triggerPreviewReplay
  ]);

  const activeSlideIndex = isBoundaryOnly ? boundarySlideIdx % 2 : previewCycle % 2;
  const sampleLines = SAMPLE_SLIDES[sampleType][activeSlideIndex];

  const updateField = <K extends keyof PresentationTextAnimationConfig>(
    key: K,
    value: PresentationTextAnimationConfig[K]
  ) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* En-tête + Réinitialiser */}
      <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-gray-200">
        <span className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Micro-animations du texte</span>
        </span>
        {isModified && (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-[#22222C] cursor-pointer transition-colors"
            title="Rétablir les animations par défaut"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Réinitialiser</span>
          </button>
        )}
      </div>

      {/* Déclenchement (Chaque diapo vs Entrée / sortie du texte uniquement) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block">
          Déclenchement
        </span>
        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 dark:bg-[#1C1C26] p-1 rounded-xl">
          {TRIGGER_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateField('triggerMode', opt.id)}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                config.triggerMode === opt.id
                  ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] leading-snug text-slate-500 dark:text-gray-400">
          {isBoundaryOnly
            ? 'Anime uniquement à l’apparition et au masquage (Fond seul, Noir) ; aucune animation entre les diapos.'
            : 'Anime l’entrée et la sortie à chaque changement de diapo ou de verset.'}
        </p>
      </div>

      {/* Mini-scène d'aperçu en direct */}
      <div className="rounded-xl border border-slate-300 dark:border-[#282836] bg-black relative overflow-hidden">
        {backgroundImage && (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center pointer-events-none"
              style={{ backgroundImage: `url("${backgroundImage}")` }}
            />
            <div
              className="absolute inset-0 bg-black pointer-events-none"
              style={{ opacity: backgroundOverlay }}
            />
          </>
        )}

        <div className="relative z-10 flex items-center justify-between gap-1.5 px-2.5 pt-2">
          <div className="inline-flex items-center gap-0.5 bg-black/55 border border-white/15 rounded-lg p-0.5 backdrop-blur-xs">
            <button
              type="button"
              onClick={() => {
                setSampleType('song');
                if (!isBoundaryOnly) setPreviewCycle((c) => c + 1);
              }}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                sampleType === 'song' ? 'bg-white/20 text-white' : 'text-gray-300 hover:text-white'
              }`}
            >
              Chant
            </button>
            <button
              type="button"
              onClick={() => {
                setSampleType('bible');
                if (!isBoundaryOnly) setPreviewCycle((c) => c + 1);
              }}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                sampleType === 'bible' ? 'bg-white/20 text-white' : 'text-gray-300 hover:text-white'
              }`}
            >
              Verset
            </button>
          </div>

          <div className="flex items-center gap-1">
            {isBoundaryOnly && (
              <button
                type="button"
                onClick={() => setBoundarySlideIdx((i) => (i + 1) % 2)}
                className="inline-flex items-center px-2 py-0.5 rounded-lg bg-black/55 hover:bg-black/75 border border-white/15 text-[10px] font-semibold text-white/90 hover:text-white backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap"
                title="Changer de diapo sans animation"
              >
                Diapo {activeSlideIndex + 1}/2
              </button>
            )}
            <button
              type="button"
              onClick={triggerPreviewReplay}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/55 hover:bg-black/75 border border-white/15 text-[10px] font-semibold text-white/90 hover:text-white backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap"
              title={isBoundaryOnly ? 'Simuler sortie (masquage) puis entrée' : 'Rejouer la transition sortie → entrée'}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Rejouer</span>
            </button>
          </div>
        </div>

        <div
          onClick={() => {
            if (isBoundaryOnly) {
              setBoundarySlideIdx((i) => (i + 1) % 2);
            } else {
              triggerPreviewReplay();
            }
          }}
          className="relative z-10 h-20 px-3 pb-2 flex items-center justify-center text-center overflow-hidden cursor-pointer"
        >
          <AnimatePresence mode="wait">
            {!isPreviewHidden && (
              <AnimatedProjectionSlide
                key={isBoundaryOnly ? `preview-session-${previewSessionSeq}` : `${sampleType}-${previewCycle}`}
                contentKey={`${sampleType}-${activeSlideIndex}`}
                animation={config}
                className="w-full flex flex-col items-center justify-center gap-0.5"
              >
                <AnimatedTextLines
                  lines={sampleLines}
                  animation={config}
                  lineClassName="text-xs font-bold text-white leading-snug drop-shadow"
                />
              </AnimatedProjectionSlide>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Découpage (Par lettre / mot / ligne / bloc) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block">
          Découpage du texte
        </span>
        <div className="grid grid-cols-4 gap-1 bg-slate-200/70 dark:bg-[#1C1C26] p-1 rounded-xl">
          {GRANULARITY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateField('granularity', opt.id)}
              className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center ${
                config.granularity === opt.id
                  ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Entrée & Sortie indépendantes */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 rounded-xl bg-white dark:bg-[#181822] border border-slate-200 dark:border-[#262634] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Entrée</span>
            <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-gray-400">
              {config.enterEffect === 'none' ? '0 ms' : `${config.enterDurationMs} ms`}
            </span>
          </div>

          <select
            value={config.enterEffect}
            onChange={(e) => updateField('enterEffect', e.target.value as TextAnimationEffect)}
            aria-label="Animation d'entrée"
            className="w-full bg-slate-50 dark:bg-[#121218] border border-slate-300 dark:border-[#2B2B3A] rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {EFFECT_OPTIONS.map((ef) => (
              <option key={ef.id} value={ef.id}>
                {ef.label}
              </option>
            ))}
          </select>

          <input
            type="range"
            min="80"
            max="900"
            step="20"
            disabled={config.enterEffect === 'none'}
            value={config.enterDurationMs}
            onChange={(e) => updateField('enterDurationMs', parseInt(e.target.value, 10))}
            aria-label="Durée d'entrée en millisecondes"
            className="w-full h-1.5 bg-[#EDF1F5] dark:bg-[#252533] rounded-lg appearance-none cursor-pointer accent-emerald-500 disabled:opacity-35"
          />
        </div>

        <div className="p-2.5 rounded-xl bg-white dark:bg-[#181822] border border-slate-200 dark:border-[#262634] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">Sortie</span>
            <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-gray-400">
              {config.exitEffect === 'none' ? '0 ms' : `${config.exitDurationMs} ms`}
            </span>
          </div>

          <select
            value={config.exitEffect}
            onChange={(e) => updateField('exitEffect', e.target.value as TextAnimationEffect)}
            aria-label="Animation de sortie"
            className="w-full bg-slate-50 dark:bg-[#121218] border border-slate-300 dark:border-[#2B2B3A] rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {EFFECT_OPTIONS.map((ef) => (
              <option key={ef.id} value={ef.id}>
                {ef.label}
              </option>
            ))}
          </select>

          <input
            type="range"
            min="60"
            max="700"
            step="20"
            disabled={config.exitEffect === 'none'}
            value={config.exitDurationMs}
            onChange={(e) => updateField('exitDurationMs', parseInt(e.target.value, 10))}
            aria-label="Durée de sortie en millisecondes"
            className="w-full h-1.5 bg-[#EDF1F5] dark:bg-[#252533] rounded-lg appearance-none cursor-pointer accent-amber-500 disabled:opacity-35"
          />
        </div>
      </div>

      {/* Décalage progressif (stagger) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-gray-400">
            Décalage entre {config.granularity === 'letter' ? 'lettres' : config.granularity === 'word' ? 'mots' : config.granularity === 'line' ? 'lignes' : 'unités'}
          </span>
          <span className="font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {isBlockMode ? 'Inactif (Bloc)' : `${config.staggerMs} ms`}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="120"
          step="2"
          disabled={isBlockMode}
          value={config.staggerMs}
          onChange={(e) => updateField('staggerMs', parseInt(e.target.value, 10))}
          aria-label="Décalage progressif en millisecondes"
          className="w-full h-1.5 bg-[#EDF1F5] dark:bg-[#252533] rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-35"
        />
      </div>

      {/* Courbe / Fluidité */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block">
          Fluidité du mouvement
        </span>
        <div className="grid grid-cols-3 gap-1 bg-slate-200/70 dark:bg-[#1C1C26] p-1 rounded-xl">
          {EASING_OPTIONS.map((ease) => (
            <button
              key={ease.id}
              type="button"
              onClick={() => updateField('easing', ease.id)}
              className={`py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center ${
                config.easing === ease.id
                  ? 'bg-white dark:bg-[#282836] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {ease.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
