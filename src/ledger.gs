/* Look Revived → your daily ledger sheet.
   Paste this in the Google Sheet: Extensions → Apps Script. Then Deploy → New deployment → Web app → access "Anyone".
   It only writes the cells it owns (name, stylist amount, sanitize, GPAY/CASH, balance) — never the formula columns
   (SERVICE, TIPS, totals) and never the layout. Each row it fills carries a small note "LR:<booking id>" so a later
   change or an Undo finds the same row again. */
var LR_FIRST = 2, LR_LAST = 43;            // the time-slot rows of every day tab
var LR_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/* ---------- pure logic (no SpreadsheetApp) ---------- */
function lrTabName(iso) {
  var p = String(iso).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  return (+p[2]) + '/' + (+p[1]) + ' (' + LR_DAYS[d.getUTCDay()] + ')';
}
function lrFindTab(names, iso) {
  var want = lrTabName(iso), pre = want.split(' ')[0] + ' ', hit = null;
  for (var i = 0; i < names.length; i++) { if (names[i] === want) return names[i]; if (!hit && String(names[i]).indexOf(pre) === 0) hit = names[i]; }
  return hit;
}
function lrMin(v) {                         // a slot label → minutes since midnight (10:30 AM, 11.00 AM, 2;30PM, 7.30-45 PM, 0.4375)
  if (typeof v === 'number') return Math.round(v * 1440);
  var s = String(v == null ? '' : v).replace(/[;.]/g, ':'), m = /(\d{1,2})(?::(\d{2}))?(?:\s*-\s*\d+)?\s*(AM|PM)/i.exec(s);
  if (!m) return null;
  var h = +m[1] % 12; if (/pm/i.test(m[3])) h += 12;
  return h * 60 + (+m[2] || 0);
}
var lrKey = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z]/g, ''); };
function lrCols(head) {                     // find the columns by their titles, so a moved column still works
  var o = { stylists: [], san: -1, gpay: -1, cash: -1, bname: -1, bph: -1, bamt: -1 }, i, h;
  for (i = 0; i < head.length; i++) {
    h = String(head[i] || '').trim(); if (!h) continue;
    var up = h.toUpperCase();
    if (/^SANITI[SZ]E/.test(up)) o.san = i;
    else if (/GPAY|CC$/.test(up) && o.gpay < 0) o.gpay = i;
    else if (/^CASH$/.test(up)) o.cash = i;
    else if (/^BALANCE\s*NAME/.test(up)) o.bname = i;
    else if (/^PH/.test(up)) o.bph = i;
    else if (/^BALANCE$/.test(up)) o.bamt = i;
    else { var m = /^(.+?)\s*\(([A-Za-z]{1,4})\)\s*$/.exec(h); if (m && o.san < 0 && i >= 2) o.stylists.push({ col: i, name: m[1].trim(), code: m[2].toUpperCase() }); }
  }
  return o;
}
function lrStylist(cols, name) {
  var k = lrKey(name); if (!k) return null;
  for (var i = 0; i < cols.stylists.length; i++) { var s = cols.stylists[i]; if (lrKey(s.name) === k || s.code === k) return s; }
  for (i = 0; i < cols.stylists.length; i++) { var t = cols.stylists[i], n = lrKey(t.name); if (n.indexOf(k) === 0 || k.indexOf(n) === 0) return t; }
  return null;
}
function lrClean(s) { return String(s == null ? '' : s).replace(/^[=+\-@]+/, '').replace(/\s+/g, ' ').trim(); }

/* state = { head: row 1, rows: [the cells A..last of rows 2..43], notes: [note of column B for rows 2..43] }
   d.b = the booking. Returns { error } or { row, clear:[[row,col]], set:[[row,col,value]], note, noteAt } (rows are sheet rows, cols 0-based) */
