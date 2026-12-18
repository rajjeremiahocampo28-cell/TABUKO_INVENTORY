/* Tabuko Inventory service worker
 * - App shell is cached so the PWA opens offline.
 * - API and Supabase requests are never cached (always fresh).
 * - Navigation is network-first, so a new deployment shows up immediately.
 */
const CACHE_VERSION = 'tabuko-inventory-v4';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './Tabuko_logo.png',
  './print-header.png',
  './icon-192.png',
  './icon-512.png',
  './maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('tabuko-inventory-') && key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function shouldBypass(url) {
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.endsWith('/sw.js')) return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Supabase (cross-origin) and other external requests always go to the network.
  if (url.origin !== self.location.origin) return;
  if (shouldBypass(url)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(async () => {
          const cached =
            (await caches.match('./index.html')) || (await caches.match('./'));
          return (
            cached ||
            new Response('<h1>Offline</h1><p>Open the app once while online to enable offline mode.</p>', {
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
              status: 503
            })
          );
        })
    );
    return;
  }

  // Network-first for app assets so updates (including non-hashed images like
  // print-header.png) show immediately; cached copies keep offline working.
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || Response.error())
  );
});
