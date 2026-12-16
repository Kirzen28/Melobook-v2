import assert from 'node:assert/strict';
import {
  shouldIgnoreShortcutEvent,
  STAGE_SHORTCUTS,
  PRESENTATION_SHORTCUTS,
} from './keyboardShortcuts';

// 1. Ignores modifier combinations (browser zoom/reload/copy)
assert.equal(shouldIgnoreShortcutEvent({ ctrlKey: true }), true);
assert.equal(shouldIgnoreShortcutEvent({ metaKey: true }), true);
assert.equal(shouldIgnoreShortcutEvent({ altKey: true }), true);
assert.equal(shouldIgnoreShortcutEvent({ defaultPrevented: true }), true);

// 2. Ignores form controls, contentEditable, and modal dialogs
assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: 'INPUT' } }), true);
assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: 'textarea' } }), true);
assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: 'SELECT' } }), true);
assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: 'DIV', isContentEditable: true } }), true);
assert.equal(
  shouldIgnoreShortcutEvent({
    target: {
      tagName: 'BUTTON',
      closest: (sel) => (sel.includes('dialog') ? {} : null),
    },
  }),
  true
);

// 3. Allows normal stage/régie keys on body/buttons
assert.equal(
  shouldIgnoreShortcutEvent({
    target: { tagName: 'BODY', closest: () => null },
  }),
  false
);

// 4. Shortcut lists are non-empty and properly defined
assert.ok(STAGE_SHORTCUTS.length >= 6);
assert.ok(PRESENTATION_SHORTCUTS.length >= 6);

console.log('keyboardShortcuts.test.ts: all assertions passed');
