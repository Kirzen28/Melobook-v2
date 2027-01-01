import { authFetch } from './authFetch';
import { MediaPresentationState, MediaType, inferMediaTypeFromUrl } from './presentationUtils';

export const MAX_PDF_PAGES = 50;
export const ACCEPT_MEDIA_FILES = '.pdf,image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,video/*,audio/*';

export interface MediaImportResult {
  items: MediaPresentationState[];
  rejectedNames: string[];
  failedNames: string[];
  warnings: string[];
}

export function isExternalFileDrag(dataTransfer: DataTransfer | null | undefined): boolean {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types || []).includes('Files');
}

export function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').trim() || fileName;
}

export function detectImportMediaType(file: Pick<File, 'name' | 'type'>): MediaType | null {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/svg+xml') return null; // rejeté par le cache média serveur pour raisons de sécurité
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';

  const extMatch = (file.name || '').match(/\.([a-z0-9]{2,5})$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  if (ext === 'svg') return null;

  const inferred = inferMediaTypeFromUrl(file.name);
  return inferred.confident ? inferred.type : null;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed')));
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadPresentationMediaBlob(
  blob: Blob,
  mimeType: string,
  fallbackUrl: string,
  allowDataUrlFallback = false
): Promise<string> {
  try {
    const res = await authFetch('/api/presentation-media', {
      method: 'POST',
      headers: {
        'Content-Type': mimeType || blob.type || 'application/octet-stream',
      },
      body: blob,
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.url === 'string' && data.url) {
        return data.url;
      }
    }
  } catch {}

  if (allowDataUrlFallback && blob.size <= 4 * 1024 * 1024) {
    try {
      return await readBlobAsDataUrl(blob);
    } catch {}
  }

  return fallbackUrl;
}

async function renderPdfPagesToBlobs(
  file: File,
  onPageProgress?: (pageNum: number, totalPages: number) => void
): Promise<{ blobs: Blob[]; totalPages: number; truncated: boolean }> {
  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const pagesToRender = Math.min(totalPages, MAX_PDF_PAGES);
  const truncated = totalPages > MAX_PDF_PAGES;
  const blobs: Blob[] = [];

  try {
    for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
      onPageProgress?.(pageNum, pagesToRender);
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxWidth = 1920;
      const maxHeight = 1080;
      const scale = Math.min(2, maxWidth / Math.max(1, baseViewport.width), maxHeight / Math.max(1, baseViewport.height));
      const viewport = page.getViewport({ scale: Math.max(0.5, scale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Impossible d’initialiser le rendu canvas PDF');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error(`Conversion JPEG échouée (page ${pageNum})`))),
          'image/jpeg',
          0.85
        );
      });
      blobs.push(blob);

      // Libère immédiatement la mémoire du canvas entre les pages
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    try {
      await loadingTask.destroy();
    } catch {}
  }

  if (blobs.length === 0) {
    throw new Error('Aucune page exploitable dans ce PDF');
  }

  return { blobs, totalPages, truncated };
}

export async function importFilesToMediaStates(
  files: File[],
  options?: {
    isLoop?: boolean;
    isMuted?: boolean;
    onProgress?: (label: string) => void;
  }
): Promise<MediaImportResult> {
  const items: MediaPresentationState[] = [];
  const rejectedNames: string[] = [];
  const failedNames: string[] = [];
  const warnings: string[] = [];

  const isLoop = options?.isLoop ?? true;
  const isMuted = options?.isMuted ?? false;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const detectedType = detectImportMediaType(file);
    if (!detectedType) {
      rejectedNames.push(file.name);
      continue;
    }

    const title = stripFileExtension(file.name);

    try {
      if (detectedType === 'pdf') {
        options?.onProgress?.(`Conversion PDF « ${title} »…`);
        const { blobs, totalPages, truncated } = await renderPdfPagesToBlobs(file, (pageNum, count) => {
          options?.onProgress?.(`Import PDF (${title}) : page ${pageNum} / ${count}…`);
        });

        if (truncated) {
          warnings.push(`« ${file.name} » limité aux ${MAX_PDF_PAGES} premières pages sur ${totalPages}.`);
        }

        const pageUrls: string[] = [];
        for (let pIdx = 0; pIdx < blobs.length; pIdx++) {
          options?.onProgress?.(`Envoi PDF (${title}) : page ${pIdx + 1} / ${blobs.length}…`);
          const blob = blobs[pIdx];
          const objectUrl = URL.createObjectURL(blob);
          const resolvedUrl = await uploadPresentationMediaBlob(blob, 'image/jpeg', objectUrl, pIdx === 0);
          if (resolvedUrl !== objectUrl) {
            URL.revokeObjectURL(objectUrl);
          }
          pageUrls.push(resolvedUrl);
        }

        items.push({
          isActive: false,
          type: 'pdf',
          source: 'local',
          url: pageUrls[0],
          title,
          pageUrls,
          pageCount: pageUrls.length,
          pageIndex: 0,
        });
      } else {
        options?.onProgress?.(
          files.length > 1
            ? `Import (${i + 1} / ${files.length}) : ${title}…`
            : `Import : ${title}…`
        );
        const objectUrl = URL.createObjectURL(file);
        const resolvedUrl = await uploadPresentationMediaBlob(
          file,
          file.type || 'application/octet-stream',
          objectUrl,
          detectedType === 'image'
        );
        if (resolvedUrl !== objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }

        items.push({
          isActive: false,
          type: detectedType,
          source: 'local',
          url: resolvedUrl,
          title,
          isLoop,
          isMuted: detectedType === 'video' ? isMuted : false,
        });
      }
    } catch {
      failedNames.push(file.name);
    }
  }

  return { items, rejectedNames, failedNames, warnings };
}
