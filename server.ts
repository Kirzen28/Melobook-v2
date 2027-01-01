import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  compactBlocksForTranslation,
  createGeminiFreeTierClient,
  formatGeminiError,
  GeminiFreeTierClient,
  realignTranslatedBlocks,
  TRANSLATION_MODELS
} from './server/geminiHelper';
import { searchShirSongs, getShirSongDetail } from './server/shirService';
import { searchUltimateGuitar, getUltimateGuitarSongDetail } from './server/ultimateGuitarService';
import { searchWorshipTogether, getWorshipTogetherSongDetail } from './server/worshipTogetherService';
import { searchLaCuerda, getLaCuerdaSongDetail } from './server/laCuerdaService';
import { searchCifraClub, getCifraClubSongDetail } from './server/cifraClubService';
import { lookupSongBpm, type BpmLookupCandidate } from './server/bpmLookupService';
import {
  searchMediaLinks,
  searchMediaLinksBySource,
  type MediaLinkSearchResult,
  type MediaSearchSource
} from './server/mediaLinkSearchService';
import { decodeHtmlEntities } from './src/utils/htmlEntities';
import { getYouTubeVideoId, formatDurationToMMSS, stripBracketedChords } from './src/utils/chordUtils';
import { PresentationMediaCache } from './server/mediaStore';
import {
  decodeOpenGraphImageBuffer,
  getServerOpenGraphConfig,
  injectOpenGraphHtml,
  invalidateOpenGraphCache
} from './server/openGraphService';
import {
  BoundedTtlCache,
  generateMediaId,
  isValidGroupId,
  isValidMediaId,
  PresentationStateStore,
  sanitizeLyricBlocks,
  SlidingWindowRateLimiter
} from './server/securityHelpers';
import {
  createRateLimitMiddleware,
  requireFirebaseAuth
} from './server/firebaseAuthMiddleware';

dotenv.config();

