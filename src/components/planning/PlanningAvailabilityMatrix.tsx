import React, { useEffect, useRef, useState } from 'react';
import {
  AccessPermission,
  PlanningAvailability,
  PlanningAvailabilityStatus,
  PlanningTeam,
  UserProfile
} from '../../types';
import { toggleMultiFilterValue } from '../../utils/memberGroupsUtils';
import { formatMemberDisplayName } from '../../utils/memberNameUtils';
import { AVAILABILITY_STATUS_META, formatPlanningDateFr } from '../../utils/planningUtils';
import { AppMultiSelect } from '../AppMultiSelect';
import { PlanningSubTab } from './planningManagerShared';
import { Check, Eraser, Search, Users, X } from 'lucide-react';

const STATUS_OPTIONS: PlanningAvailabilityStatus[] = ['available', 'maybe', 'unavailable'];

const STATUS_CELL_STYLES: Record<PlanningAvailabilityStatus, string> = {
  available:
    'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
  maybe:
    'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-700 dark:text-amber-300',
  unavailable:
    'bg-slate-500/10 hover:bg-slate-500/20 border-slate-400/35 text-slate-700 dark:text-zinc-300'
};

const STATUS_DOT_STYLES: Record<PlanningAvailabilityStatus, string> = {
  available: 'bg-emerald-500',
  maybe: 'bg-amber-500',
  unavailable: 'bg-slate-500 dark:bg-zinc-400'
};

const STATUS_MENU_ITEM_STYLES: Record<PlanningAvailabilityStatus, { active: string; idle: string }> = {
  available: {
    active: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200',
    idle: 'bg-[#F8FAFC] dark:bg-[#1C1C22] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-200 hover:bg-emerald-500/10 hover:border-emerald-500/30 hover:text-emerald-800 dark:hover:text-emerald-200'
  },
  maybe: {
    active: 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200',
    idle: 'bg-[#F8FAFC] dark:bg-[#1C1C22] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-200 hover:bg-amber-500/10 hover:border-amber-500/30 hover:text-amber-800 dark:hover:text-amber-200'
  },
  unavailable: {
    active: 'bg-slate-500/20 border-slate-500/40 text-slate-900 dark:text-white',
    idle: 'bg-[#F8FAFC] dark:bg-[#1C1C22] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-200 hover:bg-slate-200/80 dark:hover:bg-[#25252E] hover:border-slate-300 dark:hover:border-[#3A3A46]'
  }
};

interface OpenCellState {
  cellKey: string;
  user: UserProfile;
  date: string;
  existing?: PlanningAvailability;
  top: number;
  left: number;
}