function lrPlan(state, d) {
  var cols = lrCols(state.head), b = d.b, id = 'LR:' + b.id, n = LR_LAST - LR_FIRST + 1, i, found = -1;
  for (i = 0; i < n; i++) { if (String(state.notes[i] || '').indexOf(id) === 0) { found = i; break; } }
  var plan = { clear: [], set: [], row: 0, bCol: 1 };
  var ownedCols = [1].concat(cols.stylists.map(function (s) { return s.col; }), [cols.san, cols.gpay, cols.cash].filter(function (c) { return c >= 0; }));
  var balCols = [cols.bname, cols.bph, cols.bamt].filter(function (c) { return c >= 0; });
  if (d.op === 'del') {
    if (found < 0) return { none: true };
    plan.row = LR_FIRST + found;
    ownedCols.forEach(function (c) { plan.clear.push([plan.row, c]); });
    if (String(state.notes[found]).indexOf('|bal') > 0) balCols.forEach(function (c) { plan.clear.push([plan.row, c]); });
    plan.note = ''; return plan;
  }
  var st = lrStylist(cols, b.staff);
  if (!b.staff) return { error: 'This booking has no stylist yet. Give it to one, then mark it Done again.' };
  if (!st) return { error: '"' + b.staff + '" is not a stylist column in your sheet (' + cols.stylists.map(function (s) { return s.name; }).join(', ') + '). Rename the stylist in Settings → Stylists to match.' };
  if (cols.san < 0 || cols.gpay < 0 || cols.cash < 0) return { error: 'Could not find the SANITIZE, GPAY and CASH columns in row 1 of that tab.' };
  var row = -1;
  if (found >= 0) row = found;
  else {
    var slot = -1, mins = [], prev = null;
    for (i = 0; i < n; i++) { var mm = lrMin(state.rows[i][0]); if (mm == null) mm = prev; mins.push(mm); if (mm != null) prev = mm; }
    var want = b.start;
    for (i = 0; i < n; i++) { if (mins[i] != null && mins[i] <= want) slot = mins[i]; }
    var free = function (k) {
      var r = state.rows[k], cs = ownedCols.concat(balCols);
      for (var j = 0; j < cs.length; j++) { var v = r[cs[j]]; if (v !== '' && v != null) return false; }
      return !String(state.notes[k] || '');
    };
    var first = -1;
    for (i = 0; i < n; i++) { if (slot < 0 ? true : mins[i] === slot) { first = i; break; } }
    if (first < 0) first = 0;
    for (i = first; i < n; i++) { if (free(i)) { row = i; break; } }
    if (row < 0) for (i = first - 1; i >= 0; i--) { if (free(i)) { row = i; break; } }
    if (row < 0) return { error: 'The tab for that day has no free row left.' };
  }
  plan.row = LR_FIRST + row;
  if (found >= 0) {                          // re-collect: clear what this booking wrote before, then write the new values
    ownedCols.forEach(function (c) { plan.clear.push([plan.row, c]); });
    if (String(state.notes[found]).indexOf('|bal') > 0) balCols.forEach(function (c) { plan.clear.push([plan.row, c]); });
  }
  var disp = Math.max(0, Math.round(+b.disp || 0)), col = Math.round(+b.collected || 0), amt = Math.max(0, col - disp), paid = Math.max(0, Math.round(+b.paid || 0));
  var coinNote = (+b.coins > 0) ? ' (coins ' + Math.round(+b.coins) + ')' : '';
  plan.set.push([plan.row, 1, lrClean(b.name) + ' - ' + (lrClean(b.svc) || 'SERVICE') + ' - ' + st.code + coinNote]);
  if (amt) plan.set.push([plan.row, st.col, amt]);
  if (disp) plan.set.push([plan.row, cols.san, disp]);
  if (paid) plan.set.push([plan.row, String(b.method).toLowerCase() === 'cash' ? cols.cash : cols.gpay, paid]);
  var bal = Math.max(0, Math.round(+b.due || 0));
  if (bal && cols.bamt >= 0) {
    if (cols.bname >= 0) plan.set.push([plan.row, cols.bname, lrClean(b.name)]);
    if (cols.bph >= 0 && b.phone) plan.set.push([plan.row, cols.bph, String(b.phone)]);
    plan.set.push([plan.row, cols.bamt, bal]);
  }
  plan.note = id + (bal && cols.bamt >= 0 ? '|bal' : '') + '  (Look Revived — edit freely; delete this note to stop tracking)';
  return plan;
}

/* ---------- Sheets glue ---------- */

