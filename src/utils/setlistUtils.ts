import { PlanningAssignment, PlanningMoment, PlanningSlot, Setlist, SetlistSeparator, Song } from '../types';
import { computeSetlistDurationSummary } from './chordUtils';
import {
  isValidIsoDate,
  normalizePlanningEventType,
  removeSetlistFromDerouleMoments
} from './planningUtils';

export const SETLIST_SEPARATOR_PREFIX = 'sep:';
export const SETLIST_SEPARATOR_LABEL_MAX = 120;
export const SETLIST_SEPARATOR_DURATION_MAX = 32;

export function isSetlistSeparatorId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(SETLIST_SEPARATOR_PREFIX);
}

export function createSetlistSeparatorId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${SETLIST_SEPARATOR_PREFIX}${Date.now().toString(36)}_${rand}`;
}

export function normalizeSetlistSeparator(raw: Partial<SetlistSeparator> | null | undefined): SetlistSeparator {
  const label = String(raw?.label ?? '').trim().slice(0, SETLIST_SEPARATOR_LABEL_MAX) || 'Séparateur';
  const duration = String(raw?.duration ?? '').trim().slice(0, SETLIST_SEPARATOR_DURATION_MAX);
  return duration ? { label, duration } : { label };
}

export function insertSeparatorInSetlist(
  setlist: Pick<Setlist, 'songIds' | 'separators'>,
  options?: { label?: string; duration?: string; afterIndex?: number }
): { songIds: string[]; separators: Record<string, SetlistSeparator>; createdId: string } {
  const createdId = createSetlistSeparatorId();
  const nextSongIds = [...(setlist.songIds || [])];
  if (typeof options?.afterIndex === 'number' && options.afterIndex >= 0 && options.afterIndex < nextSongIds.length) {
    nextSongIds.splice(options.afterIndex + 1, 0, createdId);
  } else {
    nextSongIds.push(createdId);
  }
  const nextSeparators: Record<string, SetlistSeparator> = {
    ...(setlist.separators || {}),
    [createdId]: normalizeSetlistSeparator({ label: options?.label, duration: options?.duration })
  };
  return { songIds: nextSongIds, separators: nextSeparators, createdId };
}

export function updateSeparatorInSetlist(
  setlist: Pick<Setlist, 'separators'>,
  separatorId: string,
  patch: Partial<SetlistSeparator>
): Record<string, SetlistSeparator> {
  const existing = setlist.separators?.[separatorId];
  return {
    ...(setlist.separators || {}),
    [separatorId]: normalizeSetlistSeparator({
      label: patch.label !== undefined ? patch.label : existing?.label,
      duration: patch.duration !== undefined ? patch.duration : existing?.duration
    })
  };
}

export function removeSeparatorFromSetlist(
  setlist: Pick<Setlist, 'songIds' | 'separators'>,
  separatorId: string
): { songIds: string[]; separators: Record<string, SetlistSeparator> } {
  const nextSongIds = (setlist.songIds || []).filter((id) => id !== separatorId);
  const nextSeparators: Record<string, SetlistSeparator> = { ...(setlist.separators || {}) };
  delete nextSeparators[separatorId];
  return { songIds: nextSongIds, separators: nextSeparators };
}

export type SetlistListFilter = 'assigned' | 'all_admin';
export type SetlistTimeScope = 'upcoming' | 'past';

export interface SetlistEventSummary {
  setlist: Setlist;
  linkedAssignments: PlanningAssignment[];
  primaryAssignment: PlanningAssignment | null;
  isEventLinked: boolean;
  isUserAssigned: boolean;
  userAssignedRoles: string[];
  validSongCount: number;
  totalDurationSeconds: number;
  isDurationApproximate: boolean;
  formattedDuration: string;
  effectiveDate: string;
}

export function isSetlistPast(effectiveDate: string | null | undefined, todayIso: string): boolean {
  const clean = (effectiveDate || '').trim();
  return Boolean(clean && isValidIsoDate(clean) && clean < todayIso);
}

export function isSetlistInTimeScope(
  summary: Pick<SetlistEventSummary, 'effectiveDate'>,
  scope: SetlistTimeScope,
  todayIso: string
): boolean {
  const past = isSetlistPast(summary.effectiveDate, todayIso);
  return scope === 'past' ? past : !past;
}

export function compareSetlistSummariesByDate(
  a: Pick<SetlistEventSummary, 'effectiveDate' | 'setlist'>,
  b: Pick<SetlistEventSummary, 'effectiveDate' | 'setlist'>,
  scope: SetlistTimeScope
): number {
  const aDate = isValidIsoDate(a.effectiveDate) ? a.effectiveDate : '';
  const bDate = isValidIsoDate(b.effectiveDate) ? b.effectiveDate : '';
  if (aDate && bDate) {
    if (aDate !== bDate) {
      return scope === 'past' ? bDate.localeCompare(aDate) : aDate.localeCompare(bDate);
    }
  } else if (aDate) {
    return -1;
  } else if (bDate) {
    return 1;
  }
  const aCreated = String(
    a.setlist.createdAt?.toDate ? a.setlist.createdAt.toDate().toISOString() : a.setlist.createdAt || ''
  );
  const bCreated = String(
    b.setlist.createdAt?.toDate ? b.setlist.createdAt.toDate().toISOString() : b.setlist.createdAt || ''
  );
  if (aCreated && bCreated && aCreated !== bCreated) {
    return bCreated.localeCompare(aCreated);
  }
  return a.setlist.name.localeCompare(b.setlist.name, 'fr');
}

export function getSetlistLinkedAssignments(
  setlistId: string,
  assignments: PlanningAssignment[]
): PlanningAssignment[] {
  if (!setlistId) return [];

  const directLouanges = assignments.filter(
    (a) =>
      normalizePlanningEventType(a.eventType) !== 'repetition' &&
      (a.setlistId === setlistId ||
        a.id === setlistId ||
        (Array.isArray(a.moments) && a.moments.some((m) => m.setlistId === setlistId)))
  );

  const directLouangeIds = new Set(directLouanges.map((a) => a.id));

  const linkedRehearsals = assignments.filter(
    (a) =>
      normalizePlanningEventType(a.eventType) === 'repetition' &&
      (a.setlistId === setlistId ||
        (Boolean(a.parentAssignmentId) && directLouangeIds.has(a.parentAssignmentId!)))
  );

  const combined = new Map<string, PlanningAssignment>();
  for (const item of directLouanges) combined.set(item.id, item);
  for (const item of linkedRehearsals) combined.set(item.id, item);

  return Array.from(combined.values()).sort((a, b) => {
    const aValid = isValidIsoDate(a.date);
    const bValid = isValidIsoDate(b.date);
    if (aValid && bValid) return a.date.localeCompare(b.date);
    if (aValid) return -1;
    if (bValid) return 1;
    return (a.title || '').localeCompare(b.title || '', 'fr');
  });
}

export function pickPrimaryLinkedAssignment(
  linkedAssignments: PlanningAssignment[],
  todayIso: string
): PlanningAssignment | null {
  if (linkedAssignments.length === 0) return null;

  const louanges = linkedAssignments.filter(
    (a) => normalizePlanningEventType(a.eventType) !== 'repetition'
  );
  const pool = louanges.length > 0 ? louanges : linkedAssignments;

  const upcoming = pool.find((a) => isValidIsoDate(a.date) && a.date >= todayIso);
  if (upcoming) return upcoming;

  return pool[pool.length - 1] || pool[0] || null;
}

export function extractUserSlotsForAssignments(
  assignments: PlanningAssignment[],
  uid?: string | null
): PlanningSlot[] {
  if (!uid) return [];
  const slots: PlanningSlot[] = [];
  for (const a of assignments) {
    for (const slot of a.slots || []) {
      if (slot.uid === uid) {
        slots.push(slot);
      }
    }
  }
  return slots;
}

export function buildSetlistEventSummary(params: {
  setlist: Setlist;
  assignments: PlanningAssignment[];
  songsById: Map<string, Song>;
  uid?: string | null;
  todayIso: string;
}): SetlistEventSummary {
  const { setlist, assignments, songsById, uid, todayIso } = params;
  const linkedAssignments = getSetlistLinkedAssignments(setlist.id, assignments);
  const primaryAssignment = pickPrimaryLinkedAssignment(linkedAssignments, todayIso);
  const isEventLinked = linkedAssignments.length > 0;

  const userSlots = extractUserSlotsForAssignments(linkedAssignments, uid);
  const isUserAssigned = userSlots.length > 0;
  const userAssignedRoles = Array.from(
    new Set(userSlots.map((s) => (s.roleLabel || '').trim()).filter(Boolean))
  );

  let validSongCount = 0;
  const durationItems: Array<{ song: Song; overrideDuration?: string }> = [];
  for (const songId of setlist.songIds || []) {
    const song = songsById.get(songId);
    if (!song) continue;
    validSongCount += 1;
    durationItems.push({ song, overrideDuration: setlist.songOverrides?.[songId]?.duration });
  }
  const durationSummary = computeSetlistDurationSummary(durationItems);

  const effectiveDate =
    (primaryAssignment && isValidIsoDate(primaryAssignment.date) ? primaryAssignment.date : '') ||
    (isValidIsoDate(setlist.date) ? setlist.date : '');

  return {
    setlist,
    linkedAssignments,
    primaryAssignment,
    isEventLinked,
    isUserAssigned,
    userAssignedRoles,
    validSongCount,
    totalDurationSeconds: durationSummary.totalSeconds,
    isDurationApproximate: durationSummary.isApproximate,
    formattedDuration: durationSummary.label,
    effectiveDate
  };
}

export function isSetlistVisibleInTab(
  summary: SetlistEventSummary,
  options: { filter: SetlistListFilter; canManageSetlists: boolean }
): boolean {
  const { filter, canManageSetlists } = options;

  if (filter === 'all_admin') {
    return canManageSetlists
      ? true
      : isSetlistVisibleInTab(summary, { filter: 'assigned', canManageSetlists: false });
  }

  return !summary.isEventLinked || (summary.validSongCount >= 1 && summary.isUserAssigned);
}

export function unbindSetlistFromMoments(
  moments: PlanningMoment[] | undefined,
  setlistId: string
): PlanningMoment[] | undefined {
  if (!Array.isArray(moments)) return undefined;
  return removeSetlistFromDerouleMoments(moments, { setlistId });
}

export function buildSetlistRowMetadataSegments(params: {
  setlistName: string;
  directorName?: string | null;
  isEventLinked: boolean;
  primaryAssignment: PlanningAssignment | null;
  weekdayShort?: string | null;
  validSongCount: number;
}): string[] {
  const {
    setlistName,
    directorName,
    isEventLinked,
    primaryAssignment,
    weekdayShort,
    validSongCount
  } = params;

  const segments: string[] = [];
  const cleanWeekday = (weekdayShort || '').trim();
  if (cleanWeekday) {
    segments.push(cleanWeekday);
  }

  if (!isEventLinked) {
    segments.push(`${validSongCount} chant${validSongCount > 1 ? 's' : ''}`);
  } else {
    const eventTitle = (primaryAssignment?.title || '').trim();
    if (eventTitle && eventTitle.toLowerCase() !== (setlistName || '').trim().toLowerCase()) {
      segments.push(eventTitle);
    }
    const time = (primaryAssignment?.serviceTime || primaryAssignment?.callTime || '').trim();
    if (time) {
      segments.push(time);
    }
    const location = (primaryAssignment?.location || '').trim();
    if (location) {
      segments.push(location);
    }
  }

  const director = (directorName || '').trim();
  if (director) {
    segments.push(`Dir. ${director}`);
  }

  // Fallback so a minimal linked event never renders an almost-empty line
  if (segments.length === 0) {
    segments.push(`${validSongCount} chant${validSongCount > 1 ? 's' : ''}`);
  }

  return segments;
}
