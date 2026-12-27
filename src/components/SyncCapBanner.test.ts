import assert from 'node:assert/strict';
import { getReachedSyncCaps } from './SyncCapBanner';
import { SYNC_SOFT_CAPS } from '../context/appContextShared';

assert.deepEqual(
  getReachedSyncCaps({ songs: 10, setlists: 5, members: 8, customPads: 2 }),
  []
);

assert.deepEqual(
  getReachedSyncCaps({
    songs: SYNC_SOFT_CAPS.songs,
    setlists: 12,
    members: SYNC_SOFT_CAPS.members,
    customPads: SYNC_SOFT_CAPS.customPads - 1,
  }),
  [`chants (${SYNC_SOFT_CAPS.songs})`, `membres (${SYNC_SOFT_CAPS.members})`]
);

console.log('SyncCapBanner.test.ts: all assertions passed');
