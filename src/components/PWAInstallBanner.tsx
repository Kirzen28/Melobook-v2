import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, MoreVertical, PlusSquare, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  isPwaBannerPermanentlyDismissed,
  setPwaBannerPermanentlyDismissed,
} from '../utils/notificationUtils';
import { STAGE_EASE } from '../utils/motionPresets';

export const PWAInstallBanner: React.FC = () => {
  const {
    isPWAInstalled,
    isInstallable,
    isIOS,
    promptInstall,
    setIsIOSInstallGuideOpen,
  } = useApp();

  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [permanentlyDismissed, setPermanentlyDismissed] = useState<boolean>(() =>
    isPwaBannerPermanentlyDismissed()
  );
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  if (isPWAInstalled || sessionDismissed || permanentlyDismissed) {
    return null;
  }

  const handleInstallClick = () => {
    if (isInstallable) {
      promptInstall();
      setSessionDismissed(true);
      return;
    }
    if (isIOS) {
      setIsIOSInstallGuideOpen(true);
      return;
    }
    setShowAndroidGuide(true);
  };

  const handleNeverShow = () => {
    setPwaBannerPermanentlyDismissed();
    setPermanentlyDismissed(true);
  };

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2, ease: STAGE_EASE }}
          role="region"
          aria-label="Installer l'application Melobook"
          className="fixed bottom-[max(0.75rem,var(--safe-bottom))] left-[max(0.75rem,var(--safe-left))] right-[max(0.75rem,var(--safe-right))] sm:left-auto sm:right-4 sm:bottom-4 sm:w-[400px] z-[65] bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#2A2A32] rounded-2xl shadow-2xl p-3.5 text-slate-900 dark:text-[#E0E0E0]"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold leading-snug text-slate-900 dark:text-white">
                  Télécharger Melobook sur votre écran d’accueil
                </h3>
                <button
                  type="button"
                  onClick={handleNeverShow}
                  aria-label="Ne plus afficher la proposition d'installation"
                  title="Ne plus afficher"
                  className="w-8 h-8 -mr-1 -mt-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C20] hover:bg-slate-200 dark:hover:bg-[#2A2A30] border border-slate-300 dark:border-[#333] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5 leading-relaxed">
                {isIOS
                  ? 'Installez l’application sur iPhone / iPad pour un accès plein écran et hors-ligne.'
                  : 'Accès direct sur smartphone (Android & iOS), mode plein écran et hors-ligne.'}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Installer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSessionDismissed(true)}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C20] hover:bg-slate-200 dark:hover:bg-[#27272C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Plus tard
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Guide manuel pour navigateurs Android/bureau sans invite beforeinstallprompt immédiate */}
      <AnimatePresence>
        {showAndroidGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: STAGE_EASE }}
            onClick={() => setShowAndroidGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-manual-install-title"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.18, ease: STAGE_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#27272A] shadow-2xl p-6 pb-[max(1.5rem,var(--safe-bottom))] text-slate-900 dark:text-[#E0E0E0]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <h2 id="pwa-manual-install-title" className="text-base font-bold leading-snug">
                      Installer Melobook depuis ce navigateur
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                      Suivez ces deux étapes sur votre appareil
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAndroidGuide(false)}
                  aria-label="Fermer le guide d'installation"
                  className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C20] hover:bg-slate-200 dark:hover:bg-[#2A2A30] border border-slate-300 dark:border-[#333] flex items-center justify-center text-slate-600 dark:text-gray-300 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="mt-5 space-y-3 text-sm">
                <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1B1B1F] border border-slate-200 dark:border-[#27272A]">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Ouvrez le menu du navigateur</span>
                      <MoreVertical className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    </p>
                    <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                      Chrome, Edge, Samsung Internet ou Firefox (icône en haut ou en bas à droite).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1B1B1F] border border-slate-200 dark:border-[#27272A]">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Appuyez sur « Installer l’application »</span>
                      <PlusSquare className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    </p>
                    <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                      Ou « Ajouter à l’écran d’accueil » selon la version du navigateur.
                    </p>
                  </div>
                </li>
              </ol>

              <p className="mt-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-slate-700 dark:text-blue-200/90 leading-relaxed">
                Astuce : enregistrez vos identifiants dans le gestionnaire de mots de passe du navigateur pour rester connecté en un geste si l’app demande une première validation.
              </p>

              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                className="mt-4 w-full min-h-[36px] rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                Compris
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
