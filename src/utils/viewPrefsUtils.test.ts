import assert from 'node:assert/strict';
import {
  buildScopedPrefKey,
  resolvePlanningScopePref,
  resolvePlanningSubTabPref,
  resolveSetlistFilterPref,
  resolveSetlistSortPref,
  resolveSongSortPref,
} from './viewPrefsUtils.ts';

assert.equal(resolveSetlistFilterPref(null, true), 'all_admin');
assert.equal(resolveSetlistFilterPref(null, false), 'assigned');
assert.equal(resolveSetlistFilterPref('assigned', true), 'assigned');
assert.equal(resolveSetlistFilterPref('all_admin', false), 'assigned');
assert.equal(resolveSetlistFilterPref('garbage', true), 'all_admin');

assert.equal(resolveSetlistSortPref(null), 'recent');
assert.equal(resolveSetlistSortPref('name'), 'name');
assert.equal(resolveSetlistSortPref('songs'), 'songs');
assert.equal(resolveSetlistSortPref('invalid'), 'recent');

assert.equal(resolveSongSortPref(null), 'title');
assert.equal(resolveSongSortPref('artist'), 'artist');
assert.equal(resolveSongSortPref('tempo'), 'tempo');
assert.equal(resolveSongSortPref('duration'), 'duration');
assert.equal(resolveSongSortPref('recent'), 'recent');
assert.equal(resolveSongSortPref('invalid'), 'title');

assert.equal(resolvePlanningSubTabPref('matrix', true), 'matrix');
assert.equal(resolvePlanningSubTabPref('matrix', false), 'planning');
assert.equal(resolvePlanningSubTabPref('overview', false), 'overview');
assert.equal(resolvePlanningSubTabPref('overview', true), 'overview');
assert.equal(resolvePlanningSubTabPref('planning', true), 'planning');
assert.equal(resolvePlanningSubTabPref('unknown', true), 'planning');
assert.equal(resolvePlanningSubTabPref(null, false, 'overview'), 'overview');
assert.equal(resolvePlanningSubTabPref(null, false, 'matrix'), 'planning');
assert.equal(resolvePlanningSubTabPref(null, true, 'matrix'), 'matrix');
assert.equal(resolvePlanningSubTabPref('planning', false, 'overview'), 'planning');
assert.equal(resolvePlanningSubTabPref('unknown', true, 'overview'), 'overview');

assert.equal(resolvePlanningScopePref('mine'), 'mine');
assert.equal(resolvePlanningScopePref('all'), 'all');
assert.equal(resolvePlanningScopePref(null), 'all');
assert.equal(resolvePlanningScopePref('other'), 'all');

assert.equal(buildScopedPrefKey('melobook_setlists_sort', 'user-123'), 'melobook_setlists_sort:user-123');
assert.equal(buildScopedPrefKey('melobook_setlists_sort', null), 'melobook_setlists_sort:guest');
assert.equal(buildScopedPrefKey('melobook_setlists_sort', '   '), 'melobook_setlists_sort:guest');

console.log('viewPrefsUtils tests passed');
