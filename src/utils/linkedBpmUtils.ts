import type { Song } from '../types';

export interface LinkedBpmOption {
  bpm: number;
  songs: Array<{
    id: string;
    title: string;
    artist: string;
    language: string;
  }>;
}

export interface PendingLinkedBpmConflict {
  songId1: string;
  songId2: string;
  mergedIds: string[];
  options: LinkedBpmOption[];
}

export function getValidSongBpm(song?: Pick<Song, 'bpm' | 'tempo'> | null): number | null {
  if (!song) return null;
  const raw = song.bpm ?? song.tempo;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  const rounded = Math.round(raw);
  if (rounded < 30 || rounded > 260) return null;
  return rounded;
}

export function extractValidBpmFromPatch(data: Partial<Song>): number | null {
  if (!('bpm' in data) && !('tempo' in data)) return null;
  const raw = 'bpm' in data ? data.bpm : data.tempo;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  const rounded = Math.round(raw);
  if (rounded < 30 || rounded > 260) return null;
  return rounded;
}

/**
 * Collect all song IDs transitively connected via linkedSongIds (including the root song ID).
 */
export function collectLinkedGroupIds(allSongs: Song[], seedIds: string[]): string[] {
  const byId = new Map(allSongs.map((s) => [s.id, s]));
  const visited = new Set<string>();
  const queue = seedIds.filter((id) => Boolean(id) && byId.has(id));

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const song = byId.get(current);
    for (const linkedId of song?.linkedSongIds || []) {
      if (byId.has(linkedId) && !visited.has(linkedId)) {
        queue.push(linkedId);
      }
    }
    // Also catch one-way back-references if any older records are asymmetric.
    for (const candidate of allSongs) {
      if (!visited.has(candidate.id) && candidate.linkedSongIds?.includes(current)) {
        queue.push(candidate.id);
      }
    }
  }

  return Array.from(visited);
}

export type LinkBpmResolution =
  | { status: 'none' }
  | { status: 'auto'; bpm: number }
  | { status: 'conflict'; options: LinkedBpmOption[] };

/**
 * Analyze BPM values across a merged group of songs:
 * - none: no song has a valid BPM
 * - auto: exactly one distinct valid BPM exists (propagate to songs missing it)
 * - conflict: two or more distinct valid BPMs exist (prompt user to pick one)
 */
export function analyzeLinkedBpmMerge(allSongs: Song[], mergedIds: string[]): LinkBpmResolution {
  const byId = new Map(allSongs.map((s) => [s.id, s]));
  const byBpm = new Map<number, LinkedBpmOption>();

  for (const id of mergedIds) {
    const song = byId.get(id);
    if (!song) continue;
    const bpm = getValidSongBpm(song);
    if (bpm === null) continue;

    let entry = byBpm.get(bpm);
    if (!entry) {
      entry = { bpm, songs: [] };
      byBpm.set(bpm, entry);
    }
    entry.songs.push({
      id: song.id,
      title: song.title || 'Sans titre',
      artist: song.artist || '',
      language: song.language || '',
    });
  }

  const options = Array.from(byBpm.values()).sort((a, b) => a.bpm - b.bpm);
  if (options.length === 0) return { status: 'none' };
  if (options.length === 1) return { status: 'auto', bpm: options[0].bpm };
  return { status: 'conflict', options };
}
