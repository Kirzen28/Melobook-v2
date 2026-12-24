const APP_BUILD_ID = '__MELOBOOK_BUILD_ID__';
const CACHE_STATIC_NAME = `melobook-static-${APP_BUILD_ID}`;
const CACHE_RUNTIME_NAME = `melobook-runtime-${APP_BUILD_ID}`;
const CACHE_DATA_NAME = 'melobook-data-v5';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png'
];

// Installation du Service Worker : pré-cache tolérant, puis attente de confirmation utilisateur si une version est déjà active
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME).then(async (cache) => {
      const promises = STATIC_ASSETS.map((asset) =>
        cache.add(asset).catch((err) => {
          console.warn('[SW] Pré-cache avertissement pour :', asset, err);
        })
      );
      await Promise.all(promises);
    })
  );
});

// Activation du Service Worker : nettoyage des anciens caches applicatifs en préservant les données hors-ligne
self.addEventListener('activate', (event) => {
  const allowedCaches = [CACHE_STATIC_NAME, CACHE_RUNTIME_NAME, CACHE_DATA_NAME, 'melobook-data-v4'];
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => !allowedCaches.includes(key) && !key.startsWith('melobook-data-'))
          .map((key) => {
            console.log('[SW] Suppression du cache obsolète :', key);
            return caches.delete(key);
          })
      );
    }).then(() => self.clients.claim()).then(() => {
      return self.clients.matchAll({ type: 'window' }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'SW_VERSION_UPDATED', version: CACHE_STATIC_NAME, buildId: APP_BUILD_ID });
        }
      });
    })
  );
});

// Écriture utilitaire d'une ressource JSON dans le cache de données
async function storeItemInCache(cacheName, urlPath, data) {
  try {
    const cache = await caches.open(cacheName);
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
  } catch (error) {
    return false;
  }
}

// Traitement de la mise en cache d'un chant individuel
async function handleCacheSongMessage(song) {
  if (!song || !song.id) return;
  await storeItemInCache(CACHE_DATA_NAME, `/offline-data/songs/${song.id}`, song);

  try {
    const cache = await caches.open(CACHE_DATA_NAME);
    const existingListResponse = await cache.match('/offline-data/songs');
    let songsList = [];
    if (existingListResponse) {
      songsList = await existingListResponse.json();
    }
    const filtered = songsList.filter((s) => s.id !== song.id);
    filtered.push(song);
    await storeItemInCache(CACHE_DATA_NAME, '/offline-data/songs', filtered);
  } catch (e) {
    // Continue silencieusement
  }
}

// Traitement de la mise en cache d'une setlist et de ses partitions
async function handleCacheSetlistMessage(setlist, songs) {
  if (!setlist || !setlist.id) return;
  await storeItemInCache(CACHE_DATA_NAME, `/offline-data/setlists/${setlist.id}`, setlist);

  try {
    const cache = await caches.open(CACHE_DATA_NAME);
    const existingListResponse = await cache.match('/offline-data/setlists');
    let setlistList = [];
    if (existingListResponse) {
      setlistList = await existingListResponse.json();
    }
    const filtered = setlistList.filter((st) => st.id !== setlist.id);
    filtered.push(setlist);
    await storeItemInCache(CACHE_DATA_NAME, '/offline-data/setlists', filtered);
  } catch (e) {
    // Continue silencieusement
  }

  if (Array.isArray(songs) && songs.length > 0) {
    for (const song of songs) {
      await handleCacheSongMessage(song);
    }
  }
}

// Traitement de la mise en cache globale (index consolidés ; le stockage unitaire est géré par IndexedDB)
async function handleCacheAllDataMessage(songs, setlists) {
  if (Array.isArray(songs) && songs.length > 0) {
    await storeItemInCache(CACHE_DATA_NAME, '/offline-data/songs', songs);
  }
  if (Array.isArray(setlists) && setlists.length > 0) {
    await storeItemInCache(CACHE_DATA_NAME, '/offline-data/setlists', setlists);
  }
}

