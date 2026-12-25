import assert from 'node:assert/strict';
import { PlanningAssignment, Setlist, Song } from '../types';
import {
  buildSetlistEventSummary,
  buildSetlistRowMetadataSegments,
  compareSetlistSummariesByDate,
  getSetlistLinkedAssignments,
  isSetlistInTimeScope,
  isSetlistPast,
  isSetlistVisibleInTab,
  unbindSetlistFromMoments
} from './setlistUtils';

const song1: Song = {
  id: 's1',
  groupId: 'g1',
  title: 'Voici Noël',
  artist: 'Collectif',
  key: 'C',
  tempo: 72,
  duration: '4:00',
  contentChordPro: '{title: Voici Noël}'
};

const song2: Song = {
  id: 's2',
  groupId: 'g1',
  title: 'Alléluia',
  artist: 'Collectif',
  key: 'G',
  tempo: 110,
  duration: '3:30',
  contentChordPro: '{title: Alléluia}'
};

const songsById = new Map<string, Song>([
  ['s1', song1],
  ['s2', song2]
]);

const freeEmptySetlist: Setlist = {
  id: 'set_free_empty',
  groupId: 'g1',
  name: 'Idées Décembre',
  date: '',
  songIds: []
};

const freePopulatedSetlist: Setlist = {
  id: 'set_free_full',
  groupId: 'g1',
  name: 'Louange Douce',
  date: '',
  songIds: ['s1', 's2']
};

const eventAssignedSetlist: Setlist = {
  id: 'set_event_assigned',
  groupId: 'g1',
  name: 'Culte 15 Décembre',
  date: '2026-12-15',
  songIds: ['s1']
};

const eventAssignedEmptySetlist: Setlist = {
  id: 'set_event_assigned_empty',
  groupId: 'g1',
  name: 'Culte Vide',
  date: '2026-12-22',
  songIds: ['missing_song_id']
};

const eventUnassignedSetlist: Setlist = {
  id: 'set_event_other',
  groupId: 'g1',
  name: 'Culte Autre Équipe',
  date: '2026-12-29',
  songIds: ['s1', 's2']
};

const assignments: PlanningAssignment[] = [
  {
    id: 'pa_1',
    groupId: 'g1',
    eventType: 'louange',
    setlistId: 'set_event_assigned',
    setlistName: 'Culte 15 Décembre',
    date: '2026-12-15',
    title: 'Culte 15 Décembre',
    slots: [
      { id: 'slot1', uid: 'user_1', memberName: 'Alice', pole: 'chant', roleLabel: 'Lead', status: 'confirmed' }
    ]
  },
  {
    id: 'pa_2',
    groupId: 'g1',
    eventType: 'louange',
    setlistId: 'set_event_assigned_empty',
    setlistName: 'Culte Vide',
    date: '2026-12-22',
    title: 'Culte Vide',
    slots: [
      { id: 'slot2', uid: 'user_1', memberName: 'Alice', pole: 'chant', roleLabel: 'Lead', status: 'assigned' }
    ]
  },
  {
    id: 'pa_3',
    groupId: 'g1',
    eventType: 'louange',
    setlistId: 'set_event_other',
    setlistName: 'Culte Autre Équipe',
    date: '2026-12-29',
    title: 'Culte Autre Équipe',
    slots: [
      { id: 'slot3', uid: 'user_2', memberName: 'Bob', pole: 'musique', roleLabel: 'Guitare', status: 'confirmed' }
    ]
  },
  {
    id: 'pa_3_rep',
    groupId: 'g1',
    eventType: 'repetition',
    parentAssignmentId: 'pa_3',
    setlistId: 'set_event_other',
    setlistName: 'Culte Autre Équipe',
    date: '2026-12-27',
    title: 'Répétition · Culte Autre Équipe',
    slots: [
      { id: 'slot4', uid: 'user_1', memberName: 'Alice', pole: 'chant', roleLabel: 'Chœur', status: 'assigned' }
    ]
  }
];