export interface PlanningAvailabilityMatrixProps {
  allUsers: UserProfile[];
  availabilitiesByDateUid: any;
  canManagePlanning: boolean;
  currentUserUid?: string | null;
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
  onSetMemberAvailability?: (
    user: UserProfile,
    date: string,
    status: PlanningAvailabilityStatus | null,
    existing?: PlanningAvailability
  ) => Promise<void>;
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
  currentUserUid,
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
  onSetMemberAvailability,
  planningTeams,
  resetAllMatrixFilters,
  setMatrixAccessFilters,
  setMatrixSearchQuery,
  setMatrixSkillFilters,
  setMatrixTeamFilters,
  subTab,
  teamMatrixDates,
}) => {
  const [openCell, setOpenCell] = useState<OpenCellState | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openCell) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (popoverRef.current?.contains(target)) return;
      if (target?.closest('[data-matrix-cell-trigger="true"]')) return;
      setOpenCell(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpenCell(null);
      }
    };

    const handleScrollOrResize = () => setOpenCell(null);
    const scrollEl = tableScrollRef.current;

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    scrollEl?.addEventListener('scroll', handleScrollOrResize, { passive: true });

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      scrollEl?.removeEventListener('scroll', handleScrollOrResize);
    };
  }, [openCell]);

  const handleOpenCell = (
    event: React.MouseEvent<HTMLButtonElement>,
    cellKey: string,
    user: UserProfile,
    date: string,
    existing?: PlanningAvailability
  ) => {
    if (openCell?.cellKey === cellKey) {
      setOpenCell(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 200;
    const estimatedHeight = existing ? 215 : 175;
    const margin = 8;

    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - menuWidth / 2),
      window.innerWidth - menuWidth - margin
    );
    const openUp = rect.bottom + estimatedHeight + margin > window.innerHeight && rect.top > estimatedHeight;
    const top = openUp ? Math.max(margin, rect.top - estimatedHeight - 6) : Math.min(window.innerHeight - estimatedHeight - margin, rect.bottom + 6);

    setOpenCell({ cellKey, user, date, existing, top, left });
  };

  const handleSelectStatus = async (status: PlanningAvailabilityStatus | null) => {
    if (!openCell || !onSetMemberAvailability) return;
    const { user, date, existing } = openCell;
    const nextStatus = status !== null && existing?.status === status ? null : status;
    const dataKey = `${date}::${user.uid}`;

    setOpenCell(null);
    setSavingKey(dataKey);
    try {
      await onSetMemberAvailability(user, date, nextStatus, existing);
    } finally {
      setSavingKey(prev => (prev === dataKey ? null : prev));
    }
  };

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
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded bg-slate-200/80 dark:bg-[#25252E] border border-slate-300 dark:border-[#3A3A46] text-slate-500 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    aria-label="Effacer la recherche"
                  >
                    <X className="w-3 h-3" />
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
              <div ref={tableScrollRef} className="overflow-x-auto max-h-[72vh]">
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
                          const isCurrentUser = Boolean(currentUserUid && user.uid === currentUserUid);
                          const canEditRow =
                            Boolean(onSetMemberAvailability) && (canManagePlanning || isCurrentUser);
                          const displayName = formatMemberDisplayName(user, user.email || 'Membre');

                          return (
                            <tr
                              key={`${section.id}-${user.uid}`}
                              className="border-b border-slate-200/80 dark:border-[#202026] hover:bg-slate-50 dark:hover:bg-[#16161A]"
                            >
                              <td className="py-2.5 px-4 sticky left-0 z-10 bg-white dark:bg-[#111112] border-r border-slate-200/70 dark:border-[#222224] whitespace-nowrap max-w-[220px]">
                                <div className="font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{displayName}</span>
                                  {isCurrentUser && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300 shrink-0">
                                      Vous
                                    </span>
                                  )}
                                </div>
                                {skillsHint && (
                                  <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                    {skillsHint}
                                  </div>
                                )}
                              </td>
                              {teamMatrixDates.map(date => {
                                const dataKey = `${date}::${user.uid}`;
                                const cellKey = `${section.id}::${dataKey}`;
                                const av: PlanningAvailability | undefined = availabilitiesByDateUid.get(dataKey);
                                const meta = av ? AVAILABILITY_STATUS_META[av.status] : null;
                                const isOpen = openCell?.cellKey === cellKey;
                                const isSaving = savingKey === dataKey;
                                const titleText = av?.note
                                  ? `${meta?.label || ''} — ${av.note}`
                                  : meta?.label || 'Non renseigné';

                                return (
                                  <td
                                    key={date}
                                    className="py-2 px-2 text-center border-l border-slate-200 dark:border-[#202026] whitespace-nowrap"
                                  >
                                    {canEditRow ? (
                                      <button
                                        type="button"
                                        data-matrix-cell-trigger="true"
                                        disabled={isSaving}
                                        aria-haspopup="menu"
                                        aria-expanded={isOpen}
                                        aria-label={`${displayName}, ${formatPlanningDateFr(date)} : ${titleText}. Cliquer pour modifier`}
                                        title={canEditRow ? `${titleText} — Cliquer pour modifier` : titleText}
                                        onClick={(e) => handleOpenCell(e, cellKey, user, date, av)}
                                        className={`inline-flex items-center justify-center gap-1 min-w-[68px] px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                                          av
                                            ? STATUS_CELL_STYLES[av.status]
                                            : 'bg-[#F4F6F9] dark:bg-[#17171C] hover:bg-slate-200/80 dark:hover:bg-[#22222A] border-slate-200 dark:border-[#2A2A32] text-slate-500 dark:text-gray-400'
                                        } ${isOpen ? 'ring-2 ring-blue-500/60 border-blue-500' : ''}`}
                                      >
                                        <span>{meta ? meta.shortLabel : '—'}</span>
                                        {av?.note && (
                                          <span
                                            aria-label="Note présente"
                                            className="w-1.5 h-1.5 rounded-full bg-current opacity-70"
                                          />
                                        )}
                                      </button>
                                    ) : (
                                      <span
                                        title={titleText}
                                        className={`inline-flex items-center justify-center gap-1 min-w-[68px] px-2 py-1 rounded-md border text-[11px] font-semibold ${
                                          av
                                            ? STATUS_CELL_STYLES[av.status]
                                            : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-400 dark:text-gray-500'
                                        }`}
                                      >
                                        <span>{meta ? meta.shortLabel : '—'}</span>
                                        {av?.note && (
                                          <span
                                            aria-label="Note présente"
                                            className="w-1.5 h-1.5 rounded-full bg-current opacity-70"
                                          />
                                        )}
                                      </span>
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

          {openCell && (
            <div
              ref={popoverRef}
              role="menu"
              aria-label={`Disponibilité de ${formatMemberDisplayName(openCell.user, openCell.user.email || 'Membre')} le ${formatPlanningDateFr(openCell.date)}`}
              style={{ top: openCell.top, left: openCell.left }}
              className="fixed z-50 w-[200px] rounded-xl bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2A2A32] shadow-xl p-1.5 space-y-1"
            >
              <div className="px-2 py-1.5 border-b border-slate-100 dark:border-[#222228]">
                <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                  {formatMemberDisplayName(openCell.user, openCell.user.email || 'Membre')}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-gray-400 capitalize">
                  {formatPlanningDateFr(openCell.date)}
                </div>
              </div>

              <div className="space-y-1">
                {STATUS_OPTIONS.map(status => {
                  const meta = AVAILABILITY_STATUS_META[status];
                  const isActive = openCell.existing?.status === status;
                  const itemStyle = STATUS_MENU_ITEM_STYLES[status];

                  return (
                    <button
                      key={status}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => void handleSelectStatus(status)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        isActive ? itemStyle.active : itemStyle.idle
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT_STYLES[status]}`} />
                        <span>{meta.label}</span>
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {openCell.existing && (
                <div className="pt-1 border-t border-slate-100 dark:border-[#222228]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSelectStatus(null)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-red-500/5 hover:bg-red-500/15 border border-red-500/20 text-xs font-semibold text-red-700 dark:text-red-300 transition-colors cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5 shrink-0" />
                    <span>Effacer</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
