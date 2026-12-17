import assert from 'node:assert/strict';
import {
  ALL_DESKTOP_NAV_IDS,
  ALL_MENU_ITEM_IDS,
  DEFAULT_NAVIGATION_MENU_CONFIG,
  moveDesktopNavItem,
  moveGroupInConfig,
  moveItemToGroup,
  moveItemWithinGroup,
  sanitizeNavigationMenuConfig
} from './navigationMenuUtils';

// 1. Default config keeps Navigation first and includes all items
assert.equal(DEFAULT_NAVIGATION_MENU_CONFIG.groups[0].id, 'navigation');
const defaultItemCount = DEFAULT_NAVIGATION_MENU_CONFIG.groups.reduce((acc, g) => acc + g.items.length, 0);
assert.equal(defaultItemCount, ALL_MENU_ITEM_IDS.length);
assert.equal(DEFAULT_NAVIGATION_MENU_CONFIG.desktopNavOrder.length, ALL_DESKTOP_NAV_IDS.length);

// 2. Sanitization forces Navigation first, deduplicates items, and restores missing items
const dirty = sanitizeNavigationMenuConfig({
  groups: [
    { id: 'tools', label: '  Mes outils  ', items: ['tuner', 'tuner', 'invalid_id'] },
    { id: 'navigation', label: '', items: ['repertoire'] }
  ],
  desktopNavOrder: ['planning', 'planning', 'bogus']
});
assert.equal(dirty.groups[0].id, 'navigation');
assert.equal(dirty.groups[0].label, 'Navigation');
assert.equal(dirty.groups[1].id, 'tools');
assert.equal(dirty.groups[1].label, 'Mes outils');
const flattened = dirty.groups.flatMap(g => g.items);
assert.equal(flattened.length, ALL_MENU_ITEM_IDS.length);
assert.equal(new Set(flattened).size, ALL_MENU_ITEM_IDS.length);
assert.equal(dirty.desktopNavOrder[0], 'planning');
assert.equal(dirty.desktopNavOrder.length, ALL_DESKTOP_NAV_IDS.length);

// 3. Moving Navigation group is blocked, other groups reorder cleanly
const blockedNavMove = moveGroupInConfig(DEFAULT_NAVIGATION_MENU_CONFIG, 'navigation', 1);
assert.equal(blockedNavMove.groups[0].id, 'navigation');

const movedToolsUp = moveGroupInConfig(DEFAULT_NAVIGATION_MENU_CONFIG, 'tools', -1);
assert.deepEqual(
  movedToolsUp.groups.map(g => g.id),
  ['navigation', 'tools', 'team_admin', 'app_info']
);

// 4. Moving item within group and across groups keeps zero duplicates
const movedItem = moveItemWithinGroup(DEFAULT_NAVIGATION_MENU_CONFIG, 'tools', 'tuner', -1);
assert.deepEqual(movedItem.groups.find(g => g.id === 'tools')?.items, ['metronome', 'tuner', 'piano']);

const crossGroup = moveItemToGroup(DEFAULT_NAVIGATION_MENU_CONFIG, 'settings', 'team_admin');
assert.equal(crossGroup.groups.find(g => g.id === 'app_info')?.items.includes('settings'), false);
assert.equal(crossGroup.groups.find(g => g.id === 'team_admin')?.items.includes('settings'), true);
assert.equal(new Set(crossGroup.groups.flatMap(g => g.items)).size, ALL_MENU_ITEM_IDS.length);

// 5. Desktop nav reordering works cleanly
const reorderedDesktop = moveDesktopNavItem(DEFAULT_NAVIGATION_MENU_CONFIG, 'repertoire', 1);
assert.equal(reorderedDesktop.desktopNavOrder[1], 'setlists');
assert.equal(reorderedDesktop.desktopNavOrder[2], 'repertoire');
