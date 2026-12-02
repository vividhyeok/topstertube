/* Only the offline notice and brand assets are cached. Music, API responses,
 * collection pages and Next.js bundles always use the network. */
const CACHE = 'topstertube-shell-v2'; // Bump when the offline notice or brand assets change.
const OFFLINE = '/offline.html';
const ASSETS = [OFFLINE, '/brand/wordmark-v3.png', '/brand/app-192.png', '/brand/app-512.png', '/brand/app-maskable-512.png', '/brand/app-180.png'];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('topstertube-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE).then(cache => cache.match(OFFLINE))) || new Response('TopsterTube is offline. Please reconnect and retry.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
    } else if (ASSETS.includes(new URL(request.url).pathname)) {
        event.respondWith(caches.open(CACHE).then(cache => cache.match(request).then(cached => cached || fetch(request))));
    }
});
