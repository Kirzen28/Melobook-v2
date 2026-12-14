import assert from 'node:assert/strict';
import {
  canUserManageSetlistMusic,
  detectSetlistKeyChanges,
  getPersonalSongStorageKey,
  getSetlistRowKeyState,
  normalizePersonalKeyValue,
  sanitizePersonalKeys,
} from './personalMusicSettings';
import { transposeChord } from './chordUtils';
import type { Setlist, Song } from '../types';

// 1. Key normalization & sanitization
assert.equal(normalizePersonalKeyValue('  f♯m '), 'F#m');
assert.equal(normalizePersonalKeyValue('Bb'), 'Bb');
assert.equal(normalizePersonalKeyValue('c#min'), 'C#m');
assert.equal(normalizePersonalKeyValue('invalid-key!!'), null);

const sanitized = sanitizePersonalKeys({
  'song:s1': 'g#m',
  'setlist:st1:s2': 'Eb',
  '': 'C',
  'song:bad': 'XYZ',
});
assert.deepEqual(sanitized, {
  'song:s1': 'G#m',
  'setlist:st1:s2': 'Eb',
});

assert.equal(getPersonalSongStorageKey('song1'), 'song:song1');
assert.equal(getPersonalSongStorageKey('song1', 'set1'), 'setlist:set1:song1');

const songs: Pick<Song, 'id' | 'title' | 'key'>[] = [
  { id: 'song1', title: 'Tu es fidèle', key: 'G' },
  { id: 'song2', title: 'Saint est le Seigneur', key: 'C' },
];

const baseSetlist: Setlist = {
  id: 'set1',
  groupId: 'grp1',
  name: 'Culte Dimanche',
  date: '2026-12-07',
  songIds: ['song1', 'song2'],
  songOverrides: {
    song1: { key: 'G', keyUpdatedAt: 1000, keyUpdatedByUid: 'leader1' },
  },
};

// 2. Initial baseline load with no prior seen timestamp should NOT falsely reset
const initialRes = detectSetlistKeyChanges({
  prevSetlists: [],
  nextSetlists: [baseSetlist],
  songs,
  personalCapos: { 'setlist:set1:song1': 2 },
  personalKeys: { 'setlist:set1:song1': 'A' },
  seenKeyVersions: {},
  currentUid: 'musician1',
  hasBaseline: false,
});
assert.equal(initialRes.changesToReset.length, 0);
assert.equal(initialRes.nextSeenKeyVersions['setlist:set1:song1'], 1000);

// 3. Live snapshot update: leader changes song1 key from G -> A => triggers reset for musician
const updatedSetlist: Setlist = {
  ...baseSetlist,
  songOverrides: {
    song1: { key: 'A', keyUpdatedAt: 2000, keyUpdatedByUid: 'leader1', keyUpdatedByName: 'Marc' },
  },
};
const liveRes = detectSetlistKeyChanges({
  prevSetlists: [baseSetlist],
  nextSetlists: [updatedSetlist],
  songs,
  personalCapos: { 'setlist:set1:song1': 3 },
  personalKeys: { 'setlist:set1:song1': 'Bb' },
  seenKeyVersions: { 'setlist:set1:song1': 1000 },
  currentUid: 'musician1',
  hasBaseline: true,
});
assert.equal(liveRes.changesToReset.length, 1);
assert.equal(liveRes.changesToReset[0].storageKey, 'setlist:set1:song1');
assert.equal(liveRes.changesToReset[0].newKey, 'A');
assert.equal(liveRes.nextSeenKeyVersions['setlist:set1:song1'], 2000);

// 4. Author echo on snapshot when author already stamped seenKeyVersions locally => no duplicate notification
const echoRes = detectSetlistKeyChanges({
  prevSetlists: [updatedSetlist],
  nextSetlists: [updatedSetlist],
  songs,
  personalCapos: {},
  personalKeys: {},
  seenKeyVersions: { 'setlist:set1:song1': 2000 },
  currentUid: 'leader1',
  hasBaseline: true,
});
assert.equal(echoRes.changesToReset.length, 0);

// 5. Reconnect after offline key change (user had capo set at t=1000, leader changed key at t=2000)
const reconnectRes = detectSetlistKeyChanges({
  prevSetlists: [],
  nextSetlists: [updatedSetlist],
  songs,
  personalCapos: { 'setlist:set1:song1': 2 },
  personalKeys: {},
  seenKeyVersions: { 'setlist:set1:song1': 1000 },
  currentUid: 'musician1',
  hasBaseline: false,
});
assert.equal(reconnectRes.changesToReset.length, 1);
assert.equal(reconnectRes.changesToReset[0].newKey, 'A');

// 6. Resetting override back to catalog key (key deleted, keyUpdatedAt bumped) triggers member reset
const resetToCatalogSetlist: Setlist = {
  ...baseSetlist,
  songOverrides: {
    song1: { keyUpdatedAt: 3000, keyUpdatedByUid: 'dir1' },
  },
};
const resetRes = detectSetlistKeyChanges({
  prevSetlists: [updatedSetlist],
  nextSetlists: [resetToCatalogSetlist],
  songs,
  personalCapos: { 'setlist:set1:song1': 1 },
  personalKeys: { 'setlist:set1:song1': 'Bb' },
  seenKeyVersions: { 'setlist:set1:song1': 2000 },
  currentUid: 'musician1',
  hasBaseline: true,
});
assert.equal(resetRes.changesToReset.length, 1);
assert.equal(resetRes.changesToReset[0].newKey, 'G');

// 7. Setlist musical direction permissions (director allowed even without canManageSetlists)
assert.equal(
  canUserManageSetlistMusic({
    isGuest: false,
    canManageSetlists: false,
    currentUserUid: 'dir1',
    directorUid: 'dir1',
  }),
  true
);
assert.equal(
  canUserManageSetlistMusic({
    isGuest: false,
    canManageSetlists: false,
    currentUserUid: 'member1',
    directorUid: 'dir1',
  }),
  false
);
assert.equal(
  canUserManageSetlistMusic({
    isGuest: true,
    canManageSetlists: true,
    currentUserUid: 'dir1',
    directorUid: 'dir1',
  }),
  false
);
assert.equal(
  canUserManageSetlistMusic({
    isGuest: false,
    canManageSetlists: true,
    currentUserUid: 'dir1',
    directorUid: 'dir1',
    readOnly: true,
  }),
  false
);

// 8. Row key divergence indicator state
const divergedRow = getSetlistRowKeyState({
  setlist: updatedSetlist,
  song: songs[0],
  personalKeys: { 'setlist:set1:song1': 'C', 'song:song1': 'D' },
  notation: 'standard',
  formatKey: transposeChord,
});
assert.equal(divergedRow.rawSetlistKey, 'A');
assert.equal(divergedRow.setlistKeyDisplay, 'A');
assert.equal(divergedRow.personalKeyDisplay, 'C');
assert.equal(divergedRow.isPersonalKeyOverridden, true);
assert.equal(divergedRow.hasSetlistOverride, true);

const matchingRow = getSetlistRowKeyState({
  setlist: updatedSetlist,
  song: songs[0],
  personalKeys: { 'setlist:set1:song1': 'A' },
  notation: 'latin',
  formatKey: transposeChord,
});
assert.equal(matchingRow.isPersonalKeyOverridden, false);
assert.equal(matchingRow.setlistKeyDisplay, 'La');

console.log('personalMusicSettings.test.ts passed');

