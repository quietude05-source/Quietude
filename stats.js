// Quiétude usage counters.
//
// Counts are kept by Abacus (abacus.jasoncameron.dev), a free counting
// service that needs no account. Only a running number per counter is sent:
// no cookies, no IP logging on our side, nothing about the person.
// Every call fails silently, so being offline or the service being down never
// gets in the way of the app.
const QuietudeStats = (() => {
    const BASE = 'https://abacus.jasoncameron.dev';
    const NAMESPACE = 'quietude05-source-quietude';

    // Shown on stats.html in this order
    const COUNTERS = [
        { key: 'visitors', label: 'People', note: 'Different browsers that have opened the app (counted once each)' },
        { key: 'visits', label: 'Visits', note: 'Times the app was opened (reloads in the same tab are not counted again)' },
        { key: 'install-taps', label: 'Install taps', note: 'Taps on the Install app button' },
        { key: 'installs', label: 'Installs', note: 'Installs the browser confirmed (Chrome, Edge, Samsung Internet and other Android or desktop browsers)' },
        { key: 'app-opens', label: 'Opens as an app', note: 'Visits launched from the home screen icon, including iPhone home screen installs' }
    ];

    function url(action, key) {
        return `${BASE}/${action}/${NAMESPACE}/${key}`;
    }

    // Add one to a counter. Fire and forget.
    function hit(key) {
        try {
            if (!navigator.onLine) return;
            fetch(url('hit', key), { mode: 'cors', keepalive: true, cache: 'no-store' }).catch(() => {});
        } catch (e) { /* never break the app over a counter */ }
    }

    // Read a counter. Resolves to a number (0 if never hit), or rejects if unreachable.
    async function get(key) {
        const res = await fetch(url('get', key), { mode: 'cors', cache: 'no-store' });
        if (res.status === 404) return 0;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return typeof data.value === 'number' ? data.value : 0;
    }

    // Do something once per browser (localStorage) or once per tab session (sessionStorage).
    function once(storage, flag, fn) {
        try {
            if (storage.getItem(flag)) return;
            storage.setItem(flag, '1');
        } catch (e) { return; }
        fn();
    }

    // Called by the app on each page load
    function trackVisit() {
        once(localStorage, 'quietude_counted_visitor', () => hit('visitors'));
        once(sessionStorage, 'quietude_counted_visit', () => {
            hit('visits');
            const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
            if (standalone) hit('app-opens');
        });
    }

    return { COUNTERS, hit, get, trackVisit };
})();