// Écoute des messages venant du thread principal React
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'PURGE_APP_CACHES' || event.data.type === 'PURGE_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith('melobook-data-'))
            .map((key) => caches.delete(key))
        )
      )
    );
    return;
  }

  if (event.data.type === 'CACHE_SONG') {
    event.waitUntil(
      handleCacheSongMessage(event.data.song).then(() => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({
            type: 'SONG_CACHED_SUCCESS',
            songId: event.data.song?.id
          });
        }
      })
    );
    return;
  }

  if (event.data.type === 'CACHE_SETLIST') {
    event.waitUntil(
      handleCacheSetlistMessage(event.data.setlist, event.data.songs).then(() => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({
            type: 'SETLIST_CACHED_SUCCESS',
            setlistId: event.data.setlist?.id
          });
        }
      })
    );
    return;
  }

  if (event.data.type === 'CACHE_ALL_DATA') {
    event.waitUntil(
      handleCacheAllDataMessage(event.data.songs, event.data.setlists).then(() => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({
            type: 'ALL_DATA_CACHED_SUCCESS',
            songsCount: event.data.songs?.length || 0,
            setlistsCount: event.data.setlists?.length || 0
          });
        }
      })
    );
  }
});

// Clic sur une notification native : ramener l'app au premier plan et ouvrir la cible
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const params = new URLSearchParams();
  if (data.targetTab) params.set('notifTab', String(data.targetTab));
  if (data.targetSetlistId) params.set('notifSetlist', String(data.targetSetlistId));
  if (data.targetSongId) params.set('notifSong', String(data.targetSongId));
  if (data.targetPlanningId) params.set('notifPlanning', String(data.targetPlanningId));
  if (data.targetRoadmapItemId) params.set('notifRoadmap', String(data.targetRoadmapItemId));
  if (data.notificationId) params.set('notifId', String(data.notificationId));
  const targetUrl = params.toString() ? `/?${params.toString()}` : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.postMessage({ type: 'NOTIFICATION_CLICK', data });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

// Interception des requêtes réseau pour fonctionnement hors-ligne robuste
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Ignorer complètement les modules en développement, Vite, HMR, sw.js et version.json
  if (
    url.pathname === '/version.json' ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.includes('hot-update') ||
    url.pathname.includes('vite') ||
    url.searchParams.has('t')
  ) {
    return;
  }

  // Ignorer les requêtes d'authentification et de flux Firestore distants
  if (
    url.origin.includes('firestore') ||
    url.origin.includes('identitytoolkit') ||
    url.origin.includes('securetoken')
  ) {
    return;
  }

  // 1. Requêtes de données hors-ligne spécifiques (/offline-data/*)
  if (url.pathname.startsWith('/offline-data/')) {
    event.respondWith(
      caches.open(CACHE_DATA_NAME).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          return new Response(JSON.stringify({ error: 'Élément non trouvé dans le cache hors-ligne' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' }
          });
        });
      })
    );
    return;
  }

  // 2. Polices Google Fonts (StaleWhileRevalidate avec mise en cache runtime)
  if (url.origin.includes('fonts.googleapis.com') || url.origin.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.open(CACHE_RUNTIME_NAME).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          const fetchPromise = fetch(event.request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(() => cachedResponse);

          return cachedResponse || fetchPromise;
        });
      })
    );
    return;
  }

  // 3. Navigation HTML de l'application (NetworkFirst avec fallback offline index.html)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_STATIC_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_STATIC_NAME);
          const cachedNavigate = await cache.match(event.request);
          if (cachedNavigate) return cachedNavigate;
          const fallback = await cache.match('/index.html');
          if (fallback) return fallback;
          return cache.match('/');
        })
    );
    return;
  }

  // 4. Bundles Vite hashés (/assets/*) : Cache-First immuable pour démarrage instantané sur scène même en réseau faible
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_RUNTIME_NAME).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          return fetch(event.request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // 5. Autres ressources statiques (icônes, polices locales, manifeste) : Stale-While-Revalidate
  const isStaticAsset =
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.woff') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.ico');

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_RUNTIME_NAME).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          const networkPromise = fetch(event.request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                cache.put(event.request, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);
          return cachedResponse || networkPromise;
        });
      })
    );
    return;
  }

  // 5. Fallback par défaut : Réseau d'abord, puis cache
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const clone = networkResponse.clone();
          caches.open(CACHE_RUNTIME_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          if (event.request.destination === 'image') {
            return caches.match('/icon.svg');
          }
        });
      })
  );
});
