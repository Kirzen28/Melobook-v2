import assert from 'node:assert/strict';
import {
  buildPlanningTeamMembersFromUids,
  buildPlanningTeamsByUid,
  computeLegacyGroupToTeamMigrations,
  computePlanningTeamMembershipUpdates,
  countActiveMembersInTeam,
  inferMemberRolesByPole,
  matchesAnyAccessFilter,
  matchesAnySkillFilter,
  matchesAnyTeamFilter,
  normalizeMemberGroupColor,
  replaceMemberTeamEntriesByPoles,
  sameMemberPoleEntries,
  toggleMultiFilterValue
} from './memberGroupsUtils';
import type { Group, MemberGroup, PlanningTeam, UserProfile } from '../types';

const group: Group = {
  id: 'lib1',
  name: 'Bibliothèque Test',
  ownerId: 'u1',
  members: ['u1', 'u2', 'u3'],
  memberAccesses: {
    u1: ['admin', 'membre'],
    u2: ['membre'],
    u3: ['regie']
  },
  inviteCode: 'TEST01'
};

const users: UserProfile[] = [
  {
    uid: 'u1',
    email: 'alice@example.com',
    displayName: 'Alice',
    currentGroupId: 'lib1',
    role: 'admin',
    instruments: ['Piano', 'Guitare'],
    vocalRoles: ['Lead']
  },
  {
    uid: 'u2',
    email: 'bob@example.com',
    displayName: 'Bob',
    currentGroupId: 'lib1',
    role: 'member',
    instruments: ['Batterie'],
    vocalRoles: []
  },
  {
    uid: 'u3',
    email: 'claire@example.com',
    displayName: 'Claire',
    currentGroupId: 'lib1',
    role: 'viewer',
    instruments: [],
    vocalRoles: []
  }
];

const usersByUid = new Map(users.map(u => [u.uid, u]));

