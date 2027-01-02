import React, { useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import { MODAL_BACKDROP_MOTION, SHEET_PANEL_MOTION } from '../utils/motionPresets';
import { useModalEscape } from '../hooks/useModalEscape';
import { AppButton } from './AppButton';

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

              <AppButton
                variant="ghost"
                size="icon"
                disabled={isConfirming}
                onClick={onCancel}
                aria-label="Fermer la fenêtre de confirmation"
                className="-mr-1 -mt-1 shrink-0"
              >
                <X className="w-4 h-4" />
              </AppButton>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <AppButton
                variant="secondary"
                size="sm"
                disabled={isConfirming}
                onClick={onCancel}
                className="w-full sm:w-auto min-h-[36px]"
              >
                {cancelLabel}
              </AppButton>
              <AppButton
                variant={isDanger ? 'danger' : 'warning'}
                size="sm"
                loading={isConfirming}
                onClick={() => void onConfirm()}
                className="w-full sm:w-auto min-h-[36px]"
              >
                <span>{confirmLabel}</span>
              </AppButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
