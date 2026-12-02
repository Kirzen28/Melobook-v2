import React, { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { RoadmapFeature } from '../types';
import {
  DEFAULT_ROADMAP_FEATURES,
  ROADMAP_FEATURE_NAME_MAX,
  sanitizeRoadmapFeatureName
} from '../utils/roadmapUtils';
import {
  createRoadmapFeature,
  deleteRoadmapFeature,
  seedDefaultRoadmapFeatures,
  updateRoadmapFeature
} from '../services/roadmapService';
import { useApp } from '../context/AppContext';

interface RoadmapFeaturesModalProps {
  isOpen: boolean;
  onClose: () => void;
  features: ReadonlyArray<Pick<RoadmapFeature, 'id' | 'name' | 'order'>>;
  authorUid: string;
  onAfterSeed?: () => void;
}

export const RoadmapFeaturesModal: React.FC<RoadmapFeaturesModalProps> = ({
  isOpen,
  onClose,
  features,
  authorUid,
  onAfterSeed
}) => {
  const { showNotification } = useApp();

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingAction, setPendingAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setNewName('');
    setEditingId(null);
    setEditName('');
    setConfirmDeleteId(null);
    setConfirmReset(false);
    setErrorMsg('');
    setPendingAction(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingAction) {
        if (editingId) {
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, pendingAction, editingId, onClose]);

  if (!isOpen) return null;

  const isDuplicateName = (candidate: string, excludeId?: string) => {
    const normalized = candidate.trim().toLowerCase();
    return features.some(
      (f) => f.id !== excludeId && f.name.trim().toLowerCase() === normalized
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!authorUid || pendingAction) return;

    let clean = '';
    try {
      clean = sanitizeRoadmapFeatureName(newName);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Nom invalide.');
      return;
    }

    if (isDuplicateName(clean)) {
      setErrorMsg('Cette fonctionnalité existe déjà.');
      return;
    }

    const nextOrder =
      features.length > 0 ? Math.max(...features.map((f) => f.order)) + 1 : 0;

    setPendingAction(true);
    try {
      await createRoadmapFeature({
        name: clean,
        order: nextOrder,
        authorId: authorUid
      });
      setNewName('');
      showNotification('Fonctionnalité ajoutée', 'success');
    } catch {
      setErrorMsg("Impossible d'ajouter cette fonctionnalité.");
    } finally {
      setPendingAction(false);
    }
  };

  const handleSaveEdit = async (featureId: string) => {
    setErrorMsg('');
    if (pendingAction) return;

    let clean = '';
    try {
      clean = sanitizeRoadmapFeatureName(editName);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Nom invalide.');
      return;
    }

    if (isDuplicateName(clean, featureId)) {
      setErrorMsg('Une fonctionnalité porte déjà ce nom.');
      return;
    }

    setPendingAction(true);
    try {
      await updateRoadmapFeature(featureId, { name: clean });
      setEditingId(null);
      setEditName('');
      showNotification('Fonctionnalité mise à jour', 'success');
    } catch {
      setErrorMsg('Impossible de renommer cette fonctionnalité.');
    } finally {
      setPendingAction(false);
    }
  };

  const handleDelete = async (featureId: string) => {
    setErrorMsg('');
    if (pendingAction) return;

    setPendingAction(true);
    try {
      await deleteRoadmapFeature(featureId);
      setConfirmDeleteId(null);
      if (editingId === featureId) {
        setEditingId(null);
      }
      showNotification('Fonctionnalité supprimée', 'info');
    } catch {
      setErrorMsg('Impossible de supprimer cette fonctionnalité.');
    } finally {
      setPendingAction(false);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!authorUid || pendingAction) return;
    setErrorMsg('');
    setPendingAction(true);
    try {
      await seedDefaultRoadmapFeatures(authorUid);
      setConfirmReset(false);
      onAfterSeed?.();
      showNotification(
        `${DEFAULT_ROADMAP_FEATURES.length} fonctionnalités par défaut restaurées`,
        'success'
      );
    } catch {
      setErrorMsg('Impossible de restaurer les fonctionnalités par défaut.');
    } finally {
      setPendingAction(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={() => !pendingAction && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roadmap-features-modal-title"
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
          <div>
            <h2
              id="roadmap-features-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Gérer les fonctionnalités
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
              Liste proposée dans le formulaire et les filtres de la Roadmap.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pendingAction}
            className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              maxLength={ROADMAP_FEATURE_NAME_MAX}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nouvelle fonctionnalité (ex : Audio & Métronome)"
              aria-label="Nom de la nouvelle fonctionnalité"
              className="flex-1 px-3 py-2 rounded-xl bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-200 dark:border-[#222224] text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40"
            />
            <button
              type="submit"
              disabled={!newName.trim() || pendingAction}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              {pendingAction ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Ajouter</span>
            </button>
          </form>

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-500/30 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {features.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-[#242429] rounded-xl p-6 text-center space-y-2">
              <p className="text-xs text-slate-600 dark:text-gray-400">
                Aucune fonctionnalité configurée pour le moment.
              </p>
              <button
                type="button"
                disabled={pendingAction}
                onClick={handleRestoreDefaults}
                className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262A] border border-slate-300 dark:border-[#2C2C32] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Charger la liste par défaut</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#202026] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden bg-[#F8FAFC] dark:bg-[#141417]">
              {features.map((feat) => {
                const isEditing = editingId === feat.id;
                const isConfirmingDelete = confirmDeleteId === feat.id;

                return (
                  <div
                    key={feat.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          type="text"
                          value={editName}
                          maxLength={ROADMAP_FEATURE_NAME_MAX}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveEdit(feat.id);
                            }
                          }}
                          autoFocus
                          aria-label={`Renommer ${feat.name}`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A0A0B] border border-blue-500 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={pendingAction || !editName.trim()}
                          onClick={() => void handleSaveEdit(feat.id)}
                          className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white cursor-pointer"
                          title="Enregistrer"
                          aria-label="Enregistrer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={pendingAction}
                          onClick={() => {
                            setEditingId(null);
                            setEditName('');
                            setErrorMsg('');
                          }}
                          className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title="Annuler"
                          aria-label="Annuler"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-xs font-medium text-slate-800 dark:text-gray-200 truncate min-w-0 flex-1">
                          {feat.name}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          {isConfirmingDelete ? (
                            <>
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => void handleDelete(feat.id)}
                                className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Supprimer
                              </button>
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-600 dark:text-gray-300 text-[11px] cursor-pointer"
                              >
                                Annuler
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => {
                                  setEditingId(feat.id);
                                  setEditName(feat.name);
                                  setConfirmDeleteId(null);
                                  setErrorMsg('');
                                }}
                                className="p-1.5 rounded-lg text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1F1F26] transition-colors cursor-pointer"
                                title="Renommer"
                                aria-label={`Renommer ${feat.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => {
                                  setConfirmDeleteId(feat.id);
                                  setEditingId(null);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 dark:text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                title="Supprimer"
                                aria-label={`Supprimer ${feat.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
          {features.length > 0 ? (
            confirmReset ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600 dark:text-gray-400">Restaurer les valeurs par défaut ?</span>
                <button
                  type="button"
                  disabled={pendingAction}
                  onClick={handleRestoreDefaults}
                  className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  disabled={pendingAction}
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded-md text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => setConfirmReset(true)}
                className="text-xs text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurer par défaut</span>
              </button>
            )
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            disabled={pendingAction}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#262629] border border-slate-300 dark:border-[#2C2C32] transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
