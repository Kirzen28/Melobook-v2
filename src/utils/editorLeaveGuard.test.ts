import assert from 'node:assert/strict';
import {
  bypassEditorLeaveGuard,
  requestLeaveEditor,
  setEditorLeaveGuard
} from './editorLeaveGuard';

// 1. Without any guard, navigation proceeds immediately
let proceeded = 0;
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(proceeded, 1);

// 2. Guard returning true blocks navigation
let blockedCalls = 0;
const clearFirst = setEditorLeaveGuard(() => {
  blockedCalls += 1;
  return true;
});
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(blockedCalls, 1);
assert.equal(proceeded, 1);

// 3. Guard returning false lets navigation proceed
const clearSecond = setEditorLeaveGuard(() => false);
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(proceeded, 2);

// 4. Clearing the older guard must NOT remove the newer guard
clearFirst();
const clearThird = setEditorLeaveGuard(() => true);
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(proceeded, 2);

// 5. bypassEditorLeaveGuard skips active guard once and restores afterward, even on throw
bypassEditorLeaveGuard(() => {
  requestLeaveEditor(() => {
    proceeded += 1;
  });
});
assert.equal(proceeded, 3);

assert.throws(() => {
  bypassEditorLeaveGuard(() => {
    throw new Error('boom');
  });
});
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(proceeded, 3);

clearSecond();
clearThird();

// 6. After clearing active guard, navigation proceeds again
requestLeaveEditor(() => {
  proceeded += 1;
});
assert.equal(proceeded, 4);

console.log('editorLeaveGuard tests passed');
