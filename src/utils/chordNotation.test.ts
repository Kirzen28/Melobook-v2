import assert from 'node:assert/strict';
import { transposeChord } from './chordUtils';

// Standard & Latin
assert.equal(transposeChord('G', 0, 'standard'), 'G');
assert.equal(transposeChord('G', 0, 'latin'), 'Sol');
assert.equal(transposeChord('Am7/E', 2, 'latin'), 'Sim7/Fa#');

// Roman numerals in Major key (G)
assert.equal(transposeChord('G', 0, 'roman', 'G'), 'I');
assert.equal(transposeChord('Am7', 0, 'roman', 'G'), 'ii7');
assert.equal(transposeChord('Bm', 0, 'roman', 'G'), 'iii');
assert.equal(transposeChord('Cadd9', 0, 'roman', 'G'), 'IVadd9');
assert.equal(transposeChord('Dsus4', 0, 'roman', 'G'), 'Vsus4');
assert.equal(transposeChord('Em', 0, 'roman', 'G'), 'vi');
assert.equal(transposeChord('F#dim', 0, 'roman', 'G'), 'vii°');
assert.equal(transposeChord('G/B', 0, 'roman', 'G'), 'I/III');
assert.equal(transposeChord('D/F#', 0, 'roman', 'G'), 'V/VII');
assert.equal(transposeChord('F', 0, 'roman', 'G'), 'bVII');

// Nashville numbers in Major key (G)
assert.equal(transposeChord('G', 0, 'nashville', 'G'), '1');
assert.equal(transposeChord('Am7', 0, 'nashville', 'G'), '2m7');
assert.equal(transposeChord('Bm', 0, 'nashville', 'G'), '3m');
assert.equal(transposeChord('Cadd9', 0, 'nashville', 'G'), '4add9');
assert.equal(transposeChord('Dsus4', 0, 'nashville', 'G'), '5sus4');
assert.equal(transposeChord('Em', 0, 'nashville', 'G'), '6m');
assert.equal(transposeChord('G/B', 0, 'nashville', 'G'), '1/3');
assert.equal(transposeChord('D/F#', 0, 'nashville', 'G'), '5/7');
assert.equal(transposeChord('F', 0, 'nashville', 'G'), 'b7');

// Minor key -> Relative major (Am => C major)
assert.equal(transposeChord('Am', 0, 'roman', 'Am'), 'vi');
assert.equal(transposeChord('C', 0, 'roman', 'Am'), 'I');
assert.equal(transposeChord('F', 0, 'roman', 'Am'), 'IV');
assert.equal(transposeChord('G', 0, 'roman', 'Am'), 'V');
assert.equal(transposeChord('Am', 0, 'nashville', 'Am'), '6m');
assert.equal(transposeChord('C', 0, 'nashville', 'Am'), '1');
assert.equal(transposeChord('Dm7', 0, 'nashville', 'Am'), '2m7');
assert.equal(transposeChord('E7', 0, 'nashville', 'Am'), '37');

// Transposition + Capo preserves degrees when reference key is shifted accordingly
assert.equal(transposeChord('C', 2, 'roman', transposeChord('G', 2, 'standard')), 'IV');
assert.equal(transposeChord('C', -2, 'nashville', transposeChord('G', -2, 'standard')), '4');

// Without keyContext (e.g. key badges), falls back to standard note name
assert.equal(transposeChord('G', 0, 'roman'), 'G');
assert.equal(transposeChord('G', 2, 'nashville'), 'A');

console.log('chordNotation self-check passed');
