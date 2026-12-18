import {
  AccessPermission,
  Group,
  PlanningPole,
  PlanningTeam,
  PlanningTeamMember,
  UserProfile
} from '../types';
import { ACCESS_DEFINITIONS, ACCESS_ORDER, formatAccessSummary, resolveMemberAccesses } from './accessUtils';
import { inferPrimaryMemberRoleForTeam } from './memberGroupsUtils';
import { compareMembersByFirstName, formatMemberDisplayName } from './memberNameUtils';
import { PLANNING_POLE_ORDER } from './planningUtils';
import { includesAllTokensIgnoreAccents } from './songSearchUtils';

export type OrgChartMode = 'teams' | 'access';

export interface OrgTeamPoleEntry {
  member: UserProfile;
  teamEntry: PlanningTeamMember;
  displayName: string;
  accesses: AccessPermission[];
  isOwner: boolean;
}

export interface OrgTeamNode {
  team: PlanningTeam;
  poles: Record<PlanningPole, OrgTeamPoleEntry[]>;
  activeCount: number;
  filteredCount: number;
}

export interface OrgUnassignedMember {
  member: UserProfile;
  displayName: string;
  accesses: AccessPermission[];
  isOwner: boolean;
}

export interface OrgTeamsHierarchyData {
  teamNodes: OrgTeamNode[];
  unassignedMembers: OrgUnassignedMember[];
  totalMembers: number;
  totalTeams: number;
  totalUnassigned: number;
}

export interface OrgAccessMemberNode {
  member: UserProfile;
  displayName: string;
  accesses: AccessPermission[];
  isOwner: boolean;
  teams: PlanningTeam[];
}

export interface OrgAccessTier {
  key: AccessPermission;
  label: string;
  shortLabel: string;
  description: string;
  members: OrgAccessMemberNode[];
}

function memberMatchesQuery(
  member: UserProfile,
  displayName: string,
  accesses: AccessPermission[],
  extraTokens: string[],
  searchQuery: string
): boolean {
  const q = searchQuery.trim();
  if (!q) return true;
  const haystack = [
    displayName,
    member.firstName,
    member.lastName,
    member.displayName,
    member.email,
    ...(member.instruments || []),
    ...(member.vocalRoles || []),
    ...(member.regieRoles || []),
    member.vocalProfile?.voiceType,
    formatAccessSummary(accesses),
    ...extraTokens
  ]
    .filter(Boolean)
    .join(' ');
  return includesAllTokensIgnoreAccents(haystack, q);
}

export function buildTeamOrgData(params: {
  allUsers: UserProfile[];
  planningTeams: PlanningTeam[];
  currentGroup?: Group | null;
  searchQuery?: string;
}): OrgTeamsHierarchyData {
  const { allUsers, planningTeams, currentGroup, searchQuery = '' } = params;
  const usersByUid = new Map(allUsers.map(u => [u.uid, u]));
  const assignedUids = new Set<string>();
  const sortedTeams = [...planningTeams].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'fr')
  );

  const teamNodes: OrgTeamNode[] = [];

  for (const team of sortedTeams) {
    const poles: Record<PlanningPole, OrgTeamPoleEntry[]> = {
      musique: [],
      chant: [],
      regie: []
    };
    const activeTeamUids = new Set<string>();
    const filteredTeamUids = new Set<string>();
    const seenPoleUid = new Set<string>();

    for (const entry of team.members || []) {
      const user = entry.uid ? usersByUid.get(entry.uid) : undefined;
      if (!user) continue;
      assignedUids.add(user.uid);
      activeTeamUids.add(user.uid);

      const pole: PlanningPole = PLANNING_POLE_ORDER.includes(entry.pole) ? entry.pole : 'musique';
      const dedupKey = `${pole}:${user.uid}`;
      if (seenPoleUid.has(dedupKey)) continue;
      seenPoleUid.add(dedupKey);

      const displayName = formatMemberDisplayName(user, entry.displayName || 'Membre');
      const accesses = resolveMemberAccesses(currentGroup, user.uid, user.role, user.accesses);
      const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === user.uid);

      if (
        !memberMatchesQuery(
          user,
          displayName,
          accesses,
          [team.name, entry.roleLabel, pole],
          searchQuery
        )
      ) {
        continue;
      }

      filteredTeamUids.add(user.uid);
      poles[pole].push({
        member: user,
        teamEntry: {
          ...entry,
          pole,
          displayName
        },
        displayName,
        accesses,
        isOwner
      });
    }

    for (const pole of PLANNING_POLE_ORDER) {
      poles[pole].sort((a, b) => compareMembersByFirstName(a.member, b.member));
    }

    const teamNameMatches = searchQuery.trim()
      ? includesAllTokensIgnoreAccents(`${team.name} ${team.description || ''}`, searchQuery)
      : true;

    if (searchQuery.trim() && filteredTeamUids.size === 0 && !teamNameMatches) {
      continue;
    }

    teamNodes.push({
      team,
      poles,
      activeCount: activeTeamUids.size,
      filteredCount: filteredTeamUids.size
    });
  }

  const allUnassigned = allUsers
    .filter(u => !assignedUids.has(u.uid))
    .sort(compareMembersByFirstName);

  const unassignedMembers: OrgUnassignedMember[] = [];
  for (const user of allUnassigned) {
    const displayName = formatMemberDisplayName(user, 'Membre');
    const accesses = resolveMemberAccesses(currentGroup, user.uid, user.role, user.accesses);
    const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === user.uid);
    if (!memberMatchesQuery(user, displayName, accesses, ['hors équipe', 'non affecté'], searchQuery)) {
      continue;
    }
    unassignedMembers.push({ member: user, displayName, accesses, isOwner });
  }

  return {
    teamNodes,
    unassignedMembers,
    totalMembers: allUsers.length,
    totalTeams: sortedTeams.length,
    totalUnassigned: allUnassigned.length
  };
}

