import { Song, Setlist } from '../types';
import { 
  saveSongToIndexedDB, 
  saveSongsToIndexedDB, 
  getSongFromIndexedDB, 
  getAllSongsFromIndexedDB,
  saveSetlistToIndexedDB,
  saveSetlistsToIndexedDB,
  getSetlistFromIndexedDB,
  getAllSetlistsFromIndexedDB,
  getOfflineStorageStats,
  clearIndexedDB
} from './indexedDB';
import { safeSessionGet, safeSessionSet, safeStorageGet, safeStorageSet } from './safeStorage';

const DATA_CACHE_NAME = 'melobook-data-v5';
export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.length > 0
    ? __APP_BUILD_ID__
    : 'dev';
export const APP_CACHE_VERSION = APP_BUILD_ID;
const CACHE_VERSION_KEY = 'melobook_app_cache_version';
const AUTO_RELOAD_GUARD_KEY = 'melobook_auto_reload_guard';
const AUTO_RELOAD_COOLDOWN_MS = 60_000;

export interface AppBuildInfo {
  buildId: string;
  shortId: string;
  formattedDate: string;
  displayLabel: string;
}

export interface AppUpdateCheckResult {
  hasUpdate: boolean;
  remoteBuildId?: string;
  reason: 'sw' | 'manifest' | 'none';
}

export function formatBuildInfo(rawBuildId: string = APP_BUILD_ID): AppBuildInfo {
  const buildId = rawBuildId || 'dev';
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})-([a-z0-9]+)$/i.exec(buildId);
  if (!match) {
    return {
      buildId,
      shortId: buildId.slice(-4) || 'dev',
      formattedDate: buildId === 'dev' ? 'Aperçu local' : buildId,
      displayLabel: buildId === 'dev' ? 'Aperçu local' : `Build ${buildId}`,
    };
  }

  const [, year, month, day, hour, minute, second, suffix] = match;
  const utcDate = new Date(Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ));

  const formattedDate = Number.isNaN(utcDate.getTime())
    ? `${day}/${month}/${year} ${hour}:${minute}`
    : new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(utcDate);

  const shortId = suffix.toLowerCase();
  return {
    buildId,
    shortId,
    formattedDate,
    displayLabel: `${formattedDate} · #${shortId}`,
  };
}

export function canAutoReloadForBuild(targetBuildId: string): boolean {
  if (typeof window === 'undefined' || !window.sessionStorage) return false;
  try {
    const raw = safeSessionGet(AUTO_RELOAD_GUARD_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { buildId?: string; ts?: number };
    if (
      parsed.buildId === targetBuildId &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < AUTO_RELOAD_COOLDOWN_MS
    ) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function markAutoReloadForBuild(targetBuildId: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    safeSessionSet(
      AUTO_RELOAD_GUARD_KEY,
      JSON.stringify({ buildId: targetBuildId, ts: Date.now() })
    );
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function isOfflineDataCacheName(name: string): boolean {
  return name === DATA_CACHE_NAME || name.startsWith('melobook-data-');
}

export interface PWAEnvironmentInfo {
  isInstalled: boolean;
  isIOS: boolean;
}

export function detectPWAEnvironment(): PWAEnvironmentInfo {
  if (typeof window === 'undefined') {
    return { isInstalled: false, isIOS: false };
  }
  const isStandalone =
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const ua = (window.navigator?.userAgent || '').toLowerCase();
  const maxTouchPoints = window.navigator?.maxTouchPoints || 0;
  const isIPadDesktopMode = /macintosh/.test(ua) && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadDesktopMode;

  return { isInstalled: Boolean(isStandalone), isIOS };
}

export function isDevEnvironmentHost(): boolean {
  if (typeof window === 'undefined') return false;
  const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  return (
    isDev ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.includes('ais-dev-') ||
    window.location.port === '3000'
  );
}

/**
 * Vérifie et force une purge sélective du cache applicatif en cas de nouvelle version,
 * tout en préservant intégralement les chants et setlists hors-ligne.
 */
export function runHardCacheCheck(): void {
  if (typeof window === 'undefined') return;

  try {
    const storedVersion = safeStorageGet(CACHE_VERSION_KEY);
    if (storedVersion !== APP_CACHE_VERSION) {
      if ('caches' in window) {
        caches.keys().then((names) => {
          names.forEach((name) => {
            if (!isOfflineDataCacheName(name)) {
              caches.delete(name);
            }
          });
        });
      }

      if ('serviceWorker' in navigator) {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'PURGE_APP_CACHES' });
        }
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => r.update().catch(() => {}));
        });
      }

      safeStorageSet(CACHE_VERSION_KEY, APP_CACHE_VERSION);
    }
  } catch (err) {
    console.warn('Vérification version cache PWA note:', err);
  }
}

