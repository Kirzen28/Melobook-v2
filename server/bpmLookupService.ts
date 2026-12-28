import { decodeHtmlEntities } from '../src/utils/htmlEntities';

export type BpmSource = 'SongBPM' | 'Deezer' | 'AcousticBrainz' | 'WorshipTogether' | 'Shir.fr';

export interface BpmLookupCandidate {
  bpm: number;
  title: string;
  artist: string;
  source: BpmSource;
  score: number;
  titleMatched?: boolean;
  artistMatched?: boolean;
}

const MIN_BPM = 30;
const MAX_BPM = 260;
const USER_AGENT = 'Melobook/1.0 (https://melobook.app; bpm-lookup)';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const STOP_WORDS = new Set([
  'a', 'the', 'le', 'la', 'les', 'l', 'el', 'los', 'las', 'de', 'du', 'des', 'del', 'en', 'un', 'una', 'une', 'et', 'y', 'of', 'to', 'in', 'feat', 'ft'
]);

const UNKNOWN_ARTISTS = new Set([
  '', 'inconnu', 'unknown', 'artiste inconnu', 'auteur inconnu', 'divers', 'various', 'various artists', 'traditionnel', 'traditional'
]);

export function normalizeText(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanArtistQuery(rawArtist: string): string {
  const norm = normalizeText(rawArtist);
  if (UNKNOWN_ARTISTS.has(norm)) return '';
  return rawArtist.trim();
}

function getCoreTokens(text: string): string[] {
  const all = normalizeText(text).split(' ').filter(Boolean);
  const core = all.filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return core.length > 0 ? core : all.filter((t) => t.length >= 2);
}

export function clampValidBpm(raw: unknown): number | null {
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < MIN_BPM || rounded > MAX_BPM) return null;
  return rounded;
}

export function extractExplicitBpmFromText(raw: string): number | null {
  const match = String(raw || '').match(/\b(\d{2,3}(?:\.\d+)?)\s*(?:bpm|noir|noires)\b/i);
  if (!match) return null;
  return clampValidBpm(match[1]);
}

export interface MatchEvaluation {
  score: number;
  titleMatched: boolean;
  titleExact: boolean;
  artistMatched: boolean;
}

export function evaluateMatch(
  queryTitle: string,
  queryArtist: string,
  candidateTitle: string,
  candidateArtist: string
): MatchEvaluation {
  const qt = normalizeText(queryTitle);
  const ct = normalizeText(candidateTitle);
  const qTitleTokens = getCoreTokens(queryTitle);
  const cTitleTokens = getCoreTokens(candidateTitle);
  const cTitleSet = new Set(cTitleTokens);

  if (!qt || !ct) {
    return { score: 0, titleMatched: false, titleExact: false, artistMatched: false };
  }

  const qCoreStr = qTitleTokens.join(' ');
  const cCoreStr = cTitleTokens.join(' ');
  const titleExact = ct === qt || (qCoreStr.length >= 3 && cCoreStr === qCoreStr);

  const tokenHits = qTitleTokens.filter((t) => cTitleSet.has(t)).length;
  const tokenRatio = qTitleTokens.length > 0 ? tokenHits / qTitleTokens.length : 0;
  const coreSubstring =
    qCoreStr.length >= 4 && (cCoreStr.includes(qCoreStr) || (cCoreStr.length >= 4 && qCoreStr.includes(cCoreStr)));

  const titleMatched = titleExact || tokenRatio >= 0.6 || coreSubstring;

  let score = 0;
  if (titleExact) score += 110;
  else if (coreSubstring) score += 75;
  else if (titleMatched) score += Math.round(tokenRatio * 65);

  const cleanedArtist = cleanArtistQuery(queryArtist);
  const qa = normalizeText(cleanedArtist);
  const ca = normalizeText(candidateArtist);
  let artistMatched = false;

  if (qa && ca) {
    const qArtistTokens = getCoreTokens(cleanedArtist);
    const cArtistSet = new Set(getCoreTokens(candidateArtist));
    const artistHits = qArtistTokens.filter((t) => cArtistSet.has(t)).length;
    const artistRatio = qArtistTokens.length > 0 ? artistHits / qArtistTokens.length : 0;

    if (ca === qa) {
      artistMatched = true;
      score += 80;
    } else if (artistRatio >= 0.5) {
      artistMatched = true;
      score += Math.round(artistRatio * 60);
    }
  }

  return { score, titleMatched, titleExact, artistMatched };
}

