import assert from 'node:assert/strict';
import {
  buildOverviewCellCandidates,
  isUserNotifiedForDate,
  memberMatchesTeamAndRole,
  slotMatchesOverviewCellRole
} from './planningOverviewCellUtils.ts';
import type { AvailabilityRequest, PlanningAvailability, PlanningTeam, UserProfile } from '../types';

const mkUser = (uid: string, name: string, instruments: string[] = [], vocalRoles: string[] = []): UserProfile => ({
  uid,
  email: `${uid}@example.com`,
  displayName: name,
  currentGroupId: 'g1',
  role: 'member',
  instruments,
  vocalRoles
});

const team: PlanningTeam = {
  id: 'team-1',
  groupId: 'g1',
  name: 'Équipe A',
  members: [
    { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u3', displayName: 'Claire', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u4', displayName: 'David', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u5', displayName: 'Emma', pole: 'musique', roleLabel: 'Guitare' },
    { uid: 'u7', displayName: 'Gaspard', pole: 'musique', roleLabel: 'Piano' }
  ]
};

const users = [
  mkUser('u1', 'Alice', ['Piano']),
  mkUser('u2', 'Bob', ['Piano']),
  mkUser('u3', 'Claire', ['Piano']),
  mkUser('u4', 'David', ['Piano']),
  mkUser('u5', 'Emma', ['Guitare']),
  mkUser('u6', 'Fred', ['Piano']), // Not in team-1
  mkUser('u7', 'Gaspard', ['Piano']) // Unavailable
];

assert.equal(memberMatchesTeamAndRole(users[0], team, 'musique', 'Piano / Clavier'), true);
assert.equal(memberMatchesTeamAndRole(users[4], team, 'musique', 'Piano / Clavier'), false);
assert.equal(memberMatchesTeamAndRole(users[5], team, 'musique', 'Piano / Clavier'), false);
assert.equal(memberMatchesTeamAndRole(users[5], null, 'musique', 'Piano / Clavier'), true);

assert.equal(
  slotMatchesOverviewCellRole(
    { id: 's1', uid: 'u1', memberName: 'Alice', pole: 'musique', roleLabel: 'Piano', status: 'assigned' },
    'musique',
    'Piano / Clavier',
    ['Piano / Clavier']
  ),
  true
);

const availMap = new Map<string, PlanningAvailability>([
  ['2026-12-20::u1', { id: 'a1', groupId: 'g1', uid: 'u1', displayName: 'Alice', date: '2026-12-20', status: 'available' }],
  ['2026-12-20::u2', { id: 'a2', groupId: 'g1', uid: 'u2', displayName: 'Bob', date: '2026-12-20', status: 'maybe' }],
  ['2026-12-20::u3', { id: 'a3', groupId: 'g1', uid: 'u3', displayName: 'Claire', date: '2026-12-20', status: 'available' }],
  ['2026-12-20::u7', { id: 'a7', groupId: 'g1', uid: 'u7', displayName: 'Gaspard', date: '2026-12-20', status: 'unavailable' }]
]);

const requests: AvailabilityRequest[] = [
  {
    id: 'r1',
    groupId: 'g1',
    title: 'Relance',
    dates: ['2026-12-20'],
    targetScope: 'members',
    targetUids: ['u4'],
    createdBy: 'admin',
    createdByName: 'Admin'
  }
];

assert.equal(isUserNotifiedForDate('u4', '2026-12-20', 'team-1', requests), true);
assert.equal(isUserNotifiedForDate('u4', '2026-12-27', 'team-1', requests), false);

const result = buildOverviewCellCandidates({
  allUsers: users,
  team,
  pole: 'musique',
  roleLabel: 'Piano / Clavier',
  date: '2026-12-20',
  slots: [
    { id: 'slot-1', uid: 'u1', memberName: 'Alice', pole: 'musique', roleLabel: 'Piano / Clavier', status: 'assigned' }
  ],
  catalogRoles: ['Piano / Clavier'],
  availabilitiesByDateUid: availMap,
  availabilityRequests: requests
});

assert.deepEqual(result.assignedEntries.map(e => e.slot.uid), ['u1']);
assert.deepEqual(result.availableCandidates.map(c => c.user.uid), ['u3', 'u2']); // available before maybe
assert.deepEqual(result.unknownCandidates.map(c => c.user.uid), ['u4']);
assert.equal(result.unknownCandidates[0].alreadyNotified, true);

// Unavailable (u7), wrong role (u5), wrong team (u6) are all excluded
const allReturnedUids = [
  ...result.assignedEntries.map(e => e.slot.uid),
  ...result.availableCandidates.map(c => c.user.uid),
  ...result.unknownCandidates.map(c => c.user.uid)
];
assert.equal(allReturnedUids.includes('u5'), false);
assert.equal(allReturnedUids.includes('u6'), false);
assert.equal(allReturnedUids.includes('u7'), false);

console.log('planningOverviewCellUtils.test.ts passed');
