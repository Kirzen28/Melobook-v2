import assert from 'node:assert/strict';
import { PresentationMediaCache } from './mediaStore';

let fakeNow = 1_000_000;
const cache = new PresentationMediaCache({
  maxItems: 3,
  maxTotalBytes: 100,
  ttlMs: 5_000,
  now: () => fakeNow,
});

// 1. Basic insert & read refreshes LRU
cache.set('a', Buffer.alloc(40), 'image/png');
cache.set('b', Buffer.alloc(40), 'image/png');
assert.equal(cache.bytesUsed, 80);

fakeNow += 1000;
assert.ok(cache.get('a')); // 'a' becomes MRU, 'b' is LRU

// 2. Byte-budget eviction evicts 'b' (LRU) when adding 40 bytes (80+40 > 100)
cache.set('c', Buffer.alloc(40), 'video/mp4');
assert.equal(cache.get('b'), undefined);
assert.ok(cache.get('a'));
assert.ok(cache.get('c'));
assert.equal(cache.bytesUsed, 80);

// 3. TTL expiration removes stale entries
fakeNow += 6_000;
assert.equal(cache.get('a'), undefined);
assert.equal(cache.size, 1); // 'c' still not accessed, purged on next set or get
assert.equal(cache.get('c'), undefined);
assert.equal(cache.bytesUsed, 0);

console.log('mediaStore.test.ts: all assertions passed');
