import React from 'react';
import { UserAvatar } from '../../utils/avatarPresets';
import { getPoleLabelFr } from '../../utils/dashboardUtils';
import { formatMemberDisplayName } from '../../utils/memberNameUtils';
import { PLANNING_POLE_ORDER } from '../../utils/planningUtils';
import { ChevronRight, Users } from 'lucide-react';

export interface DashboardTeamBlockProps {
  canAccessMembers: boolean;
  effectiveHeight: any;
  effectiveWidth: any;
  index: number;
  myTeams: any;
  nextAssignment: any;
  nextServiceRosterByPole: any;
  padClass: string;
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  sectionHeightClass: string;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  uid: any;
  userByUid: any;
}

export const DashboardTeamBlock: React.FC<DashboardTeamBlockProps> = ({
  canAccessMembers,
  effectiveHeight,
  effectiveWidth,
  index,
  myTeams,
  nextAssignment,
  nextServiceRosterByPole,
  padClass,
  renderBlockCustomizeBar,
  sectionHeightClass,
  setActiveTab,
  uid,
  userByUid,
}) => {
      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Mon équipe
              </h2>
            </div>
            {canAccessMembers && (
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Annuaire</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {myTeams.length === 0 && !nextAssignment ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Vous n'êtes rattaché à aucune équipe type pour le moment.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {myTeams.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Mes équipes ({myTeams.length})
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                    {myTeams.map(({ team, myMembership }) => (
                      <div key={team.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {team.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                            {myMembership?.roleLabel || getPoleLabelFr(myMembership!.pole)} · {team.members.length} membre{team.members.length > 1 ? 's' : ''}
                            {team.defaultLocation ? ` · ${team.defaultLocation}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {nextAssignment && (nextAssignment.assignment.slots || []).length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Coéquipiers sur « {nextAssignment.assignment.title} »
                  </div>
                  <div className="space-y-2.5">
                    {PLANNING_POLE_ORDER.map((pole) => {
                      const poleSlots = nextServiceRosterByPole[pole];
                      if (!poleSlots || poleSlots.length === 0) return null;
                      return (
                        <div key={pole} className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                            {getPoleLabelFr(pole)}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {poleSlots.map((slot) => {
                              const member = slot.uid ? userByUid.get(slot.uid) : undefined;
                              const name = member
                                ? formatMemberDisplayName(member)
                                : slot.memberName;
                              return (
                                <div
                                  key={slot.id}
                                  className="flex items-center gap-2 py-1 px-2 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B]"
                                >
                                  <UserAvatar
                                    displayName={name}
                                    sizeClass="w-6 h-6 text-[10px]"
                                    iconClass="w-3 h-3"
                                    fallbackClassName="bg-slate-200 dark:bg-[#27272A] text-slate-800 dark:text-gray-200"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                      {name}
                                      {slot.uid === uid ? ' (Vous)' : ''}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                      {slot.roleLabel}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      );
};
