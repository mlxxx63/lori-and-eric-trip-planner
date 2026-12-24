// Keeps the planner working on a train with no signal: pages and code from this device when the
// network does not answer, photos and fonts from this device first.
const VERSION = 'v2';
const PAGES = ['/', '/plan', '/flights', '/stay', '/good-to-know', '/share', '/print', '/dates'];

/** Saves a page together with the code it runs on, so it also opens if they never visited it with a signal. */
async function keepPage(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) return;
  const html = await response.clone().text();
  const needs = new Set(html.match(/\/_next\/static\/[\w./~%-]+\.(?:js|css|woff2)/g));
  const [pages, code] = await Promise.all([caches.open(`pages-${VERSION}`), caches.open(`code-${VERSION}`)]);
  await Promise.allSettled([pages.put(path, response), ...[...needs].map(async (url) => (await code.match(url)) ?? code.add(url))]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.allSettled(PAGES.map(keepPage)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => !name.endsWith(VERSION)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

async function keep(name, request, response, most) {
  const cache = await caches.open(`${name}-${VERSION}`);
  await cache.put(request, response);
  if (!most) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - most)).map((old) => cache.delete(old)));
}

/** Newest first. On a slow train, four seconds is long enough to wait before showing the saved copy. */
async function fresh(request, name, key = request) {
  const saved = await caches.match(key, { ignoreVary: true });
  const network = fetch(request).then((response) => {
    if (response.ok) void keep(name, key, response.clone());
    return response;
  });
  if (!saved) return network;
  network.catch(() => {});
  const wait = new Promise((resolve) => setTimeout(resolve, 4000));
  return Promise.race([network, wait.then(() => saved)]).catch(() => saved);
}

async function savedFirst(request, name, most) {
  const saved = await caches.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') void keep(name, request, response.clone(), most);
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    // The page is the same for every day, so ?day= does not need its own copy
    if (request.mode === 'navigate') return event.respondWith(fresh(request, 'pages', url.pathname));
    if (url.pathname.startsWith('/_next/static/')) return event.respondWith(savedFirst(request, 'code', 200));
    if (url.searchParams.has('_rsc')) return event.respondWith(fresh(request, 'moves', `${url.pathname}?_rsc`));
    return event.respondWith(fresh(request, 'files'));
  }
  if (url.hostname.endsWith('wikimedia.org')) event.respondWith(savedFirst(request, 'photos', 160));
});
