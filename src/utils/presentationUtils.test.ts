import assert from 'node:assert/strict';
import {
  inferMediaTypeFromUrl,
  buildPresentationSlides,
  buildBilingualPresentationSlides,
  getSectionStartSlideIndices,
  resolveNextSectionSlideIndex,
  resolveSlideSectionTarget,
  resolveDirectSlideIndex,
  getSavedAutoLayout,
  getSavedPresentationQueueSession,
  savePresentationQueueSession,
  isSamePresentationDisplayState,
  isNewerPresentationState,
  buildPresentationDisplayUrl,
  PresentationState,
  groupPupitreSlidesForDisplay,
  DISPLAY_HEARTBEAT_TTL_MS,
  resolveExternalDisplayStatus,
  resolveFrozenBroadcastPayload,
  getSavedPupitreViewMode,
  savePupitreViewMode,
  remapSlideIndexForViewMode,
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

// Section repeat propagation: catalog {repeat:}, skipped intro alignment, setlist override priority, bilingual mode
const songWithIntroAndRepeat = `
{title: Chant Répété}
{start_of_intro: Intro}
[C] [G] [Am] [F]
{end_of_intro}

{start_of_verse: Couplet 1}
Ligne A
Ligne B
{end_of_verse}

{start_of_chorus: Refrain}
{repeat: 2}
Gloire à Dieu
Au plus haut
{end_of_chorus}
`;

// Intro (index 0) is skipped in projection, Couplet 1 (index 1) has repeat=1, Refrain (index 2) has catalog repeat=2
const catalogRepeatSlides = buildPresentationSlides(songWithIntroAndRepeat, 'Chant Répété', 4);
assert.equal(catalogRepeatSlides.length, 2);
assert.equal(catalogRepeatSlides[0].sectionTitle, 'Couplet 1');
assert.equal(catalogRepeatSlides[0].sectionRepeat, undefined);
assert.equal(catalogRepeatSlides[1].sectionTitle, 'Refrain');
assert.equal(catalogRepeatSlides[1].sectionRepeat, 2);

// Setlist override takes priority over catalog repeat using original parsed section indices (1 -> 3, 2 -> 1)
const overrideRepeatSlides = buildPresentationSlides(songWithIntroAndRepeat, 'Chant Répété', 4, {
  sectionRepeatsOverride: { 1: 3, 2: 1 }
});
assert.equal(overrideRepeatSlides[0].sectionRepeat, 3);
assert.equal(overrideRepeatSlides[1].sectionRepeat, undefined);

// Bilingual slides preserve sectionRepeat in both autoLayout and standard modes
const englishSong = `
{title: Repeated Song}
{start_of_verse: Verse 1}
Line A
Line B
{end_of_verse}

{start_of_chorus: Chorus}
Glory to God
In the highest
{end_of_chorus}
`;
const bilingualAutoSlides = buildBilingualPresentationSlides(
  songWithIntroAndRepeat,
  englishSong,
  'Chant Répété',
  'Repeated Song',
  'Français',
  'Anglais',
  'stacked',
  3,
  { autoLayout: true, sectionRepeatsOverride: { 1: 4 } }
);
assert.equal(bilingualAutoSlides[0].sectionRepeat, 4);
assert.equal(bilingualAutoSlides[1].sectionRepeat, 2);

const bilingualStdSlides = buildBilingualPresentationSlides(
  songWithIntroAndRepeat,
  englishSong,
  'Chant Répété',
  'Repeated Song',
  'Français',
  'Anglais',
  'stacked',
  3,
  { autoLayout: false, sectionRepeatsOverride: { 2: 5 } }
);
assert.equal(bilingualStdSlides[0].sectionRepeat, undefined);
assert.equal(bilingualStdSlides[1].sectionRepeat, 5);

// Default autoLayout is enabled when localStorage is unset
assert.equal(getSavedAutoLayout(), true);

// 7-section song with linked recalls keeps exact 1-slide-per-section structure and order when autoLayout is disabled
const sevenSectionRecallSong = `
{title: Ouvre les yeux de mon cœur}
{start_of_verse: label="COUPLET"}
{repeat: 2}
Ouvre les yeux de mon cœur,
Ouvre les yeux de mon cœur,
Je veux Te voir,
Je veux Te voir.
{end_of_verse}

{start_of_chorus: label="REFRAIN"}
Élevé au plus haut des cieux,
Rayonnant de gloire et de puissance,
Déverse Ton amour sur nous,
Quand nous chantons : Saint, Saint, Saint.
{end_of_chorus}

{recall: label="COUPLET" type="verse" repeat="2"}
{chorus: label="REFRAIN" repeat="2"}

{start_of_bridge: label="PONT"}
{repeat: 4}
Tu es saint, tu es saint, tu es saint,
Tu es saint, tu es saint, tu es saint,
Tu es saint, tu es saint, tu es saint,
Je veux Te voir.
{end_of_bridge}

{chorus: label="REFRAIN" repeat="2"}
{recall: label="PONT" type="bridge" repeat="2"}
`;

const stageOrderedSlides = buildPresentationSlides(sevenSectionRecallSong, 'Ouvre les yeux de mon cœur', undefined, {
  autoLayout: false
});
assert.equal(stageOrderedSlides.length, 7);
assert.deepEqual(
  stageOrderedSlides.map(s => s.sectionTitle),
  ['COUPLET', 'REFRAIN', 'COUPLET', 'REFRAIN', 'PONT', 'REFRAIN', 'PONT']
);
assert.deepEqual(
  stageOrderedSlides.map(s => s.sectionRepeat ?? 1),
  [2, 1, 2, 2, 4, 2, 2]
);

// Untitled section blocks resolve French section labels matching Stage Mode
const untitledSong = `
{sov}
Ligne un
{eov}
{soc}
Ligne refrain
{eoc}
Ligne libre
`;
const untitledSlides = buildPresentationSlides(untitledSong, 'Sans titre', undefined, { autoLayout: false });
assert.deepEqual(untitledSlides.map(s => s.sectionTitle), ['Couplet', 'Refrain', 'Section 3']);

// Enclosing group rules for split repeated sections in Pupitre:
// 1) Multi-slide repeated section (COUPLET x2 split via autoLayout: true) is wrapped once with base title and repeat=2
// 2) Single-slide repeated or non-repeated split sections stay unwrapped
const autoSplitRepeatedSlides = buildPresentationSlides(sevenSectionRecallSong, 'Ouvre les yeux de mon cœur', undefined, {
  autoLayout: true
});
const autoGroups = groupPupitreSlidesForDisplay(autoSplitRepeatedSlides);
assert.equal(autoGroups[0].isWrappedRepeatGroup, true);
assert.equal(autoGroups[0].baseSectionTitle, 'COUPLET');
assert.equal(autoGroups[0].sectionRepeat, 2);
assert.equal(autoGroups[0].entries.length, 2);

// Refrain (index 1, repeat=1) is NOT wrapped even if split into 2 slides
assert.equal(autoGroups[1].isWrappedRepeatGroup, false);

// Consecutive same-type repeated sections stay separate groups rather than merging
const doubleChorusRepeated = `
{title: Double Refrain}
{start_of_chorus: label="Refrain"}
{repeat: 2}
Ligne 1
Ligne 2
Ligne 3
Ligne 4
Ligne 5
{end_of_chorus}
{start_of_chorus: label="Refrain"}
{repeat: 3}
Ligne A
Ligne B
{end_of_chorus}
`;
const dcSlides = buildPresentationSlides(doubleChorusRepeated, 'Double Refrain', 4, { autoLayout: false });
const dcGroups = groupPupitreSlidesForDisplay(dcSlides);
assert.equal(dcGroups.length, 2);
assert.equal(dcGroups[0].isWrappedRepeatGroup, true);
assert.equal(dcGroups[0].entries.length, 2);
assert.equal(dcGroups[0].sectionRepeat, 2);
assert.equal(dcGroups[1].isWrappedRepeatGroup, false);
assert.equal(dcGroups[1].entries.length, 1);
assert.equal(dcGroups[1].sectionRepeat, 3);

// Persisted presentation queue & active indices restore cleanly for same day and expire on date change
const originalStorage = (globalThis as { localStorage?: Storage }).localStorage;
if (!originalStorage) {
  const memStore = new Map<string, string>();
  (globalThis as { localStorage: Storage }).localStorage = {
    get length() { return memStore.size; },
    clear() { memStore.clear(); },
    getItem(k: string) { return memStore.has(k) ? memStore.get(k)! : null; },
    key(i: number) { return Array.from(memStore.keys())[i] ?? null; },
    removeItem(k: string) { memStore.delete(k); },
    setItem(k: string, v: string) { memStore.set(k, String(v)); },
  };
}

savePresentationQueueSession({
  queueItems: [
    { uid: 'q1', songId: 's1', setlistName: 'Culte' },
    { uid: 'q2', songId: 's2', setlistName: 'Culte' },
  ],
  activeSongIndex: 9,
  activeSlideIndex: 4,
  lastSyncedTodaySig: 'sig_today',
  savedDate: '2026-12-18',
});

const restoredSameDay = getSavedPresentationQueueSession('2026-12-18');
assert.ok(restoredSameDay);
assert.equal(restoredSameDay.queueItems.length, 2);
assert.equal(restoredSameDay.activeSongIndex, 1); // clamped to last queue item
assert.equal(restoredSameDay.activeSlideIndex, 4);
assert.equal(restoredSameDay.lastSyncedTodaySig, 'sig_today');

// Stale session from previous day is ignored
assert.equal(getSavedPresentationQueueSession('2026-12-19'), null);

// Explicitly cleared empty queue is preserved for same day
savePresentationQueueSession({
  queueItems: [],
  activeSongIndex: 0,
  activeSlideIndex: 0,
  lastSyncedTodaySig: 'sig_today',
  savedDate: '2026-12-18',
});
const restoredCleared = getSavedPresentationQueueSession('2026-12-18');
assert.ok(restoredCleared);
assert.deepEqual(restoredCleared.queueItems, []);

if (!originalStorage) {
  delete (globalThis as { localStorage?: Storage }).localStorage;
}

// isSamePresentationDisplayState detects countdown and sectionTitle changes on the same slide
const baseDisplayState: PresentationState = {
  songTitle: 'Test Chant',
  sectionTitle: 'Couplet 1',
  lines: ['Ligne 1', 'Ligne 2'],
  slideIndex: 0,
  totalSlides: 3,
  isBlackout: false,
  isTextHidden: false,
  fontScale: 1,
  baseFontSize: 44,
  backgroundImage: '',
  backgroundOverlay: 0.65,
  updatedAt: 1000,
};
assert.equal(isSamePresentationDisplayState(baseDisplayState, { ...baseDisplayState, updatedAt: 2000 }), true);
assert.equal(
  isSamePresentationDisplayState(baseDisplayState, {
    ...baseDisplayState,
    countdown: { isActive: true, targetTime: '10:30', targetTimestamp: 999999, title: 'Culte', themeId: 'neon-cyan' },
    updatedAt: 2001,
  }),
  false
);
assert.equal(
  isSamePresentationDisplayState(
    {
      ...baseDisplayState,
      countdown: { isActive: true, targetTime: '10:30', targetTimestamp: 999999, title: 'Culte', themeId: 'neon-cyan' },
    },
    {
      ...baseDisplayState,
      countdown: { isActive: true, targetTime: '10:45', targetTimestamp: 999999, title: 'Culte', themeId: 'gold-amber' },
      updatedAt: 2002,
    }
  ),
  false
);
assert.equal(
  isSamePresentationDisplayState(baseDisplayState, { ...baseDisplayState, sectionTitle: 'Refrain', updatedAt: 2003 }),
  false
);

// resolveExternalDisplayStatus covers idle, connected (popup & heartbeat), disconnected, and blocked states
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: false,
    lastHeartbeatAt: null,
    now: 10_000,
    popupOpen: false,
  }),
  'idle'
);
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: true,
    lastHeartbeatAt: 10_000 - DISPLAY_HEARTBEAT_TTL_MS,
    now: 10_000,
    popupOpen: false,
  }),
  'connected'
);
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: true,
    lastHeartbeatAt: 10_000 - DISPLAY_HEARTBEAT_TTL_MS - 1,
    now: 10_000,
    popupOpen: false,
  }),
  'disconnected'
);
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: true,
    lastHeartbeatAt: null,
    now: 10_000,
    popupOpen: true,
  }),
  'connected'
);
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: false,
    lastHeartbeatAt: null,
    now: 10_000,
    popupOpen: false,
    isBlocked: true,
  }),
  'blocked'
);
assert.equal(
  resolveExternalDisplayStatus({
    hasEverConnected: false,
    lastHeartbeatAt: null,
    now: 10_000,
    popupOpen: false,
    popupClosedExplicitly: true,
  }),
  'disconnected'
);

