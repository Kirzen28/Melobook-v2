import React, { useMemo } from 'react';
import { X } from 'lucide-react';

export function parseKey(keyStr: string): { root: string; accidental: '' | '#' | 'b'; isMinor: boolean } {
  const raw = (keyStr || 'C').trim();
  const match = raw.match(/^([A-Ga-g])([#♯b♭]?)(m|min|maj|M)?/i);
  const root = match ? match[1].toUpperCase() : 'C';
  let accidental: '' | '#' | 'b' = '';
  if (match) {
    if (match[2] === '#' || match[2] === '♯') accidental = '#';
    else if (match[2] === 'b' || match[2] === '♭') accidental = 'b';
  }
  const isMinor = match ? (Boolean(match[3]) && match[3].toLowerCase().startsWith('m') && match[3] !== 'M') : false;
  return { root, accidental, isMinor };
}

export interface KeySelectorKeypadProps {
  currentKey: string;
  onKeyChange: (newKey: string) => void;
  onClose?: () => void;
  modeLock?: 'both' | 'major' | 'minor';
  title?: string;
  className?: string;
}

export const KeySelectorKeypad: React.FC<KeySelectorKeypadProps> = ({
  currentKey,
  onKeyChange,
  onClose,
  modeLock = 'both',
  title = 'Tonalité :',
  className = ''
}) => {
  const parsed = useMemo(() => {
    const p = parseKey(currentKey);
    if (modeLock === 'major') p.isMinor = false;
    if (modeLock === 'minor') p.isMinor = true;
    // Interdire dièse (#) sur E et B
    if ((p.root === 'E' || p.root === 'B') && p.accidental === '#') {
      p.accidental = '';
    }
    // Interdire bémol (b) sur F et C
    if ((p.root === 'F' || p.root === 'C') && p.accidental === 'b') {
      p.accidental = '';
    }
    return p;
  }, [currentKey, modeLock]);

  const isSharpDisabled = parsed.root === 'E' || parsed.root === 'B';
  const isFlatDisabled = parsed.root === 'F' || parsed.root === 'C';

  const buildAndEmitKey = (newRoot: string, newAccidental: '' | '#' | 'b', newIsMinor: boolean) => {
    const effectiveMinor = modeLock === 'major' ? false : modeLock === 'minor' ? true : newIsMinor;
    let safeAccidental = newAccidental;
    if ((newRoot === 'E' || newRoot === 'B') && safeAccidental === '#') {
      safeAccidental = '';
    }
    if ((newRoot === 'F' || newRoot === 'C') && safeAccidental === 'b') {
      safeAccidental = '';
    }
    const newKey = `${newRoot}${safeAccidental}${effectiveMinor ? 'm' : ''}`;
    onKeyChange(newKey);
  };

  const handleSelectRoot = (note: string) => {
    let safeAccidental = parsed.accidental;
    if ((note === 'E' || note === 'B') && safeAccidental === '#') safeAccidental = '';
    if ((note === 'F' || note === 'C') && safeAccidental === 'b') safeAccidental = '';
    buildAndEmitKey(note, safeAccidental, parsed.isMinor);
  };

  const handleToggleAccidental = (acc: '#' | 'b') => {
    if (acc === '#' && isSharpDisabled) return;
    if (acc === 'b' && isFlatDisabled) return;
    const nextAcc = parsed.accidental === acc ? '' : acc;
    buildAndEmitKey(parsed.root, nextAcc, parsed.isMinor);
  };

  const handleSelectMode = (minor: boolean) => {
    if (modeLock !== 'both') return;
    buildAndEmitKey(parsed.root, parsed.accidental, minor);
  };

  const displayKey = `${parsed.root}${parsed.accidental}${parsed.isMinor ? 'm' : ''}`;

  return (
    <div className={`w-[295px] sm:w-[325px] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2E] rounded-xl p-2.5 shadow-2xl ${className}`}>
      {/* Header avec état actuel et bouton fermer */}
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-300 truncate">
            {title} <strong className="text-blue-700 dark:text-blue-400 font-mono text-xs">{displayKey}</strong>
          </span>
          <span className="text-[10px] text-slate-600 dark:text-gray-400 shrink-0">
            ({parsed.isMinor ? 'Mineur' : 'Majeur'})
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-11 h-11 sm:w-7 sm:h-7 rounded-xl sm:rounded-lg bg-white dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#2A2A32] border border-slate-300 dark:border-[#32323A] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        )}
      </div>

      {/* Ligne 1 : Fondamentales C D E F G A B */}
      <div className="grid grid-cols-7 gap-1">
        {['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((note) => {
          const isSelected = parsed.root === note;
          return (
            <button
              key={note}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectRoot(note)}
              className={`h-11 sm:h-9 rounded-xl sm:rounded-lg text-xs sm:text-sm font-bold border transition-all flex items-center justify-center cursor-pointer select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                isSelected
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44]'
              }`}
            >
              {note}
            </button>
          );
        })}
      </div>

      {/* Ligne 2 : Altérations (♭, ♯) et éventuellement Modes (Majeur, Mineur) */}
      {modeLock === 'both' ? (
        <div className="flex items-center gap-1 sm:gap-1.5 pt-1.5">
          {/* Groupe Dièses / Bémols */}
          <div className="grid grid-cols-2 gap-1 flex-1">
            <button
              type="button"
              disabled={isFlatDisabled}
              aria-pressed={parsed.accidental === 'b'}
              onClick={() => handleToggleAccidental('b')}
              className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-base font-bold border transition-all flex items-center justify-center select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                isFlatDisabled
                  ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-[#18181A] text-slate-400 dark:text-gray-600 border-slate-200 dark:border-[#26262E]'
                  : parsed.accidental === 'b'
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm cursor-pointer'
                  : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44] cursor-pointer'
              }`}
              title={isFlatDisabled ? "Bémol (♭) non disponible pour Fa (F) et Do (C)" : "Bémol (♭)"}
            >
              ♭
            </button>

            <button
              type="button"
              disabled={isSharpDisabled}
              aria-pressed={parsed.accidental === '#'}
              onClick={() => handleToggleAccidental('#')}
              className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-base font-bold border transition-all flex items-center justify-center select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                isSharpDisabled
                  ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-[#18181A] text-slate-400 dark:text-gray-600 border-slate-200 dark:border-[#26262E]'
                  : parsed.accidental === '#'
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm cursor-pointer'
                  : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44] cursor-pointer'
              }`}
              title={isSharpDisabled ? "Dièse (♯) non disponible pour Mi (E) et Si (B)" : "Dièse (♯)"}
            >
              ♯
            </button>
          </div>

          {/* Petit séparateur vertical discret */}
          <div className="w-[1.5px] h-7 bg-slate-300 dark:bg-[#333338] mx-0.5 shrink-0 rounded-full" />

          {/* Groupe Majeur / Mineur */}
          <div className="grid grid-cols-2 gap-1 flex-[1.4]">
            <button
              type="button"
              aria-pressed={!parsed.isMinor}
              onClick={() => handleSelectMode(false)}
              className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-xs font-semibold border transition-all flex items-center justify-center cursor-pointer select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                !parsed.isMinor
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44]'
              }`}
            >
              Majeur
            </button>

            <button
              type="button"
              aria-pressed={parsed.isMinor}
              onClick={() => handleSelectMode(true)}
              className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-xs font-semibold border transition-all flex items-center justify-center cursor-pointer select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                parsed.isMinor
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44]'
              }`}
            >
              Mineur
            </button>
          </div>
        </div>
      ) : (
        /* Mode verrouillé (Majeur ou Mineur) : uniquement les altérations ♭ et ♯ */
        <div className="grid grid-cols-2 gap-1.5 pt-1.5">
          <button
            type="button"
            disabled={isFlatDisabled}
            aria-pressed={parsed.accidental === 'b'}
            onClick={() => handleToggleAccidental('b')}
            className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-base font-bold border transition-all flex items-center justify-center select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              isFlatDisabled
                ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-[#18181A] text-slate-400 dark:text-gray-600 border-slate-200 dark:border-[#26262E]'
                : parsed.accidental === 'b'
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm cursor-pointer'
                : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44] cursor-pointer'
            }`}
            title={isFlatDisabled ? "Bémol (♭) non disponible pour Fa (F) et Do (C)" : "Bémol (♭)"}
          >
            ♭
          </button>

          <button
            type="button"
            disabled={isSharpDisabled}
            aria-pressed={parsed.accidental === '#'}
            onClick={() => handleToggleAccidental('#')}
            className={`h-11 sm:h-8 rounded-xl sm:rounded-lg text-base font-bold border transition-all flex items-center justify-center select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              isSharpDisabled
                ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-[#18181A] text-slate-400 dark:text-gray-600 border-slate-200 dark:border-[#26262E]'
                : parsed.accidental === '#'
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm cursor-pointer'
                : 'bg-white dark:bg-[#252528] hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-800 dark:text-gray-100 border-slate-300 dark:border-[#3A3A44] cursor-pointer'
            }`}
            title={isSharpDisabled ? "Dièse (♯) non disponible pour Mi (E) et Si (B)" : "Dièse (♯)"}
          >
            ♯
          </button>
        </div>
      )}
    </div>
  );
};
