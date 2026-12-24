import React from 'react';
import { AccessPermission, PlanningTeam, UserProfile } from '../../types';
import { toggleMultiFilterValue } from '../../utils/memberGroupsUtils';
import { formatMemberDisplayName } from '../../utils/memberNameUtils';
import { AVAILABILITY_STATUS_META, formatPlanningDateFr } from '../../utils/planningUtils';
import { AppMultiSelect } from '../AppMultiSelect';
import { PlanningSubTab } from './planningManagerShared';
import { Search, Users, X } from 'lucide-react';

export interface PlanningAvailabilityMatrixProps {
  allUsers: UserProfile[];
  availabilitiesByDateUid: any;
  canManagePlanning: boolean;
  filteredMatrixUsers: UserProfile[];
  hasActiveMatrixFilter: boolean;
  matrixAccessCounts: any;
  matrixAccessFilters: AccessPermission[];
  matrixAccessOptions: any;
  matrixSearchQuery: string;
  matrixSkillFilters: string[];
  matrixSkillGroups: any;
  matrixTeamFilters: string[];
  matrixTeamOptions: any;
  matrixTeamSections: any;
  planningTeams: PlanningTeam[];
  resetAllMatrixFilters: () => void;
  setMatrixAccessFilters: React.Dispatch<React.SetStateAction<AccessPermission[]>>;
  setMatrixSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setMatrixSkillFilters: React.Dispatch<React.SetStateAction<string[]>>;
  setMatrixTeamFilters: React.Dispatch<React.SetStateAction<string[]>>;
  subTab: PlanningSubTab;
  teamMatrixDates: string[];
}

