import assert from 'node:assert/strict';
import {
  DEFAULT_SONG_DURATION,
  DEFAULT_SONG_DURATION_SECONDS,
  getSongDuration,
  isSongDurationAuto,
  isSongDurationDefault,
  resolveSongDurationInfo
} from './chordUtils';

const sampleSong = `
{title: Test}
{tempo: 60}
{time: 4/4}
{start_of_verse: Couplet 1}
[C]Ligne un [G]ligne deux
[Am]Ligne trois [F]ligne quatre
{end_of_verse}
{start_of_chorus: Refrain}
[F]Refrain un [C]refrain deux
{end_of_chorus}
{chorus: label="Refrain" repeat="2"}
`;

// 1. Missing duration defaults to 04:00 (240s) with isDefault=true (never auto-calculated)
const undefinedSong = {
  contentChordPro: sampleSong,
  tempo: 120,
  timeSignature: '4/4'
};
assert.equal(isSongDurationAuto(undefinedSong), true);
assert.equal(getSongDuration(undefinedSong), DEFAULT_SONG_DURATION);
assert.equal(DEFAULT_SONG_DURATION, '04:00');
assert.deepEqual(resolveSongDurationInfo(undefinedSong), {
  duration: '04:00',
  isDefault: true,
  seconds: DEFAULT_SONG_DURATION_SECONDS
});
assert.equal(isSongDurationDefault(undefinedSong), true);

// 2. Legacy durationMode='auto' without YouTube falls back to 04:00 default
assert.deepEqual(
  resolveSongDurationInfo({ ...undefinedSong, duration: '03:30', durationMode: 'auto' }),
  { duration: '04:00', isDefault: true, seconds: 240 }
);

// 3. Auto mode preserves fetched YouTube duration when a valid YouTube link exists
assert.deepEqual(
  resolveSongDurationInfo({
    ...undefinedSong,
    youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    duration: '03:33',
    durationMode: 'auto'
  }),
  { duration: '03:33', isDefault: false, seconds: 213 }
);

// 4. Explicit custom duration is preserved and marked non-default
assert.deepEqual(
  resolveSongDurationInfo({ ...undefinedSong, duration: '04:15', durationMode: 'custom' }),
  { duration: '04:15', isDefault: false, seconds: 255 }
);
assert.equal(isSongDurationDefault({ ...undefinedSong, duration: '04:15', durationMode: 'custom' }), false);

// 5. ChordPro {duration:} directive is respected as defined duration
assert.deepEqual(
  resolveSongDurationInfo({ contentChordPro: '{title: X}\n{duration: 5:10}' }),
  { duration: '05:10', isDefault: false, seconds: 310 }
);

// 6. Setlist override duration overrides default and is marked non-default
assert.deepEqual(
  resolveSongDurationInfo(undefinedSong, '05:00'),
  { duration: '05:00', isDefault: false, seconds: 300 }
);

console.log('songDuration tests passed');
