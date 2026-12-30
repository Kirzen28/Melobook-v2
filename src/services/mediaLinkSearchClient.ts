import { authFetch } from '../utils/authFetch';
import { stripParentheses } from '../utils/chordUtils';

export type MediaSearchSource = 'youtube' | 'spotify';

export interface YouTubeLinkResult {
  id: string;
  title: string;
  channel: string;
  duration: string;
  url: string;
  thumbnailUrl: string;
}

export interface SpotifyLinkResult {
  id: string;
  kind: 'track' | 'album' | 'playlist';
  title: string;
  subtitle: string;
  url: string;
  thumbnailUrl: string;
}

export interface SingleSourceMediaSearchResponse<T> {
  query: string;
  source: MediaSearchSource;
  items: T[];
  error?: string;
  aborted?: boolean;
}

const CLIENT_TIMEOUT_MS = 12000;
const clientCache = new Map<string, YouTubeLinkResult[] | SpotifyLinkResult[]>();

export function buildDefaultMediaSearchQuery(title?: string, artist?: string): string {
  const cleanTitle = title ? stripParentheses(title) || title : '';
  return [cleanTitle, artist || ''].map((v) => v.trim()).filter(Boolean).join(' ');
}

function isAllowedUrl(raw: string, hosts: string[]): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    return hosts.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function searchSingleMediaSource(
  query: string,
  source: 'youtube',
  signal?: AbortSignal
): Promise<SingleSourceMediaSearchResponse<YouTubeLinkResult>>;
export async function searchSingleMediaSource(
  query: string,
  source: 'spotify',
  signal?: AbortSignal
): Promise<SingleSourceMediaSearchResponse<SpotifyLinkResult>>;
export async function searchSingleMediaSource(
  query: string,
  source: MediaSearchSource,
  externalSignal?: AbortSignal
): Promise<SingleSourceMediaSearchResponse<YouTubeLinkResult | SpotifyLinkResult>> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {
      query: '',
      source,
      items: [],
      error: 'Saisissez un titre ou un artiste à rechercher.',
    };
  }

  const cacheKey = `v2|${source}|${cleanQuery.toLowerCase()}`;
  const cached = clientCache.get(cacheKey);
  if (cached) {
    return { query: cleanQuery, source, items: cached };
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      return { query: cleanQuery, source, items: [], aborted: true };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLIENT_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({ q: cleanQuery, source });
    const res = await authFetch(`/api/search-media-links?${params.toString()}`, {
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);

    if (!res.ok || !data?.ok) {
      return {
        query: cleanQuery,
        source,
        items: [],
        error: data?.error || 'Impossible de rechercher les liens pour le moment.',
      };
    }

    const platformError = typeof data.errors?.[source] === 'string' ? data.errors[source] : undefined;
    if (source === 'youtube') {
      const items: YouTubeLinkResult[] = Array.isArray(data.youtube)
        ? data.youtube.filter(
            (item: any): item is YouTubeLinkResult =>
              typeof item?.id === 'string' &&
              typeof item?.title === 'string' &&
              typeof item?.url === 'string' &&
              isAllowedUrl(item.url, ['www.youtube.com', 'youtube.com', 'youtu.be'])
          )
        : [];
      if (!platformError) clientCache.set(cacheKey, items);
      return {
        query: typeof data.query === 'string' ? data.query : cleanQuery,
        source,
        items,
        ...(platformError ? { error: platformError } : {}),
      };
    }

    const items: SpotifyLinkResult[] = Array.isArray(data.spotify)
      ? data.spotify.filter(
          (item: any): item is SpotifyLinkResult =>
            typeof item?.id === 'string' &&
            typeof item?.title === 'string' &&
            typeof item?.url === 'string' &&
            isAllowedUrl(item.url, ['open.spotify.com'])
        )
      : [];
    if (!platformError) clientCache.set(cacheKey, items);
    return {
      query: typeof data.query === 'string' ? data.query : cleanQuery,
      source,
      items,
      ...(platformError ? { error: platformError } : {}),
    };
  } catch (err: any) {
    if (timedOut) {
      return {
        query: cleanQuery,
        source,
        items: [],
        error: `Délai dépassé (12 s) pour ${source === 'youtube' ? 'YouTube' : 'Spotify'}. Veuillez réessayer.`,
      };
    }
    if (err?.name === 'AbortError' || externalSignal?.aborted) {
      return { query: cleanQuery, source, items: [], aborted: true };
    }
    return {
      query: cleanQuery,
      source,
      items: [],
      error: `Erreur réseau lors de la recherche ${source === 'youtube' ? 'YouTube' : 'Spotify'}.`,
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
