import assert from 'node:assert/strict';
import type { Group, UserProfile } from '../types';
import {
  resolveGroupsAfterFetch,
  saveCachedSessionGroups,
  loadCachedSessionGroups,
  clearCachedSessionGroups,
  saveLastSignedInEmail,
  getLastSignedInEmail,
} from './authPersistence';

// Minimal localStorage mock for Node check
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  },
};

const groupA: Group = {
  id: 'grp_a',
  name: 'Groupe A',
  ownerId: 'u1',
  members: ['u1'],
  inviteCode: 'AAA111',
};

const userA: UserProfile = {
  uid: 'u1',
  email: 'a@melobook.app',
  displayName: 'Alice',
  currentGroupId: 'grp_a',
  role: 'admin',
};

// 1. Remote groups win even if cache exists
const resRemote = resolveGroupsAfterFetch({
  uid: 'u1',
  userGroups: [groupA],
  fetchFailed: false,
  allQueriesFailed: false,
  fromCacheOnly: false,
  cachedSnapshot: { uid: 'u1', currentGroupId: 'grp_a', groups: [groupA], updatedAt: 1 },
  cachedUser: userA,
});
assert.equal(resRemote.source, 'remote');
assert.equal(resRemote.groups.length, 1);

// 2. Network error falls back to same-uid cached groups (never sends user to onboarding)
const resCacheOnError = resolveGroupsAfterFetch({
  uid: 'u1',
  userGroups: [],
  fetchFailed: true,
  allQueriesFailed: true,
  fromCacheOnly: false,
  cachedSnapshot: { uid: 'u1', currentGroupId: 'grp_a', groups: [groupA], updatedAt: 1 },
  cachedUser: userA,
});
assert.equal(resCacheOnError.source, 'cache');
assert.equal(resCacheOnError.groups[0].id, 'grp_a');
if (resCacheOnError.source === 'cache') {
  assert.equal(resCacheOnError.preferredGroupId, 'grp_a');
  assert.equal(resCacheOnError.cachedUser?.uid, 'u1');
}

// 3. Offline empty cache (Firestore fromCache: true, 0 docs) restores last known groups
const resFromCacheEmpty = resolveGroupsAfterFetch({
  uid: 'u1',
  userGroups: [],
  fetchFailed: false,
  allQueriesFailed: false,
  fromCacheOnly: true,
  cachedSnapshot: { uid: 'u1', currentGroupId: 'grp_a', groups: [groupA], updatedAt: 1 },
  cachedUser: userA,
});
assert.equal(resFromCacheEmpty.source, 'cache');

// 4. Cross-user isolation: u2 never reuses u1's cached groups
const resCrossUser = resolveGroupsAfterFetch({
  uid: 'u2',
  userGroups: [],
  fetchFailed: true,
  allQueriesFailed: true,
  fromCacheOnly: false,
  cachedSnapshot: { uid: 'u1', currentGroupId: 'grp_a', groups: [groupA], updatedAt: 1 },
  cachedUser: userA,
});
assert.equal(resCrossUser.source, 'offline-empty');

// 5. Server confirmed cleanly with 0 groups triggers real onboarding
const resConfirmedEmpty = resolveGroupsAfterFetch({
  uid: 'u1',
  userGroups: [],
  fetchFailed: false,
  allQueriesFailed: false,
  fromCacheOnly: false,
  cachedSnapshot: { uid: 'u1', currentGroupId: 'grp_a', groups: [groupA], updatedAt: 1 },
  cachedUser: userA,
});
assert.equal(resConfirmedEmpty.source, 'empty');

// 6. Storage helpers roundtrip & scoping
saveCachedSessionGroups('u1', [groupA], 'grp_a');
assert.equal(loadCachedSessionGroups('u1')?.groups[0].id, 'grp_a');
assert.equal(loadCachedSessionGroups('u2'), null);
clearCachedSessionGroups();
assert.equal(loadCachedSessionGroups('u1'), null);

saveLastSignedInEmail('  User@Example.COM ');
assert.equal(getLastSignedInEmail(), 'user@example.com');

console.log('authPersistence.test.ts: all assertions passed');
