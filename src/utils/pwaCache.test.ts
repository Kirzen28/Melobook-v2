import assert from 'node:assert/strict';
import {
  formatBuildInfo,
  canAutoReloadForBuild,
  markAutoReloadForBuild,
  detectPWAEnvironment,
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
(globalThis as unknown as { window: unknown }).window = {
  sessionStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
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

console.log('pwaCache.test.ts: all assertions passed');
