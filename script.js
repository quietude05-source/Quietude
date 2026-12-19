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
let dialogQuoteId = null;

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
        <figure class="quote-card" data-quote-id="${quote.id}">
            <div class="card-tag">${escapeHTML(quote.category)}</div>
            <blockquote class="card-text">“${escapeHTML(quote.text)}”</blockquote>
            <figcaption class="card-footer">
                <span class="card-author">— ${escapeHTML(quote.author)}</span>
                <span class="card-buttons">
                <button type="button" class="heart-btn card-more-btn" data-open-id="${quote.id}"
                        aria-haspopup="dialog" aria-label="${escapeHTML(`More actions: quote by ${quote.author}`)}" title="Copy, share or save as image">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>
                </button>
                <button type="button" class="heart-btn ${quote.liked ? 'liked' : ''}" data-like-id="${quote.id}"
                        aria-pressed="${quote.liked}" aria-label="${escapeHTML(label)}">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${quote.liked ? heartFilled : heartEmpty}</svg>
                </button>
                </span>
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
        if (!btn) {
            const card = e.target.closest('[data-quote-id]');
            // Leave text selection alone: only a plain click opens the dialog
            if (card && !String(window.getSelection && window.getSelection()).trim()) {
                openQuoteDialog(Number(card.getAttribute('data-quote-id')));
            }
            return;
        }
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
        if (dialogQuoteId === id) updateDialog();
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

// Copy a quote's words, and confirm on the button that was pressed
async function copyQuote(quote, btn) {
    try {
        await navigator.clipboard.writeText(`"${quote.text}" — ${quote.author}`);
        flashButton(btn, 'Copied!');
        announce('Quote copied to clipboard.');
    } catch (err) {
        announce("Couldn't copy the quote.");
    }
}
btnCopy.addEventListener('click', () => copyQuote(library.find(q => q.id === currentQuoteId), btnCopy));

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

// --- SHARE: as an image where the device supports it, else as text ---
const btnShare = document.getElementById('btn-share');
const btnImage = document.getElementById('btn-image');

function currentQuote() {
    return library.find(q => q.id === currentQuoteId);
}

function quoteFileName(quote) {
    const slug = quote.author.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quote';
    return `quietude-${slug}.png`;
}

// Break text into lines that fit maxWidth with the context's current font.
function wrapLines(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';
    words.forEach(word => {
        const test = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(test).width > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = test;
        }
    });
    if (line) lines.push(line);
    return lines;
}

// Draw the quote as a square 1080×1080 card in the app's style (and current
// theme), sized for Instagram, WhatsApp status, X and the like.
function renderQuoteImage(quote) {
    const size = 1080;
    const pad = 110;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const styles = getComputedStyle(document.documentElement);
    const color = name => styles.getPropertyValue(name).trim();
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const font = color('--font-main') || 'sans-serif';

    // Background: page color with the warm gradient used on the Today panel
    const bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, color('--bg-main'));
    bg.addColorStop(1, dark ? '#2e2722' : '#efe6da');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Oversized decorative quotation mark
    ctx.fillStyle = color('--quote-mark');
    ctx.font = '600px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'top';
    ctx.fillText('“', size - 420, -40);

    // Category label with a short rule, like the Today view
    ctx.fillStyle = color('--text-gray');
    ctx.font = `500 26px ${font}`;
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    ctx.fillRect(pad, pad + 2, 44, 2);
    ctx.fillText(quote.category.toUpperCase(), pad + 66, pad + 12);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    // The quote: largest size that fits the space available
    const text = `“${quote.text}”`;
    const maxWidth = size - pad * 2;
    const top = pad + 90;
    const bottom = size - pad - 170;
    let fontSize = 76;
    let lines;
    let lineHeight;
    do {
        ctx.font = `500 ${fontSize}px ${font}`;
        lines = wrapLines(ctx, text, maxWidth);
        lineHeight = fontSize * 1.22;
        fontSize -= 2;
    } while (lines.length * lineHeight > bottom - top && fontSize > 26);

    ctx.fillStyle = color('--text-dark');
    const blockHeight = lines.length * lineHeight;
    let y = top + (bottom - top - blockHeight) / 2 + lineHeight * 0.8;
    lines.forEach(line => {
        ctx.fillText(line, pad, y);
        y += lineHeight;
    });

    // Author
    ctx.fillStyle = color('--text-gray');
    ctx.font = `italic 38px ${font}`;
    ctx.fillText(`— ${quote.author}`, pad, size - pad - 90, maxWidth);

    // Footer: brand and address
    ctx.fillStyle = color('--border-color');
    ctx.fillRect(pad, size - pad - 40, maxWidth, 2);
    ctx.fillStyle = color('--text-dark');
    ctx.font = `600 30px ${font}`;
    ctx.fillText('Quiétude.', pad, size - pad + 10);
    ctx.fillStyle = color('--text-gray');
    ctx.font = `26px ${font}`;
    ctx.textAlign = 'right';
    ctx.fillText('quietude05-source.github.io/Quietude', size - pad, size - pad + 10);
    ctx.textAlign = 'left';

    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image could not be created')), 'image/png');
    });
}

