import assert from 'node:assert/strict';
import {
  DEFAULT_EXCLUDED_CATEGORY_TAGS,
  collectExcludedTagUsage,
  filterExcludedCategoryTags,
  getExcludedTagReason,
  isAutoVersionTag,
  isExcludedCategoryTag,
  renameTagInList,
  sanitizeCategoryList,
  sanitizeSongCategoriesConfig
} from './categoryUtils';
import type { Song } from '../types';

// Auto version matching
assert.equal(isAutoVersionTag('v1'), true);
assert.equal(isAutoVersionTag('V12'), true);
assert.equal(isAutoVersionTag('v 3'), true);
assert.equal(isAutoVersionTag('ver 2'), true);
assert.equal(isAutoVersionTag('Version 4'), true);
assert.equal(isAutoVersionTag('Victoire'), false);
assert.equal(isAutoVersionTag('Louange'), false);

// Accent & case insensitive exact matching
assert.equal(getExcludedTagReason('Guitare', DEFAULT_EXCLUDED_CATEGORY_TAGS), 'list');
assert.equal(getExcludedTagReason('CHORDS', DEFAULT_EXCLUDED_CATEGORY_TAGS), 'list');
assert.equal(getExcludedTagReason('v3', DEFAULT_EXCLUDED_CATEGORY_TAGS), 'version');
assert.equal(getExcludedTagReason('Épître', ['epitre']), 'list');
assert.equal(isExcludedCategoryTag('Adoration', DEFAULT_EXCLUDED_CATEGORY_TAGS), false);

// Filter on import
assert.deepEqual(
  filterExcludedCategoryTags(['Guitare', 'Chords', 'v2', 'Louange', 'louange', 'Adoration', 'Version 3']),
  ['Louange', 'Adoration']
);

// Custom exclusion list overrides defaults when empty
assert.deepEqual(
  filterExcludedCategoryTags(['Guitare', 'v2', 'Louange'], []),
  ['Guitare', 'Louange']
);

// Sanitize list dedupes case/accent-insensitively and caps length
assert.deepEqual(
  sanitizeCategoryList(['  Louange  ', 'louangé', 'louange', '', 123, 'Adoration', 'Prière', 'Priere']),
  ['Louange', 'Adoration', 'Prière']
);

// Sanitize config preserves explicit empty list
assert.deepEqual(
  sanitizeSongCategoriesConfig({ id: 'song_categories', excludedTags: [] }).excludedTags,
  []
);
assert.deepEqual(
  sanitizeSongCategoriesConfig({}).excludedTags,
  DEFAULT_EXCLUDED_CATEGORY_TAGS
);

// Rename deduplicates when target tag already exists
assert.deepEqual(
  renameTagInList(['Louange', 'Prière', 'Culte'], 'Louange', 'Louange & Joie'),
  { nextTags: ['Louange & Joie', 'Prière', 'Culte'], changed: true }
);
assert.deepEqual(
  renameTagInList(['Louange', 'louange', 'Culte'], 'Louange', 'Adoration'),
  { nextTags: ['Adoration', 'Culte'], changed: true }
);
assert.deepEqual(
  renameTagInList(['Louange', 'Adoration'], 'Louange', 'Adoration'),
  { nextTags: ['Adoration'], changed: true }
);
assert.deepEqual(
  renameTagInList(['Culte'], 'Louange', 'Adoration'),
  { nextTags: ['Culte'], changed: false }
);

// Collect excluded tag usage across existing songs
const mockSongs: Song[] = [
  { id: 's1', groupId: 'g1', title: 'A', artist: 'X', key: 'C', tempo: 80, contentChordPro: '', tags: ['Guitare', 'v1', 'Louange'] },
  { id: 's2', groupId: 'g1', title: 'B', artist: 'Y', key: 'D', tempo: 90, contentChordPro: '', tags: ['Chords', 'v2', 'Louange'] },
  { id: 's3', groupId: 'g1', title: 'C', artist: 'Z', key: 'E', tempo: 70, contentChordPro: '', tags: ['Adoration'] }
];
const usage = collectExcludedTagUsage(mockSongs, DEFAULT_EXCLUDED_CATEGORY_TAGS);
assert.equal(usage.affectedSongs.length, 2);
assert.equal(usage.totalRemovedOccurrences, 4);
assert.deepEqual(usage.affectedSongs[0].remainingTags, ['Louange']);
assert.deepEqual(usage.affectedSongs[1].remainingTags, ['Louange']);

console.log('categoryUtils.test.ts: all assertions passed');
