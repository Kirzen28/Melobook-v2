import {
  Group,
  MemberSkillsConfig,
  PlanningAssignment,
  PlanningAvailability,
  PlanningAvailabilityStatus,
  PlanningEventType,
  PlanningEventTypesConfig,
  PlanningLocation,
  PlanningMoment,
  PlanningMomentType,
  PlanningMomentTypeColor,
  PlanningMomentTypeOption,
  PlanningMomentTypesConfig,
  PlanningPole,
  PlanningSlot,
  PlanningTeam,
  PlanningTeamMember,
  Setlist,
  UserProfile
} from '../types';
import { DEFAULT_REGIE_ROLES, resolveEffectiveRegieRoles } from './memberSkillsUtils';
import { includesAllTokensIgnoreAccents } from './songSearchUtils';
import { compareMembersByFirstName, formatMemberDisplayName } from './memberNameUtils';

export const PLANNING_POLE_ORDER: PlanningPole[] = ['musique', 'chant', 'regie'];

export interface PlanningPoleMeta {
  key: PlanningPole;
  label: string;
  shortLabel: string;
  emptyLabel: string;
  suggestedRoles: string[];
  accentText: string;
  surfaceTint: string;
}

export const PLANNING_POLE_META: Record<PlanningPole, PlanningPoleMeta> = {
  musique: {
    key: 'musique',
    label: 'Musiciens',
    shortLabel: 'Musique',
    emptyLabel: 'Aucun musicien assigné',
    suggestedRoles: [
      'Piano / Clavier',
      'Guitare acoustique',
      'Guitare électrique',
      'Basse',
      'Batterie',
      'Percussions',
      'Violon',
      'Cuivres / Sax'
    ],
    accentText: 'text-blue-600 dark:text-blue-400',
    surfaceTint: 'bg-blue-500/10 border-blue-500/25'
  },
  chant: {
    key: 'chant',
    label: 'Vocaliste',
    shortLabel: 'Vocaliste',
    emptyLabel: 'Aucun vocaliste assigné',
    suggestedRoles: [
      'Direction / Lead',
      'Chant Lead',
      'Chœur',
      '2e voix',
      '3e voix'
    ],
    accentText: 'text-purple-600 dark:text-purple-400',
    surfaceTint: 'bg-purple-500/10 border-purple-500/25'
  },
  regie: {
    key: 'regie',
    label: 'Régie',
    shortLabel: 'Régie',
    emptyLabel: 'Aucune personne en régie',
    suggestedRoles: [...DEFAULT_REGIE_ROLES],
    accentText: 'text-cyan-700 dark:text-cyan-400',
    surfaceTint: 'bg-cyan-500/10 border-cyan-500/25'
  }
};

export function buildPlanningPoleMetaMap(
  skillsConfig?: MemberSkillsConfig | null,
  currentGroup?: Pick<Group, 'regieRoles'> | null
): Record<PlanningPole, PlanningPoleMeta> {
  const musiqueRoles =
    skillsConfig && Array.isArray(skillsConfig.instruments) && skillsConfig.instruments.length > 0
      ? skillsConfig.instruments
      : PLANNING_POLE_META.musique.suggestedRoles;
  const chantRoles =
    skillsConfig && Array.isArray(skillsConfig.vocalRoles) && skillsConfig.vocalRoles.length > 0
      ? skillsConfig.vocalRoles
      : PLANNING_POLE_META.chant.suggestedRoles;
  const regieRoles = resolveEffectiveRegieRoles(skillsConfig, currentGroup);

  return {
    musique: {
      ...PLANNING_POLE_META.musique,
      suggestedRoles: musiqueRoles
    },
    chant: {
      ...PLANNING_POLE_META.chant,
      suggestedRoles: chantRoles
    },
    regie: {
      ...PLANNING_POLE_META.regie,
      suggestedRoles: regieRoles
    }
  };
}

export interface AvailabilityStatusMeta {
  key: PlanningAvailabilityStatus;
  label: string;
  shortLabel: string;
  compactCode: string;
  textClass: string;
  activeButtonClass: string;
}

export const AVAILABILITY_STATUS_META: Record<PlanningAvailabilityStatus, AvailabilityStatusMeta> = {
  available: {
    key: 'available',
    label: 'Disponible',
    shortLabel: 'Dispo',
    compactCode: 'D',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    activeButtonClass: 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
  },
  maybe: {
    key: 'maybe',
    label: 'Incertain',
    shortLabel: 'Incertain',
    compactCode: '?',
    textClass: 'text-amber-700 dark:text-amber-400',
    activeButtonClass: 'bg-amber-600 text-white border-amber-500 shadow-xs'
  },
  unavailable: {
    key: 'unavailable',
    label: 'Absent',
    shortLabel: 'Absent',
    compactCode: 'A',
    textClass: 'text-slate-600 dark:text-zinc-400',
    activeButtonClass: 'bg-slate-600 dark:bg-zinc-600 text-white border-slate-500 dark:border-zinc-500 shadow-xs'
  }
};

export function getNextAvailabilityStatus(
  current?: PlanningAvailabilityStatus | null
): PlanningAvailabilityStatus | null {
  if (!current) return 'available';
  if (current === 'available') return 'maybe';
  if (current === 'maybe') return 'unavailable';
  return null;
}

export function isValidIsoDate(dateStr: string): boolean {
  return typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim());
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

export interface WeekDateCell {
  dayNumber: number;
  dateStr: string;
  year: number;
  monthIndex0: number;
  isWeekend: boolean;
}

export function getWeekDatesForDate(anchorIso: string): WeekDateCell[] {
  const safeAnchor = isValidIsoDate(anchorIso) ? anchorIso.trim() : getTodayIsoDate();
  const [y, m, d] = safeAnchor.split('-').map(Number);
  const anchorUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (anchorUtc.getUTCDay() + 6) % 7;

  const days: WeekDateCell[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d - mondayOffset + i));
    const dow = dt.getUTCDay();
    days.push({
      dayNumber: dt.getUTCDate(),
      dateStr: dt.toISOString().slice(0, 10),
      year: dt.getUTCFullYear(),
      monthIndex0: dt.getUTCMonth(),
      isWeekend: dow === 0 || dow === 6
    });
  }
  return days;
}

export function formatWeekRangeLabelFr(startIso: string, endIso: string): string {
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso)) return startIso || '';
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startMonth = new Date(Date.UTC(sy, sm - 1, sd)).toLocaleDateString('fr-FR', {
    month: 'short',
    timeZone: 'UTC'
  });
  const endMonth = new Date(Date.UTC(ey, em - 1, ed)).toLocaleDateString('fr-FR', {
    month: 'short',
    timeZone: 'UTC'
  });
  if (sy === ey && sm === em) {
    return `${sd} – ${ed} ${endMonth} ${ey}`;
  }
  if (sy === ey) {
    return `${sd} ${startMonth} – ${ed} ${endMonth} ${ey}`;
  }
  return `${sd} ${startMonth} ${sy} – ${ed} ${endMonth} ${ey}`;
}

export function makeAvailabilityDocId(date: string, uid: string): string {
  return `${date.trim()}_${uid.trim()}`;
}