const teams: PlanningTeam[] = [
  {
    id: 'team_b',
    groupId: 'lib1',
    name: 'Jeunes',
    color: 'emerald',
    members: [
      { uid: 'u1', displayName: 'Alice', pole: 'chant', roleLabel: 'Lead' },
      { uid: 'u3', displayName: 'Claire', pole: 'regie', roleLabel: 'Sonorisation (Façade)' }
    ]
  },
  {
    id: 'team_a',
    groupId: 'lib1',
    name: 'Équipe A',
    color: 'blue',
    members: [
      { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
      { uid: 'u1', displayName: 'Alice', pole: 'chant', roleLabel: 'Lead' },
      { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Batterie' },
      { uid: 'unknown_uid', displayName: 'Externe', pole: 'musique', roleLabel: 'Basse' }
    ]
  }
];

// 1. Color normalization falls back safely
assert.equal(normalizeMemberGroupColor('purple'), 'purple');
assert.equal(normalizeMemberGroupColor('invalid-color'), 'blue');

// 2. Cumulative multi-team index deduplicates per team and sorts alphabetically by team name
const byUid = buildPlanningTeamsByUid(teams);
assert.deepEqual(
  (byUid.get('u1') || []).map(t => t.name),
  ['Équipe A', 'Jeunes']
);
assert.deepEqual(
  (byUid.get('u2') || []).map(t => t.name),
  ['Équipe A']
);
assert.equal(byUid.get('missing'), undefined);

// 3. Active member counting deduplicates multi-role members and ignores unknown UIDs
const activeSet = new Set(users.map(u => u.uid));
assert.equal(countActiveMembersInTeam(teams[1], activeSet), 2);

// 4. Preserves existing roles while inferring primary role for newly added members
const rebuiltMembers = buildPlanningTeamMembersFromUids({
  selectedUids: ['u1', 'u3'],
  existingMembers: teams[1].members,
  usersByUid,
  currentGroup: group
});
assert.equal(rebuiltMembers.length, 3); // u1 has 2 preserved roles + u3 inferred regie
assert.equal(rebuiltMembers.find(m => m.uid === 'u3')?.pole, 'regie');

// 5. Membership updates diff accurately for profile modal assignment
const updates = computePlanningTeamMembershipUpdates({
  planningTeams: teams,
  member: users[1], // Bob
  targetTeamIds: ['team_b'],
  currentGroup: group
});
assert.equal(updates.length, 2);
assert.equal(updates.find(u => u.teamId === 'team_b')?.members.some(m => m.uid === 'u2' && m.roleLabel === 'Batterie'), true);
assert.equal(updates.find(u => u.teamId === 'team_a')?.members.some(m => m.uid === 'u2'), false);

// 6. Legacy MemberGroup -> PlanningTeam migration creates missing teams & merges homonyms
const legacyGroups: MemberGroup[] = [
  { id: 'mg1', groupId: 'lib1', name: 'Équipe A', color: 'blue', memberIds: ['u1', 'u3'] },
  { id: 'mg2', groupId: 'lib1', name: 'Soirée Louange', description: 'Mardi soir', color: 'purple', memberIds: ['u2', 'u3'] }
];
const migration = computeLegacyGroupToTeamMigrations({
  memberGroups: legacyGroups,
  planningTeams: teams,
  allUsers: users,
  currentGroup: group
});
assert.deepEqual(migration.migratedGroupIds, ['mg1', 'mg2']);
assert.equal(migration.teamsToUpdate.length, 1);
assert.equal(migration.teamsToUpdate[0].teamId, 'team_a');
assert.equal(migration.teamsToUpdate[0].members.some(m => m.uid === 'u3'), true);
assert.equal(migration.teamsToCreate.length, 1);
assert.equal(migration.teamsToCreate[0].id, 'team_mg_mg2');
assert.equal(migration.teamsToCreate[0].color, 'purple');
assert.equal(migration.teamsToCreate[0].members.length, 2);

// 7. Multiselect OR-filter helpers
assert.deepEqual(toggleMultiFilterValue(['a', 'b'], 'c'), ['a', 'b', 'c']);
assert.deepEqual(toggleMultiFilterValue(['a', 'b'], 'a'), ['b']);
assert.deepEqual(
  toggleMultiFilterValue(['Piano'], 'piano', (x, y) => x.toLowerCase() === y.toLowerCase()),
  []
);
assert.equal(matchesAnySkillFilter(['Guitare'], []), true);
assert.equal(matchesAnySkillFilter(['Guitare'], ['Piano', 'guitare']), true);
assert.equal(matchesAnySkillFilter(['Batterie'], ['Piano', 'Guitare']), false);
assert.equal(matchesAnyTeamFilter(['t1'], ['t2', 't1']), true);
assert.equal(matchesAnyTeamFilter(['t3'], ['t2', 't1']), false);
assert.equal(matchesAnyAccessFilter(['membre'], ['admin', 'membre']), true);
assert.equal(matchesAnyAccessFilter(['regie'], ['admin', 'membre']), false);

// 8. Automatic multi-pole assignment helpers
assert.deepEqual(
  inferMemberRolesByPole({
    instruments: ['Guitare', 'Piano', 'guitare'],
    vocalRoles: ['Chœur'],
    voiceType: 'Ténor',
    regieRoles: ['Projection']
  }),
  [
    { pole: 'musique', roleLabel: 'Guitare, Piano' },
    { pole: 'chant', roleLabel: 'Chœur, Ténor' },
    { pole: 'regie', roleLabel: 'Projection' }
  ]
);
assert.deepEqual(
  inferMemberRolesByPole({ accesses: ['regie'], currentGroup: group }),
  [{ pole: 'regie', roleLabel: 'Projection' }]
);
assert.deepEqual(
  inferMemberRolesByPole({}),
  [{ pole: 'musique', roleLabel: 'Membre' }]
);
const longRoles = inferMemberRolesByPole({
  instruments: [
    'Guitare acoustique',
    'Guitare électrique',
    'Piano numérique',
    'Synthétiseur analogique',
    'Basse électrique'
  ]
});
assert.equal(longRoles.length, 1);
assert.equal(longRoles[0].pole, 'musique');
assert.equal(longRoles[0].roleLabel.length <= 80, true);

const replacedEntries = replaceMemberTeamEntriesByPoles({
  existingMembers: [
    { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Batterie' }
  ],
  uid: 'u1',
  displayName: 'Alice',
  rolesByPole: [
    { pole: 'musique', roleLabel: 'Guitare, Piano' },
    { pole: 'chant', roleLabel: 'Lead' }
  ]
});
assert.equal(replacedEntries.length, 3);
assert.deepEqual(replacedEntries[0], { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Batterie' });
assert.equal(
  sameMemberPoleEntries(replacedEntries, 'u1', 'Alice', [
    { pole: 'musique', roleLabel: 'Guitare, Piano' },
    { pole: 'chant', roleLabel: 'Lead' }
  ]),
  true
);
assert.equal(
  sameMemberPoleEntries(replacedEntries, 'u1', 'Alice', [{ pole: 'musique', roleLabel: 'Piano' }]),
  false
);

console.log('memberGroupsUtils tests passed');
