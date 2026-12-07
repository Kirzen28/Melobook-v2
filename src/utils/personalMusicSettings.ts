import type { Setlist, Song } from '../types';

const VALID_KEY_REGEX = /^[A-Ga-g][#b]?(?:m|min|maj|M)?$/;

export function getPersonalSongStorageKey(songId: string, setlistId?: string | null): string {
  if (!songId) return '';
  return setlistId ? `setlist:${setlistId}:${songId}` : `song:${songId}`;
}

export function normalizePersonalKeyValue(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');
  if (!trimmed || trimmed.length > 24 || !VALID_KEY_REGEX.test(trimmed)) {
    return null;
  }
  const root = trimmed[0].toUpperCase();
  const rest = trimmed.slice(1);
  if (rest.toLowerCase().endsWith('min')) {
    return `${root}${rest.slice(0, -3)}m`;
  }
  if (rest.toLowerCase().endsWith('maj')) {
    return `${root}${rest.slice(0, -3)}`;
  }
  if (rest.endsWith('M')) {
    return `${root}${rest.slice(0, -1)}`;
  }
  return `${root}${rest}`;
}

export function sanitizePersonalKeys(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k !== 'string' || k.length === 0 || k.length > 260) continue;
    const normalized = normalizePersonalKeyValue(v);
    if (normalized) {
      result[k] = normalized;
    }
  }
  return result;
}

export function getPersonalKeysCacheKey(uid?: string | null, guest = false, groupId?: string | null): string {
  if (guest || !uid) {
    return `melobook_personal_keys_guest_${groupId || 'default'}`;
  }
  return `melobook_personal_keys_${uid}`;
}

export function getSeenSetlistKeyVersionsCacheKey(uid?: string | null, guest = false, groupId?: string | null): string {
  if (guest || !uid) {
    return `melobook_seen_setlist_keys_guest_${groupId || 'default'}`;
  }
  return `melobook_seen_setlist_keys_${uid}`;
}

export function sanitizeSeenSetlistKeyVersions(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const ts = typeof v === 'number' ? v : Number(v);
    if (typeof k === 'string' && k.length > 0 && k.length <= 260 && Number.isFinite(ts) && ts > 0) {
      result[k] = Math.trunc(ts);
    }
  }
  return result;
}

export interface SetlistKeyChangeEvent {
  setlistId: string;
  setlistName: string;
  songId: string;
  songTitle: string;
  storageKey: string;
  newKey: string;
  updatedAt: number;
  updatedByUid?: string | null;
  updatedByName?: string | null;
}

export function detectSetlistKeyChanges(params: {
  prevSetlists: Setlist[];
  nextSetlists: Setlist[];
  songs: Pick<Song, 'id' | 'title' | 'key'>[];
  personalCapos: Record<string, number>;
  personalKeys: Record<string, string>;
  seenKeyVersions: Record<string, number>;
  currentUid?: string | null;
  hasBaseline: boolean;
}): {
  changesToReset: SetlistKeyChangeEvent[];
  nextSeenKeyVersions: Record<string, number>;
} {
  const {
    prevSetlists,
    nextSetlists,
    songs,
    personalCapos,
    personalKeys,
    seenKeyVersions,
    currentUid,
    hasBaseline,
  } = params;

  const songMap = new Map(songs.map((s) => [s.id, s]));
  const prevMap = new Map(prevSetlists.map((st) => [st.id, st]));
  const nextSeen = { ...seenKeyVersions };
  const changesToReset: SetlistKeyChangeEvent[] = [];

  for (const nextSt of nextSetlists) {
    const prevSt = prevMap.get(nextSt.id);
    const prevOverrides = prevSt?.songOverrides || {};
    const nextOverrides = nextSt.songOverrides || {};
    const allSongIds = new Set([...Object.keys(prevOverrides), ...Object.keys(nextOverrides)]);

    for (const songId of allSongIds) {
      const song = songMap.get(songId);
      const prevOv = prevOverrides[songId];
      const nextOv = nextOverrides[songId];
      const storageKey = getPersonalSongStorageKey(songId, nextSt.id);
      const catalogKey = song?.key || '';
      const prevEffectiveKey = prevOv?.key || catalogKey;
      const nextEffectiveKey = nextOv?.key || catalogKey;
      const prevUpdatedAt = typeof prevOv?.keyUpdatedAt === 'number' ? prevOv.keyUpdatedAt : 0;
      const nextUpdatedAt = typeof nextOv?.keyUpdatedAt === 'number' ? nextOv.keyUpdatedAt : 0;
      const seenTs = nextSeen[storageKey] || 0;
      const hasPersonalMod = (personalCapos[storageKey] || 0) > 0 || Boolean(personalKeys[storageKey]);

      if (hasBaseline && prevSt) {
        const keyChangedInLive = Boolean(prevEffectiveKey !== nextEffectiveKey);
        const timestampBumped = Boolean(nextUpdatedAt > prevUpdatedAt && nextUpdatedAt > seenTs);

        if (keyChangedInLive || timestampBumped) {
          const isSelfRecentEcho = Boolean(
            currentUid &&
            nextOv?.keyUpdatedByUid === currentUid &&
            nextUpdatedAt > 0 &&
            nextUpdatedAt <= seenTs
          );
          if (nextUpdatedAt > 0) {
            nextSeen[storageKey] = Math.max(seenTs, nextUpdatedAt);
          }
          if (!isSelfRecentEcho && (hasPersonalMod || keyChangedInLive || timestampBumped)) {
            changesToReset.push({
              setlistId: nextSt.id,
              setlistName: nextSt.name,
              songId,
              songTitle: song?.title || 'Chant',
              storageKey,
              newKey: nextEffectiveKey || catalogKey,
              updatedAt: nextUpdatedAt || Date.now(),
              updatedByUid: nextOv?.keyUpdatedByUid ?? null,
              updatedByName: nextOv?.keyUpdatedByName ?? null,
            });
          }
        } else if (nextUpdatedAt > seenTs) {
          nextSeen[storageKey] = nextUpdatedAt;
        }
      } else {
        // Initial load / reconnect: only reset if user had a personal setting from BEFORE this key change
        if (nextUpdatedAt > 0 && nextUpdatedAt > seenTs) {
          nextSeen[storageKey] = nextUpdatedAt;
          if (hasPersonalMod && seenTs > 0 && (!currentUid || nextOv?.keyUpdatedByUid !== currentUid)) {
            changesToReset.push({
              setlistId: nextSt.id,
              setlistName: nextSt.name,
              songId,
              songTitle: song?.title || 'Chant',
              storageKey,
              newKey: nextEffectiveKey || catalogKey,
              updatedAt: nextUpdatedAt,
              updatedByUid: nextOv?.keyUpdatedByUid ?? null,
              updatedByName: nextOv?.keyUpdatedByName ?? null,
            });
          }
        }
      }
    }
  }

  return { changesToReset, nextSeenKeyVersions: nextSeen };
}
