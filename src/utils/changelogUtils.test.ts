import assert from 'node:assert/strict';
import { buildDeterministicChangelogDraft } from './changelogUtils';

// Bugs -> fixes, ideas -> features, notes classified & deduplicated
const draft = buildDeterministicChangelogDraft(
  [
    { category: 'bug', featureName: 'Projection', title: 'Alignement zoom', description: '' },
    { category: 'idea', featureName: 'Setlists', title: 'Mode compact', description: '' },
    { category: 'idea', featureName: 'Setlists', title: 'Mode compact', description: '' },
  ],
  '- Fix crash mobile\n- Ajout raccourci clavier\n- Temps de chargement réduit\n- Setlists : Mode compact'
);

assert.deepEqual(draft.features, ['Setlists : Mode compact', 'Ajout raccourci clavier']);
assert.deepEqual(draft.improvements, ['Temps de chargement réduit']);
assert.deepEqual(draft.fixes, ['Projection : Alignement zoom', 'Fix crash mobile']);
assert.equal(draft.title, 'Setlists : Mode compact');
assert.equal(draft.summary, 'Cette mise à jour regroupe 2 nouveautés, 1 amélioration, 2 corrections.');

// Empty input falls back cleanly
const empty = buildDeterministicChangelogDraft([], '   ');
assert.equal(empty.title, 'Mise à jour Melobook');
assert.equal(empty.summary, '');
assert.equal(empty.features.length + empty.improvements.length + empty.fixes.length, 0);

// Bug-only input keeps title from fixes
const bugsOnly = buildDeterministicChangelogDraft([{ category: 'bug', title: 'Crash PDF', description: '' }]);
assert.equal(bugsOnly.title, 'Crash PDF');
assert.equal(bugsOnly.summary, 'Cette mise à jour regroupe 1 correction.');

console.log('changelogUtils tests passed');
