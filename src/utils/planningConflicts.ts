import { PlanningAvailability } from '../types';

export interface PlanningConflictTarget {
  id: string;
  title: string;
  date: string;
  hasValidDate: boolean;
  parentTargetId?: string | null;
  parentAssignmentId?: string | null;
  assignmentId?: string | null;
  slots: Array<{ uid?: string | null; memberName?: string }>;
}

export interface TargetConflictSummary {
  unavailableUids: Set<string>;
  doubleBookedByUid: Map<string, string[]>;
  conflictCount: number;
  summaryTooltip: string;
}

function isSameEventFamily(a: { targetId: string; parentTargetId?: string | null; parentAssignmentId?: string | null; assignmentId?: string | null }, b: { targetId: string; parentTargetId?: string | null; parentAssignmentId?: string | null; assignmentId?: string | null }): boolean {
  if (a.targetId === b.targetId) return true;
  if (a.parentTargetId && a.parentTargetId === b.targetId) return true;
  if (b.parentTargetId && b.parentTargetId === a.targetId) return true;
  if (a.parentAssignmentId && b.assignmentId && a.parentAssignmentId === b.assignmentId) return true;
  if (b.parentAssignmentId && a.assignmentId && b.parentAssignmentId === a.assignmentId) return true;
  if (a.parentAssignmentId && b.parentAssignmentId && a.parentAssignmentId === b.parentAssignmentId) return true;
  return false;
}

/**
 * Computes non-blocking scheduling conflicts (unavailable + double-booked on same date).
 * Linked rehearsals sharing a parent service do not count as double-bookings.
 */
export function buildPlanningConflicts(
  targets: PlanningConflictTarget[],
  availabilitiesByDateUid: Map<string, PlanningAvailability>,
  resolveMemberLabel?: (uid: string, fallback?: string) => string
): {
  byTargetId: Map<string, TargetConflictSummary>;
  datesWithConflicts: Set<string>;
} {
  const byTargetId = new Map<string, TargetConflictSummary>();
  const datesWithConflicts = new Set<string>();
  const targetsByDate = new Map<string, PlanningConflictTarget[]>();
  const memberNameFallback = new Map<string, string>();

  for (const t of targets) {
    if (!t.hasValidDate || !t.date) continue;
    const list = targetsByDate.get(t.date);
    if (list) list.push(t);
    else targetsByDate.set(t.date, [t]);

    for (const s of t.slots) {
      if (s.uid && s.memberName && !memberNameFallback.has(s.uid)) {
        memberNameFallback.set(s.uid, s.memberName);
      }
    }
  }

  for (const [date, dayTargets] of targetsByDate.entries()) {
    type EventRef = {
      targetId: string;
      parentTargetId?: string | null;
      parentAssignmentId?: string | null;
      assignmentId?: string | null;
      title: string;
    };
    const uidEvents = new Map<string, EventRef[]>();

    for (const t of dayTargets) {
      const seenUidsInTarget = new Set<string>();
      const ref: EventRef = {
        targetId: t.id,
        parentTargetId: t.parentTargetId,
        parentAssignmentId: t.parentAssignmentId,
        assignmentId: t.assignmentId,
        title: t.title
      };
      for (const s of t.slots) {
        if (!s.uid || seenUidsInTarget.has(s.uid)) continue;
        seenUidsInTarget.add(s.uid);
        const list = uidEvents.get(s.uid);
        if (list) list.push(ref);
        else uidEvents.set(s.uid, [ref]);
      }
    }

    for (const t of dayTargets) {
      const unavailableUids = new Set<string>();
      const doubleBookedByUid = new Map<string, string[]>();
      const conflictedUids = new Set<string>();
      const reasonLines: string[] = [];
      const seenUidsInTarget = new Set<string>();
      const thisRef: EventRef = {
        targetId: t.id,
        parentTargetId: t.parentTargetId,
        parentAssignmentId: t.parentAssignmentId,
        assignmentId: t.assignmentId,
        title: t.title
      };

      for (const s of t.slots) {
        const uid = s.uid;
        if (!uid || seenUidsInTarget.has(uid)) continue;
        seenUidsInTarget.add(uid);

        const avail = availabilitiesByDateUid.get(`${date}::${uid}`);
        const isUnavailable = avail?.status === 'unavailable';
        const otherRefs = (uidEvents.get(uid) || []).filter(e => !isSameEventFamily(thisRef, e));
        // Collapse linked parent/rehearsal pairs so the badge cites the parent service once
        const collapsedOthers: EventRef[] = [];
        for (const candidate of otherRefs) {
          const existingIdx = collapsedOthers.findIndex(e => isSameEventFamily(e, candidate));
          if (existingIdx === -1) {
            collapsedOthers.push(candidate);
          } else if (
            !candidate.parentTargetId &&
            !candidate.parentAssignmentId &&
            (collapsedOthers[existingIdx].parentTargetId || collapsedOthers[existingIdx].parentAssignmentId)
          ) {
            collapsedOthers[existingIdx] = candidate;
          }
        }
        const uniqueOthers = Array.from(new Set(collapsedOthers.map(e => e.title)));

        if (isUnavailable) unavailableUids.add(uid);
        if (uniqueOthers.length > 0) doubleBookedByUid.set(uid, uniqueOthers);

        if (isUnavailable || uniqueOthers.length > 0) {
          conflictedUids.add(uid);
          const name = resolveMemberLabel
            ? resolveMemberLabel(uid, s.memberName || memberNameFallback.get(uid))
            : s.memberName || memberNameFallback.get(uid) || 'Membre';
          const parts: string[] = [];
          if (isUnavailable) parts.push('indisponible');
          if (uniqueOthers.length > 0) parts.push(`déjà sur ${uniqueOthers.join(', ')}`);
          reasonLines.push(`${name} (${parts.join(', ')})`);
        }
      }

      if (conflictedUids.size > 0) {
        datesWithConflicts.add(date);
      }

      const conflictCount = conflictedUids.size;
      const summaryTooltip =
        conflictCount > 0
          ? `${conflictCount} conflit${conflictCount > 1 ? 's' : ''} : ${reasonLines.join(' · ')}`
          : '';

      byTargetId.set(t.id, {
        unavailableUids,
        doubleBookedByUid,
        conflictCount,
        summaryTooltip
      });
    }
  }

  return { byTargetId, datesWithConflicts };
}
