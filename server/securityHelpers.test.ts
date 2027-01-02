import assert from 'node:assert/strict';
import {
  BoundedTtlCache,
  generateMediaId,
  isValidGroupId,
  isValidMediaId,
  PresentationStateStore,
  sanitizeLyricBlocks,
  SlidingWindowRateLimiter,
  validateBibleChapterParams,
} from './securityHelpers';

// 1. SlidingWindowRateLimiter
{
  let fakeNow = 10_000;
  const limiter = new SlidingWindowRateLimiter({
    maxRequests: 2,
    windowMs: 5_000,
    maxKeys: 2,
    now: () => fakeNow,
  });

  assert.equal(limiter.check('uid:a').allowed, true);
  assert.equal(limiter.check('uid:a').allowed, true);

  const blocked = limiter.check('uid:a');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 1);

  // Separate user bucket is unaffected
  assert.equal(limiter.check('uid:b').allowed, true);

  // After window expires, requests are allowed again
  fakeNow += 5_001;
  assert.equal(limiter.check('uid:a').allowed, true);

  // Evicts oldest key when exceeding maxKeys
  assert.equal(limiter.check('uid:c').allowed, true);
}

// 2. PresentationStateStore isolation, sessionKey, monotonic seq, eviction, TTL, bounds
{
  let fakeNow = 100_000;
  const store = new PresentationStateStore({
    maxGroups: 2,
    ttlMs: 10_000,
    maxSerializedBytes: 256,
    now: () => fakeNow,
  });

  const a = store.set('group_alpha', { songTitle: 'Chant A', slideIndex: 1 }, 'key_alpha_1234567890');
  const b = store.set('group_beta', { songTitle: 'Chant B', slideIndex: 2 });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);

  // Two teams never overwrite each other; group_alpha rejects wrong/missing sessionKey
  const alphaDenied = store.get('group_alpha', 'wrong_key_1234567890');
  assert.equal(alphaDenied.ok, false);
  const alphaAllowed = store.get('group_alpha', 'key_alpha_1234567890');
  assert.equal(alphaAllowed.ok, true);
  if (alphaAllowed.ok) {
    assert.equal(alphaAllowed.state?.songTitle, 'Chant A');
    assert.equal(alphaAllowed.state?.seq, 1);
  }
  assert.equal(store.set('group_alpha', { songTitle: 'Hijack' }, 'wrong_key_1234567890').ok, false);

  // Monotonic seq increments even if incoming seq is omitted
  const a2 = store.set('group_alpha', { songTitle: 'Chant A2', slideIndex: 2 }, 'key_alpha_1234567890');
  assert.equal(a2.ok, true);
  if (a2.ok) assert.equal(a2.state.seq, 2);

  // Rotation revokes old key and binds new key
  const rot = store.set(
    'group_alpha',
    { songTitle: 'Chant A2', slideIndex: 2 },
    'key_alpha_1234567890',
    'key_alpha_ROTATED_999'
  );
  assert.equal(rot.ok, true);
  assert.equal(store.get('group_alpha', 'key_alpha_1234567890').ok, false);
  const rotatedRead = store.get('group_alpha', 'key_alpha_ROTATED_999');
  assert.equal(rotatedRead.ok, true);
  // Restore active key assertion expectation below by rotating back
  assert.equal(
    store.set('group_alpha', { songTitle: 'Chant A2' }, 'key_alpha_ROTATED_999', 'key_alpha_1234567890').ok,
    true
  );

  const betaGet = store.get('group_beta');
  assert.equal(betaGet.ok, true);
  if (betaGet.ok) assert.equal(betaGet.state?.songTitle, 'Chant B');

  // Invalid groupId rejected
  assert.equal(isValidGroupId('../etc/passwd'), false);
  assert.equal(store.set('../etc/passwd', { songTitle: 'x' }).ok, false);
  const invalidGet = store.get('../etc/passwd');
  assert.equal(invalidGet.ok, true);
  if (invalidGet.ok) assert.equal(invalidGet.state, null);

  // Oversize payload rejected
  const huge = store.set('group_alpha', { songTitle: 'x'.repeat(500) }, 'key_alpha_1234567890');
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.reason, 'payload_too_large');

  // Max groups eviction drops oldest ('group_beta' since 'group_alpha' was updated last)
  const c = store.set('group_gamma', { songTitle: 'Chant C' });
  assert.equal(c.ok, true);
  const betaEvicted = store.get('group_beta');
  assert.equal(betaEvicted.ok, true);
  if (betaEvicted.ok) assert.equal(betaEvicted.state, null);
  const alphaStill = store.get('group_alpha', 'key_alpha_1234567890');
  assert.equal(alphaStill.ok, true);
  if (alphaStill.ok) assert.equal(alphaStill.state?.songTitle, 'Chant A2');

  // TTL expiration
  fakeNow += 11_000;
  const gammaExpired = store.get('group_gamma');
  assert.equal(gammaExpired.ok, true);
  if (gammaExpired.ok) assert.equal(gammaExpired.state, null);
  assert.equal(store.size(), 0);
}

