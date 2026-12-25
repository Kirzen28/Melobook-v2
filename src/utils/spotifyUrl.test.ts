import assert from 'node:assert/strict';
import { normalizeSpotifyUrl } from './chordUtils';

assert.equal(
  normalizeSpotifyUrl('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc'),
  'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc'
);
assert.equal(
  normalizeSpotifyUrl('  open.spotify.com/album/123ABC  '),
  'https://open.spotify.com/album/123ABC'
);
assert.equal(
  normalizeSpotifyUrl('spotify:track:4uLU6hMCjMI75M1A2tKUQC'),
  'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
);
assert.equal(
  normalizeSpotifyUrl('https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC?utm_source=generator&theme=0'),
  'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
);
assert.equal(normalizeSpotifyUrl('javascript:alert(1)'), null);
assert.equal(normalizeSpotifyUrl('https://evil.example/spotify.com/track/123'), null);
assert.equal(normalizeSpotifyUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);
assert.equal(normalizeSpotifyUrl('   '), null);

console.log('spotifyUrl tests passed');
