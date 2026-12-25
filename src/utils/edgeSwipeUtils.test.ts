import assert from 'node:assert/strict';
import {
  detectSwipeEdge,
  evaluateEdgeSwipe,
  pushTabHistory,
  resolvePreviousTab,
} from './edgeSwipeUtils';

// Edge detection
assert.equal(detectSwipeEdge(0, 390), 'left');
assert.equal(detectSwipeEdge(20, 390), 'left');
assert.equal(detectSwipeEdge(28, 390), 'left');
assert.equal(detectSwipeEdge(29, 390), null);
assert.equal(detectSwipeEdge(195, 390), null);
assert.equal(detectSwipeEdge(361, 390), null);
assert.equal(detectSwipeEdge(362, 390), 'right');
assert.equal(detectSwipeEdge(390, 390), 'right');
assert.equal(detectSwipeEdge(-1, 390), null);
assert.equal(detectSwipeEdge(391, 390), null);
assert.equal(detectSwipeEdge(10, 0), null);

// Left-edge swipe right: deadzone, progress, trigger, flick, cancel
assert.deepEqual(evaluateEdgeSwipe('left', 5, 0, 100), {
  valid: false,
  progress: 0,
  triggered: false,
  cancelled: false,
});
assert.equal(evaluateEdgeSwipe('left', 34, 4, 300).valid, true);
assert.equal(evaluateEdgeSwipe('left', 34, 4, 300).triggered, false);
assert.equal(evaluateEdgeSwipe('left', 34, 4, 300).progress, 0.5);
assert.equal(evaluateEdgeSwipe('left', 70, 5, 400).triggered, true);
assert.equal(evaluateEdgeSwipe('left', 42, 4, 180).triggered, true); // fast flick
assert.equal(evaluateEdgeSwipe('left', 42, 4, 400).triggered, false); // too slow for flick
assert.equal(evaluateEdgeSwipe('left', 10, 40, 120).cancelled, true); // vertical scroll
assert.equal(evaluateEdgeSwipe('left', -15, 0, 100).cancelled, true); // outward drag

// Right-edge swipe left
assert.equal(evaluateEdgeSwipe('right', -72, 6, 350).triggered, true);
assert.equal(evaluateEdgeSwipe('right', -44, 0, 150).triggered, true);
assert.equal(evaluateEdgeSwipe('right', 15, 0, 100).cancelled, true);

// Tab history
let hist: string[] = pushTabHistory(['dashboard'], 'repertoire');
assert.deepEqual(hist, ['dashboard', 'repertoire']);
hist = pushTabHistory(hist, 'repertoire'); // deduplicates consecutive
assert.deepEqual(hist, ['dashboard', 'repertoire']);
hist = pushTabHistory(hist, 'setlists');
assert.deepEqual(hist, ['dashboard', 'repertoire', 'setlists']);

const capped = pushTabHistory(['a', 'b', 'c'], 'd', 3);
assert.deepEqual(capped, ['b', 'c', 'd']);

// Resolve previous tab skipping inaccessible entries
const prevOk = resolvePreviousTab(['dashboard', 'settings', 'repertoire'], 'repertoire', (t) => t !== 'settings');
assert.deepEqual(prevOk, { tab: 'dashboard', nextHistory: ['dashboard'] });

const prevNone = resolvePreviousTab(['repertoire'], 'repertoire', () => true);
assert.equal(prevNone, null);

console.log('edgeSwipeUtils.test.ts: all assertions passed');
