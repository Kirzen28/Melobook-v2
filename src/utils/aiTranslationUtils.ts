import { Song } from '../types';
import { parseChordPro, detectSectionTypeFromTitle } from './chordUtils';
import { buildPresentationSlides } from './presentationUtils';
import { getLanguageMeta } from './languageUtils';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export interface AiTranslationBlock {
  sectionTitle: string;
  originalLines: string[];
  translatedLines: string[];
  sameSectionAsPrevious?: boolean;
}

export interface AiSongTranslation {
  id?: string;
  groupId?: string;
  sourceSongId: string;
  targetLanguage: string;
  targetLangCode?: string;
  translatedTitle: string;
  blocks: AiTranslationBlock[];
  linkedSongId?: string;
  updatedBy?: string;
  updatedAt: number;
}

const LEGACY_STORAGE_KEY = 'melobook_ai_translations_v1';
const STORAGE_PREFIX = 'melobook_ai_translations_v2_';

const MAX_BLOCKS = 40;
const MAX_LINES_PER_BLOCK = 120;
const MAX_LINE_LEN = 500;
const MAX_SECTION_TITLE_LEN = 100;
const MAX_TRANSLATED_TITLE_LEN = 240;
const MAX_LANGUAGE_LEN = 60;
const MAX_ID_LEN = 128;

export function normalizeTargetLangCode(targetLanguage: string): string {
  const rawCode = getLanguageMeta(targetLanguage).code || 'OTHER';
  const cleaned = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  return cleaned || 'OTHER';
}

export function buildSongTranslationDocId(
  sourceSongId: string,
  targetLanguageOrCode: string
): string {
  const langCode = normalizeTargetLangCode(targetLanguageOrCode);
  const safeSongId = sourceSongId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_ID_LEN - langCode.length - 2) || 'song';
  return `${safeSongId}__${langCode}`;
}

