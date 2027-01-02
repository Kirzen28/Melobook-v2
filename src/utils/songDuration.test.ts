import assert from 'node:assert/strict';
import {
  DEFAULT_SONG_DURATION,
  DEFAULT_SONG_DURATION_SECONDS,
  calculateSongAutoDuration,
  computeSetlistDurationSummary,
  fetchYouTubeDuration,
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

// 1. Missing duration returns empty string and 0s with isDefault=true (never auto-calculated or padded to 04:00)
const undefinedSong = {
  contentChordPro: sampleSong,
  tempo: 120,
  timeSignature: '4/4'
};
assert.equal(isSongDurationAuto(undefinedSong), true);
assert.equal(getSongDuration(undefinedSong), '');
assert.equal(DEFAULT_SONG_DURATION, '04:00');
assert.deepEqual(resolveSongDurationInfo(undefinedSong), {
  duration: '',
  isDefault: true,
  seconds: 0
});
assert.equal(isSongDurationDefault(undefinedSong), true);

// 2. Legacy durationMode='auto' without YouTube returns empty/0s undefined duration
assert.deepEqual(
  resolveSongDurationInfo({ ...undefinedSong, duration: '03:30', durationMode: 'auto' }),
  { duration: '', isDefault: true, seconds: 0 }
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

// 6b. Setlist duration summary excludes undefined songs instead of adding fake 4-min defaults
const definedSong = { ...undefinedSong, duration: '03:30', durationMode: 'custom' as const };
assert.deepEqual(computeSetlistDurationSummary([]), {
  totalSeconds: 0,
  isApproximate: false,
  label: ''
});
assert.deepEqual(computeSetlistDurationSummary([{ song: undefinedSong }]), {
  totalSeconds: 0,
  isApproximate: true,
  label: '—'
});
assert.deepEqual(computeSetlistDurationSummary([{ song: definedSong }]), {
  totalSeconds: 210,
  isApproximate: false,
  label: '03:30'
});
assert.deepEqual(
  computeSetlistDurationSummary([{ song: definedSong }, { song: undefinedSong }]),
  { totalSeconds: 210, isApproximate: true, label: '~03:30' }
);
assert.deepEqual(
  computeSetlistDurationSummary([{ song: definedSong }, { song: undefinedSong, overrideDuration: '05:00' }]),
  { totalSeconds: 510, isApproximate: false, label: '08:30' }
);

// 7. fetchYouTubeDuration caches API success, falls back to YT.Player on 404, and cleans up
async function testFetchYouTubeDuration() {
  const origFetch = globalThis.fetch;
  const origWindow = (globalThis as any).window;
  const origDocument = (globalThis as any).document;

  try {
    let fetchCalls = 0;
    let destroyed = 0;
    let removed = 0;
    const fakeBody = {
      appendChild: (node: any) => node,
    };
    (globalThis as any).document = {
      body: fakeBody,
      createElement: () => ({
        style: { cssText: '' },
        appendChild: () => {},
        remove: () => { removed += 1; }
      }),
      querySelector: () => null,
      head: { appendChild: () => {} }
    };

    (globalThis as any).window = { addEventListener: () => {} };

    // Case A: API succeeds and second call hits cache
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return {
        ok: true,
        json: async () => ({ ok: true, seconds: 213, formatted: '03:33' })
      } as Response;
    }) as typeof fetch;

    const r1 = await fetchYouTubeDuration('https://www.youtube.com/watch?v=AAAAAAAAAAA');
    const r2 = await fetchYouTubeDuration('https://youtu.be/AAAAAAAAAAA');
    assert.deepEqual(r1, { seconds: 213, formatted: '03:33' });
    assert.deepEqual(r2, { seconds: 213, formatted: '03:33' });
    assert.equal(fetchCalls, 1);

    // Case B: API returns 404 (bot block) -> falls back to YT.Player
    globalThis.fetch = (async () => ({ ok: false, status: 404 } as Response)) as typeof fetch;
    (globalThis as any).window = {
      YT: {
        Player: class {
          getDuration() {
            return 279;
          }
          destroy() {
            destroyed += 1;
          }
          constructor(_el: unknown, opts: any) {
            queueMicrotask(() => opts.events.onReady({ target: this }));
          }
        }
      }
    };

    const r3 = await fetchYouTubeDuration('https://www.youtube.com/watch?v=BBBBBBBBBBB');
    assert.deepEqual(r3, { seconds: 279, formatted: '04:39' });
    assert.equal(destroyed, 1);
    assert.equal(removed, 1);

    // Case C: Both API and IFrame fail -> returns null without throwing or caching failure
    let shouldFail = true;
    (globalThis as any).window = {
      YT: {
        Player: class {
          getDuration() {
            return 185;
          }
          destroy() {
            destroyed += 1;
          }
          constructor(_el: unknown, opts: any) {
            queueMicrotask(() => {
              if (shouldFail) {
                opts.events.onError();
              } else {
                opts.events.onReady({ target: this });
              }
            });
          }
        }
      }
    };

    const r4 = await fetchYouTubeDuration('https://www.youtube.com/watch?v=CCCCCCCCCCC');
    assert.equal(r4, null);
    shouldFail = false;
    const r5 = await fetchYouTubeDuration('https://www.youtube.com/watch?v=CCCCCCCCCCC');
    assert.deepEqual(r5, { seconds: 185, formatted: '03:05' });
  } finally {
    globalThis.fetch = origFetch;
    (globalThis as any).window = origWindow;
    (globalThis as any).document = origDocument;
  }
}

// 8. Auto duration estimation is disabled when no BPM is provided
assert.equal(calculateSongAutoDuration('[C]Ligne un [G]ligne deux', undefined, '4/4'), null);
assert.equal(calculateSongAutoDuration('[C]Ligne un [G]ligne deux', 0, '4/4'), null);
assert.notEqual(calculateSongAutoDuration('[C]Ligne un [G]ligne deux', 120, '4/4'), null);

await testFetchYouTubeDuration();
console.log('songDuration tests passed');

