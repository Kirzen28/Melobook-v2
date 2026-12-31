import assert from 'node:assert/strict';
import { getFirestoreReadErrorMessage, getFirestoreWriteErrorMessage } from './appContextShared';

assert.equal(getFirestoreWriteErrorMessage({ code: 'unavailable' }, true), null);
assert.equal(getFirestoreWriteErrorMessage({ code: 'cancelled' }, true), null);
assert.equal(getFirestoreWriteErrorMessage({ code: 'permission-denied' }, false), null);

assert.match(getFirestoreWriteErrorMessage({ code: 'permission-denied' }, true) || '', /Permission refusée/);
assert.match(getFirestoreWriteErrorMessage({ code: 'unauthenticated' }, true) || '', /Permission refusée/);
assert.match(getFirestoreWriteErrorMessage({ code: 'resource-exhausted' }, true) || '', /Quota Firestore/);
assert.match(getFirestoreWriteErrorMessage({ code: 'invalid-argument' }, true) || '', /refusées/);
assert.match(getFirestoreWriteErrorMessage(new Error('boom'), true) || '', /Échec de la synchronisation/);

assert.equal(getFirestoreReadErrorMessage({ code: 'unavailable' }, true), null);
assert.equal(getFirestoreReadErrorMessage({ code: 'cancelled' }, true), null);
assert.equal(getFirestoreReadErrorMessage({ code: 'permission-denied' }, false), null);
assert.match(getFirestoreReadErrorMessage({ code: 'resource-exhausted' }, true) || '', /Quota Firestore quotidien/);
assert.match(getFirestoreReadErrorMessage({ code: 'permission-denied' }, true) || '', /Permission refusée/);
assert.match(getFirestoreReadErrorMessage({ code: 'failed-precondition' }, true) || '', /Requête refusée/);
assert.match(getFirestoreReadErrorMessage(new Error('boom'), true) || '', /boom/);

console.log('appContextShared.test.ts: all assertions passed');
