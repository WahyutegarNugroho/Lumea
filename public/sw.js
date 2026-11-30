const CACHE = 'lumea-v2';
const STATIC_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  return self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;

  if (url.origin !== location.origin) {
    return;
  }

  // Pass all /wasm/ asset requests directly to network (handled by main thread with progress and CacheStorage)
  if (url.pathname.startsWith('/wasm/')) {
    return;
  }

  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        }).catch(() => cached);
        return cached || fetchPromise;
      })
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.match(/\.(js|css|woff2?|ttf|otf|png|svg|ico)$/)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        }).catch(() => cached);
        return cached || fetchPromise;
      })
    );
    return;
  }

  function ensureIsolationHeaders(res) {
    if (!res || !res.headers) return res;
    if (request.mode === 'navigate') {
      const newHeaders = new Headers(res.headers);
      newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
      newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers: newHeaders
      });
    }
    return res;
  }

  if (url.pathname === '/' || url.pathname.startsWith('/pdf/') || url.pathname.startsWith('/image/') || url.pathname.startsWith('/text/') || url.pathname.startsWith('/dev/') || url.pathname.startsWith('/blog/') || url.pathname.startsWith('/id/') || url.pathname.startsWith('/es/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, clone));
          }
          return ensureIsolationHeaders(response);
        }).catch(() => cached ? ensureIsolationHeaders(cached) : cached);
        return cached ? ensureIsolationHeaders(cached) : fetchPromise;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, clone));
        }
        return ensureIsolationHeaders(response);
      }).catch(() => cached ? ensureIsolationHeaders(cached) : cached);
      return cached ? ensureIsolationHeaders(cached) : fetchPromise;
    })
  );
});
