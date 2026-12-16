import { OpenGraphAspectRatio, OpenGraphConfig, OpenGraphTwitterCard } from '../types';
import { normalizeHexColor } from './brandingUtils';

export const OPEN_GRAPH_MAX_IMAGE_CHARS = 480000;
export const DEFAULT_OPEN_GRAPH_IMAGE_PATH = '/pwa-512x512.png';

export const OPEN_GRAPH_ASPECT_PRESETS: Record<
  OpenGraphAspectRatio,
  { id: OpenGraphAspectRatio; label: string; shortLabel: string; width: number; height: number }
> = {
  '1.91:1': {
    id: '1.91:1',
    label: 'Paysage 1.91:1 (1200×630)',
    shortLabel: 'Paysage 1.91:1',
    width: 1200,
    height: 630
  },
  '1:1': {
    id: '1:1',
    label: 'Carré 1:1 (800×800)',
    shortLabel: 'Carré 1:1',
    width: 800,
    height: 800
  }
};

export const DEFAULT_OPEN_GRAPH_CONFIG: OpenGraphConfig = {
  id: 'open_graph',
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

export function isValidTwitterCard(val: unknown): val is OpenGraphTwitterCard {
  return val === 'summary_large_image' || val === 'summary';
}

export function isValidOpenGraphAspectRatio(val: unknown): val is OpenGraphAspectRatio {
  return val === '1.91:1' || val === '1:1';
}

export function isSafeOpenGraphImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 24 || value.length > OPEN_GRAPH_MAX_IMAGE_CHARS) {
    return false;
  }
  return (
    value.startsWith('data:image/jpeg;base64,') ||
    value.startsWith('data:image/png;base64,')
  );
}

function clampString(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function sanitizeOpenGraphConfig(raw: unknown): OpenGraphConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const customImageDataUrl =
    input.imageMode === 'custom' && isSafeOpenGraphImageDataUrl(input.customImageDataUrl)
      ? input.customImageDataUrl
      : null;

  const rawVersion = typeof input.imageVersion === 'number' && Number.isFinite(input.imageVersion) && input.imageVersion >= 0
    ? Math.floor(input.imageVersion)
    : 0;

  return {
    id: 'open_graph',
    siteName: clampString(input.siteName, DEFAULT_OPEN_GRAPH_CONFIG.siteName, 80),
    title: clampString(input.title, DEFAULT_OPEN_GRAPH_CONFIG.title, 120),
    description: clampString(input.description, DEFAULT_OPEN_GRAPH_CONFIG.description, 300),
    twitterCard: isValidTwitterCard(input.twitterCard)
      ? input.twitterCard
      : DEFAULT_OPEN_GRAPH_CONFIG.twitterCard,
    imageMode: customImageDataUrl ? 'custom' : 'default',
    imageAspectRatio: isValidOpenGraphAspectRatio(input.imageAspectRatio)
      ? input.imageAspectRatio
      : DEFAULT_OPEN_GRAPH_CONFIG.imageAspectRatio,
    customImageDataUrl,
    imageVersion: rawVersion,
    updatedBy: typeof input.updatedBy === 'string' ? input.updatedBy : undefined,
    updatedAt: input.updatedAt
  };
}

export interface OpenGraphCropState {
  aspectRatio: OpenGraphAspectRatio;
  zoom: number;
  offsetX: number; // output-space offset from center in px
  offsetY: number; // output-space offset from center in px
  bgColor: string;
}

export function drawOpenGraphCropCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  outWidth: number,
  outHeight: number,
  crop: Omit<OpenGraphCropState, 'aspectRatio'>
): void {
  const safeBg = normalizeHexColor(crop.bgColor, '#0A0A0B');
  ctx.fillStyle = safeBg;
  ctx.fillRect(0, 0, outWidth, outHeight);

  const imgW = Math.max(1, img.naturalWidth || img.width);
  const imgH = Math.max(1, img.naturalHeight || img.height);
  const coverScale = Math.max(outWidth / imgW, outHeight / imgH);
  const safeZoom = Math.max(0.25, Math.min(4, crop.zoom));
  const drawW = imgW * coverScale * safeZoom;
  const drawH = imgH * coverScale * safeZoom;
  const drawX = (outWidth - drawW) / 2 + crop.offsetX;
  const drawY = (outHeight - drawH) / 2 + crop.offsetY;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

export function exportCroppedOpenGraphDataUrl(
  img: HTMLImageElement,
  crop: OpenGraphCropState
): string {
  const preset = OPEN_GRAPH_ASPECT_PRESETS[crop.aspectRatio];
  const canvas = document.createElement('canvas');
  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Traitement d'image indisponible.");
  }

  drawOpenGraphCropCanvas(ctx, img, preset.width, preset.height, crop);

  for (const quality of [0.9, 0.8, 0.68, 0.56]) {
    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    if (jpegUrl.startsWith('data:image/jpeg;base64,') && jpegUrl.length <= OPEN_GRAPH_MAX_IMAGE_CHARS) {
      return jpegUrl;
    }
  }

  throw new Error("L'image recadrée dépasse la taille maximale autorisée.");
}

export function readImageFileAsElement(file: File): Promise<{ img: HTMLImageElement; dataUrl: string }> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('Format non pris en charge. Utilisez un fichier PNG, JPG, WebP ou SVG.'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => resolve({ img, dataUrl });
      img.onerror = () => reject(new Error("Impossible de charger cette image."));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.readAsDataURL(file);
  });
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function getOpenGraphImageUrl(config: OpenGraphConfig, origin?: string): string {
  const baseOrigin = origin || (typeof window !== 'undefined' ? window.location.origin : '');
  const path =
    config.imageMode === 'custom' && config.customImageDataUrl
      ? `/api/og-image?v=${config.imageVersion || 1}`
      : DEFAULT_OPEN_GRAPH_IMAGE_PATH;
  return baseOrigin ? `${baseOrigin}${path}` : path;
}

export function applyOpenGraphToDocument(config: OpenGraphConfig): void {
  if (typeof document === 'undefined') return;
  const clean = sanitizeOpenGraphConfig(config);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const imageUrl = getOpenGraphImageUrl(clean, origin);

  document.title = clean.title;
  upsertMetaTag('name', 'description', clean.description);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:site_name', clean.siteName);
  upsertMetaTag('property', 'og:title', clean.title);
  upsertMetaTag('property', 'og:description', clean.description);
  upsertMetaTag('property', 'og:image', imageUrl);
  if (canonicalUrl) {
    upsertMetaTag('property', 'og:url', canonicalUrl);
  }
  upsertMetaTag('name', 'twitter:card', clean.twitterCard);
  upsertMetaTag('name', 'twitter:title', clean.title);
  upsertMetaTag('name', 'twitter:description', clean.description);
  upsertMetaTag('name', 'twitter:image', imageUrl);
}
