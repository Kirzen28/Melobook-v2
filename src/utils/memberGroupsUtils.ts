import {
  AccessPermission,
  Group,
  MemberGroup,
  MemberGroupColor,
  PlanningPole,
  PlanningTeam,
  PlanningTeamMember,
  UserProfile
} from '../types';
import { resolveMemberAccesses } from './accessUtils';
import { formatMemberDisplayName } from './memberNameUtils';

export interface MemberGroupColorMeta {
  id: MemberGroupColor;
  label: string;
  dotClass: string;
  textClass: string;
  activeButtonClass: string;
}

export const MEMBER_GROUP_COLOR_ORDER: MemberGroupColor[] = [
  'blue',
  'emerald',
  'purple',
  'amber',
  'rose',
  'slate'
];

export const MEMBER_GROUP_COLORS: Record<MemberGroupColor, MemberGroupColorMeta> = {
  blue: {
    id: 'blue',
    label: 'Bleu',
    dotClass: 'bg-blue-500',
    textClass: 'text-blue-600 dark:text-blue-400',
    activeButtonClass: 'bg-blue-600 text-white border-blue-500'
  },
  emerald: {
    id: 'emerald',
    label: 'Émeraude',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    activeButtonClass: 'bg-emerald-600 text-white border-emerald-500'
  },
  purple: {
    id: 'purple',
    label: 'Violet',
    dotClass: 'bg-purple-500',
    textClass: 'text-purple-600 dark:text-purple-400',
    activeButtonClass: 'bg-purple-600 text-white border-purple-500'
  },
  amber: {
    id: 'amber',
    label: 'Ambre',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
    activeButtonClass: 'bg-amber-600 text-white border-amber-500'
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-600 dark:text-rose-400',
    activeButtonClass: 'bg-rose-600 text-white border-rose-500'
  },
  slate: {
    id: 'slate',
    label: 'Ardoise',
    dotClass: 'bg-slate-500',
    textClass: 'text-slate-600 dark:text-slate-400',
    activeButtonClass: 'bg-slate-700 text-white border-slate-600'
  }
};

export function normalizeMemberGroupColor(color?: string | null): MemberGroupColor {
  if (color && (MEMBER_GROUP_COLOR_ORDER as string[]).includes(color)) {
    return color as MemberGroupColor;
  }
  return 'blue';
}

export function inferPrimaryMemberRoleForTeam(
  member: UserProfile,
  currentGroup?: Group | null
): { pole: PlanningPole; roleLabel: string } {
  const firstInst = (member.instruments || []).find(s => s.trim().length > 0);
  if (firstInst) {
    return { pole: 'musique', roleLabel: firstInst.trim().slice(0, 80) };
  }
  const firstVocal = (member.vocalRoles || []).find(s => s.trim().length > 0);
  if (firstVocal) {
    return { pole: 'chant', roleLabel: firstVocal.trim().slice(0, 80) };
  }
  if (member.vocalProfile?.voiceType?.trim()) {
    return { pole: 'chant', roleLabel: member.vocalProfile.voiceType.trim().slice(0, 80) };
  }
  const firstRegie = (member.regieRoles || []).find(s => s.trim().length > 0);
  if (firstRegie) {
    return { pole: 'regie', roleLabel: firstRegie.trim().slice(0, 80) };
  }
  const accs = resolveMemberAccesses(currentGroup, member.uid, member.role, member.accesses);
  if (accs.includes('regie') && !accs.includes('admin')) {
    const defaultRegie = currentGroup?.regieRoles?.[0]?.trim() || 'Projection';
    return { pole: 'regie', roleLabel: defaultRegie.slice(0, 80) };
  }
  return { pole: 'musique', roleLabel: 'Autre' };
}

function formatPoleRoleLabel(items: string[], maxLen = 80): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(clean);
  }
  if (unique.length === 0) return 'Membre';
  const joined = unique.join(', ');
  if (joined.length <= maxLen) return joined;
  let acc = '';
  for (const item of unique) {
    const next = acc ? `${acc}, ${item}` : item;
    if (next.length > maxLen) break;
    acc = next;
  }
  return acc || unique[0].slice(0, maxLen);
}