// 1. Free setlists are always visible in default view (even empty)
const sFreeEmpty = buildSetlistEventSummary({
  setlist: freeEmptySetlist,
  assignments,
  songsById,
  uid: 'user_1',
  todayIso: '2026-12-12'
});
assert.equal(sFreeEmpty.isEventLinked, false);
assert.equal(isSetlistVisibleInTab(sFreeEmpty, { filter: 'assigned', canManageSetlists: false }), true);

const sFreeFull = buildSetlistEventSummary({
  setlist: freePopulatedSetlist,
  assignments,
  songsById,
  uid: 'user_1',
  todayIso: '2026-12-12'
});
assert.equal(sFreeFull.validSongCount, 2);
assert.equal(sFreeFull.totalDurationSeconds, 450);
assert.equal(isSetlistVisibleInTab(sFreeFull, { filter: 'assigned', canManageSetlists: false }), true);

// 2. Assigned event setlist with >= 1 valid song is visible
const sAssigned = buildSetlistEventSummary({
  setlist: eventAssignedSetlist,
  assignments,
  songsById,
  uid: 'user_1',
  todayIso: '2026-12-12'
});
assert.equal(sAssigned.isEventLinked, true);
assert.equal(sAssigned.isUserAssigned, true);
assert.deepEqual(sAssigned.userAssignedRoles, ['Lead']);
assert.equal(sAssigned.validSongCount, 1);
assert.equal(isSetlistVisibleInTab(sAssigned, { filter: 'assigned', canManageSetlists: false }), true);

// 3. Assigned event setlist with 0 valid songs is hidden unless all_admin
const sAssignedEmpty = buildSetlistEventSummary({
  setlist: eventAssignedEmptySetlist,
  assignments,
  songsById,
  uid: 'user_1',
  todayIso: '2026-12-12'
});
assert.equal(sAssignedEmpty.isEventLinked, true);
assert.equal(sAssignedEmpty.isUserAssigned, true);
assert.equal(sAssignedEmpty.validSongCount, 0);
assert.equal(isSetlistVisibleInTab(sAssignedEmpty, { filter: 'assigned', canManageSetlists: false }), false);
assert.equal(isSetlistVisibleInTab(sAssignedEmpty, { filter: 'all_admin', canManageSetlists: true }), true);
assert.equal(isSetlistVisibleInTab(sAssignedEmpty, { filter: 'all_admin', canManageSetlists: false }), false);

// 4. Event setlist where user is assigned on linked rehearsal counts as assigned
const sRehearsalAssigned = buildSetlistEventSummary({
  setlist: eventUnassignedSetlist,
  assignments,
  songsById,
  uid: 'user_1',
  todayIso: '2026-12-12'
});
assert.equal(sRehearsalAssigned.isUserAssigned, true);
assert.equal(isSetlistVisibleInTab(sRehearsalAssigned, { filter: 'assigned', canManageSetlists: false }), true);

// 5. Completely unassigned user does NOT see event-linked setlist in default view
const sUnassignedUser = buildSetlistEventSummary({
  setlist: eventAssignedSetlist,
  assignments,
  songsById,
  uid: 'user_999',
  todayIso: '2026-12-12'
});
assert.equal(sUnassignedUser.isUserAssigned, false);
assert.equal(isSetlistVisibleInTab(sUnassignedUser, { filter: 'assigned', canManageSetlists: false }), false);

// 6. getSetlistLinkedAssignments & unbindSetlistFromMoments
assert.equal(getSetlistLinkedAssignments('set_event_other', assignments).length, 2);
const unbound = unbindSetlistFromMoments(
  [
    { id: 'm1', order: 0, label: 'Louange', momentType: 'louange', setlistId: 'set_1', setlistName: 'S1' },
    { id: 'm2', order: 1, label: 'Louange 2', momentType: 'louange', setlistId: 'set_other', setlistName: 'S2' }
  ],
  'set_1'
);
assert.equal(unbound?.length, 1);
assert.equal(unbound?.[0].setlistId, 'set_other');
assert.equal(unbound?.[0].order, 0);