function lrAddTab_(ss, names, iso) {
  var mi = -1; names.forEach(function (n, i) { if (String(n).replace(/\s+/g, '').toUpperCase() === 'MASTER') mi = i; });
  if (mi < 0) return null;
  var name = lrTabName(iso), copy = ss.getSheets()[mi].copyTo(ss).setName(name);
  var pos = ss.getSheets().length, day = new Date(iso + 'T00:00:00Z').getTime();           // place it right after the latest earlier day
  for (var k = 1; k <= 14; k++) {
    var before = lrFindTab(names, new Date(day - k * 86400000).toISOString().slice(0, 10));
    if (before) { ss.getSheets().forEach(function (s, i) { if (s.getName() === before) pos = i + 2; }); break; }
  }
  try { ss.setActiveSheet(copy); ss.moveActiveSheet(Math.max(2, pos)); } catch (e) { /* the order is cosmetic */ }
  return name;
}
/* Opening the sheet shows today's page — and makes it from MASTER if that day has none yet. */
function onOpen() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), names = ss.getSheets().map(function (s) { return s.getName(); });
    var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    var tab = lrFindTab(names, today) || lrAddTab_(ss, names, today);
    if (tab) ss.setActiveSheet(ss.getSheetByName(tab));
  } catch (err) { /* never stop the sheet from opening */ }
}
function lrRun_(ss, d) {
  var names = ss.getSheets().map(function (s) { return s.getName(); });
  var tab = lrFindTab(names, d.b.date);
  if (!tab && d.op === 'del') return { ok: 'nothing to remove' };
  if (!tab && d.op === 'test') return { ok: 'would add the new tab "' + lrTabName(d.b.date) + '" from MASTER' };
  if (!tab) tab = lrAddTab_(ss, names, d.b.date);          // a day with no tab yet (a Monday, a new week…): copy MASTER and name it like the others
  if (!tab) return { err: 'There is no tab for ' + lrTabName(d.b.date) + ' and no MASTER tab to copy it from. Add that day (copy your blank day tab, rename it) and the visit will be sent again.' };
  var sh = ss.getSheetByName(tab), lastCol = Math.max(18, sh.getLastColumn()), n = LR_LAST - LR_FIRST + 1;
  var state = { head: sh.getRange(1, 1, 1, lastCol).getValues()[0], rows: sh.getRange(LR_FIRST, 1, n, lastCol).getValues(), notes: sh.getRange(LR_FIRST, 2, n, 1).getNotes().map(function (r) { return r[0]; }) };
  var plan = lrPlan(state, d);
  if (plan.error) return { err: plan.error };
  if (plan.none) return { ok: 'nothing to remove' };
  if (d.op === 'test') return { ok: 'would use "' + tab + '" row ' + plan.row };
  plan.clear.forEach(function (c) { sh.getRange(c[0], c[1] + 1).clearContent(); });
  plan.set.forEach(function (c) { sh.getRange(c[0], c[1] + 1).setValue(c[2]); });
  var nc = sh.getRange(plan.row, 2); if (plan.note) nc.setNote(plan.note); else nc.clearNote();
  return { ok: tab + ' row ' + plan.row };
}
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    var d = JSON.parse(e.postData.contents), ss = SpreadsheetApp.getActiveSpreadsheet();
    if (d.v !== 3 || !d.items) return ContentService.createTextOutput('err: this is the daily-ledger script, but the app sent the other format. Turn the ledger on in Settings → Google Sheet.');
    var done = 0, bad = [];
    d.items.slice(0, 400).forEach(function (it) { var r = lrRun_(ss, { op: it.op, b: it.b }); if (r.err) bad.push(r.err); else done++; });
    return ContentService.createTextOutput(bad.length ? (done ? 'ok ' + done + ' written · ' + bad.length + ' skipped: ' : 'err: ') + bad[0] : 'ok ' + done);
  } catch (err) { return ContentService.createTextOutput('err: ' + String(err && err.message || err).slice(0, 140)); }
  finally { try { lock.releaseLock(); } catch (x) { } }
}
function doGet(e) {                          // lets the app check the link and see your stylists
  var ss = SpreadsheetApp.getActiveSpreadsheet(), names = ss.getSheets().map(function (s) { return s.getName(); });
  var m = ss.getSheets()[0], head = m.getRange(1, 1, 1, Math.max(18, m.getLastColumn())).getValues()[0], cols = lrCols(head);
  return ContentService.createTextOutput(JSON.stringify({ ledger: true, tabs: names.slice(0, 40), stylists: cols.stylists.map(function (s) { return s.name + ' (' + s.code + ')'; }), ok: cols.san >= 0 && cols.gpay >= 0 && cols.cash >= 0 })).setMimeType(ContentService.MimeType.JSON);
}
