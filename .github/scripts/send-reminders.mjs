// Quiétude noon reminder: pushes a wake-up to every browser whose local time
// is in the 12:00–12:29 window. The service worker (sw.js) then shows the
// day's quote. The push carries no data, so nothing personal is sent.
import webpush from 'web-push';

const { SHEET_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_KEY, SEND_TO_EVERYONE } = process.env;

if (!VAPID_PRIVATE_KEY || !PUSH_KEY) {
    // Not set up yet: skip quietly rather than fail (and email) every 30 minutes
    console.log('::warning::Noon reminders are not set up yet: add the VAPID_PRIVATE_KEY and PUSH_KEY secrets. See setup/REMINDERS-SETUP.md.');
    process.exit(0);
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
let data;
try {
    data = await res.json();
} catch (e) {
    // The old script (before the update) answers with something else
    data = { error: 'not-updated' };
}
if (data.error) {
    console.log(`::warning::The Sheet refused the list (${data.error}). Check PUSH_KEY in Apps Script matches the GitHub secret, and that the script was redeployed as a new version.`);
    process.exit(0);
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
