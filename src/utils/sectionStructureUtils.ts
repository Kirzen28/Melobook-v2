import type { SetlistSectionEntry, SetlistSectionEntryKind } from '../types.ts';

export const MAX_SETLIST_STRUCTURE_ENTRIES = 64;
export const MAX_SECTION_ENTRY_ID_LENGTH = 32;

const VALID_KINDS = new Set<SetlistSectionEntryKind>(['original', 'recall', 'duplicate']);

export interface ResolvedSectionItem<T> {
  section: T;
  entry: SetlistSectionEntry;
  sourceIndex: number;
  effectiveIndex: number;
  isHidden: boolean;
  isRecall: boolean;
  isDuplicate: boolean;
}

function makeEntryId(prefix: string, existingIds: Set<string>): string {
  for (let i = 0; i < 9999; i += 1) {
    const candidate = `${prefix}_${i}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return `${prefix}_${Date.now().toString(36).slice(-6)}`;
}

export function createDefaultSectionStructure(sectionCount: number): SetlistSectionEntry[] {
  const safeCount = Math.max(0, Math.min(MAX_SETLIST_STRUCTURE_ENTRIES, Math.floor(sectionCount)));
  return Array.from({ length: safeCount }, (_, index) => ({
    id: `o_${index}`,
    sourceIndex: index,
    kind: 'original' as const,
  }));
}

export function sanitizeSectionStructure(
  raw: unknown,
  sectionCount: number
): SetlistSectionEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const maxIdx = sectionCount - 1;
  if (maxIdx < 0) return [];
  const seenIds = new Set<string>();
  const out: SetlistSectionEntry[] = [];

  for (const item of raw) {
    if (out.length >= MAX_SETLIST_STRUCTURE_ENTRIES) break;
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const rawIdx = candidate.sourceIndex;
    if (typeof rawIdx !== 'number' || !Number.isInteger(rawIdx) || rawIdx < 0 || rawIdx > maxIdx) {
      continue;
    }
    const kind: SetlistSectionEntryKind =
      typeof candidate.kind === 'string' && VALID_KINDS.has(candidate.kind as SetlistSectionEntryKind)
        ? (candidate.kind as SetlistSectionEntryKind)
        : 'original';
    const rawId = typeof candidate.id === 'string' ? candidate.id.trim().slice(0, MAX_SECTION_ENTRY_ID_LENGTH) : '';
    const id = rawId && !seenIds.has(rawId) ? rawId : makeEntryId(kind[0], seenIds);
    seenIds.add(id);
    const entry: SetlistSectionEntry = { id, sourceIndex: rawIdx, kind };
    if (candidate.hidden === true) entry.hidden = true;
    out.push(entry);
  }
  return out;
}

export function isDefaultSectionStructure(
  entries: SetlistSectionEntry[] | undefined,
  sectionCount: number
): boolean {
  if (!entries) return true;
  if (entries.length !== sectionCount) return false;
  return entries.every(
    (entry, idx) => entry.sourceIndex === idx && entry.kind === 'original' && !entry.hidden
  );
}

export function resolveEffectiveSectionEntries(
  sectionCount: number,
  structureOverride?: SetlistSectionEntry[]
): SetlistSectionEntry[] {
  if (structureOverride === undefined) {
    return createDefaultSectionStructure(sectionCount);
  }
  const sanitized = sanitizeSectionStructure(structureOverride, sectionCount);
  return sanitized ?? createDefaultSectionStructure(sectionCount);
}

export function normalizeStructureForSave(
  entries: SetlistSectionEntry[],
  sectionCount: number
): SetlistSectionEntry[] | null {
  const sanitized = sanitizeSectionStructure(entries, sectionCount) ?? [];
  if (isDefaultSectionStructure(sanitized, sectionCount)) {
    return null;
  }
  return sanitized;
}

export function resolveEffectiveSections<T extends { hidden?: boolean; isSectionRecall?: boolean; isChorusRecall?: boolean; type?: string }>(
  sections: T[] | undefined,
  structureOverride?: SetlistSectionEntry[]
): ResolvedSectionItem<T>[] {
  if (!sections || sections.length === 0) return [];
  const entries = resolveEffectiveSectionEntries(sections.length, structureOverride);
  return entries.map((entry, effectiveIndex) => {
    const base = sections[entry.sourceIndex];
    const isHidden = Boolean(entry.hidden || (entry.kind === 'original' && base.hidden));
    const isRecall = entry.kind === 'recall' || Boolean(base.isSectionRecall || base.isChorusRecall);
    const isDuplicate = entry.kind === 'duplicate';
    const nextSection: T = {
      ...base,
      ...(isHidden ? { hidden: true } : { hidden: false }),
      ...(entry.kind === 'recall'
        ? {
            isSectionRecall: true,
            ...(base.type === 'chorus' ? { isChorusRecall: true } : {}),
          }
        : {}),
    };
    return {
      section: nextSection,
      entry,
      sourceIndex: entry.sourceIndex,
      effectiveIndex,
      isHidden,
      isRecall,
      isDuplicate,
    };
  });
}

export function insertRecallSectionEntry(
  sectionCount: number,
  currentOverride: SetlistSectionEntry[] | undefined,
  sourceIndex: number,
  placement: 'after' | 'end',
  anchorEffectiveIndex?: number
): { entries: SetlistSectionEntry[] | null; insertedIndex: number; capped: boolean } {
  const current = [...resolveEffectiveSectionEntries(sectionCount, currentOverride)];
  if (sourceIndex < 0 || sourceIndex >= sectionCount) {
    return { entries: normalizeStructureForSave(current, sectionCount), insertedIndex: -1, capped: false };
  }
  if (current.length >= MAX_SETLIST_STRUCTURE_ENTRIES) {
    return { entries: normalizeStructureForSave(current, sectionCount), insertedIndex: -1, capped: true };
  }
  const existingIds = new Set(current.map((e) => e.id));
  const newEntry: SetlistSectionEntry = {
    id: makeEntryId('r', existingIds),
    sourceIndex,
    kind: 'recall',
  };
  const insertAt =
    placement === 'after' && anchorEffectiveIndex !== undefined && anchorEffectiveIndex >= 0
      ? Math.min(current.length, anchorEffectiveIndex + 1)
      : current.length;
  current.splice(insertAt, 0, newEntry);
  return {
    entries: normalizeStructureForSave(current, sectionCount),
    insertedIndex: insertAt,
    capped: false,
  };
}

export function duplicateSectionEntry(
  sectionCount: number,
  currentOverride: SetlistSectionEntry[] | undefined,
  targetEffectiveIndex: number
): { entries: SetlistSectionEntry[] | null; insertedIndex: number; capped: boolean } {
  const current = [...resolveEffectiveSectionEntries(sectionCount, currentOverride)];
  if (targetEffectiveIndex < 0 || targetEffectiveIndex >= current.length) {
    return { entries: normalizeStructureForSave(current, sectionCount), insertedIndex: -1, capped: false };
  }
  if (current.length >= MAX_SETLIST_STRUCTURE_ENTRIES) {
    return { entries: normalizeStructureForSave(current, sectionCount), insertedIndex: -1, capped: true };
  }
  const source = current[targetEffectiveIndex];
  const existingIds = new Set(current.map((e) => e.id));
  const newEntry: SetlistSectionEntry = {
    id: makeEntryId('d', existingIds),
    sourceIndex: source.sourceIndex,
    kind: 'duplicate',
  };
  const insertAt = targetEffectiveIndex + 1;
  current.splice(insertAt, 0, newEntry);
  return {
    entries: normalizeStructureForSave(current, sectionCount),
    insertedIndex: insertAt,
    capped: false,
  };
}

export function toggleHideSectionEntry(
  sectionCount: number,
  currentOverride: SetlistSectionEntry[] | undefined,
  targetEffectiveIndex: number,
  sourceHiddenFallback = false
): { entries: SetlistSectionEntry[] | null; isHidden: boolean } {
  const current = [...resolveEffectiveSectionEntries(sectionCount, currentOverride)];
  if (targetEffectiveIndex < 0 || targetEffectiveIndex >= current.length) {
    return { entries: normalizeStructureForSave(current, sectionCount), isHidden: false };
  }
  const target = current[targetEffectiveIndex];
  const currentlyHidden = Boolean(target.hidden || (target.kind === 'original' && sourceHiddenFallback && target.hidden === undefined));
  const nextHidden = !currentlyHidden;
  const updated: SetlistSectionEntry = { ...target };
  if (nextHidden) {
    updated.hidden = true;
  } else {
    delete updated.hidden;
  }
  current[targetEffectiveIndex] = updated;
  return {
    entries: normalizeStructureForSave(current, sectionCount),
    isHidden: nextHidden,
  };
}

export function removeSectionEntry(
  sectionCount: number,
  currentOverride: SetlistSectionEntry[] | undefined,
  targetEffectiveIndex: number
): SetlistSectionEntry[] | null {
  const current = [...resolveEffectiveSectionEntries(sectionCount, currentOverride)];
  if (targetEffectiveIndex < 0 || targetEffectiveIndex >= current.length) {
    return normalizeStructureForSave(current, sectionCount);
  }
  current.splice(targetEffectiveIndex, 1);
  return normalizeStructureForSave(current, sectionCount);
}

export function revealAllSectionEntries(
  sectionCount: number,
  currentOverride: SetlistSectionEntry[] | undefined
): SetlistSectionEntry[] | null {
  const current = resolveEffectiveSectionEntries(sectionCount, currentOverride).map((entry) => {
    if (!entry.hidden) return entry;
    const copy = { ...entry };
    delete copy.hidden;
    return copy;
  });
  return normalizeStructureForSave(current, sectionCount);
}
