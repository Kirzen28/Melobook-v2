import assert from 'node:assert/strict';
import {
  buildSongTranslationDocId,
  findTranslationForSongAndLanguage,
  getTranslationsForSong,
  normalizeTargetLangCode,
  sanitizeTranslationForFirestore,
  type AiSongTranslation
} from './aiTranslationUtils';

// 1. Language code normalization & deterministic doc IDs
assert.equal(normalizeTargetLangCode('Anglais'), 'EN');
assert.equal(normalizeTargetLangCode('Français'), 'FR');
assert.equal(normalizeTargetLangCode('Espagnol'), 'ES');
assert.equal(buildSongTranslationDocId('song-123', 'Anglais'), 'song-123__EN');

const longId = buildSongTranslationDocId('a'.repeat(200), 'Portugais');
assert.ok(longId.length <= 128);
assert.match(longId, /^[a-zA-Z0-9_-]+$/);

// 2. Firestore payload sanitization matches blueprint constraints and drops linkedSongId / undefined
const raw: AiSongTranslation = {
  sourceSongId: 'song-123',
  targetLanguage: 'Anglais',
  translatedTitle: 'Amazing Grace',
  linkedSongId: 'should-be-dropped',
  blocks: [
    {
      sectionTitle: 'x'.repeat(150),
      originalLines: ['l'.repeat(600)],
      translatedLines: ['t'.repeat(600)],
      sameSectionAsPrevious: undefined
    }
  ],
  updatedAt: 100
};
const clean = sanitizeTranslationForFirestore(raw, 'grp-1', 'uid-abc');
assert.equal(clean.id, 'song-123__EN');
assert.equal(clean.groupId, 'grp-1');
assert.equal(clean.targetLangCode, 'EN');
assert.equal(clean.blocks[0].sectionTitle.length, 100);
assert.equal(clean.blocks[0].originalLines[0].length, 500);
assert.equal(clean.blocks[0].translatedLines[0].length, 500);
assert.equal('sameSectionAsPrevious' in clean.blocks[0], false);
assert.equal('linkedSongId' in clean, false);

// 3. Multi-language lookup per song
const map: Record<string, AiSongTranslation> = {
  'song-123__EN': { ...raw, id: 'song-123__EN', targetLanguage: 'Anglais', targetLangCode: 'EN', updatedAt: 100 },
  'song-123__ES': { ...raw, id: 'song-123__ES', targetLanguage: 'Espagnol', targetLangCode: 'ES', updatedAt: 200 },
  'song-999__FR': { ...raw, id: 'song-999__FR', sourceSongId: 'song-999', targetLanguage: 'Français', targetLangCode: 'FR', updatedAt: 300 }
};
const forSong = getTranslationsForSong(map, 'song-123');
assert.deepEqual(forSong.map((t) => t.targetLangCode), ['ES', 'EN']);
assert.equal(findTranslationForSongAndLanguage(map, 'song-123', 'Anglais')?.id, 'song-123__EN');
assert.equal(findTranslationForSongAndLanguage(map, 'song-123', 'Allemand'), null);

console.log('aiTranslationUtils tests passed');
