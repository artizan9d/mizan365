/* ميزان 365 — lightweight service worker to enable "install as an app" (PWA). */

// Bump this version on every release so old caches are purged on activate.
const CACHE = 'mizan-v3';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192x192.png',
  '/icon-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // Activate the new worker immediately instead of waiting for old tabs to close.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // Drop every cache from previous versions, then take control of open pages.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept the cloud-sync API — it must always hit the network.
  if (url.pathname.startsWith('/api/')) return;

  // Hashed build assets (/assets/*.css, /assets/*.js): Network-Only.
  // Let them pass straight through to the network and never answer with a
  // cached HTML fallback, so a fresh deploy can't serve stale or deleted files.
  if (url.pathname.startsWith('/assets/')) return;

  // Navigations & HTML documents: Network-First. Always try the network so the
  // browser never loads an old index.html (which would reference deleted CSS/JS);
  // only fall back to the cache when the network is truly unreachable (offline).
  const isNavigate = request.mode === 'navigate';
  const acceptsHtml = (request.headers.get('accept') || '').includes('text/html');

  if (isNavigate || acceptsHtml) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Keep a fresh copy of the shell around for offline use.
          if (response && response.ok && isNavigate) {
            const copy = response.clone();
            caches
              .open(CACHE)
              .then((cache) => cache.put('/', copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('/index.html'))
            .then((cached) => cached || Response.error()),
        ),
    );
  }
});
