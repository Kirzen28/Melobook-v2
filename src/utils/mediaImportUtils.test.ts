import assert from 'node:assert/strict';
import {
  detectImportMediaType,
  isExternalFileDrag,
  stripFileExtension,
} from './mediaImportUtils';
import {
  MediaPresentationState,
  PresentationState,
  clampMediaPageIndex,
  getMediaActiveUrl,
  getMediaPageCount,
  inferMediaTypeFromUrl,
  isSamePresentationDisplayState,
} from './presentationUtils';

// File type detection
assert.equal(detectImportMediaType({ name: 'annonces.pdf', type: 'application/pdf' }), 'pdf');
assert.equal(detectImportMediaType({ name: 'slides.PDF', type: '' }), 'pdf');
assert.equal(detectImportMediaType({ name: 'photo.png', type: 'image/png' }), 'image');
assert.equal(detectImportMediaType({ name: 'clip.mp4', type: 'video/mp4' }), 'video');
assert.equal(detectImportMediaType({ name: 'fond.mp3', type: 'audio/mpeg' }), 'audio');
assert.equal(detectImportMediaType({ name: 'vector.svg', type: 'image/svg+xml' }), null);
assert.equal(detectImportMediaType({ name: 'bad.svg', type: '' }), null);
assert.equal(detectImportMediaType({ name: 'notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), null);
assert.equal(inferMediaTypeFromUrl('https://example.com/deck.pdf').type, 'pdf');
assert.equal(inferMediaTypeFromUrl('https://example.com/deck.pdf').confident, true);

// Title stripping
assert.equal(stripFileExtension('Annonces_Dimanche.pdf'), 'Annonces_Dimanche');
assert.equal(stripFileExtension('slide.v2.final.png'), 'slide.v2.final');
assert.equal(stripFileExtension('sans_extension'), 'sans_extension');

// External drag detection
assert.equal(isExternalFileDrag({ types: ['Files'] } as unknown as DataTransfer), true);
assert.equal(isExternalFileDrag({ types: ['text/plain'] } as unknown as DataTransfer), false);
assert.equal(isExternalFileDrag(null), false);

// PDF page navigation helpers
const pdfMedia: MediaPresentationState = {
  isActive: true,
  type: 'pdf',
  source: 'local',
  url: '/api/presentation-media/p1',
  title: 'Annonces',
  pageUrls: ['/api/presentation-media/p1', '/api/presentation-media/p2', '/api/presentation-media/p3'],
  pageCount: 3,
  pageIndex: 0,
};

assert.equal(getMediaPageCount(pdfMedia), 3);
assert.equal(clampMediaPageIndex(pdfMedia, -2), 0);
assert.equal(clampMediaPageIndex(pdfMedia, 1), 1);
assert.equal(clampMediaPageIndex(pdfMedia, 99), 2);
assert.equal(clampMediaPageIndex(pdfMedia, Number.NaN), 0);
assert.equal(getMediaActiveUrl(pdfMedia, 0), '/api/presentation-media/p1');
assert.equal(getMediaActiveUrl(pdfMedia, 2), '/api/presentation-media/p3');
assert.equal(getMediaActiveUrl(pdfMedia, 50), '/api/presentation-media/p3');

// Display state diffing detects PDF page changes
const baseState: PresentationState = {
  songTitle: 'Annonces',
  sectionTitle: 'PDF · 1/3',
  lines: [],
  slideIndex: 0,
  totalSlides: 3,
  isBlackout: false,
  itemType: 'media',
  media: pdfMedia,
  updatedAt: 1000,
};
assert.equal(
  isSamePresentationDisplayState(baseState, { ...baseState, updatedAt: 2000 }),
  true
);
assert.equal(
  isSamePresentationDisplayState(baseState, {
    ...baseState,
    slideIndex: 1,
    sectionTitle: 'PDF · 2/3',
    media: { ...pdfMedia, pageIndex: 1, url: '/api/presentation-media/p2' },
    updatedAt: 2001,
  }),
  false
);

console.log('mediaImportUtils tests passed');
