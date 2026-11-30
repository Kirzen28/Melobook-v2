import assert from 'node:assert/strict';
import {
  compareMembersByFirstName,
  formatFirstLastDisplayName,
  formatMemberDisplayName,
  resolveMemberDisplayNameByUid,
  splitMemberNameParts
} from './memberNameUtils';

// 1. Explicit firstName / lastName formatting
assert.equal(
  formatFirstLastDisplayName('  Jean-Luc ', ' dupont '),
  'Jean-Luc DUPONT'
);
assert.equal(
  formatMemberDisplayName({ firstName: 'Marie', lastName: 'Curie', displayName: 'Curie Marie' }),
  'Marie CURIE'
);

// 2. Legacy "Nom Prénom" accounts inverted to "Prénom NOM"
assert.equal(formatMemberDisplayName('Dupont Jean'), 'Jean DUPONT');
assert.equal(formatMemberDisplayName('RIVERA Kevin'), 'Kevin RIVERA');
assert.equal(formatMemberDisplayName('Martin Jean Paul'), 'Jean Paul MARTIN');

// 3. Already-formatted "Prénom NOM" preserved without double-inversion
assert.equal(formatMemberDisplayName('Kevin RIVERA'), 'Kevin RIVERA');
assert.equal(formatMemberDisplayName('Jean-Luc DUPONT'), 'Jean-Luc DUPONT');

// 4. System placeholders, single words, and emails preserved cleanly
assert.equal(formatMemberDisplayName('Musicien'), 'Musicien');
assert.equal(formatMemberDisplayName('Membre (abc123)'), 'Membre (abc123)');
assert.equal(formatMemberDisplayName('Alice'), 'Alice');
assert.equal(formatMemberDisplayName('alex@example.com'), 'alex@example.com');
assert.equal(formatMemberDisplayName(''), 'Membre');

// 5. Split helper for profile edit inputs
assert.deepEqual(splitMemberNameParts('Dupont Sophie'), {
  firstName: 'Sophie',
  lastName: 'Dupont'
});
assert.deepEqual(splitMemberNameParts('Sophie DUPONT'), {
  firstName: 'Sophie',
  lastName: 'DUPONT'
});
assert.deepEqual(
  splitMemberNameParts({ firstName: 'Paul', lastName: 'De La Croix', displayName: 'Ignore' }),
  { firstName: 'Paul', lastName: 'De La Croix' }
);

// 6. UID resolution prefers live user profile, keeps external guests untouched
const users = new Map([
  ['u1', { firstName: 'Claire', lastName: 'Bernard', displayName: 'Claire BERNARD', email: 'c@b.fr' }]
]);
assert.equal(resolveMemberDisplayNameByUid('u1', users, 'Bernard Claire'), 'Claire BERNARD');
assert.equal(resolveMemberDisplayNameByUid('u2', users, 'Martin Luc'), 'Luc MARTIN');
assert.equal(resolveMemberDisplayNameByUid(null, users, 'Pianiste invité'), 'Pianiste invité');

// 7. Alphabetical sorting by first name (Prénom NOM)
const sorted = [
  { firstName: 'Zoé', lastName: 'Albert', displayName: 'Zoé ALBERT' },
  { displayName: 'Martin Bernard' }, // legacy -> Bernard MARTIN
  { firstName: 'Alice', lastName: 'Zola', displayName: 'Alice ZOLA' }
].sort(compareMembersByFirstName);

assert.deepEqual(
  sorted.map(u => formatMemberDisplayName(u)),
  ['Alice ZOLA', 'Bernard MARTIN', 'Zoé ALBERT']
);

console.log('memberNameUtils self-check passed');
