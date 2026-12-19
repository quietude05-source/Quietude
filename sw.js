// Quiétude service worker: keeps the app working with no connection.
//
// Bump CACHE_VERSION whenever index.html, style.css, script.js, the icons
// or quotes.js change, so returning visitors get the new files instead of the cached ones.
const CACHE_VERSION = 'v2';
const CACHE_NAME = `quietude-${CACHE_VERSION}`;

const APP_SHELL = [
    './',
    './index.html',
    './style.css',
    './quotes.js',
    './script.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

// Save the app shell to a fresh cache, then take over straight away.
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

// Delete caches from older versions so updates roll out cleanly.
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key.startsWith('quietude-') && key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Cache first, network as fallback.
self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.match(request, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;

            return fetch(request)
                .then((response) => {
                    // Keep a copy of any other same-origin file we fetch
                    if (response.ok && response.type === 'basic') {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => {
                    // Offline and not cached: show the app for page loads
                    if (request.mode === 'navigate') return caches.match('./index.html');
                    return Response.error();
                });
        })
    );
});