/**
 * Vide uniquement les caches de l'application (HTML/JS/CSS et Service Worker),
 * conserve tous les chants hors-ligne (IndexedDB + melobook-data-*), puis recharge la page.
 */
export async function refreshAppCachePreservingOfflineData(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !isOfflineDataCacheName(key))
          .map((key) => caches.delete(key))
      );
    }

    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const waitingWorker = registrations.find((reg) => reg.waiting)?.waiting;

      if (waitingWorker) {
        await new Promise<void>((resolve) => {
          const timeoutId = window.setTimeout(resolve, 800);
          const onControllerChange = () => {
            window.clearTimeout(timeoutId);
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
            resolve();
          };
          navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        });
      } else {
        // Si la mise à jour vient du manifeste de build avant l'installation SW, désenregistrer pour repartir sur un SW neuf
        await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
      }
    }

    safeStorageSet(CACHE_VERSION_KEY, APP_CACHE_VERSION);
  } catch (e) {
    console.warn('Erreur lors du rafraîchissement du cache applicatif:', e);
  }

  window.location.reload();
}

/**
 * Compatibilité : alias conservé pour toute purge forcée complète.
 */
export async function forceHardCacheRefresh(): Promise<void> {
  await refreshAppCachePreservingOfflineData();
}

/**
 * Vérifie de manière détaillée si une nouvelle version publiée est disponible
 * (Service Worker en attente ou buildId serveur différent).
 */
export async function checkForAppUpdateDetailed(): Promise<AppUpdateCheckResult> {
  if (typeof window === 'undefined') return { hasUpdate: false, reason: 'none' };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { hasUpdate: false, reason: 'none' };
  }

  let swHasWaiting = false;
  try {
    if ('serviceWorker' in navigator && !isDevEnvironmentHost()) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        if (reg.waiting) {
          swHasWaiting = true;
          break;
        }
        await reg.update().catch(() => {});
        if (reg.waiting) {
          swHasWaiting = true;
          break;
        }
      }
    }
  } catch {
    // Ignore SW errors and continue to build version check
  }

  try {
    const currentBuildId = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : '';
    if (currentBuildId) {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await res.json()) as { buildId?: unknown };
          if (typeof data?.buildId === 'string' && data.buildId.length > 0 && data.buildId !== currentBuildId) {
            return { hasUpdate: true, remoteBuildId: data.buildId, reason: 'manifest' };
          }
        }
      }
    }
  } catch {
    // Offline or transient network error
  }

  if (swHasWaiting) {
    return { hasUpdate: true, reason: 'sw' };
  }

  return { hasUpdate: false, reason: 'none' };
}

/**
 * Vérifie si une nouvelle version publiée est disponible.
 */
export async function checkForAppUpdate(): Promise<boolean> {
  const res = await checkForAppUpdateDetailed();
  return res.hasUpdate;
}

