import assert from 'node:assert/strict';
import {
  advanceRepeatPass,
  buildEffectiveSectionRepeats,
  clampRepeatPass,
  clampSectionRepeat,
  computeUpdatedSectionRepeatsOverride,
  resolveSongSectionTitle,
  summarizeRepeatedSections,
} from './sectionRepeatUtils';

// 1. Clamping bounds (1..16)
assert.equal(clampSectionRepeat(0), 1);
assert.equal(clampSectionRepeat(-3), 1);
assert.equal(clampSectionRepeat(2.6), 3);
assert.equal(clampSectionRepeat(99), 16);
assert.equal(clampSectionRepeat(Number.NaN), 1);

// 2. Section title resolution
assert.equal(resolveSongSectionTitle({ title: '  Refrain final ', type: 'chorus' }, 2), 'Refrain final');
assert.equal(resolveSongSectionTitle({ type: 'verse' }, 0), 'Couplet 1');
assert.equal(resolveSongSectionTitle({ type: 'bridge' }, 1), 'Pont');
assert.equal(resolveSongSectionTitle({ type: 'general' }, 3), 'Section 4');

// 3. Effective repeats with setlist overrides
const sections = [
  { title: 'Intro', type: 'intro', repeat: 1 },
  { title: 'Refrain', type: 'chorus', repeat: 2 },
  { type: 'bridge', repeat: 1 },
  { title: 'Outro', type: 'outro', repeat: 3 },
];
const effective = buildEffectiveSectionRepeats(sections, { 2: 4, 1: 2 });
assert.deepEqual(
  effective.map((e) => ({
    title: e.title,
    effectiveRepeat: e.effectiveRepeat,
    isOverridden: e.isOverridden,
  })),
  [
    { title: 'Intro', effectiveRepeat: 1, isOverridden: false },
    { title: 'Refrain', effectiveRepeat: 2, isOverridden: false },
    { title: 'Pont', effectiveRepeat: 4, isOverridden: true },
    { title: 'Outro', effectiveRepeat: 3, isOverridden: false },
  ]
);

// 4. Override cleanup when returning to catalog default
const added = computeUpdatedSectionRepeatsOverride({ 2: 4 }, 0, 1, 2);
assert.deepEqual(added, { 0: 2, 2: 4 });
const reverted = computeUpdatedSectionRepeatsOverride(added, 2, 1, 1);
assert.deepEqual(reverted, { 0: 2 });
const emptied = computeUpdatedSectionRepeatsOverride(reverted, 0, 1, 1);
assert.deepEqual(emptied, {});

// 5. Banner summary & overflow
const summary = summarizeRepeatedSections(effective, 2);
assert.equal(summary.repeatedItems.length, 3);
assert.deepEqual(
  summary.visibleItems.map((i) => i.title),
  ['Refrain', 'Pont']
);
assert.equal(summary.overflowCount, 1);

// 6. Session repeat pass tracker clamping & cycling
assert.equal(clampRepeatPass(-1, 3), 0);
assert.equal(clampRepeatPass(2, 3), 2);
assert.equal(clampRepeatPass(5, 3), 3);
assert.equal(clampRepeatPass(Number.NaN, 3), 0);
assert.equal(advanceRepeatPass(0, 3), 1);
assert.equal(advanceRepeatPass(2, 3), 3);
assert.equal(advanceRepeatPass(3, 3), 0);

console.log('sectionRepeatUtils.test.ts passed');
