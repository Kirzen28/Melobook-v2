import assert from 'node:assert/strict';
import {
  PIANO_DISPLAY_OPTIONS,
  detectChord,
  formatPianoKeyLabel,
  formatPianoTonalityLabel,
} from './pianoAudio';
import { sanitizePianoNoteDisplay } from './personalMusicSettings';

// Options include all 4 song notation modes + 'none'
assert.deepEqual(
  PIANO_DISPLAY_OPTIONS.map((o) => o.value),
  ['standard', 'latin', 'roman', 'nashville', 'none']
);

// Key labels in standard & latin
assert.equal(formatPianoKeyLabel(0, 'standard'), 'C');
assert.equal(formatPianoKeyLabel(1, 'standard'), 'C#');
assert.equal(formatPianoKeyLabel(0, 'latin'), 'Do');
assert.equal(formatPianoKeyLabel(2, 'latin'), 'Ré');
assert.equal(formatPianoKeyLabel(0, 'none'), '');

// Roman & Nashville fallback to Do major (0) when no tonality is selected
assert.equal(formatPianoKeyLabel(0, 'roman', null, 'major'), 'I');
assert.equal(formatPianoKeyLabel(2, 'roman', null, 'major'), 'ii');
assert.equal(formatPianoKeyLabel(7, 'roman', null, 'major'), 'V');
assert.equal(formatPianoKeyLabel(2, 'nashville', null, 'major'), '2m');
assert.equal(formatPianoKeyLabel(5, 'nashville', null, 'major'), '4');

// Roman & Nashville shift relative to active tonality (e.g., G major = 7, A minor = 9)
assert.equal(formatPianoKeyLabel(7, 'roman', 7, 'major'), 'I');
assert.equal(formatPianoKeyLabel(2, 'roman', 7, 'major'), 'V');
assert.equal(formatPianoKeyLabel(9, 'roman', 9, 'minor_nat'), 'i');
assert.equal(formatPianoKeyLabel(0, 'roman', 9, 'minor_nat'), 'bIII');
assert.equal(formatPianoKeyLabel(2, 'nashville', 9, 'minor_nat'), '4m');

// Tonality button & picker labels adapt to mode
assert.equal(formatPianoTonalityLabel(null, false, 'standard'), 'Aucune');
assert.equal(formatPianoTonalityLabel(7, false, 'standard'), 'G');
assert.equal(formatPianoTonalityLabel(9, true, 'standard'), 'Am');
assert.equal(formatPianoTonalityLabel(7, false, 'latin'), 'Sol');
assert.equal(formatPianoTonalityLabel(9, true, 'latin'), 'Lam');
assert.equal(formatPianoTonalityLabel(1, false, 'standard', { latin: 'Réb', anglo: 'Db' }), 'Db');
assert.equal(formatPianoTonalityLabel(1, false, 'latin', { latin: 'Réb', anglo: 'Db' }), 'Réb');
assert.equal(formatPianoTonalityLabel(7, false, 'roman'), 'Sol (I)');
assert.equal(formatPianoTonalityLabel(9, true, 'roman'), 'Lam (i)');
assert.equal(formatPianoTonalityLabel(7, false, 'nashville'), 'Sol (1)');
assert.equal(formatPianoTonalityLabel(9, true, 'nashville'), 'Lam (1m)');
assert.equal(formatPianoTonalityLabel(0, false, 'none'), 'Do • C');

// Chord readout adapts to mode
assert.ok(detectChord([60, 64, 67], 'standard')?.startsWith('C Majeur'));
assert.ok(detectChord([60, 64, 67], 'latin')?.startsWith('Do Majeur'));
assert.ok(detectChord([60, 64, 67], 'roman', 0, 'major')?.startsWith('I (Do) Majeur'));

// Sanitization checks
assert.equal(sanitizePianoNoteDisplay('roman'), 'roman');
assert.equal(sanitizePianoNoteDisplay('none'), 'none');
assert.equal(sanitizePianoNoteDisplay('invalid'), 'latin');
assert.equal(sanitizePianoNoteDisplay(undefined), 'latin');

console.log('pianoAudio.test.ts passed');
