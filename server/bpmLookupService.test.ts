import assert from 'node:assert/strict';
import {
  clampValidBpm,
  computeMatchScore,
  evaluateMatch,
  extractExplicitBpmFromText,
  filterAndRankBpmCandidates,
  mergeAndRankBpmCandidates,
  parseSongBpmSearchHtml,
} from './bpmLookupService';

// BPM validation bounds
assert.equal(clampValidBpm(0), null);
assert.equal(clampValidBpm(29), null);
assert.equal(clampValidBpm(261), null);
assert.equal(clampValidBpm(78.4), 78);
assert.equal(clampValidBpm('140'), 140);
assert.equal(clampValidBpm('fast'), null);

// Explicit BPM regex extraction
assert.equal(extractExplicitBpmFromText('Tempo : 136 bpm en La'), 136);
assert.equal(extractExplicitBpmFromText('Vitesse 78 noires / min'), 78);
assert.equal(extractExplicitBpmFromText('Aucun tempo ici 2024'), null);

// Regression test: "A Danzar" by "Barak" must match "Danzar" by "Barak", NOT "Por você" by "Barão Vermelho"
const goodEval = evaluateMatch('A Danzar', 'Barak', 'Danzar', 'Barak');
assert.equal(goodEval.titleMatched, true);
assert.equal(goodEval.artistMatched, true);

const badEval = evaluateMatch('A Danzar', 'Barak', 'Por você', 'Barão Vermelho');
assert.equal(badEval.titleMatched, false);
assert.equal(badEval.artistMatched, false);

const filtered = filterAndRankBpmCandidates(
  [
    { bpm: 136, title: 'Por você', artist: 'Barão Vermelho', source: 'Deezer', score: badEval.score, titleMatched: badEval.titleMatched, artistMatched: badEval.artistMatched },
    { bpm: 140, title: 'Danzar', artist: 'Barak', source: 'SongBPM', score: goodEval.score, titleMatched: goodEval.titleMatched, artistMatched: goodEval.artistMatched },
  ],
  true
);
assert.equal(filtered.length, 1);
assert.equal(filtered[0].title, 'Danzar');
assert.equal(filtered[0].bpm, 140);

// Empty valid result when only wrong song came back
const rejectedAll = filterAndRankBpmCandidates(
  [
    { bpm: 136, title: 'Por você', artist: 'Barão Vermelho', source: 'Deezer', score: 0, titleMatched: false, artistMatched: false },
  ],
  true
);
assert.equal(rejectedAll.length, 0);

// SongBPM HTML card parser
const sampleCardHtml = `
  <a href="/@barak/danzar-lrovw">
    <div><p class="text-sm"> Barak </p><p class="text-lg"> Danzar </p></div>
    <div><span>BPM</span><span class="font-bold"> 140 </span></div>
  </a>
`;
const parsedCards = parseSongBpmSearchHtml(sampleCardHtml, 'A Danzar', 'Barak');
assert.equal(parsedCards.length, 1);
assert.equal(parsedCards[0].bpm, 140);
assert.equal(parsedCards[0].artist, 'Barak');
assert.equal(parsedCards[0].title, 'Danzar');
assert.equal(parsedCards[0].source, 'SongBPM');
assert.equal(parsedCards[0].titleMatched, true);
assert.equal(parsedCards[0].artistMatched, true);

// Dedup keeps distinct BPMs (78 vs 156) and same BPM across different sources
const exactScore = computeMatchScore('Célébrez Jésus', 'Don Moen', 'Celebrez Jesus', 'Don Moen');
const partialScore = computeMatchScore('Célébrez Jésus', 'Don Moen', 'Celebrate Jesus Mix', 'Other');
assert.ok(exactScore > partialScore, `expected ${exactScore} > ${partialScore}`);

const merged = mergeAndRankBpmCandidates([
  { bpm: 78, title: 'Celebrate Jesus', artist: 'Don Moen', source: 'Deezer', score: 90 },
  { bpm: 78, title: 'Celebrate Jesus (Live)', artist: 'Don Moen', source: 'Deezer', score: 110 },
  { bpm: 156, title: 'Celebrate Jesus', artist: 'Don Moen', source: 'Deezer', score: 100 },
  { bpm: 78, title: 'Celebrate Jesus', artist: 'Don Moen', source: 'AcousticBrainz', score: 85 },
]);
assert.equal(merged.length, 3);
assert.equal(merged[0].title, 'Celebrate Jesus (Live)');
assert.equal(merged[1].bpm, 156);
assert.equal(merged[2].source, 'AcousticBrainz');

console.log('bpmLookupService tests passed');
