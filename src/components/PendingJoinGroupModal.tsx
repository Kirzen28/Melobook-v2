import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AccessPermission } from '../types';
import { ACCESS_DEFINITIONS, JOINABLE_ACCESSES, normalizeJoinableAccessList } from '../utils/accessUtils';
import { KeyRound, Music, Monitor, Check, RefreshCw, X, AlertCircle, Shield } from 'lucide-react';
import { useModalEscape } from '../hooks/useModalEscape';

export const PendingJoinGroupModal: React.FC = () => {
  const { pendingJoinGroup, dismissPendingJoinGroup, joinGroup } = useApp();
  const [selectedAccesses, setSelectedAccesses] = useState<AccessPermission[]>(['membre']);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useModalEscape(Boolean(pendingJoinGroup), dismissPendingJoinGroup, loading);

  if (!pendingJoinGroup) return null;

  const toggleJoinAccess = (acc: AccessPermission) => {
    setErrorMsg('');
    setSelectedAccesses(prev => {
      if (prev.includes(acc)) {
        const next = prev.filter(a => a !== acc);
        return next;
      }
      return normalizeJoinableAccessList([...prev, acc]);
    });
  };

  const handleConfirm = async () => {
    if (selectedAccesses.length === 0) {
      setErrorMsg('Veuillez choisir au moins un accès (Membre ou Régie).');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const ok = await joinGroup(pendingJoinGroup.inviteCode, selectedAccesses);
      if (!ok) {
        setErrorMsg("Impossible de rejoindre ce groupe. Vérifiez vos droits ou réessayez.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la jonction du groupe.');
    } finally {
      setLoading(false);
    }
  };

  const targetLabel = pendingJoinGroup.setlistId
    ? 'cette setlist partagée'
    : pendingJoinGroup.songId
      ? 'ce chant partagé'
      : 'ce groupe';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pending-join-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={dismissPendingJoinGroup}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#121216] border border-slate-200 dark:border-[#262634] rounded-2xl p-6 shadow-2xl space-y-5 text-slate-900 dark:text-[#E0E0E0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 id="pending-join-title" className="text-base font-bold text-slate-900 dark:text-white">
                Rejoindre « {pendingJoinGroup.name} »
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                Code : <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">{pendingJoinGroup.inviteCode}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissPendingJoinGroup}
            disabled={loading}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E1E28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-700 dark:text-gray-300 leading-relaxed">
          Pour accéder à {targetLabel}, rejoignez le groupe en choisissant votre accès.
        </p>

        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-slate-900 dark:text-white">
            Votre accès dans ce groupe
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {JOINABLE_ACCESSES.map(acc => {
              const isSelected = selectedAccesses.includes(acc);
              const meta = ACCESS_DEFINITIONS[acc];
              const isMembre = acc === 'membre';
              return (
                <button
                  key={acc}
                  type="button"
                  onClick={() => toggleJoinAccess(acc)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? isMembre
                        ? 'bg-emerald-600/15 border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/30'
                        : 'bg-cyan-600/15 border-cyan-500 text-slate-900 dark:text-white ring-1 ring-cyan-500/30'
                      : 'bg-slate-50 dark:bg-[#16161C] border-slate-300 dark:border-[#262630] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      {isMembre ? (
                        <Music className={`w-3.5 h-3.5 ${isSelected ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500'}`} />
                      ) : (
                        <Monitor className={`w-3.5 h-3.5 ${isSelected ? 'text-cyan-700 dark:text-cyan-400' : 'text-gray-500'}`} />
                      )}
                      <span>{meta.label}</span>
                    </span>
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                        isSelected
                          ? isMembre
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-cyan-600 border-cyan-500 text-white'
                          : 'border-slate-400 dark:border-[#3A3A48]'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="text-[10px] leading-snug text-slate-600 dark:text-gray-400">
                    {isMembre ? 'Chants, setlists, planning & scène' : 'Projections grand écran'}
                  </p>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5">
            <Shield className="w-3 h-3 shrink-0 text-blue-500" />
            <span>L’accès Admin est attribué uniquement par un administrateur du groupe.</span>
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={dismissPendingJoinGroup}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A22] hover:bg-slate-200 dark:hover:bg-[#242430] text-xs font-medium text-slate-700 dark:text-gray-300 cursor-pointer transition-colors"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || selectedAccesses.length === 0}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>Rejoindre et ouvrir</span>
          </button>
        </div>
      </div>
    </div>
  );
};