// 2b. BoundedTtlCache LRU eviction & TTL expiry
{
  let fakeNow = 50_000;
  const cache = new BoundedTtlCache<string, number>({ maxEntries: 2, ttlMs: 5_000, now: () => fakeNow });
  cache.set('k1', 1);
  cache.set('k2', 2);
  // Touch k1 so k2 is oldest
  assert.equal(cache.get('k1'), 1);
  cache.set('k3', 3);
  assert.equal(cache.get('k2'), undefined);
  assert.equal(cache.get('k1'), 1);
  assert.equal(cache.get('k3'), 3);
  fakeNow += 5_001;
  assert.equal(cache.get('k1'), undefined);
  assert.equal(cache.size, 0);
}

// 3. Media IDs are unguessable and strictly validated
{
  const localId = generateMediaId();
  assert.equal(isValidMediaId(localId), true);
  assert.notEqual(localId, generateMediaId());

  const driveId = generateMediaId('1AbCdEfGhIjKlMn');
  assert.equal(isValidMediaId(driveId), true);
  assert.equal(isValidMediaId('bad/../id'), false);
  assert.equal(isValidMediaId('12345-short'), false);
}

// 4. sanitizeLyricBlocks enforces block/line/char caps
{
  const ok = sanitizeLyricBlocks([{ sectionTitle: 'Refrain', lines: ['Louons', 'Dieu'] }]);
  assert.equal(ok.ok, true);

  assert.equal(sanitizeLyricBlocks([]).ok, false);
  assert.equal(
    sanitizeLyricBlocks(
      Array.from({ length: 41 }, () => ({ sectionTitle: 'V', lines: ['a'] }))
    ).ok,
    false
  );
  const clamped = sanitizeLyricBlocks([{ sectionTitle: 'V', lines: ['a'.repeat(600)] }]);
  assert.equal(clamped.ok, true);
  if (clamped.ok) {
    assert.equal(clamped.blocks[0].lines[0].length, 500);
  }
  const tooLong = sanitizeLyricBlocks(
    Array.from({ length: 35 }, () => ({ sectionTitle: 'V', lines: ['a'.repeat(500)] }))
  );
  assert.equal(tooLong.ok, false);
}

// 5. validateBibleChapterParams allowlist and integer bounds
{
  assert.deepEqual(validateBibleChapterParams('LSG', '19', '23'), {
    ok: true,
    translation: 'FRLSG',
    bookId: 19,
    chapter: 23,
  });
  assert.deepEqual(validateBibleChapterParams(undefined, 1, 1), {
    ok: true,
    translation: 'FRLSG',
    bookId: 1,
    chapter: 1,
  });
  assert.equal(validateBibleChapterParams('../evil', 1, 1).ok, false);
  assert.equal(validateBibleChapterParams('FRLSG', 0, 1).ok, false);
  assert.equal(validateBibleChapterParams('FRLSG', 67, 1).ok, false);
  assert.equal(validateBibleChapterParams('FRLSG', 1.5, 1).ok, false);
  assert.equal(validateBibleChapterParams('FRLSG', 1, 0).ok, false);
  assert.equal(validateBibleChapterParams('FRLSG', 1, 151).ok, false);
}

console.log('securityHelpers.test.ts: all assertions passed');
