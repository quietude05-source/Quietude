// Load saved likes from the browser's Local Storage
let savedLikes = JSON.parse(localStorage.getItem('quietude_likes')) || [];

// The quotes live in quotes.js (loaded first) as [text, author, category] tuples.
// A quote's id is its position in that list, so favorites stay stable.
const library = QUOTES.map((item, index) => ({
    id: index + 1,
    text: item[0],
    author: item[1],
    category: item[2],
    liked: savedLikes.includes(index + 1)
}));

// A few quotes appear twice in the list. Use only the first copy of each when
// picking quotes or browsing, so the same words don't come round twice.
const uniqueQuotes = (() => {
    const seen = new Set();
    return library.filter(q => {
        const key = q.text.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
})();
const uniqueIds = uniqueQuotes.map(q => q.id);

let currentQuoteId = 1;
let todayQuoteId = 1;
let todayKey = '';
let activeFilter = 'All';
let searchQuery = '';

// DOM Elements
const navBtns = document.querySelectorAll('.nav-btn');
const sections = document.querySelectorAll('.view-section');
const todayText = document.getElementById('today-text');
const todayAuthor = document.getElementById('today-author');
const todayCategory = document.getElementById('today-category');
const todayDate = document.getElementById('today-date');
const btnBackToday = document.getElementById('btn-back-today');
const btnNext = document.getElementById('btn-next');
const btnPrev = document.getElementById('btn-prev');
const btnSaveToday = document.getElementById('btn-save-today');
const saveTodayLabel = document.getElementById('save-today-label');
const todayHeartIcon = document.getElementById('today-heart-icon');
const btnCopy = document.getElementById('btn-copy');
const browseGrid = document.getElementById('browse-grid');
const favoritesGrid = document.getElementById('favorites-grid');
const filterBtns = document.querySelectorAll('.filter-btn');
const searchInput = document.getElementById('search-input');
const srStatus = document.getElementById('sr-status');

const heartEmpty = `<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>`;
const heartFilled = `<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="currentColor"/>`;

// Tell screen reader users about changes that are only shown visually
function announce(message) {
    if (!srStatus) return;
    srStatus.textContent = '';
    setTimeout(() => srStatus.textContent = message, 50);
}

function escapeHTML(str) {
    return str.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Navigation
function showView(target) {
    navBtns.forEach(b => {
        const isActive = b.getAttribute('data-target') === target;
        b.classList.toggle('active', isActive);
        if (isActive) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
    });
    sections.forEach(sec => sec.classList.toggle('active', sec.id === target));
    if (target === 'view-browse') renderBrowse();
    if (target === 'view-favorites') renderFavorites();
}
navBtns.forEach(btn => btn.addEventListener('click', () => showView(btn.getAttribute('data-target'))));

// Create Individual Quote Card HTML
function createCard(quote) {
    const label = `${quote.liked ? 'Remove from favorites' : 'Save to favorites'}: quote by ${quote.author}`;
    return `
        <figure class="quote-card">
            <div class="card-tag">${escapeHTML(quote.category)}</div>
            <blockquote class="card-text">“${escapeHTML(quote.text)}”</blockquote>
            <figcaption class="card-footer">
                <span class="card-author">— ${escapeHTML(quote.author)}</span>
                <button type="button" class="heart-btn ${quote.liked ? 'liked' : ''}" data-like-id="${quote.id}"
                        aria-pressed="${quote.liked}" aria-label="${escapeHTML(label)}">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${quote.liked ? heartFilled : heartEmpty}</svg>
                </button>
            </figcaption>
        </figure>
    `;
}

// Render the Browse Grid with active filters and search
function renderBrowse() {
    let filtered = uniqueQuotes;
    if (activeFilter !== 'All') filtered = filtered.filter(q => q.category === activeFilter);
    if (searchQuery) filtered = filtered.filter(q => q.text.toLowerCase().includes(searchQuery) || q.author.toLowerCase().includes(searchQuery));
    browseGrid.innerHTML = filtered.length === 0
        ? '<p class="empty-note">No quotes match that search.</p>'
        : filtered.map(createCard).join('');
}

// Render the Favorites Grid
function renderFavorites() {
    const faves = library.filter(q => q.liked);
    favoritesGrid.innerHTML = faves.length === 0 ? '<p class="empty-note">No favorites saved yet.</p>' : faves.map(createCard).join('');
}

// Heart buttons on cards (one listener for both grids)
[browseGrid, favoritesGrid].forEach(grid => {
    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-like-id]');
        if (!btn) return;
        const id = Number(btn.getAttribute('data-like-id'));
        const index = [...grid.querySelectorAll('[data-like-id]')].indexOf(btn);
        toggleLike(id);
        // Re-rendering replaces the buttons, so put keyboard focus back where it was
        const buttons = grid.querySelectorAll('[data-like-id]');
        const target = buttons[Math.min(index, buttons.length - 1)];
        if (target) target.focus();
    });
});