// 7. Row metadata segments deduplicate identical event title and include Direction, time, location
assert.deepEqual(
  buildSetlistRowMetadataSegments({
    setlistName: 'Culte 15 Décembre',
    directorName: 'Marc',
    isEventLinked: true,
    primaryAssignment: {
      ...assignments[0],
      serviceTime: '10:30',
      location: 'Église Lyon'
    },
    weekdayShort: 'mar.',
    validSongCount: 4
  }),
  ['mar.', '10:30', 'Église Lyon', 'Dir. Marc']
);

assert.deepEqual(
  buildSetlistRowMetadataSegments({
    setlistName: 'Louange Matin',
    directorName: '',
    isEventLinked: true,
    primaryAssignment: {
      ...assignments[0],
      title: 'Culte Spécial',
      callTime: '09:00',
      location: 'Salle B'
    },
    weekdayShort: 'dim.',
    validSongCount: 5
  }),
  ['dim.', 'Culte Spécial', '09:00', 'Salle B']
);

assert.deepEqual(
  buildSetlistRowMetadataSegments({
    setlistName: 'Idées Décembre',
    directorName: null,
    isEventLinked: false,
    primaryAssignment: null,
    weekdayShort: null,
    validSongCount: 2
  }),
  ['2 chants']
);

// 8. Time scope classification (past vs upcoming, today & undated stay active)
assert.equal(isSetlistPast('2026-12-24', '2026-12-25'), true);
assert.equal(isSetlistPast('2026-12-25', '2026-12-25'), false);
assert.equal(isSetlistPast('2026-12-26', '2026-12-25'), false);
assert.equal(isSetlistPast('', '2026-12-25'), false);
assert.equal(isSetlistPast('invalid', '2026-12-25'), false);

assert.equal(isSetlistInTimeScope({ effectiveDate: '2026-12-20' }, 'past', '2026-12-25'), true);
assert.equal(isSetlistInTimeScope({ effectiveDate: '2026-12-20' }, 'upcoming', '2026-12-25'), false);
assert.equal(isSetlistInTimeScope({ effectiveDate: '2026-12-25' }, 'upcoming', '2026-12-25'), true);
assert.equal(isSetlistInTimeScope({ effectiveDate: '' }, 'upcoming', '2026-12-25'), true);
assert.equal(isSetlistInTimeScope({ effectiveDate: '' }, 'past', '2026-12-25'), false);

// 9. Contextual sorting: upcoming ascending (undated last), past descending
const sortItems = [
  { effectiveDate: '', setlist: { ...freeEmptySetlist, name: 'Libre B' } },
  { effectiveDate: '2027-01-10', setlist: { ...freeEmptySetlist, name: 'Janvier' } },
  { effectiveDate: '2026-12-25', setlist: { ...freeEmptySetlist, name: 'Noel' } }
];
assert.deepEqual(
  [...sortItems].sort((a, b) => compareSetlistSummariesByDate(a, b, 'upcoming')).map(i => i.setlist.name),
  ['Noel', 'Janvier', 'Libre B']
);

const pastSortItems = [
  { effectiveDate: '2026-12-01', setlist: { ...freeEmptySetlist, name: 'Ancienne' } },
  { effectiveDate: '2026-12-20', setlist: { ...freeEmptySetlist, name: 'Recente' } },
  { effectiveDate: '2026-12-10', setlist: { ...freeEmptySetlist, name: 'Milieu' } }
];
assert.deepEqual(
  [...pastSortItems].sort((a, b) => compareSetlistSummariesByDate(a, b, 'past')).map(i => i.setlist.name),
  ['Recente', 'Milieu', 'Ancienne']
);

console.log('setlistUtils tests passed!');
