import { PlanningAssignment, PlanningEventType, PlanningPole, PlanningSlot, PlanningTeam, UserProfile } from '../types';
import { formatMemberDisplayName, resolveMemberDisplayNameByUid, splitMemberNameParts } from './memberNameUtils';
import {
  PLANNING_POLE_ORDER,
  PlanningPoleMeta,
  isSkillLabelMatch,
  isValidIsoDate,
  normalizePlanningEventType,
  resolveAssignmentTeams
} from './planningUtils';
import { includesAllTokensIgnoreAccents } from './songSearchUtils';

export type OverviewPeriodSpan = 1 | 2 | 3 | 6 | 12;

export const OVERVIEW_PERIOD_SPAN_OPTIONS: readonly OverviewPeriodSpan[] = [1, 2, 3, 6, 12];

export const OVERVIEW_NO_TEAM_ID = '__no_team__';
export const OVERVIEW_NO_CATEGORY_VALUE = '__no_category__';

const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

export interface OverviewTargetLike {
  id: string;
  title: string;
  date: string;
  hasValidDate: boolean;
  eventType: PlanningEventType;
  assignment?: PlanningAssignment;
  slots: PlanningSlot[];
}

export interface OverviewCellEntry {
  slot: PlanningSlot;
  fullName: string;
  shortName: string;
  isCurrentUser: boolean;
  isDeclined: boolean;
}

export interface OverviewRoleRow {
  key: string;
  pole: PlanningPole;
  roleLabel: string;
  cellsByTargetId: Map<string, OverviewCellEntry[]>;
}

const MONTH_SHORT_FR = [
  'Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin',
  'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'
];

export interface OverviewDateGroup {
  date: string;
  monthKey: string;
  monthShortLabel: string;
  targetCount: number;
  isNewMonth: boolean;
}

export interface OverviewTeamSection<T extends OverviewTargetLike = OverviewTargetLike> {
  id: string;
  name: string;
  color: string | null;
  targets: T[];
  dateGroups: OverviewDateGroup[];
  uniqueDateCount: number;
  assignedSlotCount: number;
  filledTargetCount: number;
  rows: OverviewRoleRow[];
  hasAnySlot: boolean;
}