// Update the main 'Today' screen quote
function updateTodayView() {
    const quote = library.find(q => q.id === currentQuoteId);
    if (!quote) return;
    todayText.textContent = `“${quote.text}”`;
    todayAuthor.textContent = `— ${quote.author}`;
    todayCategory.textContent = quote.category;

    const isToday = currentQuoteId === todayQuoteId;
    if (todayDate) {
        todayDate.textContent = isToday
            ? `${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · a new quote every day`
            : 'An extra quote for now';
    }
    if (btnBackToday) btnBackToday.hidden = isToday;
    if (btnPrev) btnPrev.disabled = historyIndex <= 0;

    todayHeartIcon.innerHTML = quote.liked ? heartFilled : heartEmpty;
    btnSaveToday.classList.toggle('liked', quote.liked);
    btnSaveToday.setAttribute('aria-pressed', String(quote.liked));
    if (saveTodayLabel) saveTodayLabel.textContent = quote.liked ? 'Saved' : 'Save';
}

// Toggle Like functionality
window.toggleLike = function(id) {
    const quote = library.find(q => q.id === id);
    if (quote) {
        quote.liked = !quote.liked;
        if(quote.liked) savedLikes.push(id);
        else savedLikes = savedLikes.filter(savedId => savedId !== id);
        
        localStorage.setItem('quietude_likes', JSON.stringify(savedLikes));
        if (quote.liked) requestPersistentStorage();
        if (document.getElementById('view-browse').classList.contains('active')) renderBrowse();
        if (document.getElementById('view-favorites').classList.contains('active')) renderFavorites();
        if (currentQuoteId === id) updateTodayView();
        announce(quote.liked ? 'Saved to favorites.' : 'Removed from favorites.');
    }
};

// --- QUOTE OF THE DAY ---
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

function showTodaysQuote() {
    todayKey = localDateKey();
    todayQuoteId = quoteIdForDate();
    readHistory = [];
    historyIndex = -1;
    addToHistory(todayQuoteId);
}

// If the app stays open past midnight, move to the new day's quote
// (only when the reader is still looking at the old day's quote).
function checkForNewDay() {
    if (localDateKey() === todayKey) return;
    const wasOnToday = currentQuoteId === todayQuoteId;
    todayKey = localDateKey();
    todayQuoteId = quoteIdForDate();
    if (wasOnToday) addToHistory(todayQuoteId);
    else updateTodayView();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForNewDay(); });
setInterval(checkForNewDay, 60 * 1000);

// --- NEXT QUOTE WITHOUT REPEATS ---
// "Next quote" deals from a shuffled deck that is saved in the browser, so
// every quote is shown once before any comes back, even across visits.
const DECK_KEY = 'quietude_deck';

function loadDeck() {
    try {
        const valid = new Set(uniqueIds);
        const deck = JSON.parse(localStorage.getItem(DECK_KEY));
        if (Array.isArray(deck)) return deck.filter(id => valid.has(id));
    } catch (e) { /* start a fresh deck */ }
    return [];
}

function saveDeck(deck) {
    try { localStorage.setItem(DECK_KEY, JSON.stringify(deck)); } catch (e) { /* storage full or blocked */ }
}