export function computeMatchScore(
  queryTitle: string,
  queryArtist: string,
  candidateTitle: string,
  candidateArtist: string
): number {
  return evaluateMatch(queryTitle, queryArtist, candidateTitle, candidateArtist).score;
}

/**
 * Filter out unrelated tracks (e.g. "Por você" / "Barão Vermelho" for "A Danzar" / "Barak"),
 * deduplicate by (source + bpm), and sort by relevance score.
 */
export function filterAndRankBpmCandidates(
  candidates: BpmLookupCandidate[],
  hasArtistQuery: boolean,
  limit = 12
): BpmLookupCandidate[] {
  const validTitleHits = candidates.filter((c) => {
    const validBpm = clampValidBpm(c.bpm);
    if (validBpm === null) return false;
    return c.titleMatched === true;
  });

  // When an artist was provided, strictly keep artist matches if any exist.
  let pool = validTitleHits;
  if (hasArtistQuery) {
    const strictBoth = validTitleHits.filter((c) => c.artistMatched === true);
    if (strictBoth.length > 0) {
      pool = strictBoth;
    } else {
      // Never return wrong-artist partial hits; only allow exact title matches as a last resort.
      pool = validTitleHits.filter((c) => c.score >= 100);
    }
  }

  const bestByKey = new Map<string, BpmLookupCandidate>();
  for (const item of pool) {
    const validBpm = clampValidBpm(item.bpm);
    if (validBpm === null) continue;
    const normalized: BpmLookupCandidate = {
      bpm: validBpm,
      title: String(item.title || '').trim().slice(0, 140),
      artist: String(item.artist || '').trim().slice(0, 100),
      source: item.source,
      score: item.score,
    };
    const key = `${normalized.source}|${normalized.bpm}`;
    const prev = bestByKey.get(key);
    if (!prev || normalized.score > prev.score) {
      bestByKey.set(key, normalized);
    }
  }

  return Array.from(bestByKey.values())
    .sort((a, b) => b.score - a.score || a.bpm - b.bpm)
    .slice(0, limit);
}

/**
 * Backward-compatible helper kept for unit tests and direct calls.
 */
export function mergeAndRankBpmCandidates(
  candidates: BpmLookupCandidate[],
  limit = 12
): BpmLookupCandidate[] {
  return filterAndRankBpmCandidates(
    candidates.map((c) => ({ ...c, titleMatched: c.titleMatched ?? true })),
    false,
    limit
  );
}

export function parseSongBpmSearchHtml(
  html: string,
  queryTitle: string,
  queryArtist: string
): BpmLookupCandidate[] {
  const out: BpmLookupCandidate[] = [];
  const cardRegex = /<a\b[^>]*href="\/@[^"]+"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = cardRegex.exec(html)) !== null) {
    const block = match[1];
    const pMatches = [...block.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) =>
      decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ''), 2).replace(/\s+/g, ' ').trim()
    );
    const bpmMatch = block.match(/BPM\s*<\/span>\s*<span[^>]*>\s*(\d{2,3}(?:\.\d+)?)\s*<\/span>/i);
    if (!bpmMatch || pMatches.length < 2) continue;

    const itemArtist = pMatches[0];
    const itemTitle = pMatches[1];
    const bpm = clampValidBpm(bpmMatch[1]);
    if (bpm === null || !itemTitle) continue;

    const evalRes = evaluateMatch(queryTitle, queryArtist, itemTitle, itemArtist);
    out.push({
      bpm,
      title: itemTitle,
      artist: itemArtist || 'SongBPM',
      source: 'SongBPM',
      score: evalRes.score,
      titleMatched: evalRes.titleMatched,
      artistMatched: evalRes.artistMatched,
    });
  }

  return out;
}

