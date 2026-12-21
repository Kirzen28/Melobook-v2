import assert from 'node:assert/strict';
import {
  SCROLL_SPEED_PRESETS,
  clampScrollSpeed,
  formatRemainingScrollTime,
  resolveHorizontalSwipeDirection,
  resolveInitialDockExpanded,
  shouldDismissSwipeDown,
  stepScrollSpeed,
} from './stageDockUtils.ts';

// Speed clamping and stepping
assert.equal(clampScrollSpeed(Number.NaN), 1);
assert.equal(clampScrollSpeed(0.1), 0.5);
assert.equal(clampScrollSpeed(5), 3);
assert.equal(clampScrollSpeed(1.37), 1.25);
assert.equal(stepScrollSpeed(1, 1), 1.25);
assert.equal(stepScrollSpeed(1, -1), 0.75);
assert.equal(stepScrollSpeed(0.5, -1), 0.5);
assert.equal(stepScrollSpeed(3, 1), 3);

// Initial dock expansion preference
assert.equal(resolveInitialDockExpanded(null, true), false);
assert.equal(resolveInitialDockExpanded(null, false), true);
assert.equal(resolveInitialDockExpanded('true', true), true);
assert.equal(resolveInitialDockExpanded('false', false), false);

// Swipe detection
assert.equal(resolveHorizontalSwipeDirection(-120, 10, 220), 'next');
assert.equal(resolveHorizontalSwipeDirection(110, -20, 300), 'prev');
assert.equal(resolveHorizontalSwipeDirection(-60, 0, 200), null); // too short
assert.equal(resolveHorizontalSwipeDirection(-120, 90, 200), null); // too diagonal/vertical
assert.equal(resolveHorizontalSwipeDirection(-120, 5, 900), null); // too slow
assert.equal(resolveHorizontalSwipeDirection(-120, 5, 0), null); // invalid duration

// Swipe-down sheet dismissal
assert.equal(shouldDismissSwipeDown(80, 400), true);
assert.equal(shouldDismissSwipeDown(45, 200), true);
assert.equal(shouldDismissSwipeDown(45, 450), false);
assert.equal(shouldDismissSwipeDown(-60, 150), false);
assert.equal(shouldDismissSwipeDown(0, 100), false);

// Remaining scroll time & presets
assert.equal(formatRemainingScrollTime(240, 1, 0), '4:00');
assert.equal(formatRemainingScrollTime(240, 2, 0), '2:00');
assert.equal(formatRemainingScrollTime(240, 1, 0.5), '2:00');
assert.equal(formatRemainingScrollTime(240, 1, 1.4), '0:00');
assert.equal(formatRemainingScrollTime(240, 0, -0.2), '4:00');
assert.equal(formatRemainingScrollTime(Number.NaN, 1, 0), '0:00');
assert.equal(SCROLL_SPEED_PRESETS[0].value, 0.5);
assert.equal(SCROLL_SPEED_PRESETS[SCROLL_SPEED_PRESETS.length - 1].value, 3);
assert.ok(SCROLL_SPEED_PRESETS.some((p) => p.value === 1));

console.log('stageDockUtils tests passed');
