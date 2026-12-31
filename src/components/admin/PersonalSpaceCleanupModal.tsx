import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Loader2,
  RefreshCw,
  Square,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { collection, getCountFromServer } from 'firebase/firestore';
import { db } from '../../firebase';
import { Group } from '../../types';
import {
  PersonalSpaceAuditCounts,
  PersonalSpaceAuditItem,
  getDefaultSelectedSpaceIds,
  isLegacyPersonalDescription,
  isPersonalSpaceEmpty,
  orderDeletionIds
} from '../../utils/personalSpaceCleanup';
import { useEscapeKey } from '../../utils/useEscapeKey';

interface PersonalSpaceCleanupModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetGroups: Group[];
  allGroups: Group[];
  currentGroupId?: string | null;
  switchGroup: (groupId: string) => void;
  deleteGroup: (
    groupId: string,
    options?: { deleteAssociatedData?: boolean; silent?: boolean }
  ) => Promise<boolean>;
  onCompleted?: (summary: { deleted: number; skipped: number; failed: number }) => void;
}

const countSubcollection = async (groupId: string, subcol: string): Promise<number> => {
  const snap = await getCountFromServer(collection(db, 'groups', groupId, subcol));
  return snap.data().count;
};

const auditSingleGroup = async (group: Group): Promise<PersonalSpaceAuditItem> => {
  try {
    const [
      songCount,
      setlistCount,
      historyCount,
      planningTeams,
      planningLocations,
      planningAvailabilities,
      planningAssignments,
      availabilityRequests,
      customPads,
      memberGroups,
      memberDocsCount
    ] = await Promise.all([
      countSubcollection(group.id, 'songs'),
      countSubcollection(group.id, 'setlists'),
      countSubcollection(group.id, 'setlist_history'),
      countSubcollection(group.id, 'planning_teams'),
      countSubcollection(group.id, 'planning_locations'),
      countSubcollection(group.id, 'planning_availabilities'),
      countSubcollection(group.id, 'planning_assignments'),
      countSubcollection(group.id, 'availability_requests'),
      countSubcollection(group.id, 'custom_pads'),
      countSubcollection(group.id, 'member_groups'),
      countSubcollection(group.id, 'members')
    ]);

    const memberCount = Math.max(
      Array.isArray(group.members) ? group.members.length : 0,
      memberDocsCount
    );

    const counts: PersonalSpaceAuditCounts = {
      songCount,
      setlistCount,
      historyCount,
      planningCount:
        planningTeams +
        planningLocations +
        planningAvailabilities +
        planningAssignments +
        availabilityRequests,
      otherDataCount: customPads + memberGroups,
      memberCount
    };

    return {
      group,
      counts,
      isEmpty: isPersonalSpaceEmpty(counts)
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur de lecture';
    return {
      group,
      counts: {
        songCount: 0,
        setlistCount: 0,
        historyCount: 0,
        planningCount: 0,
        otherDataCount: 0,
        memberCount: Array.isArray(group.members) ? group.members.length : 0,
        scanError: message
      },
      isEmpty: false
    };
  }
};

export const PersonalSpaceCleanupModal: React.FC<PersonalSpaceCleanupModalProps> = ({
  isOpen,
  onClose,
  targetGroups,
  allGroups,
  currentGroupId,
  switchGroup,
  deleteGroup,
  onCompleted
}) => {
  const [audits, setAudits] = useState<PersonalSpaceAuditItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [result, setResult] = useState<{ deleted: number; skipped: number; failed: number; errors: string[] } | null>(null);

  useEscapeKey(isOpen, () => {
    if (!isDeleting) onClose();
  });

  const runScan = useCallback(async (groupsToScan: Group[]) => {
    setIsScanning(true);
    setResult(null);
    setProgress(null);
    try {
      const items = await Promise.all(groupsToScan.map(auditSingleGroup));
      items.sort((a, b) => Number(b.isEmpty) - Number(a.isEmpty) || (a.group.id.localeCompare(b.group.id)));
      setAudits(items);
      setSelectedIds(new Set(getDefaultSelectedSpaceIds(items)));
    } finally {
      setIsScanning(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (targetGroups.length === 0) {
      setAudits([]);
      setSelectedIds(new Set());
      return;
    }
    runScan(targetGroups);
    // Scan only when modal opens; live updates during delete are tracked by result state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const emptyCount = useMemo(() => audits.filter(a => a.isEmpty).length, [audits]);
  const nonEmptyCount = useMemo(() => audits.filter(a => !a.isEmpty).length, [audits]);
  const selectedNonEmptyCount = useMemo(
    () => audits.filter(a => !a.isEmpty && selectedIds.has(a.group.id)).length,
    [audits, selectedIds]
  );

  const toggleId = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(audits.map(a => a.group.id)));
  const selectEmptyOnly = () => setSelectedIds(new Set(getDefaultSelectedSpaceIds(audits)));
  const selectNone = () => setSelectedIds(new Set());

  const handleConfirmDelete = async () => {
    if (selectedIds.size === 0 || isDeleting) return;
    setIsDeleting(true);
    setResult(null);

    const idsToDelete = orderDeletionIds(Array.from(selectedIds), currentGroupId);
    const total = idsToDelete.length;
    const skipped = Math.max(0, audits.length - total);

    // Switch away before deleting the active space if a surviving group exists.
    if (currentGroupId && selectedIds.has(currentGroupId)) {
      const surviving = allGroups.find(g => !selectedIds.has(g.id));
      if (surviving) {
        switchGroup(surviving.id);
      }
    }

    let deleted = 0;
    let failed = 0;
    const errors: string[] = [];
    const failedIds = new Set<string>();

    for (let i = 0; i < idsToDelete.length; i++) {
      const id = idsToDelete[i];
      const item = audits.find(a => a.group.id === id);
      const label = item ? `${item.group.name} (${item.group.inviteCode || id})` : id;
      setProgress({ current: i + 1, total, name: label });

      const ok = await deleteGroup(id, { deleteAssociatedData: true, silent: true });
      if (ok) {
        deleted += 1;
      } else {
        failed += 1;
        failedIds.add(id);
        errors.push(label);
      }
    }

    setProgress(null);
    setIsDeleting(false);
    setAudits(prev => prev.filter(item => !selectedIds.has(item.group.id) || failedIds.has(item.group.id)));
    setSelectedIds(new Set());
    const summary = { deleted, skipped, failed };
    setResult({ ...summary, errors });
    onCompleted?.(summary);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nettoyer les espaces Mon espace musical"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2E2E38] rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#24242A]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Nettoyer « Mon espace musical »
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                Aperçu détaillé des espaces personnels détectés avant suppression définitive.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {result && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                result.failed > 0
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <div className="font-semibold">
                Nettoyage terminé : {result.deleted} supprimé(s), {result.skipped} ignoré(s)
                {result.failed > 0 ? `, ${result.failed} erreur(s)` : ''}.
              </div>
              {result.errors.length > 0 && (
                <div className="text-[11px] opacity-90">
                  Échecs : {result.errors.join(', ')}
                </div>
              )}
              <div className="text-[11px] opacity-85">
                Les comptes utilisateurs propriétaires sont conservés et seront orientés vers la création ou l’adhésion à un groupe.
              </div>
            </div>
          )}

          {isScanning ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400 mx-auto" />
              <div className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                Analyse des sous-collections en cours…
              </div>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                Vérification des chants, programmes, plannings et membres de chaque espace.
              </p>
            </div>
          ) : audits.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mx-auto">
                <Check className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Aucun espace « Mon espace musical » restant
              </div>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Tous vos espaces sont désormais des espaces de groupe nommés.
              </p>
            </div>
          ) : (
            <>
              {/* Quick selection toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 tabular-nums">
                    Vides : {emptyCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 tabular-nums">
                    Non vides : {nonEmptyCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#1E1E24] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 tabular-nums">
                    Sélection : {selectedIds.size}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={selectEmptyOnly}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-[11px] font-semibold text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
                  >
                    Vides seuls
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={selectAll}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-[11px] font-semibold text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
                  >
                    Tout cocher
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={selectNone}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-[11px] font-semibold text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
                  >
                    Aucun
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => runScan(audits.map(a => a.group))}
                    title="Relancer l'analyse"
                    className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedNonEmptyCount > 0 && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>{selectedNonEmptyCount} espace(s) non vide(s)</strong> sélectionné(s). Leurs chants, setlists, plannings et codes d’invitation seront supprimés définitivement.
                  </span>
                </div>
              )}

              {/* Audit list */}
              <div className="space-y-2">
                {audits.map(item => {
                  const { group, counts, isEmpty } = item;
                  const checked = selectedIds.has(group.id);
                  const isActive = currentGroupId === group.id;
                  const isLegacyDesc = isLegacyPersonalDescription(group.description);

                  return (
                    <button
                      key={group.id}
                      type="button"
                      disabled={isDeleting}
                      onClick={() => toggleId(group.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer disabled:opacity-60 ${
                        checked
                          ? isEmpty
                            ? 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-400 dark:border-blue-500/60'
                            : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-400 dark:border-rose-500/60'
                          : 'bg-slate-50 dark:bg-[#19191F] border-slate-200 dark:border-[#282832] hover:border-slate-300 dark:hover:border-[#3A3A48]'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {checked ? (
                          <CheckSquare
                            className={`w-4 h-4 ${
                              isEmpty ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 dark:text-gray-500" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {group.name}
                            </span>
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-[#24242C] text-slate-700 dark:text-gray-300">
                              {group.inviteCode || group.id.slice(0, 8)}
                            </span>
                            {isLegacyDesc && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-[#22222A] text-slate-600 dark:text-gray-400">
                                Espace personnel
                              </span>
                            )}
                            {isActive && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                Actif
                              </span>
                            )}
                          </div>

                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                              counts.scanError
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                                : isEmpty
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {counts.scanError ? 'Erreur lecture' : isEmpty ? 'Vide' : 'Non vide'}
                          </span>
                        </div>

                        {counts.scanError ? (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400">
                            Impossible d’inspecter cet espace : {counts.scanError}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {counts.memberCount} membre{counts.memberCount > 1 ? 's' : ''}
                            </span>
                            <span>{counts.songCount} chant{counts.songCount > 1 ? 's' : ''}</span>
                            <span>{counts.setlistCount} setlist{counts.setlistCount > 1 ? 's' : ''}</span>
                            <span>{counts.historyCount} historique</span>
                            <span>{counts.planningCount} planning</span>
                            {counts.otherDataCount > 0 && (
                              <span>{counts.otherDataCount} autre(s)</span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {progress && (
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-800 dark:text-blue-200 space-y-2">
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-2 truncate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">Suppression : {progress.name}</span>
                </span>
                <span className="tabular-nums shrink-0">
                  {progress.current}/{progress.total}
                </span>
              </div>
              <progress
                value={progress.current}
                max={progress.total}
                className="w-full h-1.5 rounded-full overflow-hidden accent-blue-600 dark:accent-blue-400"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-[#24242A] bg-slate-50/70 dark:bg-[#111115]">
          <span className="text-[11px] text-slate-500 dark:text-gray-400">
            Action irréversible · comptes utilisateurs préservés
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-xs font-semibold text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
            >
              Fermer
            </button>
            {audits.length > 0 && (
              <button
                type="button"
                disabled={isDeleting || isScanning || selectedIds.size === 0}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Supprimer la sélection ({selectedIds.size})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
