import assert from 'node:assert/strict';
import {
  autoCorrelateVocalPitch,
  buildManualVocalProfile,
  buildVocalProfile,
  classifyVocalRange,
  formatVocalProfileSummary,
  freqToDetectedPitch,
  normalizeTessituraName,
  sanitizeVocalProfile,
  splitLegacyVocalRolesAndTessitura
} from './vocalRangeUtils';

// 1. Male voice classification with complete range
const baritone = classifyVocalRange('male', 43, 67); // G2 - G4
assert.equal(baritone?.voiceType, 'Baryton');
assert.equal(baritone?.spanSemitones, 24);
assert.equal(baritone?.isComplete, true);

const tenor = classifyVocalRange('male', 48, 72); // C3 - C5
assert.equal(tenor?.voiceType, 'Ténor');

const bass = classifyVocalRange('male', 40, 62); // E2 - D4
assert.equal(bass?.voiceType, 'Basse');

// 2. Female voice classification with lowest note only
const altoLowOnly = classifyVocalRange('female', 53, null); // F3
assert.equal(altoLowOnly?.voiceType, 'Alto');
assert.equal(altoLowOnly?.isComplete, false);
assert.equal(altoLowOnly?.spanSemitones, null);

const soprano = classifyVocalRange('female', 60, 84); // C4 - C6
assert.equal(soprano?.voiceType, 'Soprano');

// 3. Build & normalize inverted bounds safely
const normalizedProfile = buildVocalProfile('male', 65, 45);
assert.equal(normalizedProfile?.lowestMidi, 45);
assert.equal(normalizedProfile?.highestMidi, 65);
assert.equal(normalizedProfile?.lowestNote, 'La2');
assert.equal(normalizedProfile?.highestNote, 'Fa4');

// 4. Sanitize rejects malformed / inconsistent Firestore payloads and accepts manual tessitura
assert.equal(sanitizeVocalProfile({ gender: 'male', lowestMidi: 70, highestMidi: 50, voiceType: 'Ténor' }), null);
assert.equal(sanitizeVocalProfile({ gender: null, lowestMidi: null, highestMidi: null, voiceType: '' }), null);

const manualAlto = sanitizeVocalProfile({ gender: null, lowestMidi: null, highestMidi: null, voiceType: 'alto' });
assert.equal(manualAlto?.voiceType, 'Alto');
assert.equal(manualAlto?.gender, 'female');
assert.equal(manualAlto?.lowestMidi, null);

const manualSwitch = buildManualVocalProfile('Mezzo-soprano', normalizedProfile);
assert.equal(manualSwitch?.voiceType, 'Mezzo-soprano');
assert.equal(manualSwitch?.lowestMidi, null);
assert.equal(manualSwitch?.gender, 'female');

const manualSameType = buildManualVocalProfile('baryton', buildVocalProfile('male', 43, 67));
assert.equal(manualSameType?.lowestMidi, 43);
assert.equal(manualSameType?.highestMidi, 67);

assert.equal(normalizeTessituraName('tenor'), 'Ténor');
assert.equal(normalizeTessituraName('Chant Lead'), null);

// 5. Legacy migration separates roles from tessitura cleanly
const migrated = splitLegacyVocalRolesAndTessitura(['Chant Lead', 'Soprano', 'Chœur', 'Alto'], null);
assert.equal(migrated.migrated, true);
assert.deepEqual(migrated.vocalRoles, ['Chant Lead', 'Chœur']);
assert.equal(migrated.vocalProfile?.voiceType, 'Soprano');
assert.equal(migrated.vocalProfile?.gender, 'female');

const migratedWithExisting = splitLegacyVocalRolesAndTessitura(['Direction / Lead', 'Ténor'], normalizedProfile);
assert.equal(migratedWithExisting.migrated, true);
assert.deepEqual(migratedWithExisting.vocalRoles, ['Direction / Lead']);
assert.equal(migratedWithExisting.vocalProfile?.lowestMidi, 45);

const cleanRolesOnly = splitLegacyVocalRolesAndTessitura(['Chant Lead', 'Chœur'], null);
assert.equal(cleanRolesOnly.migrated, false);
assert.deepEqual(cleanRolesOnly.vocalRoles, ['Chant Lead', 'Chœur']);
assert.equal(cleanRolesOnly.vocalProfile, null);

const validSummary = formatVocalProfileSummary(normalizedProfile);
assert.equal(validSummary.includes('La2 – Fa4'), true);
assert.equal(validSummary.includes('Homme'), true);

// 6. Frequency to MIDI conversion & synthetic sine wave autocorrelation check
const a4 = freqToDetectedPitch(440);
assert.equal(a4?.midi, 69);
assert.equal(a4?.anglo, 'A4');
assert.equal(a4?.cents, 0);

const sampleRate = 44100;
const testFreq = 196; // G3
const buffer = new Float32Array(2048);
for (let i = 0; i < buffer.length; i++) {
  buffer[i] = 0.5 * Math.sin((2 * Math.PI * testFreq * i) / sampleRate);
}
const detectedFreq = autoCorrelateVocalPitch(buffer, sampleRate);
assert.ok(Math.abs(detectedFreq - testFreq) < 2, `Expected ~196 Hz, got ${detectedFreq}`);

console.log('vocalRangeUtils tests passed');
