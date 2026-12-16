import fs from 'fs';
import path from 'path';
import type { Request } from 'express';

export interface ServerOpenGraphConfig {
  siteName: string;
  title: string;
  description: string;
  twitterCard: 'summary_large_image' | 'summary';
  imageMode: 'default' | 'custom';
  imageAspectRatio: '1.91:1' | '1:1';
  customImageDataUrl: string | null;
  imageVersion: number;
}

const DEFAULT_SERVER_OG: ServerOpenGraphConfig = {
  siteName: 'Melobook',
  title: 'Melobook',
  description:
    'Application PWA complète de gestion de chants et de setlists au format ChordPro pour musiciens et groupes, avec mode scène, transposition en temps réel, auto-scroll et synchronisation.',
  twitterCard: 'summary_large_image',
  imageMode: 'default',
  imageAspectRatio: '1.91:1',
  customImageDataUrl: null,
  imageVersion: 0
};

interface FirebaseAppletJson {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

let cachedFirebaseMeta: FirebaseAppletJson | null = null;
function getFirebaseMeta(): FirebaseAppletJson {
  if (cachedFirebaseMeta) return cachedFirebaseMeta;
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8');
    cachedFirebaseMeta = JSON.parse(raw) as FirebaseAppletJson;
  } catch {
    cachedFirebaseMeta = {};
  }
  return cachedFirebaseMeta;
}

let cachedOg: { value: ServerOpenGraphConfig; expiresAt: number } | null = null;
const CACHE_TTL_MS = 60_000;

export function invalidateOpenGraphCache(): void {
  cachedOg = null;
}

function readFsString(fields: Record<string, any>, key: string, fallback: string, maxLen: number): string {
  const val = fields?.[key]?.stringValue;
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function readFsNumber(fields: Record<string, any>, key: string, fallback: number): number {
  const node = fields?.[key];
  if (!node) return fallback;
  const num = Number(node.integerValue ?? node.doubleValue ?? fallback);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : fallback;
}

export async function getServerOpenGraphConfig(): Promise<ServerOpenGraphConfig> {
  const now = Date.now();
  if (cachedOg && cachedOg.expiresAt > now) {
    return cachedOg.value;
  }

  const fb = getFirebaseMeta();
  if (!fb.projectId || !fb.firestoreDatabaseId || !fb.apiKey) {
    return DEFAULT_SERVER_OG;
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.firestoreDatabaseId)}/documents/app_config/open_graph?key=${encodeURIComponent(
      fb.apiKey
    )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) {
      cachedOg = { value: DEFAULT_SERVER_OG, expiresAt: now + 15_000 };
      return DEFAULT_SERVER_OG;
    }

    const doc: any = await res.json();
    const fields = doc?.fields || {};
    const rawCard = readFsString(fields, 'twitterCard', DEFAULT_SERVER_OG.twitterCard, 32);
    const rawRatio = readFsString(fields, 'imageAspectRatio', DEFAULT_SERVER_OG.imageAspectRatio, 16);
    const rawMode = readFsString(fields, 'imageMode', DEFAULT_SERVER_OG.imageMode, 16);
    const rawImage = fields?.customImageDataUrl?.stringValue;
    const validImage =
      typeof rawImage === 'string' &&
      rawImage.length >= 24 &&
      rawImage.length <= 480000 &&
      (rawImage.startsWith('data:image/jpeg;base64,') || rawImage.startsWith('data:image/png;base64,'))
        ? rawImage
        : null;

    const config: ServerOpenGraphConfig = {
      siteName: readFsString(fields, 'siteName', DEFAULT_SERVER_OG.siteName, 80),
      title: readFsString(fields, 'title', DEFAULT_SERVER_OG.title, 120),
      description: readFsString(fields, 'description', DEFAULT_SERVER_OG.description, 300),
      twitterCard: rawCard === 'summary' ? 'summary' : 'summary_large_image',
      imageMode: rawMode === 'custom' && validImage ? 'custom' : 'default',
      imageAspectRatio: rawRatio === '1:1' ? '1:1' : '1.91:1',
      customImageDataUrl: validImage,
      imageVersion: readFsNumber(fields, 'imageVersion', 0)
    };

    cachedOg = { value: config, expiresAt: now + CACHE_TTL_MS };
    return config;
  } catch {
    return cachedOg?.value || DEFAULT_SERVER_OG;
  }
}

export function decodeOpenGraphImageBuffer(
  config: ServerOpenGraphConfig
): { buffer: Buffer; mimeType: string } | null {
  if (config.imageMode !== 'custom' || !config.customImageDataUrl) return null;
  const match = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(config.customImageDataUrl);
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0) return null;
    return { buffer, mimeType: match[1] };
  } catch {
    return null;
  }
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolvePublicOrigin(req: Request): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'https';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function injectOpenGraphHtml(
  html: string,
  config: ServerOpenGraphConfig,
  req: Request
): string {
  const origin = resolvePublicOrigin(req);
  const pageUrl = `${origin}${req.originalUrl || '/'}`;
  const isCustomImage = config.imageMode === 'custom' && Boolean(config.customImageDataUrl);
  const imageUrl = isCustomImage
    ? `${origin}/api/og-image?v=${config.imageVersion || 1}`
    : `${origin}/pwa-512x512.png`;
  const imgWidth = isCustomImage ? (config.imageAspectRatio === '1:1' ? '800' : '1200') : '512';
  const imgHeight = isCustomImage ? (config.imageAspectRatio === '1:1' ? '800' : '630') : '512';

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(config.title)}</title>`)
    .replace(/<meta\s+[^>]*name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']twitter:[^"']+["'][^>]*>\s*/gi, '');

  const metaBlock = [
    `    <meta name="description" content="${escapeHtmlAttr(config.description)}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="${escapeHtmlAttr(config.siteName)}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(pageUrl)}" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(config.title)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(config.description)}" />`,
    `    <meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `    <meta property="og:image:width" content="${imgWidth}" />`,
    `    <meta property="og:image:height" content="${imgHeight}" />`,
    `    <meta name="twitter:card" content="${escapeHtmlAttr(config.twitterCard)}" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(config.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(config.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(imageUrl)}" />`
  ].join('\n');

  return out.replace('</head>', `${metaBlock}\n  </head>`);
}
