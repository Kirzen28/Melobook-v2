import assert from 'node:assert/strict';
import {
  chordProToVisualSections,
  cleanupOrphanLinkGroups,
  cloneVisualSection,
  composeSectionTitle,
  createLinkedSectionOccurrence,
  getSectionPreviewLine,
  parseSectionTitleNumber,
  syncLinkedSectionUpdate,
  unlinkVisualSection,
  visualSectionsToChordPro,
} from './visualEditorUtils';
import { parseChordPro } from './chordUtils';
import { buildPresentationSlides } from './presentationUtils';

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

// 7. Linked sections serialize as {chorus} / {recall} and round-trip with shared linkGroupId
const { updatedSource: linkedVersePrimary, linkedSection: linkedVerseCopy } =
  createLinkedSectionOccurrence(parsed[0]);
const { updatedSource: linkedChorusPrimary, linkedSection: linkedChorusCopy } =
  createLinkedSectionOccurrence(parsed[2]);
linkedChorusCopy.repeat = 2;
linkedChorusCopy.vocals = ['Tous'];

const withLinks = [linkedVersePrimary, linkedChorusPrimary, linkedVerseCopy, linkedChorusCopy];
const linkedChordPro = visualSectionsToChordPro(withLinks);
assert.ok(linkedChordPro.includes('{recall: label="Couplet" type="verse"}'));
assert.ok(linkedChordPro.includes('{chorus: repeat="2" vocal="Tous"}'));

const reparsedLinks = chordProToVisualSections(linkedChordPro);
assert.equal(reparsedLinks.length, 4);
assert.ok(reparsedLinks[0].linkGroupId);
assert.equal(reparsedLinks[0].linkGroupId, reparsedLinks[2].linkGroupId);
assert.ok(reparsedLinks[1].linkGroupId);
assert.equal(reparsedLinks[1].linkGroupId, reparsedLinks[3].linkGroupId);
assert.equal(reparsedLinks[3].repeat, 2);
assert.deepEqual(reparsedLinks[3].vocals, ['Tous']);
assert.equal(reparsedLinks[2].lines[0].items[0].lyrics, 'Ligne un');

// 8. Bidirectional sync updates all linked occurrences while keeping repeat/vocals independent
const editedLinkedVerse = {
  ...reparsedLinks[2],
  title: 'Couplet A',
  lines: [
    {
      ...reparsedLinks[2].lines[0],
      items: [{ ...reparsedLinks[2].lines[0].items[0], chord: 'Em', lyrics: 'Nouveau texte' }],
    },
  ],
};
const synced = syncLinkedSectionUpdate(reparsedLinks, editedLinkedVerse);
assert.equal(synced[0].title, 'Couplet A');
assert.equal(synced[0].lines[0].items[0].chord, 'Em');
assert.equal(synced[0].lines[0].items[0].lyrics, 'Nouveau texte');

// Per-occurrence repeat change does NOT overwrite other occurrences
const repeatOnly = syncLinkedSectionUpdate(synced, { ...synced[3], repeat: 4 });
assert.equal(repeatOnly[1].repeat, 1);
assert.equal(repeatOnly[3].repeat, 4);

// 9. Unlinking detaches cleanly and cleans up single-member groups
const unlinked = unlinkVisualSection(repeatOnly, repeatOnly[2].id);
assert.equal(unlinked[2].linkGroupId, undefined);
assert.equal(unlinked[0].linkGroupId, undefined);

// 10. Deleting first occurrence of a 3-occurrence group promotes the next without losing content
const { updatedSource: v1, linkedSection: v2 } = createLinkedSectionOccurrence(unlinked[0]);
const { linkedSection: v3 } = createLinkedSectionOccurrence(v1);
const afterDeleteFirst = cleanupOrphanLinkGroups([v2, v3]);
assert.equal(afterDeleteFirst[0].isLinkedRecall, false);
assert.equal(afterDeleteFirst[1].isLinkedRecall, true);
assert.equal(afterDeleteFirst[0].linkGroupId, afterDeleteFirst[1].linkGroupId);
assert.ok(visualSectionsToChordPro(afterDeleteFirst).includes('{start_of_verse: label="Couplet A"}'));

// 11. Hidden section roundtrip preserves content, stays independent on linked recalls, and is excluded from slides
const hiddenSource = [
  '{title: Test Hidden}',
  '{start_of_chorus: label="Refrain" hidden="true"}',
  '[C]Lignes du refrain',
  '{end_of_chorus}',
  '',
  '{start_of_verse: label="Couplet 1"}',
  '[G]Lignes visibles',
  '{end_of_verse}',
  '',
  '{chorus}',
].join('\n');

const parsedHidden = parseChordPro(hiddenSource);
assert.equal(parsedHidden.sections.length, 3);
assert.equal(parsedHidden.sections[0].hidden, true);
assert.equal(parsedHidden.sections[1].hidden, undefined);
assert.equal(parsedHidden.sections[2].hidden, undefined);
assert.ok(parsedHidden.sections[2].lines.some((l) => l.items.some((it) => it.lyrics.includes('Lignes du refrain'))));

const visHidden = chordProToVisualSections(hiddenSource);
assert.equal(visHidden[0].hidden, true);
assert.equal(visHidden[2].hidden, undefined);
const toggled = syncLinkedSectionUpdate(visHidden, { ...visHidden[2], hidden: true });
assert.equal(toggled[0].hidden, true);
assert.equal(toggled[2].hidden, true);
const serializedHidden = visualSectionsToChordPro(toggled, { title: 'Test Hidden' });
assert.ok(serializedHidden.includes('{start_of_chorus: label="Refrain" hidden="true"}'));
assert.ok(serializedHidden.includes('{chorus: hidden="true"}'));

const slidesPartial = buildPresentationSlides(hiddenSource, 'Test Hidden');
assert.equal(slidesPartial.some((s) => s.lines.some((l) => l.includes('Lignes visibles'))), true);
assert.equal(slidesPartial.filter((s) => s.lines.some((l) => l.includes('Lignes du refrain'))).length, 1);

const allHiddenChordPro = [
  '{title: Tout masqué}',
  '{start_of_verse: label="Couplet 1" hidden="true"}',
  '[C]Texte caché',
  '{end_of_verse}',
].join('\n');
const slidesAllHidden = buildPresentationSlides(allHiddenChordPro, 'Tout masqué');
assert.equal(slidesAllHidden.length, 1);
assert.deepEqual(slidesAllHidden[0].lines, ['Tout masqué']);

console.log('visualEditorUtils.test.ts passed');