let aiClient: GoogleGenAI | null = null;
let geminiFreeClient: GeminiFreeTierClient | null = null;
function getRawAiClient(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}
function getGeminiFreeClient(): GeminiFreeTierClient | null {
  const client = getRawAiClient();
  if (client && !geminiFreeClient) {
    geminiFreeClient = createGeminiFreeTierClient(client);
  }
  return geminiFreeClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // Serve FFmpeg WASM core files locally
  app.use('/api/ffmpeg-core', express.static(path.resolve('./node_modules/@ffmpeg/core/dist/esm'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
      }
    }
  }));

  const ONE_MIN_MS = 60 * 1000;
  const aiLyricsLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 15, windowMs: ONE_MIN_MS }),
    'Limite de requêtes IA atteinte. Patientez une minute avant de réessayer.'
  );
  const aiChangelogLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 10, windowMs: ONE_MIN_MS }),
    'Limite de génération de changelog atteinte. Patientez une minute.'
  );
  const aiPdfLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 8, windowMs: ONE_MIN_MS }),
    'Limite de conversions PDF par IA atteinte. Patientez une minute avant de réessayer.'
  );
  const externalSearchLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 30, windowMs: ONE_MIN_MS }),
    'Trop de recherches externes. Patientez quelques instants.'
  );
  const proxyLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 60, windowMs: ONE_MIN_MS }),
    'Trop de requêtes. Patientez quelques instants.'
  );
  const mediaUploadLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 20, windowMs: ONE_MIN_MS }),
    'Limite d’envoi de médias atteinte. Patientez une minute.'
  );
  const ogRefreshLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 10, windowMs: ONE_MIN_MS }),
    'Limite de rafraîchissement atteinte. Patientez une minute.'
  );
  const presentationReadLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 180, windowMs: ONE_MIN_MS }),
    'Trop de requêtes de lecture projection.'
  );
  const presentationWriteLimiter = createRateLimitMiddleware(
    new SlidingWindowRateLimiter({ maxRequests: 120, windowMs: ONE_MIN_MS }),
    'Trop de mises à jour de projection.'
  );

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

  // Dynamic Open Graph endpoints for social crawlers
  app.post('/api/open-graph/refresh', requireFirebaseAuth, ogRefreshLimiter, (_req, res) => {
    invalidateOpenGraphCache();
    res.json({ ok: true });
  });

  app.get('/api/og-image', async (_req, res) => {
    try {
      const ogConfig = await getServerOpenGraphConfig();
      const decoded = decodeOpenGraphImageBuffer(ogConfig);
      if (decoded) {
        res.setHeader('Content-Type', decoded.mimeType);
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Length', String(decoded.buffer.length));
        return res.send(decoded.buffer);
      }
      const fallbackPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
      return res.sendFile(fallbackPath);
    } catch {
      const fallbackPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
      return res.sendFile(fallbackPath);
    }
  });

  // Presentation State Sync isolated per group ID (Brave & cross-window resilient)
  // shortcut: authenticates signed-in users without server-side Firestore membership check (needs IAM beyond Starter Tier).
  const presentationStateStore = new PresentationStateStore({
    maxGroups: 100,
    ttlMs: 6 * 60 * 60 * 1000,
    maxSerializedBytes: 512 * 1024,
  });

  app.get('/api/presentation-state', requireFirebaseAuth, presentationReadLimiter, (req, res) => {
    const groupId = typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';
    if (!isValidGroupId(groupId)) {
      return res.status(400).json({ error: 'Identifiant de groupe invalide ou manquant.' });
    }
    const rawKey = req.headers['x-presentation-key'];
    const sessionKey = typeof rawKey === 'string' ? rawKey.trim() : undefined;
    const result = presentationStateStore.get(groupId, sessionKey);
    if ('reason' in result) {
      return res.status(403).json({ error: 'Clé de session de projection invalide.' });
    }
    return res.json({ ok: true, state: result.state });
  });

  app.post('/api/presentation-state', requireFirebaseAuth, presentationWriteLimiter, (req, res) => {
    const rawGroupId =
      typeof req.body?.groupId === 'string'
        ? req.body.groupId.trim()
        : typeof req.body?.state?.groupId === 'string'
        ? req.body.state.groupId.trim()
        : '';
    if (!isValidGroupId(rawGroupId)) {
      return res.status(400).json({ error: 'Identifiant de groupe invalide ou manquant.' });
    }
    const rawKey = req.headers['x-presentation-key'];
    const sessionKey = typeof rawKey === 'string' ? rawKey.trim() : undefined;
    const rawNextKey = req.headers['x-presentation-next-key'];
    const nextSessionKey = typeof rawNextKey === 'string' ? rawNextKey.trim() : undefined;
    const result = presentationStateStore.set(rawGroupId, req.body?.state, sessionKey, nextSessionKey);
    if ('reason' in result) {
      const status =
        result.reason === 'payload_too_large'
          ? 413
          : result.reason === 'forbidden_key'
          ? 403
          : 400;
      const msg =
        result.reason === 'payload_too_large'
          ? 'État de projection trop volumineux.'
          : result.reason === 'forbidden_key'
          ? 'Clé de session de projection invalide.'
          : 'État de projection invalide.';
      return res.status(status).json({ error: msg });
    }
    return res.json({ ok: true, state: result.state });
  });

  // Temporary in-memory media store for local files and Drive media projected across windows/screens
  // Bounded by item count, global byte budget (150 MB), and 6h TTL to prevent server OOM on long régie sessions
  const presentationMediaStore = new PresentationMediaCache({
    maxItems: 120,
    maxTotalBytes: 150 * 1024 * 1024,
    ttlMs: 6 * 60 * 60 * 1000,
  });

  app.post(
    '/api/presentation-media',
    requireFirebaseAuth,
    mediaUploadLimiter,
    express.raw({ type: '*/*', limit: '50mb' }),
    (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return res.status(400).json({ error: 'Fichier média vide ou invalide' });
      }
      const rawMime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
      const allowedPrefix =
        (rawMime.startsWith('image/') && rawMime !== 'image/svg+xml') ||
        rawMime.startsWith('video/') ||
        rawMime.startsWith('audio/');
      const mimeType = allowedPrefix ? rawMime : 'application/octet-stream';

      const id = generateMediaId();
      presentationMediaStore.set(id, body, mimeType);
      return res.json({ ok: true, id, url: `/api/presentation-media/${id}` });
    }
  );

  app.post('/api/drive/cache-media', requireFirebaseAuth, mediaUploadLimiter, async (req, res) => {
    try {
      const rawDriveToken = req.headers['x-google-access-token'];
      const driveToken = typeof rawDriveToken === 'string' ? rawDriveToken.trim() : '';
      if (!driveToken) {
        return res.status(401).json({ error: 'Authentification Google Drive requise', code: 'DRIVE_AUTH_REQUIRED' });
      }

      const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
      if (!/^[a-zA-Z0-9_-]{5,128}$/.test(fileId)) {
        return res.status(400).json({ error: 'Identifiant de fichier Google Drive invalide' });
      }

      const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
      const driveRes = await fetch(driveUrl, {
        headers: { Authorization: `Bearer ${driveToken}` },
        signal: AbortSignal.timeout(45000)
      });

      if (!driveRes.ok) {
        const status = driveRes.status === 401 ? 401 : driveRes.status === 403 || driveRes.status === 404 ? driveRes.status : 502;
        return res.status(status).json({
          error:
            status === 401
              ? 'Session Google Drive expirée'
              : status === 403 || status === 404
              ? 'Fichier Google Drive inaccessible'
              : 'Erreur lors du téléchargement depuis Google Drive',
          ...(status === 401 ? { code: 'DRIVE_AUTH_REQUIRED' } : {})
        });
      }

      const arrayBuffer = await driveRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Fichier Google Drive vide' });
      }
      if (buffer.length > 64 * 1024 * 1024) {
        return res.status(413).json({ error: 'Fichier trop volumineux pour le cache de projection (max 64 Mo)' });
      }

      const headerMime = String(driveRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const fallbackMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
      const rawMime = headerMime && headerMime !== 'application/octet-stream' ? headerMime : fallbackMime;
      const allowedPrefix =
        (rawMime.startsWith('image/') && rawMime !== 'image/svg+xml') ||
        rawMime.startsWith('video/') ||
        rawMime.startsWith('audio/');
      const mimeType = allowedPrefix ? rawMime : 'application/octet-stream';

      const id = generateMediaId(fileId);
      presentationMediaStore.set(id, buffer, mimeType);
      return res.json({ ok: true, id, url: `/api/presentation-media/${id}`, mimeType });
    } catch (err: any) {
      console.error('Erreur /api/drive/cache-media:', err);
      return res.status(500).json({ error: err?.message || 'Erreur serveur média Drive' });
    }
  });

  app.get('/api/presentation-media/:id', (req, res) => {
    if (!isValidMediaId(req.params.id)) {
      return res.status(400).send('Identifiant média invalide');
    }
    const entry = presentationMediaStore.get(req.params.id);
    if (!entry) {
      return res.status(404).send('Média introuvable ou expiré');
    }
    const { buffer, mimeType } = entry;
    const total = buffer.length;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          return res.send(buffer.subarray(start, end + 1));
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    return res.send(buffer);
  });

  function cleanBibleVerseText(raw: string): string {
    if (!raw) return '';
    return decodeHtmlEntities(raw, 2)
      .replace(/<[sS][^>]*>[\s\S]*?<\/[sS]>/gi, '')
      .replace(/<[fF][^>]*>[\s\S]*?<\/[fF]>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/(\p{L}+)\d{1,5}\b/gu, '$1')
      .replace(/\[\d{1,5}\]|\(\d{1,5}\)/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:?!])/g, '$1')
      .trim();
  }

  // Bible proxy & bounded LRU/TTL cache
  const bibleChapterCache = new BoundedTtlCache<string, Array<{ verseNumber: number; text: string }>>({
    maxEntries: 250,
    ttlMs: 12 * 60 * 60 * 1000
  });

  app.get('/api/bible/chapter', requireFirebaseAuth, proxyLimiter, async (req, res) => {
    try {
      const rawTranslation = (req.query.translation as string) || 'FRLSG';
      const aliasMap: Record<string, string> = {
        'RVR1960': 'RV1960',
        'LSG': 'FRLSG',
        'Darby': 'FRDBY',
        'BLA': 'LBLA',
        'FROST': 'OST',
        'Ostervald': 'OST'
      };
      const translation = aliasMap[rawTranslation] || rawTranslation;
      const bookId = Number(req.query.bookId);
      const chapter = Number(req.query.chapter);

      if (!bookId || !chapter) {
        return res.status(400).json({ error: 'bookId et chapter requis' });
      }

      const cacheKey = `${translation}_${bookId}_${chapter}`;
      if (bibleChapterCache.has(cacheKey)) {
        return res.json({ ok: true, verses: bibleChapterCache.get(cacheKey) });
      }

      const externalUrl = `https://bolls.life/get-chapter/${encodeURIComponent(translation)}/${bookId}/${chapter}/`;
      const response = await fetch(externalUrl);
      if (!response.ok) {
        return res.status(response.status).json({ error: 'Erreur externe Bible' });
      }

      const data = await response.json();
      const verses = Array.isArray(data)
        ? data.map((item: any) => ({
            verseNumber: item.verse,
            text: cleanBibleVerseText(item.text)
          }))
        : [];

      bibleChapterCache.set(cacheKey, verses);
      return res.json({ ok: true, verses });
    } catch (err: any) {
      console.error('Erreur /api/bible/chapter:', err);
      return res.status(500).json({ error: err.message || 'Erreur serveur Bible' });
    }
  });

  // Fetch YouTube video duration from watch page metadata (bounded LRU/TTL cache)
  const youtubeDurationCache = new BoundedTtlCache<string, number>({
    maxEntries: 500,
    ttlMs: 24 * 60 * 60 * 1000
  });

  function parseIso8601DurationSeconds(iso: string): number {
    const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
    if (!match) return 0;
    const hours = parseInt(match[1] || '0', 10);
    const mins = parseInt(match[2] || '0', 10);
    const secs = parseInt(match[3] || '0', 10);
    return hours * 3600 + mins * 60 + secs;
  }

  app.get('/api/youtube-duration', requireFirebaseAuth, proxyLimiter, async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const rawVideoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
      const videoId = rawVideoId && /^[a-zA-Z0-9_-]{11}$/.test(rawVideoId)
        ? rawVideoId
        : getYouTubeVideoId(rawUrl);

      if (!videoId) {
        return res.status(400).json({ ok: false, error: 'Lien ou ID YouTube invalide' });
      }

      if (youtubeDurationCache.has(videoId)) {
        const cachedSecs = youtubeDurationCache.get(videoId)!;
        return res.json({
          ok: true,
          videoId,
          seconds: cachedSecs,
          formatted: formatDurationToMMSS(cachedSecs)
        });
      }

      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
      const response = await fetch(watchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,fr;q=0.8'
        },
        signal: AbortSignal.timeout(5000)
      });

      if (!response.ok) {
        return res.status(502).json({ ok: false, error: 'Impossible de joindre YouTube' });
      }

      const html = await response.text();
      let seconds = 0;

      const lengthMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
      if (lengthMatch) {
        seconds = parseInt(lengthMatch[1], 10);
      }
      if (!seconds || seconds <= 0) {
        const isoMatch = html.match(/itemprop=["']duration["']\s+content=["'](PT[^"']+)["']/i);
        if (isoMatch) {
          seconds = parseIso8601DurationSeconds(isoMatch[1]);
        }
      }
      if (!seconds || seconds <= 0) {
        const approxMatch = html.match(/"approxDurationMs"\s*:\s*"(\d+)"/);
        if (approxMatch) {
          seconds = Math.round(parseInt(approxMatch[1], 10) / 1000);
        }
      }

      if (!seconds || !Number.isFinite(seconds) || seconds <= 0) {
        return res.status(404).json({ ok: false, error: 'Durée YouTube indisponible' });
      }

      youtubeDurationCache.set(videoId, seconds);
      return res.json({
        ok: true,
        videoId,
        seconds,
        formatted: formatDurationToMMSS(seconds)
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erreur récupération durée YouTube' });
    }
  });

  const youtubeTitleCache = new BoundedTtlCache<string, string>({
    maxEntries: 500,
    ttlMs: 24 * 60 * 60 * 1000
  });

  app.get('/api/youtube-title', requireFirebaseAuth, proxyLimiter, async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const rawVideoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
      const videoId = rawVideoId && /^[a-zA-Z0-9_-]{11}$/.test(rawVideoId)
        ? rawVideoId
        : getYouTubeVideoId(rawUrl);

      if (!videoId) {
        return res.status(400).json({ ok: false, error: 'Lien ou ID YouTube invalide' });
      }

      if (youtubeTitleCache.has(videoId)) {
        return res.json({ ok: true, videoId, title: youtubeTitleCache.get(videoId) });
      }

      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
      let title = '';

      try {
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (oembedRes.ok) {
          const data: any = await oembedRes.json();
          if (typeof data?.title === 'string' && data.title.trim()) {
            title = data.title.trim();
          }
        }
      } catch {}

      if (!title) {
        const pageRes = await fetch(watchUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8'
          },
          signal: AbortSignal.timeout(5000)
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          const ogMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
          const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
          const rawTitle = ogMatch?.[1] || titleTagMatch?.[1]?.replace(/\s*-\s*YouTube\s*$/i, '') || '';
          title = decodeHtmlEntities(rawTitle, 2).trim();
        }
      }

      if (!title) {
        return res.status(404).json({ ok: false, error: 'Titre YouTube indisponible' });
      }

      youtubeTitleCache.set(videoId, title);
      return res.json({ ok: true, videoId, title });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erreur récupération titre YouTube' });
    }
  });

  // Multi-source free BPM lookup (Deezer, MusicBrainz/AcousticBrainz, WorshipTogether, Shir.fr)
  const bpmLookupCache = new BoundedTtlCache<string, BpmLookupCandidate[]>({
    maxEntries: 400,
    ttlMs: 24 * 60 * 60 * 1000
  });

  app.get('/api/lookup-bpm', requireFirebaseAuth, externalSearchLimiter, async (req, res) => {
    try {
      const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
      const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';

      if (!title) {
        return res.status(400).json({ ok: false, error: 'Le titre du chant est requis.' });
      }
      if (title.length > 160 || artist.length > 120) {
        return res.status(400).json({ ok: false, error: 'Titre ou artiste trop long.' });
      }

      const cacheKey = `v2|${title.toLowerCase()}||${artist.toLowerCase()}`;
      if (bpmLookupCache.has(cacheKey)) {
        return res.json({ ok: true, results: bpmLookupCache.get(cacheKey), cached: true });
      }

      const results = await lookupSongBpm(title, artist);
      bpmLookupCache.set(cacheKey, results);
      return res.json({ ok: true, results });
    } catch (err: any) {
      console.error('Erreur /api/lookup-bpm:', err);
      return res.status(500).json({ ok: false, error: 'Erreur lors de la recherche du BPM.' });
    }
  });

  // Unified YouTube + grounded Spotify link search (24h LRU/TTL cache)
  const mediaLinkSearchCache = new BoundedTtlCache<string, MediaLinkSearchResult>({
    maxEntries: 300,
    ttlMs: 24 * 60 * 60 * 1000
  });

  app.get('/api/search-media-links', requireFirebaseAuth, externalSearchLimiter, async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const rawSource = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : '';
      if (!q) {
        return res.status(400).json({ ok: false, error: 'Saisissez un titre ou un artiste à rechercher.' });
      }
      if (q.length > 200) {
        return res.status(400).json({ ok: false, error: 'Requête trop longue (max 200 caractères).' });
      }
      if (rawSource && rawSource !== 'youtube' && rawSource !== 'spotify') {
        return res.status(400).json({ ok: false, error: 'Plateforme invalide (youtube ou spotify).' });
      }

      const source = rawSource ? (rawSource as MediaSearchSource) : null;
      const cacheKey = `v2|${source || 'all'}|${q.toLowerCase()}`;
      if (mediaLinkSearchCache.has(cacheKey)) {
        return res.json({ ok: true, ...mediaLinkSearchCache.get(cacheKey)!, cached: true });
      }

      const result = source
        ? await searchMediaLinksBySource(q, source, getRawAiClient(), 5)
        : await searchMediaLinks(q, getRawAiClient(), 5);

      const hasError = source
        ? Boolean(result.errors[source])
        : Boolean(result.errors.youtube || result.errors.spotify);
      if (!hasError) {
        mediaLinkSearchCache.set(cacheKey, result);
      }
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error('Erreur /api/search-media-links:', err);
      return res.status(500).json({ ok: false, error: 'Erreur lors de la recherche des liens média.' });
    }
  });

  // Fetch full song details and chords on-demand from external site

  app.post('/api/external-song-detail', requireFirebaseAuth, externalSearchLimiter, async (req, res) => {
    try {
      const { pageTitle, tabUrl, source } = req.body || {};
      const target = typeof (tabUrl || pageTitle) === 'string' ? String(tabUrl || pageTitle).trim() : '';
      if (!target || target.length > 1024) {
        return res.status(400).json({ error: 'Titre ou lien de partition invalide ou requis' });
      }

      if (source === 'Shir.fr') {
        const detail = await getShirSongDetail(pageTitle || target);
        if (detail) return res.json({ ok: true, song: detail });
      } else if (source === 'Ultimate Guitar') {
        const detail = await getUltimateGuitarSongDetail(target);
        if (detail) return res.json({ ok: true, song: detail });
      } else if (source === 'WorshipTogether' || source === 'Worship Together') {
        const detail = await getWorshipTogetherSongDetail(target);
        if (detail) return res.json({ ok: true, song: detail });
      } else if (source === 'LaCuerda' || source === 'LaCuerda.net') {
        const detail = await getLaCuerdaSongDetail(target);
        if (detail) return res.json({ ok: true, song: detail });
      } else if (source === 'Cifra Club' || source === 'CifraClub') {
        const detail = await getCifraClubSongDetail(target);
        if (detail) return res.json({ ok: true, song: detail });
      } else {
        // Fallback by URL signature or try Shirley / others
        if (target.includes('ultimate-guitar.com')) {
          const detail = await getUltimateGuitarSongDetail(target);
          if (detail) return res.json({ ok: true, song: detail });
        } else if (target.includes('worshiptogether.com')) {
          const detail = await getWorshipTogetherSongDetail(target);
          if (detail) return res.json({ ok: true, song: detail });
        } else if (target.includes('lacuerda.net')) {
          const detail = await getLaCuerdaSongDetail(target);
          if (detail) return res.json({ ok: true, song: detail });
        } else if (target.includes('cifraclub.com')) {
          const detail = await getCifraClubSongDetail(target);
          if (detail) return res.json({ ok: true, song: detail });
        } else {
          const detail = await getShirSongDetail(target);
          if (detail) return res.json({ ok: true, song: detail });
        }
      }

      return res.status(404).json({ error: 'Chant non trouvé sur le répertoire distant' });
    } catch (err: any) {
      console.error('Erreur API external-song-detail:', err);
      return res.status(500).json({ error: err.message || 'Erreur lors du chargement des détails du chant' });
    }
  });

  // Search external songs directly in real site directories
  app.post('/api/external-search', requireFirebaseAuth, externalSearchLimiter, async (req, res) => {
    try {
      const { query, source } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'Le terme de recherche est requis' });
      }

      const q = query.trim();
      if (q.length > 200) {
        return res.status(400).json({ error: 'Terme de recherche trop long (max 200 caractères)' });
      }

      // 1. Direct search on individual site if selected
      if (source === 'Shir.fr') {
        const shirResults = await searchShirSongs(q, 40);
        return res.json({ results: shirResults, total: shirResults.length, source: 'Shir.fr' });
      }

      if (source === 'Ultimate Guitar') {
        const ugResults = await searchUltimateGuitar(q, 35);
        return res.json({ results: ugResults, total: ugResults.length, source: 'Ultimate Guitar' });
      }

      if (source === 'WorshipTogether' || source === 'Worship Together') {
        const wtResults = await searchWorshipTogether(q, 35);
        return res.json({ results: wtResults, total: wtResults.length, source: 'WorshipTogether' });
      }

      if (source === 'LaCuerda' || source === 'LaCuerda.net') {
        const lcResults = await searchLaCuerda(q, 35);
        return res.json({ results: lcResults, total: lcResults.length, source: 'LaCuerda' });
      }

      if (source === 'Cifra Club' || source === 'CifraClub') {
        const ccResults = await searchCifraClub(q, 35);
        return res.json({ results: ccResults, total: ccResults.length, source: 'Cifra Club' });
      }

      // 2. Direct search across all sites in parallel if source === 'all' or not specified
      if (!source || source === 'all') {
        const [shirRes, ugRes, wtRes, lcRes, ccRes] = await Promise.allSettled([
          searchShirSongs(q, 20),
          searchUltimateGuitar(q, 20),
          searchWorshipTogether(q, 20),
          searchLaCuerda(q, 15),
          searchCifraClub(q, 15)
        ]);

        const merged: any[] = [];
        if (shirRes.status === 'fulfilled') merged.push(...shirRes.value);
        if (ugRes.status === 'fulfilled') merged.push(...ugRes.value);
        if (wtRes.status === 'fulfilled') merged.push(...wtRes.value);
        if (lcRes.status === 'fulfilled') merged.push(...lcRes.value);
        if (ccRes.status === 'fulfilled') merged.push(...ccRes.value);

        if (merged.length > 0) {
          return res.json({ results: merged, total: merged.length, source: 'all' });
        }
      }

      // 3. Fallback to AI musicological search for other custom sources if configured
      const gemini = getGeminiFreeClient();
      if (!gemini) {
        return res.json({ results: [] });
      }

      const prompt = `Tu es un expert en partitions chrétiennes au format ChordPro pour le répertoire évangélique et francophone.
L'utilisateur recherche des chants pour : "${q}". Source : ${source || 'Toutes les sources'}.
Renvoie UNIQUEMENT les vrais chants existants de cet artiste ou avec ce titre au format JSON strict :
[
  {
    "id": "ext-ai-1",
    "title": "Titre officiel",
    "artist": "Artiste ou groupe",
    "source": "${source || 'Shir.fr'}",
    "key": "G",
    "tempo": 72,
    "timeSignature": "4/4",
    "tags": ["Louange", "Adoration"],
    "snippet": "Extrait des paroles réelles",
    "contentChordPro": "{title: Titre}\\n{artist: Artiste}\\n{key: G}\\n{tempo: 72}\\n\\n[G]Paroles avec accords..."
  }
]
Ne JAMAIS inventer de faux titres. Réponds uniquement avec un tableau JSON valide.`;

      const rawText = await gemini.generateJsonText({
        taskKey: 'external-search',
        prompt
      });

      let results: any[] = [];
      try {
        results = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\[[\s\S]*\]/);
        if (match) {
          try { results = JSON.parse(match[0]); } catch {}
        }
      }

      if (!Array.isArray(results) && typeof results === 'object' && results !== null) {
        results = (results as any).results || (results as any).songs || [];
      }

      return res.json({ results: Array.isArray(results) ? results : [] });
    } catch (error: any) {
      console.error('Erreur API external-search:', error);
      const formatted = formatGeminiError(error);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Traduction automatique de paroles de chants pour le mode projection (tokens gratuits Gemini)
  app.post('/api/translate-lyrics', requireFirebaseAuth, aiLyricsLimiter, async (req, res) => {
    try {
      if ((req as { authSignInProvider?: string }).authSignInProvider === 'anonymous') {
        return res.status(403).json({
          error: 'Seuls les membres connectés peuvent lancer une nouvelle traduction IA.'
        });
      }
      const { title, sourceLanguage, targetLanguage, blocks } = req.body || {};

      if (!targetLanguage || typeof targetLanguage !== 'string' || !targetLanguage.trim() || targetLanguage.trim().length > 60) {
        return res.status(400).json({ error: 'La langue cible est requise.' });
      }
      const checkedBlocks = sanitizeLyricBlocks(blocks);
      if ('error' in checkedBlocks) {
        return res.status(400).json({ error: checkedBlocks.error });
      }

      const gemini = getGeminiFreeClient();
      if (!gemini) {
        return res.status(500).json({ error: 'Clé API Gemini non configurée dans Settings > Secrets.' });
      }

      const sanitizedBlocks = checkedBlocks.blocks;
      const compactedBlocks = compactBlocksForTranslation(sanitizedBlocks);
      if (compactedBlocks.length === 0) {
        return res.status(400).json({ error: 'Aucune parole à traduire après retrait des accords.' });
      }
      const cleanTitle = stripBracketedChords(String(title || '')) || 'Sans titre';
      const promptBlocks = compactedBlocks.map(({ index, sectionTitle, lines }) => ({
        index,
        sectionTitle,
        lines
      }));

      const prompt = `Traduis ce chant en ${targetLanguage.trim()}${sourceLanguage ? ` (langue source : ${sourceLanguage})` : ''}.
Titre original : ${cleanTitle}

Règles strictes :
1. Conserve le sens spirituel, poétique et chantable des paroles.
2. Pour chaque bloc d'entrée, conserve son "index" exact et renvoie EXACTEMENT le même nombre de lignes dans "lines" que dans le bloc d'entrée, dans le même ordre, pour que les sous-titres restent synchronisés ligne par ligne.
3. Ne mets aucun accord entre crochets [C] dans les paroles traduites.
4. Traduis aussi le titre dans "translatedTitle" et les noms de section (ex: Couplet 1 -> Verse 1, Refrain -> Chorus) dans la langue cible.

Blocs à traduire :
${JSON.stringify(promptBlocks)}`;

      const rawText = await gemini.generateJsonText({
        taskKey: 'translate-lyrics',
        models: TRANSLATION_MODELS,
        prompt,
        systemInstruction:
          'Tu es un traducteur spécialisé en chants chrétiens, louange et cantiques. Tu réponds uniquement en JSON conforme au schéma demandé, en respectant exactement le nombre de blocs et le nombre de lignes par bloc.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedTitle: {
              type: Type.STRING,
              description: 'Titre du chant traduit dans la langue cible.'
            },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  index: { type: Type.INTEGER },
                  sectionTitle: { type: Type.STRING },
                  lines: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                },
                required: ['sectionTitle', 'lines']
              }
            }
          },
          required: ['translatedTitle', 'blocks']
        }
      });

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          return res.status(502).json({ error: 'Réponse JSON invalide du modèle de traduction.' });
        }
        parsed = JSON.parse(match[0]);
      }

      const translatedBlocks = realignTranslatedBlocks(
        sanitizedBlocks,
        compactedBlocks,
        parsed?.blocks
      );

      return res.json({
        ok: true,
        translatedTitle: stripBracketedChords(String(parsed?.translatedTitle || '')) || cleanTitle,
        blocks: translatedBlocks
      });
    } catch (err: any) {
      console.error('Erreur /api/translate-lyrics:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Alignement logique par IA entre un chant principal et un chant lié (structures différentes, mêmes paroles)
  app.post('/api/align-linked-lyrics', requireFirebaseAuth, aiLyricsLimiter, async (req, res) => {
    try {
      const {
        primaryTitle,
        primaryLanguage,
        primaryBlocks,
        secondaryTitle,
        secondaryLanguage,
        secondaryBlocks
      } = req.body || {};

      const checkedPrimary = sanitizeLyricBlocks(primaryBlocks);
      if (!checkedPrimary.ok) {
        return res.status(400).json({ error: 'Les blocs du chant principal sont invalides ou manquants.' });
      }
      const checkedSecondary = sanitizeLyricBlocks(secondaryBlocks);
      if (!checkedSecondary.ok) {
        return res.status(400).json({ error: 'Les blocs du chant lié sont invalides ou manquants.' });
      }

      const gemini = getGeminiFreeClient();
      if (!gemini) {
        return res.status(500).json({ error: 'Clé API Gemini non configurée dans Settings > Secrets.' });
      }

      const sanitizedPrimary = checkedPrimary.blocks;
      const sanitizedSecondary = checkedSecondary.blocks;

      const prompt = `Tu es un expert en chants chrétiens multilingues et en synchronisation de paroles pour la projection bilingue.
Nous avons deux versions liées d'un même chant qui ont les mêmes paroles/sens mais une structure différente (sections dans un ordre différent, couplets fusionnés ou séparés, refrains répétés ou omis, découpage de lignes différent).

Chant principal (${String(primaryLanguage || 'Langue principale')}) : "${String(primaryTitle || 'Sans titre')}"
Chant lié (${String(secondaryLanguage || 'Langue secondaire')}) : "${String(secondaryTitle || 'Version liée')}"

Ta mission : pour CHAQUE bloc (index 0 à ${sanitizedPrimary.length - 1}) et CHAQUE ligne du chant principal, associe par logique et par sens les paroles correspondantes provenant du chant lié "${String(secondaryTitle || 'Version liée')}".

Règles strictes :
1. PRIORITÉ ABSOLUE aux paroles existantes du chant lié : réutilise exactement les phrases et le vocabulaire du chant lié dès que le sens correspond (même si la section ou l'ordre est différent).
2. Si le chant principal répète un refrain, un pont ou une section qui n'apparaît qu'une fois dans le chant lié, réutilise les paroles correspondantes du chant lié pour chaque occurrence.
3. Si une phrase du chant lié couvre 2 lignes du chant principal, divise-la naturellement en 2 lignes équilibrées. Inversement, si 2 courtes lignes du chant lié correspondent à 1 ligne du chant principal, combine-les proprement.
4. Pour chaque bloc (index 0 à ${sanitizedPrimary.length - 1}), le tableau "lines" retourné DOIT contenir EXACTEMENT le même nombre de lignes que primaryBlocks[index].lines, dans le même ordre exact (alignement 1-à-1).
5. Uniquement si une ligne du chant principal est totalement absente du chant lié, traduis-la fidèlement en ${String(secondaryLanguage || 'la langue du chant lié')} pour éviter un blanc.
6. Ne mets aucun accord entre crochets [C] dans les paroles.
7. Indique dans "sectionTitle" le nom de section dans la langue du chant lié (ex: Couplet 1, Refrain, Pont).

Chant principal (cible de structure) :
${JSON.stringify(sanitizedPrimary)}

Chant lié (source des paroles à réaligner) :
${JSON.stringify(sanitizedSecondary)}`;

      const rawText = await gemini.generateJsonText({
        taskKey: 'align-linked-lyrics',
        prompt,
        systemInstruction:
          'Tu es un spécialiste de l’alignement bilingue de chants chrétiens. Tu réponds uniquement en JSON conforme au schéma demandé, en conservant exactement le nombre de blocs et le nombre exact de lignes par bloc du chant principal.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  index: { type: Type.INTEGER },
                  sectionTitle: { type: Type.STRING },
                  lines: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                },
                required: ['index', 'sectionTitle', 'lines']
              }
            }
          },
          required: ['blocks']
        }
      });

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          return res.status(502).json({ error: 'Réponse JSON invalide du modèle d’alignement.' });
        }
        parsed = JSON.parse(match[0]);
      }

      const alignedBlocks = sanitizedPrimary.map((orig: any, idx: number) => {
        const candidate =
          (Array.isArray(parsed?.blocks)
            ? parsed.blocks.find((b: any) => b?.index === idx) || parsed.blocks[idx]
            : null) || {};
        const rawLines: string[] = Array.isArray(candidate.lines)
          ? candidate.lines.map((l: any) => String(l ?? '').trim())
          : [];
        const alignedLines = orig.lines.map((_: string, lineIdx: number) => rawLines[lineIdx] ?? '');
        return {
          sectionTitle: String(candidate.sectionTitle || orig.sectionTitle),
          originalLines: orig.lines,
          translatedLines: alignedLines
        };
      });

      return res.json({
        ok: true,
        blocks: alignedBlocks
      });
    } catch (err: any) {
      console.error('Erreur /api/align-linked-lyrics:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Génération automatique de note de version (Nouveautés, Améliorations, Corrections) par IA
  app.post('/api/generate-changelog', requireFirebaseAuth, aiChangelogLimiter, async (req, res) => {
    try {
      const { roadmapItems, notes, latestVersion } = req.body || {};

      const cleanItems = (Array.isArray(roadmapItems) ? roadmapItems : [])
        .slice(0, 30)
        .map((item: any) => ({
          category: item?.category === 'bug' ? 'bug' : 'idea',
          featureName: typeof item?.featureName === 'string' ? item.featureName.trim().slice(0, 80) : '',
          title: typeof item?.title === 'string' ? item.title.trim().slice(0, 160) : '',
          description: typeof item?.description === 'string' ? item.description.trim().slice(0, 600) : ''
        }))
        .filter((item) => item.title.length > 0 || item.description.length > 0);

      const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 4000) : '';
      const cleanLatestVersion = typeof latestVersion === 'string' ? latestVersion.trim().slice(0, 40) : '';

      if (cleanItems.length === 0 && !cleanNotes) {
        return res.status(400).json({
          error: 'Sélectionnez au moins un ticket Roadmap ou saisissez quelques notes pour générer la publication.'
        });
      }

      const gemini = getGeminiFreeClient();
      if (!gemini) {
        return res.status(500).json({ error: 'Clé API Gemini non configurée dans Settings > Secrets.' });
      }

      const prompt = `Tu rédiges la prochaine note de version de l'application Melobook (gestion de répertoire musical, planning de répétitions et projection scénique).
${cleanLatestVersion ? `Dernière version publiée : ${cleanLatestVersion}\n` : ''}
Sources fournies par l'administrateur :
1) Tickets Roadmap & Bugs terminés inclus :
${cleanItems.length > 0 ? JSON.stringify(cleanItems, null, 2) : 'Aucun ticket sélectionné.'}

2) Notes libres / précisions de l'administrateur :
${cleanNotes || 'Aucune note complémentaire.'}

Consignes strictes :
- Rédige tout en français naturel, clair et positif pour les utilisateurs finaux (musiciens, chantres, responsables, techniciens régie) — sans jargon technique interne ni identifiants de tickets.
- "title" : un titre court et percutant résumant les évolutions majeures (max 120 caractères).
- "summary" : un court paragraphe introductif d'une ou deux phrases (max 300 caractères).
- Classe chaque changement dans la bonne liste (1 phrase concise par puce, sans puce ni tiret en début de chaîne, max 220 caractères par ligne) :
  * "features" (Nouveautés) : nouvelles fonctionnalités ou nouveaux écrans/outils ajoutés.
  * "improvements" (Améliorations) : optimisations d'ergonomie, de rapidité, d'affichage ou de flux existants.
  * "fixes" (Corrections) : bugs corrigés (y compris les tickets de catégorie "bug").
- Ne duplique pas un même point entre deux catégories et n'invente rien qui ne soit présent dans les sources fournies.
- Il doit y avoir au moins 1 élément non vide au total dans features, improvements ou fixes.`;

      const rawText = await gemini.generateJsonText({
        taskKey: 'generate-changelog',
        prompt,
        systemInstruction:
          'Tu es un responsable produit rédigeant des notes de version claires et structurées en français. Tu réponds uniquement en JSON valide conforme au schéma fourni.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            features: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            improvements: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            fixes: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ['title', 'summary', 'features', 'improvements', 'fixes']
        }
      });

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          return res.status(502).json({ error: 'Réponse JSON invalide du modèle de génération.' });
        }
        parsed = JSON.parse(match[0]);
      }

      const cleanList = (arr: unknown): string[] =>
        (Array.isArray(arr) ? arr : [])
          .map((item) => String(item ?? '').replace(/^\s*[-•*]\s*/, '').trim().slice(0, 300))
          .filter((item) => item.length > 0)
          .slice(0, 30);

      const features = cleanList(parsed?.features);
      const improvements = cleanList(parsed?.improvements);
      const fixes = cleanList(parsed?.fixes);

      if (features.length + improvements.length + fixes.length === 0) {
        return res.status(502).json({
          error: "L'IA n'a extrait aucun changement exploitable. Ajoutez quelques précisions dans vos notes."
        });
      }

      return res.json({
        ok: true,
        draft: {
          title: String(parsed?.title || 'Mise à jour Melobook').trim().slice(0, 160),
          summary: String(parsed?.summary || '').trim().slice(0, 1000),
          features,
          improvements,
          fixes
        }
      });
    } catch (err: any) {
      console.error('Erreur /api/generate-changelog:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Conversion multimodale d'un PDF (texte ou scan) vers un chant Melobook au format ChordPro via Gemini
  app.post('/api/convert-pdf-to-song', requireFirebaseAuth, aiPdfLimiter, async (req, res) => {
    const MAX_PDF_BYTES = 7 * 1024 * 1024;
    try {
      const { fileName, pdfBase64 } = req.body || {};
      const cleanFileName = typeof fileName === 'string' ? fileName.trim().slice(0, 180) : 'document.pdf';
      const rawBase64 = typeof pdfBase64 === 'string'
        ? pdfBase64.trim().replace(/^data:application\/pdf;base64,/i, '')
        : '';

      if (!rawBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
        return res.status(400).json({ error: 'Contenu PDF invalide ou manquant.' });
      }

      const compactBase64 = rawBase64.replace(/\s+/g, '');
      const pdfBuffer = Buffer.from(compactBase64, 'base64');
      if (pdfBuffer.length === 0) {
        return res.status(400).json({ error: 'Le fichier PDF est vide.' });
      }
      if (pdfBuffer.length > MAX_PDF_BYTES) {
        return res.status(413).json({
          error: 'Le fichier PDF dépasse la limite de 7 Mo pour la conversion IA. Essayez le mode Local ou compressez le PDF.'
        });
      }
      if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return res.status(400).json({ error: 'Le fichier transmis n’est pas un document PDF valide.' });
      }

      const ai = getRawAiClient();
      if (!ai) {
        return res.status(500).json({ error: 'Clé API Gemini non configurée dans Settings > Secrets.' });
      }

      const prompt = `Convertis cette partition / feuille de chant PDF (nom du fichier : "${cleanFileName}") en chant Melobook au format ChordPro strict.

Règles impératives :
1. Extrais les métadonnées visibles : "title", "artist", "key" (notation anglaise ex: C, G, Eb, Am, F#m ; "C" si introuvable), "tempo" (nombre entier BPM ou null si absent), "timeSignature" (ex: "4/4", "3/4", "6/8" ; "4/4" si absent), "language" (code ISO majuscule parmi FR, EN, ES, PT, DE, IT, HE, HT, OTHER), "ccli" (chaîne vide si absent), "copyright" (chaîne vide si absent).
2. Reconstruis l'intégralité du chant dans "contentChordPro" dans l'ordre exact de lecture (en gérant correctement les colonnes, répétitions lisibles et sauts de page).
3. Place chaque accord entre crochets directement à sa position syllabique dans la ligne de paroles : ex. "[G]Voici la pre[C]mière ligne" (ne laisse pas de ligne d'accords flottante au-dessus des paroles). Pour les passages instrumentaux sans paroles, écris les accords entre crochets espacés : ex. "[G] [C] [Em] [D]".
4. Convertis les accords en notation anglaise (Do=C, Ré=D, Mi=E, Fa=F, Sol=G, La=A, Si=B) tout en conservant les extensions/basses (m, 7, maj7, sus4, /F#, etc.).
5. Structure chaque section avec les directives ChordPro Melobook :
   - Intro / Outro / Instrumental / Interlude / Tag / Pré-refrain / Couplet : "{c: Nom de la section}" (ex: "{c: Couplet 1}", "{c: Intro}").
   - Refrain / Chorus : "{soc}" (ou "{soc: Refrain}" s'il est numéroté) puis les lignes puis "{eoc}".
   - Pont / Bridge : "{sob}" (ou "{sob: Pont}") puis les lignes puis "{eob}".
6. N'inclus PAS les balises {title:...}, {artist:...}, {key:...}, {tempo:...}, {time:...}, {ccli:...}, {copyright:...} dans "contentChordPro" (elles sont renvoyées dans les champs JSON dédiés).
7. N'invente jamais de paroles ou d'accords absents du document. Si le PDF contient un seul avertissement utile (ex: page partiellement illisible, partition sans accords, plusieurs chants détectés), ajoute-le dans "warnings".`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: compactBase64
          },
          {
            type: 'text',
            text: prompt
          }
        ],
        system_instruction:
          'Tu es un expert en transcription musicale et en syntaxe ChordPro pour Melobook. Tu réponds exclusivement en JSON valide conforme au schéma fourni.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              artist: { type: 'string' },
              key: { type: 'string' },
              tempo: { type: ['integer', 'null'] },
              timeSignature: { type: 'string' },
              language: { type: 'string' },
              ccli: { type: 'string' },
              copyright: { type: 'string' },
              contentChordPro: { type: 'string' },
              warnings: {
                type: 'array',
                items: { type: 'string' }
              }
            },
            required: ['title', 'artist', 'key', 'tempo', 'timeSignature', 'language', 'ccli', 'copyright', 'contentChordPro', 'warnings']
          }
        }
      });

      const rawText = (interaction.output_text || '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Réponse vide du modèle Gemini.' });
      }

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          return res.status(502).json({ error: 'Réponse JSON invalide du modèle Gemini.' });
        }
        parsed = JSON.parse(match[0]);
      }

      const contentChordPro = String(parsed?.contentChordPro || '').trim();
      if (!contentChordPro) {
        return res.status(422).json({
          error: 'Aucun contenu de chant exploitable n’a été extrait de ce PDF.'
        });
      }

      const rawTempo = parsed?.tempo;
      const tempo =
        typeof rawTempo === 'number' && Number.isFinite(rawTempo) && rawTempo >= 30 && rawTempo <= 300
          ? Math.round(rawTempo)
          : null;

      const allowedLangs = new Set(['FR', 'EN', 'ES', 'PT', 'DE', 'IT', 'HE', 'HT', 'OTHER']);
      const rawLang = String(parsed?.language || 'FR').trim().toUpperCase();
      const language = allowedLangs.has(rawLang) ? rawLang : 'FR';

      const warnings = (Array.isArray(parsed?.warnings) ? parsed.warnings : [])
        .map((w: any) => String(w || '').trim().slice(0, 240))
        .filter(Boolean)
        .slice(0, 5);

      return res.json({
        ok: true,
        song: {
          title: String(parsed?.title || cleanFileName.replace(/\.pdf$/i, '')).trim().slice(0, 180) || 'Nouveau Chant',
          artist: String(parsed?.artist || '').trim().slice(0, 180),
          key: String(parsed?.key || 'C').trim().slice(0, 16) || 'C',
          tempo,
          timeSignature: String(parsed?.timeSignature || '4/4').trim().slice(0, 12) || '4/4',
          language,
          ccli: String(parsed?.ccli || '').trim().slice(0, 40),
          copyright: String(parsed?.copyright || '').trim().slice(0, 240),
          contentChordPro: contentChordPro.slice(0, 60000),
          warnings
        }
      });
    } catch (err: any) {
      console.error('Erreur /api/convert-pdf-to-song:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Désactiver la mise en cache sur les points d'entrée HTML, le SW et le manifeste de version (sans bloquer l'ETag Vite des modules dev)
  app.use((req, res, next) => {
    if (
      req.path === '/' ||
      req.path === '/sw.js' ||
      req.path === '/version.json' ||
      req.path.endsWith('.html')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const isHtmlRoute =
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/@') &&
        !req.path.startsWith('/src/') &&
        !req.path.startsWith('/node_modules/') &&
        !path.extname(req.path);

      if (!isHtmlRoute) return next();

      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const fsPromises = await import('fs/promises');
        const rawHtml = await fsPromises.readFile(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const ogConfig = await getServerOpenGraphConfig();
        const finalHtml = injectOpenGraphHtml(transformed, ogConfig, req);
        res.status(200);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
        return res.send(finalHtml);
      } catch (err) {
        return next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const noStoreFiles = new Set(['index.html', 'sw.js', 'version.json', 'manifest.json']);
    app.use(express.static(distPath, {
      index: false,
      setHeaders: (res, filePath) => {
        if (noStoreFiles.has(path.basename(filePath))) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      }
    }));
    app.get('*', async (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      try {
        const fsPromises = await import('fs/promises');
        const rawHtml = await fsPromises.readFile(path.join(distPath, 'index.html'), 'utf-8');
        const ogConfig = await getServerOpenGraphConfig();
        const finalHtml = injectOpenGraphHtml(rawHtml, ogConfig, req);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(finalHtml);
      } catch {
        return res.sendFile(path.join(distPath, 'index.html'));
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur Melobook démarré sur http://localhost:${PORT}`);
  });
}

startServer();
