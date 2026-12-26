import assert from 'node:assert/strict';
import {
  MAX_SETLIST_STRUCTURE_ENTRIES,
  duplicateSectionEntry,
  insertRecallSectionEntry,
  removeSectionEntry,
  resolveEffectiveSections,
  revealAllSectionEntries,
  sanitizeSectionStructure,
  toggleHideSectionEntry,
} from './sectionStructureUtils.ts';
import { buildSectionJumpItems } from './sectionJumpUtils.ts';

const baseSections = [
  { type: 'verse', title: 'Couplet 1', repeat: 1 },
  { type: 'chorus', title: 'Refrain', repeat: 2 },
  { type: 'verse', title: 'Couplet 2', repeat: 1 },
];

// Default order when override is undefined
const initial = resolveEffectiveSections(baseSections, undefined);
assert.equal(initial.length, 3);
assert.equal(initial[1].sourceIndex, 1);
assert.equal(initial[1].isRecall, false);

// Recall chorus at end
const recalledEnd = insertRecallSectionEntry(baseSections.length, undefined, 1, 'end');
assert.equal(recalledEnd.capped, false);
assert.ok(recalledEnd.entries);
assert.equal(recalledEnd.entries.length, 4);
assert.equal(recalledEnd.entries[3].sourceIndex, 1);
assert.equal(recalledEnd.entries[3].kind, 'recall');

// Recall chorus right after index 0
const recalledAfter = insertRecallSectionEntry(baseSections.length, undefined, 1, 'after', 0);
assert.ok(recalledAfter.entries);
assert.deepEqual(
  recalledAfter.entries.map((e) => `${e.kind}:${e.sourceIndex}`),
  ['original:0', 'recall:1', 'original:1', 'original:2']
);

// Duplicate index 2
const duped = duplicateSectionEntry(baseSections.length, recalledAfter.entries, 3);
assert.ok(duped.entries);
assert.equal(duped.entries[4].kind, 'duplicate');
assert.equal(duped.entries[4].sourceIndex, 2);

// Hide & unhide back to null (default)
const hidden = toggleHideSectionEntry(baseSections.length, undefined, 0);
assert.equal(hidden.isHidden, true);
assert.ok(hidden.entries);
assert.equal(hidden.entries[0].hidden, true);
const unhidden = toggleHideSectionEntry(baseSections.length, hidden.entries, 0);
assert.equal(unhidden.isHidden, false);
assert.equal(unhidden.entries, null);

// Reveal all clears hidden entries back to null when default
const hiddenTwo = toggleHideSectionEntry(baseSections.length, hidden.entries, 2);
assert.equal(revealAllSectionEntries(baseSections.length, hiddenTwo.entries), null);

// Remove all entries yields explicit [] (not null)
let emptied = removeSectionEntry(baseSections.length, undefined, 0);
emptied = removeSectionEntry(baseSections.length, emptied ?? undefined, 0);
emptied = removeSectionEntry(baseSections.length, emptied ?? undefined, 0);
assert.deepEqual(emptied, []);

// Sanitize filters out-of-bounds indices, deduplicates IDs, and caps length
const sanitized = sanitizeSectionStructure(
  [
    { id: 'dup', sourceIndex: 0, kind: 'original' },
    { id: 'dup', sourceIndex: 99, kind: 'recall' },
    { id: 'dup', sourceIndex: 1, kind: 'recall', hidden: true },
  ],
  baseSections.length
);
assert.ok(sanitized);
assert.equal(sanitized.length, 2);
assert.notEqual(sanitized[0].id, sanitized[1].id);
assert.equal(sanitized[1].hidden, true);

const oversized = Array.from({ length: MAX_SETLIST_STRUCTURE_ENTRIES + 10 }, (_, i) => ({
  id: `e_${i}`,
  sourceIndex: i % baseSections.length,
  kind: 'recall' as const,
}));
assert.equal(sanitizeSectionStructure(oversized, baseSections.length)?.length, MAX_SETLIST_STRUCTURE_ENTRIES);

// buildSectionJumpItems resolves repeat overrides by sourceIndex & passes hidden/recall metadata
const resolvedWithMeta = resolveEffectiveSections(baseSections, recalledEnd.entries ?? undefined);
const jumpItems = buildSectionJumpItems(
  resolvedWithMeta.map((r) => r.section),
  { 1: 4 },
  resolvedWithMeta.map((r) => ({
    entryId: r.entry.id,
    sourceIndex: r.sourceIndex,
    hidden: r.isHidden,
    isDuplicate: r.isDuplicate,
    isRecall: r.isRecall,
  }))
);
assert.equal(jumpItems.length, 4);
assert.equal(jumpItems[3].shortLabel, 'R');
assert.equal(jumpItems[3].repeat, 4);
assert.equal(jumpItems[3].isRecall, true);
assert.equal(jumpItems[3].sourceIndex, 1);

console.log('sectionStructureUtils tests passed');
