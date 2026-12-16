import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Keyboard, X } from 'lucide-react';
import {
  STAGE_SHORTCUTS,
  PRESENTATION_SHORTCUTS,
  ShortcutDefinition,
} from '../utils/keyboardShortcuts';
import { STAGE_EASE } from '../utils/motionPresets';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'stage' | 'presentation';
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  mode,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const items: ShortcutDefinition[] =
    mode === 'stage' ? STAGE_SHORTCUTS : PRESENTATION_SHORTCUTS;
  const title =
    mode === 'stage' ? 'Raccourcis Mode Scène & Pédales' : 'Raccourcis Régie & Projection';
  const subtitle =
    mode === 'stage'
      ? 'Compatible clavier d’ordinateur et pédales Bluetooth Page-Turner.'
      : 'Contrôle direct de la projection sans quitter la console.';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: STAGE_EASE }}
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="keyboard-shortcuts-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.17, ease: STAGE_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#27272A] shadow-2xl p-5 sm:p-6 text-slate-900 dark:text-[#E0E0E0] max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#242429]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                  <Keyboard className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h2 id="keyboard-shortcuts-modal-title" className="text-base font-bold leading-snug">
                    {title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                    {subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'aide-mémoire des raccourcis"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F23] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-[#222228]">
              {items.map((item) => (
                <div
                  key={item.label}
                  className="py-2.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-gray-400">
                      {item.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-2 py-1 rounded-md bg-slate-100 dark:bg-[#1E1E24] border border-slate-300 dark:border-[#32323C] text-[11px] font-mono font-semibold text-slate-800 dark:text-gray-200 tabular-nums whitespace-nowrap"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F1F26] dark:hover:bg-[#2A2A34] text-slate-800 dark:text-gray-200 font-semibold text-sm transition-colors cursor-pointer"
            >
              Fermer (Échap)
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