// --- READING HISTORY (Previous / Next) ---
// Every quote shown in this visit, oldest first. Previous steps back through
// it; Next steps forward again, and only deals a new quote at the end.
const MAX_HISTORY = 200;
let readHistory = [];
let historyIndex = -1;

function showFromHistory(index) {
    historyIndex = index;
    currentQuoteId = readHistory[historyIndex];
    updateTodayView();
}

function addToHistory(id) {
    // Going somewhere new after stepping back drops the steps ahead, like a browser
    readHistory = readHistory.slice(0, historyIndex + 1);
    readHistory.push(id);
    if (readHistory.length > MAX_HISTORY) readHistory = readHistory.slice(-MAX_HISTORY);
    showFromHistory(readHistory.length - 1);
}

function previousQuote() {
    if (historyIndex > 0) showFromHistory(historyIndex - 1);
}

function nextQuote() {
    if (historyIndex < readHistory.length - 1) {
        showFromHistory(historyIndex + 1);
        return;
    }
    dealNewQuote();
}

function dealNewQuote() {
    let deck = loadDeck();
    let id;
    do {
        if (deck.length === 0) deck = shuffle(uniqueIds);
        id = deck.pop();
    } while ((id === currentQuoteId || id === todayQuoteId) && uniqueIds.length > 2);
    saveDeck(deck);
    addToHistory(id);
}

// Event Listeners for actions
btnNext.addEventListener('click', nextQuote);
if (btnPrev) btnPrev.addEventListener('click', () => {
    previousQuote();
    // The button turns off on the first quote, so keep keyboard focus nearby
    if (btnPrev.disabled) btnNext.focus();
});
if (btnBackToday) btnBackToday.addEventListener('click', () => {
    addToHistory(todayQuoteId);
    btnNext.focus();
});

// Keyboard: Space or → for the next quote, ← for the previous one. Only on the
// Today view, and never while typing or when Space should press a focused button.
document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!['Space', 'ArrowRight', 'ArrowLeft'].includes(e.code)) return;
    if (!document.getElementById('view-today').classList.contains('active')) return;
    const el = document.activeElement;
    if (el && el !== document.body && el.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
    e.preventDefault();
    if (e.code === 'ArrowLeft') previousQuote();
    else nextQuote();
});

btnSaveToday.addEventListener('click', () => toggleLike(currentQuoteId));

const copyOriginalHTML = btnCopy.innerHTML;
btnCopy.addEventListener('click', async () => {
    const quote = library.find(q => q.id === currentQuoteId);
    try {
        await navigator.clipboard.writeText(`"${quote.text}" — ${quote.author}`);
        btnCopy.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
        announce('Quote copied to clipboard.');
    } catch (err) {
        announce("Couldn't copy the quote.");
        return;
    }
    clearTimeout(btnCopy.resetTimer);
    btnCopy.resetTimer = setTimeout(() => btnCopy.innerHTML = copyOriginalHTML, 2000);
});

// Category Filter Listeners
filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        filterBtns.forEach(b => {
            b.classList.toggle('active', b === btn);
            b.setAttribute('aria-pressed', String(b === btn));
        });
        activeFilter = btn.getAttribute('data-filter');
        renderBrowse();
    });
});

// Search Input Listener
searchInput.addEventListener('input', (e) => { 
    searchQuery = e.target.value.toLowerCase(); 
    renderBrowse(); 
});

// Initialize the app on load
showTodaysQuote();
renderBrowse();

// --- NEW SHARE BUTTON LOGIC ---
const btnShare = document.getElementById('btn-share');

if (btnShare) {
    btnShare.addEventListener('click', async () => {
        const quote = library.find(q => q.id === currentQuoteId);
        const shareData = {
            title: 'Quiétude Quote',
            text: `"${quote.text}" — ${quote.author}`
        };

        try {
            // Checks if the browser/device supports the native sharing menu
            if (navigator.share) {
                await navigator.share(shareData);
            } else {
                // Fallback for older browsers or if running strictly offline
                alert("Native sharing isn't supported on this browser. Use the Copy button instead!");
            }
        } catch (err) {
            console.log('Error sharing:', err);
        }
    });
}
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Service Worker registered!'))
            .catch(err => console.error('Service Worker registration failed: ', err));
    });
}