// resolveFrozenBroadcastPayload holds frozen snapshot during prep edits and refreshes timestamp only on forceResync
const liveSlideA: PresentationState = { ...baseDisplayState, songTitle: 'Chant A', slideIndex: 0, updatedAt: 1000 };
const liveSlideB: PresentationState = { ...baseDisplayState, songTitle: 'Chant B', slideIndex: 2, updatedAt: 2000 };

const normalUnfrozen = resolveFrozenBroadcastPayload(liveSlideB, false, liveSlideA);
assert.equal(normalUnfrozen.shouldEmit, true);
assert.equal(normalUnfrozen.payloadToEmit?.songTitle, 'Chant B');
assert.equal(normalUnfrozen.nextFrozenSnapshot, null);

const prepWhileFrozen = resolveFrozenBroadcastPayload(liveSlideB, true, liveSlideA);
assert.equal(prepWhileFrozen.shouldEmit, false);
assert.equal(prepWhileFrozen.payloadToEmit, null);
assert.equal(prepWhileFrozen.nextFrozenSnapshot?.songTitle, 'Chant A');

const resyncWhileFrozen = resolveFrozenBroadcastPayload(liveSlideB, true, liveSlideA, { forceResync: true, now: 5555 });
assert.equal(resyncWhileFrozen.shouldEmit, true);
assert.equal(resyncWhileFrozen.payloadToEmit?.songTitle, 'Chant A');
assert.equal(resyncWhileFrozen.payloadToEmit?.slideIndex, 0);
assert.equal(resyncWhileFrozen.payloadToEmit?.updatedAt, 5555);

