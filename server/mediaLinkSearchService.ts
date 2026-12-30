import type { GoogleGenAI } from '@google/genai';

export interface YouTubeSearchResult {
  id: string;
  title: string;
  channel: string;
  duration: string;
  url: string;
  thumbnailUrl: string;
}

export interface SpotifySearchResult {
  id: string;
  kind: 'track' | 'album' | 'playlist';
  title: string;
  subtitle: string;
  url: string;
  thumbnailUrl: string;
}

export type MediaSearchSource = 'youtube' | 'spotify';

export interface MediaLinkSearchResult {
  query: string;
  source?: MediaSearchSource;
  youtube: YouTubeSearchResult[];
  spotify: SpotifySearchResult[];
  errors: {
    youtube?: string;
    spotify?: string;
  };
}

const YOUTUBE_TIMEOUT_MS = 8000;
const SPOTIFY_TIMEOUT_MS = 11000;

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const DEFAULT_LIMIT = 5;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SPOTIFY_PATH_RE = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist)\/([a-zA-Z0-9]{15,32})(?:\/|$)/i;
const SPOTIFY_URL_IN_TEXT_RE =
  /https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:track|album|playlist)\/[a-zA-Z0-9]{15,32}/gi;

const SPOTIFY_KIND_LABELS: Record<SpotifySearchResult['kind'], string> = {
  track: 'Titre Spotify',
  album: 'Album Spotify',
  playlist: 'Playlist Spotify',
};

export function sanitizeYouTubeVideoUrl(raw: string): { id: string; url: string } | null {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else {
        const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/i);
        videoId = match?.[1] || '';
      }
    } else {
      return null;
    }
    if (!YT_ID_RE.test(videoId)) return null;
    return { id: videoId, url: `https://www.youtube.com/watch?v=${videoId}` };
  } catch {
    return null;
  }
}

export function sanitizeSpotifyUrl(
  raw: string
): { id: string; kind: SpotifySearchResult['kind']; url: string } | null {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname.toLowerCase() !== 'open.spotify.com') return null;
    const match = parsed.pathname.match(SPOTIFY_PATH_RE);
    if (!match) return null;
    const kind = match[1].toLowerCase() as SpotifySearchResult['kind'];
    const id = match[2];
    return {
      id,
      kind,
      url: `https://open.spotify.com/${kind}/${id}`,
    };
  } catch {
    return null;
  }
}

function sanitizeSafeHttpsImageUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host.endsWith('.scdn.co') ||
      host.endsWith('.spotifycdn.com') ||
      host === 'cdn-images.dzcdn.net' ||
      host === 'i.ytimg.com' ||
      host === 'img.youtube.com'
    ) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function readYtText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node.trim();
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (Array.isArray(node.runs)) {
    return node.runs
      .map((r: any) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function extractAssignedJsonObject(html: string, marker: string): unknown | null {
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;
  const startIdx = html.indexOf('{', markerIdx + marker.length);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(startIdx, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function parseYouTubeSearchHtml(html: string, limit = DEFAULT_LIMIT): YouTubeSearchResult[] {
  const data =
    extractAssignedJsonObject(html, 'var ytInitialData =') ??
    extractAssignedJsonObject(html, 'window["ytInitialData"] =') ??
    extractAssignedJsonObject(html, 'ytInitialData =');

  if (!data || typeof data !== 'object') return [];

  const results: YouTubeSearchResult[] = [];
  const seen = new Set<string>();

  const visit = (node: any) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;

    if (node.videoRenderer && typeof node.videoRenderer === 'object') {
      const vr = node.videoRenderer;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      const title = readYtText(vr.title);
      if (YT_ID_RE.test(videoId) && title && !seen.has(videoId)) {
        seen.add(videoId);
        results.push({
          id: videoId,
          title,
          channel: readYtText(vr.ownerText) || readYtText(vr.longBylineText) || readYtText(vr.shortBylineText),
          duration: readYtText(vr.lengthText),
          url: `https://www.youtube.com/watch?v=${videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        });
      }
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        visit(item);
      }
      return;
    }

    for (const key of Object.keys(node)) {
      if (results.length >= limit) break;
      if (key === 'contents' || key === 'twoColumnSearchResultsRenderer' || key === 'primaryContents' || key === 'sectionListRenderer' || key === 'itemSectionRenderer') {
        visit(node[key]);
      }
    }
  };

  visit((data as any).contents);
  return results;
}

export async function searchYouTubeVideos(query: string, limit = DEFAULT_LIMIT): Promise<YouTubeSearchResult[]> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=fr`;
  const res = await fetch(searchUrl, {
    headers: {
      'User-Agent': BROWSER_UA,
      'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
    },
    signal: AbortSignal.timeout(YOUTUBE_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`YouTube inaccessible (HTTP ${res.status}).`);
  }

  const html = await res.text();
  return parseYouTubeSearchHtml(html, limit);
}

export interface SpotifyCandidateInput {
  url: string;
  title?: string;
}

export function extractSpotifyCandidates(
  annotations: SpotifyCandidateInput[],
  rawText: string,
  limit = DEFAULT_LIMIT
): Array<{ id: string; kind: SpotifySearchResult['kind']; url: string; hintTitle: string }> {
  const results: Array<{ id: string; kind: SpotifySearchResult['kind']; url: string; hintTitle: string }> = [];
  const seen = new Set<string>();

  const pushCandidate = (rawUrl: string, hintTitle = '') => {
    if (results.length >= limit) return;
    const valid = sanitizeSpotifyUrl(rawUrl);
    if (!valid || seen.has(valid.url)) return;
    seen.add(valid.url);
    results.push({ ...valid, hintTitle: hintTitle.replace(/\s*\|\s*Spotify.*$/i, '').trim() });
  };

  // Prefer verified url_citation annotations from Google Search grounding first
  for (const ann of annotations) {
    pushCandidate(ann.url, ann.title || '');
  }

  if (results.length < limit && rawText) {
    const matches = rawText.match(SPOTIFY_URL_IN_TEXT_RE) || [];
    for (const url of matches) {
      pushCandidate(url);
    }
  }

  // Prioritize tracks over albums/playlists while preserving relevance order within each group
  const kindOrder: Record<SpotifySearchResult['kind'], number> = { track: 0, album: 1, playlist: 2 };
  return results.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind]);
}

async function enrichSpotifyCandidate(candidate: {
  id: string;
  kind: SpotifySearchResult['kind'];
  url: string;
  hintTitle: string;
  hintArtist?: string;
  fallbackThumbnailUrl?: string;
}): Promise<SpotifySearchResult> {
  const fallbackTitle = candidate.hintTitle || SPOTIFY_KIND_LABELS[candidate.kind];
  const fallbackSubtitle = candidate.hintArtist || SPOTIFY_KIND_LABELS[candidate.kind];
  const fallbackThumb = sanitizeSafeHttpsImageUrl(candidate.fallbackThumbnailUrl);
  try {
    const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(candidate.url)}`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data: any = await res.json();
      const title = typeof data?.title === 'string' && data.title.trim() ? data.title.trim() : fallbackTitle;
      const author = typeof data?.author_name === 'string' ? data.author_name.trim() : '';
      return {
        id: candidate.id,
        kind: candidate.kind,
        title,
        subtitle: author || fallbackSubtitle,
        url: candidate.url,
        thumbnailUrl: sanitizeSafeHttpsImageUrl(data?.thumbnail_url) || fallbackThumb,
      };
    }
  } catch {
    // Keep title/URL/cover fallback when oEmbed times out
  }

  return {
    id: candidate.id,
    kind: candidate.kind,
    title: fallbackTitle,
    subtitle: fallbackSubtitle,
    url: candidate.url,
    thumbnailUrl: fallbackThumb,
  };
}

function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface ReccoBeatsTrackCandidate {
  id: string;
  kind: SpotifySearchResult['kind'];
  url: string;
  hintTitle: string;
  hintArtist: string;
  fallbackThumbnailUrl?: string;
}

export function parseReccoBeatsSpotifyCandidates(
  payload: unknown,
  query: string,
  limit = DEFAULT_LIMIT,
  coverByNormalizedTitleArtist?: Map<string, string>
): ReccoBeatsTrackCandidate[] {
  const items = Array.isArray((payload as any)?.content) ? (payload as any).content : [];
  const queryTokens = normalizeMatchText(query).split(' ').filter((t) => t.length >= 2);
  const seen = new Set<string>();
  const scored: Array<{ candidate: ReccoBeatsTrackCandidate; score: number; order: number }> = [];

  items.forEach((item: any, order: number) => {
    const valid = sanitizeSpotifyUrl(typeof item?.href === 'string' ? item.href : '');
    if (!valid || seen.has(valid.url)) return;
    seen.add(valid.url);

    const hintTitle = typeof item?.trackTitle === 'string' ? item.trackTitle.trim() : '';
    const hintArtist = Array.isArray(item?.artists)
      ? item.artists
          .map((a: any) => (typeof a?.name === 'string' ? a.name.trim() : ''))
          .filter(Boolean)
          .join(', ')
      : '';
    const hay = normalizeMatchText(`${hintTitle} ${hintArtist}`);
    let score = 0;
    for (const token of queryTokens) {
      if (hay.includes(token)) score += 2;
    }
    // Slight preference against generic karaoke/tribute versions when user did not ask for them
    if (
      /karaoke|made popular by|tribute/.test(hay) &&
      !/karaoke|tribute/.test(normalizeMatchText(query))
    ) {
      score -= 3;
    }

    const coverKey = `${normalizeMatchText(hintTitle)}|${normalizeMatchText(
      Array.isArray(item?.artists) ? item.artists[0]?.name || '' : ''
    )}`;
    scored.push({
      candidate: {
        ...valid,
        hintTitle,
        hintArtist,
        fallbackThumbnailUrl: coverByNormalizedTitleArtist?.get(coverKey) || '',
      },
      score,
      order,
    });
  });

  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

// shortcut: resolves Spotify URLs via Deezer ISRC -> ReccoBeats; tracks absent from Deezer or ReccoBeats won't appear.
export async function searchSpotifyTracksFree(
  query: string,
  limit = DEFAULT_LIMIT
): Promise<SpotifySearchResult[]> {
  const deezerSearchUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=10`;
  const searchRes = await fetch(deezerSearchUrl, {
    headers: { 'User-Agent': BROWSER_UA },
    signal: AbortSignal.timeout(5000),
  });
  if (!searchRes.ok) {
    throw new Error(`Catalogue musical inaccessible (HTTP ${searchRes.status}).`);
  }

  const searchJson: any = await searchRes.json();
  const dzItems: any[] = Array.isArray(searchJson?.data) ? searchJson.data.slice(0, 8) : [];
  if (dzItems.length === 0) return [];

  const coverByKey = new Map<string, string>();
  const resolvedIsrcs = await Promise.all(
    dzItems.map(async (item) => {
      const title = typeof item?.title === 'string' ? item.title.trim() : '';
      const artist = typeof item?.artist?.name === 'string' ? item.artist.name.trim() : '';
      const cover = sanitizeSafeHttpsImageUrl(item?.album?.cover_medium || item?.album?.cover);
      if (cover && title) {
        coverByKey.set(`${normalizeMatchText(title)}|${normalizeMatchText(artist)}`, cover);
      }
      const trackId = Number(item?.id);
      if (!Number.isFinite(trackId) || trackId <= 0) return '';
      try {
        const detailRes = await fetch(`https://api.deezer.com/track/${trackId}`, {
          headers: { 'User-Agent': BROWSER_UA },
          signal: AbortSignal.timeout(3500),
        });
        if (!detailRes.ok) return '';
        const detail: any = await detailRes.json();
        return typeof detail?.isrc === 'string' ? detail.isrc.trim() : '';
      } catch {
        return '';
      }
    })
  );

  const uniqueIsrcs = [...new Set(resolvedIsrcs.filter((isrc) => /^[A-Z0-9]{10,15}$/i.test(isrc)))].slice(0, 8);
  if (uniqueIsrcs.length === 0) return [];

  const rbUrl = `https://api.reccobeats.com/v1/track?ids=${encodeURIComponent(uniqueIsrcs.join(','))}`;
  const rbRes = await fetch(rbUrl, {
    headers: { 'User-Agent': BROWSER_UA },
    signal: AbortSignal.timeout(7000),
  });
  if (!rbRes.ok) {
    throw new Error(`Service Spotify indisponible (HTTP ${rbRes.status}).`);
  }

  const rbJson = await rbRes.json();
  const candidates = parseReccoBeatsSpotifyCandidates(rbJson, query, limit, coverByKey);
  if (candidates.length === 0) return [];

  return Promise.all(candidates.map((c) => enrichSpotifyCandidate(c)));
}

export async function searchSpotifyWithGemini(
  ai: GoogleGenAI | null,
  query: string,
  limit = DEFAULT_LIMIT
): Promise<SpotifySearchResult[]> {
  if (!ai) {
    throw new Error('Recherche Spotify indisponible (service IA non configuré).');
  }

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-helium',
      input: `Trouve jusqu'à ${limit} vrais liens Spotify (priorité aux pistes open.spotify.com/track/, sinon album) pour le chant : "${query}". Effectue une recherche Google sur site:open.spotify.com et liste uniquement les liens trouvés avec le titre et l'artiste.`,
      system_instruction:
        'Tu es un assistant de recherche musicale. Utilise uniquement Google Search pour trouver des URL réelles open.spotify.com/track/ ou open.spotify.com/album/. Ne fabrique jamais d’URL.',
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'minimal' },
      store: false,
    }),
    SPOTIFY_TIMEOUT_MS,
    'Délai dépassé lors de la recherche Spotify (11 s). Veuillez réessayer.'
  );

  const annotations: SpotifyCandidateInput[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              annotations.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  const candidates = extractSpotifyCandidates(annotations, interaction.output_text || '', limit);
  if (candidates.length === 0) return [];

  return Promise.all(candidates.map((c) => enrichSpotifyCandidate(c)));
}

export async function searchMediaLinksBySource(
  query: string,
  source: MediaSearchSource,
  ai: GoogleGenAI | null,
  limit = DEFAULT_LIMIT
): Promise<MediaLinkSearchResult> {
  const cleanQuery = query.trim();
  if (source === 'youtube') {
    try {
      const youtube = await searchYouTubeVideos(cleanQuery, limit);
      return { query: cleanQuery, source: 'youtube', youtube, spotify: [], errors: {} };
    } catch (err: any) {
      console.error('Erreur recherche YouTube:', err);
      const isTimeout = err?.name === 'TimeoutError' || String(err?.message || '').toLowerCase().includes('timeout');
      return {
        query: cleanQuery,
        source: 'youtube',
        youtube: [],
        spotify: [],
        errors: {
          youtube: isTimeout
            ? 'Délai dépassé lors de la recherche YouTube. Veuillez réessayer.'
            : 'Impossible de récupérer les résultats YouTube pour le moment.',
        },
      };
    }
  }

  try {
    const spotify = await withTimeout(
      searchSpotifyTracksFree(cleanQuery, limit),
      SPOTIFY_TIMEOUT_MS,
      'Délai dépassé lors de la recherche Spotify (11 s). Veuillez réessayer.'
    );
    return { query: cleanQuery, source: 'spotify', youtube: [], spotify, errors: {} };
  } catch (err: any) {
    console.error('Erreur recherche Spotify:', err);
    const isTimeout =
      err?.name === 'TimeoutError' ||
      String(err?.message || '').toLowerCase().includes('timeout') ||
      String(err?.message || '').includes('Délai dépassé');
    return {
      query: cleanQuery,
      source: 'spotify',
      youtube: [],
      spotify: [],
      errors: {
        spotify: isTimeout
          ? 'Délai dépassé lors de la recherche Spotify. Veuillez réessayer.'
          : 'Impossible de récupérer les résultats Spotify pour le moment.',
      },
    };
  }
}

export async function searchMediaLinks(
  query: string,
  ai: GoogleGenAI | null,
  limit = DEFAULT_LIMIT
): Promise<MediaLinkSearchResult> {
  const cleanQuery = query.trim();
  const [ytRes, spRes] = await Promise.all([
    searchMediaLinksBySource(cleanQuery, 'youtube', ai, limit),
    searchMediaLinksBySource(cleanQuery, 'spotify', ai, limit),
  ]);

  return {
    query: cleanQuery,
    youtube: ytRes.youtube,
    spotify: spRes.spotify,
    errors: {
      ...(ytRes.errors.youtube ? { youtube: ytRes.errors.youtube } : {}),
      ...(spRes.errors.spotify ? { spotify: spRes.errors.spotify } : {}),
    },
  };
}
