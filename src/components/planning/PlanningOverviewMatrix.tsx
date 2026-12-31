import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
  Users,
  X
} from 'lucide-react';
import {
  MemberGroupColor,
  PlanningEventType,
  PlanningPole,
  PlanningTeam,
  UserProfile
} from '../../types';
import {
  MEMBER_GROUP_COLORS,
  normalizeMemberGroupColor,
  toggleMultiFilterValue
} from '../../utils/memberGroupsUtils';
import { PLANNING_POLE_ORDER, PlanningPoleMeta } from '../../utils/planningUtils';
import {
  OVERVIEW_NO_CATEGORY_VALUE,
  OVERVIEW_NO_TEAM_ID,
  OVERVIEW_PERIOD_SPAN_OPTIONS,
  OverviewPeriodSpan,
  OverviewRoleRow,
  buildOverviewTeamSections,
  formatOverviewColumnDate,
  formatOverviewColumnWeekday,
  getOverviewPeriodBounds,
  resolveOverviewColumnLabel,
  shiftOverviewPeriod
} from '../../utils/planningOverviewUtils';
import { AppSelect } from '../AppSelect';
import { AppMultiSelect, AppMultiSelectOption } from '../AppMultiSelect';
import { CalendarScope, POLE_ICONS, PlanningTarget } from './planningManagerShared';
import type { OverviewCellSelection } from './PlanningOverviewCellModal';

const TEAM_HEADER_TINTS: Record<MemberGroupColor, string> = {
  blue: 'bg-blue-500/10 dark:bg-blue-500/15 border-blue-500/25 text-blue-900 dark:text-blue-100',
  emerald: 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/25 text-emerald-900 dark:text-emerald-100',
  purple: 'bg-purple-500/10 dark:bg-purple-500/15 border-purple-500/25 text-purple-900 dark:text-purple-100',
  amber: 'bg-amber-500/12 dark:bg-amber-500/15 border-amber-500/30 text-amber-900 dark:text-amber-100',
  rose: 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-500/25 text-rose-900 dark:text-rose-100',
  slate: 'bg-slate-500/10 dark:bg-zinc-500/15 border-slate-400/30 text-slate-900 dark:text-zinc-100'
};

const POLE_STYLES: Record<
  PlanningPole,
  {
    headerBg: string;
    iconText: string;
    chipActive: string;
    entryChip: string;
  }
> = {
  musique: {
    headerBg: 'bg-blue-50/80 dark:bg-blue-950/25 text-blue-900 dark:text-blue-200',
    iconText: 'text-blue-600 dark:text-blue-400',
    chipActive: 'bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300',
    entryChip: 'bg-blue-500/10 text-blue-800 dark:text-blue-200 border-blue-500/20'
  },
  chant: {
    headerBg: 'bg-purple-50/80 dark:bg-purple-950/25 text-purple-900 dark:text-purple-200',
    iconText: 'text-purple-600 dark:text-purple-400',
    chipActive: 'bg-purple-500/15 border-purple-500/40 text-purple-700 dark:text-purple-300',
    entryChip: 'bg-purple-500/10 text-purple-800 dark:text-purple-200 border-purple-500/20'
  },
  regie: {
    headerBg: 'bg-cyan-50/80 dark:bg-cyan-950/25 text-cyan-900 dark:text-cyan-200',
    iconText: 'text-cyan-700 dark:text-cyan-400',
    chipActive: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-800 dark:text-cyan-300',
    entryChip: 'bg-cyan-500/10 text-cyan-900 dark:text-cyan-200 border-cyan-500/20'
  }
};

export interface PlanningOverviewMatrixProps {
  allTargets: PlanningTarget[];
  canFilterMyServices: boolean;
  currentUserUid?: string | null;
  effectiveCalendarScope: CalendarScope;
  eventCategories: string[];
  onSelectCell?: (selection: OverviewCellSelection) => void;
  onSelectTarget: (target: PlanningTarget) => void;
  planningTeams: PlanningTeam[];
  poleMetaMap: Record<PlanningPole, PlanningPoleMeta>;
  setCalendarScope: React.Dispatch<React.SetStateAction<CalendarScope>>;
  todayIso: string;
  todayM: number;
  todayY: number;
  usersByUid: Map<string, UserProfile>;
}

