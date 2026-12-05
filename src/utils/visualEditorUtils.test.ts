import assert from 'node:assert/strict';
import {
  chordProToVisualSections,
  cloneVisualSection,
  composeSectionTitle,
  getSectionPreviewLine,
  parseSectionTitleNumber,
  visualSectionsToChordPro,
} from './visualEditorUtils';

// 1. Parsing and composing section titles with manual numbers
assert.deepEqual(parseSectionTitleNumber('Couplet 2', 'verse'), {
  baseLabel: 'Couplet',
  sectionNumber: '2',
});
assert.deepEqual(parseSectionTitleNumber('Refrain', 'chorus'), {
  baseLabel: 'Refrain',
  sectionNumber: '',
});
assert.deepEqual(parseSectionTitleNumber('Pré refrain 12', 'pre_chorus'), {
  baseLabel: 'Pré refrain',
  sectionNumber: '12',
});
assert.deepEqual(parseSectionTitleNumber('', 'bridge'), {
  baseLabel: 'Pont',
  sectionNumber: '',
});

assert.equal(composeSectionTitle('Couplet', ''), 'Couplet');
assert.equal(composeSectionTitle('Couplet', '3'), 'Couplet 3');
assert.equal(composeSectionTitle('  Pont  ', ' 1 '), 'Pont 1');

// 2. Empty ChordPro defaults to unnumbered 'Couplet'
const emptySections = chordProToVisualSections('');
assert.equal(emptySections.length, 1);
assert.equal(emptySections[0].title, 'Couplet');

// 3. chordProToVisualSections preserves explicit numbers and does not auto-number unnumbered sections
const sample = [
  '{start_of_verse}',
  '[G]Ligne un',
  '{end_of_verse}',
  '',
  '{start_of_verse: label="Couplet 3"}',
  '[C]Ligne deux',
  '{end_of_verse}',
  '',
  '{start_of_chorus}',
  '[D]Refrain un',
  '{end_of_chorus}',
  '',
  '{start_of_chorus: label="Refrain 2"}',
  '[Em]Refrain deux',
  '{end_of_chorus}',
].join('\n');

const parsed = chordProToVisualSections(sample);
assert.deepEqual(
  parsed.map((s) => s.title),
  ['Couplet', 'Couplet 3', 'Refrain', 'Refrain 2']
);

// 4. Roundtrip serialization preserves manual titles/numbers
const roundtrip = visualSectionsToChordPro(parsed);
assert.ok(roundtrip.includes('{start_of_verse: label="Couplet"}'));
assert.ok(roundtrip.includes('{start_of_verse: label="Couplet 3"}'));
assert.ok(roundtrip.includes('{start_of_chorus: label="Refrain"}'));
assert.ok(roundtrip.includes('{start_of_chorus: label="Refrain 2"}'));

// 5. Cloning produces independent IDs and preserves content
const cloned = cloneVisualSection(parsed[1]);
assert.notEqual(cloned.id, parsed[1].id);
assert.equal(cloned.title, 'Couplet 3');
assert.notEqual(cloned.lines[0].id, parsed[1].lines[0].id);
assert.notEqual(cloned.lines[0].items[0].id, parsed[1].lines[0].items[0].id);

// 6. Preview line extracts first meaningful lyrics/recall/grid line
assert.equal(getSectionPreviewLine(parsed[0]), 'Ligne un');
assert.equal(
  getSectionPreviewLine({
    id: 'rec',
    type: 'chorus',
    title: 'Refrain',
    blockKind: 'chorus_recall',
    isChorusRecall: true,
    recallLabel: 'Refrain',
    vocals: [],
    lines: [],
  }),
  'Rappel {chorus} · Refrain'
);

console.log('visualEditorUtils.test.ts passed');