let deferredPrompt = null;
const installBtn = document.getElementById('installAppBtn');

// One handler: save the browser's install prompt and show our button,
// unless the app is already running as an installed (standalone) app.
window.addEventListener('beforeinstallprompt', (e) => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-flex';
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        // The prompt can only be used once
        deferredPrompt = null;
        installBtn.style.display = 'none';
    });
}

// Hide the button once the app has been installed
window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.style.display = 'none';
});

// --- FAVORITES BACKUP (export / import) ---
const btnExportFaves = document.getElementById('btn-export-faves');
const btnImportFaves = document.getElementById('btn-import-faves');
const importFavesInput = document.getElementById('import-faves-input');
const favesBackupStatus = document.getElementById('faves-backup-status');

function showBackupStatus(message) {
    if (!favesBackupStatus) return;
    favesBackupStatus.textContent = message;
    clearTimeout(showBackupStatus.timer);
    showBackupStatus.timer = setTimeout(() => favesBackupStatus.textContent = '', 4000);
}

// Download the saved quotes as a small JSON file. The text and author are
// included so a backup still matches if the library order ever changes.
if (btnExportFaves) {
    btnExportFaves.addEventListener('click', () => {
        const faves = library.filter(q => q.liked);
        if (faves.length === 0) {
            showBackupStatus('Nothing to export yet. Save a quote first.');
            return;
        }
        const backup = {
            app: 'quietude',
            version: 1,
            exportedAt: new Date().toISOString(),
            favorites: faves.map(q => ({ id: q.id, text: q.text, author: q.author }))
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `quietude-favorites-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showBackupStatus(`Exported ${faves.length} favorite${faves.length === 1 ? '' : 's'}.`);
    });
}

// Find the library quote an imported entry refers to: by text first, then by id.
function findImportedQuote(entry) {
    if (typeof entry === 'number') return library.find(q => q.id === entry);
    if (!entry || typeof entry !== 'object') return undefined;
    if (typeof entry.text === 'string') {
        const byText = library.find(q => q.text === entry.text);
        if (byText) return byText;
    }
    return library.find(q => q.id === entry.id);
}

// Merge a backup file into the current favorites, skipping duplicates.
if (btnImportFaves && importFavesInput) {
    btnImportFaves.addEventListener('click', () => importFavesInput.click());

    importFavesInput.addEventListener('change', async () => {
        const file = importFavesInput.files[0];
        importFavesInput.value = '';
        if (!file) return;
        try {
            const data = JSON.parse(await file.text());
            // Accept our backup format, or a plain array of ids like the one in localStorage
            const entries = Array.isArray(data) ? data : data && data.favorites;
            if (!Array.isArray(entries)) throw new Error('Unrecognised file');

            let added = 0;
            entries.forEach(entry => {
                const quote = findImportedQuote(entry);
                if (quote && !quote.liked) {
                    quote.liked = true;
                    savedLikes.push(quote.id);
                    added++;
                }
            });
            localStorage.setItem('quietude_likes', JSON.stringify(savedLikes));
            renderFavorites();
            updateTodayView();
            requestPersistentStorage();
            showBackupStatus(added === 0
                ? 'No new favorites in that file.'
                : `Imported ${added} new favorite${added === 1 ? '' : 's'}.`);
        } catch (err) {
            console.error('Import failed:', err);
            showBackupStatus("That file couldn't be read as a Quiétude backup.");
        }
    });
}

// Ask the browser not to clear our storage automatically. Asked once a
// favorite exists, since that's the data worth keeping.
function requestPersistentStorage() {
    if (!navigator.storage || !navigator.storage.persist) return;
    navigator.storage.persisted().then(already => {
        if (!already) navigator.storage.persist().catch(() => {});
    });
}

if (savedLikes.length > 0) requestPersistentStorage();