export function resolveHighestAccessTier(
  accesses: AccessPermission[],
  isOwner: boolean
): AccessPermission {
  if (isOwner || accesses.includes('admin')) return 'admin';
  for (const acc of ACCESS_ORDER) {
    if (accesses.includes(acc)) return acc;
  }
  return 'pupitre';
}

export function buildAccessOrgTiers(params: {
  allUsers: UserProfile[];
  planningTeamsByUid: Map<string, PlanningTeam[]>;
  currentGroup?: Group | null;
  searchQuery?: string;
}): OrgAccessTier[] {
  const { allUsers, planningTeamsByUid, currentGroup, searchQuery = '' } = params;
  const grouped: Record<AccessPermission, OrgAccessMemberNode[]> = {
    admin: [],
    setlists: [],
    chants: [],
    pupitre: [],
    regie: []
  };

  for (const user of allUsers) {
    const displayName = formatMemberDisplayName(user, 'Membre');
    const accesses = resolveMemberAccesses(currentGroup, user.uid, user.role, user.accesses);
    const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === user.uid);
    const teams = planningTeamsByUid.get(user.uid) || [];
    const tier = resolveHighestAccessTier(accesses, isOwner);

    if (
      !memberMatchesQuery(
        user,
        displayName,
        accesses,
        [...teams.map(t => t.name), ACCESS_DEFINITIONS[tier].label],
        searchQuery
      )
    ) {
      continue;
    }

    grouped[tier].push({
      member: user,
      displayName,
      accesses,
      isOwner,
      teams
    });
  }

  return ACCESS_ORDER.map(key => {
    const meta = ACCESS_DEFINITIONS[key];
    const members = grouped[key].sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      return compareMembersByFirstName(a.member, b.member);
    });
    return {
      key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      description: meta.description,
      members
    };
  });
}

export function upsertMembersInTeamPole(params: {
  existingMembers: PlanningTeamMember[];
  targetUids: string[];
  pole: PlanningPole;
  roleLabel?: string;
  usersByUid: Map<string, UserProfile>;
  currentGroup?: Group | null;
  maxMembers?: number;
}): PlanningTeamMember[] {
  const {
    existingMembers,
    targetUids,
    pole,
    roleLabel = '',
    usersByUid,
    currentGroup,
    maxMembers = 100
  } = params;

  const cleanRoleInput = roleLabel.trim().slice(0, 80);
  const nextMembers: PlanningTeamMember[] = existingMembers.map(m => ({ ...m }));

  for (const uid of targetUids) {
    const user = usersByUid.get(uid);
    if (!user) continue;
    const displayName = formatMemberDisplayName(user, 'Membre');
    const inferred = inferPrimaryMemberRoleForTeam(user, currentGroup);
    const resolvedRole =
      cleanRoleInput ||
      (inferred.pole === pole ? inferred.roleLabel : '') ||
      (pole === 'musique' ? 'Musicien' : pole === 'chant' ? 'Chœur' : 'Régie');

    const existingIdx = nextMembers.findIndex(m => m.uid === uid && m.pole === pole);
    if (existingIdx >= 0) {
      nextMembers[existingIdx] = {
        uid,
        displayName,
        pole,
        roleLabel: cleanRoleInput || nextMembers[existingIdx].roleLabel || resolvedRole
      };
    } else if (nextMembers.length < maxMembers) {
      nextMembers.push({
        uid,
        displayName,
        pole,
        roleLabel: resolvedRole
      });
    }
  }

  return nextMembers;
}

export function updateMemberTeamRoleEntry(params: {
  existingMembers: PlanningTeamMember[];
  uid: string;
  displayName: string;
  nextPole: PlanningPole;
  nextRoleLabel: string;
}): PlanningTeamMember[] {
  const { existingMembers, uid, displayName, nextPole, nextRoleLabel } = params;
  const cleanRole = nextRoleLabel.trim().slice(0, 80) || 'Autre';
  let replaced = false;
  const updated: PlanningTeamMember[] = [];

  for (const entry of existingMembers) {
    if (entry.uid !== uid) {
      updated.push(entry);
      continue;
    }
    if (!replaced) {
      updated.push({
        uid,
        displayName,
        pole: nextPole,
        roleLabel: cleanRole
      });
      replaced = true;
    }
  }

  if (!replaced && updated.length < 100) {
    updated.push({
      uid,
      displayName,
      pole: nextPole,
      roleLabel: cleanRole
    });
  }

  return updated;
}