async function fetchJsonSafe(url: string, init: RequestInit = {}, timeoutMs = 4500): Promise<any | null> {
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function lookupSongBpmSite(title: string, artist: string): Promise<BpmLookupCandidate[]> {
  try {
    const query = artist ? `${title} ${artist}` : title;
    const res = await fetch('https://songbpm.com/searches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: `query=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseSongBpmSearchHtml(html, title, artist);
  } catch {
    return [];
  }
}

async function lookupDeezerBpm(title: string, artist: string): Promise<BpmLookupCandidate[]> {
  const query = artist ? `${title} ${artist}` : title;
  const searchData = await fetchJsonSafe(
    `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=10`
  );
  const tracks: any[] = Array.isArray(searchData?.data) ? searchData.data : [];

  // Filter search results BEFORE calling /track/:id so unrelated tracks never waste requests or leak through.
  const matchingTracks = tracks
    .map((t) => {
      const id = Number(t?.id);
      const itemTitle = String(t?.title_short || t?.title || '').trim();
      const itemArtist = String(t?.artist?.name || '').trim();
      const ev = evaluateMatch(title, artist, itemTitle, itemArtist);
      return { id, itemTitle, itemArtist, ev };
    })
    .filter((t) => Number.isInteger(t.id) && t.id > 0 && t.ev.titleMatched && (!artist || t.ev.artistMatched))
    .sort((a, b) => b.ev.score - a.ev.score)
    .slice(0, 5);

  if (matchingTracks.length === 0) return [];

  const details = await Promise.all(
    matchingTracks.map((t) => fetchJsonSafe(`https://api.deezer.com/track/${t.id}`, {}, 4000))
  );

  const out: BpmLookupCandidate[] = [];
  for (let i = 0; i < details.length; i++) {
    const d = details[i];
    if (!d) continue;
    const bpm = clampValidBpm(d.bpm);
    if (bpm === null) continue;
    const itemTitle = String(d.title_short || d.title || matchingTracks[i].itemTitle).trim();
    const itemArtist = String(d.artist?.name || matchingTracks[i].itemArtist).trim();
    const ev = evaluateMatch(title, artist, itemTitle, itemArtist);
    out.push({
      bpm,
      title: itemTitle,
      artist: itemArtist || 'Deezer',
      source: 'Deezer',
      score: ev.score,
      titleMatched: ev.titleMatched,
      artistMatched: ev.artistMatched,
    });
  }
  return out;
}

async function lookupAcousticBrainzBpm(title: string, artist: string): Promise<BpmLookupCandidate[]> {
  const escapedTitle = title.replace(/["\\]/g, ' ').trim();
  const escapedArtist = artist.replace(/["\\]/g, ' ').trim();
  const luceneQuery = escapedArtist
    ? `recording:"${escapedTitle}" AND artist:"${escapedArtist}"`
    : `recording:"${escapedTitle}"`;

  const mbData = await fetchJsonSafe(
    `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(luceneQuery)}&limit=5&fmt=json`,
    {},
    5000
  );
  const recordings: any[] = Array.isArray(mbData?.recordings) ? mbData.recordings : [];
  const top = recordings.filter((r) => typeof r?.id === 'string' && /^[0-9a-f-]{36}$/i.test(r.id)).slice(0, 3);
  if (top.length === 0) return [];

  const analyses = await Promise.all(
    top.map(async (rec) => {
      const data = await fetchJsonSafe(
        `https://acousticbrainz.org/api/v1/${encodeURIComponent(rec.id)}/low-level`,
        {},
        4000
      );
      return { rec, data };
    })
  );

  const out: BpmLookupCandidate[] = [];
  for (const { rec, data } of analyses) {
    const bpm = clampValidBpm(data?.rhythm?.bpm);
    if (bpm === null) continue;
    const itemTitle = String(rec.title || title).trim();
    const credit = Array.isArray(rec['artist-credit']) ? rec['artist-credit'][0] : null;
    const itemArtist = String(credit?.name || credit?.artist?.name || '').trim();
    const ev = evaluateMatch(title, artist, itemTitle, itemArtist);
    out.push({
      bpm,
      title: itemTitle,
      artist: itemArtist || 'AcousticBrainz',
      source: 'AcousticBrainz',
      score: ev.score,
      titleMatched: ev.titleMatched,
      artistMatched: ev.artistMatched,
    });
  }
  return out;
}

async function lookupWorshipTogetherBpm(title: string, artist: string): Promise<BpmLookupCandidate[]> {
  const customerId = 10000995;
  const engineId = 10001572;
  const siteKey = Buffer.from(`${customerId}:${engineId}:SearchKey`).toString('base64');
  const query = artist ? `${title} ${artist}` : title;

  const data = await fetchJsonSafe(
    `https://api-us1.cludo.com/api/v3/${customerId}/${engineId}/search`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SiteKey ${siteKey}`,
      },
      body: JSON.stringify({ query, perPage: 8 }),
    },
    4500
  );

  const docs: any[] = Array.isArray(data?.TypedDocuments) ? data.TypedDocuments : [];
  const out: BpmLookupCandidate[] = [];

  for (const doc of docs) {
    const fields = doc?.Fields || {};
    const url = String(fields.Url?.Value || '');
    const isSong = fields.Category?.Value === 'Songs' || url.includes('/songs/');
    if (!isSong) continue;

    // Only accept numeric BPM values; ignore WorshipTogether's coarse "fast/medium/slow" tags.
    const rawTempo = String(fields.Tempo?.Value || fields.BPM?.Value || '').trim();
    const numMatch = rawTempo.match(/\b(\d{2,3}(?:\.\d+)?)\b/);
    const bpm = numMatch ? clampValidBpm(numMatch[1]) : null;
    if (bpm === null) continue;

    const itemTitle = decodeHtmlEntities(String(fields.Title?.Value || ''), 2).trim();
    const itemArtist = decodeHtmlEntities(
      String(fields.WorshipLeader?.Value || fields.Writer?.Value || ''),
      2
    ).trim();
    if (!itemTitle) continue;

    const ev = evaluateMatch(title, artist, itemTitle, itemArtist);
    out.push({
      bpm,
      title: itemTitle,
      artist: itemArtist || 'WorshipTogether',
      source: 'WorshipTogether',
      score: ev.score,
      titleMatched: ev.titleMatched,
      artistMatched: ev.artistMatched,
    });
  }

  return out;
}

async function lookupShirBpm(title: string, artist: string): Promise<BpmLookupCandidate[]> {
  const query = artist ? `${title} ${artist}` : title;
  const searchData = await fetchJsonSafe(
    `http://shir.fr/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=4&format=json`,
    {},
    4500
  );
  const items: any[] = Array.isArray(searchData?.query?.search) ? searchData.query.search : [];
  const topTitles = items
    .map((it) => String(it?.title || '').trim())
    .filter(Boolean)
    .slice(0, 3);

  if (topTitles.length === 0) return [];

  const pages = await Promise.all(
    topTitles.map(async (pageTitle) => {
      const data = await fetchJsonSafe(
        `http://shir.fr/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&format=json`,
        {},
        4000
      );
      return { pageTitle, html: String(data?.parse?.text?.['*'] || '') };
    })
  );

  const out: BpmLookupCandidate[] = [];
  for (const { pageTitle, html } of pages) {
    if (!html) continue;
    const bpm = extractExplicitBpmFromText(html);
    if (bpm === null) continue;

    const decoded = decodeHtmlEntities(pageTitle, 2);
    let itemTitle = decoded;
    let itemArtist = '';
    const emDashIdx = decoded.indexOf('—');
    if (emDashIdx !== -1) {
      itemTitle = decoded.slice(0, emDashIdx).trim();
      itemArtist = decoded.slice(emDashIdx + 1).replace(/[–-]/g, ', ').replace(/\s+/g, ' ').trim();
    }

    const ev = evaluateMatch(title, artist, itemTitle, itemArtist);
    out.push({
      bpm,
      title: itemTitle,
      artist: itemArtist || 'Shir.fr',
      source: 'Shir.fr',
      score: ev.score,
      titleMatched: ev.titleMatched,
      artistMatched: ev.artistMatched,
    });
  }
  return out;
}

export async function lookupSongBpm(
  rawTitle: string,
  rawArtist = ''
): Promise<BpmLookupCandidate[]> {
  const title = rawTitle.trim().slice(0, 160);
  const artist = cleanArtistQuery(rawArtist).slice(0, 120);
  if (!title) return [];

  const settled = await Promise.allSettled([
    lookupSongBpmSite(title, artist),
    lookupDeezerBpm(title, artist),
    lookupAcousticBrainzBpm(title, artist),
    lookupWorshipTogetherBpm(title, artist),
    lookupShirBpm(title, artist),
  ]);

  const combined: BpmLookupCandidate[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      combined.push(...res.value);
    }
  }

  return filterAndRankBpmCandidates(combined, Boolean(artist), 12);
}
