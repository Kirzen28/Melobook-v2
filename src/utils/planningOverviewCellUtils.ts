import {
  AvailabilityRequest,
  PlanningAvailability,
  PlanningPole,
  PlanningSlot,
  PlanningTeam,
  UserProfile
} from '../types';
import { formatMemberDisplayName } from './memberNameUtils';
import { isAvailableOrMaybe, isSkillLabelMatch, memberHasSkillMatch } from './planningUtils';

export interface OverviewCellCandidate {
  user: UserProfile;
  displayName: string;
  availability?: PlanningAvailability;
  availabilityStatus: 'available' | 'maybe' | 'unknown';
  alreadyNotified: boolean;
}

export interface OverviewCellAssignedItem {
  slot: PlanningSlot;
  displayName: string;
  availability?: PlanningAvailability;
  isDeclined: boolean;
}

export interface BuildOverviewCellCandidatesInput {
  allUsers: UserProfile[];
  team: PlanningTeam | null;
  pole: PlanningPole;
  roleLabel: string;
  date: string;
  slots: PlanningSlot[];
  catalogRoles: string[];
  availabilitiesByDateUid: Map<string, PlanningAvailability>;
  availabilityRequests: AvailabilityRequest[];
  sessionNotifiedUids?: Set<string>;
}

export function isUserNotifiedForDate(
  uid: string,
  date: string,
  teamId: string | null,
  availabilityRequests: AvailabilityRequest[],
  sessionNotifiedUids?: Set<string>
): boolean {
  if (sessionNotifiedUids?.has(uid)) return true;
  if (!date) return false;
  return availabilityRequests.some(req => {
    if (!Array.isArray(req.dates) || !req.dates.includes(date)) return false;
    if (req.targetScope === 'all') return true;
    if (req.targetScope === 'teams' && teamId) {
      return Array.isArray(req.targetTeamIds) && req.targetTeamIds.includes(teamId);
    }
    if (req.targetScope === 'members') {
      return Array.isArray(req.targetUids) && req.targetUids.includes(uid);
    }
    return false;
  });
}

export function slotMatchesOverviewCellRole(
  slot: PlanningSlot,
  pole: PlanningPole,
  targetRoleLabel: string,
  catalogRoles: string[]
): boolean {
  if (slot.pole !== pole) return false;
  const cleanTarget = targetRoleLabel.trim();
  const cleanSlot = (slot.roleLabel || '').trim() || 'Autre';
  if (!cleanTarget) return true;
  if (cleanSlot.toLowerCase() === cleanTarget.toLowerCase()) return true;
  // Match canonical catalog role resolution used in PlanningOverviewMatrix.
  const matchedCatalog = catalogRoles.find(r => isSkillLabelMatch(cleanSlot, r));
  if (matchedCatalog) {
    return matchedCatalog.toLowerCase() === cleanTarget.toLowerCase();
  }
  return isSkillLabelMatch(cleanSlot, cleanTarget);
}

export function memberMatchesTeamAndRole(
  user: UserProfile,
  team: PlanningTeam | null,
  pole: PlanningPole,
  roleLabel: string
): boolean {
  if (team) {
    const teamEntries = (team.members || []).filter(m => m.uid === user.uid);
    if (teamEntries.length === 0) return false;
    const matchesInTeam = teamEntries.some(
      m => m.pole === pole && isSkillLabelMatch(m.roleLabel, roleLabel)
    );
    if (matchesInTeam) return true;
    return memberHasSkillMatch(user, pole, roleLabel);
  }
  return memberHasSkillMatch(user, pole, roleLabel);
}

export function buildOverviewCellCandidates(
  input: BuildOverviewCellCandidatesInput
): {
  assignedEntries: OverviewCellAssignedItem[];
  availableCandidates: OverviewCellCandidate[];
  unknownCandidates: OverviewCellCandidate[];
} {
  const {
    allUsers,
    team,
    pole,
    roleLabel,
    date,
    slots,
    catalogRoles,
    availabilitiesByDateUid,
    availabilityRequests,
    sessionNotifiedUids
  } = input;

  const usersByUid = new Map(allUsers.map(u => [u.uid, u]));
  const matchingSlots = (slots || []).filter(slot =>
    slotMatchesOverviewCellRole(slot, pole, roleLabel, catalogRoles)
  );
  const assignedUids = new Set(
    matchingSlots.map(s => s.uid).filter((uid): uid is string => Boolean(uid))
  );

  const assignedEntries: OverviewCellAssignedItem[] = matchingSlots.map(slot => {
    const user = slot.uid ? usersByUid.get(slot.uid) : undefined;
    const availability = slot.uid ? availabilitiesByDateUid.get(`${date}::${slot.uid}`) : undefined;
    return {
      slot,
      displayName: user
        ? formatMemberDisplayName(user, slot.memberName || 'Membre')
        : slot.memberName || 'Membre',
      availability,
      isDeclined: slot.status === 'declined'
    };
  });

  const availableCandidates: OverviewCellCandidate[] = [];
  const unknownCandidates: OverviewCellCandidate[] = [];

  for (const user of allUsers) {
    if (assignedUids.has(user.uid)) continue;
    if (!memberMatchesTeamAndRole(user, team, pole, roleLabel)) continue;

    const availability = availabilitiesByDateUid.get(`${date}::${user.uid}`);
    // Strictly hide unavailable members from candidate lists.
    if (availability?.status === 'unavailable') continue;

    const displayName = formatMemberDisplayName(user, user.email || 'Membre');
    if (isAvailableOrMaybe(availability)) {
      availableCandidates.push({
        user,
        displayName,
        availability,
        availabilityStatus: availability!.status === 'maybe' ? 'maybe' : 'available',
        alreadyNotified: false
      });
    } else {
      unknownCandidates.push({
        user,
        displayName,
        availability: undefined,
        availabilityStatus: 'unknown',
        alreadyNotified: isUserNotifiedForDate(
          user.uid,
          date,
          team?.id || null,
          availabilityRequests,
          sessionNotifiedUids
        )
      });
    }
  }

  availableCandidates.sort((a, b) => {
    if (a.availabilityStatus !== b.availabilityStatus) {
      return a.availabilityStatus === 'available' ? -1 : 1;
    }
    return a.displayName.localeCompare(b.displayName, 'fr', { sensitivity: 'base' });
  });

  unknownCandidates.sort((a, b) =>
    a.displayName.localeCompare(b.displayName, 'fr', { sensitivity: 'base' })
  );

  return { assignedEntries, availableCandidates, unknownCandidates };
}
