import assert from 'node:assert/strict';
import { computeLibraryGroupsAnalytics } from './groupAnalyticsUtils';
import type { Group, PlanningTeam, UserProfile } from '../types';

const group: Group = {
  id: 'lib_1',
  name: 'Louange Principale',
  ownerId: 'u1',
  members: ['u1', 'u2', 'u3', 'u4'],
  memberAccesses: {
    u1: ['admin', 'setlists', 'chants', 'pupitre', 'regie'],
    u2: ['pupitre'],
    u3: ['regie'],
    u4: ['pupitre']
  },
  inviteCode: 'TEST01'
};

const users: UserProfile[] = [
  {
    uid: 'u1',
    email: 'alice@example.com',
    displayName: 'Alice',
    currentGroupId: 'lib_1',
    role: 'admin',
    instruments: ['Piano'],
    vocalRoles: ['Lead']
  },
  {
    uid: 'u2',
    email: 'bob@example.com',
    displayName: 'Bob',
    currentGroupId: 'lib_1',
    role: 'member',
    instruments: ['Batterie'],
    vocalRoles: []
  },
  {
    uid: 'u3',
    email: 'claire@example.com',
    displayName: 'Claire',
    currentGroupId: 'lib_1',
    role: 'viewer',
    instruments: [],
    vocalRoles: []
  },
  {
    uid: 'u4',
    email: 'david@example.com',
    displayName: 'David',
    currentGroupId: 'lib_1',
    role: 'member',
    instruments: [],
    vocalRoles: []
  }
];

const planningTeams: PlanningTeam[] = [
  {
    id: 'team_a',
    groupId: 'lib_1',
    name: 'Équipe A',
    color: 'blue',
    members: [
      { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
      { uid: 'u1', displayName: 'Alice', pole: 'chant', roleLabel: 'Lead' },
      { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Batterie' },
      { uid: 'u3', displayName: 'Claire', pole: 'regie', roleLabel: 'Son' },
      { uid: 'unknown_uid', displayName: 'Externe', pole: 'musique', roleLabel: 'Basse' }
    ]
  },
  {
    id: 'team_b',
    groupId: 'lib_1',
    name: 'Jeunes',
    color: 'emerald',
    members: [
      { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
      { uid: 'u4', displayName: 'David', pole: 'musique', roleLabel: 'Autre' }
    ]
  }
];

const analytics = computeLibraryGroupsAnalytics({
  currentGroup: group,
  allUsers: users,
  planningTeams
});

assert.equal(analytics.totalTeams, 2);
assert.equal(analytics.totalLibraryMembers, 4);
assert.equal(analytics.teamedUniqueMembers, 4);
assert.equal(analytics.unteamedUniqueMembers, 0);

// Équipe A: u1 (musique+chant), u2 (musique), u3 (regie)
const rowA = analytics.teamRows.find(r => r.groupId === 'team_a');
assert.ok(rowA);
assert.equal(rowA.uniqueMembers, 3);
assert.equal(rowA.musique, 2);
assert.equal(rowA.chant, 1);
assert.equal(rowA.regie, 1);
assert.equal(rowA.unassigned, 0);
assert.equal(analytics.teamedPieData.find(s => s.key === 'chant')?.name, 'Vocaliste');
assert.equal(analytics.teamedPieData.find(s => s.key === 'regie')?.name, 'Régie');

// Jeunes: u1 (musique+chant), u4 (musique via team assignment)
const rowB = analytics.teamRows.find(r => r.groupId === 'team_b');
assert.ok(rowB);
assert.equal(rowB.uniqueMembers, 2);
assert.equal(rowB.musique, 2);
assert.equal(rowB.chant, 1);
assert.equal(rowB.regie, 0);
assert.equal(rowB.unassigned, 0);

// Empty planningTeams handles library-wide fallback cleanly
const emptyAnalytics = computeLibraryGroupsAnalytics({
  currentGroup: group,
  allUsers: users,
  planningTeams: []
});
assert.equal(emptyAnalytics.totalTeams, 0);
assert.equal(emptyAnalytics.teamedUniqueMembers, 0);
assert.equal(emptyAnalytics.unteamedUniqueMembers, 4);
assert.equal(emptyAnalytics.libraryPoleTotals.musique, 2);

console.log('groupAnalyticsUtils tests passed');