export function getTranslationStorageKey(groupId?: string | null): string {
  if (!groupId || !groupId.trim()) return LEGACY_STORAGE_KEY;
  return `${STORAGE_PREFIX}${groupId.trim().replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export function getTranslationKey(translation: AiSongTranslation): string {
  return (
    translation.id ||
    buildSongTranslationDocId(
      translation.sourceSongId,
      translation.targetLangCode || translation.targetLanguage
    )
  );
}

export function getTranslationsForSong(
  translations: Record<string, AiSongTranslation>,
  songId: string
): AiSongTranslation[] {
  return Object.values(translations)
    .filter((t) => t.sourceSongId === songId)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function findTranslationForSongAndLanguage(
  translations: Record<string, AiSongTranslation>,
  songId: string,
  targetLanguage: string
): AiSongTranslation | null {
  const targetCode = normalizeTargetLangCode(targetLanguage);
  const directId = buildSongTranslationDocId(songId, targetCode);
  if (translations[directId]) return translations[directId];
  return (
    Object.values(translations).find(
      (t) =>
        t.sourceSongId === songId &&
        normalizeTargetLangCode(t.targetLangCode || t.targetLanguage) === targetCode
    ) || null
  );
}

export function sanitizeTranslationForFirestore(
  translation: AiSongTranslation,
  groupId: string,
  updatedBy: string
): {
  id: string;
  groupId: string;
  sourceSongId: string;
  targetLanguage: string;
  targetLangCode: string;
  translatedTitle: string;
  blocks: AiTranslationBlock[];
  updatedBy: string;
} {
  const targetLanguage = (translation.targetLanguage || 'Français').trim().slice(0, MAX_LANGUAGE_LEN) || 'Français';
  const targetLangCode = normalizeTargetLangCode(translation.targetLangCode || targetLanguage);
  const safeSourceSongId = translation.sourceSongId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_ID_LEN) || 'song';
  const id = buildSongTranslationDocId(safeSourceSongId, targetLangCode);
  const translatedTitle = (translation.translatedTitle || '').trim().slice(0, MAX_TRANSLATED_TITLE_LEN) || 'Sans titre';

  const blocks: AiTranslationBlock[] = translation.blocks.slice(0, MAX_BLOCKS).map((b) => {
    const cleanBlock: AiTranslationBlock = {
      sectionTitle: (b.sectionTitle || 'Paroles').trim().slice(0, MAX_SECTION_TITLE_LEN) || 'Paroles',
      originalLines: b.originalLines.slice(0, MAX_LINES_PER_BLOCK).map((l) => String(l ?? '').slice(0, MAX_LINE_LEN)),
      translatedLines: b.translatedLines.slice(0, MAX_LINES_PER_BLOCK).map((l) => String(l ?? '').slice(0, MAX_LINE_LEN))
    };
    if (typeof b.sameSectionAsPrevious === 'boolean') {
      cleanBlock.sameSectionAsPrevious = b.sameSectionAsPrevious;
    }
    return cleanBlock;
  });

  return {
    id,
    groupId,
    sourceSongId: safeSourceSongId,
    targetLanguage,
    targetLangCode,
    translatedTitle,
    blocks,
    updatedBy: updatedBy.slice(0, MAX_ID_LEN)
  };
}

/**
 * Extrait les blocs de paroles (strophes) d'un chant en miroir exact de buildPresentationSlides
 * pour garantir l'alignement 1-à-1 des diapositives et lignes en projection bilingue.
 */
export function extractSongBlocksForTranslation(song: Song): AiTranslationBlock[] {
  const chordPro = song.contentChordPro || song.content || '';
  const parsed = parseChordPro(chordPro);
  const blocks: AiTranslationBlock[] = [];

  for (const section of parsed.sections) {
    const secTitle = (section.title || section.type || '').trim() || 'Paroles';
    const typeLower = (section.type || '').toLowerCase();

    if (section.blockKind === 'grid' || section.blockKind === 'tab' || typeLower === 'grid' || typeLower === 'tab') {
      continue;
    }

    if (
      ['solo', 'intro', 'outro', 'interlude', 'instrumental'].includes(typeLower) &&
      (!secTitle || /intro|solo|instru/i.test(secTitle))
    ) {
      const hasAnyLyrics = section.lines.some((l) =>
        l.type === 'lyrics' && l.items.some((it) => it.lyrics && it.lyrics.trim().length > 0)
      );
      if (!hasAnyLyrics) continue;
    }

    const stanzas: string[][] = [];
    let currentStanza: string[] = [];

    for (const l of section.lines) {
      if (l.type === 'empty') {
        if (currentStanza.length > 0) {
          stanzas.push(currentStanza);
          currentStanza = [];
        }
        continue;
      }

      if (l.type === 'comment' || l.type === 'comment_italic' || l.type === 'comment_box' || l.type === 'grid_row' || l.type === 'tab_row') {
        continue;
      }

      const text = l.items.map((it) => it.lyrics || '').join('').trim();
      if (text) {
        currentStanza.push(text);
      }
    }
    if (currentStanza.length > 0) {
      stanzas.push(currentStanza);
    }

    stanzas.forEach((stanzaLines, sIdx) => {
      blocks.push({
        sectionTitle: secTitle,
        originalLines: stanzaLines,
        translatedLines: stanzaLines.map(() => ''),
        sameSectionAsPrevious: sIdx > 0
      });
    });
  }

  if (blocks.length === 0) {
    const fallbackLines = chordPro
      .split('\n')
      .map((l) => l.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '').trim())
      .filter(Boolean);

    if (fallbackLines.length > 0) {
      blocks.push({
        sectionTitle: 'Paroles',
        originalLines: fallbackLines,
        translatedLines: fallbackLines.map(() => '')
      });
    }
  }

  return blocks;
}

/**
 * Construit les blocs d'édition à partir d'un chant principal et d'un chant traduit déjà lié.
 */
export function extractBlocksFromPairedSongs(
  primarySong: Song,
  secondarySong: Song
): AiTranslationBlock[] {
  const primaryBlocks = extractSongBlocksForTranslation(primarySong);
  const secondaryBlocks = extractSongBlocksForTranslation(secondarySong);

  return primaryBlocks.map((pBlock, idx) => {
    const sBlock = secondaryBlocks[idx];
    const translatedLines = pBlock.originalLines.map(
      (_, lIdx) => sBlock?.originalLines[lIdx] ?? ''
    );
    return {
      ...pBlock,
      sectionTitle: sBlock?.sectionTitle || pBlock.sectionTitle,
      translatedLines
    };
  });
}

/**
 * Reconstruit un texte ChordPro propre à partir des blocs traduits
 * pour que buildPresentationSlides & buildBilingualPresentationSlides alignent chaque slide.
 */
export function buildChordProFromTranslation(
  translatedTitle: string,
  blocks: AiTranslationBlock[]
): string {
  const lines: string[] = [];
  if (translatedTitle.trim()) {
    lines.push(`{title: ${translatedTitle.trim()}}`);
  }

  const tagMap: Record<string, string> = {
    verse: 'verse',
    chorus: 'chorus',
    bridge: 'bridge',
    pre_chorus: 'pre_chorus',
    intro: 'intro',
    outro: 'outro',
    solo: 'solo',
    interlude: 'interlude',
    instrumental: 'instrumental',
    tag: 'tag',
    finale: 'finale',
  };

  let openSectionTag: string | null = null;

  blocks.forEach((block, idx) => {
    const cleanSec = (block.sectionTitle || 'Paroles').trim();
    if (idx === 0 || !block.sameSectionAsPrevious) {
      if (openSectionTag) {
        lines.push(`{end_of_${openSectionTag}}`);
        openSectionTag = null;
      }
      if (lines.length > 0) lines.push('');
      const detected = detectSectionTypeFromTitle(cleanSec);
      const secTag = (detected.isKnown && tagMap[detected.type]) ? tagMap[detected.type] : 'verse';
      const escapedLabel = cleanSec.replace(/"/g, '\\"');
      lines.push(`{start_of_${secTag}: label="${escapedLabel}"}`);
      openSectionTag = secTag;
    } else {
      lines.push('');
    }

    const effectiveLines = block.translatedLines.some((l) => l.trim().length > 0)
      ? block.translatedLines
      : block.originalLines;

    effectiveLines.forEach((l) => {
      lines.push(l);
    });
  });

  if (openSectionTag) {
    lines.push(`{end_of_${openSectionTag}}`);
  }

  return lines.join('\n');
}

/**
 * Synchronise les blocs de traduction avec les lignes actuelles du chant source
 * (pour supprimer automatiquement les lignes supprimées dans l'éditeur de chant).
 */
export function syncTranslationWithSourceSong(
  sourceSong: Song,
  translation: AiSongTranslation
): AiSongTranslation {
  const currentBlocks = extractSongBlocksForTranslation(sourceSong);
  
  const syncedBlocks: AiTranslationBlock[] = currentBlocks.map((cBlock, bIdx) => {
    const oldBlock = translation.blocks[bIdx] || translation.blocks.find(b => b.sectionTitle.toLowerCase() === cBlock.sectionTitle.toLowerCase());
    
    const translatedLines = cBlock.originalLines.map((_, lIdx) => {
      if (oldBlock && oldBlock.translatedLines[lIdx] !== undefined) {
        return oldBlock.translatedLines[lIdx];
      }
      return '';
    });

    return {
      sectionTitle: cBlock.sectionTitle,
      originalLines: cBlock.originalLines,
      translatedLines,
      sameSectionAsPrevious: cBlock.sameSectionAsPrevious
    };
  });

  return {
    ...translation,
    blocks: syncedBlocks
  };
}

/**
 * Construit un objet Song virtuel utilisable directement par la projection bilingue.
 */
export function toVirtualTranslatedSong(
  sourceSong: Song,
  translation: AiSongTranslation
): Song {
  const synced = syncTranslationWithSourceSong(sourceSong, translation);
  try {
    if (JSON.stringify(synced.blocks) !== JSON.stringify(translation.blocks)) {
      saveAiTranslationToStorage(synced, synced.groupId);
    }
  } catch {}

  const id = getTranslationKey(synced);
  return {
    ...sourceSong,
    id: `ai_${id}`,
    title: synced.translatedTitle.trim() || `${sourceSong.title} (${synced.targetLanguage})`,
    language: synced.targetLanguage,
    contentChordPro: buildChordProFromTranslation(
      synced.translatedTitle,
      synced.blocks
    )
  };
}

export function getSavedAiTranslations(groupId?: string | null): Record<string, AiSongTranslation> {
  try {
    const key = getTranslationStorageKey(groupId);
    const raw = safeStorageGet(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
    // Rétrocompatibilité lecture seule avec l'ancien cache localStorage global (v1)
    if (groupId && key !== LEGACY_STORAGE_KEY) {
      const legacyRaw = safeStorageGet(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (legacyParsed && typeof legacyParsed === 'object') {
          const migrated: Record<string, AiSongTranslation> = {};
          Object.values(legacyParsed as Record<string, AiSongTranslation>).forEach((entry) => {
            if (!entry?.sourceSongId || !entry?.targetLanguage) return;
            const docId = buildSongTranslationDocId(entry.sourceSongId, entry.targetLangCode || entry.targetLanguage);
            migrated[docId] = {
              ...entry,
              id: docId,
              groupId,
              targetLangCode: normalizeTargetLangCode(entry.targetLangCode || entry.targetLanguage)
            };
          });
          return migrated;
        }
      }
    }
    return {};
  } catch {
    return {};
  }
}

export function replaceAiTranslationsInStorage(
  translations: Record<string, AiSongTranslation>,
  groupId?: string | null
): void {
  try {
    safeStorageSet(getTranslationStorageKey(groupId), JSON.stringify(translations));
  } catch {}
}

export function saveAiTranslationToStorage(
  translation: AiSongTranslation,
  groupId?: string | null
): Record<string, AiSongTranslation> {
  const effectiveGroupId = groupId || translation.groupId;
  const current = getSavedAiTranslations(effectiveGroupId);
  const langCode = normalizeTargetLangCode(translation.targetLangCode || translation.targetLanguage);
  const docId = translation.id || buildSongTranslationDocId(translation.sourceSongId, langCode);
  const normalized: AiSongTranslation = {
    ...translation,
    id: docId,
    groupId: effectiveGroupId || undefined,
    targetLangCode: langCode
  };
  const next = {
    ...current,
    [docId]: normalized
  };
  replaceAiTranslationsInStorage(next, effectiveGroupId);
  return next;
}

export function deleteAiTranslationFromStorage(
  translationIdOrSongId: string,
  groupId?: string | null
): Record<string, AiSongTranslation> {
  const current = getSavedAiTranslations(groupId);
  const next = { ...current };
  delete next[translationIdOrSongId];
  Object.keys(next).forEach((key) => {
    if (next[key]?.id === translationIdOrSongId) {
      delete next[key];
    }
  });
  replaceAiTranslationsInStorage(next, groupId);
  return next;
}

/**
 * Auto-vérification de l'alignement slide par slide entre original et traduction reconstruite.
 */
export function testAiTranslationAlignment(): boolean {
  const sampleSong: Song = {
    id: 'test-1',
    groupId: 'g-1',
    title: 'Amazing Grace',
    artist: 'Newton',
    key: 'G',
    tempo: 72,
    language: 'Anglais',
    contentChordPro:
      '{title: Amazing Grace}\n{c: Verse 1}\n[G]Amazing [G7]grace how [C]sweet the [G]sound\nThat [G]saved a wretch like [D]me\n\n[G]I once was [G7]lost but [C]now am [G]found\nWas [Em]blind but [D]now I [G]see'
  };

  const blocks = extractSongBlocksForTranslation(sampleSong);
  if (blocks.length !== 2) return false;
  blocks[0].translatedLines = ['Grâce infinie, quel doux son', 'Qui sauva un misérable comme moi'];
  blocks[1].translatedLines = ['Jadis perdu, je suis retrouvé', 'Aveugle hier, je vois aujourd’hui'];

  const translatedChordPro = buildChordProFromTranslation('Grâce infinie', blocks);
  const origSlides = buildPresentationSlides(sampleSong.contentChordPro, sampleSong.title, 3);
  const transSlides = buildPresentationSlides(translatedChordPro, 'Grâce infinie', 3);

  return (
    origSlides.length === transSlides.length &&
    origSlides[0].lines.length === transSlides[0].lines.length &&
    transSlides[0].lines[0] === 'Grâce infinie, quel doux son'
  );
}

export interface LinkedSongAlignment {
  pairKey: string;
  primarySongId: string;
  secondarySongId: string;
  primaryHash: string;
  secondaryHash: string;
  blocks: AiTranslationBlock[];
  updatedAt: number;
}

const LINKED_ALIGNMENT_STORAGE_KEY = 'melobook_linked_alignments_v1';

export function buildLinkedPairKey(primarySongId: string, secondarySongId: string): string {
  return `${primarySongId}__${secondarySongId}`;
}

export function hashSongLyrics(song: Song): string {
  const blocks = extractSongBlocksForTranslation(song);
  const normalized = blocks
    .map(b => `${b.sectionTitle}:${b.originalLines.join('|')}`)
    .join('||');
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function hasIdenticalLyricsStructure(primarySong: Song, secondarySong: Song): boolean {
  const pBlocks = extractSongBlocksForTranslation(primarySong);
  const sBlocks = extractSongBlocksForTranslation(secondarySong);
  if (pBlocks.length === 0 || pBlocks.length !== sBlocks.length) return false;
  return pBlocks.every((pb, idx) => pb.originalLines.length === sBlocks[idx].originalLines.length);
}

export function toVirtualAlignedLinkedSong(
  primarySong: Song,
  secondarySong: Song,
  alignedBlocks: AiTranslationBlock[]
): Song {
  const primaryBlocks = extractSongBlocksForTranslation(primarySong);
  const syncedBlocks: AiTranslationBlock[] = primaryBlocks.map((pBlock, bIdx) => {
    const aBlock = alignedBlocks[bIdx];
    return {
      sectionTitle: aBlock?.sectionTitle || pBlock.sectionTitle,
      originalLines: pBlock.originalLines,
      translatedLines: pBlock.originalLines.map((_, lIdx) => aBlock?.translatedLines?.[lIdx] ?? ''),
      sameSectionAsPrevious: pBlock.sameSectionAsPrevious
    };
  });

  return {
    ...secondarySong,
    contentChordPro: buildChordProFromTranslation(secondarySong.title, syncedBlocks)
  };
}

export function getSavedLinkedAlignments(): Record<string, LinkedSongAlignment> {
  try {
    const raw = safeStorageGet(LINKED_ALIGNMENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLinkedAlignmentToStorage(
  alignment: LinkedSongAlignment
): Record<string, LinkedSongAlignment> {
  const current = getSavedLinkedAlignments();
  const next = {
    ...current,
    [alignment.pairKey]: alignment
  };
  try {
    safeStorageSet(LINKED_ALIGNMENT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function deleteLinkedAlignmentFromStorage(
  pairKey: string
): Record<string, LinkedSongAlignment> {
  const current = getSavedLinkedAlignments();
  const next = { ...current };
  delete next[pairKey];
  try {
    safeStorageSet(LINKED_ALIGNMENT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function testLinkedAlignmentStructureCheck(): boolean {
  const alaba: Song = {
    id: 'alaba',
    groupId: 'g-1',
    title: 'Alaba',
    artist: '',
    key: 'C',
    tempo: 80,
    language: 'Espagnol',
    contentChordPro: '{c: Verso 1}\nAlaba a Dios\nCon todo el corazón\n\n{c: Coro}\nSanto es el Señor'
  };
  const benisMismatch: Song = {
    id: 'benis',
    groupId: 'g-1',
    title: 'Bénis',
    artist: '',
    key: 'C',
    tempo: 80,
    language: 'Français',
    contentChordPro: '{c: Couplet 1}\nBénis Dieu de tout ton cœur\n\n{c: Refrain}\nSaint est le Seigneur'
  };
  return !hasIdenticalLyricsStructure(alaba, benisMismatch);
}
