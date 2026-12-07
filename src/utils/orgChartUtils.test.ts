import assert from 'node:assert/strict';
import {
  buildAccessOrgTiers,
  buildTeamOrgData,
  resolveHighestAccessTier,
  updateMemberTeamRoleEntry,
  upsertMembersInTeamPole
} from './orgChartUtils';
import { buildPlanningTeamsByUid } from './memberGroupsUtils';
import type { Group, PlanningTeam, UserProfile } from '../types';

const group: Group = {
  id: 'lib1',
  name: 'Louange Centre',
  ownerId: 'u1',
  members: ['u1', 'u2', 'u3', 'u4'],
  memberAccesses: {
    u1: ['admin', 'setlists', 'chants', 'pupitre', 'regie'],
    u2: ['setlists', 'pupitre'],
    u3: ['pupitre'],
    u4: ['regie']
  },
  inviteCode: 'LOU001'
};

const users: UserProfile[] = [
  {
    uid: 'u1',
    email: 'alice@example.com',
    displayName: 'Alice MARTIN',
    firstName: 'Alice',
    lastName: 'Martin',
    currentGroupId: 'lib1',
    role: 'admin',
    instruments: ['Piano / Clavier'],
    vocalRoles: ['Direction / Lead']
  },
  {
    uid: 'u2',
    email: 'bob@example.com',
    displayName: 'Bob DUPONT',
    firstName: 'Bob',
    lastName: 'Dupont',
    currentGroupId: 'lib1',
    role: 'leader',
    instruments: ['Guitare acoustique'],
    vocalRoles: []
  },
  {
    uid: 'u3',
    email: 'claire@example.com',
    displayName: 'Claire BERNARD',
    firstName: 'Claire',
    lastName: 'Bernard',
    currentGroupId: 'lib1',
    role: 'member',
    instruments: [],
    vocalRoles: ['Chœur']
  },
  {
    uid: 'u4',
    email: 'david@example.com',
    displayName: 'David PETIT',
    firstName: 'David',
    lastName: 'Petit',
    currentGroupId: 'lib1',
    role: 'viewer',
    instruments: [],
    vocalRoles: []
  }
];

const usersByUid = new Map(users.map(u => [u.uid, u]));

const teams: PlanningTeam[] = [
  {
    id: 't1',
    groupId: 'lib1',
    name: 'Équipe A',
    color: 'blue',
    members: [
      { uid: 'u1', displayName: 'Alice Martin', pole: 'musique', roleLabel: 'Piano / Clavier' },
      { uid: 'u3', displayName: 'Claire Bernard', pole: 'chant', roleLabel: 'Chœur' }
    ]
  }
];

// 1. buildTeamOrgData groups poles and detects unassigned members
const orgData = buildTeamOrgData({
  allUsers: users,
  planningTeams: teams,
  currentGroup: group
});

assert.equal(orgData.totalMembers, 4);
assert.equal(orgData.totalTeams, 1);
assert.equal(orgData.totalUnassigned, 2);
assert.equal(orgData.teamNodes[0].poles.musique.length, 1);
assert.equal(orgData.teamNodes[0].poles.chant.length, 1);
assert.equal(orgData.teamNodes[0].poles.regie.length, 0);
assert.deepEqual(
  orgData.unassignedMembers.map(u => u.member.uid),
  ['u2', 'u4']
);

// 2. Search filtering across team poles and unassigned
const filteredOrg = buildTeamOrgData({
  allUsers: users,
  planningTeams: teams,
  currentGroup: group,
  searchQuery: 'claire'
});
assert.equal(filteredOrg.teamNodes.length, 1);
assert.equal(filteredOrg.teamNodes[0].poles.chant.length, 1);
assert.equal(filteredOrg.teamNodes[0].poles.musique.length, 0);
assert.equal(filteredOrg.unassignedMembers.length, 0);

// 3. buildAccessOrgTiers places each member at highest tier
const teamsByUid = buildPlanningTeamsByUid(teams);
const tiers = buildAccessOrgTiers({
  allUsers: users,
  planningTeamsByUid: teamsByUid,
  currentGroup: group
});
assert.equal(resolveHighestAccessTier(['pupitre', 'setlists'], false), 'setlists');
assert.deepEqual(
  tiers.find(t => t.key === 'admin')?.members.map(m => m.member.uid),
  ['u1']
);
assert.deepEqual(
  tiers.find(t => t.key === 'setlists')?.members.map(m => m.member.uid),
  ['u2']
);
assert.deepEqual(
  tiers.find(t => t.key === 'pupitre')?.members.map(m => m.member.uid),
  ['u3']
);
assert.deepEqual(
  tiers.find(t => t.key === 'regie')?.members.map(m => m.member.uid),
  ['u4']
);

// 4. upsertMembersInTeamPole adds without duplicating (uid, pole)
const afterUpsert = upsertMembersInTeamPole({
  existingMembers: teams[0].members,
  targetUids: ['u1', 'u4'],
  pole: 'regie',
  roleLabel: 'Sonorisation (Façade)',
  usersByUid,
  currentGroup: group
});
assert.equal(afterUpsert.length, 4);
assert.equal(afterUpsert.filter(m => m.uid === 'u4' && m.pole === 'regie').length, 1);

// Updating existing (u4, regie) updates roleLabel without adding a duplicate
const afterRepeatUpsert = upsertMembersInTeamPole({
  existingMembers: afterUpsert,
  targetUids: ['u4'],
  pole: 'regie',
  roleLabel: 'Projection / Paroles',
  usersByUid,
  currentGroup: group
});
assert.equal(afterRepeatUpsert.length, 4);
assert.equal(
  afterRepeatUpsert.find(m => m.uid === 'u4' && m.pole === 'regie')?.roleLabel,
  'Projection / Paroles'
);

// 5. updateMemberTeamRoleEntry updates pole and role cleanly
const updatedRoleList = updateMemberTeamRoleEntry({
  existingMembers: teams[0].members,
  uid: 'u3',
  displayName: 'Claire Bernard',
  nextPole: 'musique',
  nextRoleLabel: 'Violon'
});
assert.equal(updatedRoleList.find(m => m.uid === 'u3')?.pole, 'musique');
assert.equal(updatedRoleList.find(m => m.uid === 'u3')?.roleLabel, 'Violon');

console.log('orgChartUtils tests passed');
