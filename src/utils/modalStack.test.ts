import assert from 'node:assert/strict';
import { createModalStack } from './modalStack';

const stack = createModalStack();

let closedParent = 0;
let closedChild = 0;
let childCanClose = true;

const parentId = Symbol('parent');
const childId = Symbol('child');

// Empty stack ignores Escape
assert.equal(stack.canCloseTop(), false);
assert.equal(stack.handleEscape(), false);
assert.equal(stack.size(), 0);

// Single modal closes on Escape
stack.push({
  id: parentId,
  canClose: () => true,
  onClose: () => {
    closedParent += 1;
  },
});
assert.equal(stack.isTop(parentId), true);
assert.equal(stack.canCloseTop(), true);
assert.equal(stack.handleEscape(), true);
assert.equal(closedParent, 1);

// Nested modal intercepts Escape without closing parent
stack.push({
  id: childId,
  canClose: () => childCanClose,
  onClose: () => {
    closedChild += 1;
  },
});
assert.equal(stack.size(), 2);
assert.equal(stack.isTop(parentId), false);
assert.equal(stack.isTop(childId), true);

// Busy child blocks Escape and prevents fallthrough to parent
childCanClose = false;
assert.equal(stack.canCloseTop(), false);
assert.equal(stack.handleEscape(), false);
assert.equal(closedParent, 1);
assert.equal(closedChild, 0);

// Unblocked child closes alone, then parent becomes top again
childCanClose = true;
assert.equal(stack.canCloseTop(), true);
assert.equal(stack.handleEscape(), true);
assert.equal(closedChild, 1);
assert.equal(closedParent, 1);

stack.remove(childId);
assert.equal(stack.size(), 1);
assert.equal(stack.isTop(parentId), true);

stack.remove(parentId);
assert.equal(stack.size(), 0);
assert.equal(stack.canCloseTop(), false);

console.log('modalStack.test.ts: all assertions passed');