export function formatPlanningDateFr(dateStr?: string): string {
  if (!dateStr || !isValidIsoDate(dateStr)) return dateStr || 'Date non définie';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

export function formatPlanningDateLongFr(dateStr?: string): string {
  if (!dateStr || !isValidIsoDate(dateStr)) return dateStr || 'Date non définie';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

export function normalizePlanningPole(pole: unknown): PlanningPole {
  if (pole === 'chant' || pole === 'regie' || pole === 'musique') return pole;
  return 'musique';
}

export function normalizePreferredPlanningPoles(poles: unknown): PlanningPole[] {
  if (!Array.isArray(poles)) return [];
  const selected = new Set<PlanningPole>();
  for (const raw of poles) {
    if (raw === 'musique' || raw === 'chant' || raw === 'regie') {
      selected.add(raw);
    }
  }
  return PLANNING_POLE_ORDER.filter(pole => selected.has(pole));
}

export function togglePreferredPlanningPole(
  currentPoles: unknown,
  pole: PlanningPole
): PlanningPole[] {
  const normalized = normalizePreferredPlanningPoles(currentPoles);
  const next = normalized.includes(pole)
    ? normalized.filter(p => p !== pole)
    : [...normalized, pole];
  return normalizePreferredPlanningPoles(next);
}

export function sanitizePlanningTeamMembers(members: PlanningTeamMember[]): PlanningTeamMember[] {
  if (!Array.isArray(members)) return [];
  const seen = new Set<string>();
  const clean: PlanningTeamMember[] = [];
  for (const m of members) {
    if (!m || typeof m.uid !== 'string' || !m.uid.trim()) continue;
    const uid = m.uid.trim().slice(0, 128);
    const pole = normalizePlanningPole(m.pole);
    const roleLabel = (typeof m.roleLabel === 'string' ? m.roleLabel.trim() : '').slice(0, 80) || PLANNING_POLE_META[pole].suggestedRoles[0];
    const dedupeKey = `${uid}:${pole}:${roleLabel.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    clean.push({
      uid,
      displayName: (typeof m.displayName === 'string' ? m.displayName.trim() : '').slice(0, 120) || 'Membre',
      pole,
      roleLabel
    });
    if (clean.length >= 100) break;
  }
  return clean;
}

export const MAX_PLANNING_ASSIGNED_TEAMS = 20;

export function sanitizePlanningTeamIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, 128);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
    if (clean.length >= MAX_PLANNING_ASSIGNED_TEAMS) break;
  }
  return clean;
}

export function sanitizePlanningTeamNames(names: unknown): string[] {
  if (!Array.isArray(names)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of names) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, 120);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= MAX_PLANNING_ASSIGNED_TEAMS) break;
  }
  return clean;
}

export function resolveAssignmentTeamIds(
  assignment?: Pick<PlanningAssignment, 'teamPresetId' | 'teamPresetIds'> | null
): string[] {
  if (!assignment) return [];
  if (Array.isArray(assignment.teamPresetIds) && assignment.teamPresetIds.length > 0) {
    return sanitizePlanningTeamIds(assignment.teamPresetIds);
  }
  return typeof assignment.teamPresetId === 'string' && assignment.teamPresetId.trim()
    ? [assignment.teamPresetId.trim().slice(0, 128)]
    : [];
}

export function resolveAssignmentTeams(
  assignment: Pick<PlanningAssignment, 'teamPresetId' | 'teamPresetName' | 'teamPresetIds' | 'teamPresetNames'> | null | undefined,
  planningTeams: PlanningTeam[]
): { ids: string[]; teams: PlanningTeam[]; names: string[]; label: string } {
  const ids = resolveAssignmentTeamIds(assignment);
  const teamsById = new Map(planningTeams.map(t => [t.id, t]));
  const teams = ids.map(id => teamsById.get(id)).filter((t): t is PlanningTeam => Boolean(t));
  const storedNames =
    Array.isArray(assignment?.teamPresetNames) && assignment.teamPresetNames.length > 0
      ? sanitizePlanningTeamNames(assignment.teamPresetNames)
      : typeof assignment?.teamPresetName === 'string' && assignment.teamPresetName.trim()
        ? [assignment.teamPresetName.trim().slice(0, 120)]
        : [];
  const names =
    ids.length > 0
      ? ids.map((id, idx) => teamsById.get(id)?.name || storedNames[idx] || '').filter(Boolean)
      : storedNames;
  return {
    ids,
    teams,
    names,
    label: names.join(' · ')
  };
}

export function sanitizePlanningSlots(slots: PlanningSlot[]): PlanningSlot[] {
  if (!Array.isArray(slots)) return [];
  const clean: PlanningSlot[] = [];
  for (let i = 0; i < slots.length && clean.length < 100; i++) {
    const s = slots[i];
    if (!s) continue;
    const pole = normalizePlanningPole(s.pole);
    const memberName = (typeof s.memberName === 'string' ? s.memberName.trim() : '').slice(0, 120);
    if (!memberName) continue;
    const roleLabel = (typeof s.roleLabel === 'string' ? s.roleLabel.trim() : '').slice(0, 80) || PLANNING_POLE_META[pole].suggestedRoles[0];
    const status = s.status === 'confirmed' || s.status === 'declined' ? s.status : 'assigned';
    const uid = typeof s.uid === 'string' && s.uid.trim() ? s.uid.trim().slice(0, 128) : null;
    const note = typeof s.note === 'string' && s.note.trim() ? s.note.trim().slice(0, 300) : undefined;
    const id = typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 128) : `slot_${Date.now()}_${i}`;
    clean.push({
      id,
      uid,
      memberName,
      pole,
      roleLabel,
      status,
      ...(note ? { note } : {})
    });
  }
  return clean;
}

export function mergeTeamMembersIntoSlots(
  existingSlots: PlanningSlot[],
  teamMembers: PlanningTeamMember[],
  mode: 'replace' | 'append' = 'append'
): PlanningSlot[] {
  const base = mode === 'replace' ? [] : sanitizePlanningSlots(existingSlots);
  const existingKeys = new Set(
    base.map(s => `${s.uid || s.memberName.toLowerCase()}:${s.pole}:${s.roleLabel.toLowerCase()}`)
  );
  const next = [...base];

  for (let i = 0; i < teamMembers.length && next.length < 100; i++) {
    const tm = teamMembers[i];
    const key = `${tm.uid}:${tm.pole}:${tm.roleLabel.toLowerCase()}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    next.push({
      id: `slot_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
      uid: tm.uid,
      memberName: formatMemberDisplayName(tm.displayName, 'Membre'),
      pole: tm.pole,
      roleLabel: tm.roleLabel,
      status: 'assigned'
    });
  }

  return next;
}

export function sortMembersByAvailability(
  users: UserProfile[],
  availabilitiesForDate: PlanningAvailability[]
): Array<{ user: UserProfile; availability?: PlanningAvailability }> {
  const availByUid = new Map<string, PlanningAvailability>();
  for (const av of availabilitiesForDate) {
    availByUid.set(av.uid, av);
  }

  const weight = (status?: PlanningAvailabilityStatus): number => {
    if (status === 'available') return 0;
    if (status === 'maybe') return 1;
    if (!status) return 2;
    return 3;
  };

  return [...users]
    .map(user => ({ user, availability: availByUid.get(user.uid) }))
    .sort((a, b) => {
      const diff = weight(a.availability?.status) - weight(b.availability?.status);
      if (diff !== 0) return diff;
      return compareMembersByFirstName(a.user, b.user);
    });
}

export function countSlotsByPole(slots: PlanningSlot[]): Record<PlanningPole, number> {
  const counts: Record<PlanningPole, number> = { musique: 0, chant: 0, regie: 0 };
  for (const slot of slots) {
    if (slot.pole === 'musique' || slot.pole === 'chant' || slot.pole === 'regie') {
      counts[slot.pole] += 1;
    }
  }
  return counts;
}

export function normalizePlanningEventType(eventType: unknown): PlanningEventType {
  return eventType === 'repetition' ? 'repetition' : 'louange';
}

export function formatLinkedRehearsalTitle(parentTitle: string): string {
  const clean = (parentTitle || '').trim() || 'Louange';
  if (/^r[ée]p[ée]tition\b/i.test(clean)) {
    return clean.slice(0, 200);
  }
  return `Répétition · ${clean}`.slice(0, 200);
}

export function cloneSlotsForSyncedRehearsal(slots: PlanningSlot[]): PlanningSlot[] {
  return sanitizePlanningSlots(slots).map((slot, idx) => ({
    ...slot,
    id: slot.id || `sync_slot_${idx}`
  }));
}

export function buildLinkedRehearsalSyncPatch(
  parent: Pick<PlanningAssignment, 'title' | 'setlistId' | 'setlistName' | 'slots'> &
    Partial<Pick<PlanningAssignment, 'teamPresetId' | 'teamPresetName' | 'teamPresetIds' | 'teamPresetNames'>>
): Pick<
  PlanningAssignment,
  'title' | 'setlistId' | 'setlistName' | 'teamPresetId' | 'teamPresetName' | 'teamPresetIds' | 'teamPresetNames' | 'slots'
> {
  const teamIds = resolveAssignmentTeamIds(parent);
  const teamNames =
    Array.isArray(parent.teamPresetNames) && parent.teamPresetNames.length > 0
      ? sanitizePlanningTeamNames(parent.teamPresetNames)
      : typeof parent.teamPresetName === 'string' && parent.teamPresetName.trim()
        ? [parent.teamPresetName.trim().slice(0, 120)]
        : [];
  return {
    title: formatLinkedRehearsalTitle(parent.title),
    setlistId: parent.setlistId ?? null,
    setlistName: parent.setlistName ?? null,
    teamPresetId: teamIds[0] ?? null,
    teamPresetName: teamNames[0] ?? null,
    teamPresetIds: teamIds.length > 0 ? teamIds : null,
    teamPresetNames: teamNames.length > 0 ? teamNames : null,
    slots: cloneSlotsForSyncedRehearsal(parent.slots || [])
  };
}

export function findLinkedRehearsalAssignments(
  assignments: PlanningAssignment[],
  parentIds: Array<string | null | undefined>
): PlanningAssignment[] {
  const idSet = new Set(
    parentIds.map(id => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
  );
  if (idSet.size === 0) return [];
  return assignments.filter(
    a =>
      normalizePlanningEventType(a.eventType) === 'repetition' &&
      Boolean(a.parentAssignmentId && idSet.has(a.parentAssignmentId))
  );
}

export function findLegacyRehearsalsToMigrate(assignments: PlanningAssignment[]): PlanningAssignment[] {
  return assignments.filter(parent => {
    if (normalizePlanningEventType(parent.eventType) === 'repetition') return false;
    if (!isValidIsoDate(parent.rehearsalDate)) return false;
    const existingChildren = findLinkedRehearsalAssignments(assignments, [parent.id, parent.setlistId]);
    return !existingChildren.some(child => child.date === parent.rehearsalDate);
  });
}

export function getAssignmentForSetlist(
  assignments: PlanningAssignment[],
  setlistId: string
): PlanningAssignment | undefined {
  return assignments.find(
    a =>
      normalizePlanningEventType(a.eventType) !== 'repetition' &&
      (a.setlistId === setlistId || (a.setlistId === undefined && a.id === setlistId))
  );
}

export function groupRehearsalsByDate<
  T extends { id?: string; eventType?: PlanningEventType; parentAssignmentId?: string | null; assignment?: PlanningAssignment }
>(targets: T[]): Map<string, T[]> {
  const linkedRehearsalKeys = new Set<string>();
  for (const t of targets) {
    const type = normalizePlanningEventType(t.eventType ?? t.assignment?.eventType);
    const parentId = t.parentAssignmentId ?? t.assignment?.parentAssignmentId;
    const dateStr = t.assignment?.date;
    if (type === 'repetition' && parentId && isValidIsoDate(dateStr)) {
      linkedRehearsalKeys.add(`${parentId}:${dateStr}`);
    }
  }

  const byDate = new Map<string, T[]>();
  for (const t of targets) {
    const type = normalizePlanningEventType(t.eventType ?? t.assignment?.eventType);
    if (type === 'repetition') continue;
    const rDate = t.assignment?.rehearsalDate;
    if (!isValidIsoDate(rDate)) continue;
    const parentIds = [t.id, t.assignment?.id, t.assignment?.setlistId].filter(
      (v): v is string => Boolean(v)
    );
    if (parentIds.some(pid => linkedRehearsalKeys.has(`${pid}:${rDate}`))) continue;
    const arr = byDate.get(rDate) || [];
    arr.push(t);
    byDate.set(rDate, arr);
  }
  return byDate;
}

export function filterPlanningMembersByQuery(
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>,
  query: string
): Array<{ user: UserProfile; availability?: PlanningAvailability }> {
  const trimmed = query.trim();
  if (!trimmed) return members;

  return members.filter(({ user, availability }) => {
    const availMeta = availability ? AVAILABILITY_STATUS_META[availability.status] : null;
    const searchable = [
      user.displayName || '',
      user.email || '',
      ...(user.instruments || []),
      ...(user.vocalRoles || []),
      ...(user.regieRoles || []),
      user.vocalProfile?.voiceType || '',
      availMeta ? `${availMeta.label} ${availMeta.shortLabel}` : ''
    ].join(' ');
    return includesAllTokensIgnoreAccents(searchable, trimmed);
  });
}

export interface PoleRoleChoice {
  label: string;
  isMemberSkill: boolean;
}

export function buildPoleRoleSuggestions(params: {
  pole: PlanningPole;
  selectedMember?: UserProfile | null;
  suggestedRoles: string[];
  query: string;
}): PoleRoleChoice[] {
  const { pole, selectedMember, suggestedRoles, query } = params;
  const seen = new Set<string>();
  const ordered: PoleRoleChoice[] = [];

  const pushUnique = (raw: string, isMemberSkill: boolean) => {
    const label = raw.trim();
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push({ label, isMemberSkill });
  };

  if (selectedMember) {
    const memberSkills =
      pole === 'musique'
        ? selectedMember.instruments || []
        : pole === 'chant'
          ? selectedMember.vocalRoles || []
          : selectedMember.regieRoles || [];
    for (const skill of memberSkills) {
      pushUnique(skill, true);
    }
  }

  for (const role of suggestedRoles) {
    pushUnique(role, false);
  }

  if (pole === 'chant' && selectedMember?.vocalProfile?.voiceType) {
    pushUnique(selectedMember.vocalProfile.voiceType, true);
  }

  const trimmed = query.trim();
  if (!trimmed) return ordered;
  return ordered.filter(item => includesAllTokensIgnoreAccents(item.label, trimmed));
}

export type SlotAvailabilityFilter = 'all' | 'available' | 'maybe';

export function memberMatchesPole(
  user: UserProfile,
  pole: PlanningPole,
  availability?: PlanningAvailability
): boolean {
  if (availability?.preferredPoles?.includes(pole)) return true;
  if (pole === 'musique') {
    return (user.instruments || []).some(s => s.trim().length > 0);
  }
  if (pole === 'chant') {
    return (
      (user.vocalRoles || []).some(s => s.trim().length > 0) ||
      Boolean(user.vocalProfile?.voiceType?.trim())
    );
  }
  if ((user.regieRoles || []).some(s => s.trim().length > 0)) {
    return true;
  }
  const accesses = user.accesses || [];
  return accesses.includes('regie') && !accesses.includes('admin');
}

export function sortMembersForPoleSelection(
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>,
  pole: PlanningPole
): Array<{ user: UserProfile; availability?: PlanningAvailability; matchesPole: boolean }> {
  const availWeight = (status?: PlanningAvailabilityStatus): number => {
    if (status === 'available') return 0;
    if (status === 'maybe') return 1;
    if (!status) return 2;
    return 3;
  };

  return members
    .map(item => ({
      ...item,
      matchesPole: memberMatchesPole(item.user, pole, item.availability)
    }))
    .sort((a, b) => {
      const aDiff = availWeight(a.availability?.status) - availWeight(b.availability?.status);
      if (aDiff !== 0) return aDiff;
      if (a.matchesPole !== b.matchesPole) return a.matchesPole ? -1 : 1;
      return (a.user.displayName || a.user.email || '').localeCompare(
        b.user.displayName || b.user.email || '',
        'fr'
      );
    });
}

export function extractPoleSkillOptions(
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>,
  pole: PlanningPole
): string[] {
  const seen = new Map<string, string>();
  for (const { user } of members) {
    const list =
      pole === 'musique'
        ? user.instruments || []
        : pole === 'chant'
          ? user.vocalRoles || []
          : user.regieRoles || [];
    for (const raw of list) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'fr'));
}

export function extractPoleTessituraOptions(
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>
): string[] {
  const seen = new Map<string, string>();
  for (const { user } of members) {
    const clean = user.vocalProfile?.voiceType?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'fr'));
}

export function filterPlanningMembersAdvanced(params: {
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>;
  pole: PlanningPole;
  availabilityFilter: SlotAvailabilityFilter;
  skillFilter: string;
  query: string;
}): Array<{ user: UserProfile; availability?: PlanningAvailability; matchesPole: boolean }> {
  const { members, pole, availabilityFilter, skillFilter, query } = params;
  const sorted = sortMembersForPoleSelection(members, pole);

  const byAvail =
    availabilityFilter === 'all'
      ? sorted
      : sorted.filter(item => item.availability?.status === availabilityFilter);

  const bySkill =
    !skillFilter || skillFilter === 'all'
      ? byAvail
      : byAvail.filter(({ user }) => {
          const target = skillFilter.trim().toLowerCase();
          const list =
            pole === 'musique'
              ? user.instruments || []
              : pole === 'chant'
                ? [...(user.vocalRoles || []), ...(user.vocalProfile?.voiceType ? [user.vocalProfile.voiceType] : [])]
                : user.regieRoles || [];
          return list.some(s => s.trim().toLowerCase() === target);
        });

  const trimmed = query.trim();
  if (!trimmed) return bySkill;

  const allowedUids = new Set(filterPlanningMembersByQuery(bySkill, trimmed).map(m => m.user.uid));
  return bySkill.filter(m => allowedUids.has(m.user.uid));
}

export function buildAssignedRolesByUid(slots: PlanningSlot[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const slot of slots) {
    if (!slot.uid) continue;
    const role = (slot.roleLabel || '').trim();
    const list = map.get(slot.uid) || [];
    if (role && !list.some(r => r.toLowerCase() === role.toLowerCase())) {
      list.push(role);
    }
    map.set(slot.uid, list);
  }
  return map;
}

export const DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS: string[] = [
  'Batterie',
  'Guitare électrique',
  'Guitare acoustique',
  'Basse',
  'Piano'
];

function extractNormalizedWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function isSkillLabelMatch(memberSkill: string, targetSkill: string): boolean {
  const targetWords = extractNormalizedWords(targetSkill);
  const memberWords = extractNormalizedWords(memberSkill);
  if (targetWords.length === 0 || memberWords.length === 0) return false;

  const memberWordSet = new Set(memberWords);
  if (targetWords.every(w => memberWordSet.has(w))) return true;

  // Handle slash-separated alternatives like target="Piano / Clavier" matching member="Piano"
  const targetParts = targetSkill
    .split('/')
    .map(part => extractNormalizedWords(part))
    .filter(words => words.length > 0);
  if (targetParts.length > 1) {
    return targetParts.some(partWords => partWords.every(w => memberWordSet.has(w)));
  }

  return false;
}

export function isAvailableOrMaybe(availability?: PlanningAvailability): boolean {
  return availability?.status === 'available' || availability?.status === 'maybe';
}

export function memberHasSkillMatch(
  user: UserProfile,
  pole: PlanningPole,
  skillLabel: string,
  _availability?: PlanningAvailability
): boolean {
  const cleanTarget = skillLabel.trim();
  if (!cleanTarget) return true;

  const profileSkills =
    pole === 'musique'
      ? user.instruments || []
      : pole === 'chant'
        ? [...(user.vocalRoles || []), ...(user.vocalProfile?.voiceType ? [user.vocalProfile.voiceType] : [])]
        : user.regieRoles || [];

  return profileSkills.some(skill => isSkillLabelMatch(skill, cleanTarget));
}

export function countAvailableMembers(
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>
): number {
  let count = 0;
  for (const { availability } of members) {
    if (availability?.status !== 'unavailable' && isAvailableOrMaybe(availability)) {
      count++;
    }
  }
  return count;
}

export function countAvailableMembersForSkill(params: {
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>;
  pole: PlanningPole;
  skillLabel: string;
}): number {
  const { members, pole, skillLabel } = params;
  let count = 0;
  for (const { user, availability } of members) {
    if (
      availability?.status !== 'unavailable' &&
      isAvailableOrMaybe(availability) &&
      memberHasSkillMatch(user, pole, skillLabel, availability)
    ) {
      count++;
    }
  }
  return count;
}

export function filterMembersForChosenSkill(params: {
  members: Array<{ user: UserProfile; availability?: PlanningAvailability }>;
  pole: PlanningPole;
  skillLabel: string;
  showAllMembers: boolean;
  availabilityFilter: SlotAvailabilityFilter;
  query: string;
}): Array<{ user: UserProfile; availability?: PlanningAvailability; matchesPole: boolean; matchesSkill: boolean }> {
  const { members, pole, skillLabel, showAllMembers, availabilityFilter, query } = params;
  const sorted = sortMembersForPoleSelection(members, pole);

  const enriched = sorted.map(item => ({
    ...item,
    matchesSkill: skillLabel.trim()
      ? memberHasSkillMatch(item.user, pole, skillLabel, item.availability)
      : item.matchesPole
  }));

  const scoped = showAllMembers
    ? [...enriched].sort((a, b) => {
        // Keep availability order first, then prioritize members matching the chosen instrument
        if (a.matchesSkill !== b.matchesSkill) {
          const availOrder = (s?: PlanningAvailabilityStatus) =>
            s === 'available' ? 0 : s === 'maybe' ? 1 : !s ? 2 : 3;
          const aAv = availOrder(a.availability?.status);
          const bAv = availOrder(b.availability?.status);
          if (aAv !== bAv) return aAv - bAv;
          return a.matchesSkill ? -1 : 1;
        }
        return 0;
      })
    : enriched.filter(item => isAvailableOrMaybe(item.availability) && item.matchesSkill);

  const byAvail =
    availabilityFilter === 'all'
      ? scoped
      : scoped.filter(item => item.availability?.status === availabilityFilter);

  const trimmed = query.trim();
  if (!trimmed) return byAvail;

  const allowedUids = new Set(filterPlanningMembersByQuery(byAvail, trimmed).map(m => m.user.uid));
  return byAvail.filter(m => allowedUids.has(m.user.uid));
}

export function suggestRoleLabelForMemberInPole(
  user: UserProfile,
  pole: PlanningPole,
  suggestedRoles: string[]
): string {
  if (pole === 'musique') {
    const firstInst = (user.instruments || []).find(s => s.trim().length > 0);
    if (firstInst) return firstInst.trim().slice(0, 80);
  } else if (pole === 'chant') {
    const firstVocal = (user.vocalRoles || []).find(s => s.trim().length > 0);
    if (firstVocal) return firstVocal.trim().slice(0, 80);
    if (user.vocalProfile?.voiceType?.trim()) return user.vocalProfile.voiceType.trim().slice(0, 80);
  } else if (pole === 'regie') {
    const firstRegie = (user.regieRoles || []).find(s => s.trim().length > 0);
    if (firstRegie) return firstRegie.trim().slice(0, 80);
  }
  return suggestedRoles[0] || (pole === 'regie' ? DEFAULT_REGIE_ROLES[0] : 'Autre');
}

export const PLANNING_HALF_HOUR_SLOTS: string[] = Array.from({ length: 48 }, (_, idx) => {
  const hour = String((8 + Math.floor(idx / 2)) % 24).padStart(2, '0');
  const min = idx % 2 === 0 ? '00' : '30';
  return `${hour}:${min}`;
});

const getPlanningSlotSortMinutes = (hhmm: string): number | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh > 23 || mm > 59) return null;
  return (hh * 60 + mm - 480 + 1440) % 1440;
};

export function normalizePlanningTimeFromEight(value?: string | null): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) return '';
  const match = /^(\d{2}):(\d{2})$/.exec(clean);
  if (!match) return clean;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh <= 23 && mm <= 59 && hh < 8) {
    return '08:00';
  }
  return clean;
}

export function buildTimeSelectOptions(currentValue?: string | null): string[] {
  const clean = typeof currentValue === 'string' ? currentValue.trim() : '';
  if (!clean || PLANNING_HALF_HOUR_SLOTS.includes(clean)) {
    return PLANNING_HALF_HOUR_SLOTS;
  }
  if (/^\d{2}:\d{2}$/.test(clean) && getPlanningSlotSortMinutes(clean) !== null) {
    return [...PLANNING_HALF_HOUR_SLOTS, clean].sort((a, b) => {
      const ka = getPlanningSlotSortMinutes(a) ?? 0;
      const kb = getPlanningSlotSortMinutes(b) ?? 0;
      return ka - kb;
    });
  }
  return [clean, ...PLANNING_HALF_HOUR_SLOTS];
}

export function buildGoogleMapsDirectionsUrl(destination?: string | null): string | null {
  const clean = typeof destination === 'string' ? destination.trim() : '';
  if (!clean) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(clean)}`;
}

export function resolvePlanningLocationAddress(
  locationName?: string | null,
  explicitAddress?: string | null,
  libraryLocations: PlanningLocation[] = []
): string | null {
  const cleanExplicit = typeof explicitAddress === 'string' ? explicitAddress.trim() : '';
  if (cleanExplicit) return cleanExplicit;
  const cleanName = typeof locationName === 'string' ? locationName.trim().toLowerCase() : '';
  if (!cleanName) return null;
  const match = libraryLocations.find(loc => (loc.name || '').trim().toLowerCase() === cleanName);
  const matchAddress = typeof match?.address === 'string' ? match.address.trim() : '';
  return matchAddress || null;
}

export function resolveMembersForTeamScope<T extends { user: UserProfile }>(
  members: T[],
  assignedTeam: PlanningTeam | PlanningTeam[] | null | undefined,
  showAllTeams: boolean
): T[] {
  const teams = Array.isArray(assignedTeam)
    ? assignedTeam.filter(Boolean)
    : assignedTeam
      ? [assignedTeam]
      : [];
  if (teams.length === 0 || showAllTeams) return members;
  const teamUids = new Set<string>();
  for (const team of teams) {
    for (const m of team.members || []) {
      const uid = typeof m.uid === 'string' ? m.uid.trim() : '';
      if (uid) teamUids.add(uid);
    }
  }
  return members.filter(item => teamUids.has(item.user.uid));
}

export function resolveTeamDefaultLocationPatch(
  currentLocation: string | null | undefined,
  currentLocationAddress: string | null | undefined,
  team: PlanningTeam | null | undefined,
  libraryLocations: PlanningLocation[] = []
): { location: string; locationAddress: string; applied: boolean } {
  const existingLoc = typeof currentLocation === 'string' ? currentLocation.trim() : '';
  const existingAddr = typeof currentLocationAddress === 'string' ? currentLocationAddress.trim() : '';
  if (existingLoc) {
    return {
      location: existingLoc,
      locationAddress:
        existingAddr || resolvePlanningLocationAddress(existingLoc, null, libraryLocations) || '',
      applied: false
    };
  }

  const teamLoc = typeof team?.defaultLocation === 'string' ? team.defaultLocation.trim() : '';
  if (!teamLoc) {
    return { location: '', locationAddress: existingAddr, applied: false };
  }

  const resolvedAddr =
    resolvePlanningLocationAddress(teamLoc, team?.defaultLocationAddress, libraryLocations) || '';
  return {
    location: teamLoc,
    locationAddress: resolvedAddr,
    applied: true
  };
}

export function findPlanningLocationByName(
  locationName?: string | null,
  libraryLocations: PlanningLocation[] = []
): PlanningLocation | undefined {
  const cleanName = typeof locationName === 'string' ? locationName.trim().toLowerCase() : '';
  if (!cleanName) return undefined;
  return libraryLocations.find(loc => (loc.name || '').trim().toLowerCase() === cleanName);
}

export function resolveLocationRehearsalDefaults(
  locationName?: string | null,
  locationAddress?: string | null,
  libraryLocations: PlanningLocation[] = []
): { location: string; locationAddress: string; time: string } {
  const matched = findPlanningLocationByName(locationName, libraryLocations);
  const customRehLoc =
    typeof matched?.defaultRehearsalLocation === 'string'
      ? matched.defaultRehearsalLocation.trim()
      : '';
  const targetLoc = customRehLoc || (typeof locationName === 'string' ? locationName.trim() : '');
  const targetAddr = customRehLoc
    ? resolvePlanningLocationAddress(
        customRehLoc,
        matched?.defaultRehearsalLocationAddress,
        libraryLocations
      ) || ''
    : resolvePlanningLocationAddress(locationName, locationAddress, libraryLocations) || '';
  const targetTime = normalizePlanningTimeFromEight(matched?.defaultRehearsalTime);

  return {
    location: targetLoc,
    locationAddress: targetAddr,
    time: targetTime
  };
}

export const MAX_RECURRENCE_OCCURRENCES = 52;

export type PlanningRecurrenceDurationPreset = '1m' | '3m' | '6m' | '1y' | 'custom';

export const RECURRENCE_FREQUENCY_LABELS: Record<'weekly' | 'biweekly' | 'monthly', string> = {
  weekly: 'Hebdomadaire',
  biweekly: 'Toutes les 2 semaines',
  monthly: 'Mensuelle'
};

const addMonthsUtcIso = (year: number, monthIndex0: number, day: number, monthsToAdd: number): string => {
  const totalMonths = year * 12 + monthIndex0 + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  const dt = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  return dt.toISOString().slice(0, 10);
};

export function computeRecurrenceEndDate(
  startDateIso: string,
  preset: PlanningRecurrenceDurationPreset,
  customUntil?: string
): string {
  if (!isValidIsoDate(startDateIso)) return '';
  if (preset === 'custom') {
    return customUntil && isValidIsoDate(customUntil) ? customUntil : '';
  }
  const [y, m, d] = startDateIso.split('-').map(Number);
  const months =
    preset === '1m' ? 1 : preset === '3m' ? 3 : preset === '6m' ? 6 : 12;
  return addMonthsUtcIso(y, m - 1, d, months);
}

export function generateRecurringDates(
  startDateIso: string,
  frequency: 'weekly' | 'biweekly' | 'monthly',
  endDateIso: string,
  options?: { includeStart?: boolean; maxOccurrences?: number }
): string[] {
  if (!isValidIsoDate(startDateIso) || !isValidIsoDate(endDateIso)) return [];
  if (endDateIso < startDateIso) return [];

  const includeStart = options?.includeStart ?? true;
  const maxOccurrences = Math.max(1, options?.maxOccurrences ?? MAX_RECURRENCE_OCCURRENCES);
  const [startY, startM, startD] = startDateIso.split('-').map(Number);

  const results: string[] = [];
  let step = includeStart ? 0 : 1;

  while (results.length < maxOccurrences) {
    let candidate = '';
    if (frequency === 'monthly') {
      candidate = addMonthsUtcIso(startY, startM - 1, startD, step);
    } else {
      const stepDays = frequency === 'biweekly' ? 14 : 7;
      const dt = new Date(Date.UTC(startY, startM - 1, startD + step * stepDays));
      candidate = dt.toISOString().slice(0, 10);
    }

    if (candidate > endDateIso) break;
    results.push(candidate);
    step++;
  }

  return results;
}

export function findSeriesTargetsToAffect<
  T extends { id: string; date: string; eventType?: string; assignment?: { recurrenceId?: string | null } }
>(
  targets: T[],
  sourceTarget: T,
  scope: 'this_only' | 'this_and_following' | 'all_series'
): T[] {
  const recId = sourceTarget.assignment?.recurrenceId?.trim();
  if (scope === 'this_only' || !recId) {
    return [sourceTarget];
  }
  return targets
    .filter(
      (t) =>
        t.eventType !== 'repetition' &&
        t.assignment?.recurrenceId === recId &&
        (scope === 'all_series' ||
          t.id === sourceTarget.id ||
          (isValidIsoDate(t.date) && isValidIsoDate(sourceTarget.date) && t.date >= sourceTarget.date))
    )
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

export interface ResolvedSetlistSongLead {
  uid: string | null;
  name: string | null;
  isInherited: boolean;
}

function isLeadSameAsDirector(
  setlist: Pick<Setlist, 'directorUid' | 'directorName'> | null | undefined,
  lead: { uid?: string | null; name?: string | null }
): boolean {
  const leadUid = lead.uid?.trim() || null;
  const leadName = lead.name?.trim() || null;
  const dirUid = setlist?.directorUid?.trim() || null;
  const dirName = setlist?.directorName?.trim() || null;
  const sameByUid = Boolean(dirUid && leadUid && dirUid === leadUid);
  const sameByName = Boolean(
    dirName && leadName && dirName.toLowerCase() === leadName.toLowerCase() && (!dirUid || !leadUid)
  );
  return sameByUid || sameByName;
}

export function resolveSetlistSongLead(
  setlist?: Pick<Setlist, 'directorUid' | 'directorName' | 'songOverrides'> | null,
  songId?: string | null
): ResolvedSetlistSongLead {
  const override = songId ? setlist?.songOverrides?.[songId] : undefined;
  const overrideName = typeof override?.leadName === 'string' ? override.leadName.trim() : '';
  if (overrideName) {
    const overrideUid = override?.leadUid || null;
    const isInherited = isLeadSameAsDirector(setlist, { uid: overrideUid, name: overrideName });
    return {
      uid: overrideUid,
      name: overrideName,
      isInherited
    };
  }
  const directorName = typeof setlist?.directorName === 'string' ? setlist.directorName.trim() : '';
  if (directorName) {
    return {
      uid: setlist?.directorUid || null,
      name: directorName,
      isInherited: true
    };
  }
  return { uid: null, name: null, isInherited: true };
}

export function buildSongLeadOverridePatch(
  setlist: Pick<Setlist, 'directorUid' | 'directorName'> | null | undefined,
  next: { uid: string | null; name: string | null }
): { leadUid: string | null; leadName: string | null } {
  const nextUid = next.uid?.trim() || null;
  const nextName = next.name?.trim() || null;
  if (!nextUid && !nextName) {
    return { leadUid: null, leadName: null };
  }
  if (isLeadSameAsDirector(setlist, { uid: nextUid, name: nextName })) {
    return { leadUid: null, leadName: null };
  }
  return { leadUid: nextUid, leadName: nextName };
}

export function formatMemberLeadOptionLabel(
  user: Pick<UserProfile, 'displayName' | 'email'>,
  availability?: Pick<PlanningAvailability, 'status'>
): string {
  const baseName = formatMemberDisplayName(user.displayName || user.email, 'Membre');
  if (availability?.status === 'available') return `${baseName} (Disponible)`;
  if (availability?.status === 'maybe') return `${baseName} (À confirmer)`;
  if (availability?.status === 'unavailable') return `${baseName} (Absent)`;
  return baseName;
}

export type UpcomingPresenceFilter = 'all' | 'assigned' | 'available';

export interface UpcomingPresenceTargetLike {
  date: string;
  hasValidDate: boolean;
  slots: PlanningSlot[];
}

export interface UpcomingPresenceEntry<T extends UpcomingPresenceTargetLike> {
  target: T;
  mySlots: PlanningSlot[];
  isAssigned: boolean;
  isAvailable: boolean;
}

export function filterUpcomingPresenceTargets<T extends UpcomingPresenceTargetLike>(
  targets: T[],
  options: {
    uid?: string | null;
    todayIso: string;
    availabilityByDate: Map<string, Pick<PlanningAvailability, 'status'>>;
    filter?: UpcomingPresenceFilter;
  }
): UpcomingPresenceEntry<T>[] {
  const uid = options.uid?.trim();
  if (!uid) return [];
  const filter = options.filter ?? 'all';
  const result: UpcomingPresenceEntry<T>[] = [];

  for (const target of targets) {
    if (!target.hasValidDate || !isValidIsoDate(target.date) || target.date < options.todayIso) {
      continue;
    }
    const mySlots = target.slots.filter(s => s.uid === uid);
    const isAssigned = mySlots.length > 0;
    const isAvailable = options.availabilityByDate.get(target.date)?.status === 'available';
    if (!isAssigned && !isAvailable) continue;
    if (filter === 'assigned' && !isAssigned) continue;
    if (filter === 'available' && (isAssigned || !isAvailable)) continue;
    result.push({ target, mySlots, isAssigned, isAvailable });
  }

  return result;
}

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h * 60 + m;
}

export interface DayTimelineTargetLike {
  id: string;
  title: string;
  eventType?: PlanningEventType;
  parentTitle?: string | null;
  slots: PlanningSlot[];
  assignment?: {
    callTime?: string;
    serviceTime?: string;
    rehearsalTime?: string;
    location?: string;
    rehearsalLocation?: string;
  };
}

export interface DayTimelineEntry<T extends DayTimelineTargetLike> {
  key: string;
  kind: 'service' | 'call' | 'repetition' | 'linked_rehearsal';
  target: T;
  startMin: number;
  endMin: number;
  timeLabel: string;
  columnIndex: number;
  columnCount: number;
}

export interface DayTimelineLayout<T extends DayTimelineTargetLike> {
  timedEntries: DayTimelineEntry<T>[];
  timelessTargets: T[];
  timelessRehearsals: T[];
}

export function buildDayTimelineLayout<T extends DayTimelineTargetLike>(
  dayTargets: T[],
  dayRehearsals: T[]
): DayTimelineLayout<T> {
  const rawEntries: Array<Omit<DayTimelineEntry<T>, 'columnIndex' | 'columnCount'>> = [];
  const timelessTargets: T[] = [];
  const timelessRehearsals: T[] = [];

  for (const target of dayTargets) {
    const isRep = target.eventType === 'repetition';
    if (isRep) {
      const repTimeStr = (target.assignment?.serviceTime || target.assignment?.rehearsalTime || '').trim();
      const repMin = parseTimeToMinutes(repTimeStr);
      if (repMin === null) {
        timelessTargets.push(target);
      } else {
        const endMin = Math.min(1440, repMin + 60);
        rawEntries.push({
          key: `tl_rep_${target.id}`,
          kind: 'repetition',
          target,
          startMin: repMin,
          endMin,
          timeLabel: repTimeStr
        });
      }
      continue;
    }

    const callTimeStr = (target.assignment?.callTime || '').trim();
    const serviceTimeStr = (target.assignment?.serviceTime || '').trim();
    const callMin = parseTimeToMinutes(callTimeStr);
    const serviceMin = parseTimeToMinutes(serviceTimeStr);

    if (serviceMin === null && callMin === null) {
      timelessTargets.push(target);
      continue;
    }

    if (callMin !== null && serviceMin !== null && callMin < serviceMin) {
      rawEntries.push({
        key: `tl_call_${target.id}`,
        kind: 'call',
        target,
        startMin: callMin,
        endMin: Math.max(callMin + 30, serviceMin),
        timeLabel: callTimeStr
      });
    }

    const mainMin = serviceMin ?? callMin!;
    const mainLabel = serviceMin !== null ? serviceTimeStr : callTimeStr;
    rawEntries.push({
      key: `tl_srv_${target.id}`,
      kind: 'service',
      target,
      startMin: mainMin,
      endMin: Math.min(1440, mainMin + 60),
      timeLabel: mainLabel
    });
  }

  for (const reh of dayRehearsals) {
    const rehTimeStr = (reh.assignment?.rehearsalTime || '').trim();
    const rehMin = parseTimeToMinutes(rehTimeStr);
    if (rehMin === null) {
      timelessRehearsals.push(reh);
    } else {
      rawEntries.push({
        key: `tl_linked_reh_${reh.id}`,
        kind: 'linked_rehearsal',
        target: reh,
        startMin: rehMin,
        endMin: Math.min(1440, rehMin + 60),
        timeLabel: rehTimeStr
      });
    }
  }

  rawEntries.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // Assign side-by-side columns per overlapping cluster
  const timedEntries: DayTimelineEntry<T>[] = [];
  let clusterItems: Array<{ entry: Omit<DayTimelineEntry<T>, 'columnIndex' | 'columnCount'>; col: number }> = [];
  let colEnds: number[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    const count = Math.max(1, colEnds.length);
    for (const item of clusterItems) {
      timedEntries.push({
        ...item.entry,
        columnIndex: item.col,
        columnCount: count
      });
    }
    clusterItems = [];
    colEnds = [];
    clusterMaxEnd = -1;
  };

  for (const entry of rawEntries) {
    if (clusterItems.length > 0 && entry.startMin >= clusterMaxEnd) {
      flushCluster();
    }
    let col = colEnds.findIndex(end => end <= entry.startMin);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(entry.endMin);
    } else {
      colEnds[col] = entry.endMin;
    }
    clusterMaxEnd = Math.max(clusterMaxEnd, entry.endMin);
    clusterItems.push({ entry, col });
  }
  if (clusterItems.length > 0) flushCluster();

  return { timedEntries, timelessTargets, timelessRehearsals };
}

export const PLANNING_EVENT_TYPES_CACHE_KEY = 'melobook_planning_event_types_config';
export const MAX_PLANNING_EVENT_TYPES = 40;
export const DEFAULT_PLANNING_EVENT_TYPES: string[] = [
  'Culte',
  'Célébration',
  'Retraite',
  'Baptême',
  'Conférence'
];

export const DEFAULT_PLANNING_EVENT_TYPES_CONFIG: PlanningEventTypesConfig = {
  id: 'event_types',
  eventTypes: [...DEFAULT_PLANNING_EVENT_TYPES]
};

export function sanitizePlanningEventTypeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLANNING_EVENT_TYPES];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().slice(0, 80);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= MAX_PLANNING_EVENT_TYPES) break;
  }
  return result.length > 0 ? result : [...DEFAULT_PLANNING_EVENT_TYPES];
}

