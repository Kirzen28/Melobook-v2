import assert from 'node:assert/strict';
import {
  DEFAULT_INSTRUMENTS,
  DEFAULT_VOCAL_ROLES,
  DEFAULT_VOICE_TYPES,
  applySkillMutationsToList,
  applySkillsMutationToProfile,
  sanitizeMemberSkillsConfig
} from './memberSkillsUtils';

// 1. Default fallback when raw config is missing or malformed
const fallback = sanitizeMemberSkillsConfig(null);
assert.deepEqual(fallback.instruments, DEFAULT_INSTRUMENTS);
assert.deepEqual(fallback.vocalRoles, DEFAULT_VOCAL_ROLES);
assert.deepEqual(fallback.voiceTypes, DEFAULT_VOICE_TYPES);

// 2. Deduplication (case-insensitive) & trimming while preserving explicit empty array
const deduped = sanitizeMemberSkillsConfig({
  instruments: ['  Piano  ', 'piano', '', 'Basse'],
  vocalRoles: [],
  voiceTypes: ['  Soprano ', 'soprano', 'Contralto', 'A'.repeat(50)]
});
assert.deepEqual(deduped.instruments, ['Piano', 'Basse']);
assert.deepEqual(deduped.vocalRoles, []);
assert.deepEqual(deduped.voiceTypes, ['Soprano', 'Contralto', 'A'.repeat(40)]);

// 2b. Tessituras are stripped from vocalRoles config while preserving functional roles
const strippedTessituras = sanitizeMemberSkillsConfig({
  instruments: ['Piano'],
  vocalRoles: ['Chant Lead', 'Soprano', 'Alto', 'Chœur', 'Ténor']
});
assert.deepEqual(strippedTessituras.vocalRoles, ['Chant Lead', 'Chœur']);

const onlyLegacyTessituras = sanitizeMemberSkillsConfig({
  instruments: ['Piano'],
  vocalRoles: ['Soprano', 'Alto']
});
assert.deepEqual(onlyLegacyTessituras.vocalRoles, DEFAULT_VOCAL_ROLES);

// 3. Renaming updates existing member profile and deduplicates collision
const renamed = applySkillMutationsToList(
  ['Piano / Clavier', 'Clavier', 'Basse'],
  [{ from: 'piano / clavier', to: 'Clavier' }],
  [],
  20
);
assert.equal(renamed.changed, true);
assert.deepEqual(renamed.next, ['Clavier', 'Basse']);

// 4. Deletion removes matching skill case-insensitively and preserves custom ones
const deleted = applySkillsMutationToProfile(
  ['Batterie', 'Accordéon'],
  ['Soprano', 'Chant Lead'],
  {
    instrumentDeletions: ['batterie'],
    vocalRoleRenames: [{ from: 'Chant Lead', to: 'Lead Vocal' }],
    vocalRoleDeletions: ['soprano']
  }
);
assert.equal(deleted.changed, true);
assert.deepEqual(deleted.instruments, ['Accordéon']);
assert.deepEqual(deleted.vocalRoles, ['Lead Vocal']);

// 4b. Voice type rename preserves range/gender; deletion clears vocalProfile
const renamedVoiceType = applySkillsMutationToProfile(
  [],
  [],
  { voiceTypeRenames: [{ from: 'soprano', to: 'Soprano 1' }] },
  {
    gender: 'female',
    lowestMidi: 60,
    lowestNote: 'Do4',
    highestMidi: 84,
    highestNote: 'Do6',
    voiceType: 'Soprano'
  }
);
assert.equal(renamedVoiceType.changed, true);
assert.equal(renamedVoiceType.vocalProfileChanged, true);
assert.equal(renamedVoiceType.vocalProfile?.voiceType, 'Soprano 1');
assert.equal(renamedVoiceType.vocalProfile?.lowestMidi, 60);

const deletedVoiceType = applySkillsMutationToProfile(
  [],
  [],
  { voiceTypeDeletions: ['alto'] },
  {
    gender: 'female',
    lowestMidi: 53,
    lowestNote: 'Fa3',
    highestMidi: 77,
    highestNote: 'Fa5',
    voiceType: 'Alto'
  }
);
assert.equal(deletedVoiceType.changed, true);
assert.equal(deletedVoiceType.vocalProfileChanged, true);
assert.equal(deletedVoiceType.vocalProfile, null);

// 5. No-op returns changed: false
const unchanged = applySkillMutationsToList(['Guitare acoustique'], [], ['Batterie'], 20);
assert.equal(unchanged.changed, false);
assert.deepEqual(unchanged.next, ['Guitare acoustique']);

console.log('memberSkillsUtils tests passed');
