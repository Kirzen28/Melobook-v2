import assert from 'node:assert/strict';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  formatYearMonthFr,
  getDateBadgePartsFr,
  getIsoYearMonth,
  getPoleLabelFr,
  moveDashboardBlockByDelta,
  reorderDashboardBlocks,
  sanitizeDashboardLayout,
  snapDashboardHeightFromPx,
  snapDashboardWidthFromRatio,
  updateDashboardBlockSize
} from './dashboardUtils';

// 1. Sanitize invalid / partial / duplicate / legacy customHeightPx layouts
const sanitized = sanitizeDashboardLayout([
  { id: 'availabilities', width: 'full', height: 'tall', customHeightPx: 700 },
  { id: 'availabilities', width: 'sm', height: 'compact' }, // duplicate ignored
  { id: 'unknown_block', width: 'sm', height: 'compact' }, // invalid ignored
  { id: 'songs', width: 'invalid', height: 'normal', customHeightPx: 220 } // invalid width & legacy px migrated to compact
]);
assert.equal(sanitized.length, DEFAULT_DASHBOARD_LAYOUT.length);
assert.deepEqual(sanitized[0], { id: 'availabilities', width: 'full', height: 'tall' });
assert.deepEqual(sanitized[1], { id: 'songs', width: 'md', height: 'compact' });

// 2. Reorder via drag & drop
const reordered = reorderDashboardBlocks(DEFAULT_DASHBOARD_LAYOUT, 'profile', 'services');
assert.equal(reordered[0].id, 'profile');
assert.equal(reordered[1].id, 'services');

// 3. Move by delta (mobile up/down)
const movedDown = moveDashboardBlockByDelta(DEFAULT_DASHBOARD_LAYOUT, 'services', 1);
assert.equal(movedDown[0].id, 'availabilities');
assert.equal(movedDown[1].id, 'services');
// Out-of-bounds move is a no-op
assert.deepEqual(moveDashboardBlockByDelta(DEFAULT_DASHBOARD_LAYOUT, 'services', -1), DEFAULT_DASHBOARD_LAYOUT);

// 4. Resize width & height tiers
const resized = updateDashboardBlockSize(DEFAULT_DASHBOARD_LAYOUT, 'availabilities', {
  width: 'lg',
  height: 'tall'
});
const availCfg = resized.find((b) => b.id === 'availabilities');
assert.deepEqual(availCfg, { id: 'availabilities', width: 'lg', height: 'tall' });

// 4b. Grid width & 3-tier height snapping
assert.equal(snapDashboardWidthFromRatio(320, 1000), 'sm');
assert.equal(snapDashboardWidthFromRatio(500, 1000), 'md');
assert.equal(snapDashboardWidthFromRatio(680, 1000), 'lg');
assert.equal(snapDashboardWidthFromRatio(960, 1000), 'full');
assert.equal(snapDashboardHeightFromPx(240), 'compact');
assert.equal(snapDashboardHeightFromPx(420), 'normal');
assert.equal(snapDashboardHeightFromPx(620), 'tall');
assert.equal(snapDashboardHeightFromPx(9999), 'tall');

// 5. Date helpers
assert.equal(getIsoYearMonth('2026-12-20'), '2026-12');
assert.equal(getIsoYearMonth('invalid'), '');
assert.ok(formatYearMonthFr('2026-12').includes('2026'));
const badge = getDateBadgePartsFr('2026-12-20');
assert.equal(badge.day, '20');
assert.ok(badge.monthShort.length > 0);
assert.ok(badge.weekdayShort.length > 0);
assert.equal(getPoleLabelFr('chant'), 'Vocaliste');
assert.equal(getPoleLabelFr('regie'), 'Régie');

console.log('dashboardUtils self-check passed');
