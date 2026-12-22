import React from 'react';
import { StrumStep } from '../../utils/chordUtils';

export const PRESET_VOCAL_ROLES = [
  'Unisson', 
  'Lead', 
  '2e voix', 
  '3e voix', 
  'Soprano', 
  'Alto', 
  'Ténor', 
  'Basse', 
  'Chœur', 
  'Tous', 
  'Harmonie', 
  'Duo', 
  'Femmes', 
  'Hommes', 
  'A cappella'
];

const MAJOR_KEYS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
const MINOR_KEYS = ['Cm', 'C#m', 'Dbm', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gbm', 'Gm', 'G#m', 'Abm', 'Am', 'A#m', 'Bbm', 'Bm'];

export function renderStrumGlyph(step: StrumStep, stepIdx: number): React.ReactNode {
    const isLightStroke = step.raw === 'd' || step.raw === 'u';
    const isAccented = step.type === 'down_accent' || step.type === 'up_accent';

    if (step.type === 'down' || step.type === 'down_accent') {
      return (
        <span
          key={stepIdx}
          className={`inline-flex flex-col items-center justify-center leading-none ${
            isAccented
              ? 'text-amber-700 dark:text-amber-300 print:text-black'
              : isLightStroke
                ? 'text-sky-700 dark:text-sky-300/70 print:text-neutral-600'
                : 'text-sky-700 dark:text-sky-300 print:text-black'
          }`}
          title={isAccented ? 'Coup vers le bas accentué (↓)' : 'Coup vers le bas (↓)'}
          aria-label="Bas"
        >
          {isAccented && (
            <span className="text-[8px] font-black leading-none -mb-0.5 select-none">&gt;</span>
          )}
          <svg
            viewBox="0 0 16 20"
            className={`${isLightStroke ? 'w-3 h-4' : 'w-3.5 h-[18px]'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth={isAccented ? 2.4 : isLightStroke ? 1.65 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="8" y1="2.5" x2="8" y2="16.5" />
            <polyline points="4,12.5 8,17 12,12.5" />
          </svg>
        </span>
      );
    }

    if (step.type === 'up' || step.type === 'up_accent') {
      return (
        <span
          key={stepIdx}
          className={`inline-flex flex-col items-center justify-center leading-none ${
            isAccented
              ? 'text-amber-700 dark:text-amber-300 print:text-black'
              : isLightStroke
                ? 'text-emerald-700 dark:text-emerald-300/70 print:text-neutral-600'
                : 'text-emerald-700 dark:text-emerald-300 print:text-black'
          }`}
          title={isAccented ? 'Coup vers le haut accentué (↑)' : 'Coup vers le haut (↑)'}
          aria-label="Haut"
        >
          {isAccented && (
            <span className="text-[8px] font-black leading-none -mb-0.5 select-none">&gt;</span>
          )}
          <svg
            viewBox="0 0 16 20"
            className={`${isLightStroke ? 'w-3 h-4' : 'w-3.5 h-[18px]'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth={isAccented ? 2.4 : isLightStroke ? 1.65 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="8" y1="17.5" x2="8" y2="3.5" />
            <polyline points="4,7.5 8,3 12,7.5" />
          </svg>
        </span>
      );
    }

    if (step.type === 'mute') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-rose-600 dark:text-rose-400 font-bold text-xs px-0.5 print:text-black"
          title="Étouffé / Mute (✕)"
          aria-label="Étouffé"
        >
          ✕
        </span>
      );
    }

    if (step.type === 'hold') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono text-xs px-0.5 print:text-neutral-600"
          title="Tenue / Prolongation (—)"
          aria-label="Tenue"
        >
          —
        </span>
      );
    }

    if (step.type === 'dot') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-gray-500 text-xs px-0.5 print:text-neutral-500"
          title="Temps (•)"
          aria-label="Temps"
        >
          •
        </span>
      );
    }

    if (step.type === 'slash') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono font-bold text-xs px-0.5 print:text-neutral-600"
          title="Marque rythmique (/)"
        >
          /
        </span>
      );
    }

    if (step.type === 'repeat_measure') {
      return (
        <span
          key={stepIdx}
          className="inline-flex items-center justify-center text-amber-700 dark:text-amber-300/90 font-mono font-bold text-xs px-1 print:text-black"
          title="Répéter la mesure précédente (%)"
        >
          ·/·
        </span>
      );
    }

    return (
      <span
        key={stepIdx}
        className="inline-flex items-center justify-center text-slate-600 dark:text-gray-400 font-mono text-xs px-0.5 print:text-neutral-600"
        title="Silence"
      >
        𝄽
      </span>
    );
}
