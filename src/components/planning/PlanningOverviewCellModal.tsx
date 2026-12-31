import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  UserMinus,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  AvailabilityRequest,
  PlanningAvailability,
  PlanningPole,
  PlanningSlot,
  PlanningTeam,
  UserProfile
} from '../../types';
import {
  MEMBER_GROUP_COLORS,
  normalizeMemberGroupColor
} from '../../utils/memberGroupsUtils';
import {
  formatOverviewColumnDate,
  formatOverviewColumnWeekday,
  OVERVIEW_NO_TEAM_ID,
  resolveOverviewColumnLabel
} from '../../utils/planningOverviewUtils';
import {
  buildOverviewCellCandidates,
  OverviewCellCandidate
} from '../../utils/planningOverviewCellUtils';
import { PlanningPoleMeta } from '../../utils/planningUtils';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { POLE_ICONS, PlanningTarget } from './planningManagerShared';

export interface OverviewCellSelection {
  target: PlanningTarget;
  sectionId: string;
  sectionName: string;
  sectionColor: string | null;
  pole: PlanningPole;
  roleLabel: string;
}

const POLE_BADGE_STYLES: Record<PlanningPole, string> = {
  musique: 'bg-blue-500/15 border-blue-500/35 text-blue-700 dark:text-blue-300',
  chant: 'bg-purple-500/15 border-purple-500/35 text-purple-700 dark:text-purple-300',
  regie: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-800 dark:text-cyan-300'
};

interface PlanningOverviewCellModalProps {
  selection: OverviewCellSelection | null;
  onClose: () => void;
  allUsers: UserProfile[];
  planningTeams: PlanningTeam[];
  poleMetaMap: Record<PlanningPole, PlanningPoleMeta>;
  availabilitiesByDateUid: Map<string, PlanningAvailability>;
  availabilityRequests: AvailabilityRequest[];
  onAssignMember: (target: PlanningTarget, user: UserProfile, pole: PlanningPole, roleLabel: string) => Promise<void>;
  onRemoveSlot: (target: PlanningTarget, slotId: string) => Promise<void>;
  onNotifyMembers: (params: {
    target: PlanningTarget;
    uids: string[];
    roleLabel: string;
    teamName: string;
  }) => Promise<boolean>;
  onOpenFullEvent: (target: PlanningTarget) => void;
}

