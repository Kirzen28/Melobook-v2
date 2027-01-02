import { ComponentType, lazy, LazyExoticComponent } from 'react';
import { safeSessionGet, safeSessionSet } from './safeStorage';

const RELOAD_GUARD_KEY = 'melobook_chunk_reload_ts';
const RELOAD_COOLDOWN_MS = 30_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    message
  );
}

export interface LazyRetryOptions {
  retries?: number;
  retryDelayMs?: number;
  onReload?: () => void;
}

export async function loadWithRetry<T>(
  importer: () => Promise<T>,
  options: LazyRetryOptions = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 400;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (!isDynamicImportError(error) || attempt === retries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
    }
  }

  if (
    isDynamicImportError(lastError) &&
    typeof window !== 'undefined' &&
    typeof window.sessionStorage !== 'undefined'
  ) {
    try {
      const lastReloadTs = Number(safeSessionGet(RELOAD_GUARD_KEY) || '0');
      if (!Number.isFinite(lastReloadTs) || Date.now() - lastReloadTs > RELOAD_COOLDOWN_MS) {
        safeSessionSet(RELOAD_GUARD_KEY, String(Date.now()));
        if (options.onReload) {
          options.onReload();
        } else {
          window.location.reload();
        }
        return new Promise<T>(() => {});
      }
    } catch {
      // Fall through to ErrorBoundary when storage is blocked
    }
  }

  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(() => loadWithRetry(importer));
}
