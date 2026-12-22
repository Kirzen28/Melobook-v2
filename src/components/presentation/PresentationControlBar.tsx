import React from 'react';
import { ExternalDisplayStatus } from '../../utils/presentationUtils';
import { AlertTriangle, CheckCircle2, ExternalLink, Keyboard, Tv, X } from 'lucide-react';

export interface PresentationControlBarProps {
  externalScreenStatus: ExternalDisplayStatus;
  handleOpenProjectionWindow: () => void;
  isClosedAlertDismissed: boolean;
  setIsClosedAlertDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  setShowShortcutsModal: React.Dispatch<React.SetStateAction<boolean>>;
}

export const PresentationControlBar: React.FC<PresentationControlBarProps> = ({
  externalScreenStatus,
  handleOpenProjectionWindow,
  isClosedAlertDismissed,
  setIsClosedAlertDismissed,
  setShowShortcutsModal,
}) => {
  return (
    <>
      {/* 1. Barre d'action de régie */}
      <div className="flex items-center justify-end gap-2 flex-wrap mb-4">
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border font-semibold text-xs whitespace-nowrap ${
            externalScreenStatus === 'connected'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/70 text-emerald-700 dark:text-emerald-300'
              : externalScreenStatus === 'disconnected'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300'
              : externalScreenStatus === 'blocked'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300'
              : 'bg-white dark:bg-[#16161D] border-slate-300 dark:border-[#2A2A35] text-slate-600 dark:text-gray-400'
          }`}
          title={
            externalScreenStatus === 'connected'
              ? 'Une fenêtre de projection externe est active'
              : externalScreenStatus === 'disconnected'
              ? 'La fenêtre de projection a été fermée'
              : externalScreenStatus === 'blocked'
              ? 'L\'ouverture automatique a été bloquée par le navigateur'
              : 'Aucune fenêtre de projection ouverte'
          }
        >
          {externalScreenStatus === 'connected' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Tv className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {externalScreenStatus === 'connected'
              ? 'Écran connecté'
              : externalScreenStatus === 'disconnected'
              ? 'Écran fermé'
              : externalScreenStatus === 'blocked'
              ? 'Pop-up bloquée'
              : 'Écran non ouvert'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowShortcutsModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#16161D] border border-slate-300 dark:border-[#2A2A35] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222B] font-semibold text-xs transition-colors cursor-pointer"
          title="Raccourcis clavier de la régie (?)"
          aria-label="Afficher les raccourcis clavier de la régie"
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Raccourcis</span>
          <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#22222A] border border-slate-300 dark:border-[#343440] text-[10px] font-mono">?</kbd>
        </button>

        <button
          type="button"
          onClick={handleOpenProjectionWindow}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-md border font-semibold text-xs shadow-sm transition-all active:scale-95 whitespace-nowrap cursor-pointer ${
            externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
              ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
              : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
          }`}
          title="Ouvrir ou mettre au premier plan la fenêtre d'affichage pour l'écran externe"
        >
          <Tv className="w-3.5 h-3.5" />
          <span>
            {externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
              ? "Rouvrir l'écran"
              : externalScreenStatus === 'connected'
              ? "Focus écran externe"
              : "Ouvrir l'écran de projection"}
          </span>
          <ExternalLink className="w-3.5 h-3.5 opacity-80" />
        </button>
      </div>

      {(externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked') && !isClosedAlertDismissed && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 flex-wrap px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700/70 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              {externalScreenStatus === 'blocked'
                ? "L'ouverture de la fenêtre de projection a été bloquée par le navigateur. Autorisez les pop-ups puis réessayez."
                : "L'écran externe a été fermé. La régie reste active — rouvrez la fenêtre pour reprendre l'affichage en salle."}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenProjectionWindow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Rouvrir l'écran</span>
            </button>
            <button
              type="button"
              onClick={() => setIsClosedAlertDismissed(true)}
              className="p-1.5 rounded-md bg-white/80 dark:bg-[#1A1A22] border border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
              title="Masquer l'alerte"
              aria-label="Masquer l'alerte d'écran fermé"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