// PupitreViewMode defaults to 'structure' and persists safely
const prevStorageForMode = (globalThis as { localStorage?: Storage }).localStorage;
if (!prevStorageForMode) {
  const memStore = new Map<string, string>();
  (globalThis as { localStorage: Storage }).localStorage = {
    get length() { return memStore.size; },
    clear() { memStore.clear(); },
    getItem(k: string) { return memStore.has(k) ? memStore.get(k)! : null; },
    key(i: number) { return Array.from(memStore.keys())[i] ?? null; },
    removeItem(k: string) { memStore.delete(k); },
    setItem(k: string, v: string) { memStore.set(k, String(v)); },
  };
}
assert.equal(getSavedPupitreViewMode(), 'structure');
savePupitreViewMode('sections');
assert.equal(getSavedPupitreViewMode(), 'sections');
savePupitreViewMode('structure');
assert.equal(getSavedPupitreViewMode(), 'structure');
if (!prevStorageForMode) {
  delete (globalThis as { localStorage?: Storage }).localStorage;
}

// Simple 'sections' mode strips recalls, duplicates, manual duplicate blocks, and xN repeat badges
const songWithRecallsAndRepeats = `
{title: Chant Complet}
{start_of_verse: label="Couplet 1"}
Ligne couplet A
Ligne couplet B
{end_of_verse}
{start_of_chorus: label="Refrain"}
{repeat: 2}
Ligne refrain 1
Ligne refrain 2
Ligne refrain 3
Ligne refrain 4
Ligne refrain 5
{end_of_chorus}
{chorus}
{start_of_verse: label="Couplet 1 bis"}
Ligne couplet A
Ligne couplet B
{end_of_verse}
{start_of_bridge: label="Pont"}
{repeat: 3}
Ligne pont 1
Ligne pont 2
{end_of_bridge}
`;
const structureWithOverride = [
  { id: 'o_0', sourceIndex: 0, kind: 'original' as const },
  { id: 'o_1', sourceIndex: 1, kind: 'original' as const },
  { id: 'd_1', sourceIndex: 1, kind: 'duplicate' as const },
  { id: 'o_2', sourceIndex: 2, kind: 'original' as const },
  { id: 'o_3', sourceIndex: 3, kind: 'original' as const },
  { id: 'r_4', sourceIndex: 4, kind: 'recall' as const },
  { id: 'o_4', sourceIndex: 4, kind: 'original' as const },
];
const structSlides = buildPresentationSlides(songWithRecallsAndRepeats, 'Chant Complet', 4, {
  autoLayout: false,
  sectionStructureOverride: structureWithOverride,
  viewMode: 'structure',
});
const simpleSlides = buildPresentationSlides(songWithRecallsAndRepeats, 'Chant Complet', 4, {
  autoLayout: false,
  sectionStructureOverride: structureWithOverride,
  viewMode: 'sections',
});

