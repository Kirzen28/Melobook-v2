import assert from 'node:assert/strict';
import {
  buildLocalSongFromExtractedText,
  computeChordProStats,
  convertPlainTextToChordPro,
  isChordLine,
  reconstructLinesFromPdfItems,
} from './pdfToSongUtils';

// 1. Chord line detection (English + Latin notation)
assert.equal(isChordLine('G   C   Em7   D/F#'), true);
assert.equal(isChordLine('Sol  Do  Lam  Ré'), true);
assert.equal(isChordLine('Voici les paroles de la chanson'), false);

// 2. Coordinate reconstruction preserves vertical order and horizontal spacing
const reconstructed = reconstructLinesFromPdfItems([
  { str: 'C', x: 100, y: 700, width: 8, height: 11 },
  { str: 'G', x: 10, y: 700, width: 8, height: 11 },
  { str: 'Voici la lumière', x: 10, y: 685, width: 120, height: 11 },
]);
assert.equal(reconstructed.length, 2);
assert.ok(reconstructed[0].startsWith('G'));
assert.ok(reconstructed[0].indexOf('C') > reconstructed[0].indexOf('G') + 4);
assert.equal(reconstructed[1], 'Voici la lumière');

// 3. Chords over lyrics merge into inline ChordPro
const merged = convertPlainTextToChordPro('G        C\nVoici la lumière');
assert.equal(merged, '[G]Voici la [C]lumière');

// 4. Full local song extraction handles metadata, sections, Latin chords, and CCLI
const sampleText = [
  'Seigneur Tu Es Grand',
  'Groupe Louange',
  'Key: G | 76 BPM | 4/4',
  '',
  'Couplet 1',
  'G        C',
  'Dans Ta maison je chante',
  '',
  'Refrain',
  'Sol      Ré',
  'Tu es le Roi des rois',
  'CCLI: 1234567',
  '© 2025 Melobook Test',
].join('\n');

const song = buildLocalSongFromExtractedText(sampleText, 'fallback.pdf', 42);
assert.equal(song.title, 'Seigneur Tu Es Grand');
assert.equal(song.artist, 'Groupe Louange');
assert.equal(song.key, 'G');
assert.equal(song.tempo, 76);
assert.equal(song.timeSignature, '4/4');
assert.equal(song.ccli, '1234567');
assert.ok(song.contentChordPro.includes('{c: Couplet 1}'));
assert.ok(song.contentChordPro.includes('{soc}'));
assert.ok(song.contentChordPro.includes('{eoc}'));
assert.ok(song.contentChordPro.includes('[G]'));
assert.ok(song.contentChordPro.includes('[D]'));
assert.equal(song.stats.chords >= 4, true);

// 5. Scanned/empty PDF emits clear warning
const emptySong = buildLocalSongFromExtractedText('', 'scan.pdf', 5);
assert.equal(emptySong.title, 'scan');
assert.ok(emptySong.warnings.some((w) => w.includes('IA Gemini')));

const stats = computeChordProStats('{c: Couplet 1}\n[C]Ligne [G]une\n{soc}\n[F]Refrain\n{eoc}');
assert.deepEqual(stats, { sections: 2, lines: 2, chords: 3 });

console.log('pdfToSongUtils.test.ts: PASS');
