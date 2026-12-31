import assert from 'node:assert/strict';
import {
  findPersonalMusicalSpaces,
  getDefaultSelectedSpaceIds,
  isLegacyPersonalDescription,
  isPersonalMusicalSpace,
  isPersonalSpaceEmpty,
  orderDeletionIds,
  PersonalSpaceAuditItem
} from './personalSpaceCleanup.ts';
import type { Group } from '../types';

const mkGroup = (id: string, name: string, description?: string): Group => ({
  id,
  name,
  description,
  ownerId: 'u1',
  members: ['u1'],
  inviteCode: 'ABC123'
});

// Detection matches normalized name only
assert.equal(isPersonalMusicalSpace(mkGroup('1', 'Mon espace musical')), true);
assert.equal(isPersonalMusicalSpace(mkGroup('2', '  mon   ESPACE musical ')), true);
assert.equal(isPersonalMusicalSpace(mkGroup('3', 'Équipe Louange Paris')), false);
assert.equal(isPersonalMusicalSpace(mkGroup('4', 'Mon espace musical Église')), false);

assert.equal(isLegacyPersonalDescription('Espace personnel'), true);
assert.equal(isLegacyPersonalDescription('Groupe du dimanche'), false);

const found = findPersonalMusicalSpaces([
  mkGroup('a', 'Mon espace musical', 'Espace personnel'),
  mkGroup('b', 'Worship Team'),
  mkGroup('c', 'mon espace musical')
]);
assert.deepEqual(found.map(g => g.id), ['a', 'c']);

// Empty classification is conservative
const emptyCounts = {
  songCount: 0,
  setlistCount: 0,
  historyCount: 0,
  planningCount: 0,
  otherDataCount: 0,
  memberCount: 1
};
assert.equal(isPersonalSpaceEmpty(emptyCounts), true);
assert.equal(isPersonalSpaceEmpty({ ...emptyCounts, songCount: 1 }), false);
assert.equal(isPersonalSpaceEmpty({ ...emptyCounts, memberCount: 2 }), false);
assert.equal(isPersonalSpaceEmpty({ ...emptyCounts, planningCount: 1 }), false);
assert.equal(isPersonalSpaceEmpty({ ...emptyCounts, scanError: 'permission-denied' }), false);

// Default selection picks only empty spaces
const items: PersonalSpaceAuditItem[] = [
  { group: mkGroup('empty1', 'Mon espace musical'), counts: emptyCounts, isEmpty: true },
  { group: mkGroup('full1', 'Mon espace musical'), counts: { ...emptyCounts, songCount: 3 }, isEmpty: false }
];
assert.deepEqual(getDefaultSelectedSpaceIds(items), ['empty1']);

// Active group deleted last
assert.deepEqual(orderDeletionIds(['active', 'other1', 'other2'], 'active'), ['other1', 'other2', 'active']);
assert.deepEqual(orderDeletionIds(['other1', 'other2'], 'active'), ['other1', 'other2']);

console.log('personalSpaceCleanup.test.ts passed');
