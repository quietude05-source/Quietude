// Quiétude service worker: keeps the app working with no connection.
//
// Bump CACHE_VERSION whenever index.html, style.css, script.js, the icons
// quotes.js or daily.js change, so returning visitors get the new files instead of the cached ones.
const CACHE_VERSION = 'v17';
const CACHE_NAME = `quietude-${CACHE_VERSION}`;

// The quote list and the day's pick, for the daily reminder
importScripts('./quotes.js', './daily.js');

const APP_SHELL = [
    './',
    './index.html',
    './style.css',
    './quotes.js',
    './daily.js',
    './stats.js',
    './people.js',
    './script.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

// Save the app shell to a fresh cache, then take over straight away.
// cache: 'reload' skips the browser's HTTP cache (GitHub Pages keeps files for
// 10 minutes), so a new version never stores an old copy of a file.
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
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

// Network first, so updates show up straight away; the cache is the fallback
// for when there's no connection.
self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        fetch(request, { cache: 'no-cache' })
            .then((response) => {
                // Keep the cached copy up to date
                if (response.ok && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return response;
            })
            .catch(() =>
                caches.match(request, { ignoreSearch: true }).then((cached) => {
                    if (cached) return cached;
                    // Offline and not cached: show the app for page loads
                    if (request.mode === 'navigate') return caches.match('./index.html');
                    return Response.error();
                })
            )
    );
});

// --- DAILY REMINDER ---
// Settings are written by the page (script.js) into their own cache.
const REMINDER_CACHE = 'qt-reminder';
const REMINDER_KEY = './__reminder-settings';

async function readReminder() {
    try {
        const res = await (await caches.open(REMINDER_CACHE)).match(REMINDER_KEY);
        return res ? await res.json() : null;
    } catch (e) {
        return null;
    }
}

async function writeReminder(settings) {
    const cache = await caches.open(REMINDER_CACHE);
    await cache.put(REMINDER_KEY, new Response(JSON.stringify(settings), { headers: { 'Content-Type': 'application/json' } }));
}

// Show the day's reminder now: the one-time what's-new note if it's still
// due, otherwise today's quote. "quiet" replaces an earlier one without a
// second sound.
async function showReminder(settings, now, quiet) {
    settings.lastShown = QuietudeDaily.localDateKey(now);

    // Once only: invite people who haven't been back to come and see what's new
    const news = QuietudeDaily.announcement;
    if (news && settings.announcementSeen !== news.id) {
        settings.announcementSeen = news.id;
        await writeReminder(settings);
        await self.registration.showNotification(news.title, {
            body: news.body,
            silent: quiet,
            icon: 'icon-192.png',
            badge: 'icon-192.png',
            tag: 'quietude-news',
            data: { url: './' }
        });
        return;
    }

    await writeReminder(settings);
    const [text, author] = QuietudeDaily.quoteForDate(now);
    await self.registration.showNotification('Your quote for today', {
        body: `“${text}”\n— ${author}`,
        silent: quiet,
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        tag: 'quietude-daily',
        data: { url: './' }
    });
}

// Fallback for browsers without the noon push: show today's quote if the
// reminder is on, its time has passed and it hasn't been shown yet today.
async function maybeShowReminder() {
    const settings = await readReminder();
    if (!settings || !settings.enabled) return;
    if (self.Notification && Notification.permission !== 'granted') return;
    // The noon push has been arriving, so leave it to that
    if (settings.pushSeen && Date.now() - new Date(settings.pushSeen + 'T12:00:00').getTime() < 3 * 86400000) return;

    const now = new Date();
    const [h, m] = String(settings.time || '12:00').split(':').map(Number);
    if (settings.lastShown === QuietudeDaily.localDateKey(now) || now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
    await showReminder(settings, now, false);
}

// The noon push from the scheduled job (.github/workflows/noon-reminder.yml).
// A push must always show a notification, so it does even if a fallback
// already showed today's (then it quietly replaces that one).
self.addEventListener('push', (event) => {
    event.waitUntil((async () => {
        const settings = (await readReminder()) || { enabled: true, time: '12:00' };
        const now = new Date();
        const today = QuietudeDaily.localDateKey(now);
        const already = settings.lastShown === today;
        settings.pushSeen = today;
        await showReminder(settings, now, already);
    })());
});

// The browser wakes us now and then (installed app, Chromium browsers)
self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'quietude-daily-reminder') event.waitUntil(maybeShowReminder());
});

// Tapping the notification opens the app, or brings it forward if it's open
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            const open = windows.find((w) => w.url.startsWith(self.registration.scope));
            if (open) return open.focus();
            return self.clients.openWindow(target);
        })
    );
});
