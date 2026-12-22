/**
 * Court booking backend (Google Apps Script, bound to the bookings spreadsheet).
 *
 * Setup: paste this file into Extensions > Apps Script, add the script property
 * ADMIN_PASSWORD, run setup() once, then deploy as a Web app
 * (Execute as: Me, Who has access: Anyone).
 *
 * The web app URL is public (it lives in the site's code), so every rule is
 * enforced here, not just in the page:
 *  - public requests never receive names, phones or emails
 *  - every booking is re-validated (hours, 30-min grid, 2-hour limit, window, overlaps)
 *  - edit/delete/admin list require ADMIN_PASSWORD
 */

const CFG = {
  sheetName: 'Bookings',
  courts: 6,
  openMin: 5 * 60,          // 5:00 AM
  closeMin: 18 * 60 + 30,   // 6:30 PM
  slotMin: 30,
  maxCustomerMin: 120,      // 2 hours
  customerDays: 14,
  adminDays: 28,
  backupsToKeep: 56,        // 4 a day x 14 days
  maxField: 120
};
const HEADERS = ['id', 'date', 'court', 'start', 'end', 'name', 'phone', 'email', 'instructor', 'source', 'createdAt', 'updatedAt'];

/* ---------------- Web app entry points ---------------- */

function doGet() {
  return json({ ok: true, service: 'court-booking' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request' }); }
  const admin = isAdmin(req.password);
  try {
    switch (req.action) {
      case 'list':
        return json({ ok: true, admin: admin, bookings: listBookings(admin) });
      case 'login':
        if (!admin) Utilities.sleep(800); // slow down password guessing
        return json({ ok: admin, error: admin ? '' : 'Wrong password' });
      case 'create':
        return json({ ok: true, booking: withLock(() => createBooking(req.booking || {}, admin)) });
      case 'update':
        requireAdmin(admin);
        return json({ ok: true, booking: withLock(() => updateBooking(req.id, req.patch || {})) });
      case 'remove':
        requireAdmin(admin);
        withLock(() => removeBooking(req.id));
        return json({ ok: true });
      default:
        return json({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return json({ ok: false, error: err.message || String(err) });
  }
}

/* ---------------- Actions ---------------- */

function listBookings(admin) {
  const today = todayStr();
  const last = addDays(today, (admin ? CFG.adminDays : CFG.customerDays) - 1);
  const rows = readAll().filter(b => b.date >= today && b.date <= last);
  if (admin) return rows.map(strip);
  return rows.map(b => ({ court: b.court, date: b.date, start: b.start, end: b.end })); // no personal info
}

function createBooking(b, admin) {
  const r = {
    date: clean(b.date), court: Number(b.court), start: clean(b.start), end: clean(b.end),
    name: clean(b.name), phone: clean(b.phone), email: clean(b.email),
    instructor: admin ? clean(b.instructor) : '', source: admin ? 'admin' : 'customer'
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) throw new Error('Invalid date.');
  const today = todayStr();
  const last = addDays(today, (admin ? CFG.adminDays : CFG.customerDays) - 1);
  if (r.date < today || r.date > last) throw new Error('That date is outside the booking window.');
  if (!Number.isInteger(r.court) || r.court < 1 || r.court > CFG.courts) throw new Error('Invalid court.');
  if (!/^\d{2}:\d{2}$/.test(r.start) || !/^\d{2}:\d{2}$/.test(r.end)) throw new Error('Invalid time.');
  const s = toMin(r.start), en = toMin(r.end);
  if (s % CFG.slotMin || en % CFG.slotMin || s < CFG.openMin || en > CFG.closeMin || en <= s) throw new Error('That time is outside club hours.');
  if (!admin && en - s > CFG.maxCustomerMin) throw new Error('Bookings are limited to 2 hours.');
  if (r.date === today && s <= nowMin()) throw new Error('That time has already passed.');
  checkContact(r);

  const clash = readAll().some(x => x.court === r.court && x.date === r.date && toMin(x.start) < en && s < toMin(x.end));
  if (clash) throw new Error('Sorry, that time was just taken. Please pick another slot.');

  r.id = Utilities.getUuid();
  r.createdAt = new Date().toISOString();
  r.updatedAt = '';
  getSheet().appendRow(HEADERS.map(h => safe(r[h])));
  return admin ? r : { court: r.court, date: r.date, start: r.start, end: r.end, name: r.name };
}

function updateBooking(id, patch) {
  const b = findById(id);
  ['name', 'phone', 'email', 'instructor'].forEach(k => { if (k in patch) b[k] = clean(patch[k]); });
  checkContact(b);
  b.updatedAt = new Date().toISOString();
  getSheet().getRange(b._row, 1, 1, HEADERS.length).setValues([HEADERS.map(h => safe(b[h]))]);
  return strip(b);
}

function removeBooking(id) {
  const b = findById(id);
  getSheet().deleteRow(b._row);
}

/* ---------------- Backups ---------------- */

/** Copies the Bookings tab into a separate "Court booking backups" spreadsheet. Runs every 6 hours. */
function backup() {
  const props = PropertiesService.getScriptProperties();
  let bss = null;
  const id = props.getProperty('BACKUP_ID');
  if (id) { try { bss = SpreadsheetApp.openById(id); } catch (e) { bss = null; } }
  if (!bss) {
    bss = SpreadsheetApp.create('Court booking backups');
    props.setProperty('BACKUP_ID', bss.getId());
  }
  const data = getSheet().getDataRange().getDisplayValues().map(r => r.map(safe));
  const name = Utilities.formatDate(new Date(), tz(), 'yyyy-MM-dd HH:mm:ss');
  const sh = bss.insertSheet(name, 0);
  sh.getRange(1, 1, data.length, data[0].length).setNumberFormat('@').setValues(data);
  const def = bss.getSheetByName('Sheet1');
  if (def && bss.getSheets().length > 1) bss.deleteSheet(def);
  const tabs = bss.getSheets();
  for (let i = CFG.backupsToKeep; i < tabs.length; i++) bss.deleteSheet(tabs[i]);
}

/* ---------------- One-time setup ---------------- */

/** Run once from the editor: creates the Bookings tab, installs the 6-hour backup, makes a first backup. */
function setup() {
  getSheet();
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'backup')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backup').timeBased().everyHours(6).create();
  backup();
  const pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  Logger.log(pw ? 'Setup complete.' : 'Setup complete, but ADMIN_PASSWORD is not set yet (Project Settings > Script properties).');
}

/* ---------------- Helpers ---------------- */

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CFG.sheetName);
  if (!sh) sh = ss.insertSheet(CFG.sheetName);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@'); // keep dates/times as plain text
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readAll() {
  const sh = getSheet(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, HEADERS.length).getDisplayValues().map((row, i) => {
    const o = { _row: i + 2 };
    HEADERS.forEach((h, j) => { o[h] = String(row[j]).replace(/^'/, ''); });
    o.court = Number(o.court);
    return o;
  }).filter(o => o.id);
}

function findById(id) {
  const b = readAll().find(x => x.id === String(id));
  if (!b) throw new Error('Booking not found. It may have been deleted.');
  return b;
}

function checkContact(r) {
  if (!r.name) throw new Error('Please enter a name.');
  if (!r.phone && !r.email) throw new Error('Please add a phone number or email.');
  if (r.phone && r.phone.replace(/\D/g, '').length < 7) throw new Error('That phone number looks too short.');
  if (r.email && !/^\S+@\S+\.\S+$/.test(r.email)) throw new Error('That email doesn\u2019t look right.');
}

function isAdmin(p) {
  const pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  return !!pw && typeof p === 'string' && p === pw;
}
function requireAdmin(admin) { if (!admin) throw new Error('Admin password required.'); }

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function strip(b) { const o = Object.assign({}, b); delete o._row; return o; }
function clean(v) { return String(v == null ? '' : v).trim().slice(0, CFG.maxField); }
/** Stop text from being treated as a spreadsheet formula. */
function safe(v) { const s = String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function tz() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function todayStr() { return Utilities.formatDate(new Date(), tz(), 'yyyy-MM-dd'); }
function nowMin() { return toMin(Utilities.formatDate(new Date(), tz(), 'HH:mm')); }
function toMin(s) { const p = String(s).split(':').map(Number); return p[0] * 60 + p[1]; }
function addDays(ymd, n) {
  const p = ymd.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}
