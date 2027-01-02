import { safeStorageGet, safeStorageSet } from './safeStorage';
export type PersistedSetlistFilter = 'assigned' | 'all_admin';
export type PersistedSetlistSort = 'recent' | 'name' | 'songs';
export type PersistedSongSort = 'title' | 'artist' | 'tempo' | 'duration' | 'recent';
export type PersistedPlanningSubTab = 'planning' | 'overview' | 'matrix';
export type PersistedPlanningScope = 'all' | 'mine';

export function resolveSetlistFilterPref(
  saved: string | null,
  canManageSetlists: boolean
): PersistedSetlistFilter {
  if (!canManageSetlists) return 'assigned';
  if (saved === 'assigned' || saved === 'all_admin') return saved;
  return 'all_admin';
}

export function resolveSetlistSortPref(saved: string | null): PersistedSetlistSort {
  if (saved === 'recent' || saved === 'name' || saved === 'songs') return saved;
  return 'recent';
}

export function resolveSongSortPref(saved: string | null): PersistedSongSort {
  if (
    saved === 'title' ||
    saved === 'artist' ||
    saved === 'tempo' ||
    saved === 'duration' ||
    saved === 'recent'
  ) {
    return saved;
  }
  return 'title';
}

export function resolvePlanningSubTabPref(
  saved: string | null,
  canManagePlanning: boolean,
  groupDefault?: PersistedPlanningSubTab | string | null
): PersistedPlanningSubTab {
  const candidate = saved === 'planning' || saved === 'overview' || saved === 'matrix'
    ? saved
    : groupDefault;
  if (candidate === 'overview') return 'overview';
  if (candidate === 'matrix' && canManagePlanning) return 'matrix';
  return 'planning';
}

export function resolvePlanningScopePref(saved: string | null): PersistedPlanningScope {
  if (saved === 'mine' || saved === 'all') return saved;
  return 'all';
}

export function readStoragePref(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? safeStorageGet(key) : null;
  } catch {
    return null;
  }
}

export function writeStoragePref(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      safeStorageSet(key, value);
    }
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export function buildScopedPrefKey(baseKey: string, uid?: string | null): string {
  const scope = (uid || '').trim() || 'guest';
  return `${baseKey}:${scope}`;
}

export function readScopedStoragePref(baseKey: string, uid?: string | null): string | null {
  const scoped = readStoragePref(buildScopedPrefKey(baseKey, uid));
  if (scoped !== null) return scoped;
  // fallback to legacy unscoped key for seamless migration
  return readStoragePref(baseKey);
}

export function writeScopedStoragePref(baseKey: string, uid: string | null | undefined, value: string): void {
  writeStoragePref(buildScopedPrefKey(baseKey, uid), value);
}
