// Quiétude: which quote belongs to which day.
//
// Loaded after quotes.js by both the page (index.html) and the service
// worker (sw.js), so the morning reminder shows the very same quote the app
// shows on that date.
//
// Every visitor sees the same quote on the same date. The quotes are put in a
// fixed shuffled order and each day takes the next one, so no quote repeats
// until the whole library has been shown.

// Small seeded random generator, so the shuffle is the same on every device
function seededRandom(seed) {
    return function() {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function shuffle(list, random = Math.random) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

const QuietudeDaily = (() => {
    // A quote's id is its position in QUOTES, counted from 1. A few quotes
    // appear twice; only the first copy of each takes part.
    const seen = new Set();
    const uniqueIds = [];
    QUOTES.forEach((item, index) => {
        const key = item[0].trim().toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        uniqueIds.push(index + 1);
    });

    const dailyOrder = shuffle(uniqueIds, seededRandom(5052025));

    function localDateKey(date = new Date()) {
        const pad = n => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function quoteIdForDate(date = new Date()) {
        // Whole days since 1 Jan 1970, counted on the visitor's local calendar
        const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
        return dailyOrder[dayNumber % dailyOrder.length];
    }

    // [text, author, category] for a date
    function quoteForDate(date = new Date()) {
        return QUOTES[quoteIdForDate(date) - 1];
    }

    // A one-time note that takes the place of the next daily reminder, for
    // people who haven't opened the app since it was added. Opening the app
    // counts as having seen it. To send a new one later, change the id.
    const announcement = {
        id: 'whats-new-2026-12',
        title: "There's something new in Quiétude",
        body: "We've added a few small touches we think you'll like. Drop by when you have a quiet minute, say hello, and have a look around."
    };

    return { uniqueIds, localDateKey, quoteIdForDate, quoteForDate, announcement };
})();
