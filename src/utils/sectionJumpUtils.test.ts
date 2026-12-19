import assert from 'node:assert/strict';
import {
  abbreviateSectionLabel,
  buildSectionJumpItems,
  findActiveSectionIndex,
} from './sectionJumpUtils.ts';

assert.equal(abbreviateSectionLabel({ type: 'intro', title: 'Intro' }, 0), 'I');
assert.equal(abbreviateSectionLabel({ type: 'verse', title: 'Couplet 2' }, 1), 'C2');
assert.equal(abbreviateSectionLabel({ type: 'chorus', title: 'Refrain' }, 2), 'R');
assert.equal(abbreviateSectionLabel({ type: 'pre_chorus', title: 'Pré-refrain' }, 3), 'PR');
assert.equal(abbreviateSectionLabel({ type: 'bridge', title: 'Pont 2' }, 4), 'P2');
assert.equal(abbreviateSectionLabel({ type: 'outro', title: 'Outro' }, 5), 'O');
assert.equal(abbreviateSectionLabel({ type: 'general', title: 'Coda' }, 6), 'Coda');
assert.equal(abbreviateSectionLabel({ type: 'general', title: 'Final instrument' }, 7), 'F');
assert.equal(abbreviateSectionLabel({ type: 'general', title: 'Montée lente' }, 8), 'Mont.');

const items = buildSectionJumpItems(
  [
    { type: 'verse', title: 'Couplet 1', repeat: 1 },
    { type: 'chorus', title: 'Refrain', repeat: 2, isChorusRecall: true },
    { type: 'bridge', title: 'Pont', repeat: 1 },
  ],
  { 2: 4 }
);
assert.equal(items.length, 3);
assert.equal(items[0].shortLabel, 'C1');
assert.equal(items[0].repeat, 1);
assert.equal(items[1].repeat, 2);
assert.equal(items[1].isRecall, true);
assert.equal(items[2].repeat, 4);

const tops = [0, 220, 500, 820];
assert.equal(findActiveSectionIndex(tops, 0), 0);
assert.equal(findActiveSectionIndex(tops, 140), 1); // 140 + 96 = 236 >= 220
assert.equal(findActiveSectionIndex(tops, 450), 2);
assert.equal(findActiveSectionIndex(tops, 900), 3);
assert.equal(findActiveSectionIndex([], 100), 0);

console.log('sectionJumpUtils tests passed');
