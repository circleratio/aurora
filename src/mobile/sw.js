// Template: the build replaces the version and the file list (see vite.config.ts).
const PREFIX = 'aurora-mobile-';
const CACHE = PREFIX + '__VERSION__';
const FILES = ['__FILES__'];

self.addEventListener('install', (event) => {
  // "reload" bypasses the HTTP cache so a new version never stores old files.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))),
  );
});

// Serve one consistent version from the cache; a new version takes over on the next launch.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = request.mode === 'navigate' ? './' : request;
      // Servers may send "Vary: Origin", which would hide module scripts and styles from the lookup.
      return (await cache.match(key, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request);
    }),
  );
});
