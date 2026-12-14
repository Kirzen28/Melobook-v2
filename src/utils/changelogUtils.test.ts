import assert from 'node:assert/strict';
import {
  computeNextSemverVersion,
  getLatestChangelogEntry,
  INITIAL_CHANGELOG_ENTRIES,
  mergeChangelogEntries,
  parseSemver,
  sanitizeChangelogInput,
  selectDefaultRoadmapItemsForRelease
} from './changelogUtils';
import { RoadmapItem } from '../types';

const clean = sanitizeChangelogInput({
  version: ' v2.5.0 ',
  releaseDate: '2026-12-05',
  title: ' Nouvelle mouture ',
  summary: ' Résumé rapide ',
  features: '- Ajout recherche\n• Filtre rapide',
  improvements: '',
  fixes: ['Correction mineure', '   ']
});

assert.equal(clean.version, 'v2.5.0');
assert.equal(clean.releaseDate, '2026-12-05');
assert.deepEqual(clean.features, ['Ajout recherche', 'Filtre rapide']);
assert.deepEqual(clean.improvements, []);
assert.deepEqual(clean.fixes, ['Correction mineure']);

assert.throws(() =>
  sanitizeChangelogInput({
    version: 'v2.5.0',
    releaseDate: '2026-12-05',
    title: 'Vide',
    features: '',
    improvements: '',
    fixes: ''
  })
);

const merged = mergeChangelogEntries([
  {
    id: 'rel_custom_240',
    version: '2.4.0',
    releaseDate: '2026-12-02',
    title: 'Version éditée en base',
    features: ['F1'],
    improvements: [],
    fixes: []
  }
]);

assert.equal(merged.length, INITIAL_CHANGELOG_ENTRIES.length);
assert.equal(merged[0].id, 'rel_custom_240');
assert.equal(merged[0].isSeed, false);

assert.deepEqual(parseSemver('v2.4.0'), { major: 2, minor: 4, patch: 0 });
assert.deepEqual(parseSemver('3.1'), { major: 3, minor: 1, patch: 0 });
assert.equal(parseSemver('custom-tag'), null);

const latest = getLatestChangelogEntry(INITIAL_CHANGELOG_ENTRIES);
assert.equal(latest?.version, 'v2.4.0');

assert.equal(
  computeNextSemverVersion('v2.4.0', { features: [], improvements: [], fixes: ['Fix 1'] }, 'auto'),
  'v2.4.1'
);
assert.equal(
  computeNextSemverVersion('v2.4.1', { features: ['Feat 1'], improvements: [], fixes: ['Fix 1'] }, 'auto'),
  'v2.5.0'
);
assert.equal(
  computeNextSemverVersion('v2.4.1', { features: [], improvements: ['Imp 1'], fixes: [] }, 'auto'),
  'v2.5.0'
);
assert.equal(
  computeNextSemverVersion('v2.4.1', { features: ['Feat 1'], improvements: [], fixes: [] }, 'major'),
  'v3.0.0'
);

const sampleRoadmap: RoadmapItem[] = [
  {
    id: 'rm_old',
    title: 'Old item',
    description: 'Old',
    category: 'bug',
    status: 'live',
    images: [],
    authorId: 'u1',
    authorName: 'Admin',
    likesCount: 0,
    commentsCount: 0,
    updatedAt: new Date('2026-11-28T10:00:00Z')
  },
  {
    id: 'rm_new',
    title: 'New item',
    description: 'New',
    category: 'idea',
    status: 'live',
    images: [],
    authorId: 'u1',
    authorName: 'Admin',
    likesCount: 2,
    commentsCount: 0,
    updatedAt: new Date('2026-12-10T10:00:00Z')
  }
];

assert.deepEqual(selectDefaultRoadmapItemsForRelease(sampleRoadmap, latest), ['rm_new']);

console.log('changelogUtils tests passed');