export function inferMemberRolesByPole(params: {
  instruments?: string[];
  vocalRoles?: string[];
  voiceType?: string | null;
  regieRoles?: string[];
  accesses?: AccessPermission[];
  currentGroup?: Group | null;
  emptyFallbackLabel?: string;
}): Array<{ pole: PlanningPole; roleLabel: string }> {
  const {
    instruments = [],
    vocalRoles = [],
    voiceType,
    regieRoles = [],
    accesses = [],
    currentGroup,
    emptyFallbackLabel = 'Membre'
  } = params;
  const result: Array<{ pole: PlanningPole; roleLabel: string }> = [];

  const cleanInst = instruments.filter(s => s.trim().length > 0);
  if (cleanInst.length > 0) {
    result.push({ pole: 'musique', roleLabel: formatPoleRoleLabel(cleanInst) });
  }

  const cleanVocal = [...vocalRoles, ...(voiceType?.trim() ? [voiceType] : [])].filter(
    s => s.trim().length > 0
  );
  if (cleanVocal.length > 0) {
    result.push({ pole: 'chant', roleLabel: formatPoleRoleLabel(cleanVocal) });
  }

  const cleanRegie = regieRoles.filter(s => s.trim().length > 0);
  if (cleanRegie.length > 0) {
    result.push({ pole: 'regie', roleLabel: formatPoleRoleLabel(cleanRegie) });
  }

  if (result.length > 0) return result;

  if (accesses.includes('regie') && !accesses.includes('admin')) {
    const defaultRegie = currentGroup?.regieRoles?.[0]?.trim() || 'Projection';
    return [{ pole: 'regie', roleLabel: defaultRegie.slice(0, 80) }];
  }
  return [{ pole: 'musique', roleLabel: emptyFallbackLabel.slice(0, 80) || 'Membre' }];
}

export function replaceMemberTeamEntriesByPoles(params: {
  existingMembers: PlanningTeamMember[];
  uid: string;
  displayName: string;
  rolesByPole: Array<{ pole: PlanningPole; roleLabel: string }>;
  maxMembers?: number;
}): PlanningTeamMember[] {
  const { existingMembers, uid, displayName, rolesByPole, maxMembers = 100 } = params;
  const others = existingMembers.filter(m => m.uid !== uid);
  const safeName = displayName.trim().slice(0, 120) || 'Membre';
  const next = [...others];
  const seenPoles = new Set<PlanningPole>();
  for (const role of rolesByPole) {
    if (seenPoles.has(role.pole) || next.length >= maxMembers) continue;
    seenPoles.add(role.pole);
    next.push({
      uid,
      displayName: safeName,
      pole: role.pole,
      roleLabel: role.roleLabel.trim().slice(0, 80) || 'Membre'
    });
  }
  return next;
}

export function sameMemberPoleEntries(
  existingMembers: PlanningTeamMember[],
  uid: string,
  displayName: string,
  rolesByPole: Array<{ pole: PlanningPole; roleLabel: string }>
): boolean {
  const existingForUid = existingMembers.filter(m => m.uid === uid);
  if (existingForUid.length !== rolesByPole.length) return false;
  const safeName = displayName.trim().slice(0, 120) || 'Membre';
  return rolesByPole.every(expected => {
    const expectedLabel = expected.roleLabel.trim().slice(0, 80) || 'Membre';
    return existingForUid.some(
      e => e.pole === expected.pole && e.displayName === safeName && (e.roleLabel || '') === expectedLabel
    );
  });
}

export function buildPlanningTeamsByUid(
  planningTeams: PlanningTeam[]
): Map<string, PlanningTeam[]> {
  const map = new Map<string, PlanningTeam[]>();
  const sortedTeams = [...planningTeams].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'fr')
  );
  for (const team of sortedTeams) {
    const seenUidsInTeam = new Set<string>();
    for (const member of team.members || []) {
      if (!member.uid || seenUidsInTeam.has(member.uid)) continue;
      seenUidsInTeam.add(member.uid);
      const list = map.get(member.uid) || [];
      list.push(team);
      map.set(member.uid, list);
    }
  }
  return map;
}

export function countActiveMembersInTeam(
  team: PlanningTeam,
  activeUids: Set<string>
): number {
  const seen = new Set<string>();
  for (const member of team.members || []) {
    if (member.uid && activeUids.has(member.uid)) {
      seen.add(member.uid);
    }
  }
  return seen.size;
}

