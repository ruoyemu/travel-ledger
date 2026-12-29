const CACHE_NAME = 'travel-ledger-shell-is-2.5.0';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept backend API / MCP / updater proxy endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/mcp') ||
    url.pathname.startsWith('/updater/')
  ) {
    return;
  }

  // Only cache same-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Hashed static assets under /assets/ -> cache-first for instant offline boot
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // HTML navigations -> network-first (2.5s timeout) with cache fallback so deployed HTML matches hashed chunks
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match('/index.html').then((cached) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2500);
          return fetch(request, { signal: controller.signal, cache: 'no-cache' })
            .then((res) => {
              clearTimeout(timer);
              if (res.ok) {
                cache.put('/index.html', res.clone()).catch(() => {});
              }
              return res;
            })
            .catch(() => {
              clearTimeout(timer);
              return cached || fetch(request);
            });
        })
      )
    );
    return;
  }

  // Other same-origin files -> network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches
          .match(request)
          .then((res) => res || new Response('Offline', { status: 503, statusText: 'Service Unavailable' }))
      )
  );
});
