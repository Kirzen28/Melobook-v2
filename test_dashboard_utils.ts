import assert from 'node:assert/strict';
import {
  buildMemberNotifications,
  getMemberUpcomingAssignments,
  getPoleLabelFr,
  getSongsToRehearse,
  getUnansweredPlannedDates,
  isMemberTargetedByAvailabilityRequest
} from './src/utils/dashboardUtils';
import type {
  AvailabilityRequest,
  ChangelogEntry,
  PlanningAssignment,
  PlanningAvailability,
  PlanningTeam,
  Setlist,
  Song
} from './src/types';

const uid = 'u_member_1';
const todayIso = '2026-06-10';

const teams: PlanningTeam[] = [
  {
    id: 'team_a',
    groupId: 'g1',
    name: 'Équipe A',
    members: [{ uid, displayName: 'Alice', pole: 'chant', roleLabel: 'Lead' }]
  },
  {
    id: 'team_b',
    groupId: 'g1',
    name: 'Équipe B',
    members: [{ uid: 'u_other', displayName: 'Bob', pole: 'musique', roleLabel: 'Guitare' }]
  }
];

const songs: Song[] = [
  {
    id: 's1',
    groupId: 'g1',
    title: 'Tu es fidèle',
    artist: 'Collectif',
    key: 'G',
    tempo: 74,
    bpm: 74,
    capo: 2,
    audioUrl: 'https://example.com/audio.mp3',
    contentChordPro: '{title: Tu es fidèle}\n[G]Tu es fidèle'
  }
];

const setlists: Setlist[] = [
  {
    id: 'sl1',
    groupId: 'g1',
    name: 'Culte Dimanche',
    date: '2026-06-14',
    songIds: ['s1'],
    songOverrides: {
      s1: {
        key: 'A',
        bpm: 76,
        leadName: 'Alice',
        keyUpdatedAt: 1781000000000,
        keyUpdatedByUid: 'u_leader',
        keyUpdatedByName: 'Marc'
      }
    }
  }
];

const assignments: PlanningAssignment[] = [
  {
    id: 'past_1',
    groupId: 'g1',
    eventType: 'louange',
    date: '2026-06-01',
    title: 'Culte passé',
    slots: [{ id: 'slot0', pole: 'chant', roleLabel: 'Lead', uid, memberName: 'Alice', status: 'confirmed' }]
  },
  {
    id: 'svc_1',
    groupId: 'g1',
    eventType: 'louange',
    date: '2026-06-14',
    title: 'Culte Dimanche',
    setlistId: 'sl1',
    setlistName: 'Culte Dimanche',
    callTime: '08:30',
    serviceTime: '10:00',
    slots: [{ id: 'slot1', pole: 'chant', roleLabel: 'Lead', uid, memberName: 'Alice', status: 'assigned' }]
  },
  {
    id: 'rep_1',
    groupId: 'g1',
    eventType: 'repetition',
    parentAssignmentId: 'svc_1',
    date: '2026-06-12',
    title: 'Répétition Culte',
    setlistId: 'sl1',
    slots: [{ id: 'slot2', pole: 'chant', roleLabel: 'Lead', uid: 'u_other', memberName: 'Bob', status: 'confirmed' }]
  }
];

const availabilities: PlanningAvailability[] = [
  {
    id: '2026-06-14_u_member_1',
    groupId: 'g1',
    date: '2026-06-14',
    uid,
    displayName: 'Alice',
    status: 'available'
  }
];

const requests: AvailabilityRequest[] = [
  {
    id: 'req_team_a',
    groupId: 'g1',
    title: 'Dispos Juin',
    dates: ['2026-06-21', '2026-06-28'],
    targetScope: 'teams',
    targetTeamIds: ['team_a'],
    createdBy: 'u_leader',
    createdByName: 'Marc',
    createdAt: '2026-06-09T10:00:00.000Z',
    updatedAt: '2026-06-09T10:00:00.000Z'
  },
  {
    id: 'req_team_b',
    groupId: 'g1',
    title: 'Dispos Équipe B',
    dates: ['2026-06-21'],
    targetScope: 'teams',
    targetTeamIds: ['team_b'],
    createdBy: 'u_leader',
    createdByName: 'Marc',
    createdAt: '2026-06-09T10:00:00.000Z',
    updatedAt: '2026-06-09T10:00:00.000Z'
  }
];

const changelogEntries: ChangelogEntry[] = [
  {
    id: 'cl1',
    version: '2.4.0',
    releaseDate: '2026-06-08',
    title: 'Espace Membre',
    features: ['Dashboard personnel'],
    improvements: [],
    fixes: [],
    authorId: 'u_admin',
    createdAt: '2026-06-08T10:00:00.000Z',
    updatedAt: '2026-06-08T10:00:00.000Z'
  }
];

assert.equal(isMemberTargetedByAvailabilityRequest(requests[0], uid, teams), true);
assert.equal(isMemberTargetedByAvailabilityRequest(requests[1], uid, teams), false);

const upcoming = getMemberUpcomingAssignments({ assignments, setlists, uid, todayIso });
assert.equal(upcoming.length, 1);
assert.equal(upcoming[0].assignment.id, 'svc_1');
assert.equal(upcoming[0].linkedRehearsal?.id, 'rep_1');

const unanswered = getUnansweredPlannedDates({ assignments, availabilities, uid, todayIso });
assert.equal(unanswered.length, 1);
assert.equal(unanswered[0].date, '2026-06-12');

const songsToRehearse = getSongsToRehearse({
  upcomingAssignments: upcoming,
  setlists,
  songs,
  personalKeys: { 'setlist:sl1:s1': 'F' },
  personalCapos: { 'setlist:sl1:s1': 3 }
});
assert.equal(songsToRehearse.length, 1);
assert.equal(songsToRehearse[0].setlistKey, 'A');
assert.equal(songsToRehearse[0].personalKey, 'F');
assert.equal(songsToRehearse[0].effectiveKey, 'F');
assert.equal(songsToRehearse[0].effectiveCapo, 3);
assert.equal(songsToRehearse[0].hasMedia, true);

const notifs = buildMemberNotifications({
  uid,
  todayIso,
  assignments,
  availabilities,
  availabilityRequests: requests,
  teams,
  setlists,
  songs,
  changelogEntries,
  readIds: ['changelog:cl1:2.4.0']
});
assert.equal(notifs.some((n) => n.id === 'avail-req:req_team_a' && n.unread), true);
assert.equal(notifs.some((n) => n.id === 'avail-req:req_team_b'), false);
assert.equal(notifs.some((n) => n.id === 'slot-pending:svc_1:slot1' && n.unread), true);
assert.equal(notifs.some((n) => n.id.startsWith('setlist-key:sl1:s1:') && n.unread), true);
assert.equal(notifs.some((n) => n.id === 'changelog:cl1:2.4.0' && !n.unread), true);
assert.equal(getPoleLabelFr('regie'), 'Régie');

console.log('dashboardUtils self-check passed');