export function sanitizePlanningEventTypesConfig(raw: unknown): PlanningEventTypesConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    id: 'event_types',
    eventTypes: sanitizePlanningEventTypeList(obj.eventTypes),
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    updatedAt: obj.updatedAt
  };
}

export function readCachedPlanningEventTypesConfig(): PlanningEventTypesConfig {
  if (typeof window === 'undefined') return DEFAULT_PLANNING_EVENT_TYPES_CONFIG;
  try {
    const raw = localStorage.getItem(PLANNING_EVENT_TYPES_CACHE_KEY);
    if (!raw) return DEFAULT_PLANNING_EVENT_TYPES_CONFIG;
    return sanitizePlanningEventTypesConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_PLANNING_EVENT_TYPES_CONFIG;
  }
}

export function writeCachedPlanningEventTypesConfig(config: PlanningEventTypesConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      PLANNING_EVENT_TYPES_CACHE_KEY,
      JSON.stringify({
        id: 'event_types',
        eventTypes: config.eventTypes
      })
    );
  } catch {}
}

export function getPlanningTimeOfDayLabel(
  serviceTime?: string | null,
  callTime?: string | null
): 'Matin' | 'Après-midi' | 'Soir' | null {
  const primary = (serviceTime || '').trim() || (callTime || '').trim();
  if (!primary) return null;
  const normalized = primary.toLowerCase().replace('h', ':');
  const match = normalized.match(/^(\d{1,2})(?::(\d{1,2}))?/);
  if (!match) return null;
  const hours = Number(match[1]);
  if (!Number.isFinite(hours) || hours < 0 || hours > 23) return null;
  if (hours < 12) return 'Matin';
  if (hours < 18) return 'Après-midi';
  return 'Soir';
}