export const PlanningAvailabilityMatrix: React.FC<PlanningAvailabilityMatrixProps> = ({
  allUsers,
  availabilitiesByDateUid,
  canManagePlanning,
  filteredMatrixUsers,
  hasActiveMatrixFilter,
  matrixAccessCounts,
  matrixAccessFilters,
  matrixAccessOptions,
  matrixSearchQuery,
  matrixSkillFilters,
  matrixSkillGroups,
  matrixTeamFilters,
  matrixTeamOptions,
  matrixTeamSections,
  planningTeams,
  resetAllMatrixFilters,
  setMatrixAccessFilters,
  setMatrixSearchQuery,
  setMatrixSkillFilters,
  setMatrixTeamFilters,
  subTab,
  teamMatrixDates,
}) => {
  return (
    <>
      {subTab === 'matrix' && canManagePlanning && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar (Aligned with Members space) */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative lg:flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={matrixSearchQuery}
                  onChange={(e) => setMatrixSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && matrixSearchQuery) {
                      e.stopPropagation();
                      setMatrixSearchQuery('');
                    }
                  }}
                  aria-label="Rechercher un membre, un instrument ou une voix"
                  placeholder="Rechercher un membre, un instrument, une voix..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
                {matrixSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMatrixSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label="Effacer la recherche"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 shrink-0">
                <div className="lg:w-52">
                  <AppMultiSelect
                    selectedValues={matrixSkillFilters}
                    onToggleValue={value =>
                      setMatrixSkillFilters(prev =>
                        toggleMultiFilterValue(
                          prev,
                          value,
                          (a, b) => a.toLowerCase() === b.toLowerCase()
                        )
                      )
                    }
                    onClearAll={() => setMatrixSkillFilters([])}
                    groups={matrixSkillGroups}
                    allLabel="Toutes compétences"
                    multipleLabel="Compétences"
                    ariaLabel="Filtrer par instruments ou voix"
                    menuLabel="Instruments, voix et régie"
                    emptyText="Aucun instrument, rôle vocal ou rôle Régie renseigné"
                    menuMinWidth={288}
                  />
                </div>

                {planningTeams.length > 0 && (
                  <div className="lg:w-52">
                    <AppMultiSelect
                      selectedValues={matrixTeamFilters}
                      onToggleValue={value =>
                        setMatrixTeamFilters(prev => toggleMultiFilterValue(prev, value))
                      }
                      onClearAll={() => setMatrixTeamFilters([])}
                      options={matrixTeamOptions}
                      allLabel="Toutes les équipes"
                      multipleLabel="Équipes"
                      ariaLabel="Filtrer par équipes"
                      menuLabel="Équipes"
                      menuAlign="right"
                      menuMinWidth={280}
                    />
                  </div>
                )}

                <div className="lg:w-48">
                  <AppMultiSelect
                    selectedValues={matrixAccessFilters}
                    onToggleValue={value =>
                      setMatrixAccessFilters(prev =>
                        toggleMultiFilterValue(prev, value as AccessPermission)
                      )
                    }
                    onClearAll={() => setMatrixAccessFilters([])}
                    options={matrixAccessOptions}
                    allLabel="Tous les accès"
                    allCount={matrixAccessCounts.all}
                    multipleLabel="Accès"
                    ariaLabel="Filtrer par accès"
                    menuLabel="Accès"
                    menuAlign="right"
                    menuMinWidth={256}
                    searchable={false}
                  />
                </div>
              </div>
            </div>

            {hasActiveMatrixFilter && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                  {filteredMatrixUsers.length} membre{filteredMatrixUsers.length > 1 ? 's' : ''} / {allUsers.length}
                </span>
                <button
                  type="button"
                  onClick={resetAllMatrixFilters}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            )}
          </div>

          {/* Grouped Availability Matrix Table */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
            {teamMatrixDates.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-gray-400">
                Aucune date à venir.
              </div>
            ) : matrixTeamSections.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                  Aucun membre trouvé
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  Ajustez la recherche ou les filtres pour afficher les disponibilités.
                </p>
                {hasActiveMatrixFilter && (
                  <button
                    type="button"
                    onClick={resetAllMatrixFilters}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[72vh]">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead className="sticky top-0 z-20">
                    <tr className="border-b border-slate-200 dark:border-[#222224] bg-[#F4F6F9] dark:bg-[#16161A]">
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-gray-300 sticky left-0 z-30 bg-[#F4F6F9] dark:bg-[#16161A] border-r border-slate-200/70 dark:border-[#222224]">
                        Membre
                      </th>
                      {teamMatrixDates.map(d => (
                        <th
                          key={d}
                          className="py-3 px-3 font-semibold text-center text-slate-700 dark:text-gray-300 border-l border-slate-200 dark:border-[#222224] whitespace-nowrap tabular-nums capitalize"
                        >
                          {formatPlanningDateFr(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixTeamSections.map(section => (
                      <React.Fragment key={section.id}>
                        <tr className="bg-[#F8FAFC] dark:bg-[#151519] border-t border-b border-slate-200 dark:border-[#242429]">
                          <th
                            colSpan={teamMatrixDates.length + 1}
                            scope="colgroup"
                            className="p-0 text-left font-bold text-slate-800 dark:text-gray-100"
                          >
                            <div className="sticky left-0 inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap">
                              {section.dotClass ? (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${section.dotClass}`} />
                              ) : (
                                <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span>{section.title}</span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 font-medium">
                                ({section.members.length})
                              </span>
                            </div>
                          </th>
                        </tr>
                        {section.members.map(user => {
                          const skillsHint = [
                            ...(user.instruments || []),
                            ...(user.vocalRoles || []),
                            ...(user.regieRoles || []),
                            ...(user.vocalProfile?.voiceType ? [user.vocalProfile.voiceType] : [])
                          ].join(' · ');
                          return (
                            <tr
                              key={`${section.id}-${user.uid}`}
                              className="border-b border-slate-200/80 dark:border-[#202026] hover:bg-slate-50 dark:hover:bg-[#16161A]"
                            >
                              <td className="py-2.5 px-4 sticky left-0 z-10 bg-white dark:bg-[#111112] border-r border-slate-200/70 dark:border-[#222224] whitespace-nowrap max-w-[220px]">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {formatMemberDisplayName(user, user.email || 'Membre')}
                                </div>
                                {skillsHint && (
                                  <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                    {skillsHint}
                                  </div>
                                )}
                              </td>
                              {teamMatrixDates.map(date => {
                                const av = availabilitiesByDateUid.get(`${date}::${user.uid}`);
                                const meta = av ? AVAILABILITY_STATUS_META[av.status] : null;
                                return (
                                  <td
                                    key={date}
                                    title={av?.note || meta?.label || 'Non renseigné'}
                                    className="py-2.5 px-3 text-center border-l border-slate-200 dark:border-[#202026] whitespace-nowrap"
                                  >
                                    {meta ? (
                                      <span className={`font-semibold inline-flex items-center gap-1 ${meta.textClass}`}>
                                        <span>{meta.shortLabel}</span>
                                        {av?.note && (
                                          <span
                                            aria-label="Note présente"
                                            className="w-1.5 h-1.5 rounded-full bg-current opacity-70"
                                          />
                                        )}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 dark:text-gray-600">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