export function buildPlanningTeamMembersFromUids(params: {
  selectedUids: string[];
  existingMembers?: PlanningTeamMember[];
  usersByUid: Map<string, UserProfile>;
  currentGroup?: Group | null;
  maxMembers?: number;
}): PlanningTeamMember[] {
  const { selectedUids, existingMembers = [], usersByUid, currentGroup, maxMembers = 100 } = params;
  const selectedSet = new Set(selectedUids);
  const nextMembers: PlanningTeamMember[] = [];
  const seenKeys = new Set<string>();

  // Preserve existing pole/role assignments for retained members
  for (const existing of existingMembers) {
    if (!existing.uid || !selectedSet.has(existing.uid)) continue;
    const user = usersByUid.get(existing.uid);
    const displayName = user
      ? formatMemberDisplayName(user, 'Membre')
      : formatMemberDisplayName(existing.displayName, 'Membre');
    const key = `${existing.uid}:${existing.pole}:${existing.roleLabel.trim().toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    nextMembers.push({
      uid: existing.uid,
      displayName,
      pole: existing.pole,
      roleLabel: existing.roleLabel.trim().slice(0, 80) || 'Autre'
    });
    if (nextMembers.length >= maxMembers) return nextMembers;
  }

  const alreadyIncludedUids = new Set(nextMembers.map(m => m.uid));
  for (const uid of selectedUids) {
    if (alreadyIncludedUids.has(uid)) continue;
    const user = usersByUid.get(uid);
    if (!user) continue;
    const { pole, roleLabel } = inferPrimaryMemberRoleForTeam(user, currentGroup);
    const displayName = formatMemberDisplayName(user, 'Membre');
    alreadyIncludedUids.add(uid);
    nextMembers.push({ uid, displayName, pole, roleLabel });
    if (nextMembers.length >= maxMembers) break;
  }

  return nextMembers;
}

export function computePlanningTeamMembershipUpdates(params: {
  planningTeams: PlanningTeam[];
  member: UserProfile;
  targetTeamIds: string[];
  currentGroup?: Group | null;
}): Array<{ teamId: string; members: PlanningTeamMember[] }> {
  const { planningTeams, member, targetTeamIds, currentGroup } = params;
  const wanted = new Set(targetTeamIds);
  const updates: Array<{ teamId: string; members: PlanningTeamMember[] }> = [];

  for (const team of planningTeams) {
    const currentMembers = team.members || [];
    const hasMember = currentMembers.some(m => m.uid === member.uid);
    const shouldHaveMember = wanted.has(team.id);

    if (hasMember && !shouldHaveMember) {
      updates.push({
        teamId: team.id,
        members: currentMembers.filter(m => m.uid !== member.uid)
      });
    } else if (!hasMember && shouldHaveMember) {
      if (currentMembers.length >= 100) continue;
      const { pole, roleLabel } = inferPrimaryMemberRoleForTeam(member, currentGroup);
      const displayName = formatMemberDisplayName(member, 'Membre');
      updates.push({
        teamId: team.id,
        members: [...currentMembers, { uid: member.uid, displayName, pole, roleLabel }]
      });
    }
  }

  return updates;
}

export function computeLegacyGroupToTeamMigrations(params: {
  memberGroups: MemberGroup[];
  planningTeams: PlanningTeam[];
  allUsers: UserProfile[];
  currentGroup?: Group | null;
}): {
  teamsToCreate: Array<{
    id: string;
    name: string;
    description?: string;
    color: MemberGroupColor;
    members: PlanningTeamMember[];
  }>;
  teamsToUpdate: Array<{
    teamId: string;
    members: PlanningTeamMember[];
  }>;
  migratedGroupIds: string[];
} {
  const { memberGroups, planningTeams, allUsers, currentGroup } = params;
  const usersByUid = new Map<string, UserProfile>();
  for (const u of allUsers) {
    usersByUid.set(u.uid, u);
  }

  const teamsByLowerName = new Map<string, PlanningTeam>();
  const existingTeamIds = new Set<string>();
  for (const team of planningTeams) {
    existingTeamIds.add(team.id);
    const key = (team.name || '').trim().toLowerCase();
    if (key && !teamsByLowerName.has(key)) {
      teamsByLowerName.set(key, team);
    }
  }

  const teamsToCreate: Array<{
    id: string;
    name: string;
    description?: string;
    color: MemberGroupColor;
    members: PlanningTeamMember[];
  }> = [];
  const pendingCreateByLowerName = new Map<string, (typeof teamsToCreate)[number]>();
  const pendingUpdateMap = new Map<string, PlanningTeamMember[]>();
  const migratedGroupIds: string[] = [];

  for (const mg of memberGroups) {
    migratedGroupIds.push(mg.id);
    const cleanName = (mg.name || '').trim().slice(0, 120) || 'Équipe';
    const nameKey = cleanName.toLowerCase();
    const cleanDesc = mg.description?.trim() ? mg.description.trim().slice(0, 500) : undefined;
    const cleanColor = normalizeMemberGroupColor(mg.color);
    const candidateUids = Array.from(new Set((mg.memberIds || []).filter(Boolean)));

    const existingTeam = teamsByLowerName.get(nameKey);
    if (existingTeam) {
      const baseMembers = pendingUpdateMap.get(existingTeam.id) || [...(existingTeam.members || [])];
      const existingUids = new Set(baseMembers.map(m => m.uid));
      let addedAny = false;
      for (const uid of candidateUids) {
        if (existingUids.has(uid) || baseMembers.length >= 100) continue;
        const user = usersByUid.get(uid);
        if (!user) continue;
        const { pole, roleLabel } = inferPrimaryMemberRoleForTeam(user, currentGroup);
        baseMembers.push({
          uid,
          displayName: formatMemberDisplayName(user, 'Membre'),
          pole,
          roleLabel
        });
        existingUids.add(uid);
        addedAny = true;
      }
      if (addedAny) {
        pendingUpdateMap.set(existingTeam.id, baseMembers);
      }
      continue;
    }

    const pendingNew = pendingCreateByLowerName.get(nameKey);
    if (pendingNew) {
      const existingUids = new Set(pendingNew.members.map(m => m.uid));
      for (const uid of candidateUids) {
        if (existingUids.has(uid) || pendingNew.members.length >= 100) continue;
        const user = usersByUid.get(uid);
        if (!user) continue;
        const { pole, roleLabel } = inferPrimaryMemberRoleForTeam(user, currentGroup);
        pendingNew.members.push({
          uid,
          displayName: formatMemberDisplayName(user, 'Membre'),
          pole,
          roleLabel
        });
        existingUids.add(uid);
      }
      continue;
    }

    const members = buildPlanningTeamMembersFromUids({
      selectedUids: candidateUids,
      usersByUid,
      currentGroup
    });
    const deterministicId = `team_mg_${mg.id}`.slice(0, 128);
    if (existingTeamIds.has(deterministicId)) {
      continue;
    }
    const created = {
      id: deterministicId,
      name: cleanName,
      ...(cleanDesc ? { description: cleanDesc } : {}),
      color: cleanColor,
      members
    };
    teamsToCreate.push(created);
    pendingCreateByLowerName.set(nameKey, created);
  }

  const teamsToUpdate = Array.from(pendingUpdateMap.entries()).map(([teamId, members]) => ({
    teamId,
    members
  }));

  return { teamsToCreate, teamsToUpdate, migratedGroupIds };
}

export function toggleMultiFilterValue<T>(
  selected: T[],
  value: T,
  equals: (a: T, b: T) => boolean = (a, b) => a === b
): T[] {
  const exists = selected.some(item => equals(item, value));
  if (exists) return selected.filter(item => !equals(item, value));
  return [...selected, value];
}

export function matchesAnySkillFilter(
  userSkills: string[],
  selectedSkills: string[]
): boolean {
  if (selectedSkills.length === 0) return true;
  const normalizedSelected = new Set(selectedSkills.map(s => s.trim().toLowerCase()));
  return userSkills.some(s => normalizedSelected.has(s.trim().toLowerCase()));
}

export function matchesAnyTeamFilter(
  userTeamIds: string[],
  selectedTeamIds: string[]
): boolean {
  if (selectedTeamIds.length === 0) return true;
  const target = new Set(selectedTeamIds);
  return userTeamIds.some(id => target.has(id));
}

export function matchesAnyAccessFilter(
  userAccesses: AccessPermission[],
  selectedAccesses: AccessPermission[]
): boolean {
  if (selectedAccesses.length === 0) return true;
  const target = new Set(selectedAccesses);
  return userAccesses.some(acc => target.has(acc));
}