export function buildDefaultPlanningEventTitle(params: {
  eventCategory?: string | null;
  eventType?: PlanningEventType;
  serviceTime?: string | null;
  callTime?: string | null;
}): string {
  const baseLabel =
    (params.eventCategory || '').trim() ||
    (params.eventType === 'repetition' ? 'Répétition' : 'Culte');
  const period = getPlanningTimeOfDayLabel(params.serviceTime, params.callTime);
  const full = period ? `${baseLabel} · ${period}` : baseLabel;
  return full.slice(0, 200);
}

export const MAX_PLANNING_MOMENTS = 50;
export const PLANNING_MOMENT_TYPES_CACHE_KEY = 'melobook_planning_moment_types_config';
export const MAX_PLANNING_MOMENT_TYPES = 40;

export const PLANNING_MOMENT_TYPE_COLORS: PlanningMomentTypeColor[] = [
  'sky',
  'emerald',
  'indigo',
  'rose',
  'purple',
  'amber',
  'cyan',
  'slate'
];

const VALID_PLANNING_MOMENT_TYPE_COLORS = new Set<PlanningMomentTypeColor>(PLANNING_MOMENT_TYPE_COLORS);

export const PLANNING_MOMENT_TYPE_OPTIONS: PlanningMomentTypeOption[] = [
  { value: 'accueil', label: 'Accueil', color: 'sky' },
  { value: 'louange', label: 'Louange', color: 'emerald' },
  { value: 'predication', label: 'Prédication', color: 'indigo' },
  { value: 'sainte_cene', label: 'Sainte Cène', color: 'rose' },
  { value: 'priere', label: 'Prière', color: 'purple' },
  { value: 'temoignage', label: 'Témoignage', color: 'amber' },
  { value: 'bapteme', label: 'Baptême', color: 'cyan' },
  { value: 'autre', label: 'Autre', color: 'slate' }
];

