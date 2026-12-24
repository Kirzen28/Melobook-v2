import assert from 'node:assert/strict';
import {
  generateMediaId,
  isValidGroupId,
  isValidMediaId,
  PresentationStateStore,
  sanitizeLyricBlocks,
  SlidingWindowRateLimiter,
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

// 2. PresentationStateStore isolation, eviction, TTL, bounds
{
  let fakeNow = 100_000;
  const store = new PresentationStateStore({
    maxGroups: 2,
    ttlMs: 10_000,
    maxSerializedBytes: 256,
    now: () => fakeNow,
  });

  const a = store.set('group_alpha', { songTitle: 'Chant A', slideIndex: 1 });
  const b = store.set('group_beta', { songTitle: 'Chant B', slideIndex: 2 });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);

  // Two teams never overwrite each other
  assert.equal(store.get('group_alpha')?.songTitle, 'Chant A');
  assert.equal(store.get('group_beta')?.songTitle, 'Chant B');

  // Invalid groupId rejected
  assert.equal(isValidGroupId('../etc/passwd'), false);
  assert.equal(store.set('../etc/passwd', { songTitle: 'x' }).ok, false);
  assert.equal(store.get('../etc/passwd'), null);

  // Oversize payload rejected
  const huge = store.set('group_alpha', { songTitle: 'x'.repeat(500) });
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.reason, 'payload_too_large');

  // Max groups eviction drops oldest ('group_alpha' since we read it? no, insertion order)
  const c = store.set('group_gamma', { songTitle: 'Chant C' });
  assert.equal(c.ok, true);
  assert.equal(store.get('group_alpha'), null);
  assert.equal(store.get('group_beta')?.songTitle, 'Chant B');
  assert.equal(store.get('group_gamma')?.songTitle, 'Chant C');

  // TTL expiration
  fakeNow += 11_000;
  assert.equal(store.get('group_beta'), null);
  assert.equal(store.size(), 0);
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

console.log('securityHelpers.test.ts: all assertions passed');
