import assert from 'node:assert/strict';
import {
  INITIAL_CHANGELOG_ENTRIES,
  mergeChangelogEntries,
  sanitizeChangelogInput
} from './changelogUtils';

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

console.log('changelogUtils tests passed');