export const DEFAULT_PLANNING_MOMENT_TYPES_CONFIG: PlanningMomentTypesConfig = {
  id: 'moment_types',
  momentTypes: PLANNING_MOMENT_TYPE_OPTIONS.map(o => ({ ...o }))
};

export function buildPlanningMomentTypeSlug(
  label: string,
  existingValues: Iterable<string> = []
): string {
  const taken = new Set(Array.from(existingValues, v => v.toLowerCase()));
  const baseRaw = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const base = baseRaw || 'moment';
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base.slice(0, 32)}_${counter}`)) {
    counter += 1;
  }
  return `${base.slice(0, 32)}_${counter}`;
}

export function sanitizePlanningMomentTypeList(raw: unknown): PlanningMomentTypeOption[] {
  if (!Array.isArray(raw)) return PLANNING_MOMENT_TYPE_OPTIONS.map(o => ({ ...o }));
  const seenValues = new Set<string>();
  const seenLabels = new Set<string>();
  const result: PlanningMomentTypeOption[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawLabel = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    if (!rawLabel) continue;
    const labelKey = rawLabel.toLowerCase();
    if (seenLabels.has(labelKey)) continue;

    const rawValue = typeof obj.value === 'string' ? obj.value.trim().slice(0, 40) : '';
    const value = /^[a-zA-Z0-9_-]{1,40}$/.test(rawValue)
      ? rawValue
      : buildPlanningMomentTypeSlug(rawLabel, seenValues);
    const valueKey = value.toLowerCase();
    if (seenValues.has(valueKey)) continue;

    const color: PlanningMomentTypeColor =
      typeof obj.color === 'string' && VALID_PLANNING_MOMENT_TYPE_COLORS.has(obj.color as PlanningMomentTypeColor)
        ? (obj.color as PlanningMomentTypeColor)
        : 'slate';

    seenValues.add(valueKey);
    seenLabels.add(labelKey);
    result.push({ value, label: rawLabel, color });
    if (result.length >= MAX_PLANNING_MOMENT_TYPES) break;
  }

  return result.length > 0 ? result : PLANNING_MOMENT_TYPE_OPTIONS.map(o => ({ ...o }));
}

export function sanitizePlanningMomentTypesConfig(raw: unknown): PlanningMomentTypesConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    id: 'moment_types',
    momentTypes: sanitizePlanningMomentTypeList(obj.momentTypes),
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    updatedAt: obj.updatedAt
  };
}

export function readCachedPlanningMomentTypesConfig(): PlanningMomentTypesConfig {
  if (typeof window === 'undefined') return DEFAULT_PLANNING_MOMENT_TYPES_CONFIG;
  try {
    const raw = localStorage.getItem(PLANNING_MOMENT_TYPES_CACHE_KEY);
    if (!raw) return DEFAULT_PLANNING_MOMENT_TYPES_CONFIG;
    return sanitizePlanningMomentTypesConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_PLANNING_MOMENT_TYPES_CONFIG;
  }
}

export function writeCachedPlanningMomentTypesConfig(config: PlanningMomentTypesConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      PLANNING_MOMENT_TYPES_CACHE_KEY,
      JSON.stringify({
        id: 'moment_types',
        momentTypes: config.momentTypes
      })
    );
  } catch {}
}

export function inferPlanningMomentTypeFromLabel(label?: string | null): PlanningMomentType {
  const words = extractNormalizedWords(label || '').join(' ');
  if (!words) return 'autre';
  if (words.includes('louange') || words.includes('adoration') || words.includes('chant')) return 'louange';
  if (words.includes('predic') || words.includes('message') || words.includes('enseignement') || words.includes('conference')) return 'predication';
  if (words.includes('cene') || words.includes('communion')) return 'sainte_cene';
  if (words.includes('bapteme')) return 'bapteme';
  if (words.includes('accueil') || words.includes('annonce')) return 'accueil';
  if (words.includes('priere') || words.includes('intercession')) return 'priere';
  if (words.includes('temoignage')) return 'temoignage';
  return 'autre';
}

export function normalizePlanningMomentType(
  raw: unknown,
  fallbackLabel?: string | null
): PlanningMomentType {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^[a-zA-Z0-9_-]{1,60}$/.test(trimmed)) {
      return trimmed as PlanningMomentType;
    }
  }
  return inferPlanningMomentTypeFromLabel(fallbackLabel);
}

export function getPlanningMomentTypeMeta(
  type?: PlanningMomentType | null,
  momentTypes: PlanningMomentTypeOption[] = PLANNING_MOMENT_TYPE_OPTIONS
): PlanningMomentTypeOption {
  const fromConfig = momentTypes.find(o => o.value === type);
  if (fromConfig) return fromConfig;
  const fromDefaults = PLANNING_MOMENT_TYPE_OPTIONS.find(o => o.value === type);
  if (fromDefaults) return fromDefaults;
  if (typeof type === 'string' && type.trim() && type !== 'autre') {
    const readable = type.replace(/[_-]+/g, ' ').trim();
    const label = readable.charAt(0).toUpperCase() + readable.slice(1);
    return { value: type, label, color: 'slate' };
  }
  return { value: 'autre', label: 'Autre', color: 'slate' };
}

export function getPlanningMomentTypeLabel(
  type?: PlanningMomentType | null,
  momentTypes: PlanningMomentTypeOption[] = PLANNING_MOMENT_TYPE_OPTIONS
): string {
  return getPlanningMomentTypeMeta(type, momentTypes).label;
}

export function sanitizePlanningMoments(raw: unknown): PlanningMoment[] {
  if (!Array.isArray(raw)) return [];
  const indexed = raw
    .map((item, idx) => ({ item, idx }))
    .filter(entry => entry.item && typeof entry.item === 'object')
    .sort((a, b) => {
      const ao = typeof (a.item as PlanningMoment).order === 'number' && Number.isFinite((a.item as PlanningMoment).order)
        ? (a.item as PlanningMoment).order
        : a.idx;
      const bo = typeof (b.item as PlanningMoment).order === 'number' && Number.isFinite((b.item as PlanningMoment).order)
        ? (b.item as PlanningMoment).order
        : b.idx;
      return ao - bo || a.idx - b.idx;
    });

  const clean: PlanningMoment[] = [];
  for (let i = 0; i < indexed.length && clean.length < MAX_PLANNING_MOMENTS; i++) {
    const m = indexed[i].item as Record<string, unknown>;
    const label = (typeof m.label === 'string' ? m.label.trim() : '').slice(0, 120);
    if (!label) continue;
    const rawId = typeof m.id === 'string' ? m.id.trim() : '';
    const id = (rawId || `mom_${Date.now().toString(36)}_${i}`).slice(0, 128);
    const momentType = normalizePlanningMomentType(m.momentType, label);
    const startTime =
      typeof m.startTime === 'string' && m.startTime.trim()
        ? m.startTime.trim().slice(0, 20)
        : null;
    const rawDuration = m.durationMinutes;
    const durationMinutes =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
        ? Math.min(1440, Math.round(rawDuration))
        : null;
    const speakerUid =
      typeof m.speakerUid === 'string' && m.speakerUid.trim()
        ? m.speakerUid.trim().slice(0, 128)
        : null;
    const speakerName =
      typeof m.speakerName === 'string' && m.speakerName.trim()
        ? m.speakerName.trim().slice(0, 120)
        : null;
    const techNotes =
      typeof m.techNotes === 'string' && m.techNotes.trim()
        ? m.techNotes.trim().slice(0, 1000)
        : null;
    const setlistId =
      typeof m.setlistId === 'string' && m.setlistId.trim()
        ? m.setlistId.trim().slice(0, 128)
        : null;
    const setlistName =
      typeof m.setlistName === 'string' && m.setlistName.trim()
        ? m.setlistName.trim().slice(0, 200)
        : null;

    clean.push({
      id,
      order: clean.length,
      label,
      momentType,
      ...(startTime ? { startTime } : {}),
      ...(durationMinutes !== null ? { durationMinutes } : {}),
      ...(speakerUid ? { speakerUid } : {}),
      ...(speakerName ? { speakerName } : {}),
      ...(techNotes ? { techNotes } : {}),
      ...(setlistId ? { setlistId } : {}),
      ...(setlistName ? { setlistName } : {})
    });
  }

  return clean;
}

export function reorderPlanningMoments(
  moments: PlanningMoment[],
  index: number,
  direction: 'up' | 'down'
): PlanningMoment[] {
  const list = sanitizePlanningMoments(moments);
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next.map((m, idx) => ({ ...m, order: idx }));
}

export function applyPlanningMomentsOrder(moments: PlanningMoment[]): PlanningMoment[] {
  return sanitizePlanningMoments(moments.map((m, idx) => ({ ...m, order: idx })));
}

export function hasPlanningMomentsOrderChanged(
  prev: PlanningMoment[],
  next: PlanningMoment[]
): boolean {
  if (prev.length !== next.length) return true;
  return prev.some((m, idx) => m.id !== next[idx]?.id);
}

export function computeTotalMomentsDuration(moments?: PlanningMoment[] | null): number {
  if (!Array.isArray(moments) || moments.length === 0) return 0;
  return moments.reduce((acc, m) => {
    const mins = typeof m?.durationMinutes === 'number' && Number.isFinite(m.durationMinutes) && m.durationMinutes > 0
      ? m.durationMinutes
      : 0;
    return acc + mins;
  }, 0);
}

interface PresetMomentSeed {
  label: string;
  momentType: PlanningMomentType;
  durationMinutes: number;
}

export function buildPresetMomentsForEvent(
  eventCategory?: string | null,
  defaultSetlist?: { id?: string | null; name?: string | null } | null
): PlanningMoment[] {
  const norm = extractNormalizedWords(eventCategory || '').join(' ');
  let seeds: PresetMomentSeed[];

  if (norm.includes('bapteme')) {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 5 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 25 },
      { label: 'Témoignages & Baptême', momentType: 'bapteme', durationMinutes: 30 },
      { label: 'Prédication', momentType: 'predication', durationMinutes: 20 },
      { label: 'Prière', momentType: 'priere', durationMinutes: 10 }
    ];
  } else if (norm.includes('retraite')) {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 15 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 30 },
      { label: 'Prédication / Session', momentType: 'predication', durationMinutes: 45 },
      { label: 'Prière', momentType: 'priere', durationMinutes: 20 }
    ];
  } else if (norm.includes('conference')) {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 10 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 20 },
      { label: 'Conférence / Prédication', momentType: 'predication', durationMinutes: 50 },
      { label: 'Prière & Échanges', momentType: 'priere', durationMinutes: 15 }
    ];
  } else if (norm.includes('celebration')) {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 5 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 30 },
      { label: 'Témoignage', momentType: 'temoignage', durationMinutes: 10 },
      { label: 'Prédication', momentType: 'predication', durationMinutes: 30 },
      { label: 'Prière', momentType: 'priere', durationMinutes: 10 }
    ];
  } else if (norm.includes('culte')) {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 5 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 25 },
      { label: 'Prédication', momentType: 'predication', durationMinutes: 35 },
      { label: 'Sainte Cène', momentType: 'sainte_cene', durationMinutes: 10 },
      { label: 'Prière', momentType: 'priere', durationMinutes: 10 }
    ];
  } else {
    seeds = [
      { label: 'Accueil', momentType: 'accueil', durationMinutes: 5 },
      { label: 'Louange', momentType: 'louange', durationMinutes: 25 },
      { label: 'Intervention', momentType: 'autre', durationMinutes: 30 },
      { label: 'Prière', momentType: 'priere', durationMinutes: 10 }
    ];
  }

  const linkedId = defaultSetlist?.id?.trim() || null;
  const linkedName = defaultSetlist?.name?.trim() || null;
  const stamp = Date.now().toString(36);

  return seeds.map((seed, idx) => ({
    id: `mom_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    order: idx,
    label: seed.label,
    momentType: seed.momentType,
    durationMinutes: seed.durationMinutes,
    ...(seed.momentType === 'louange' && linkedId
      ? { setlistId: linkedId, ...(linkedName ? { setlistName: linkedName } : {}) }
      : {})
  }));
}

