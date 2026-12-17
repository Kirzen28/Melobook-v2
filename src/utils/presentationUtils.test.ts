import assert from 'node:assert/strict';
import {
  inferMediaTypeFromUrl,
  buildPresentationSlides,
  getSectionStartSlideIndices,
  resolveNextSectionSlideIndex,
  resolveSlideSectionTarget,
  resolveDirectSlideIndex,
} from './presentationUtils';

assert.deepEqual(
  inferMediaTypeFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
  { type: 'video', confident: true }
);
assert.deepEqual(
  inferMediaTypeFromUrl('https://cdn.example.com/media/bg-worship.webp?w=1920'),
  { type: 'image', confident: true }
);
assert.deepEqual(
  inferMediaTypeFromUrl('https://cdn.example.com/tracks/pad-g.mp3'),
  { type: 'audio', confident: true }
);
assert.deepEqual(
  inferMediaTypeFromUrl('https://cdn.example.com/clips/intro.mp4#t=2'),
  { type: 'video', confident: true }
);
assert.deepEqual(
  inferMediaTypeFromUrl('https://cdn.example.com/stream/12345'),
  { type: 'video', confident: false }
);

const sampleSong = `
{title: Chant Test}
{start_of_verse: Couplet 1}
Ligne 1
Ligne 2
Ligne 3
Ligne 4
Ligne 5
{end_of_verse}

{start_of_chorus: Refrain}
Refrain ligne 1
Refrain ligne 2
{end_of_chorus}

{start_of_verse: Couplet 2}
Couplet 2 ligne 1
{end_of_verse}

{start_of_bridge: Pont}
Pont ligne 1
{end_of_bridge}

{start_of_chorus: Refrain final}
Refrain final ligne 1
{end_of_chorus}
`;

const slides = buildPresentationSlides(sampleSong, 'Chant Test', 4);
// Couplet 1 splits into 2 slides (idx 0, 1), Refrain (idx 2), Couplet 2 (idx 3), Pont (idx 4), Refrain final (idx 5)
assert.equal(slides.length, 6);
assert.deepEqual(getSectionStartSlideIndices(slides, 'verse'), [0, 3]);
assert.deepEqual(getSectionStartSlideIndices(slides, 'chorus'), [2, 5]);
assert.deepEqual(getSectionStartSlideIndices(slides, 'bridge'), [4]);

// Cycling verse from Couplet 1 (1/2 or 2/2) jumps to Couplet 2, then wraps back to Couplet 1
assert.equal(resolveNextSectionSlideIndex(slides, 0, 'verse'), 3);
assert.equal(resolveNextSectionSlideIndex(slides, 1, 'verse'), 3);
assert.equal(resolveNextSectionSlideIndex(slides, 3, 'verse'), 0);
assert.equal(resolveNextSectionSlideIndex(slides, 4, 'verse'), 0);

// Cycling chorus jumps between Refrain (2) and Refrain final (5)
assert.equal(resolveNextSectionSlideIndex(slides, 0, 'chorus'), 2);
assert.equal(resolveNextSectionSlideIndex(slides, 2, 'chorus'), 5);
assert.equal(resolveNextSectionSlideIndex(slides, 5, 'chorus'), 2);

// Single bridge wraps to itself (4)
assert.equal(resolveNextSectionSlideIndex(slides, 0, 'bridge'), 4);
assert.equal(resolveNextSectionSlideIndex(slides, 4, 'bridge'), 4);

// Pre-chorus does not trigger chorus shortcut, Spanish/English titles resolve via fallback
assert.equal(resolveSlideSectionTarget({ sectionTitle: 'Pré-refrain', sectionType: 'pre_chorus' }), null);
assert.equal(resolveSlideSectionTarget({ sectionTitle: 'Coro' }), 'chorus');
assert.equal(resolveSlideSectionTarget({ sectionTitle: 'Puente' }), 'bridge');
assert.equal(resolveSlideSectionTarget({ sectionTitle: 'Estrofa 1' }), 'verse');
assert.equal(resolveSlideSectionTarget({ sectionTitle: 'Refrain', itemType: 'bible' }), null);

// Direct slide lookup (1-9)
assert.equal(resolveDirectSlideIndex(slides.length, 1), 0);
assert.equal(resolveDirectSlideIndex(slides.length, 6), 5);
assert.equal(resolveDirectSlideIndex(slides.length, 7), null);
assert.equal(resolveDirectSlideIndex(slides.length, 0), null);

console.log('presentationUtils tests passed!');
