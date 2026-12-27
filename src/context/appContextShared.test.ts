import assert from 'node:assert/strict';
import { getFirestoreWriteErrorMessage } from './appContextShared';

assert.equal(getFirestoreWriteErrorMessage({ code: 'unavailable' }, true), null);
assert.equal(getFirestoreWriteErrorMessage({ code: 'cancelled' }, true), null);
assert.equal(getFirestoreWriteErrorMessage({ code: 'permission-denied' }, false), null);

assert.match(getFirestoreWriteErrorMessage({ code: 'permission-denied' }, true) || '', /Permission refusée/);
assert.match(getFirestoreWriteErrorMessage({ code: 'unauthenticated' }, true) || '', /Permission refusée/);
assert.match(getFirestoreWriteErrorMessage({ code: 'resource-exhausted' }, true) || '', /Quota Firestore/);
assert.match(getFirestoreWriteErrorMessage({ code: 'invalid-argument' }, true) || '', /refusées/);
assert.match(getFirestoreWriteErrorMessage(new Error('boom'), true) || '', /Échec de la synchronisation/);

console.log('appContextShared.test.ts: all assertions passed');