export interface OverviewPeriodBounds {
  startIso: string;
  endIso: string;
  label: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function shiftOverviewPeriod(
  year: number,
  monthZeroIndexed: number,
  deltaMonths: number
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, monthZeroIndexed + deltaMonths, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

export function getOverviewPeriodBounds(
  startYear: number,
  startMonthZeroIndexed: number,
  span: OverviewPeriodSpan
): OverviewPeriodBounds {
  const startDt = new Date(Date.UTC(startYear, startMonthZeroIndexed, 1));
  const endDt = new Date(Date.UTC(startYear, startMonthZeroIndexed + span, 0));
  const startIso = `${startDt.getUTCFullYear()}-${pad2(startDt.getUTCMonth() + 1)}-01`;
  const endIso = `${endDt.getUTCFullYear()}-${pad2(endDt.getUTCMonth() + 1)}-${pad2(endDt.getUTCDate())}`;

  const startMonthLabel = MONTH_NAMES_FR[startDt.getUTCMonth()];
  if (span === 1) {
    return {
      startIso,
      endIso,
      label: `${startMonthLabel} ${startDt.getUTCFullYear()}`
    };
  }

  const endMonthLabel = MONTH_NAMES_FR[endDt.getUTCMonth()];
  const separator = span === 2 ? ' / ' : ' – ';
  const label = startDt.getUTCFullYear() === endDt.getUTCFullYear()
    ? `${startMonthLabel}${separator}${endMonthLabel} ${endDt.getUTCFullYear()}`
    : `${startMonthLabel} ${startDt.getUTCFullYear()}${separator}${endMonthLabel} ${endDt.getUTCFullYear()}`;

  return { startIso, endIso, label };
}

export function formatOverviewColumnDate(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export function formatOverviewColumnWeekday(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
}

export function formatOverviewMonthShort(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return '';
  const [, m] = dateStr.split('-').map(Number);
  return MONTH_SHORT_FR[m - 1] || '';
}

function normalizeSortTime(value?: string | null): string {
  const clean = (value || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${pad2(Number(match[1]))}:${match[2]}`;
}

export function compareOverviewTargets(a: OverviewTargetLike, b: OverviewTargetLike): number {
  const dateCmp = a.date.localeCompare(b.date);
  if (dateCmp !== 0) return dateCmp;

  const serviceA = normalizeSortTime(a.assignment?.serviceTime);
  const serviceB = normalizeSortTime(b.assignment?.serviceTime);
  if (serviceA && serviceB && serviceA !== serviceB) return serviceA.localeCompare(serviceB);
  if (serviceA !== serviceB) return serviceA ? -1 : 1;

  const callA = normalizeSortTime(a.assignment?.callTime);
  const callB = normalizeSortTime(b.assignment?.callTime);
  if (callA && callB && callA !== callB) return callA.localeCompare(callB);
  if (callA !== callB) return callA ? -1 : 1;

  if (a.eventType !== b.eventType) return a.eventType === 'louange' ? -1 : 1;
  return a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
}

export function buildOverviewDateGroups(targets: OverviewTargetLike[]): OverviewDateGroup[] {
  const groups: OverviewDateGroup[] = [];
  let prevMonthKey = '';
  for (const target of targets) {
    const monthKey = target.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.date === target.date) {
      last.targetCount += 1;
      continue;
    }
    const isNewMonth = prevMonthKey !== '' && monthKey !== prevMonthKey;
    groups.push({
      date: target.date,
      monthKey,
      monthShortLabel: formatOverviewMonthShort(target.date),
      targetCount: 1,
      isNewMonth
    });
    prevMonthKey = monthKey;
  }
  return groups;
}

export function resolveOverviewColumnLabel(target: OverviewTargetLike): string {
  const title = (target.title || '').trim();
  if (title) return title;
  const cat = (target.assignment?.eventCategory || '').trim();
  if (cat) return cat;
  return target.eventType === 'repetition' ? 'Répétition' : 'Louange';
}

export function formatOverviewShortName(
  slot: PlanningSlot,
  usersByUid?: Map<string, UserProfile>
): string {
  const fullName = resolveMemberDisplayNameByUid(
    slot.uid,
    usersByUid,
    slot.memberName,
    slot.memberName || 'Membre'
  );
  const linkedUser = slot.uid ? usersByUid?.get(slot.uid) : undefined;
  const parts = linkedUser ? splitMemberNameParts(linkedUser) : splitMemberNameParts(fullName);
  const first = (parts.firstName || '').trim();
  if (first) return first;
  return formatMemberDisplayName(fullName, slot.memberName || 'Membre');
}

function resolveCanonicalRoleLabel(
  pole: PlanningPole,
  rawLabel: string,
  catalogRoles: string[],
  existingRoles: string[]
): string {
  const clean = (rawLabel || '').trim() || 'Autre';
  for (const r of catalogRoles) {
    if (isSkillLabelMatch(clean, r)) return r;
  }
  for (const r of existingRoles) {
    if (isSkillLabelMatch(clean, r)) return r;
  }
  void pole;
  return clean;
}

export interface BuildOverviewSectionsOptions<T extends OverviewTargetLike> {
  targets: T[];
  planningTeams: PlanningTeam[];
  poleMetaMap: Record<PlanningPole, Pick<PlanningPoleMeta, 'suggestedRoles'>>;
  usersByUid?: Map<string, UserProfile>;
  startIso: string;
  endIso: string;
  eventTypeFilters: PlanningEventType[];
  eventCategoryFilters: string[];
  teamFilters: string[];
  poleFilters?: PlanningPole[];
  searchQuery: string;
  onlyMine: boolean;
  currentUserUid?: string | null;
  hideEmptyRows: boolean;
}

export function buildOverviewTeamSections<T extends OverviewTargetLike>(
  options: BuildOverviewSectionsOptions<T>
): {
  sections: OverviewTeamSection<T>[];
  filteredTargetCount: number;
  filteredDateCount: number;
  hasUncategorizedInPeriod: boolean;
} {
  const {
    targets,
    planningTeams,
    poleMetaMap,
    usersByUid,
    startIso,
    endIso,
    eventTypeFilters,
    eventCategoryFilters,
    teamFilters,
    poleFilters = [],
    searchQuery,
    onlyMine,
    currentUserUid,
    hideEmptyRows
  } = options;

  const activeCategorySet = new Set(eventCategoryFilters.map(c => c.trim().toLowerCase()));
  const activeTypeSet = new Set(eventTypeFilters);
  const activeTeamSet = new Set(teamFilters);
  const activePoleSet = new Set(poleFilters);
  const query = searchQuery.trim();

  const inPeriodTargets = targets.filter(t => t.hasValidDate && t.date >= startIso && t.date <= endIso);
  const hasUncategorizedInPeriod = inPeriodTargets.some(
    t => !(t.assignment?.eventCategory || '').trim()
  );

  const filteredTargets = inPeriodTargets
    .filter(t => {
      if (activeTypeSet.size > 0 && !activeTypeSet.has(normalizePlanningEventType(t.eventType))) {
        return false;
      }

      if (activeCategorySet.size > 0) {
        const rawCat = (t.assignment?.eventCategory || '').trim().toLowerCase();
        const matchesCat = rawCat
          ? activeCategorySet.has(rawCat)
          : activeCategorySet.has(OVERVIEW_NO_CATEGORY_VALUE);
        if (!matchesCat) return false;
      }

      if (onlyMine) {
        if (!currentUserUid) return false;
        if (!t.slots.some(s => s.uid === currentUserUid)) return false;
      }

      if (query) {
        const teamNames = resolveAssignmentTeams(t.assignment, planningTeams).names.join(' ');
        const slotText = t.slots
          .map(s => {
            const name = resolveMemberDisplayNameByUid(s.uid, usersByUid, s.memberName, s.memberName);
            return `${name} ${s.roleLabel}`;
          })
          .join(' ');
        const haystack = [
          t.title,
          t.date,
          t.assignment?.eventCategory || '',
          t.assignment?.location || '',
          teamNames,
          slotText
        ].join(' ');
        if (!includesAllTokensIgnoreAccents(haystack, query)) return false;
      }

      return true;
    })
    .sort(compareOverviewTargets);

  const filteredDateCount = new Set(filteredTargets.map(t => t.date)).size;

  const bucketTargets = new Map<string, T[]>();
  const bucketMeta = new Map<string, { id: string; name: string; color: string | null }>();

  for (const team of planningTeams) {
    bucketMeta.set(team.id, { id: team.id, name: team.name, color: team.color || null });
  }

  for (const target of filteredTargets) {
    const assignedTeams = resolveAssignmentTeams(target.assignment, planningTeams).teams;
    if (assignedTeams.length === 0) {
      if (activeTeamSet.size > 0 && !activeTeamSet.has(OVERVIEW_NO_TEAM_ID)) continue;
      if (!bucketMeta.has(OVERVIEW_NO_TEAM_ID)) {
        bucketMeta.set(OVERVIEW_NO_TEAM_ID, { id: OVERVIEW_NO_TEAM_ID, name: 'Sans équipe', color: null });
      }
      const list = bucketTargets.get(OVERVIEW_NO_TEAM_ID) || [];
      list.push(target);
      bucketTargets.set(OVERVIEW_NO_TEAM_ID, list);
      continue;
    }

    for (const team of assignedTeams) {
      if (activeTeamSet.size > 0 && !activeTeamSet.has(team.id)) continue;
      const list = bucketTargets.get(team.id) || [];
      list.push(target);
      bucketTargets.set(team.id, list);
    }
  }

  const orderedSectionIds = [
    ...planningTeams.map(t => t.id),
    ...(bucketTargets.has(OVERVIEW_NO_TEAM_ID) ? [OVERVIEW_NO_TEAM_ID] : [])
  ];

  const sections: OverviewTeamSection<T>[] = [];

  for (const sectionId of orderedSectionIds) {
    const sectionTargets = bucketTargets.get(sectionId);
    if (!sectionTargets || sectionTargets.length === 0) continue;
    const meta = bucketMeta.get(sectionId);
    if (!meta) continue;

    const rows: OverviewRoleRow[] = [];
    let hasAnySlot = false;
    let assignedSlotCount = 0;
    const filledTargetIds = new Set<string>();

    for (const pole of PLANNING_POLE_ORDER) {
      if (activePoleSet.size > 0 && !activePoleSet.has(pole)) continue;
      const catalogRoles = [...(poleMetaMap[pole]?.suggestedRoles || [])];
      const orderedRoles = [...catalogRoles];
      const rowCells = new Map<string, Map<string, OverviewCellEntry[]>>();

      for (const role of catalogRoles) {
        rowCells.set(role, new Map());
      }

      for (const target of sectionTargets) {
        for (const slot of target.slots || []) {
          if (slot.pole !== pole) continue;
          hasAnySlot = true;
          assignedSlotCount += 1;
          filledTargetIds.add(target.id);
          const canonical = resolveCanonicalRoleLabel(pole, slot.roleLabel, catalogRoles, orderedRoles);
          if (!rowCells.has(canonical)) {
            orderedRoles.push(canonical);
            rowCells.set(canonical, new Map());
          }
          const cellMap = rowCells.get(canonical)!;
          const fullName = resolveMemberDisplayNameByUid(
            slot.uid,
            usersByUid,
            slot.memberName,
            slot.memberName || 'Membre'
          );
          const entry: OverviewCellEntry = {
            slot,
            fullName,
            shortName: formatOverviewShortName(slot, usersByUid),
            isCurrentUser: Boolean(currentUserUid && slot.uid === currentUserUid),
            isDeclined: slot.status === 'declined'
          };
          const list = cellMap.get(target.id) || [];
          list.push(entry);
          cellMap.set(target.id, list);
        }
      }

      for (const roleLabel of orderedRoles) {
        const cellsByTargetId = rowCells.get(roleLabel) || new Map<string, OverviewCellEntry[]>();
        const isEmpty = cellsByTargetId.size === 0;
        if (hideEmptyRows && isEmpty) continue;
        rows.push({
          key: `${pole}::${roleLabel}`,
          pole,
          roleLabel,
          cellsByTargetId
        });
      }
    }

    const dateGroups = buildOverviewDateGroups(sectionTargets);

    sections.push({
      id: meta.id,
      name: meta.name,
      color: meta.color,
      targets: sectionTargets,
      dateGroups,
      uniqueDateCount: dateGroups.length,
      assignedSlotCount,
      filledTargetCount: filledTargetIds.size,
      rows,
      hasAnySlot
    });
  }

  return {
    sections,
    filteredTargetCount: filteredTargets.length,
    filteredDateCount,
    hasUncategorizedInPeriod
  };
}