export const PlanningOverviewMatrix: React.FC<PlanningOverviewMatrixProps> = ({
  allTargets,
  canFilterMyServices,
  currentUserUid,
  effectiveCalendarScope,
  eventCategories,
  onSelectCell,
  onSelectTarget,
  planningTeams,
  poleMetaMap,
  setCalendarScope,
  todayIso,
  todayM,
  todayY,
  usersByUid
}) => {
  const [startYear, setStartYear] = useState(todayY);
  const [startMonth, setStartMonth] = useState(todayM);
  const [periodSpan, setPeriodSpan] = useState<OverviewPeriodSpan>(2);
  const [hideEmptyRows, setHideEmptyRows] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [eventTypeFilters, setEventTypeFilters] = useState<PlanningEventType[]>([]);
  const [eventCategoryFilters, setEventCategoryFilters] = useState<string[]>([]);
  const [teamFilters, setTeamFilters] = useState<string[]>([]);
  const [poleFilters, setPoleFilters] = useState<PlanningPole[]>([]);
  const [collapsedPoleKeys, setCollapsedPoleKeys] = useState<Record<string, boolean>>({});
  const [collapsedTeamIds, setCollapsedTeamIds] = useState<Record<string, boolean>>({});

  const periodBounds = useMemo(
    () => getOverviewPeriodBounds(startYear, startMonth, periodSpan),
    [startYear, startMonth, periodSpan]
  );

  const { sections, filteredTargetCount, filteredDateCount, hasUncategorizedInPeriod } = useMemo(
    () =>
      buildOverviewTeamSections({
        targets: allTargets,
        planningTeams,
        poleMetaMap,
        usersByUid,
        startIso: periodBounds.startIso,
        endIso: periodBounds.endIso,
        eventTypeFilters,
        eventCategoryFilters,
        teamFilters,
        poleFilters,
        searchQuery,
        onlyMine: effectiveCalendarScope === 'mine',
        currentUserUid,
        hideEmptyRows
      }),
    [
      allTargets,
      planningTeams,
      poleMetaMap,
      usersByUid,
      periodBounds.startIso,
      periodBounds.endIso,
      eventTypeFilters,
      eventCategoryFilters,
      teamFilters,
      poleFilters,
      searchQuery,
      effectiveCalendarScope,
      currentUserUid,
      hideEmptyRows
    ]
  );

  const eventTypeOptions: AppMultiSelectOption[] = useMemo(
    () => [
      { value: 'louange', label: 'Louange', dotClass: 'bg-blue-500' },
      { value: 'repetition', label: 'Répétitions', dotClass: 'bg-amber-500' }
    ],
    []
  );

  const eventCategoryOptions: AppMultiSelectOption[] = useMemo(() => {
    const known = new Map<string, string>();
    for (const cat of eventCategories) {
      const clean = cat.trim();
      if (clean && !known.has(clean.toLowerCase())) {
        known.set(clean.toLowerCase(), clean);
      }
    }
    for (const t of allTargets) {
      const clean = (t.assignment?.eventCategory || '').trim();
      if (clean && !known.has(clean.toLowerCase())) {
        known.set(clean.toLowerCase(), clean);
      }
    }
    const opts: AppMultiSelectOption[] = Array.from(known.values()).map(label => ({
      value: label,
      label
    }));
    if (hasUncategorizedInPeriod || eventCategoryFilters.includes(OVERVIEW_NO_CATEGORY_VALUE)) {
      opts.push({ value: OVERVIEW_NO_CATEGORY_VALUE, label: 'Sans catégorie' });
    }
    return opts;
  }, [eventCategories, allTargets, hasUncategorizedInPeriod, eventCategoryFilters]);

  const teamOptions: AppMultiSelectOption[] = useMemo(() => {
    const opts: AppMultiSelectOption[] = planningTeams.map(t => ({
      value: t.id,
      label: t.name,
      dotClass: MEMBER_GROUP_COLORS[normalizeMemberGroupColor(t.color)].dotClass
    }));
    if (allTargets.some(t => !t.assignment?.teamPresetId && !(t.assignment?.teamPresetIds?.length))) {
      opts.push({ value: OVERVIEW_NO_TEAM_ID, label: 'Sans équipe' });
    }
    return opts;
  }, [planningTeams, allTargets]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    eventTypeFilters.length > 0 ||
    eventCategoryFilters.length > 0 ||
    teamFilters.length > 0 ||
    poleFilters.length > 0 ||
    effectiveCalendarScope === 'mine';

  const resetFilters = () => {
    setSearchQuery('');
    setEventTypeFilters([]);
    setEventCategoryFilters([]);
    setTeamFilters([]);
    setPoleFilters([]);
    if (canFilterMyServices) setCalendarScope('all');
  };

  const handleShiftPeriod = (delta: number) => {
    const next = shiftOverviewPeriod(startYear, startMonth, delta);
    setStartYear(next.year);
    setStartMonth(next.month);
  };

  const handleGoToday = () => {
    setStartYear(todayY);
    setStartMonth(todayM);
  };

  const togglePoleCollapsed = (sectionId: string, pole: PlanningPole) => {
    const key = `${sectionId}::${pole}`;
    setCollapsedPoleKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleTeamCollapsed = (teamId: string) => {
    setCollapsedTeamIds(prev => ({ ...prev, [teamId]: !prev[teamId] }));
  };

  return (
    <div className="space-y-4">
      {/* Period & Filter Toolbar */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-[#1E1E24]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-300 dark:border-[#2A2A30] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => handleShiftPeriod(-periodSpan)}
                className="p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer"
                aria-label="Période précédente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap min-w-[155px] sm:min-w-[205px] text-center">
                {periodBounds.label}
              </span>
              <button
                type="button"
                onClick={() => handleShiftPeriod(periodSpan)}
                className="p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer"
                aria-label="Période suivante"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoToday}
              className="px-2.5 py-1.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] hover:border-slate-300 dark:hover:border-[#3A3A46] text-xs font-semibold text-slate-700 dark:text-gray-200 cursor-pointer whitespace-nowrap"
            >
              Aujourd'hui
            </button>

            <div className="w-[116px] shrink-0">
              <AppSelect
                value={String(periodSpan)}
                onChange={(val) => {
                  const next = Number(val) as OverviewPeriodSpan;
                  if (OVERVIEW_PERIOD_SPAN_OPTIONS.includes(next)) {
                    setPeriodSpan(next);
                  }
                }}
                options={OVERVIEW_PERIOD_SPAN_OPTIONS.map(span => ({
                  value: String(span),
                  label: `${span} mois`
                }))}
                ariaLabel="Nombre de mois à afficher"
                searchable={false}
                size="sm"
                menuMinWidth={128}
                triggerClassName="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] hover:border-slate-300 dark:hover:border-[#3A3A46] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-gray-100 tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canFilterMyServices && (
              <div className="flex items-center bg-[#F4F6F9] dark:bg-[#17171C] p-0.5 rounded-lg border border-slate-200 dark:border-[#2A2A32]">
                <button
                  type="button"
                  onClick={() => setCalendarScope('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveCalendarScope === 'all'
                      ? 'bg-white dark:bg-[#24242C] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Tout
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarScope('mine')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveCalendarScope === 'mine'
                      ? 'bg-white dark:bg-[#24242C] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Mes services
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setHideEmptyRows(v => !v)}
              aria-pressed={hideEmptyRows}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                hideEmptyRows
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-slate-300 dark:border-[#34343E] text-slate-800 dark:text-gray-200'
                  : 'bg-white dark:bg-[#141418] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title={hideEmptyRows ? 'Afficher aussi les rôles vides' : 'Masquer les rôles vides'}
            >
              {hideEmptyRows ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{hideEmptyRows ? 'Lignes vides masquées' : 'Toutes les lignes'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.stopPropagation();
                  setSearchQuery('');
                }
              }}
              aria-label="Rechercher un événement, un membre ou un rôle"
              placeholder="Rechercher un événement, un membre, un rôle..."
              className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded bg-slate-200/80 dark:bg-[#25252E] border border-slate-300 dark:border-[#3A3A46] text-slate-500 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 shrink-0">
            <div className="lg:w-44">
              <AppMultiSelect
                selectedValues={eventTypeFilters}
                onToggleValue={value =>
                  setEventTypeFilters(prev =>
                    toggleMultiFilterValue(prev, value as PlanningEventType)
                  )
                }
                onClearAll={() => setEventTypeFilters([])}
                options={eventTypeOptions}
                allLabel="Tous les types"
                multipleLabel="Types"
                ariaLabel="Filtrer par type d'événement"
                menuLabel="Type d'événement"
                searchable={false}
                menuMinWidth={220}
              />
            </div>

            <div className="lg:w-48">
              <AppMultiSelect
                selectedValues={eventCategoryFilters}
                onToggleValue={value =>
                  setEventCategoryFilters(prev =>
                    toggleMultiFilterValue(
                      prev,
                      value,
                      (a, b) => a.toLowerCase() === b.toLowerCase()
                    )
                  )
                }
                onClearAll={() => setEventCategoryFilters([])}
                options={eventCategoryOptions}
                allLabel="Toutes catégories"
                multipleLabel="Catégories"
                ariaLabel="Filtrer par catégorie d'événement"
                menuLabel="Catégories"
                menuMinWidth={240}
              />
            </div>

            {teamOptions.length > 0 && (
              <div className="lg:w-48">
                <AppMultiSelect
                  selectedValues={teamFilters}
                  onToggleValue={value =>
                    setTeamFilters(prev => toggleMultiFilterValue(prev, value))
                  }
                  onClearAll={() => setTeamFilters([])}
                  options={teamOptions}
                  allLabel="Toutes les équipes"
                  multipleLabel="Équipes"
                  ariaLabel="Filtrer par équipes"
                  menuLabel="Équipes"
                  menuAlign="right"
                  menuMinWidth={240}
                />
              </div>
            )}
          </div>
        </div>

        {/* Quick pole filter chips + summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400 mr-1">
              Pôles :
            </span>
            {PLANNING_POLE_ORDER.map(pole => {
              const PoleIcon = POLE_ICONS[pole];
              const isSelected = poleFilters.includes(pole);
              const style = POLE_STYLES[pole];
              return (
                <button
                  key={pole}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPoleFilters(prev => toggleMultiFilterValue(prev, pole))}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSelected
                      ? style.chipActive
                      : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <PoleIcon className={`w-3 h-3 ${isSelected ? '' : style.iconText}`} />
                  <span>{poleMetaMap[pole].label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {filteredTargetCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                {filteredTargetCount} événement{filteredTargetCount > 1 ? 's' : ''} · {filteredDateCount} jour{filteredDateCount > 1 ? 's' : ''}
              </span>
            )}
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                Réinitialiser
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Team Overview Matrix Sections */}
      {sections.length === 0 ? (
        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-10 text-center space-y-2.5">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
            Aucun événement sur {periodBounds.label}
          </p>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Changez de période ou ajustez les filtres de type d'événement.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map(section => {
            const colorKey = normalizeMemberGroupColor(section.color);
            const hasTeamColor = Boolean(section.color);
            const headerTint = hasTeamColor
              ? TEAM_HEADER_TINTS[colorKey]
              : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#25252C] text-slate-900 dark:text-gray-100';
            const dotClass = hasTeamColor ? MEMBER_GROUP_COLORS[colorKey].dotClass : null;
            const isTeamCollapsed = Boolean(collapsedTeamIds[section.id]);

            // Track which target indices start a new date or new month
            const dateBoundaryByTargetId = new Map<string, { isNewDate: boolean; isNewMonth: boolean }>();
            section.targets.forEach((t, idx) => {
              const prev = idx > 0 ? section.targets[idx - 1] : null;
              const isNewDate = prev !== null && prev.date !== t.date;
              const isNewMonth = prev !== null && prev.date.slice(0, 7) !== t.date.slice(0, 7);
              dateBoundaryByTargetId.set(t.id, { isNewDate, isNewMonth });
            });

            // Group rows by pole for clean labeled sub-headers
            const rowsByPole = new Map<PlanningPole, OverviewRoleRow[]>();
            for (const row of section.rows) {
              const list = rowsByPole.get(row.pole) || [];
              list.push(row);
              rowsByPole.set(row.pole, list);
            }
            const visiblePoles = PLANNING_POLE_ORDER.filter(p => (rowsByPole.get(p)?.length || 0) > 0);

            return (
              <div
                key={section.id}
                className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => sections.length > 1 && toggleTeamCollapsed(section.id)}
                  className={`w-full px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-left ${headerTint} ${
                    sections.length > 1 ? 'cursor-pointer hover:brightness-95 dark:hover:brightness-110 transition-all' : 'cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {sections.length > 1 && (
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 opacity-70 transition-transform ${
                          isTeamCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                    )}
                    {dotClass ? (
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
                    ) : (
                      <Users className="w-4 h-4 text-slate-500 dark:text-gray-400 shrink-0" />
                    )}
                    <h3 className="text-xs sm:text-sm font-bold truncate">{section.name}</h3>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0">
                    <span className="opacity-85">
                      {section.targets.length} évén. · {section.uniqueDateCount} j.
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        section.assignedSlotCount > 0
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-500/15 text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {section.filledTargetCount}/{section.targets.length} remplis
                    </span>
                  </div>
                </button>

                {!isTeamCollapsed && (
                  section.rows.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400 space-y-2.5">
                      <p>
                        {poleFilters.length > 0
                          ? 'Aucune affectation pour les pôles sélectionnés sur ces dates.'
                          : 'Aucune affectation enregistrée sur ces dates.'}
                      </p>
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {section.targets.slice(0, 12).map(target => (
                          <button
                            key={target.id}
                            type="button"
                            onClick={() => onSelectTarget(target)}
                            className="px-2.5 py-1 rounded-md bg-[#F4F6F9] dark:bg-[#18181D] border border-slate-200 dark:border-[#2A2A32] hover:border-blue-500/50 text-[11px] font-semibold text-slate-700 dark:text-gray-200 cursor-pointer tabular-nums"
                          >
                            {formatOverviewColumnDate(target.date)} · {resolveOverviewColumnLabel(target)}
                          </button>
                        ))}
                        {section.targets.length > 12 && (
                          <span className="px-2 py-1 text-[11px] text-slate-400">
                            +{section.targets.length - 12} autres
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-auto max-h-[70vh]">
                      <table className="table-fixed w-auto text-left text-xs border-separate border-spacing-0">
                        <colgroup>
                          <col className="w-[168px] sm:w-[196px]" />
                          {section.targets.map(target => (
                            <col key={target.id} className="w-[150px]" />
                          ))}
                        </colgroup>
                        <thead className="sticky top-0 z-20">
                          {/* Row 1: Grouped unique dates */}
                          <tr>
                            <th
                              rowSpan={2}
                              className="py-2.5 px-3 sm:px-4 font-bold text-slate-700 dark:text-gray-200 sticky left-0 z-30 bg-[#F4F6F9] dark:bg-[#16161B] border-b border-r border-slate-200 dark:border-[#26262F] w-[168px] min-w-[168px] max-w-[168px] sm:w-[196px] sm:min-w-[196px] sm:max-w-[196px] align-bottom shadow-[2px_0_8px_-2px_rgba(15,23,42,0.12)] dark:shadow-[2px_0_10px_-2px_rgba(0,0,0,0.45)]"
                            >
                              Rôle / Poste
                            </th>
                            {section.dateGroups.map((group, gIdx) => {
                              const isToday = group.date === todayIso;
                              const isLastGroup = gIdx === section.dateGroups.length - 1;
                              const leftBorder = group.isNewMonth
                                ? 'border-l-2 border-l-blue-500/55 dark:border-l-blue-400/55'
                                : gIdx > 0
                                ? 'border-l-2 border-l-slate-300 dark:border-l-[#32323D]'
                                : 'border-l border-l-slate-200 dark:border-l-[#24242C]';
                              const rightBorder = isLastGroup
                                ? 'border-r border-r-slate-200 dark:border-r-[#26262F]'
                                : '';
                              return (
                                <th
                                  key={group.date}
                                  colSpan={group.targetCount}
                                  scope="colgroup"
                                  className={`py-1.5 px-2 text-center border-b border-slate-200 dark:border-[#26262F] whitespace-nowrap ${leftBorder} ${rightBorder} ${
                                    isToday
                                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                      : 'bg-[#F4F6F9] dark:bg-[#16161B] text-slate-800 dark:text-gray-100'
                                  }`}
                                >
                                  <div className="inline-flex items-center justify-center gap-1.5 tabular-nums">
                                    {group.isNewMonth && (
                                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                        {group.monthShortLabel}
                                      </span>
                                    )}
                                    <span className="text-[10px] uppercase font-semibold opacity-70">
                                      {formatOverviewColumnWeekday(group.date)}
                                    </span>
                                    <span className="text-xs font-bold">
                                      {formatOverviewColumnDate(group.date)}
                                    </span>
                                    {isToday && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" title="Aujourd'hui" />
                                    )}
                                  </div>
                                </th>
                              );
                            })}
                          </tr>

                          {/* Row 2: Individual events under each date */}
                          <tr>
                            {section.targets.map((target, tIdx) => {
                              const isRep = target.eventType === 'repetition';
                              const isToday = target.date === todayIso;
                              const isLastCol = tIdx === section.targets.length - 1;
                              const isUserOnTarget = Boolean(
                                currentUserUid && target.slots.some(s => s.uid === currentUserUid)
                              );
                              const category = (target.assignment?.eventCategory || '').trim();
                              const serviceTime = (target.assignment?.serviceTime || '').trim();
                              const colLabel = resolveOverviewColumnLabel(target);
                              const boundary = dateBoundaryByTargetId.get(target.id);
                              const leftBorder = boundary?.isNewMonth
                                ? 'border-l-2 border-l-blue-500/55 dark:border-l-blue-400/55'
                                : boundary?.isNewDate
                                ? 'border-l-2 border-l-slate-300 dark:border-l-[#32323D]'
                                : tIdx > 0
                                ? 'border-l border-l-slate-200/80 dark:border-l-[#24242C]'
                                : 'border-l border-l-slate-200 dark:border-[#24242C]';
                              const rightBorder = isLastCol
                                ? 'border-r border-r-slate-200 dark:border-r-[#26262F]'
                                : '';

                              return (
                                <th
                                  key={target.id}
                                  className={`p-0 border-b border-slate-200 dark:border-[#26262F] w-[150px] min-w-[150px] max-w-[150px] align-top ${leftBorder} ${rightBorder} ${
                                    isToday
                                      ? 'bg-blue-50/70 dark:bg-blue-950/25'
                                      : 'bg-[#F8FAFC] dark:bg-[#131317]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => onSelectTarget(target)}
                                    className={`w-full h-full px-2 py-1.5 text-center hover:bg-blue-500/10 transition-colors cursor-pointer space-y-0.5 ${
                                      isUserOnTarget ? 'bg-blue-500/8' : ''
                                    }`}
                                    title={`${colLabel}${serviceTime ? ` · ${serviceTime}` : ''}${category ? ` (${category})` : ''} — Ouvrir le détail`}
                                  >
                                    <div className="text-[11px] font-semibold truncate max-w-[134px] mx-auto flex items-center justify-center gap-1">
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          isRep ? 'bg-amber-500' : 'bg-blue-500/70'
                                        }`}
                                      />
                                      <span
                                        className={
                                          isRep
                                            ? 'text-amber-700 dark:text-amber-300 truncate'
                                            : 'text-slate-700 dark:text-gray-200 truncate'
                                        }
                                      >
                                        {colLabel}
                                      </span>
                                    </div>
                                    <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-gray-400 truncate max-w-[134px] mx-auto">
                                      {serviceTime || category || (isRep ? 'Répétition' : '\u00A0')}
                                    </div>
                                  </button>
                                </th>
                              );
                            })}
                          </tr>
                        </thead>

                        <tbody>
                          {visiblePoles.map(pole => {
                            const poleRows = rowsByPole.get(pole) || [];
                            const poleKey = `${section.id}::${pole}`;
                            const isPoleCollapsed = Boolean(collapsedPoleKeys[poleKey]);
                            const PoleIcon = POLE_ICONS[pole];
                            const style = POLE_STYLES[pole];
                            const poleAssignedCount = poleRows.reduce((acc, row) => {
                              let sum = 0;
                              row.cellsByTargetId.forEach(list => {
                                sum += list.length;
                              });
                              return acc + sum;
                            }, 0);

                            return (
                              <React.Fragment key={poleKey}>
                                {/* Pole section header row */}
                                <tr>
                                  <th
                                    colSpan={section.targets.length + 1}
                                    scope="colgroup"
                                    className={`p-0 border-b border-r border-slate-200 dark:border-[#24242D] ${style.headerBg}`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => togglePoleCollapsed(section.id, pole)}
                                      className="sticky left-0 inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 text-[11px] font-bold tracking-wide uppercase cursor-pointer whitespace-nowrap"
                                    >
                                      <ChevronDown
                                        className={`w-3.5 h-3.5 transition-transform ${
                                          isPoleCollapsed ? '-rotate-90' : ''
                                        }`}
                                      />
                                      <PoleIcon className={`w-3.5 h-3.5 ${style.iconText}`} />
                                      <span>{poleMetaMap[pole].label}</span>
                                      <span className="text-[10px] font-mono tabular-nums font-medium opacity-70 normal-case">
                                        {poleRows.length} rôle{poleRows.length > 1 ? 's' : ''}
                                        {poleAssignedCount > 0 ? ` · ${poleAssignedCount} assign.` : ''}
                                      </span>
                                    </button>
                                  </th>
                                </tr>

                                {!isPoleCollapsed &&
                                  poleRows.map((row, rIdx) => {
                                    const isStriped = rIdx % 2 === 1;
                                    const rowBgClass = isStriped
                                      ? 'bg-slate-50/60 dark:bg-[#141418]'
                                      : 'bg-white dark:bg-[#111112]';

                                    return (
                                      <tr
                                        key={row.key}
                                        className={`group ${rowBgClass} hover:bg-blue-50/40 dark:hover:bg-[#18181F] transition-colors`}
                                      >
                                        <th
                                          scope="row"
                                          className={`py-2 px-3 sm:px-4 font-medium text-slate-800 dark:text-gray-200 sticky left-0 z-10 border-b border-r border-slate-200/80 dark:border-[#202027] w-[168px] min-w-[168px] max-w-[168px] sm:w-[196px] sm:min-w-[196px] sm:max-w-[196px] shadow-[2px_0_8px_-2px_rgba(15,23,42,0.08)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)] ${rowBgClass} group-hover:bg-blue-50/60 dark:group-hover:bg-[#18181F] transition-colors`}
                                        >
                                          <div className="truncate" title={row.roleLabel}>{row.roleLabel}</div>
                                        </th>
                                        {section.targets.map((target, tIdx) => {
                                          const entries = row.cellsByTargetId.get(target.id) || [];
                                          const hasCurrentUser = entries.some(e => e.isCurrentUser);
                                          const isToday = target.date === todayIso;
                                          const isLastCol = tIdx === section.targets.length - 1;
                                          const boundary = dateBoundaryByTargetId.get(target.id);
                                          const leftBorder = boundary?.isNewMonth
                                            ? 'border-l-2 border-l-blue-500/40 dark:border-l-blue-400/40'
                                            : boundary?.isNewDate
                                            ? 'border-l-2 border-l-slate-200 dark:border-l-[#2C2C36]'
                                            : tIdx > 0
                                            ? 'border-l border-l-slate-200/60 dark:border-l-[#1D1D23]'
                                            : 'border-l border-l-slate-200/60 dark:border-l-[#1D1D23]';
                                          const rightBorder = isLastCol
                                            ? 'border-r border-r-slate-200 dark:border-r-[#26262F]'
                                            : '';
                                          const tooltip = entries
                                            .map(e => {
                                              const suffix = e.isDeclined ? ' (refusé)' : '';
                                              return `${e.fullName}${suffix}${e.slot.note ? ` — ${e.slot.note}` : ''}`;
                                            })
                                            .join('\n');

                                          return (
                                            <td
                                              key={target.id}
                                              className={`p-0 border-b border-slate-200/70 dark:border-[#1E1E24] w-[150px] min-w-[150px] max-w-[150px] text-center align-middle ${leftBorder} ${rightBorder} ${
                                                hasCurrentUser
                                                  ? 'bg-blue-500/12'
                                                  : isToday
                                                  ? 'bg-blue-50/30 dark:bg-blue-950/12'
                                                  : ''
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  if (onSelectCell) {
                                                    onSelectCell({
                                                      target,
                                                      sectionId: section.id,
                                                      sectionName: section.name,
                                                      sectionColor: section.color,
                                                      pole,
                                                      roleLabel: row.roleLabel
                                                    });
                                                  } else {
                                                    onSelectTarget(target);
                                                  }
                                                }}
                                                title={
                                                  onSelectCell
                                                    ? `${tooltip ? `${tooltip}\n` : `${row.roleLabel} — ${resolveOverviewColumnLabel(target)} (Non assigné)\n`}Cliquer pour assigner ou relancer`
                                                    : tooltip || `${row.roleLabel} — ${resolveOverviewColumnLabel(target)} (Non assigné)`
                                                }
                                                className="w-full h-full min-h-[34px] px-1.5 py-1 text-center hover:bg-blue-500/10 transition-colors cursor-pointer"
                                              >
                                                {entries.length === 0 ? (
                                                  <span className="text-slate-300/70 dark:text-zinc-800 select-none text-[11px]">
                                                    ·
                                                  </span>
                                                ) : (
                                                  <span className="inline-flex flex-wrap items-center justify-center gap-1 leading-tight max-w-full">
                                                    {entries.map(entry => (
                                                      <span
                                                        key={entry.slot.id}
                                                        className={`px-1.5 py-0.5 rounded border text-[11px] max-w-[132px] truncate ${
                                                          entry.isDeclined
                                                            ? 'line-through bg-rose-500/10 border-rose-500/30 text-rose-700/85 dark:text-rose-300/85'
                                                            : entry.isCurrentUser
                                                            ? 'font-bold bg-blue-600/15 border-blue-500/40 text-blue-700 dark:text-blue-200'
                                                            : `font-medium ${style.entryChip}`
                                                        }`}
                                                      >
                                                        {entry.shortName}
                                                      </span>
                                                    ))}
                                                  </span>
                                                )}
                                              </button>
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    );
                                  })}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
