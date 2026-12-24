// opens instantly from the saved copy, then refreshes it for the next launch.
const CACHE = 'form-app';
const FILES = ['./', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function refresh(cache, key) {
  // skip the browser's own cache, so a new push is seen straight away
  const response = await fetch(key, { cache: 'no-cache' });
  if (response.ok) await cache.put(key, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  // the app is one page, so every address opens the same saved copy
  const key = request.mode === 'navigate' ? self.registration.scope : request.url;
  const cached = caches.open(CACHE).then(async cache => ({ cache, saved: await cache.match(key) }));
  const fresh = cached.then(({ cache }) => refresh(cache, key));
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith(cached.then(({ saved }) => saved || fresh));
});
