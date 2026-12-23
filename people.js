// Quiétude per-person activity, sent to the app owner's private Google Sheet.
//
// Each browser gets a random id. With it we send the visitor's name (if they
// gave one), visits, whether the app is installed, and whether daily
// reminders are on. Visitors are told this before they type their name. The data goes to a Google Apps Script web app that writes
// it to the owner's own Sheet. See setup/STATS-SETUP.md.
//
// Nothing is sent (and no name is asked) until SHEET_URL is filled in.
// Every call fails silently so offline use is never affected.
const QuietudePeople = (() => {
    // The web app URL from the Apps Script deployment (ends in /exec)
    const SHEET_URL = 'https://script.google.com/macros/s/AKfycbwx-D1R2FG20ROJkZyDacM28Cuqm4yiWRw4D5kUsnSvhqaJgaFH_attNTMmHHSkgXDbzw/exec';

    const UID_KEY = 'quietude_uid';
    const NAME_KEY = 'quietude_name';
    const INSTALLED_KEY = 'quietude_installed';

    const enabled = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(SHEET_URL);

    function read(key) {
        try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
    }
    function write(key, value) {
        try {
            if (value) localStorage.setItem(key, value); else localStorage.removeItem(key);
        } catch (e) {}
    }

    function uid() {
        let id = read(UID_KEY);
        if (!id) {
            id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
            write(UID_KEY, id);
        }
        return id;
    }

    function cleanName(name) {
        return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    }

    function isStandalone() {
        return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    }

    function device() {
        const ua = navigator.userAgent;
        const os = /iPhone/.test(ua) ? 'iPhone'
            : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
            : /Android/.test(ua) ? 'Android'
            : /Windows/.test(ua) ? 'Windows'
            : /Mac OS X/.test(ua) ? 'Mac'
            : /CrOS/.test(ua) ? 'Chromebook'
            : /Linux/.test(ua) ? 'Linux' : 'Other';
        const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet'
            : /Edg\//.test(ua) ? 'Edge'
            : /OPR\/|Opera/.test(ua) ? 'Opera'
            : /Firefox|FxiOS/.test(ua) ? 'Firefox'
            : /CriOS|Chrome/.test(ua) ? 'Chrome'
            : /Safari/.test(ua) ? 'Safari' : 'Other';
        return `${os}, ${browser}`;
    }

    // reminders: true, false, or null when unknown (left unchanged in the Sheet)
    let remindersOn = null;

    function send(event) {
        if (!enabled) return;
        try {
            if (!navigator.onLine) return;
            if (isStandalone()) write(INSTALLED_KEY, read(INSTALLED_KEY) || new Date().toISOString());
            const body = JSON.stringify({
                uid: uid(),
                name: read(NAME_KEY),
                event,
                installed: Boolean(read(INSTALLED_KEY)),
                standalone: isStandalone(),
                reminders: remindersOn,
                device: device()
            });
            // text/plain + no-cors: a "simple" request, so no CORS preflight is needed
            fetch(SHEET_URL, {
                method: 'POST',
                mode: 'no-cors',
                keepalive: true,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body
            }).catch(() => {});
        } catch (e) { /* never break the app over stats */ }
    }

    // Once per tab session, like the visit counter
    function sendVisit() {
        try {
            if (sessionStorage.getItem('quietude_sent_visit')) return;
            sessionStorage.setItem('quietude_sent_visit', '1');
        } catch (e) { return; }
        send('visit');
    }

    return {
        enabled,
        getName: () => read(NAME_KEY),
        // Asked on every visit until a name is saved
        shouldAsk: () => enabled && !read(NAME_KEY),
        setName(name) {
            const clean = cleanName(name);
            write(NAME_KEY, clean);
            return clean;
        },
        markInstalled() { write(INSTALLED_KEY, read(INSTALLED_KEY) || new Date().toISOString()); },
        setReminders(on) { remindersOn = Boolean(on); },
        // Hand the browser's push address to the Sheet, so the noon job can reach it
        sendPush(subscription) {
            if (!enabled) return;
            try {
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
                fetch(SHEET_URL, {
                    method: 'POST',
                    mode: 'no-cors',
                    keepalive: true,
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        uid: uid(),
                        name: read(NAME_KEY),
                        device: device(),
                        event: subscription ? 'push-subscribe' : 'push-unsubscribe',
                        subscription: subscription ? subscription.toJSON() : null,
                        tz
                    })
                }).catch(() => {});
            } catch (e) {}
        },
        sendVisit,
        send,
        // For stats-people.html
        readUrl: (key) => `${SHEET_URL}?key=${encodeURIComponent(key)}`
    };
})();
