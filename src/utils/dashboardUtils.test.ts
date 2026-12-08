import assert from 'node:assert/strict';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  formatYearMonthFr,
  getDateBadgePartsFr,
  getIsoYearMonth,
  moveDashboardBlockByDelta,
  reorderDashboardBlocks,
  sanitizeDashboardLayout,
  updateDashboardBlockSize
} from './dashboardUtils';

// 1. Sanitize invalid / partial / duplicate layouts
const sanitized = sanitizeDashboardLayout([
  { id: 'availabilities', width: 'full', height: 'tall' },
  { id: 'availabilities', width: 'sm', height: 'compact' }, // duplicate ignored
  { id: 'unknown_block', width: 'sm', height: 'compact' }, // invalid ignored
  { id: 'songs', width: 'invalid', height: 'compact' } // invalid width falls back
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

// 4. Resize width & height
const resized = updateDashboardBlockSize(DEFAULT_DASHBOARD_LAYOUT, 'availabilities', {
  width: 'lg',
  height: 'tall'
});
const availCfg = resized.find((b) => b.id === 'availabilities');
assert.deepEqual(availCfg, { id: 'availabilities', width: 'lg', height: 'tall' });

// 5. Date helpers
assert.equal(getIsoYearMonth('2026-12-20'), '2026-12');
assert.equal(getIsoYearMonth('invalid'), '');
assert.ok(formatYearMonthFr('2026-12').includes('2026'));
const badge = getDateBadgePartsFr('2026-12-20');
assert.equal(badge.day, '20');
assert.ok(badge.monthShort.length > 0);
assert.ok(badge.weekdayShort.length > 0);

console.log('dashboardUtils self-check passed');
