import { Song, SongCategoriesConfig } from '../types';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export const MAX_CUSTOM_CATEGORIES = 200;
export const MAX_HIDDEN_CATEGORIES = 100;
export const MAX_EXCLUDED_CATEGORY_TAGS = 200;
export const MAX_CATEGORY_LENGTH = 60;

export const SONG_CATEGORIES_CONFIG_CACHE_KEY = 'melobook_song_categories_config';

export const DEFAULT_CATEGORY_SUGGESTIONS = [
  'Louange',
  'Adoration',
  'Célébration',
  'Action de grâce',
  'Prière',
  'Méditation',
  'Gospel',
  'Noël',
  'Pâques',
  'Jeunesse',
  'Communion'
];

export const DEFAULT_EXCLUDED_CATEGORY_TAGS = [
  'v1',
  'v2',
  'guitare',
  'guitar',
  'chords',
  'chord',
  'tab',
  'tabs',
  'cifras',
  'cifra',
  'paroles',
  'lyrics',
  'ukulele',
  'bass',
  'acoustic',
  'electric',
  'official',
  'pro',
  'ver',
  'version'
];

export const DEFAULT_SONG_CATEGORIES_CONFIG: SongCategoriesConfig = {
  id: 'song_categories',
  excludedTags: [...DEFAULT_EXCLUDED_CATEGORY_TAGS]
};

const AUTO_VERSION_TAG_REGEX = /^(?:v|ver|version)\s*\d+$/i;

export function normalizeCategoryKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isAutoVersionTag(tag: string): boolean {
  const trimmed = tag.trim();
  return trimmed.length > 0 && AUTO_VERSION_TAG_REGEX.test(trimmed);
}

export function sanitizeCategoryList(
  raw: unknown,
  maxItems: number = MAX_CUSTOM_CATEGORIES
): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, MAX_CATEGORY_LENGTH);
    if (!trimmed) continue;
    const key = normalizeCategoryKey(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function sanitizeSongCategoriesConfig(raw: unknown): SongCategoriesConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const excludedTags = Array.isArray(obj.excludedTags)
    ? sanitizeCategoryList(obj.excludedTags, MAX_EXCLUDED_CATEGORY_TAGS)
    : [...DEFAULT_EXCLUDED_CATEGORY_TAGS];

  return {
    id: 'song_categories',
    excludedTags,
    ...(typeof obj.updatedBy === 'string' ? { updatedBy: obj.updatedBy } : {}),
    ...(obj.updatedAt !== undefined ? { updatedAt: obj.updatedAt } : {})
  };
}

export function loadCachedSongCategoriesConfig(): SongCategoriesConfig {
  try {
    const raw = safeStorageGet(SONG_CATEGORIES_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_SONG_CATEGORIES_CONFIG;
    return sanitizeSongCategoriesConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_SONG_CATEGORIES_CONFIG;
  }
}

export function saveCachedSongCategoriesConfig(config: SongCategoriesConfig): void {
  try {
    safeStorageSet(
      SONG_CATEGORIES_CONFIG_CACHE_KEY,
      JSON.stringify({ id: 'song_categories', excludedTags: config.excludedTags })
    );
  } catch {
    // Ignore storage errors (private mode, quota)
  }
}

export function getExcludedTagReason(
  tag: string,
  excludedTags: string[] = DEFAULT_EXCLUDED_CATEGORY_TAGS
): 'version' | 'list' | null {
  const trimmed = tag.trim();
  if (!trimmed) return null;
  if (isAutoVersionTag(trimmed)) return 'version';
  const key = normalizeCategoryKey(trimmed);
  const excludedSet = new Set(excludedTags.map(normalizeCategoryKey).filter(Boolean));
  return excludedSet.has(key) ? 'list' : null;
}

export function isExcludedCategoryTag(
  tag: string,
  excludedTags: string[] = DEFAULT_EXCLUDED_CATEGORY_TAGS
): boolean {
  return getExcludedTagReason(tag, excludedTags) !== null;
}

export function filterExcludedCategoryTags(
  tags: string[] | undefined | null,
  excludedTags: string[] = DEFAULT_EXCLUDED_CATEGORY_TAGS
): string[] {
  if (!Array.isArray(tags) || tags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, MAX_CATEGORY_LENGTH);
    if (!trimmed) continue;
    if (isExcludedCategoryTag(trimmed, excludedTags)) continue;
    const key = normalizeCategoryKey(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function renameTagInList(
  tags: string[] | undefined | null,
  fromName: string,
  toName: string
): { nextTags: string[]; changed: boolean } {
  if (!Array.isArray(tags) || tags.length === 0) {
    return { nextTags: [], changed: false };
  }
  const fromKey = normalizeCategoryKey(fromName);
  const trimmedTo = toName.trim().slice(0, MAX_CATEGORY_LENGTH);
  if (!fromKey || !trimmedTo) {
    return { nextTags: [...tags], changed: false };
  }

  let changed = false;
  const seen = new Set<string>();
  const nextTags: string[] = [];

  for (const raw of tags) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) {
      changed = true;
      continue;
    }
    const isMatch = normalizeCategoryKey(trimmed) === fromKey;
    const candidate = isMatch ? trimmedTo : trimmed;
    if (isMatch && candidate !== trimmed) changed = true;
    const key = normalizeCategoryKey(candidate);
    if (seen.has(key)) {
      changed = true;
      continue;
    }
    seen.add(key);
    nextTags.push(candidate);
  }

  return { nextTags, changed };
}

export interface ExcludedTagUsageSummary {
  affectedSongs: Array<{ songId: string; removedTags: string[]; remainingTags: string[] }>;
  removedTagCounts: Array<{ name: string; count: number; reason: 'version' | 'list' }>;
  totalRemovedOccurrences: number;
}

export function collectExcludedTagUsage(
  songs: Song[],
  excludedTags: string[] = DEFAULT_EXCLUDED_CATEGORY_TAGS
): ExcludedTagUsageSummary {
  const affectedSongs: Array<{ songId: string; removedTags: string[]; remainingTags: string[] }> = [];
  const countMap = new Map<string, { name: string; count: number; reason: 'version' | 'list' }>();
  let totalRemovedOccurrences = 0;

  for (const song of songs) {
    const tags = song.tags;
    if (!Array.isArray(tags) || tags.length === 0) continue;

    const removedTags: string[] = [];
    const remainingTags: string[] = [];
    const seenRemaining = new Set<string>();

    for (const raw of tags) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const reason = getExcludedTagReason(trimmed, excludedTags);
      if (reason) {
        removedTags.push(trimmed);
        totalRemovedOccurrences += 1;
        const key = normalizeCategoryKey(trimmed);
        const prev = countMap.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          countMap.set(key, { name: trimmed, count: 1, reason });
        }
      } else {
        const key = normalizeCategoryKey(trimmed);
        if (!seenRemaining.has(key)) {
          seenRemaining.add(key);
          remainingTags.push(trimmed);
        }
      }
    }

    if (removedTags.length > 0) {
      affectedSongs.push({ songId: song.id, removedTags, remainingTags });
    }
  }

  const removedTagCounts = Array.from(countMap.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
  );

  return { affectedSongs, removedTagCounts, totalRemovedOccurrences };
}
