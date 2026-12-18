import {
  Group,
  MemberGroupColor,
  PlanningAssignment,
  PlanningPole,
  PlanningTeam,
  UserProfile
} from '../types';
import { resolveMemberAccesses } from './accessUtils';
import { normalizeMemberGroupColor } from './memberGroupsUtils';

export type AnalyticsPoleKey = PlanningPole | 'unassigned';

export interface PoleSeriesMeta {
  key: AnalyticsPoleKey;
  label: string;
  color: string;
  dotClass: string;
  textClass: string;
}

export const ANALYTICS_POLE_SERIES: PoleSeriesMeta[] = [
  {
    key: 'musique',
    label: 'Musique',
    color: '#2563EB',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-600 dark:text-blue-400'
  },
  {
    key: 'chant',
    label: 'Vocaliste',
    color: '#9333EA',
    dotClass: 'bg-purple-600',
    textClass: 'text-purple-600 dark:text-purple-400'
  },
  {
    key: 'regie',
    label: 'Régie',
    color: '#0891B2',
    dotClass: 'bg-cyan-600',
    textClass: 'text-cyan-700 dark:text-cyan-400'
  },
  {
    key: 'unassigned',
    label: 'Non renseigné',
    color: '#94A3B8',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-400'
  }
];

export interface GroupPoleAnalyticsRow {
  groupId: string;
  groupName: string;
  color: MemberGroupColor;
  uniqueMembers: number;
  musique: number;
  chant: number;
  regie: number;
  unassigned: number;
}

export interface PoleDistributionSlice {
  key: AnalyticsPoleKey;
  name: string;
  value: number;
  percentage: number;
  color: string;
  dotClass: string;
  textClass: string;
}

export interface PoleTotals {
  musique: number;
  chant: number;
  regie: number;
  unassigned: number;
}

export interface LibraryGroupsAnalytics {
  totalTeams: number;
  totalLibraryMembers: number;
  teamedUniqueMembers: number;
  unteamedUniqueMembers: number;
  teamRows: GroupPoleAnalyticsRow[];
  teamedPoleTotals: PoleTotals;
  libraryPoleTotals: PoleTotals;
  teamedPieData: PoleDistributionSlice[];
  libraryPieData: PoleDistributionSlice[];
  dominantPoleLabel: string | null;
}

export interface MemberResolvedPoles {
  musique: boolean;
  chant: boolean;
  regie: boolean;
  unassigned: boolean;
}

export function buildAssignedPolesByUid(
  planningAssignments: PlanningAssignment[] = [],
  planningTeams: PlanningTeam[] = []
): Map<string, Set<PlanningPole>> {
  const map = new Map<string, Set<PlanningPole>>();
  const add = (uid: string | null | undefined, pole: PlanningPole) => {
    if (!uid) return;
    const set = map.get(uid) || new Set<PlanningPole>();
    set.add(pole);
    map.set(uid, set);
  };

  for (const team of planningTeams) {
    for (const m of team.members || []) {
      add(m.uid, m.pole);
    }
  }
  for (const pa of planningAssignments) {
    for (const slot of pa.slots || []) {
      add(slot.uid, slot.pole);
    }
  }
  return map;
}

export function resolveMemberActivityPoles(
  user: UserProfile,
  currentGroup: Group | null | undefined,
  assignedPoles?: Set<PlanningPole>
): MemberResolvedPoles {
  const hasInstrument = (user.instruments || []).some(s => s.trim().length > 0);
  const hasVocal =
    (user.vocalRoles || []).some(s => s.trim().length > 0) ||
    Boolean(user.vocalProfile?.voiceType?.trim());
  const hasRegieRole = (user.regieRoles || []).some(s => s.trim().length > 0);
  const accs = resolveMemberAccesses(currentGroup, user.uid, user.role, user.accesses);

  const musique = hasInstrument || Boolean(assignedPoles?.has('musique'));
  const chant = hasVocal || Boolean(assignedPoles?.has('chant'));
  const regie =
    hasRegieRole ||
    Boolean(assignedPoles?.has('regie')) ||
    (!accs.includes('admin') && accs.includes('regie'));

  const unassigned = !musique && !chant && !regie;
  return { musique, chant, regie, unassigned };
}

function buildPieSlices(totals: PoleTotals): PoleDistributionSlice[] {
  const totalTags = totals.musique + totals.chant + totals.regie + totals.unassigned;
  if (totalTags === 0) return [];

  return ANALYTICS_POLE_SERIES
    .map(meta => {
      const value = totals[meta.key];
      return {
        key: meta.key,
        name: meta.label,
        value,
        percentage: Math.round((value / totalTags) * 100),
        color: meta.color,
        dotClass: meta.dotClass,
        textClass: meta.textClass
      };
    })
    .filter(slice => slice.value > 0);
}

