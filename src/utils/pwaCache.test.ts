import assert from 'node:assert/strict';
import {
  formatBuildInfo,
  canAutoReloadForBuild,
  markAutoReloadForBuild,
  detectPWAEnvironment,
  getOfflineCachePaths,
  getCachedSong,
  getCachedSetlist,
} from './pwaCache';

// 1. Valid build ID formatting
const parsed = formatBuildInfo('20261201123045-ab12');
assert.equal(parsed.buildId, '20261201123045-ab12');
assert.equal(parsed.shortId, 'ab12');
assert.ok(parsed.displayLabel.includes('#ab12'));

// 2. Fallback dev build ID formatting
const devInfo = formatBuildInfo('dev');
assert.equal(devInfo.shortId, 'dev');
assert.equal(devInfo.displayLabel, 'Aperçu local');

// 3. Auto-reload loop guard with mocked window.sessionStorage
const store = new Map<string, string>();
const cacheEntries = new Map<string, unknown>();
(globalThis as unknown as { window: unknown }).window = {
  sessionStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  },
  caches: {
    open: async () => ({
      match: async (url: string) =>
        cacheEntries.has(url) ? { json: async () => cacheEntries.get(url) } : undefined,
    }),
  },
  navigator: {
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)',
    maxTouchPoints: 5,
    standalone: false,
  },
  matchMedia: () => ({ matches: false }),
};

assert.equal(canAutoReloadForBuild('20261201123045-ab12'), true);
markAutoReloadForBuild('20261201123045-ab12');
assert.equal(canAutoReloadForBuild('20261201123045-ab12'), false);
assert.equal(canAutoReloadForBuild('20261201123500-cd34'), true);

// 4. PWA environment detection (iOS Safari non-standalone vs standalone)
const iosEnv = detectPWAEnvironment();
assert.equal(iosEnv.isIOS, true);
assert.equal(iosEnv.isInstalled, false);

(globalThis as unknown as { window: { navigator: { standalone: boolean } } }).window.navigator.standalone = true;
assert.equal(detectPWAEnvironment().isInstalled, true);

// 5. Group-namespaced offline CacheStorage paths
const gA = getOfflineCachePaths('grp_alpha');
assert.equal(gA.songsList, '/offline-data/groups/grp_alpha/songs');
assert.equal(gA.setlistsList, '/offline-data/groups/grp_alpha/setlists');
assert.equal(gA.songItem('s1'), '/offline-data/groups/grp_alpha/songs/s1');
assert.equal(getOfflineCachePaths('grp_beta').songsList, '/offline-data/groups/grp_beta/songs');
assert.equal(getOfflineCachePaths('../bad').songsList, '/offline-data/songs');
assert.equal(getOfflineCachePaths(undefined).setlistsList, '/offline-data/setlists');

// 6. Group-scoped single item lookup + cross-group isolation
(async () => {
  cacheEntries.set('/offline-data/groups/grp_alpha/songs/s1', { id: 's1', groupId: 'grp_alpha', title: 'Alpha' });
  cacheEntries.set('/offline-data/groups/grp_beta/songs/s1', { id: 's1', groupId: 'grp_beta', title: 'Beta' });
  cacheEntries.set('/offline-data/songs/legacy1', { id: 'legacy1', groupId: 'grp_alpha', title: 'Legacy Alpha' });
  cacheEntries.set('/offline-data/groups/grp_alpha/setlists/st1', { id: 'st1', groupId: 'grp_alpha', name: 'Dimanche' });

  assert.equal((await getCachedSong('s1', 'grp_alpha'))?.title, 'Alpha');
  assert.equal((await getCachedSong('s1', 'grp_beta'))?.title, 'Beta');
  assert.equal((await getCachedSong('legacy1', 'grp_alpha'))?.title, 'Legacy Alpha');
  assert.equal(await getCachedSong('legacy1', 'grp_beta'), null);
  assert.equal((await getCachedSetlist('st1', 'grp_alpha'))?.name, 'Dimanche');
  assert.equal(await getCachedSetlist('st1', 'grp_beta'), null);

  console.log('pwaCache.test.ts: all assertions passed');
})();
