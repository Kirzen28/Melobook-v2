import React from 'react';
import { Gauge, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useModalEscape } from '../hooks/useModalEscape';

export const LinkedBpmConflictModal: React.FC = () => {
  const {
    pendingLinkedBpmConflict,
    resolveLinkedBpmConflict,
    cancelLinkedBpmConflict,
  } = useApp();

  const [isSaving, setIsSaving] = React.useState(false);

  useModalEscape(Boolean(pendingLinkedBpmConflict), cancelLinkedBpmConflict, isSaving);

  if (!pendingLinkedBpmConflict) return null;

  const handleChoose = async (bpm: number) => {
    setIsSaving(true);
    try {
      await resolveLinkedBpmConflict(bpm);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="linked-bpm-conflict-title"
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isSaving) cancelLinkedBpmConflict();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2E2E36] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-100"
      >
        <div className="p-4 border-b border-slate-200 dark:border-[#24242A] bg-slate-100/80 dark:bg-[#18181C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Gauge className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="linked-bpm-conflict-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                Choisir le BPM commun
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug">
                Ces chants liés ont des BPM différents. Choisissez lequel conserver pour tous.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={cancelLinkedBpmConflict}
            aria-label="Fermer"
            className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A32] border border-slate-300 dark:border-[#30303A] text-slate-600 dark:text-gray-300 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 flex flex-col gap-2 max-h-[60vh] overflow-y-auto" role="listbox" aria-label="BPM disponibles">
          {pendingLinkedBpmConflict.options.map((opt) => (
            <button
              key={opt.bpm}
              type="button"
              role="option"
              aria-selected={false}
              disabled={isSaving}
              onClick={() => handleChoose(opt.bpm)}
              className="w-full text-left p-3 rounded-xl bg-white dark:bg-[#1A1A20] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-slate-300 dark:border-[#30303A] hover:border-emerald-500/60 transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer flex items-center gap-3 disabled:opacity-60"
            >
              <div className="shrink-0 min-w-[4.75rem] px-2.5 py-2 rounded-lg bg-emerald-500/12 border border-emerald-500/40 text-center">
                <div className="font-mono tabular-nums font-bold text-base text-emerald-700 dark:text-emerald-300 leading-none">
                  {opt.bpm}
                </div>
                <div className="text-[9px] font-semibold uppercase tracking-wide text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                  BPM
                </div>
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                {opt.songs.map((s) => (
                  <div key={s.id} className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {s.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-gray-400">
                      {s.artist && <span className="truncate">{s.artist}</span>}
                      {s.language && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#EDF1F5] dark:bg-[#24242C] border border-slate-300/80 dark:border-[#343440] text-[9px] font-semibold text-slate-700 dark:text-gray-300">
                          {s.language}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </button>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-[#24242A] bg-slate-100/60 dark:bg-[#17171B] flex justify-end">
          <button
            type="button"
            disabled={isSaving}
            onClick={cancelLinkedBpmConflict}
            className="px-3.5 py-2 rounded-xl bg-[#EDF1F5] dark:bg-[#202026] hover:bg-slate-200 dark:hover:bg-[#2A2A32] border border-slate-300 dark:border-[#30303A] text-slate-700 dark:text-gray-200 text-xs font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-60"
          >
            Annuler la liaison
          </button>
        </div>
      </div>
    </div>
  );
};
