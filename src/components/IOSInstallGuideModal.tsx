import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { STAGE_EASE } from '../utils/motionPresets';
import { useModalEscape } from '../hooks/useModalEscape';

export const IOSInstallGuideModal: React.FC = () => {
  const { isIOSInstallGuideOpen, setIsIOSInstallGuideOpen } = useApp();

  useModalEscape(isIOSInstallGuideOpen, () => setIsIOSInstallGuideOpen(false));

  return (
    <AnimatePresence>
      {isIOSInstallGuideOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: STAGE_EASE }}
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm pt-[var(--safe-top)] px-0 sm:p-4 sm:pt-[max(1rem,var(--safe-top))] sm:pb-[max(1rem,var(--safe-bottom))]"
          onClick={() => setIsIOSInstallGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-install-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18, ease: STAGE_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#27272A] shadow-2xl p-6 pb-[max(1.5rem,var(--safe-bottom))] sm:pb-6 pl-[max(1.5rem,var(--safe-left))] pr-[max(1.5rem,var(--safe-right))] text-slate-900 dark:text-[#E0E0E0]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h2 id="ios-pwa-install-title" className="text-base font-bold leading-snug">
                    Installer Melobook sur iPhone / iPad
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                    Accès plein écran sur scène et mode hors-ligne
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsIOSInstallGuideOpen(false)}
                aria-label="Fermer les instructions d'installation"
                className="w-8 h-8 -mr-1 -mt-1 flex items-center justify-center rounded-lg text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F23] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="mt-5 space-y-3 text-sm">
              <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1B1B1F] border border-slate-200/80 dark:border-[#27272A]">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Appuyez sur Partager</span>
                    <Share className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  </p>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                    Dans la barre d'outils de Safari (en bas sur iPhone, en haut à droite sur iPad).
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1B1B1F] border border-slate-200/80 dark:border-[#27272A]">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Choisissez « Sur l'écran d'accueil »</span>
                    <PlusSquare className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  </p>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                    Faites défiler la feuille de partage puis validez avec « Ajouter ».
                  </p>
                </div>
              </li>
            </ol>

            <p className="mt-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-slate-700 dark:text-blue-200/90 leading-relaxed">
              Astuce : sur iPhone / iPad, l’app sur l’écran d’accueil dispose d’un espace séparé de Safari. Enregistrez vos identifiants dans le trousseau (Face ID / Touch ID) : la reconnexion ne sera demandée qu’une seule fois.
            </p>

            <button
              type="button"
              onClick={() => setIsIOSInstallGuideOpen(false)}
              className="mt-4 w-full min-h-[36px] rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              Compris
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