function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Show a short confirmation on a button, then put its label back.
function flashButton(btn, label) {
    if (!btn.originalHTML) btn.originalHTML = btn.innerHTML;
    btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg> ${label}`;
    clearTimeout(btn.resetTimer);
    btn.resetTimer = setTimeout(() => btn.innerHTML = btn.originalHTML, 2000);
}

async function downloadQuoteImage(quote) {
    const blob = await renderQuoteImage(quote);
    downloadBlob(blob, quoteFileName(quote));
    announce('Quote image downloaded.');
}

async function saveQuoteImage(quote, btn) {
    try {
        await downloadQuoteImage(quote);
        flashButton(btn, 'Saved!');
    } catch (err) {
        console.error('Image failed:', err);
        announce("Couldn't create the image.");
    }
}

async function shareQuote(quote, btn) {
    const text = `"${quote.text}" — ${quote.author}`;
    const url = 'https://quietude05-source.github.io/Quietude/';

    try {
        // Best: share the picture through the device's share menu
        if (navigator.share && navigator.canShare) {
            const blob = await renderQuoteImage(quote);
            const file = new File([blob], quoteFileName(quote), { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: 'Quiétude Quote', text: `${text}\n${url}` });
                return;
            }
        }
        // Next: share the words through the share menu
        if (navigator.share) {
            await navigator.share({ title: 'Quiétude Quote', text, url });
            return;
        }
        // No share menu (most desktop browsers): download the image instead
        await downloadQuoteImage(quote);
        flashButton(btn, 'Image saved');
    } catch (err) {
        if (err && err.name === 'AbortError') return; // closed the share menu
        console.error('Error sharing:', err);
        announce("Couldn't share the quote.");
    }
}

if (btnImage) btnImage.addEventListener('click', () => saveQuoteImage(currentQuote(), btnImage));
if (btnShare) btnShare.addEventListener('click', () => shareQuote(currentQuote(), btnShare));

// --- QUOTE ACTIONS ON BROWSE AND FAVORITES ---
// Clicking a card opens a small dialog with the same actions as Today:
// Save, Copy, Share, Image, plus a way to show the quote on Today.
const quoteDialog = document.getElementById('quote-dialog');
const dialogText = document.getElementById('dialog-text');
const dialogAuthor = document.getElementById('dialog-author');
const dialogCategory = document.getElementById('dialog-category');
const dialogSave = document.getElementById('dialog-save');
const dialogSaveLabel = document.getElementById('dialog-save-label');
const dialogHeartIcon = document.getElementById('dialog-heart-icon');
const dialogCopy = document.getElementById('dialog-copy');
const dialogShare = document.getElementById('dialog-share');
const dialogImage = document.getElementById('dialog-image');
const dialogOpenToday = document.getElementById('dialog-open-today');
const dialogClose = document.getElementById('dialog-close');

function dialogQuote() {
    return library.find(q => q.id === dialogQuoteId);
}

function updateDialog() {
    const quote = dialogQuote();
    if (!quote) return;
    dialogText.textContent = `“${quote.text}”`;
    dialogAuthor.textContent = `— ${quote.author}`;
    dialogCategory.textContent = quote.category;
    dialogHeartIcon.innerHTML = quote.liked ? heartFilled : heartEmpty;
    dialogSave.classList.toggle('liked', quote.liked);
    dialogSave.setAttribute('aria-pressed', String(quote.liked));
    dialogSaveLabel.textContent = quote.liked ? 'Saved' : 'Save';
}

function openQuoteDialog(id) {
    if (!quoteDialog || !library.some(q => q.id === id)) return;
    dialogQuoteId = id;
    // Put every button back to its own label, in case a confirmation was still showing
    [dialogCopy, dialogShare, dialogImage].forEach(btn => {
        clearTimeout(btn.resetTimer);
        if (btn.originalHTML) btn.innerHTML = btn.originalHTML;
    });
    updateDialog();
    if (!quoteDialog.open) quoteDialog.showModal();
    dialogSave.focus();
}

if (quoteDialog) {
    dialogSave.addEventListener('click', () => toggleLike(dialogQuoteId));
    dialogCopy.addEventListener('click', () => copyQuote(dialogQuote(), dialogCopy));
    dialogShare.addEventListener('click', () => shareQuote(dialogQuote(), dialogShare));
    dialogImage.addEventListener('click', () => saveQuoteImage(dialogQuote(), dialogImage));
    dialogClose.addEventListener('click', () => quoteDialog.close());
    dialogOpenToday.addEventListener('click', () => {
        const id = dialogQuoteId;
        quoteDialog.close();
        if (id !== currentQuoteId) addToHistory(id);
        showView('view-today');
        window.scrollTo(0, 0);
        btnNext.focus();
    });

    // Click on the dimmed backdrop closes the dialog
    quoteDialog.addEventListener('click', (e) => {
        if (e.target !== quoteDialog) return;
        const r = quoteDialog.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) quoteDialog.close();
    });

    // Send keyboard focus back to the card the quote came from
    quoteDialog.addEventListener('close', () => {
        const id = dialogQuoteId;
        dialogQuoteId = null;
        if (!document.getElementById('view-today').classList.contains('active')) {
            const back = document.querySelector(`.view-section.active [data-open-id="${id}"]`);
            if (back) back.focus();
        }
    });
}

// --- THEME (light / dark) ---
const themeToggle = document.getElementById('theme-toggle');
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const themeToggleLabel = document.getElementById('theme-toggle-label');
const systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const next = theme === 'dark' ? 'light' : 'dark';
    if (themeToggle) {
        themeToggle.setAttribute('aria-label', `Switch to ${next} mode`);
        themeToggle.title = `Switch to ${next} mode`;
    }
    if (themeToggleLabel) themeToggleLabel.textContent = next === 'dark' ? 'Dark' : 'Light';
    // "only" keeps browser force-dark modes from repainting the light theme
    if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', `only ${theme}`);
    if (themeColorMeta) themeColorMeta.setAttribute('content', theme === 'dark' ? '#1b1917' : '#302c29');
}

function savedTheme() {
    try {
        const t = localStorage.getItem('quietude_theme');
        return t === 'dark' || t === 'light' ? t : null;
    } catch (e) {
        return null;
    }
}

applyTheme(savedTheme() || (systemDark && systemDark.matches ? 'dark' : 'light'));

if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(theme);
        try { localStorage.setItem('quietude_theme', theme); } catch (e) {}
        announce(`${theme === 'dark' ? 'Dark' : 'Light'} mode on.`);
    });
}

// Follow the system setting until the person picks a theme themselves
if (systemDark) {
    systemDark.addEventListener('change', (e) => {
        if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light');
    });
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
            .then(reg => reg.update())
            .catch(err => console.error('Service Worker registration failed: ', err));
    });

    // When a new version takes over, reload once so it shows straight away
    // instead of on the next visit. Skipped on the very first install.
    if (navigator.serviceWorker.controller) {
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (reloaded) return;
            reloaded = true;
            window.location.reload();
        });
    }
}

// Usage counters (stats.js). Guarded so the app still runs if that file is missing.
function countStat(key) {
    if (typeof QuietudeStats !== 'undefined') QuietudeStats.hit(key);
}
if (typeof QuietudeStats !== 'undefined') QuietudeStats.trackVisit();

let deferredPrompt = null;
const installBtn = document.getElementById('installAppBtn');

// One handler: save the browser's install prompt and show our button,
// unless the app is already running as an installed (standalone) app.
window.addEventListener('beforeinstallprompt', (e) => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        countStat('install-taps');
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        // The prompt can only be used once
        deferredPrompt = null;
        installBtn.hidden = true;
    });
}

// Hide the button once the app has been installed
window.addEventListener('appinstalled', () => {
    countStat('installs');
    deferredPrompt = null;
    if (installBtn) installBtn.hidden = true;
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
