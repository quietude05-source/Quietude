// Quiétude noon reminder: pushes a wake-up to every browser whose local time
// is in the 12:00–12:29 window. The service worker (sw.js) then shows the
// day's quote. The push carries no data, so nothing personal is sent.
import webpush from 'web-push';

const { SHEET_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_KEY, SEND_TO_EVERYONE } = process.env;

if (!VAPID_PRIVATE_KEY || !PUSH_KEY) {
    console.error('Missing the VAPID_PRIVATE_KEY or PUSH_KEY secret. See setup/REMINDERS-SETUP.md.');
    process.exit(1);
}

webpush.setVapidDetails('https://quietude05-source.github.io/Quietude/', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// GitHub can start scheduled runs late, so work from the half-hour slot
// this run was meant for rather than the exact clock time.
const SLOT = 30 * 60 * 1000;
const slot = new Date(Math.floor(Date.now() / SLOT) * SLOT);
const everyone = SEND_TO_EVERYONE === 'true';

function isNoonSlot(timeZone) {
    try {
        const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
            .formatToParts(slot);
        const hour = Number(parts.find(p => p.type === 'hour').value);
        const minute = Number(parts.find(p => p.type === 'minute').value);
        return hour === 12 && minute < 30;
    } catch (e) {
        return false; // unknown time zone
    }
}

const res = await fetch(`${SHEET_URL}?push=list&key=${encodeURIComponent(PUSH_KEY)}`);
const data = await res.json();
if (data.error) {
    console.error(`The Sheet refused the list (${data.error}). Check PUSH_KEY in Apps Script and in GitHub secrets.`);
    process.exit(1);
}

const subs = (data.subscriptions || []).filter(s => everyone || isNoonSlot(s.tz || 'Asia/Kolkata'));
console.log(`Slot ${slot.toISOString()}: ${subs.length} of ${(data.subscriptions || []).length} due.`);

let sent = 0, gone = 0, failed = 0;
for (const sub of subs) {
    try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, null, { TTL: 6 * 3600, urgency: 'high', topic: 'daily' });
        sent++;
    } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
            // The browser dropped this subscription (reminders off, site data cleared, app removed)
            gone++;
            await fetch(`${SHEET_URL}?push=remove&key=${encodeURIComponent(PUSH_KEY)}&endpoint=${encodeURIComponent(sub.endpoint)}`).catch(() => {});
        } else {
            failed++;
            console.error(`Push failed (${err.statusCode || err.message})`);
        }
    }
}
console.log(`Sent ${sent}, removed ${gone} expired, ${failed} failed.`);
