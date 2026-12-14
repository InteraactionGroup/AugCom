/*
 * Service worker d'AugCom (généré par scripts/generate-service-worker.mjs : ne pas modifier
 * le fichier sw.js du build, modifier ce modèle).
 *
 * - Application : tous les fichiers du build sont mis en cache à l'installation (cache
 *   « augcom-app-<version> »), puis servis depuis le cache : AugCom fonctionne hors ligne.
 *   Les pages (navigations) passent d'abord par le réseau, pour voir une nouvelle version.
 * - Pictogrammes (`pictogrammes/…`) : cache séparé, gardé d'une version à l'autre ; chaque
 *   image est mise en cache à son premier affichage. Le catalogue et les index passent
 *   d'abord par le réseau (un nouveau paquet installé sur le serveur est vu tout de suite).
 * - Seules les requêtes GET vers le site lui-même sont concernées.
 */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const APP_CACHE = `augcom-app-${VERSION}`;
const PICTOGRAM_CACHE = 'augcom-pictogrammes';
const SCOPE = new URL(self.registration.scope);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(PRECACHE.map(path => new Request(new URL(path, SCOPE), {cache: 'reload'}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('augcom-app-') && key !== APP_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) {
    return;
  }
  const path = url.pathname.slice(SCOPE.pathname.length);
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, APP_CACHE, new URL('index.html', SCOPE)));
  } else if (path.startsWith('pictogrammes/')) {
    event.respondWith(/\.json$/.test(path) ? networkFirst(request, PICTOGRAM_CACHE) : cacheFirst(request, PICTOGRAM_CACHE));
  } else {
    event.respondWith(cacheFirst(request, APP_CACHE));
  }
});

/** Réseau d'abord (la réponse met le cache à jour), cache si le réseau échoue. */
async function networkFirst(request, cacheName, fallback) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok && !fallback) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(fallback ?? request, {ignoreSearch: true});
    if (cached) return cached;
    if (!fallback) return new Response('', {status: 504, statusText: 'Offline'});
    throw error;
  }
}

/**
 * Cache d'abord ; sinon le réseau, dont la réponse est gardée si elle est correcte. Sans
 * réseau ni cache : réponse 504 (l'image échoue proprement, la case garde son texte).
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, {ignoreSearch: true});
  if (cached) return cached;
  let response;
  try {
    response = await fetch(request);
  } catch {
    return new Response('', {status: 504, statusText: 'Offline'});
  }
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
  }
  return response;
}