assert.ok(structSlides.length > simpleSlides.length);
assert.ok(structSlides.some(s => (s.sectionRepeat ?? 1) > 1));
assert.equal(simpleSlides.every(s => s.sectionRepeat === undefined), true);
// Unique sections kept: Couplet 1 (1), Refrain (2 slides), Pont (1) => 4 slides total
assert.equal(simpleSlides.length, 4);
assert.deepEqual(
  simpleSlides.map(s => s.sectionSourceIndex),
  [0, 1, 1, 4]
);

// Remapping from duplicate/recall Refrain slide 2 back to original Refrain keeps relative sub-slide offset
const dupChorusSecondSlideIdx = structSlides.findIndex(
  (s, idx) => s.sectionSourceIndex === 1 && idx > 2 && s.sectionTitle.includes('(2/2)')
);
assert.ok(dupChorusSecondSlideIdx >= 0);
assert.equal(remapSlideIndexForViewMode(dupChorusSecondSlideIdx, structSlides, simpleSlides), 2);

// Remapping from simple Pont back to structure jumps to first visible Pont occurrence
const simpleBridgeIdx = simpleSlides.findIndex(s => s.sectionSourceIndex === 4);
assert.equal(simpleBridgeIdx, 3);
const remappedBridgeIdx = remapSlideIndexForViewMode(simpleBridgeIdx, simpleSlides, structSlides);
assert.equal(structSlides[remappedBridgeIdx].sectionSourceIndex, 4);

// Monotonic seq wins over skewed device/server clocks
assert.equal(isNewerPresentationState(5, 2000, { seq: 6, updatedAt: 1000 }), true);
assert.equal(isNewerPresentationState(5, 1000, { seq: 4, updatedAt: 9999 }), false);
assert.equal(isNewerPresentationState(0, 2000, { seq: 1, updatedAt: 1000 }), true);
assert.equal(isNewerPresentationState(0, 2000, { updatedAt: 1000 }), false);
assert.equal(isNewerPresentationState(0, 2000, { updatedAt: 2500 }), true);

// Pairing URL keeps presKey in the fragment hash (never query string)
const pairingUrl = buildPresentationDisplayUrl({
  origin: 'https://melobook.app',
  pathname: '/',
  groupId: 'grp_1',
  songId: 'song_9',
  sessionKey: 'abcdef1234567890abcd',
});
assert.ok(pairingUrl.includes('?mode=presentation&songId=song_9&groupId=grp_1#presKey=abcdef1234567890abcd'));
assert.ok(!pairingUrl.split('#')[0].includes('presKey'));

console.log('presentationUtils tests passed!');
