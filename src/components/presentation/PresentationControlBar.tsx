import React from 'react';
import { ExternalDisplayStatus } from '../../utils/presentationUtils';
import {
  AlertTriangle,
  CheckCircle2,
  Eraser,
  ExternalLink,
  EyeOff,
  Keyboard,
  Monitor,
  QrCode,
  Radio,
  Sliders,
  Snowflake,
  Tv,
  X,
} from 'lucide-react';

export interface PresentationControlBarProps {
  externalScreenStatus: ExternalDisplayStatus;
  handleOpenProjectionWindow: () => void;
  onOpenPairing: () => void;
  isClosedAlertDismissed: boolean;
  setIsClosedAlertDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  setShowShortcutsModal: React.Dispatch<React.SetStateAction<boolean>>;
  isBlackout: boolean;
  isTextHidden: boolean;
  isFrozen: boolean;
  countdownActive: boolean;
  isMediaLive: boolean;
  isBibleLive: boolean;
  toggleBlackout: () => void;
  toggleTextHidden: () => void;
  toggleFreeze: () => void;
  isSettingsOpen: boolean;
  hasCustomSettings: boolean;
  onToggleSettings: () => void;
  isMobileMonitorOpen: boolean;
  onToggleMobileMonitor: () => void;
}

export const PresentationControlBar: React.FC<PresentationControlBarProps> = ({
  externalScreenStatus,
  handleOpenProjectionWindow,
  onOpenPairing,
  isClosedAlertDismissed,
  setIsClosedAlertDismissed,
  setShowShortcutsModal,
  isBlackout,
  isTextHidden,
  isFrozen,
  countdownActive,
  isMediaLive,
  isBibleLive,
  toggleBlackout,
  toggleTextHidden,
  toggleFreeze,
  isSettingsOpen,
  hasCustomSettings,
  onToggleSettings,
  isMobileMonitorOpen,
  onToggleMobileMonitor,
}) => {
  const outputLabel = isFrozen
    ? 'Figé en salle'
    : isBlackout
    ? 'Écran noir'
    : isTextHidden
    ? 'Fond seul'
    : countdownActive
    ? 'Décompte'
    : isMediaLive
    ? 'Média en direct'
    : isBibleLive
    ? 'Bible en direct'
    : 'En direct';

  const outputToneClass = isFrozen
    ? 'text-cyan-700 dark:text-cyan-300'
    : isBlackout
    ? 'text-amber-700 dark:text-amber-300'
    : isTextHidden
    ? 'text-cyan-700 dark:text-cyan-300'
    : isMediaLive
    ? 'text-purple-700 dark:text-purple-300'
    : isBibleLive
    ? 'text-amber-700 dark:text-amber-300'
    : 'text-emerald-700 dark:text-emerald-300';

  const screenToneClass =
    externalScreenStatus === 'connected'
      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300'
      : externalScreenStatus === 'disconnected'
      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-300'
      : externalScreenStatus === 'blocked'
      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
      : 'bg-white dark:bg-[#16161D] border-slate-300 dark:border-[#2A2A35] text-slate-700 dark:text-gray-300';

  return (
    <>
      <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222228] rounded-2xl p-3 sm:px-4 sm:py-3 shadow-sm flex flex-col gap-3 mb-4">
        {/* Row 1: Output connection status (quiet, non-button readout) left + Primary external screen action right */}
        <div className="flex items-center justify-between gap-3 flex-wrap pb-2.5 border-b border-slate-200/80 dark:border-[#202028]">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap min-w-0 ${
              externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
                ? 'px-2.5 py-1.5 rounded-lg border ' + screenToneClass
                : externalScreenStatus === 'connected'
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-slate-600 dark:text-gray-300'
            }`}
            title={
              externalScreenStatus === 'connected'
                ? 'Une fenêtre de projection externe est active'
                : externalScreenStatus === 'disconnected'
                ? 'La fenêtre de projection a été fermée'
                : externalScreenStatus === 'blocked'
                ? "L'ouverture automatique a été bloquée par le navigateur"
                : 'Aucune fenêtre de projection ouverte'
            }
          >
            {externalScreenStatus === 'connected' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <Tv className="w-4 h-4 shrink-0 text-slate-400 dark:text-gray-500" />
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
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className={`inline-flex items-center gap-1 font-bold ${outputToneClass}`}>
              {externalScreenStatus === 'connected' && !isBlackout && !isFrozen && (
                <Radio className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{outputLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPairing}
              className="h-9 px-3 rounded-xl border border-slate-300 dark:border-[#2A2A35] bg-white dark:bg-[#16161D] hover:bg-slate-100 dark:hover:bg-[#1F1F29] text-slate-700 dark:text-gray-200 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              title="Afficher le QR code et le lien sécurisé pour un autre appareil"
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>QR / Lien</span>
            </button>

            <button
              type="button"
              onClick={handleOpenProjectionWindow}
              className={`h-9 px-3.5 rounded-xl border font-semibold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
                externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
                  ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white focus-visible:ring-rose-500'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white focus-visible:ring-blue-500'
              }`}
              title="Ouvrir ou mettre au premier plan la fenêtre d'affichage pour l'écran externe"
            >
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span>
                {externalScreenStatus === 'disconnected' || externalScreenStatus === 'blocked'
                  ? "Rouvrir l'écran"
                  : externalScreenStatus === 'connected'
                  ? 'Focus écran'
                  : "Ouvrir l'écran"}
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
            </button>
          </div>
        </div>

        {/* Row 2: Live emergency controls tray (left) clearly separated from settings & help tools (right) */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div
            role="group"
            aria-label="Contrôles d'urgence en direct"
            className="flex items-center gap-1 bg-slate-100/90 dark:bg-[#17171F] p-1 border border-slate-200 dark:border-[#282834] rounded-xl flex-wrap"
          >
            <button
              type="button"
              onClick={toggleBlackout}
              aria-pressed={isBlackout}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isBlackout
                  ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 text-white shadow-xs'
                  : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
              }`}
              title="Masquer l'écran externe en noir (Touche B)"
            >
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span>Noir</span>
              <kbd
                className={`px-1 py-0.5 rounded border text-[10px] font-mono leading-none ${
                  isBlackout
                    ? 'bg-black/20 border-white/30 text-white'
                    : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                }`}
              >
                B
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTextHidden}
              aria-pressed={isTextHidden}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isTextHidden
                  ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500 text-white shadow-xs'
                  : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
              }`}
              title="Fond seul : masquer paroles et versets (Touche C)"
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span>Fond seul</span>
              <kbd
                className={`px-1 py-0.5 rounded border text-[10px] font-mono leading-none ${
                  isTextHidden
                    ? 'bg-black/20 border-white/30 text-white'
                    : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                }`}
              >
                C
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleFreeze}
              aria-pressed={isFrozen}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isFrozen
                  ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500 text-white shadow-xs'
                  : 'bg-white/90 dark:bg-[#20202A] border-slate-200 dark:border-[#323240] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#282834] hover:border-slate-300 dark:hover:border-[#3C3C4A]'
              }`}
              title="Figer l'écran salle pour préparer la suite sans coupure (Touche G)"
            >
              <Snowflake className="w-3.5 h-3.5 shrink-0" />
              <span>{isFrozen ? 'Figé' : 'Figer'}</span>
              <kbd
                className={`px-1 py-0.5 rounded border text-[10px] font-mono leading-none ${
                  isFrozen
                    ? 'bg-black/20 border-white/30 text-white'
                    : 'bg-white dark:bg-[#22222B] border-slate-300 dark:border-[#343442] text-slate-500 dark:text-gray-400'
                }`}
              >
                G
              </kbd>
            </button>
          </div>

          {/* Quieter configuration & help tools */}
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            <button
              type="button"
              onClick={onToggleMobileMonitor}
              aria-expanded={isMobileMonitorOpen}
              className={`lg:hidden h-9 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isMobileMonitorOpen
                  ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                  : 'bg-white dark:bg-[#17171F] border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222D]'
              }`}
              title="Afficher le moniteur en direct"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>Moniteur</span>
            </button>

            <button
              type="button"
              onClick={onToggleSettings}
              aria-expanded={isSettingsOpen}
              className={`h-9 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isSettingsOpen
                  ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                  : countdownActive
                  ? 'bg-blue-600/10 hover:bg-blue-600/20 border-blue-500/40 text-blue-700 dark:text-blue-300'
                  : 'bg-white dark:bg-[#17171F] border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222D]'
              }`}
              title="Ouvrir les réglages (Texte, Fond, Décompte, Animation)"
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Réglages</span>
              {!isSettingsOpen && hasCustomSettings && (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    countdownActive ? 'bg-blue-500' : 'bg-purple-500'
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowShortcutsModal(true)}
              className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#17171F] border border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22222D] font-medium text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              title="Raccourcis clavier de la régie (?)"
              aria-label="Afficher les raccourcis clavier de la régie"
            >
              <Keyboard className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Raccourcis</span>
              <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#22222B] border border-slate-300 dark:border-[#343442] text-[10px] font-mono leading-none text-slate-500 dark:text-gray-400">
                ?
              </kbd>
            </button>
          </div>
        </div>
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
              className="h-8 flex items-center gap-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Rouvrir l'écran</span>
            </button>
            <button
              type="button"
              onClick={() => setIsClosedAlertDismissed(true)}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/80 dark:bg-[#1A1A22] border border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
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
