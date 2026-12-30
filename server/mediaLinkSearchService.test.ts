import assert from 'node:assert/strict';
import {
  extractSpotifyCandidates,
  parseReccoBeatsSpotifyCandidates,
  parseYouTubeSearchHtml,
  sanitizeSpotifyUrl,
  sanitizeYouTubeVideoUrl,
} from './mediaLinkSearchService';

// YouTube URL validation
assert.deepEqual(sanitizeYouTubeVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=abc'), {
  id: 'dQw4w9WgXcQ',
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
});
assert.deepEqual(sanitizeYouTubeVideoUrl('https://youtu.be/dQw4w9WgXcQ'), {
  id: 'dQw4w9WgXcQ',
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
});
assert.equal(sanitizeYouTubeVideoUrl('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
assert.equal(sanitizeYouTubeVideoUrl('javascript:alert(1)'), null);

// Spotify URL validation
assert.deepEqual(
  sanitizeSpotifyUrl('https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC?si=123'),
  {
    id: '4uLU6hMCjMI75M1A2tKUQC',
    kind: 'track',
    url: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
  }
);
assert.deepEqual(
  sanitizeSpotifyUrl('https://open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3'),
  {
    id: '1DFixLWuPkv3KT3TnV35m3',
    kind: 'album',
    url: 'https://open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3',
  }
);
assert.equal(sanitizeSpotifyUrl('http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'), null);
assert.equal(sanitizeSpotifyUrl('https://evil-spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'), null);

// YouTube ytInitialData HTML parser + deduplication
const sampleYtHtml = `<script>var ytInitialData = {"contents":{"twoColumnSearchResultsRenderer":{"primaryContents":{"sectionListRenderer":{"contents":[{"itemSectionRenderer":{"contents":[{"videoRenderer":{"videoId":"abcDEF12345","title":{"runs":[{"text":"Mon Chant Live"}]},"ownerText":{"runs":[{"text":"Groupe Louange"}]},"lengthText":{"simpleText":"5:12"}}},{"videoRenderer":{"videoId":"abcDEF12345","title":{"runs":[{"text":"Doublon"}]},"ownerText":{"runs":[{"text":"Groupe"}]}}},{"videoRenderer":{"videoId":"xyz98765432","title":{"simpleText":"Version Studio"},"longBylineText":{"runs":[{"text":"Artiste"}]}}}]}}]}}}}};</script>`;
const parsedYt = parseYouTubeSearchHtml(sampleYtHtml, 5);
assert.equal(parsedYt.length, 2);
assert.equal(parsedYt[0].url, 'https://www.youtube.com/watch?v=abcDEF12345');
assert.equal(parsedYt[0].title, 'Mon Chant Live');
assert.equal(parsedYt[0].channel, 'Groupe Louange');
assert.equal(parsedYt[0].duration, '5:12');
assert.equal(parsedYt[1].id, 'xyz98765432');

// Spotify extraction prioritizes url_citation and tracks over albums, deduplicates & ignores unsafe URLs
const spotifyCandidates = extractSpotifyCandidates(
  [
    { url: 'https://open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3', title: 'Album Test | Spotify' },
    { url: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=xyz', title: 'Chant Test | Spotify' },
    { url: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', title: 'Doublon | Spotify' },
    { url: 'https://malicious.site/track/4uLU6hMCjMI75M1A2tKUQC', title: 'Bad' },
  ],
  'Autre lien : https://open.spotify.com/track/7ouMYWpwJ422jRcDASZB7P',
  5
);
assert.equal(spotifyCandidates.length, 3);
assert.equal(spotifyCandidates[0].kind, 'track');
assert.equal(spotifyCandidates[0].hintTitle, 'Chant Test');
assert.equal(spotifyCandidates[1].id, '7ouMYWpwJ422jRcDASZB7P');
assert.equal(spotifyCandidates[2].kind, 'album');

// ReccoBeats Spotify parser validates URLs, deduplicates, and ranks exact artist/title above karaoke
const rbCandidates = parseReccoBeatsSpotifyCandidates(
  {
    content: [
      {
        trackTitle: 'A Casa É Sua (Made Popular By Casa Worship) [Karaoke Version]',
        artists: [{ name: 'Party Tyme Karaoke' }],
        href: 'https://open.spotify.com/track/1fYJqbEjTs3uEP3zNztnsJ',
      },
      {
        trackTitle: 'A Casa É Sua',
        artists: [{ name: 'Casa Worship' }],
        href: 'https://open.spotify.com/track/1OGtusmbhssNPdnDxqol0P',
      },
      {
        trackTitle: 'Doublon',
        artists: [{ name: 'Casa Worship' }],
        href: 'https://open.spotify.com/track/1OGtusmbhssNPdnDxqol0P?si=xyz',
      },
      {
        trackTitle: 'Bad URL',
        artists: [{ name: 'Attacker' }],
        href: 'https://evil.example/track/1OGtusmbhssNPdnDxqol0P',
      },
    ],
  },
  'A Casa E Sua Casa Worship',
  5
);
assert.equal(rbCandidates.length, 2);
assert.equal(rbCandidates[0].id, '1OGtusmbhssNPdnDxqol0P');
assert.equal(rbCandidates[0].hintArtist, 'Casa Worship');
assert.equal(rbCandidates[1].id, '1fYJqbEjTs3uEP3zNztnsJ');

console.log('mediaLinkSearchService tests passed');
