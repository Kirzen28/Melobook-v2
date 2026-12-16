import assert from 'node:assert/strict';
import { createWakeLockController, WakeLockSentinelLike } from './useWakeLock';

async function runTests() {
  // 1. Unsupported environment stays inactive without throwing
  let lastStatus = { isSupported: true, isActive: true };
  const unsupported = createWakeLockController(undefined, undefined, (s) => {
    lastStatus = s;
  });
  unsupported.setEnabled(true);
  assert.equal(unsupported.isSupported, false);
  assert.equal(lastStatus.isSupported, false);
  assert.equal(lastStatus.isActive, false);
  unsupported.destroy();

  // 2. Supported environment acquires, releases on visibility/toggle, and reacquires
  let requestCount = 0;
  let releaseCount = 0;
  let visibilityState: DocumentVisibilityState = 'visible';
  const listeners = new Map<string, Set<() => void>>();

  const mockDoc = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
  } as unknown as Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

  const sentinels: { s: WakeLockSentinelLike; triggerRelease: () => void }[] = [];
  const mockNav = {
    wakeLock: {
      request: async () => {
        requestCount += 1;
        const releaseListeners = new Set<() => void>();
        let released = false;
        const sentinel: WakeLockSentinelLike = {
          get released() {
            return released;
          },
          release: async () => {
            if (!released) {
              released = true;
              releaseCount += 1;
            }
          },
          addEventListener: (_t, fn) => releaseListeners.add(fn),
          removeEventListener: (_t, fn) => releaseListeners.delete(fn),
        };
        sentinels.push({
          s: sentinel,
          triggerRelease: () => {
            released = true;
            releaseListeners.forEach((fn) => fn());
          },
        });
        return sentinel;
      },
    },
  };

  let state = { isSupported: false, isActive: false };
  const ctrl = createWakeLockController(mockNav, mockDoc, (next) => {
    state = next;
  });

  ctrl.setEnabled(true);
  await Promise.resolve();
  assert.equal(requestCount, 1);
  assert.equal(state.isSupported, true);
  assert.equal(state.isActive, true);

  // OS releases lock when tab goes hidden, then tab becomes visible again
  visibilityState = 'hidden';
  sentinels[0].triggerRelease();
  assert.equal(state.isActive, false);

  visibilityState = 'visible';
  listeners.get('visibilitychange')?.forEach((fn) => fn());
  await Promise.resolve();
  assert.equal(requestCount, 2);
  assert.equal(state.isActive, true);

  // Disable releases active sentinel
  ctrl.setEnabled(false);
  await Promise.resolve();
  assert.equal(releaseCount, 1);
  assert.equal(state.isActive, false);

  ctrl.destroy();
  console.log('useWakeLock.test.ts: all assertions passed');
}

void runTests();
