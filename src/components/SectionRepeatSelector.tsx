import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Repeat, X } from 'lucide-react';
import {
  clampSectionRepeat,
  MAX_SECTION_REPEAT,
  MIN_SECTION_REPEAT,
} from '../utils/sectionRepeatUtils';

interface SectionRepeatSelectorProps {
  repeat: number;
  catalogRepeat?: number;
  canEdit: boolean;
  onChange: (newRepeat: number) => void | Promise<void>;
  sectionTitle?: string;
  headerSize?: number;
  popoverPlacement?: 'bottom' | 'top';
}

export const SectionRepeatSelector: React.FC<SectionRepeatSelectorProps> = ({
  repeat,
  catalogRepeat = 1,
  canEdit,
  onChange,
  sectionTitle,
  headerSize = 12,
  popoverPlacement = 'bottom',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const safeRepeat = clampSectionRepeat(repeat);
  const safeCatalog = clampSectionRepeat(catalogRepeat);
  const isRepeated = safeRepeat > 1;

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!canEdit) {
    if (!isRepeated) return null;
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-bold font-mono tabular-nums select-none print:bg-neutral-100 print:border-neutral-400 print:text-neutral-900 print:text-[9.5pt]"
        style={{ fontSize: `${Math.max(10, Math.round(headerSize * 0.9))}px` }}
        title={
          popoverPlacement === 'top'
            ? `Fin de section · Répété ${safeRepeat} fois`
            : `Répété ${safeRepeat} fois`
        }
      >
        <Repeat
          style={{
            width: `${Math.max(11, Math.round(headerSize * 0.9))}px`,
            height: `${Math.max(11, Math.round(headerSize * 0.9))}px`,
          }}
          className="text-emerald-600 dark:text-emerald-400 shrink-0 print:text-neutral-800"
        />
        <span>×{safeRepeat}</span>
      </span>
    );
  }

  const handleSelect = (nextValue: number, closeAfter = false) => {
    const clamped = clampSectionRepeat(nextValue);
    void onChange(clamped);
    if (closeAfter) setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      {isRepeated ? (
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-lg sm:rounded border font-bold font-mono tabular-nums select-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 print:bg-neutral-100 print:border-neutral-400 print:text-neutral-900 print:text-[9.5pt] ${
            isOpen
              ? 'bg-emerald-100 dark:bg-emerald-900/50 border-emerald-500 text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500/40'
              : 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
          }`}
          style={{ fontSize: `${Math.max(10, Math.round(headerSize * 0.9))}px` }}
          title={
            popoverPlacement === 'top'
              ? `Fin de section · Répété ${safeRepeat} fois (cliquer pour modifier)`
              : `Répété ${safeRepeat} fois (cliquer pour modifier)`
          }
        >
          <Repeat
            style={{
              width: `${Math.max(11, Math.round(headerSize * 0.9))}px`,
              height: `${Math.max(11, Math.round(headerSize * 0.9))}px`,
            }}
            className="text-emerald-600 dark:text-emerald-400 shrink-0 print:text-neutral-800"
          />
          <span>×{safeRepeat}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={`no-print inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-1 sm:py-0.5 rounded-lg sm:rounded border text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
            isOpen
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/50'
              : 'bg-white dark:bg-[#18181C] hover:bg-slate-100 dark:hover:bg-[#202026] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border-slate-300 dark:border-[#2E2E38] hover:border-emerald-500/40'
          }`}
          title={
            sectionTitle
              ? `Ajouter une répétition sur ${sectionTitle}`
              : 'Régler la répétition de la section'
          }
          aria-label={
            sectionTitle
              ? `Répétition pour ${sectionTitle}`
              : 'Répétition de section'
          }
        >
          <Repeat className="w-3 h-3 shrink-0" />
          <span className="text-[10px]">Rép.</span>
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label={sectionTitle ? `Répétition · ${sectionTitle}` : 'Répétition de section'}
          className={`no-print absolute left-0 ${popoverPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} z-50 w-64 sm:w-56 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border text-xs`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-[#26262E]">
            <span className="font-semibold text-slate-800 dark:text-gray-200 text-[11px] truncate">
              {sectionTitle ? `Répétition · ${sectionTitle}` : 'Répétition'}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-11 h-11 sm:w-6 sm:h-6 rounded-xl sm:rounded-md bg-white dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#2A2A32] border border-slate-300 dark:border-[#32323A] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer shrink-0"
              title="Fermer"
              aria-label="Fermer"
            >
              <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 mb-2">
            {[1, 2, 3, 4].map((preset) => {
              const active = safeRepeat === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelect(preset, true)}
                  className={`min-h-[44px] sm:min-h-0 py-1.5 rounded-xl sm:rounded-lg font-mono tabular-nums font-bold text-xs border active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : 'bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222A] text-slate-700 dark:text-gray-300 border-slate-300 dark:border-[#2E2E36]'
                  }`}
                >
                  ×{preset}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-[#26262E]">
            <span className="text-[11px] text-slate-600 dark:text-gray-400">
              {safeCatalog !== safeRepeat ? `Chant : ×${safeCatalog}` : 'Personnalisé'}
            </span>
            <div className="inline-flex items-center gap-0.5 rounded-xl sm:rounded-lg bg-white dark:bg-[#0E0E12] border border-slate-300 dark:border-[#2E2E36] p-0.5">
              <button
                type="button"
                disabled={safeRepeat <= MIN_SECTION_REPEAT}
                onClick={() => handleSelect(safeRepeat - 1)}
                className="w-11 h-11 sm:w-7 sm:h-7 rounded-lg sm:rounded border border-slate-200 dark:border-[#26262E] bg-slate-50 dark:bg-[#16161A] flex items-center justify-center text-slate-700 dark:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#22222A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-colors"
                aria-label="Diminuer la répétition"
              >
                <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <span
                className={`w-8 text-center font-mono tabular-nums text-xs font-bold ${
                  isRepeated
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-gray-400'
                }`}
              >
                ×{safeRepeat}
              </span>
              <button
                type="button"
                disabled={safeRepeat >= MAX_SECTION_REPEAT}
                onClick={() => handleSelect(safeRepeat + 1)}
                className="w-11 h-11 sm:w-7 sm:h-7 rounded-lg sm:rounded border border-slate-200 dark:border-[#26262E] bg-slate-50 dark:bg-[#16161A] flex items-center justify-center text-slate-700 dark:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#22222A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-colors"
                aria-label="Augmenter la répétition"
              >
                <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