export const PlanningOverviewCellModal: React.FC<PlanningOverviewCellModalProps> = ({
  selection,
  onClose,
  allUsers,
  planningTeams,
  poleMetaMap,
  availabilitiesByDateUid,
  availabilityRequests,
  onAssignMember,
  onRemoveSlot,
  onNotifyMembers,
  onOpenFullEvent
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [sessionNotifiedUids, setSessionNotifiedUids] = useState<Set<string>>(new Set());

  const cellIdentity = selection
    ? `${selection.target.id}::${selection.sectionId}::${selection.pole}::${selection.roleLabel}`
    : '';

  useEffect(() => {
    setSessionNotifiedUids(new Set());
    setBusyKey(null);
  }, [cellIdentity]);

  useEscapeKey(Boolean(selection), () => {
    if (!busyKey) onClose();
  });

  const matchedTeam = useMemo(() => {
    if (!selection || selection.sectionId === OVERVIEW_NO_TEAM_ID) return null;
    return planningTeams.find(t => t.id === selection.sectionId) || null;
  }, [selection, planningTeams]);

  const { assignedEntries, availableCandidates, unknownCandidates } = useMemo(() => {
    if (!selection) {
      return { assignedEntries: [], availableCandidates: [], unknownCandidates: [] };
    }
    return buildOverviewCellCandidates({
      allUsers,
      team: matchedTeam,
      pole: selection.pole,
      roleLabel: selection.roleLabel,
      date: selection.target.date,
      slots: selection.target.slots,
      catalogRoles: poleMetaMap[selection.pole]?.suggestedRoles || [],
      availabilitiesByDateUid,
      availabilityRequests,
      sessionNotifiedUids
    });
  }, [
    selection,
    allUsers,
    matchedTeam,
    poleMetaMap,
    availabilitiesByDateUid,
    availabilityRequests,
    sessionNotifiedUids
  ]);

  if (!selection) return null;

  const { target, pole, roleLabel, sectionName, sectionColor } = selection;
  const PoleIcon = POLE_ICONS[pole];
  const colorDotClass = sectionColor
    ? MEMBER_GROUP_COLORS[normalizeMemberGroupColor(sectionColor)].dotClass
    : null;
  const unnotifiedCandidates = unknownCandidates.filter(c => !c.alreadyNotified);
  const serviceTime = (target.assignment?.serviceTime || '').trim();
  const eventLabel = resolveOverviewColumnLabel(target);

  const handleAssign = async (candidate: OverviewCellCandidate) => {
    if (busyKey) return;
    setBusyKey(`assign:${candidate.user.uid}`);
    try {
      await onAssignMember(target, candidate.user, pole, roleLabel);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (slot: PlanningSlot) => {
    if (busyKey) return;
    setBusyKey(`remove:${slot.id}`);
    try {
      await onRemoveSlot(target, slot.id);
    } finally {
      setBusyKey(null);
    }
  };

  const handleNotify = async (uids: string[], key: string) => {
    if (busyKey || uids.length === 0) return;
    setBusyKey(key);
    try {
      const ok = await onNotifyMembers({
        target,
        uids,
        roleLabel,
        teamName: sectionName
      });
      if (ok) {
        setSessionNotifiedUids(prev => {
          const next = new Set(prev);
          uids.forEach(id => next.add(id));
          return next;
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${roleLabel} — ${eventLabel}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyKey) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2E2E38] rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#24242A] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${POLE_BADGE_STYLES[pole]}`}>
                <PoleIcon className="w-3 h-3" />
                <span>{poleMetaMap[pole].label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E1E26] border border-slate-200 dark:border-[#2E2E38] text-[11px] font-semibold text-slate-700 dark:text-gray-200">
                {colorDotClass ? (
                  <span className={`w-2 h-2 rounded-full shrink-0 ${colorDotClass}`} />
                ) : (
                  <Users className="w-3 h-3 text-slate-500 dark:text-gray-400" />
                )}
                <span>{sectionName}</span>
              </span>
            </div>

            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {roleLabel}
            </h3>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600 dark:text-gray-400">
              <span className="font-medium text-slate-800 dark:text-gray-200 truncate max-w-[240px]">
                {eventLabel}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3.5 h-3.5" />
                {formatOverviewColumnWeekday(target.date)} {formatOverviewColumnDate(target.date)}
              </span>
              {serviceTime && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {serviceTime}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. Already Assigned */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-gray-400">
                Assigné(s) sur ce poste ({assignedEntries.length})
              </h4>
            </div>

            {assignedEntries.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#18181E] border border-dashed border-slate-300 dark:border-[#2C2C36] text-xs text-slate-500 dark:text-gray-400">
                Aucun membre assigné sur ce poste pour le moment.
              </div>
            ) : (
              <div className="space-y-1.5">
                {assignedEntries.map(item => {
                  const isRemoving = busyKey === `remove:${item.slot.id}`;
                  return (
                    <div
                      key={item.slot.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#191920] border border-slate-200 dark:border-[#2A2A34] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`text-xs font-semibold truncate ${item.isDeclined ? 'line-through text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                            {item.displayName}
                          </span>
                          {item.isDeclined && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                              Refusé
                            </span>
                          )}
                          {item.availability?.status === 'unavailable' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                              Indisponible
                            </span>
                          )}
                          {item.availability?.status === 'available' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                              Disponible
                            </span>
                          )}
                          {item.availability?.status === 'maybe' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                              Peut-être
                            </span>
                          )}
                        </div>
                        {item.slot.note && (
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate mt-0.5">
                            {item.slot.note}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleRemove(item.slot)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {isRemoving ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserMinus className="w-3 h-3" />}
                        <span>Retirer</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Available / Maybe Candidates */}
          <section className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-gray-400">
              Disponibles ({availableCandidates.length})
            </h4>

            {availableCandidates.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#18181E] border border-slate-200 dark:border-[#262630] text-xs text-slate-500 dark:text-gray-400">
                Aucune autre personne disponible avec ce rôle{matchedTeam ? ' dans cette équipe' : ''}.
              </div>
            ) : (
              <div className="space-y-1.5">
                {availableCandidates.map(candidate => {
                  const isAssigning = busyKey === `assign:${candidate.user.uid}`;
                  const isMaybe = candidate.availabilityStatus === 'maybe';
                  return (
                    <div
                      key={candidate.user.uid}
                      className="p-2.5 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/15 border border-emerald-200/80 dark:border-emerald-900/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {candidate.displayName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              isMaybe
                                ? 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {isMaybe ? 'Peut-être' : 'Disponible'}
                          </span>
                        </div>
                        {candidate.availability?.note && (
                          <div className="text-[11px] text-slate-600 dark:text-gray-400 truncate mt-0.5">
                            {candidate.availability.note}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleAssign(candidate)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {isAssigning ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                        <span>Assigner</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Unknown Availability Candidates */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-gray-400">
                Disponibilité non renseignée ({unknownCandidates.length})
              </h4>

              {unnotifiedCandidates.length > 0 && (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() =>
                    handleNotify(
                      unnotifiedCandidates.map(c => c.user.uid),
                      'notify:all'
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'notify:all' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Bell className="w-3 h-3" />
                  )}
                  <span>Relancer tous ({unnotifiedCandidates.length})</span>
                </button>
              )}
            </div>

            {unknownCandidates.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#18181E] border border-slate-200 dark:border-[#262630] text-xs text-slate-500 dark:text-gray-400">
                Tous les membres correspondants ont déjà répondu (les indisponibles sont masqués).
              </div>
            ) : (
              <div className="space-y-1.5">
                {unknownCandidates.map(candidate => {
                  const isNotifying = busyKey === `notify:${candidate.user.uid}`;
                  const isAssigning = busyKey === `assign:${candidate.user.uid}`;
                  return (
                    <div
                      key={candidate.user.uid}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#191920] border border-slate-200 dark:border-[#2A2A34] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {candidate.displayName}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#24242E] text-slate-600 dark:text-gray-400">
                          Sans réponse
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(busyKey) || candidate.alreadyNotified}
                          onClick={() => handleNotify([candidate.user.uid], `notify:${candidate.user.uid}`)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-70 ${
                            candidate.alreadyNotified
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 cursor-default'
                              : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-800 dark:text-amber-300 cursor-pointer'
                          }`}
                        >
                          {isNotifying ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : candidate.alreadyNotified ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Bell className="w-3 h-3" />
                          )}
                          <span>{candidate.alreadyNotified ? 'Notifié' : 'Notifier'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleAssign(candidate)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#202028] hover:bg-slate-200 dark:hover:bg-[#2A2A35] border border-slate-300 dark:border-[#32323F] text-slate-800 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isAssigning ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                          <span>Assigner</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#24242A] bg-slate-50/70 dark:bg-[#111115] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={() => {
              onClose();
              onOpenFullEvent(target);
            }}
            className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Ouvrir l’événement complet</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#2E2E38] text-xs font-semibold text-slate-700 dark:text-gray-200 cursor-pointer disabled:opacity-50"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