export function registerServiceWorker(
  onSuccess?: () => void,
  onUpdate?: () => void
): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  runHardCacheCheck();

  if (isDevEnvironmentHost()) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          if (key.startsWith('melobook-static') || key.startsWith('melobook-runtime')) {
            caches.delete(key);
          }
        }
      });
    }
    return () => {};
  }

  let activeRegistration: ServiceWorkerRegistration | null = null;
  let updateTimerId: number | null = null;

  const checkRegUpdate = () => {
    if (activeRegistration) {
      if (activeRegistration.waiting && onUpdate) {
        onUpdate();
      }
      activeRegistration.update().catch(() => {});
    }
  };

  const handleLoad = () => {
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(APP_CACHE_VERSION)}`, { updateViaCache: 'none' })
      .then((registration) => {
        activeRegistration = registration;
        registration.update().catch(() => {});

        if (registration.waiting && onUpdate) {
          onUpdate();
        }

        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (installingWorker) {
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  if (onUpdate) onUpdate();
                } else {
                  if (onSuccess) onSuccess();
                }
              }
            });
          }
        });
      })
      .catch((err) => {
        console.warn('Enregistrement Service Worker note:', err);
      });
  };

  const handleVisibility = () => {
    if (!document.hidden) {
      checkRegUpdate();
    }
  };

  if (document.readyState === 'complete') {
    handleLoad();
  } else {
    window.addEventListener('load', handleLoad);
  }

  document.addEventListener('visibilitychange', handleVisibility);
  updateTimerId = window.setInterval(checkRegUpdate, 180_000);

  return () => {
    window.removeEventListener('load', handleLoad);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (updateTimerId !== null) {
      window.clearInterval(updateTimerId);
    }
  };
}

async function writeJsonToCache(urlPath: string, data: any): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return false;
  }
  try {
    const cache = await window.caches.open(DATA_CACHE_NAME);
    const response = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Melobook-Offline': 'true',
        'X-Cache-Time': new Date().toISOString()
      }
    });
    await cache.put(new Request(urlPath), response);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Met en cache un chant dans IndexedDB, dans le CacheStorage du navigateur,
 * et notifie le Service Worker actif.
 */
export function getOfflineCachePaths(groupId?: string): {
  songsList: string;
  setlistsList: string;
  songItem: (songId: string) => string;
  setlistItem: (setlistId: string) => string;
} {
  const safeGroup = groupId && /^[a-zA-Z0-9_-]{1,128}$/.test(groupId.trim()) ? groupId.trim() : '';
  const base = safeGroup ? `/offline-data/groups/${safeGroup}` : '/offline-data';
  return {
    songsList: `${base}/songs`,
    setlistsList: `${base}/setlists`,
    songItem: (songId: string) => `${base}/songs/${songId}`,
    setlistItem: (setlistId: string) => `${base}/setlists/${setlistId}`,
  };
}

export async function cacheSongInWorker(song: Song | null): Promise<void> {
  if (!song || !song.id) return;
  const paths = getOfflineCachePaths(song.groupId);

  // 1. Sauvegarde robuste dans IndexedDB
  try {
    await saveSongToIndexedDB(song);
  } catch (e) {
    console.warn('Sauvegarde IndexedDB chant note:', e);
  }

  // 2. Sauvegarde dans CacheStorage isolée par groupe
  await writeJsonToCache(paths.songItem(song.id), song);

  try {
    const cache = await window.caches.open(DATA_CACHE_NAME);
    const existing = await cache.match(paths.songsList);
    let list: Song[] = [];
    if (existing) {
      list = await existing.json();
    }
    const filtered = list.filter((s) => s.id !== song.id);
    filtered.push(song);
    await writeJsonToCache(paths.songsList, filtered);
  } catch {
    // Continue silencieusement
  }

  // 3. Message au Service Worker
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'CACHE_SONG',
      groupId: song.groupId,
      song
    });
  }
}

/**
 * Met en cache une setlist et ses chants associés dans IndexedDB et CacheStorage.
 */
export async function cacheSetlistInWorker(setlist: Setlist | null, songs: Song[] = []): Promise<void> {
  if (!setlist || !setlist.id) return;
  const groupId = setlist.groupId || songs[0]?.groupId;
  const paths = getOfflineCachePaths(groupId);

  // 1. Sauvegarde dans IndexedDB
  try {
    await saveSetlistToIndexedDB(setlist);
  } catch (e) {
    console.warn('Sauvegarde IndexedDB setlist note:', e);
  }

  // 2. Sauvegarde dans CacheStorage isolée par groupe
  await writeJsonToCache(paths.setlistItem(setlist.id), setlist);

  try {
    const cache = await window.caches.open(DATA_CACHE_NAME);
    const existing = await cache.match(paths.setlistsList);
    let list: Setlist[] = [];
    if (existing) {
      list = await existing.json();
    }
    const filtered = list.filter((st) => st.id !== setlist.id);
    filtered.push(setlist);
    await writeJsonToCache(paths.setlistsList, filtered);
  } catch {
    // Continue silencieusement
  }

  if (Array.isArray(songs) && songs.length > 0) {
    const validSongs = songs.filter((s): s is Song => Boolean(s && s.id));
    if (validSongs.length > 0) {
      try {
        await saveSongsToIndexedDB(validSongs);
      } catch (e) {
        console.warn('Sauvegarde IndexedDB lot chants setlist note:', e);
      }

      try {
        await Promise.all(validSongs.map((s) => writeJsonToCache(paths.songItem(s.id), s)));
        const cache = await window.caches.open(DATA_CACHE_NAME);
        const existing = await cache.match(paths.songsList);
        let list: Song[] = [];
        if (existing) {
          list = await existing.json();
        }
        const byId = new Map<string, Song>();
        for (const item of list) {
          if (item?.id) byId.set(item.id, item);
        }
        for (const s of validSongs) {
          byId.set(s.id, s);
        }
        await writeJsonToCache(paths.songsList, Array.from(byId.values()));
      } catch {
        // Continue silencieusement
      }
    }
  }

  // 3. Notification Service Worker (un seul message batch)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'CACHE_SETLIST',
      groupId,
      setlist,
      songs
    });
  }
}

/**
 * Sauvegarde globale de l'intégralité du répertoire et des setlists
 * dans IndexedDB et le cache offline du Service Worker (isolé par groupe).
 */
export async function cacheAllDataInWorker(songs: Song[], setlists: Setlist[]): Promise<void> {
  // 1. Sauvegarde par lot dans IndexedDB (source primaire rapide et capacitative)
  try {
    if (Array.isArray(songs) && songs.length > 0) {
      await saveSongsToIndexedDB(songs);
    }
    if (Array.isArray(setlists) && setlists.length > 0) {
      await saveSetlistsToIndexedDB(setlists);
    }
  } catch (e) {
    console.warn('Sauvegarde IndexedDB globale note:', e);
  }

  // 2. Snapshot consolidé dans CacheStorage isolé par groupe
  if (Array.isArray(songs) && songs.length > 0) {
    const byGroup = new Map<string, Song[]>();
    for (const song of songs) {
      const gid = song.groupId || '';
      const arr = byGroup.get(gid) || [];
      arr.push(song);
      byGroup.set(gid, arr);
    }
    for (const [gid, groupSongs] of byGroup.entries()) {
      await writeJsonToCache(getOfflineCachePaths(gid || undefined).songsList, groupSongs);
    }
  }
  if (Array.isArray(setlists) && setlists.length > 0) {
    const byGroup = new Map<string, Setlist[]>();
    for (const st of setlists) {
      const gid = st.groupId || '';
      const arr = byGroup.get(gid) || [];
      arr.push(st);
      byGroup.set(gid, arr);
    }
    for (const [gid, groupSetlists] of byGroup.entries()) {
      await writeJsonToCache(getOfflineCachePaths(gid || undefined).setlistsList, groupSetlists);
    }
  }
}

/**
 * Récupère un chant depuis le stockage local (IndexedDB en priorité, puis CacheStorage isolé par groupe).
 */
export async function getCachedSong(songId: string, groupId?: string): Promise<Song | null> {
  if (!songId) return null;

  // 1. Tenter la lecture depuis IndexedDB
  try {
    const idbSong = await getSongFromIndexedDB(songId);
    if (idbSong && (!groupId || (idbSong.groupId || 'default-group') === groupId)) {
      return idbSong;
    }
  } catch (e) {
    // Fallback silencieux vers CacheStorage
  }

  // 2. Tenter depuis CacheStorage (chemin du groupe prioritaire, puis legacy)
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(DATA_CACHE_NAME);
      const primaryUrl = getOfflineCachePaths(groupId).songItem(songId);
      const response =
        (await cache.match(primaryUrl)) ||
        (primaryUrl !== `/offline-data/songs/${songId}` ? await cache.match(`/offline-data/songs/${songId}`) : undefined);
      if (response) {
        const song: Song = await response.json();
        if (song && (!groupId || (song.groupId || 'default-group') === groupId)) {
          return song;
        }
      }
    } catch (err) {
      // Ignorer
    }
  }

  return null;
}

/**
 * Récupère une setlist depuis le stockage local (IndexedDB en priorité, puis CacheStorage isolé par groupe).
 */
export async function getCachedSetlist(setlistId: string, groupId?: string): Promise<Setlist | null> {
  if (!setlistId) return null;

  try {
    const idbSetlist = await getSetlistFromIndexedDB(setlistId);
    if (idbSetlist && (!groupId || (idbSetlist.groupId || 'default-group') === groupId)) {
      return idbSetlist;
    }
  } catch (e) {
    // Fallback
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(DATA_CACHE_NAME);
      const primaryUrl = getOfflineCachePaths(groupId).setlistItem(setlistId);
      const response =
        (await cache.match(primaryUrl)) ||
        (primaryUrl !== `/offline-data/setlists/${setlistId}` ? await cache.match(`/offline-data/setlists/${setlistId}`) : undefined);
      if (response) {
        const setlist: Setlist = await response.json();
        if (setlist && (!groupId || (setlist.groupId || 'default-group') === groupId)) {
          return setlist;
        }
      }
    } catch (err) {
      // Ignorer
    }
  }

  return null;
}

/**
 * Récupère tous les chants mis en cache hors-ligne (depuis IndexedDB).
 */
export async function getAllCachedSongs(groupId?: string): Promise<Song[]> {
  try {
    const songs = await getAllSongsFromIndexedDB(groupId);
    if (songs && songs.length > 0) return songs;
  } catch (e) {
    // Fallback CacheStorage
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(DATA_CACHE_NAME);
      const primaryUrl = getOfflineCachePaths(groupId).songsList;
      const response = (await cache.match(primaryUrl)) || (await cache.match('/offline-data/songs'));
      if (response) {
        const list: Song[] = await response.json();
        return groupId ? list.filter(s => (s.groupId || 'default-group') === groupId) : list;
      }
    } catch {
      // Ignorer
    }
  }

  return [];
}

/**
 * Récupère toutes les setlists mises en cache hors-ligne.
 */
export async function getAllCachedSetlists(groupId?: string): Promise<Setlist[]> {
  try {
    const setlists = await getAllSetlistsFromIndexedDB(groupId);
    if (setlists && setlists.length > 0) return setlists;
  } catch (e) {
    // Fallback
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(DATA_CACHE_NAME);
      const primaryUrl = getOfflineCachePaths(groupId).setlistsList;
      const response = (await cache.match(primaryUrl)) || (await cache.match('/offline-data/setlists'));
      if (response) {
        const list: Setlist[] = await response.json();
        return groupId ? list.filter(st => (st.groupId || 'default-group') === groupId) : list;
      }
    } catch {
      // Ignorer
    }
  }

  return [];
}

/**
 * Supprime entièrement le cache hors-ligne (IndexedDB + CacheStorage).
 */
export async function clearAllLocalCaches(): Promise<void> {
  try {
    await clearIndexedDB();
  } catch (e) {
    console.warn('Erreur purge IndexedDB:', e);
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await window.caches.delete(DATA_CACHE_NAME);
    } catch (e) {
      console.warn('Erreur purge CacheStorage:', e);
    }
  }
}

export { getOfflineStorageStats };