function resolveDominantPoleLabel(totals: PoleTotals): string | null {
  const candidates: Array<{ label: string; count: number }> = [
    { label: 'Musique', count: totals.musique },
    { label: 'Vocaliste', count: totals.chant },
    { label: 'Régie', count: totals.regie }
  ].sort((a, b) => b.count - a.count);

  if (candidates[0].count === 0) return null;
  if (candidates[0].count === candidates[1].count) {
    const tied = candidates.filter(c => c.count === candidates[0].count).map(c => c.label);
    return tied.join(' / ');
  }
  return candidates[0].label;
}

export function computeLibraryGroupsAnalytics(params: {
  currentGroup: Group | null | undefined;
  allUsers: UserProfile[];
  planningAssignments?: PlanningAssignment[];
  planningTeams: PlanningTeam[];
}): LibraryGroupsAnalytics {
  const {
    currentGroup,
    allUsers,
    planningAssignments = [],
    planningTeams = []
  } = params;

  const activeUsers = currentGroup
    ? allUsers.filter(
        u =>
          currentGroup.ownerId === u.uid ||
          (currentGroup.members || []).includes(u.uid)
      )
    : allUsers;

  const userByUid = new Map<string, UserProfile>();
  for (const u of activeUsers) {
    userByUid.set(u.uid, u);
  }

  const assignedPolesMap = buildAssignedPolesByUid(planningAssignments, planningTeams);
  const polesByUid = new Map<string, MemberResolvedPoles>();
  const libraryPoleTotals: PoleTotals = { musique: 0, chant: 0, regie: 0, unassigned: 0 };

  for (const u of activeUsers) {
    const resolved = resolveMemberActivityPoles(u, currentGroup, assignedPolesMap.get(u.uid));
    polesByUid.set(u.uid, resolved);
    if (resolved.musique) libraryPoleTotals.musique += 1;
    if (resolved.chant) libraryPoleTotals.chant += 1;
    if (resolved.regie) libraryPoleTotals.regie += 1;
    if (resolved.unassigned) libraryPoleTotals.unassigned += 1;
  }

  const teamedUidSet = new Set<string>();
  const sortedTeams = [...planningTeams].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'fr')
  );

  const teamRows: GroupPoleAnalyticsRow[] = sortedTeams.map(team => {
    const seenInTeam = new Set<string>();
    let musique = 0;
    let chant = 0;
    let regie = 0;
    let unassigned = 0;

    for (const member of team.members || []) {
      const uid = member.uid;
      if (!uid || seenInTeam.has(uid)) continue;
      const user = userByUid.get(uid);
      if (!user) continue;
      seenInTeam.add(uid);
      teamedUidSet.add(uid);

      const poles = polesByUid.get(uid);
      if (!poles) continue;
      if (poles.musique) musique += 1;
      if (poles.chant) chant += 1;
      if (poles.regie) regie += 1;
      if (poles.unassigned) unassigned += 1;
    }

    return {
      groupId: team.id,
      groupName: team.name,
      color: normalizeMemberGroupColor(team.color),
      uniqueMembers: seenInTeam.size,
      musique,
      chant,
      regie,
      unassigned
    };
  });

  const teamedPoleTotals: PoleTotals = { musique: 0, chant: 0, regie: 0, unassigned: 0 };
  for (const uid of teamedUidSet) {
    const poles = polesByUid.get(uid);
    if (!poles) continue;
    if (poles.musique) teamedPoleTotals.musique += 1;
    if (poles.chant) teamedPoleTotals.chant += 1;
    if (poles.regie) teamedPoleTotals.regie += 1;
    if (poles.unassigned) teamedPoleTotals.unassigned += 1;
  }

  const totalLibraryMembers = activeUsers.length;
  const teamedUniqueMembers = teamedUidSet.size;
  const unteamedUniqueMembers = Math.max(0, totalLibraryMembers - teamedUniqueMembers);

  const activeTotalsForDominance =
    teamedUniqueMembers > 0 ? teamedPoleTotals : libraryPoleTotals;

  return {
    totalTeams: sortedTeams.length,
    totalLibraryMembers,
    teamedUniqueMembers,
    unteamedUniqueMembers,
    teamRows,
    teamedPoleTotals,
    libraryPoleTotals,
    teamedPieData: buildPieSlices(teamedPoleTotals),
    libraryPieData: buildPieSlices(libraryPoleTotals),
    dominantPoleLabel: resolveDominantPoleLabel(activeTotalsForDominance)
  };
}
