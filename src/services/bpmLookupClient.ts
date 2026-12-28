import { authFetch } from '../utils/authFetch';

export interface BpmLookupItem {
  bpm: number;
  title: string;
  artist: string;
  source: 'SongBPM' | 'Deezer' | 'AcousticBrainz' | 'WorshipTogether' | 'Shir.fr';
  score: number;
}

export interface BpmLookupResponse {
  results: BpmLookupItem[];
  error?: string;
}

const clientCache = new Map<string, BpmLookupItem[]>();

export async function lookupBpmOnline(
  title: string,
  artist = '',
  signal?: AbortSignal
): Promise<BpmLookupResponse> {
  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  if (!cleanTitle) {
    return { results: [], error: 'Saisissez un titre pour rechercher le BPM.' };
  }

  const cacheKey = `v2|${cleanTitle.toLowerCase()}||${cleanArtist.toLowerCase()}`;
  const cached = clientCache.get(cacheKey);
  if (cached) {
    return { results: cached };
  }

  try {
    const params = new URLSearchParams({ title: cleanTitle });
    if (cleanArtist) params.set('artist', cleanArtist);

    const res = await authFetch(`/api/lookup-bpm?${params.toString()}`, { signal });
    const data = await res.json().catch(() => null);

    if (!res.ok || !data?.ok) {
      return {
        results: [],
        error: data?.error || 'Impossible de rechercher le BPM pour le moment.',
      };
    }

    const results = Array.isArray(data.results)
      ? data.results.filter(
          (item: any): item is BpmLookupItem =>
            typeof item?.bpm === 'number' &&
            item.bpm >= 30 &&
            item.bpm <= 260 &&
            typeof item?.title === 'string'
        )
      : [];

    clientCache.set(cacheKey, results);
    return { results };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { results: [] };
    }
    return {
      results: [],
      error: 'Erreur réseau lors de la recherche du BPM.',
    };
  }
}
