import React, { useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { MODAL_BACKDROP_MOTION, SHEET_PANEL_MOTION } from '../utils/motionPresets';
import { useModalEscape } from '../hooks/useModalEscape';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  isConfirming?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  variant = 'danger',
  isConfirming = false,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();

  useModalEscape(isOpen, onCancel, isConfirming);

  const isDanger = variant === 'danger';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={MODAL_BACKDROP_MOTION.initial}
          animate={MODAL_BACKDROP_MOTION.animate}
          exit={MODAL_BACKDROP_MOTION.exit}
          transition={MODAL_BACKDROP_MOTION.transition}
          onClick={() => {
            if (!isConfirming) onCancel();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
          className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <motion.div
            initial={SHEET_PANEL_MOTION.initial}
            animate={SHEET_PANEL_MOTION.animate}
            exit={SHEET_PANEL_MOTION.exit}
            transition={SHEET_PANEL_MOTION.transition}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#27272A] shadow-2xl p-5 sm:p-6 text-slate-900 dark:text-[#E0E0E0]"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-[#32323A] mx-auto mb-4 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isDanger
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {title}
                  </h2>
                  <p id={descId} className="text-xs sm:text-sm text-slate-600 dark:text-gray-400 mt-1 leading-relaxed">
                    {message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isConfirming}
                onClick={onCancel}
                aria-label="Fermer la fenêtre de confirmation"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F23] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isConfirming}
                onClick={onCancel}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F1F26] dark:hover:bg-[#2A2A34] text-slate-800 dark:text-gray-200 border border-slate-200 dark:border-[#2F2F38] font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={isConfirming}
                onClick={() => void onConfirm()}
                className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer whitespace-nowrap shadow-sm ${
                  isDanger
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {isConfirming && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>{confirmLabel}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
