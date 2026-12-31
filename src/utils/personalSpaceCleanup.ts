import { Group } from '../types';

export const PERSONAL_SPACE_TARGET_NAME = 'mon espace musical';

export interface PersonalSpaceAuditCounts {
  songCount: number;
  setlistCount: number;
  historyCount: number;
  planningCount: number;
  otherDataCount: number;
  memberCount: number;
  scanError?: string;
}

export interface PersonalSpaceAuditItem {
  group: Group;
  counts: PersonalSpaceAuditCounts;
  isEmpty: boolean;
}

export function normalizeSpaceName(name?: string | null): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isPersonalMusicalSpace(group: Pick<Group, 'name'>): boolean {
  return normalizeSpaceName(group.name) === PERSONAL_SPACE_TARGET_NAME;
}

export function isLegacyPersonalDescription(description?: string | null): boolean {
  return normalizeSpaceName(description) === 'espace personnel';
}

export function findPersonalMusicalSpaces(groups: Group[]): Group[] {
  return groups.filter(isPersonalMusicalSpace);
}

export function isPersonalSpaceEmpty(counts: PersonalSpaceAuditCounts): boolean {
  if (counts.scanError) return false;
  return (
    counts.songCount === 0 &&
    counts.setlistCount === 0 &&
    counts.historyCount === 0 &&
    counts.planningCount === 0 &&
    counts.otherDataCount === 0 &&
    counts.memberCount <= 1
  );
}

export function getDefaultSelectedSpaceIds(items: PersonalSpaceAuditItem[]): string[] {
  return items.filter(item => item.isEmpty).map(item => item.group.id);
}

// Delete the active group last so batch deletion never switches mid-loop unnecessarily.
export function orderDeletionIds(selectedIds: string[], activeGroupId?: string | null): string[] {
  if (!activeGroupId || !selectedIds.includes(activeGroupId)) return [...selectedIds];
  return [...selectedIds.filter(id => id !== activeGroupId), activeGroupId];
}
