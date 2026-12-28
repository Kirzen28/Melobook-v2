import assert from 'node:assert/strict';
import { estimateSongDurationSeconds } from './durationEstimator';

assert.equal(estimateSongDurationSeconds({ contentChordPro: '' }), 0, 'empty content returns 0');
assert.equal(
  estimateSongDurationSeconds({ contentChordPro: '{title: Test}\n# comment only\n{key: C}' }),
  0,
  'directives/comments only returns 0'
);

const sampleLyrics = Array.from({ length: 32 }, (_, i) => `[G]Ligne de louange numero ${i + 1}`).join('\n');
const slow = estimateSongDurationSeconds({ contentChordPro: sampleLyrics, tempo: 65 });
const fast = estimateSongDurationSeconds({ contentChordPro: sampleLyrics, tempo: 130 });
assert.ok(slow > fast, 'slower tempo must estimate longer duration than faster tempo');
assert.equal(slow % 15, 0, 'estimate must be rounded to 15s');
assert.equal(fast % 15, 0, 'estimate must be rounded to 15s');

const shortSong = estimateSongDurationSeconds({ contentChordPro: '[C]Amen', tempo: 120 });
assert.equal(shortSong, 60, 'very short song clamps to minimum 60s');

const hugeSong = estimateSongDurationSeconds({
  contentChordPro: Array.from({ length: 200 }, (_, i) => `[D]Ligne tres longue ${i}`).join('\n'),
  tempo: 60,
});
assert.equal(hugeSong, 600, 'very long song clamps to maximum 600s');

const withChordsOnly = estimateSongDurationSeconds({
  contentChordPro: '[G] [D] [Em] [C]\n[G]Chantez au Seigneur\n[D] [C]',
  tempo: 80,
});
assert.ok(withChordsOnly >= 60, 'chord-only lines contribute and clamp properly');

console.log('durationEstimator self-check passed');
