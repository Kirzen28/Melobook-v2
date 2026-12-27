import assert from 'node:assert/strict';
import {
  safeStorageGet,
  safeStorageGetJson,
  safeStorageRemove,
  safeStorageSet,
  safeStorageSetJson,
} from './safeStorage';

function run() {
  const backing = new Map<string, string>();
  let failWrites = false;
  let failReads = false;

  const mockWindow = {
    localStorage: {
      getItem(k: string) {
        if (failReads) throw new Error('SecurityError');
        return backing.has(k) ? backing.get(k)! : null;
      },
      setItem(k: string, v: string) {
        if (failWrites) throw new Error('QuotaExceededError');
        backing.set(k, v);
      },
      removeItem(k: string) {
        if (failWrites) throw new Error('SecurityError');
        backing.delete(k);
      },
    },
  };

  (globalThis as any).window = mockWindow;

  assert.equal(safeStorageSet('k1', 'v1'), true);
  assert.equal(safeStorageGet('k1'), 'v1');
  assert.equal(safeStorageSetJson('obj', { a: 1 }), true);
  assert.deepEqual(safeStorageGetJson('obj', { a: 0 }), { a: 1 });

  backing.set('broken', '{not-json');
  assert.deepEqual(safeStorageGetJson('broken', { ok: true }), { ok: true });

  failWrites = true;
  assert.equal(safeStorageSet('k2', 'v2'), false);
  assert.equal(safeStorageSetJson('k3', { x: 1 }), false);
  safeStorageRemove('k1'); // must not throw

  failReads = true;
  assert.equal(safeStorageGet('k1'), null);
  assert.deepEqual(safeStorageGetJson('obj', { fallback: true }), { fallback: true });

  failWrites = false;
  failReads = false;
  safeStorageRemove('k1');
  assert.equal(safeStorageGet('k1'), null);

  delete (globalThis as any).window;
  assert.equal(safeStorageSet('ssr', '1'), false);
  assert.equal(safeStorageGet('ssr'), null);

  console.log('safeStorage.test.ts: all assertions passed');
}

run();