export function bindSetlistToLouangeMoments(
  moments: PlanningMoment[],
  setlist: { id?: string | null; name?: string | null }
): PlanningMoment[] {
  const sid = setlist.id?.trim() || null;
  const sname = setlist.name?.trim() || null;
  if (!sid) return sanitizePlanningMoments(moments);
  return sanitizePlanningMoments(moments).map(m => {
    const resolvedType = normalizePlanningMomentType(m.momentType, m.label);
    if (resolvedType === 'louange' && !m.setlistId) {
      return {
        ...m,
        setlistId: sid,
        ...(sname ? { setlistName: sname } : {})
      };
    }
    return m;
  });
}

export function buildDerouleSetlistEntry(
  setlist: { id: string; name: string },
  order = 0,
  startTime?: string | null
): PlanningMoment {
  const sid = setlist.id.trim().slice(0, 128);
  const sname = (setlist.name || 'Setlist').trim().slice(0, 200) || 'Setlist';
  const cleanTime = typeof startTime === 'string' && startTime.trim() ? startTime.trim().slice(0, 20) : null;
  return {
    id: `deroule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    order,
    label: sname.slice(0, 120),
    momentType: 'louange',
    setlistId: sid,
    setlistName: sname,
    ...(cleanTime ? { startTime: cleanTime } : {})
  };
}

export function sanitizeDerouleSetlistMoments(raw: unknown): PlanningMoment[] {
  if (!Array.isArray(raw)) return [];
  const indexed = raw
    .map((item, idx) => ({ item, idx }))
    .filter(entry => entry.item && typeof entry.item === 'object')
    .sort((a, b) => {
      const ao = typeof (a.item as PlanningMoment).order === 'number' && Number.isFinite((a.item as PlanningMoment).order)
        ? (a.item as PlanningMoment).order
        : a.idx;
      const bo = typeof (b.item as PlanningMoment).order === 'number' && Number.isFinite((b.item as PlanningMoment).order)
        ? (b.item as PlanningMoment).order
        : b.idx;
      return ao - bo || a.idx - b.idx;
    });

  const clean: PlanningMoment[] = [];
  for (let i = 0; i < indexed.length && clean.length < MAX_PLANNING_MOMENTS; i++) {
    const m = indexed[i].item as Record<string, unknown>;
    const setlistId =
      typeof m.setlistId === 'string' && m.setlistId.trim()
        ? m.setlistId.trim().slice(0, 128)
        : null;
    if (!setlistId) continue;

    const rawSetlistName = typeof m.setlistName === 'string' ? m.setlistName.trim() : '';
    const rawLabel = typeof m.label === 'string' ? m.label.trim() : '';
    const resolvedName = (rawSetlistName || rawLabel || 'Setlist').slice(0, 200);
    const rawId = typeof m.id === 'string' ? m.id.trim() : '';
    const id = (rawId || `deroule_${Date.now().toString(36)}_${i}`).slice(0, 128);
    const startTime =
      typeof m.startTime === 'string' && m.startTime.trim()
        ? m.startTime.trim().slice(0, 20)
        : null;

    clean.push({
      id,
      order: clean.length,
      label: resolvedName.slice(0, 120),
      momentType: 'louange',
      setlistId,
      setlistName: resolvedName,
      ...(startTime ? { startTime } : {})
    });
  }

  return clean;
}

export function resolveDerouleSetlistEntries(params: {
  assignment?: Pick<PlanningAssignment, 'moments' | 'setlistId' | 'setlistName'> | null;
  primarySetlist?: Pick<Setlist, 'id' | 'name'> | null;
  setlistsById?: Map<string, Setlist>;
}): PlanningMoment[] {
  const { assignment, primarySetlist, setlistsById } = params;
  const fromMoments = sanitizeDerouleSetlistMoments(assignment?.moments);
  const filtered = setlistsById && setlistsById.size > 0
    ? fromMoments.filter(m => m.setlistId && setlistsById.has(m.setlistId))
    : fromMoments;

  const entries = filtered.map((m, idx) => {
    const liveSetlist = m.setlistId ? setlistsById?.get(m.setlistId) : undefined;
    const liveName = (liveSetlist?.name || m.setlistName || m.label || 'Setlist').trim();
    return {
      ...m,
      order: idx,
      label: liveName.slice(0, 120),
      setlistName: liveName.slice(0, 200)
    };
  });

  const primaryId = (primarySetlist?.id || assignment?.setlistId || '').trim();
  if (primaryId && !entries.some(e => e.setlistId === primaryId)) {
    const livePrimary = setlistsById?.get(primaryId);
    const primaryName = (livePrimary?.name || primarySetlist?.name || assignment?.setlistName || 'Setlist').trim();
    if (!setlistsById || setlistsById.size === 0 || livePrimary || primarySetlist) {
      const injected: PlanningMoment = {
        id: `deroule_primary_${primaryId}`,
        order: 0,
        label: primaryName.slice(0, 120),
        momentType: 'louange',
        setlistId: primaryId,
        setlistName: primaryName.slice(0, 200)
      };
      return [injected, ...entries].map((e, idx) => ({ ...e, order: idx }));
    }
  }

  return entries;
}

export function appendSetlistToDerouleMoments(
  moments: PlanningMoment[] | undefined,
  setlist: { id: string; name: string },
  startTime?: string | null
): PlanningMoment[] {
  const base = sanitizeDerouleSetlistMoments(moments);
  const nextEntry = buildDerouleSetlistEntry(setlist, base.length, startTime);
  return sanitizeDerouleSetlistMoments([...base, nextEntry]);
}

export function removeSetlistFromDerouleMoments(
  moments: PlanningMoment[] | undefined,
  target: { entryId?: string; setlistId?: string }
): PlanningMoment[] {
  const base = sanitizeDerouleSetlistMoments(moments);
  const filtered = base.filter(m => {
    if (target.entryId) return m.id !== target.entryId;
    if (target.setlistId) return m.setlistId !== target.setlistId;
    return true;
  });
  return filtered.map((m, idx) => ({ ...m, order: idx }));
}

export function resolvePrimarySetlistFromDeroule(
  moments: PlanningMoment[]
): { setlistId: string | null; setlistName: string | null } {
  const first = sanitizeDerouleSetlistMoments(moments)[0];
  if (!first || !first.setlistId) {
    return { setlistId: null, setlistName: null };
  }
  return {
    setlistId: first.setlistId,
    setlistName: (first.setlistName || first.label || '').trim() || null
  };
}

