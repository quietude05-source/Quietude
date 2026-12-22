/**
 * Quiétude stats: receives visits from the app and writes them to this
 * Google Sheet. Paste this whole file into Extensions > Apps Script.
 * Setup steps: setup/STATS-SETUP.md in the Quiétude repository.
 */

// 1. Change this to a password only you know. stats-people.html asks for it.
const PASSWORD = 'change-me';

// 2. Daily reminders: the scheduled GitHub job reads the reminder list with
//    this key. Set it to the same value as the PUSH_KEY secret in GitHub.
const PUSH_KEY = 'change-me-too';

const PEOPLE_SHEET = 'People';
const PUSH_SHEET = 'Push';
const PUSH_HEADERS = ['Id', 'Endpoint', 'P256dh', 'Auth', 'Time zone', 'Updated'];
const EVENTS_SHEET = 'Activity';
const PEOPLE_HEADERS = ['Id', 'Name', 'First visit', 'Last visit', 'Visits', 'Installed', 'Installed on',
    'Reminders', 'Reminders changed', 'Device'];
const EVENTS_HEADERS = ['Time', 'Id', 'Name', 'Event', 'Installed', 'Reminders', 'Device'];
const EVENTS_KEPT = 5000; // oldest activity rows are removed past this
const EVENTS_RETURNED = 300;

function sheet_(name, headers) {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    let sh = book.getSheetByName(name);
    if (!sh) {
        sh = book.insertSheet(name);
        sh.appendRow(headers);
        sh.setFrozenRows(1);
        sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }
    return sh;
}

// Text from visitors is stored as plain text, never as a formula
function text_(value, max) {
    const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(data) {
    return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// The app posts here on each visit, install and reminder change
function doPost(e) {
    let data;
    try { data = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false }); }
    const uid = String(data.uid || '');
    if (!/^[\w-]{8,64}$/.test(uid)) return json_({ ok: false });
    if (data.event === 'push-subscribe' || data.event === 'push-unsubscribe') return savePush_(uid, data);
    const allowed = ['visit', 'installed', 'reminders-on', 'reminders-off', 'name-changed'];
    const event = allowed.indexOf(data.event) >= 0 ? data.event : 'visit';

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
        const now = new Date();
        const name = text_(data.name, 40);
        const device = text_(data.device, 40);
        const people = sheet_(PEOPLE_SHEET, PEOPLE_HEADERS);
        const events = sheet_(EVENTS_SHEET, EVENTS_HEADERS);

        const ids = people.getLastRow() > 1
            ? people.getRange(2, 1, people.getLastRow() - 1, 1).getValues().map(r => String(r[0]))
            : [];
        const index = ids.indexOf(uid);
        let row = index >= 0
            ? people.getRange(index + 2, 1, 1, PEOPLE_HEADERS.length).getValues()[0]
            : [uid, '', now, now, 0, 'No', '', 'Unknown', '', ''];

        row[1] = name;
        row[3] = now;
        if (event === 'visit') row[4] = Number(row[4] || 0) + 1;
        if (data.installed === true || event === 'installed') {
            if (row[5] !== 'Yes') row[6] = now;
            row[5] = 'Yes';
        }
        if (data.reminders === true || data.reminders === false) {
            const value = data.reminders ? 'On' : 'Off';
            if (row[7] !== value) row[8] = now;
            row[7] = value;
        }
        row[9] = device;

        if (index >= 0) people.getRange(index + 2, 1, 1, row.length).setValues([row]);
        else people.appendRow(row);

        events.appendRow([now, uid, name, event, row[5], row[7], device]);
        const extra = events.getLastRow() - 1 - EVENTS_KEPT;
        if (extra > 0) events.deleteRows(2, extra);
    } finally {
        lock.releaseLock();
    }
    return json_({ ok: true });
}

// Keep one push subscription per browser, so the noon job can reach it
function savePush_(uid, data) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
        const sh = sheet_(PUSH_SHEET, PUSH_HEADERS);
        const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
        const index = ids.indexOf(uid);
        if (data.event === 'push-unsubscribe') {
            if (index >= 0) sh.deleteRow(index + 2);
            return json_({ ok: true });
        }
        const sub = data.subscription || {};
        const keys = sub.keys || {};
        const endpoint = String(sub.endpoint || '');
        if (!/^https:\/\/[^\s]{10,800}$/.test(endpoint) || !keys.p256dh || !keys.auth) return json_({ ok: false });
        const tz = /^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+){0,2}$/.test(String(data.tz || '')) ? String(data.tz) : 'Asia/Kolkata';
        const row = [uid, endpoint, String(keys.p256dh).slice(0, 200), String(keys.auth).slice(0, 100), tz, new Date()];
        if (index >= 0) sh.getRange(index + 2, 1, 1, row.length).setValues([row]);
        else sh.appendRow(row);
    } finally {
        lock.releaseLock();
    }
    return json_({ ok: true });
}

// The scheduled GitHub job: ?push=list to read, ?push=remove&endpoint=... for expired ones
function pushGet_(e) {
    if (PUSH_KEY === 'change-me-too' || e.parameter.key !== PUSH_KEY) return json_({ error: 'wrong-key' });
    const sh = sheet_(PUSH_SHEET, PUSH_HEADERS);
    const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, PUSH_HEADERS.length).getValues() : [];
    if (e.parameter.push === 'remove') {
        for (let i = rows.length - 1; i >= 0; i--) {
            if (String(rows[i][1]) === e.parameter.endpoint) sh.deleteRow(i + 2);
        }
        return json_({ ok: true });
    }
    return json_({
        subscriptions: rows.map(r => ({ endpoint: r[1], keys: { p256dh: r[2], auth: r[3] }, tz: r[4] }))
    });
}

// stats-people.html reads from here, with the password
function doGet(e) {
    if (e.parameter && e.parameter.push) return pushGet_(e);
    if (!e.parameter || e.parameter.key !== PASSWORD || PASSWORD === 'change-me') {
        return json_({ error: 'wrong-password' });
    }
    const iso = v => (v instanceof Date ? v.toISOString() : (v || ''));
    const people = sheet_(PEOPLE_SHEET, PEOPLE_HEADERS);
    const events = sheet_(EVENTS_SHEET, EVENTS_HEADERS);

    const peopleRows = people.getLastRow() > 1
        ? people.getRange(2, 1, people.getLastRow() - 1, PEOPLE_HEADERS.length).getValues() : [];
    const firstEvent = Math.max(2, events.getLastRow() - EVENTS_RETURNED + 1);
    const eventRows = events.getLastRow() > 1
        ? events.getRange(firstEvent, 1, events.getLastRow() - firstEvent + 1, EVENTS_HEADERS.length).getValues() : [];

    return json_({
        people: peopleRows.map(r => ({
            id: r[0], name: r[1], firstVisit: iso(r[2]), lastVisit: iso(r[3]), visits: r[4],
            installed: r[5], installedOn: iso(r[6]), reminders: r[7], remindersChanged: iso(r[8]), device: r[9]
        })),
        activity: eventRows.reverse().map(r => ({
            time: iso(r[0]), id: r[1], name: r[2], event: r[3], installed: r[4], reminders: r[5], device: r[6]
        }))
    });
}
