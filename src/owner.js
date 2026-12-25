/* =====================================================================
   OWNER · Today · Calendar · Insights · Settings
   Live data comes from the server (polled every few seconds). "Sample view"
   swaps in clearly-labelled fake data so the dashboard can be shown fully
   populated — it never touches the live database.
   ===================================================================== */
const O = {
  tab: 'today', authed: false, pin: S.pin, checking: false, loginErr: '',
  live: new Map(), cfg: null, since: 0, cfgv: -1, seen: new Set(), firstLoad: true,
  sample: false, sdata: null, undo: [], undoAt: 0, undoOpen: false, gsInfo: null,
  cx: { q: '', seg: 'all', sort: 'recent', open: '', tab: 'visits', cn: '', cnote: '', bn: '', bnote: '' }, wal: {}, walOk: false, walAt: 0, led: null, more: 'insights', setOpen: {}, calDate: null, pick: {}, modal: null, draft: null, dirty: false, saving: false, pending: 0, alertsOn: false
};
const isOwn = () => UI.view === 'owner';
const OTABS = [['today', 'Today', 'home'], ['customers', 'Customers', 'coin'], ['menu', 'Menu', 'scissors'], ['more', 'More', 'gear']];
const oDraftTab = () => O.tab === 'menu' || (O.tab === 'more' && O.more === 'settings');

/* ---------- data access (live or sample) ---------- */
const oCfg = () => O.sample ? O.sdata.cfg : (O.cfg || DEFAULTS);
const oAll = () => Array.from((O.sample ? O.sdata.map : O.live).values());
const oStaff = id => (oCfg().staff.find(s => s.id === id) || {}).name || '';
function oOn(date) { return oAll().filter(b => b.date === date); }
function oSortT(a, b) { return a.start - b.start || a.created - b.created; }

/* ---------- polling ---------- */
let pollT = null;
async function oPoll() {
  if (O.sample || !O.authed || document.hidden) return;
  try {
    const d = await api('/api/owner/state?since=' + Math.max(0, O.since - 1) + '&cfgv=' + O.cfgv, { pin: O.pin });
    if (d.cfg) { O.cfg = d.cfg; O.cfgv = d.cfgv; if (!O.dirty) O.draft = null; }
    if ((d.leaveN || 0) !== (O.leaveN || 0)) { O.leaveN = d.leaveN || 0; const lb = $('#leave-banner'); if (lb) lb.outerHTML = leaveBanner(); }
    if ((d.sheetErr || null) !== (O.sheetErr || null) || (d.sheetPending != null ? d.sheetPending : null) !== (O.sheetPending != null ? O.sheetPending : null)) { O.sheetErr = d.sheetErr || null; O.sheetPending = d.sheetPending; const sb = $('#sheet-banner'); if (sb) sb.outerHTML = sheetBanner(); }
    O.sheetWait = d.sheetWait; oSheetMarks();
    const fresh = []; let changed = !!d.cfg;
    d.bookings.forEach(b => {
      const old = O.live.get(b.id); if (!old || old.updated !== b.updated || old.status !== b.status) changed = true;
      if (b.updated > O.since) O.since = b.updated;
      if (b.status === 'new' && !O.seen.has(b.id)) fresh.push(b);
      O.seen.add(b.id); O.live.set(b.id, b);
    });
    if (fresh.length && !O.firstLoad) oAlert(fresh);
    O.firstLoad = false;
    oUpdatePending(); oWallets(); oUndo();
    if (changed && isOwn() && !O.modal && !oEditing() && !oDraftTab() && !(O.tab === 'more' && O.more === 'stock' && K.form)) renderOwner();
    else if (isOwn()) oUpdateBadges();
  } catch (e) {
    if (e.status === 401) { O.authed = false; O.loginErr = 'PIN changed — please sign in again.'; lsDel('lr.pin'); if (isOwn()) renderOwner(); }
    else oUpdateBadges();
  }
}
/* ---------- 15-minute undo ---------- */
const UNDO_WINDOW = 15 * 60000;
function undoHTML() {
  const now = Date.now(), l = O.undo.filter(u => now - u.created < UNDO_WINDOW);
  if (!l.length || O.sample) return '';
  return '<details class="undo-d" id="undo-d"' + (O.undoOpen ? ' open' : '') + '><summary><span>' + ic('undo', 16) + ' Undo a mistake</span><em class="pill">' + l.length + '</em><small>last 15 min</small></summary><ul class="undo-l">' +
    l.map(u => { const m = Math.floor((now - u.created) / 60000), left = Math.max(1, 15 - m); return '<li><div><b>' + esc(u.label) + '</b><small>' + (m < 1 ? 'just now' : m + ' min ago') + ' · ' + left + ' min left</small></div><button class="btn btn-ghost btn-sm" data-act="o-undo" data-arg="' + esc(u.id) + '">' + ic('undo', 14) + ' Undo</button></li>'; }).join('') + '</ul></details>';
}
const sheetBanner = () => '<div id="sheet-banner">' + (O.sheetErr ? '<div class="sheet-warn" role="alert"><b>⚠ Google Sheet</b><span>' + esc(O.sheetErr) + '</span></div>' : '') + (O.sheetPending == null ? '' : O.sheetPending ? '<p class="sheet-state wait">Google Sheet: saving ' + O.sheetPending + ' change' + (O.sheetPending > 1 ? 's' : '') + '…</p>' : O.sheetErr ? '' : '<p class="sheet-state">' + ic('check', 13) + ' Google Sheet is up to date</p>') + '</div>';
const undoSlot = () => leaveBanner() + sheetBanner() + '<div id="undo-slot">' + undoHTML() + '</div>';
async function oUndo(force) {
  if (O.sample || !O.authed) return; if (!force && Date.now() - O.undoAt < 10000) return; O.undoAt = Date.now();
  try { const d = await api('/api/owner/undo', { pin: O.pin }); O.undo = d.items || []; const s = $('#undo-slot'); if (s && !O.modal) s.innerHTML = undoHTML(); } catch (e) { /* keep the last list */ }
}
function oEditing() { const a = document.activeElement; return a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && (O.tab === 'more' || O.tab === 'customers' || O.tab === 'menu'); }
async function oWallets(force) {
  if (O.sample || !O.authed) return; if (!force && Date.now() - O.walAt < 8000) return; O.walAt = Date.now();
  try {
    const d = await api('/api/owner/wallets', { pin: O.pin }), was = JSON.stringify(O.wal); O.wal = d.wallets || {}; O.walOk = true;
    if (was !== JSON.stringify(O.wal) && isOwn() && !O.modal && !oEditing() && (O.tab === 'customers' || (O.tab === 'more' && O.more === 'insights'))) renderOwner();
  } catch (e) { /* keep the last known balances */ }
}
async function oLedger(phone) {
  if (O.sample || !phone) return; O.led = { phone, loading: true };
  try { const d = await api('/api/owner/ledger?phone=' + phone, { pin: O.pin }); O.led = { phone, d }; } catch (e) { O.led = { phone, err: e.message }; }
  if (isOwn() && O.tab === 'customers' && O.cx.open === phone && !oEditing()) renderOwner();
}
function oStartPolling() { clearInterval(pollT); pollT = setInterval(oPoll, 2000); }
function oUpdatePending() {
  O.pending = oAll().filter(b => b.status === 'new').length;
  document.title = (O.pending && isOwn() ? '(' + O.pending + ') New inquiry · ' : '') + (S.cfg ? S.cfg.salon.name : 'Look Revived');
}
function oUpdateBadges() {
  const dot = $('#net'); if (dot) dot.className = 'net ' + (S.net === 'ok' ? 'ok' : 'down');
  const nb = $('#nav-badge'); if (nb) { nb.textContent = O.pending; nb.hidden = !O.pending; }
}

/* ---------- alerts for a new inquiry ---------- */
let actx = null;
function oUnlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* no audio */ } }
function oChime() {
  try {
    if (!actx) return; const t0 = actx.currentTime;
    [[880, 0], [1175, 0.16], [1480, 0.32]].forEach(p => { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = p[0]; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t0 + p[1]); g.gain.exponentialRampToValueAtTime(0.18, t0 + p[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + p[1] + 0.3); o.start(t0 + p[1]); o.stop(t0 + p[1] + 0.32); });
  } catch (e) { /* ignore */ }
}
function oAlert(list) {
  oChime(); try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) { /* ignore */ }
  list.forEach(b => {
    toast('New inquiry · ' + b.name + ' · ' + relDay(b.date) + ' ' + fmtTime(b.start) + ' · ' + inr(b.total), 'inquiry', 9000, { act: 'o-open-req', arg: b.id, label: 'View' });
    try { if (window.Notification && Notification.permission === 'granted') new Notification('New inquiry — ' + b.name, { body: relDay(b.date) + ' ' + fmtTime(b.start) + ' · ' + itemsText(b), tag: b.id }); } catch (e) { /* ignore */ }
  });
}

/* ---------- login ---------- */
function renderLogin() {
  $('#view').innerHTML = '<div class="shell narrow"><section class="card login"><div class="lock-ic lg-login">' + logoSVG() + '</div><h1>Owner sign-in</h1><p class="muted">Enter your 4-digit PIN to see bookings.</p>' +
    '<input id="pin" class="pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" aria-label="4-digit PIN">' +
    (O.loginErr ? '<div class="alert bad">' + esc(O.loginErr) + '</div>' : '') +
    '<button class="btn btn-primary btn-lg btn-block" data-act="o-login">' + (O.checking ? 'Checking…' : 'Open dashboard') + '</button>' +
    '<p class="fine">Demo PIN is <b>1234</b>. You can change it in Settings.</p>' +
    '<button class="linkb" data-act="o-sample-login">Or preview with sample data</button></section></div>';
  const p = $('#pin'); if (p) p.focus({ preventScroll: true });
}
async function oLogin() {
  const pin = ($('#pin') || {}).value || ''; if (pin.length !== 4) { O.loginErr = 'Enter the 4-digit PIN.'; renderLogin(); return; }
  oUnlockAudio(); O.checking = true; O.loginErr = ''; renderLogin();
  try {
    O.pin = pin; O.since = 0; O.cfgv = -1; O.live = new Map(); O.firstLoad = true;
    const d = await api('/api/owner/state?since=0&cfgv=-1', { pin });
    O.authed = true; O.checking = false; lsSet('lr.pin', pin); S.pin = pin;
    O.leaveN = d.leaveN || 0; O.sheetErr = d.sheetErr || null; O.sheetPending = d.sheetPending; O.sheetWait = d.sheetWait; O.cfg = d.cfg; O.cfgv = d.cfgv; d.bookings.forEach(b => { O.live.set(b.id, b); O.seen.add(b.id); if (b.updated > O.since) O.since = b.updated; });
    O.firstLoad = false; oUpdatePending(); oStartPolling(); renderOwner();
  } catch (e) { O.checking = false; O.authed = false; O.loginErr = e.status === 401 ? 'That PIN is not right.' : e.message; renderLogin(); }
}

/* ---------- shell ---------- */
function renderOwner() {
  applySeason();
  if (!O.authed && !O.sample) { renderLogin(); return; }
  const cfg = oCfg();
  const nav = '<nav class="onav" aria-label="Owner sections">' + OTABS.map(t => '<button class="ni' + (O.tab === t[0] ? ' on' : '') + '" data-act="o-tab" data-arg="' + t[0] + '" aria-current="' + (O.tab === t[0]) + '">' + ic(t[2], 20) + '<span>' + t[1] + '</span>' + (t[0] === 'today' && O.pending ? '<em class="nb" id="nav-badge">' + O.pending + '</em>' : '') + '</button>').join('') + '</nav>';
  const body = O.tab === 'customers' ? customersHTML() : O.tab === 'menu' ? menuHTML() : O.tab === 'more' ? moreHTML() : todayHTML();
  $('#view').innerHTML = '<div class="shell o-shell">' + (O.sample ? '<div class="sample-bar">' + ic('eye', 16) + '<span><b>Sample view</b> — made-up data to show how the dashboard looks. Nothing here is real.</span><button class="btn btn-ghost btn-xs" data-act="o-sample-off">Back to live</button></div>' : '') +
    '<div class="o-head"><div><span class="o-date">' + longDay(nowIST().date) + '</span><h1>' + esc(cfg.salon.name) + '</h1><small><i id="net" class="net ' + (S.net === 'ok' ? 'ok' : 'down') + '"></i>' + (O.sample ? 'Sample data' : S.net === 'ok' ? 'Live · syncing' : 'Reconnecting…') + '</small></div>' +
    '<div class="o-head-r">' + (O.sample ? '' : '<button class="btn btn-ghost btn-sm" data-act="o-sample-on">' + ic('eye', 16) + '<span class="hide-s"> Sample view</span></button>') +
    (window.Notification && Notification.permission === 'default' && !O.sample ? '<button class="btn btn-ghost btn-sm" data-act="o-notify">' + ic('bell', 16) + '<span class="hide-s"> Alerts</span></button>' : '') + '</div></div>' +
    nav + '<div class="o-body">' + body + '</div></div>' + (O.sample ? '' : saveBarHTML()) + '<div id="modal-host">' + modalHTML() + '</div>';
  if (O.modal && O.modal.type === 'card') cardDraw();
  oUndo();
  if (O.tab === 'today') { const a = $('.dstrip .on'); if (a && a.scrollIntoView) a.scrollIntoView({ inline: 'center', block: 'nearest' }); }
}

/* ---------- Today ---------- */
function kpi(label, val, sub, hot) { return '<div class="kpi' + (hot ? ' hot' : '') + '"><small>' + label + '</small><b>' + val + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>'; }
function freeStaff(b) { const busy = oAll().filter(x => x.id !== b.id && x.status === 'confirmed' && x.date === b.date && x.start < b.start + b.dur && x.start + x.dur > b.start).map(x => x.staff); return oCfg().staff.filter(s => !busy.includes(s.id)); }
function ago(ms) { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function perks(b) {
  const p = []; if (b.bundle_disc) p.push('Bundle −' + inr(b.bundle_disc)); if (b.pass_disc) p.push('Pass −' + inr(b.pass_disc)); if (b.coins_used) p.push(b.coins_used + ' coins used'); if (b.pass_buy) p.push('Buying ' + esc(oCfg().pass ? oCfg().pass.name : 'Pass'));
  const w = O.sample ? null : O.wal[b.phone], bal = w && w.due > 0 && b.status !== 'done' ? '<p class="rq-bal">' + ic('coin', 14) + ' <b>Old balance ' + inr(w.due) + '</b> — collect it with this visit</p>' : '';
  return bal + (p.length ? '<p class="rq-perk">' + ic('gift', 14) + ' ' + p.join(' · ') + '</p>' : '');
}
function reqCard(b) {
  const free = freeStaff(b), sel = O.pick[b.id] !== undefined ? O.pick[b.id] : ((b.pref && free.some(s => s.id === b.pref)) ? b.pref : (free[0] || {}).id || '');
  const extras = [b.pref ? 'Prefers ' + esc(oStaff(b.pref)) : '', (b.drinks || []).length ? 'Drink: ' + esc(b.drinks.join(', ')) : '', b.note ? '“' + esc(b.note) + '”' : ''].filter(Boolean);
  return '<article class="rq" id="rq-' + esc(b.id) + '"><div class="rq-top"><b>' + esc(b.name) + '</b><span class="ago">' + ago(b.created) + '</span></div>' +
    '<div class="rq-when">' + ic('cal', 16) + ' <b>' + relDay(b.date) + ' · ' + fmtTime(b.start) + '</b><small>' + dur(b.dur) + ' · ' + inr(b.total) + '</small></div>' +
    '<p class="rq-items">' + esc(itemsText(b)) + '</p>' + perks(b) + (extras.length ? '<p class="rq-x">' + extras.join(' · ') + '</p>' : '') +
    '<div class="rq-contact"><a href="tel:+91' + esc(b.phone) + '">' + ic('phone', 15) + ' ' + esc(b.phone) + '</a></div>' +
    '<div class="rq-act"><label class="sel"><span>Stylist</span><select data-act="o-pick" data-arg="' + esc(b.id) + '">' + oCfg().staff.map(s => '<option value="' + esc(s.id) + '"' + (s.id === sel ? ' selected' : '') + (free.some(f => f.id === s.id) ? '' : ' disabled') + '>' + esc(s.name) + (free.some(f => f.id === s.id) ? '' : ' (busy)') + '</option>').join('') + '</select></label>' +
    '<button class="btn btn-primary" data-act="o-confirm" data-arg="' + esc(b.id) + '">' + ic('check', 16) + ' Confirm</button><button class="btn btn-ghost danger" data-act="o-decline" data-arg="' + esc(b.id) + '">Decline</button></div></article>';
}
function thanksFor(b) { const c = oCfg(); return waThanksText(b, c.salon.name, { review: c.salon.review, coinValue: (c.rewards || {}).coinValue, link: location.origin }); }
/* every collected payment says whether the Google Sheet has it */
const inSheetSpan = b => b.date >= addDays(nowIST().date, -45);
function shMark(b) {
  if (O.sample || !O.sheetWait || b.status !== 'done' || !inSheetSpan(b)) return '';
  const w = O.sheetWait.includes(b.id);
  return '<button class="sh-mark ' + (w ? O.sheetErr ? 'bad' : 'wait' : 'ok') + '" data-sh="' + esc(b.id) + '" data-act="o-sheet-again" data-arg="' + esc(b.id) + '">' + (w ? O.sheetErr ? '⚠ Not in Google Sheet yet · tap to retry' : 'Saving to Google Sheet…' : ic('check', 13) + ' In Google Sheet') + '</button>';
}
function oSheetMarks() { document.querySelectorAll('[data-sh]').forEach(e => { const b = O.live.get(e.getAttribute('data-sh')); if (b) { const h = shMark(b); if (h && e.outerHTML !== h) e.outerHTML = h; } }); }
function schRow(b) {
  const done = b.status === 'done', conf = b.status === 'confirmed';
  return '<article class="sch ' + b.status + '"><div class="sch-t"><b>' + fmtTime(b.start).replace(' ', '<small> ') + '</small></b></div><div class="sch-m"><div class="sch-n"><b>' + esc(b.name) + '</b>' + chip(b.status) + (conf && b.attended === 1 ? '<span class="chip good here">Here</span>' : '') + (conf && b.attended === 2 ? '<span class="chip bad">Didn’t come · ' + esc(b.staff ? oStaff(b.staff) : 'team') + ' marked</span>' : '') + (b.status === 'cancelled' && b.attended === 3 ? '<span class="chip bad">Auto-cancelled · ' + esc(b.staff ? oStaff(b.staff) : 'team') + ' didn’t mark</span>' : '') + '</div>' +
    '<p>' + esc(itemsText(b)) + '</p>' + perks(b) + '<small>' + (b.staff ? 'with <b>' + esc(oStaff(b.staff)) + '</b> · ' : '') + dur(b.dur) + ' · ' + (done ? 'collected ' + inr(b.collected) + (b.due ? ' · <b class="due-t">' + inr(b.due) + ' balance</b>' : '') + (b.disp ? ' · disposables ' + inr(b.disp) : '') + (b.earned ? ' · +' + b.earned + ' coins' : '') : inr(b.total)) + '</small>' + shMark(b) +
    (!O.sample && (conf || done) ? colourRow(b, 'o-colour') : '') +
    '<div class="sch-a">' + (b.status === 'cancelled' && b.attended === 3 ? '<button class="btn btn-primary btn-sm" data-act="o-collect" data-arg="' + esc(b.id) + '">' + ic('check', 14) + ' They came · collect</button>' : '') + (conf ? '<button class="btn btn-primary btn-sm" data-act="o-collect" data-arg="' + esc(b.id) + '">' + ic('check', 14) + ' Done · collect</button><button class="btn btn-ghost btn-sm" data-act="o-noshow" data-arg="' + esc(b.id) + '">No-show</button>' : '') +
    (conf ? '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(b.phone, waConfirmText(b, oCfg().salon.name, oStaff(b.staff)))) + '">' + ic('wa', 14) + ' WhatsApp</a>' : '') +
    (done ? '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(b.phone, thanksFor(b))) + '">' + ic('wa', 14) + ' Thank &amp; ask feedback</a><button class="btn btn-ghost btn-sm" data-act="o-card" data-arg="' + esc(b.phone) + '">★ Card</button>' : '') +
    '<a class="btn btn-ghost btn-sm" href="tel:+91' + esc(b.phone) + '">' + ic('phone', 14) + '</a></div></div></article>';
}
function dayStripHTML(sel, act, from, n, cnt) {
  const t = nowIST().date;
  return '<div class="dstrip scroll">' + Array.from({ length: n }, (_, i) => addDays(t, i + from)).map(d => { const c = cnt(d); return '<button class="dchip' + (d === sel ? ' on' : '') + '" data-act="' + act + '" data-arg="' + d + '"><small>' + (d === t ? 'Today' : DAYS[dow(d)]) + '</small><b>' + dNum(d) + '</b><i>' + (c ? c : '·') + '</i></button>'; }).join('') + '</div>';
}
const dayCount = d => oOn(d).filter(b => ['new', 'confirmed', 'done'].includes(b.status)).length;
function todayHTML() {
  const t = nowIST().date; if (!O.calDate) O.calDate = t;
  const strip = dayStripHTML(O.calDate, 'o-day', -1, 14, dayCount);
  if (O.calDate !== t) {
    const list = oOn(O.calDate).sort(oSortT), auto = b => b.status === 'cancelled' && b.attended === 3, active = list.filter(b => ['new', 'confirmed', 'done', 'noshow'].includes(b.status) || auto(b)), gone = list.filter(b => ['declined', 'cancelled'].includes(b.status) && !auto(b));
    return undoSlot() + strip + '<div class="cal-h"><h2 class="sec-h">' + longDay(O.calDate) + ' <em class="pill">' + active.length + '</em></h2><button class="btn btn-primary btn-sm" data-act="o-add">' + ic('plus', 16) + ' Add booking</button></div>' +
      (active.length ? active.map(b => b.status === 'new' ? reqCard(b) : schRow(b)).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>No bookings this day</b><p>Use “Add booking” for walk-ins and phone calls.</p></div>') +
      (gone.length ? '<details class="fold"><summary>Cancelled / declined (' + gone.length + ')</summary>' + gone.map(b => '<div class="gone"><b>' + fmtTime(b.start) + ' · ' + esc(b.name) + '</b><small>' + esc(itemsText(b)) + '</small>' + chip(b.status) + '</div>').join('') + '</details>' : '');
  }
  const all = oAll(), today = all.filter(b => b.date === t);
  const reqs = all.filter(b => b.status === 'new').sort((a, b) => a.created - b.created);
  const sch = today.filter(b => ['confirmed', 'done', 'noshow'].includes(b.status)).sort(oSortT);
  const collected = today.filter(b => b.status === 'done').reduce((a, b) => a + b.collected, 0);
  const expected = today.filter(b => b.status === 'confirmed').reduce((a, b) => a + b.total, 0);
  /* confirmed visits on other days (booked ahead, or an earlier day not yet closed) — so Done · collect is never out of sight */
  const missed = all.filter(b => b.status === 'cancelled' && b.attended === 3 && b.date >= addDays(t, -7) && b.date <= t).sort((a, b) => a.date === b.date ? oSortT(a, b) : a.date < b.date ? 1 : -1), missedH = missed.length ? '<section class="o-missed"><h2 class="sec-h">Not marked by team — auto-cancelled <em class="pill">' + missed.length + '</em></h2>' + missed.map(schRow).join('') + '</section>' : '';
  const later = all.filter(b => b.status === 'confirmed' && b.date !== t).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : oSortT(a, b));
  let ld = '', laterH = later.length ? '<section class="o-later"><h2 class="sec-h">Other days — confirmed <em class="pill">' + later.length + '</em></h2>' + later.map(b => { const h = b.date !== ld ? '<div class="up-d">' + (b.date < t ? 'Earlier — not closed yet · ' : '') + longDay(b.date) + '</div>' : ''; ld = b.date; return h + schRow(b); }).join('') + '</section>' : '';
  return undoSlot() + strip + '<div class="kpis">' + kpi('Requests', reqs.length, reqs.length ? 'waiting for you' : 'all caught up', reqs.length > 0) + kpi('Today', sch.filter(b => b.status !== 'noshow').length, 'bookings') + kpi('Revenue', inr(collected), expected ? '+ ' + inr(expected) + ' expected' : 'collected') + '</div>' +
    '<div class="o-cols"><section><h2 class="sec-h">New requests' + (reqs.length ? ' <em class="pill hot">' + reqs.length + '</em>' : '') + '</h2>' +
    (reqs.length ? reqs.map(reqCard).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('bell', 24) + '</div><b>No new requests</b><p>' + (O.sample ? '' : 'When a customer books, it pops up here instantly with a sound.') + '</p></div>') + '</section>' +
    '<section><div class="cal-h"><h2 class="sec-h">Today’s schedule' + (sch.length ? ' <em class="pill">' + sch.length + '</em>' : '') + '</h2><button class="btn btn-primary btn-sm" data-act="o-add">' + ic('plus', 16) + ' Add booking</button></div>' +
    (sch.length ? sch.map(schRow).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>Nothing scheduled today</b><p>Confirmed bookings for today appear here.</p></div>') + '</section></div>' + missedH + laterH;
}

/* ---------- Insights ---------- */
function monthData() {
  const t = nowIST().date, m = ym(t), all = oAll().filter(b => ym(b.date) === m), done = all.filter(b => b.status === 'done');
  const day = dNum(t), dim = new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate();
  const rev = done.reduce((a, b) => a + b.collected, 0), disp = done.reduce((a, b) => a + (b.disp || 0), 0), net = rev - disp;
  const nSvc = done.reduce((a, b) => a + (b.items || []).length, 0);
  return { t, m, all, done, rev, disp, net, nSvc, day, dim, pace: day ? rev / day * dim : 0 };
}
function barChart(vals, fmt) {
  const W = 640, H = 200, pl = 54, pr = 6, pt = 14, pb = 26, max = Math.max.apply(null, vals.map(v => v.v).concat([1])), step = niceStep(max);
  const top = Math.ceil(max / step) * step, bw = (W - pl - pr) / vals.length;
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * (1 - i / 4); g += '<line class="gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/>' + '<text class="gt" x="' + (pl - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + (i ? fmt(top * i / 4) : '') + '</text>'; }
  const bars = vals.map((v, i) => { const h = (H - pt - pb) * v.v / top, x = pl + i * bw + bw * 0.18, w = bw * 0.64, y = H - pb - h;
    return '<g><title>' + esc(v.label) + ': ' + fmt(v.v) + '</title><rect class="bar-r' + (v.hi ? ' hi' : '') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(h, v.v ? 2 : 0).toFixed(1) + '" rx="4"/>' + (vals.length <= 16 || i % 2 === 0 ? '<text class="xt" x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(v.tick) + '</text>' : '') + '</g>'; }).join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Bar chart">' + g + bars + '</svg>';
}
function niceStep(max) { const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
const short = n => n >= 100000 ? '₹' + (n / 100000).toFixed(n % 100000 ? 1 : 0) + 'L' : n >= 1000 ? '₹' + Math.round(n / 100) / 10 + 'k' : '₹' + Math.round(n);
/* Stylist earnings are worked out from completed visits (collected → after supplies → commission %), so they update the moment a visit is marked Done. */
function stEarn(id, from, to) {
  const l = oAll().filter(b => b.staff === id && b.status === 'done' && b.date >= from && b.date <= to);
  const c = l.reduce((a, b) => a + (b.collected || 0), 0), net = c - l.reduce((a, b) => a + (b.disp || 0), 0);
  const pct = Math.max(0, Math.min(100, +((oCfg().staff.find(s => s.id === id) || {}).commission) || 0));
  return { n: l.length, c, net, pct, com: Math.round(Math.max(0, net) * pct / 100) };
}
function earnCard(cfg, t) {
  const mon = t.slice(0, 7);
  return '<section class="card span2"><div class="card-h"><h2>Stylist earnings</h2><small>auto from completed visits · after supplies</small></div>' + cfg.staff.map(s => {
    const d = stEarn(s.id, t, t), m = stEarn(s.id, mon + '-01', mon + '-31');
    return '<div class="se"><div class="se-n"><b>' + esc(s.name) + '</b><small>' + (s.commission ? s.commission + '% commission' : 'no commission % set') + '</small></div>' +
      '<div class="se-f"><div><small>Today</small><b>' + inr(d.net) + '</b>' + (s.commission ? '<em>' + inr(d.com) + '</em>' : '') + '</div><div><small>' + mName(t) + '</small><b>' + inr(m.net) + '</b>' + (s.commission ? '<em>' + inr(m.com) + '</em>' : '') + '</div><div><small>Collected</small><b>' + inr(m.c) + '</b><em>' + m.n + (m.n === 1 ? ' visit' : ' visits') + '</em></div></div></div>';
  }).join('') + '<p class="fine left">Big number = after supplies; small gold number = commission. Set each stylist’s commission % in Settings → Stylists.</p></section>';
}
function insightsHTML() {
  const md = monthData(), cfg = oCfg(), t = md.t, target = cfg.salon.target || 0;
  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const rev = d => oAll().filter(b => b.date === d && b.status === 'done').reduce((a, b) => a + b.collected, 0);
  const vals = days.map(d => ({ v: rev(d), label: longDay(d), tick: dNum(d) + '', hi: d === t }));
  const dsp = d => oAll().filter(b => b.date === d && b.status === 'done').reduce((a, b) => a + (b.disp || 0), 0);
  const dvals = days.map(d => ({ v: dsp(d), label: longDay(d), tick: dNum(d) + '', hi: d === t }));
  const has = md.done.length > 0 || vals.some(v => v.v);
  const pct = target ? Math.min(100, Math.round(md.rev / target * 100)) : 0, ppct = target ? Math.min(100, Math.round(md.pace / target * 100)) : 0;
  const need = target && md.day < md.dim ? Math.max(0, Math.round((target - md.rev) / (md.dim - md.day))) : 0;
  const from30 = addDays(t, -29), last30 = oAll().filter(b => b.date >= from30 && b.date <= t), done30 = last30.filter(b => b.status === 'done');
  const svc = {}; done30.forEach(b => b.items.forEach(i => { svc[i.name] = (svc[i.name] || 0) + 1; }));
  const top = Object.entries(svc).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = top.length ? top[0][1] : 1;
  const hrs = {}; last30.filter(b => ['confirmed', 'done'].includes(b.status)).forEach(b => { const h = Math.floor(b.start / 60); hrs[h] = (hrs[h] || 0) + 1; });
  const hMax = Math.max.apply(null, Object.values(hrs).concat([1]));
  const staff = cfg.staff.map(s => { const mine = md.done.filter(b => b.staff === s.id), r = mine.reduce((a, b) => a + b.collected - (b.disp || 0), 0); const pace = md.day ? r / md.day * md.dim : 0; return { s, n: mine.length, r, pace, p: s.target ? Math.min(100, Math.round(r / s.target * 100)) : 0, pp: s.target ? Math.min(100, Math.round(pace / s.target * 100)) : 0 }; });
  const noData = '<div class="empty sm"><div class="empty-ic">' + ic('chart', 24) + '</div><b>No completed bookings yet</b><p>Charts fill in as you mark bookings “Done”. Use <b>Sample view</b> to preview.</p></div>';
  return '<div class="ins-grid">' +
    '<section class="card span2"><div class="card-h"><h2>This month</h2><small>' + mName(t) + ' ' + t.slice(0, 4) + '</small></div>' +
    '<div class="big"><b>' + inr(md.rev) + '</b><span>collected so far' + (target ? ' of ' + inr(target) + ' target' : '') + '</span></div>' +
    (target ? '<div class="meter" role="img" aria-label="' + pct + '% of target"><i style="width:' + pct + '%"></i><u style="left:' + ppct + '%" title="On pace for ' + inr(md.pace) + '"></u></div>' +
      '<p class="meter-n">' + (md.rev ? 'On pace for <b>' + inr(md.pace) + '</b> by month end — ' + (md.pace >= target ? '<span class="good-t">on track ✓</span>' : 'about <b>' + inr(need) + '/day</b> needed to hit target') : 'Set your monthly target in Settings. Progress starts once you complete bookings.') + '</p>' : '<p class="meter-n">Set a monthly target in Settings to track progress.</p>') +
    (O.walOk && !O.sample && Object.values(O.wal).some(w => w.due > 0) ? '<p class="meter-n net-n">Outstanding balances <b class="due-t">' + inr(Object.values(O.wal).reduce((a, w) => a + (w.due || 0), 0)) + '</b> from ' + Object.values(O.wal).filter(w => w.due > 0).length + ' customers — see Customers → Owes</p>' : '') + (md.done.length ? '<p class="meter-n net-n">Disposables <b>−' + inr(md.disp) + '</b> · net after supplies <b>' + inr(md.net) + '</b></p>' : '') + '<div class="mini3"><div><small>Bookings done</small><b>' + md.done.length + '</b></div><div><small>Average bill</small><b>' + (md.done.length ? inr(md.rev / md.done.length) : '—') + '</b></div><div><small>No-shows</small><b>' + md.all.filter(b => b.status === 'noshow').length + '</b></div></div></section>' +
    '<section class="card span2"><div class="card-h"><h2>Revenue · last 14 days</h2></div>' + (has ? barChart(vals, short) : noData) + '</section>' +
    '<section class="card span2"><div class="card-h"><h2>Team vs monthly target</h2><small>after disposables · tick = on pace for month end</small></div>' + staff.map(x => '<div class="tm"><div class="tm-n"><b>' + esc(x.s.name) + '</b><small>' + x.n + ' services · ' + inr(x.r) + ' net' + (x.s.target ? ' of ' + inr(x.s.target) : '') + '</small></div><div class="meter sm"><i style="width:' + x.p + '%"></i>' + (x.s.target && x.r ? '<u style="left:' + x.pp + '%" title="On pace for ' + inr(x.pace) + '"></u>' : '') + '</div><span class="tm-p">' + (x.s.target ? x.p + '%' : '—') + '</span></div>').join('') + '</section>' +
    earnCard(cfg, t) +
    '<details class="ins-more span2"><summary>More insights <small>supplies, top services, busiest hours</small></summary><div class="ins-grid">' +
    '<section class="card span2"><div class="card-h"><h2>Disposable costs</h2><small>supplies used on completed work</small></div><div class="mini3"><div><small>This month</small><b>' + inr(md.disp) + '</b></div><div><small>Per service</small><b>' + (md.nSvc ? inr(Math.round(md.disp / md.nSvc)) : '—') + '</b></div><div><small>Per booking</small><b>' + (md.done.length ? inr(Math.round(md.disp / md.done.length)) : '—') + '</b></div></div>' +
      (md.disp ? '<p class="sub-t">Last 14 days</p>' + barChart(dvals, short) : '<p class="muted pad">Appears once you complete a booking. Supplies per service are set in Settings → Services &amp; prices.</p>') + '</section>' +
    '<section class="card"><div class="card-h"><h2>Top services</h2><small>last 30 days</small></div>' + (top.length ? top.map(x => '<div class="hb"><span>' + esc(x[0]) + '</span><div><i style="width:' + Math.round(x[1] / topMax * 100) + '%"></i></div><b>' + x[1] + '</b></div>').join('') : '<p class="muted pad">Appears after your first completed booking.</p>') + '</section>' +
    '<section class="card"><div class="card-h"><h2>Busiest hours</h2><small>last 30 days</small></div>' + (Object.keys(hrs).length ? '<div class="hours">' + Array.from({ length: Math.ceil((cfg.salon.close - cfg.salon.open) / 60) }, (_, i) => Math.floor(cfg.salon.open / 60) + i).map(h => '<div title="' + fmtTime(h * 60) + ': ' + (hrs[h] || 0) + ' bookings"><i style="height:' + Math.round((hrs[h] || 0) / hMax * 100) + '%"></i><small>' + ((h % 12) || 12) + '</small></div>').join('') + '</div>' : '<p class="muted pad">Shows when you get busy once bookings come in.</p>') + '</section>' +
    '</div></details></div>';
}

/* ---------- Settings ---------- */
function oDraft() { if (!O.draft) { const c = oCfg(); O.draft = JSON.parse(JSON.stringify({ salon: c.salon, staff: c.staff, services: c.services, cats: catList(c), rewards: c.rewards || DEFAULTS.rewards, pass: c.pass || DEFAULTS.pass, bundles: c.bundles || DEFAULTS.bundles, sheet: c.sheet || DEFAULTS.sheet })); O.dirty = false; } return O.draft; }
function timeOpts(sel, from, to) { let h = ''; for (let m = from; m <= to; m += 30) h += '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + fmtTime(m) + '</option>'; return h; }
const setCard = (k, title, sum, inner) => '<details class="card fold-card set-d" data-k="' + k + '"' + (O.setOpen[k] ? ' open' : '') + '><summary><h2>' + title + '</h2><small>' + sum + '</small></summary><div class="set-b">' + inner + '</div></details>';
function settingsHTML() {
  if (O.sample) return '<div class="empty"><div class="empty-ic">' + ic('gear', 28) + '</div><b>Settings are live-only</b><p>Switch back to live data to edit your salon, coins and targets.</p><button class="btn btn-primary" data-act="o-sample-off">Back to live</button></div>';
  const d = oDraft(), svc = d.services.map((s, i) => ({ s, i }));
  const salon = '<label class="fld"><span>Salon name</span><input data-set="salon.name" value="' + esc(d.salon.name) + '" maxlength="40"></label>' +
    '<div class="two"><label class="fld"><span>Opens</span><select data-set="salon.open" data-num="1">' + timeOpts(d.salon.open, 360, 840) + '</select></label><label class="fld"><span>Closes</span><select data-set="salon.close" data-num="1">' + timeOpts(d.salon.close, 720, 1380) + '</select></label></div>' +
    '<label class="fld"><span>Monthly revenue target (₹)</span><input inputmode="numeric" data-set="salon.target" data-num="1" value="' + (d.salon.target || '') + '" placeholder="e.g. 400000"></label>' +
    '<label class="fld"><span>Google review link <em>(optional — added to the thank-you WhatsApp)</em></span><input data-set="salon.review" value="' + esc(d.salon.review || '') + '" placeholder="https://g.page/r/…" autocapitalize="off" spellcheck="false"></label>' +
    '<label class="fld"><span>Owner PIN (4 digits)</span><input inputmode="numeric" maxlength="4" data-set="salon.pin" value="' + esc(d.salon.pin) + '"></label>';
  const coins = '<div class="two"><label class="fld"><span>Coins per ₹100 spent</span><input inputmode="numeric" data-set="rewards.earnPer100" data-num="1" value="' + d.rewards.earnPer100 + '"></label><label class="fld"><span>1 coin = ₹</span><input inputmode="numeric" data-set="rewards.coinValue" data-num="1" value="' + d.rewards.coinValue + '"></label></div>' +
    '<div class="two"><label class="fld"><span>Max % of bill payable in coins</span><input inputmode="numeric" data-set="rewards.maxPct" data-num="1" value="' + d.rewards.maxPct + '"></label><label class="fld"><span>Minimum coins to use</span><input inputmode="numeric" data-set="rewards.minRedeem" data-num="1" value="' + d.rewards.minRedeem + '"></label></div>' +
    '<p class="fine left">Coins are earned when you mark a booking Done.</p>' +
    '<div class="set-sub"><h3>' + ic('star', 18) + ' Membership pass</h3><label class="sw"><input type="checkbox" data-set="pass.on" data-bool="1"' + (d.pass.on ? ' checked' : '') + '><i></i><span>' + (d.pass.on ? 'On' : 'Off') + '</span></label></div>' +
    '<label class="fld"><span>Pass name</span><input data-set="pass.name" value="' + esc(d.pass.name) + '" maxlength="30"></label>' +
    '<div class="two"><label class="fld"><span>Price ₹</span><input inputmode="numeric" data-set="pass.price" data-num="1" value="' + d.pass.price + '"></label><label class="fld"><span>Valid for (days)</span><input inputmode="numeric" data-set="pass.days" data-num="1" value="' + d.pass.days + '"></label></div>' +
    '<label class="fld"><span>Discount on every service (%)</span><input inputmode="numeric" data-set="pass.pct" data-num="1" value="' + d.pass.pct + '"></label>' +
    '<p class="fine left">Customer adds the pass to a booking and pays at the salon. It starts when you mark that booking Done.</p>';
  const dp = '<p class="fine left">Gloves, wax strips, towels, sachets… set what each service uses up. You can still change the amount for any single visit when you tap “Done · collect”.</p>' +
    '<div class="dp-bulk"><label class="mini"><span>₹ per service</span><input inputmode="numeric" data-set="salon.disp" data-num="1" aria-label="Disposable cost per service in rupees" value="' + dispBase(d) + '"></label><button class="btn btn-ghost btn-sm" data-act="o-dp-apply">Set all services to this ₹ amount</button></div>' +
    '<details id="dp-fold" class="dp-fold"' + (O.dpOpen ? ' open' : '') + '><summary>Edit per service <small>' + d.services.length + ' services · average ₹' + Math.round(d.services.reduce((a, s) => a + dispOf(s, dispBase(d)), 0) / Math.max(1, d.services.length)) + '</small></summary>' +
    svc.map(x => { const s = x.s, i = x.i; return '<div class="dp-row' + (s.on ? '' : ' off') + '"><div class="dp-n"><b>' + esc(s.name) + '</b><small>' + inr(s.price) + ' · you keep ' + inr(Math.max(0, s.price - dispOf(s, dispBase(d)))) + '</small></div><label class="mini"><span>₹</span><input inputmode="numeric" aria-label="Disposables for ' + esc(s.name) + '" data-set="services.' + i + '.disp" data-num="1" value="' + dispOf(s, dispBase(d)) + '"></label></div>'; }).join('') + '</details>';
  const staffSet = d.staff.map((st, i) => '<div class="st-row"><label class="fld st-n"><span>Name</span><input data-set="staff.' + i + '.name" value="' + esc(st.name) + '" maxlength="24"></label><button class="icon-b" aria-label="Remove ' + esc(st.name) + '" data-act="o-t-rm" data-arg="' + esc(st.id) + '">' + ic('trash', 18) + '</button>' +
    '<div class="two"><label class="fld"><span>Monthly target ₹</span><input inputmode="numeric" data-set="staff.' + i + '.target" data-num="1" value="' + (st.target || '') + '"></label><label class="fld"><span>Commission %</span><input inputmode="numeric" maxlength="3" data-set="staff.' + i + '.commission" data-num="1" value="' + (st.commission || '') + '" placeholder="e.g. 20"></label></div><div class="two"><label class="fld"><span>Monthly salary ₹</span><input inputmode="numeric" data-set="staff.' + i + '.salary" data-num="1" value="' + (st.salary || '') + '"></label><label class="fld"><span>Cut per absent day ₹</span><input inputmode="numeric" data-set="staff.' + i + '.cut" data-num="1" value="' + (st.cut || '') + '"></label></div></div>').join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-add-staff">' + ic('plus', 14) + ' Add stylist</button>' + stLinksHTML() + '<p class="fine left">Commission % is worked out automatically from what each stylist collects, after supplies cost — see Insights → Stylist earnings. Each stylist sees only their own customers through their private link.</p>';
  const teamSet = '<p class="fine left">There is no shared team page any more. Each stylist uses only their own private link — see <b>Stylists → Stylist private links</b>.</p>';
  const themeLabel = v => v === 'on' ? 'Christmas · always on' : v === 'off' ? 'Off' : 'Christmas · Dec 1 – Jan 1';
  const theme = '<label class="fld"><span>Christmas theme <em>(red &amp; green, snow, little Santa hats)</em></span><select data-set="salon.theme">' + [['auto', 'Christmas · Dec 1 – Jan 1'], ['on', 'Christmas · always on'], ['off', 'Off']].map(x => '<option value="' + x[0] + '"' + ((d.salon.theme || 'auto') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label><p class="fine left">Auto switches itself on in December and off after New Year’s Day. Customers see it too.</p>';
  const sh = d.sheet || {}, gi = O.gsInfo || {}, hasMap = (sh.cols || []).length > 0;
  const fOpts = cur => '<option value="">— leave blank —</option>' + SHEET_FIELDS.map(f => '<option value="' + f[0] + '"' + (cur === f[0] ? ' selected' : '') + '>' + esc(f[1]) + '</option>').join('');
  const fmtSel = (key, list, cur) => '<select data-set="sheet.' + key + '">' + list.map(x => '<option value="' + x[0] + '"' + (cur === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>';
  const mapUI = hasMap ? '<div class="gs-map"><p class="fine left"><b>Your sheet’s columns</b> — choose what goes in each one. Columns left blank are never touched.</p>' +
    (gi.tabs && gi.tabs.length > 1 ? '<label class="fld"><span>Sheet tab</span><select data-act="o-gs-tab">' + gi.tabs.map(x => '<option' + (x === (sh.tab || gi.tab) ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>' : (sh.tab ? '<p class="fine left">Tab: <b>' + esc(sh.tab) + '</b></p>' : '')) +
    sh.cols.map((c, i) => '<div class="gs-col"><div class="gs-h"><b>' + esc(c || '(no title)') + '</b><small>' + esc(((gi.sample || [])[0] || [])[i] || '') + '</small></div><select data-set="sheet.map.' + i + '" aria-label="What goes in column ' + esc(c) + '">' + fOpts((sh.map || [])[i] || '') + '</select></div>').join('') +
    '<div class="two"><label class="fld"><span>Dates look like</span>' + fmtSel('datefmt', [['iso', '2026-12-11'], ['dmy', '11/12/2026'], ['dmy-', '11-12-2026'], ['dMy', '11 Dec 2026']], sh.datefmt) + '</label><label class="fld"><span>Times look like</span>' + fmtSel('timefmt', [['12', '2:30 PM'], ['24', '14:30']], sh.timefmt) + '</label></div>' +
    ((sh.map || []).includes('id') ? '' : '<p class="fine left">Tip: if one column holds a booking ID, match it — then a visit that is edited later updates its own row instead of adding a second one.</p>') +
    ((sh.map || []).some(Boolean) ? '<p class="fine left">When you mark a visit <b>Done</b> (paid), one row is added in these columns. Undoing the Done removes that row.</p>' : '<p class="fine left bad">Match at least one column, otherwise nothing is written.</p>') + '</div>' : '';
  const kind = O.gsKind || (sh.on && !sh.ledger && hasMap ? 'list' : 'ledger'), isL = kind === 'ledger';
  const conn = !!(sh.on && sh.url && (isL ? sh.ledger : (hasMap && !sh.ledger)) && !O.dirty);
  const kindUI = '<div class="more-seg gs-kind" role="tablist">' + [['ledger', 'Daily ledger (a tab per day)'], ['list', 'One list of visits']].map(x => '<button class="' + (kind === x[0] ? 'on' : '') + '" data-act="o-gs-kind" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  const stylistNote = isL ? '<p class="fine left">Each visit goes to that day’s tab (like <b>12/12 (SAT)</b>), in the row for its time: <b>Name - Service - Stylist code</b>, the stylist’s amount, sanitize, and GPAY/CC or CASH. The formula columns are never touched. Stylist names in <b>Settings → Stylists</b> must match your sheet’s stylist columns' + ((gi.stylists || []).length ? ' (' + esc(gi.stylists.join(', ')) + ')' : '') + '.</p>' : '';
  const sheet = kindUI + (conn ? '<div class="gs-ok"><b>✓ Connected</b><span>' + (isL ? 'every visit you mark Done is written into its day tab' : (sh.tab ? 'Tab “' + esc(sh.tab) + '” · ' : '') + 'every visit you mark Done is added as a row.') + '</span></div>' +
      '<div class="gs-act"><button class="btn btn-primary btn-sm" data-act="o-gs-test">' + (isL ? 'Test (writes nothing)' : 'Send a test row') + '</button><button class="btn btn-ghost btn-sm" data-act="o-gs-off">Disconnect</button></div>' : '') +
    (conn ? '<details class="gs-adv"><summary>Setup steps / change link</summary>' : '') + stylistNote + '<ol class="gs-steps"><li><b>Copy the script</b><span>In your Google Sheet: Extensions → Apps Script → delete everything → paste.</span><button class="btn btn-ghost btn-sm" data-act="o-gs-copy" data-arg="' + kind + '">Copy script</button></li>' +
    '<li><b>Publish it</b><span>Deploy → New deployment → Web app → access “Anyone” → Deploy. Copy the link it gives you.</span></li>' +
    '<li><b>Paste the link here</b><input data-set="sheet.url" value="' + esc(sh.url || '') + '" placeholder="https://script.google.com/macros/s/…/exec" autocapitalize="off" spellcheck="false" aria-label="Web app link"><button class="btn btn-primary btn-block" data-act="o-gs-connect">' + (conn ? 'Reconnect' : 'Connect my sheet') + '</button></li></ol>' + (conn ? '</details>' : '') +
    '<p class="gs-msg' + (O.gsMsg && !O.gsMsg.ok ? ' bad' : '') + '" id="gs-msg">' + (O.gsMsg ? esc(O.gsMsg.t) : '') + '</p>' +
    (isL && conn ? '<div class="gs-act"><button class="btn btn-ghost btn-sm" data-act="o-gs-all">Send all paid visits now</button></div>' : '') +
    (hasMap && !isL ? '<details class="gs-adv"><summary>Change which column gets what (optional)</summary>' + mapUI + '<div class="gs-act"><button class="btn btn-ghost btn-sm" data-act="o-gs-all">Send all paid visits now</button></div></details>' : '') +
    '<div hidden><pre id="gs-code">' + esc(isL ? GS_LEDGER : GS_SCRIPT) + '</pre></div>';
  const danger = '<div class="center pad"><button class="btn btn-ghost btn-sm" data-act="o-csv">' + ic('download', 16) + ' Download all bookings (backup CSV)</button></div>' +
    '<p class="muted">Clears every booking, customer record, coin and pass from the live app. A safety copy stays in the database, but it can’t be restored from here. You’ll be asked twice before anything happens.</p><button class="btn btn-ghost btn-sm danger" data-act="o-wipe">' + ic('x', 14) + ' Clear all data…</button>';
  return '<div class="set-list">' +
    setCard('salon', 'Salon', esc(d.salon.name) + ' · ' + fmtTime(d.salon.open) + '–' + fmtTime(d.salon.close), salon) +
    setCard('coins', 'Coins &amp; membership', '1 coin = ' + inr(d.rewards.coinValue) + ' · pass ' + (d.pass.on ? inr(d.pass.price) : 'off'), coins) +
    setCard('theme', 'Festive theme', themeLabel(d.salon.theme), theme) +
    setCard('team', 'Team page', 'on · /team', teamSet) +
    setCard('leave', 'Holidays &amp; leave', (d.salon.leaveFree != null ? d.salon.leaveFree : 2) + ' free per ' + (d.salon.leavePer === 'year' ? 'year' : 'month'), leaveSetHTML(d)) +
    setCard('staff', 'Stylists', d.staff.map(x => esc(x.name)).join(' · '), staffSet) +
    setCard('supplies', 'Supplies cost', inr(dispBase(d)) + ' per service', dp) +
    setCard('sheet', 'Google Sheet', sh.on ? 'on' : 'off', sheet) +
    setCard('danger', 'Backup &amp; danger zone', 'export or clear data', danger) +
    '</div><div class="center pad"><button class="linkb" data-act="o-logout">Sign out</button></div>';
}
function moreHTML() {
  const seg = '<div class="more-seg" role="tablist">' + [['insights', 'Insights'], ['hr', 'Team'], ['reviews', 'Reviews'], ['stock', 'Stock'], ['settings', 'Settings']].map(x => '<button class="' + (O.more === x[0] ? 'on' : '') + '" data-act="o-more" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  return seg + (O.more === 'settings' ? settingsHTML() : O.more === 'stock' ? stockHTML() : O.more === 'hr' ? hrHTML() : O.more === 'reviews' ? ownerReviewsHTML() : insightsHTML());
}
const GS_LEDGER = __LEDGER_GS__;
const GS_SCRIPT = `function pick_(d) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), name = d && d.tab ? String(d.tab) : '';
  return (name && ss.getSheetByName(name)) || ss.getSheets()[0];
}
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = pick_({ tab: e && e.parameter ? e.parameter.tab : '' });
  var cols = sh.getLastColumn(), rows = Math.max(0, sh.getLastRow() - 1);
  var out = { ok: true, tab: sh.getName(), tabs: ss.getSheets().map(function (x) { return x.getName(); }),
    head: cols ? sh.getRange(1, 1, 1, cols).getDisplayValues()[0] : [], rows: rows,
    sample: rows ? sh.getRange(2, 1, Math.min(rows, 3), cols).getDisplayValues() : [] };
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  var d = JSON.parse(e.postData.contents), sh = pick_(d);
  if (d.head && sh.getLastRow() === 0) { sh.appendRow(d.head); sh.setFrozenRows(1); }
  var key = d.key == null ? -1 : d.key, last = sh.getLastRow();
  var ids = key >= 0 && last > 1 ? sh.getRange(2, key + 1, last - 1, 1).getDisplayValues().map(function (r) { return String(r[0]); }) : [];
  (d.remove || []).forEach(function (id) { var i = ids.indexOf(String(id)); if (i >= 0) { sh.deleteRow(i + 2); ids.splice(i, 1); } });
  (d.rows || []).forEach(function (r) {
    var i = key >= 0 ? ids.indexOf(String(r[key])) : -1;
    if (i >= 0) r.forEach(function (v, c) { if (v !== null) sh.getRange(i + 2, c + 1).setValue(v); });
    else { sh.appendRow(r.map(function (v) { return v === null ? '' : v; })); if (key >= 0) ids.push(String(r[key])); }
  });
  return ContentService.createTextOutput('ok');
}`;
async function oGsRead(url, tab) {
  O.gsMsg = { ok: true, t: 'Reading your sheet…' }; const m = $('#gs-msg'); if (m) m.textContent = 'Reading your sheet…';
  try {
    const r = await api('/api/owner/sheet-read', { pin: O.pin, body: { url, tab } }), d = oDraft();
    if (r.ledger) {
      d.sheet = Object.assign({}, d.sheet, { url, on: true, ledger: true, tab: '', cols: [], map: [] });
      O.gsInfo = { ledger: true, tabs: r.tabs, stylists: r.stylists }; O.gsKind = 'ledger'; O.dirty = true; O.setOpen.sheet = true;
      O.gsMsg = r.ok ? { ok: true, t: 'Read ✓ ' + r.tabs.length + ' tabs. Stylists found: ' + (r.stylists.join(', ') || 'none') + '.' } : { ok: false, t: 'That sheet does not look like your daily ledger (row 1 needs the SANITIZE, GPAY/CC and CASH columns).' };
      renderOwner(); return;
    }
    d.sheet = Object.assign({}, d.sheet, { url, on: true, ledger: false, tab: r.tab, cols: r.head, map: r.map, datefmt: r.datefmt, timefmt: r.timefmt });
    O.gsInfo = { tab: r.tab, tabs: r.tabs, sample: r.sample, rows: r.rows }; O.dirty = true; O.setOpen.sheet = true;
    O.gsMsg = { ok: true, t: 'Read ✓ ' + r.head.filter(Boolean).length + ' columns, ' + r.rows + (r.rows === 1 ? ' row' : ' rows') + '. Check the matches below, then Save.' };
  } catch (e) { O.gsMsg = { ok: false, t: e.message }; }
  renderOwner();
}
function leaveSetHTML(d) {
  const s = d.salon, f = s.festivals || [];
  return '<p class="fine left">The salon is closed to customers every Monday. You can still add a booking yourself on a Monday.</p><div class="two"><label class="fld"><span>Free leave days</span><input inputmode="numeric" data-set="salon.leaveFree" data-num="1" value="' + (s.leaveFree != null ? s.leaveFree : 2) + '"></label><label class="fld"><span>Per</span><select data-set="salon.leavePer"><option value="month"' + (s.leavePer !== 'year' ? ' selected' : '') + '>Month</option><option value="year"' + (s.leavePer === 'year' ? ' selected' : '') + '>Year</option></select></label></div>' +
    '<label class="fld"><span>Saturday / Sunday absence counts as (days)</span><select data-set="salon.weekendDays" data-num="1">' + [1, 2].map(n => '<option value="' + n + '"' + ((s.weekendDays || 1) === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><h4 class="hr-sub">Festival days (absence counts as 2 days)</h4>' +
    f.map((x, i) => '<div class="k-lr"><span>' + esc(longDay(x.date)) + (x.name ? ' · ' + esc(x.name) : '') + '</span><button class="linkb bad" data-act="o-fest-rm" data-arg="' + i + '">Remove</button></div>').join('') +
    '<div class="two"><label class="fld"><span>Date</span><input type="date" id="fest-d"></label><label class="fld"><span>Name</span><input id="fest-n" maxlength="30" placeholder="Independence Day"></label></div><button class="btn btn-ghost btn-sm" data-act="o-fest-add">Add festival day</button>';
}
function setPath(obj, path, val) { const p = path.split('.'); let o = obj; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = val; }

/* ---------- modals ---------- */
function modalHTML() {
  const m = O.modal; if (!m) return '';
  if (m.type === 'import') return importModalHTML();
  if (m.type === 'card') return cardModalHTML();
  if (m.type === 'collect') { const b = O.sample ? O.sdata.map.get(m.id) : O.live.get(m.id); if (!b) return '';
    const cv = (oCfg().rewards || {}).coinValue || 1, w = O.sample ? {} : (O.wal[b.phone] || {}), bal = w.coins || 0, old = w.due || 0;
    return '<div class="modal-bg" data-act="o-close"><div class="modal" role="dialog" aria-label="Collect payment" data-stop="1"><h2>Collect ' + esc(b.name.split(' ')[0]) + '’s payment</h2><p class="muted">Record what the customer paid at the salon. No payment is taken through this app.</p>' + (b.items.some(i => i.from) ? '<div class="alert info">★ This visit includes a <b>starting-price</b> service (' + esc(b.items.filter(i => i.from).map(i => i.name).join(', ')) + '). Enter the final price you actually charged.</div>' : '') +
      (O.sample ? '' : '<div id="m-colour">' + colourRow(b, 'o-colour') + '</div>') +
      '<div class="fld"><span>Friend discount</span><div class="chips">' + [0, 5, 10, 15, 20].map(p => '<button type="button" class="chip-b' + ((m.pct || 0) === p ? ' on' : '') + '" data-act="o-m-pct" data-arg="' + p + '">' + (p ? p + '%' : 'None') + '</button>').join('') + '</div>' + (b.bundle_disc ? '<p class="fine left">Bundle services already have their saving: no discount or coins on them.</p>' : '') + '</div>' +
      (!O.sample && !oCfg().staff.some(s => s.id === (b.staff || b.pref)) ? '<label class="fld"><span>Which stylist did this visit?</span><select id="m-staff"><option value="">Choose…</option>' + oCfg().staff.map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join('') + '</select></label>' : '') +
      '<label class="fld"><span>Final bill (₹)</span><input id="m-amt" inputmode="numeric" value="' + b.total + '"></label>' +
      (bal > 0 ? '<label class="fld"><span>Use coins <em>(has ' + bal + ' · 1 coin = ' + inr(cv) + ' · only if they agree)</em></span><input id="m-coins" inputmode="numeric" value="0"></label>' : '<p class="fine left m-nocoin">' + ic('coin', 14) + (O.sample || (O.wal[b.phone] && O.walOk !== false) ? ' This customer has no coins to use yet.' : ' Checking this customer’s coins…') + '</p>') +
      '<label class="fld"><span>Received now (₹)</span><input id="m-paid" inputmode="numeric" value="' + b.total + '"></label><p class="hint" id="m-due"></p>' +
      '<label class="fld" id="m-note-w" hidden><span>Note for the balance <em>(optional)</em></span><input id="m-note" maxlength="80" placeholder="e.g. will pay on her next visit"></label>' +
      (old > 0 ? '<label class="fld"><span>Old balance <b class="due-t">' + inr(old) + '</b> — received today (₹)</span><div class="inl"><input id="m-old" inputmode="numeric" value="0"><button type="button" class="btn btn-ghost btn-xs" data-act="o-m-old" data-arg="' + old + '">All ' + inr(old) + '</button></div></label>' : '') +
      '<label class="fld"><span>Disposables used (₹)</span><input id="m-disp" inputmode="numeric" value="' + bookingDisp(oCfg(), b.items) + '"></label><p class="hint" id="m-net">' + modalNet(b.total, bookingDisp(oCfg(), b.items)) + '</p><div class="fld"><span>Paid by</span><div class="chips">' + ['cash', 'upi', 'card'].map(x => '<button class="chip-b' + (m.method === x ? ' on' : '') + '" data-act="o-method" data-arg="' + x + '">' + x.toUpperCase() + '</button>').join('') + '</div></div>' +
      (m.err ? '<div class="alert bad" role="alert">' + esc(m.err) + '</div>' : '') +
      '<div class="m-act"><button class="btn btn-ghost" data-act="o-close">Cancel</button><button class="btn btn-primary" data-act="o-done" data-arg="' + esc(b.id) + '">Mark done</button></div></div></div>'; }
  if (m.type === 'add') { const a = O.add, t = nowIST().date, cfg = oCfg(), days = Array.from({ length: 8 }, (_, i) => addDays(t, i));
    const picked = cfg.services.filter(s => a.sel.has(s.id)), mins = picked.reduce((x, s) => x + s.mins, 0), total = picked.reduce((x, s) => x + s.price, 0), slots = addSlots(a.date, mins || 30, a.staff);
    return '<div class="modal-bg" data-act="o-close"><div class="modal wide" role="dialog" aria-label="Add booking" data-stop="1"><h2>Add a booking</h2><p class="muted">For walk-ins and phone calls — it is confirmed straight away.</p>' +
      '<div class="two"><label class="fld"><span>Name</span><input id="a-name" value="' + esc(a.name) + '" maxlength="40"></label><label class="fld"><span>Mobile</span><input id="a-phone" inputmode="numeric" maxlength="10" value="' + esc(a.phone) + '"></label></div>' +
      '<div class="fld"><span>Services <em>' + (picked.length ? picked.length + ' · ' + dur(mins) + ' · ' + inr(total) : '') + '</em></span><label class="svc-q a-q">' + ic('search', 16) + '<input id="a-q" type="search" placeholder="Search services…" value="' + esc(a.q || '') + '" autocomplete="off" aria-label="Search services"></label><div class="pick-list" id="a-list">' + addPickHTML(a, cfg) + '</div></div>' +
      '<div class="two"><label class="fld"><span>Day</span><select id="a-date" data-act="o-a-date">' + days.map(d => '<option value="' + d + '"' + (d === a.date ? ' selected' : '') + '>' + relDay(d) + '</option>').join('') + '</select></label>' +
      '<label class="fld"><span>Time</span><select id="a-time" data-act="o-a-time">' + (slots.length ? slots.map(s => '<option value="' + s + '"' + (s === a.time ? ' selected' : '') + '>' + fmtTime(s) + '</option>').join('') : '<option value="">No free slot</option>') + '</select></label></div>' +
      '<label class="fld"><span>Stylist</span><select id="a-staff" data-act="o-a-staff"><option value="">Any</option>' + cfg.staff.map(s => '<option value="' + esc(s.id) + '"' + (s.id === a.staff ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></label>' +
      (a.err ? '<div class="alert bad">' + esc(a.err) + '</div>' : '') +
      '<div class="m-act"><button class="btn btn-ghost" data-act="o-close">Cancel</button><button class="btn btn-primary" data-act="o-a-save">Add booking</button></div></div></div>'; }
  if (m.type === 'wipe') {
    const one = m.step === 1;
    return '<div class="modal-bg" data-act="o-close"><div class="modal danger-m" role="alertdialog" aria-label="Delete all data" data-stop="1"><div class="dm-ic">' + ic('x', 26) + '</div>' +
      (one ? '<h2>Delete ALL data?</h2><p class="muted">This will remove <b>every booking, customer record, coin balance and pass</b> from the live app. Your customers will start from zero.</p><p class="muted">Only do this to reset after testing — never on a working salon day.</p>' +
        '<div class="m-act stack"><button class="btn btn-primary btn-block" data-act="o-close">No, keep my data</button><button class="btn btn-ghost btn-block danger" data-act="o-wipe2">Yes, I want to delete everything</button></div>' :
        '<h2>Final confirmation</h2><p class="muted">This cannot be undone from the app. To continue, type <b>DELETE</b> and enter your owner PIN.</p>' +
        '<label class="fld"><span>Type DELETE</span><input id="wipe-t" autocomplete="off" autocapitalize="characters" placeholder="DELETE"></label><label class="fld"><span>Owner PIN</span><input id="wipe-p" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="• • • •"></label>' +
        '<div class="m-act stack"><button class="btn btn-primary btn-block" data-act="o-close">Cancel — keep my data</button><button class="btn btn-ghost btn-block danger" id="wipe-go" data-act="o-wipe-go" disabled>Delete everything</button></div>') + '</div></div>';
  }
  return '';
}
function addPickHTML(a, cfg) {
  const q = (a.q || '').trim().toLowerCase(), list = cfg.services.filter(s => s.on && (a.sel.has(s.id) || !q || s.name.toLowerCase().includes(q) || (CATS[s.cat] || '').toLowerCase().includes(q)));
  return list.length ? list.map(s => '<label class="pk' + (a.sel.has(s.id) ? ' on' : '') + '"><input type="checkbox" data-act="o-a-svc" data-arg="' + esc(s.id) + '"' + (a.sel.has(s.id) ? ' checked' : '') + '><span>' + esc(s.name) + '</span><small>' + inr(s.price) + '</small></label>').join('') : '<p class="muted pad">Nothing matches “' + esc(a.q) + '”.</p>';
}
function addSlots(date, mins, staff) {
  const cfg = oCfg(), now = nowIST(), out = [], busy = oAll().filter(b => b.date === date && ['new', 'confirmed'].includes(b.status));
  for (let t = cfg.salon.open; t + mins <= cfg.salon.close; t += cfg.salon.step || 30) {
    if (date === now.date && t < now.min - 30) continue;
    const over = busy.filter(b => b.start < t + mins && b.start + b.dur > t);
    if (over.length < cfg.staff.length && !(staff && over.some(b => (b.staff || b.pref) === staff))) out.push(t);
  }
  return out;
}
function modalNet(amt, disp) { return 'Supplies for this visit are taken off — stylist revenue counted: <b>' + inr(Math.max(0, amt - Math.min(amt, disp))) + '</b>'; }
const mBundle = b => { let bp = bundlePart(oCfg(), b.items, b.bundle_disc); if (b.pass_disc) bp = Math.round(bp * (100 - ((oCfg().pass || {}).pct || 0)) / 100); return bp; };
/* friend discount: only on the part that was not sold as a bundle (and never on a membership pass) */
function mDiscounted(b, pct) { const pass = b.pass_buy ? ((oCfg().pass || {}).price || 0) : 0; return b.total - Math.round(Math.max(0, b.total - mBundle(b) - pass) * pct / 100); }
function mCalc(src) {
  const m = O.modal; if (!m || m.type !== 'collect') return; const b = O.sample ? O.sdata.map.get(m.id) : O.live.get(m.id); if (!b) return;
  const cv = (oCfg().rewards || {}).coinValue || 1, bal = (O.sample ? {} : (O.wal[b.phone] || {})).coins || 0, g = id => +(($('#' + id) || {}).value) || 0;
  const amt = g('m-amt'), ce = $('#m-coins'), bp = Math.min(amt, mBundle(b)); let coins = ce ? Math.max(0, Math.min(g('m-coins'), bal, Math.floor((amt - bp) / cv))) : 0; if (ce && +ce.value !== coins && ce.value !== '') ce.value = coins;
  const pe = $('#m-paid'); if (src === 'paid') m.touched = true; else if (!m.touched && pe) pe.value = Math.max(0, amt - coins * cv);
  const paid = g('m-paid'), due = Math.max(0, amt - coins * cv - paid), h = $('#m-due');
  if (h) { h.className = 'hint' + (due ? ' due-t' : ''); h.innerHTML = due ? '<b>Balance ' + inr(due) + '</b> — saved as “pay next visit” and shown to the customer.' : coins ? 'Coins cover ' + inr(coins * cv) + ' of the bill.' : (paid > amt ? 'Received more than the bill.' : 'Paid in full.'); }
  const nw = $('#m-note-w'); if (nw) nw.hidden = !due;
}
function oRefreshModal() { const host = $('#modal-host'); if (host) { host.innerHTML = modalHTML(); if (O.modal && O.modal.type === 'card') cardDraw(); } else renderOwner(); }

/* ---------- actions ---------- */
/* Keeps the Google Sheet equal to the app: re-sends anything the sheet has not received yet (also retries after a failure). */
let oSyncing = false, oSyncT = 0;
async function oSheetSync(loud) {
  if (O.sample || !O.pin || oSyncing) return; oSyncing = true;
  try {
    for (let i = 0; i < 12; i++) {
      const r = await api('/api/owner/sheet-resync', { pin: O.pin, body: {} });
      if (r.skipped || r.busy) break;
      if (r.error) { O.sheetErr = r.error; if (loud && r.fresh) toast('Saved here, but the Google Sheet said: ' + r.error, 'bad', 7000); if (isOwn() && !O.modal) { const u = $('#undo-slot'); if (u) u.innerHTML = undoSlot(); } break; }
      if (r.sent && O.sheetErr) { O.sheetErr = null; if (isOwn() && !O.modal) { const u = $('#undo-slot'); if (u) u.innerHTML = undoSlot(); } }
      if (!r.pending) break;
    }
  } catch (e) { /* offline: tried again in a minute */ }
  oSyncing = false;
}
setInterval(() => { if (isOwn() && O.authed && !document.hidden && Date.now() - oSyncT > 60000) { oSyncT = Date.now(); oSheetSync(false); } }, 15000);
async function oStatus(id, status, extra) {
  if (O.sample) { const b = O.sdata.map.get(id); if (!b) return null; Object.assign(b, { status, updated: Date.now() }, extra || {}); if (status === 'done' && b.collected == null) b.collected = b.total; if (status === 'done' && b.disp == null) b.disp = bookingDisp(O.sdata.cfg, b.items); if (status === 'confirmed' && !b.staff) b.staff = (extra && extra.staff) || b.pref || null; return b; }
  /* Optimistic: the screen changes at once, the server catches up (and the Google Sheet is written in a separate background call). */
  const prev = O.live.get(id), wasDone = !!prev && prev.status === 'done';
  if (prev) { const p = Object.assign({}, prev, { status }, extra && extra.collected != null ? { collected: extra.collected, disp: extra.disp, method: extra.method } : {}, extra && extra.staff ? { staff: extra.staff } : {}); O.live.set(id, p); if (typeof oUpdatePending === 'function') oUpdatePending(); renderOwner(); }
  try {
    const d = await api('/api/owner/status', { pin: O.pin, body: Object.assign({ id, status, deferSheet: true }, extra || {}) });
    O.live.set(d.booking.id, d.booking); if (d.booking.updated > O.since) O.since = d.booking.updated;
    if (O.sheetWait && status === 'done' && !O.sheetWait.includes(id)) O.sheetWait.push(id);
    setTimeout(() => oSheetSync(true), 6000);
    return d.booking;
  } catch (e) { if (prev) { O.live.set(id, prev); renderOwner(); } throw e; }
}
/* Private per-stylist links: each stylist opens only their own customers; the long random code in the link is checked on the server. */
function stLinksHTML() {
  const L = O.links;
  if (!L) return '<button class="btn btn-ghost btn-sm" data-act="o-links">' + ic('lock', 14) + ' Stylist private links</button>';
  return '<div class="st-links"><h4>Private links</h4>' + L.map(x => '<div class="st-link"><b>' + esc(x.name) + '</b><div><button class="btn btn-ghost btn-sm" data-act="o-link-copy" data-arg="' + esc(x.id) + '">Copy link</button><button class="btn btn-ghost btn-sm" data-act="o-link-new" data-arg="' + esc(x.id) + '">New link</button></div></div>').join('') + '<p class="fine left">Send each stylist their own link. It shows only that stylist’s customers (today and upcoming). “New link” instantly stops the old one. New stylists get a link after you Save, then tap here again.</p></div>';
}
async function ownerAct(a, arg, el) {
  if (a.startsWith('h-') && await hrAct(a, arg)) return true;
  if (a.startsWith('k-') && await stockAct(a, arg)) return true;
  if (a.startsWith('o-') && (await menuAct(a, arg) || await cardAct(a, arg))) return true;
  if (a === 'o-login') { oLogin(); return true; }
  if (a === 'o-sample-login' || a === 'o-sample-on') { startSample(); return true; }
  if (a === 'o-sample-off') { O.sample = false; O.sdata = null; O.draft = null; if (!O.authed) renderLogin(); else { oPoll(); renderOwner(); } return true; }
  if (a === 'o-tab') { O.tab = arg; history.replaceState(null, '', '#/owner/' + arg); renderOwner(); window.scrollTo(0, 0); return true; }
  if (a === 'o-day') { O.calDate = arg; renderOwner(); return true; }
  if (a === 'o-more') { O.more = arg; if (arg === 'stock') stockLoad(); if (arg === 'hr') hrLoad(); if (arg === 'reviews') ownerReviews(); renderOwner(); window.scrollTo(0, 0); return true; }
  if (a === 'o-undo') {
    try {
      const r = await api('/api/owner/undo', { pin: O.pin, body: { id: arg } });
      if (r.booking) { O.live.set(r.booking.id, r.booking); if (r.booking.updated > O.since) O.since = r.booking.updated; }
      if (r.removed) O.live.delete(r.removed);
      O.draft = null; O.dirty = false; toast('Undone — ' + r.label, 'good', 4000); oWallets(true); oUndo(true); oPoll();
    } catch (e) { toast(e.message, 'bad', 5000); oUndo(true); }
    renderOwner(); return true;
  }
  if (a === 'o-open-req') { O.tab = 'today'; O.calDate = nowIST().date; renderOwner(); const c = $('#rq-' + arg); if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); } return true; }
  if (a === 'o-notify') { oUnlockAudio(); try { Notification.requestPermission().then(() => renderOwner()); } catch (e) { /* ignore */ } return true; }
  if (a === 'o-confirm') {
    const sel = $('select[data-arg="' + arg + '"]'), staff = sel ? sel.value : undefined;
    try { const b = await oStatus(arg, 'confirmed', { staff }); toast('Confirmed — tell ' + b.name.split(' ')[0] + ' on WhatsApp', 'good', 8000, { act: 'o-wa', arg: b.id, label: 'WhatsApp' }); delete O.pick[arg]; oUpdatePending(); renderOwner(); }
    catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-wa-thanks') { const b = O.sample ? O.sdata.map.get(arg) : O.live.get(arg); if (b) window.open(waLink(b.phone, thanksFor(b)), '_blank', 'noopener'); return true; }
  if (a === 'o-wa') { const b = O.sample ? O.sdata.map.get(arg) : O.live.get(arg); if (b) window.open(waLink(b.phone, waConfirmText(b, oCfg().salon.name, oStaff(b.staff))), '_blank', 'noopener'); return true; }
  if (a === 'o-decline') {
    try { const b = await oStatus(arg, 'declined'); toast('Declined — let ' + b.name.split(' ')[0] + ' know?', 'info', 8000, { act: 'o-wa-no', arg: b.id, label: 'WhatsApp' }); oUpdatePending(); renderOwner(); } catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-wa-no') { const b = O.sample ? O.sdata.map.get(arg) : O.live.get(arg); if (b) window.open(waLink(b.phone, waDeclineText(b, oCfg().salon.name)), '_blank', 'noopener'); return true; }
  if (a === 'o-collect') { O.modal = { type: 'collect', id: arg, method: 'cash', touched: false }; renderOwner(); mCalc(); oWallets(true).then(() => { if (O.modal && O.modal.type === 'collect' && O.modal.id === arg && !O.modal.touched && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('.modal'))) { oRefreshModal(); mCalc(); } }); return true; }
  if (a === 'o-method') { O.modal.method = arg; $$('.modal [data-act="o-method"]').forEach(x => x.classList.toggle('on', x.getAttribute('data-arg') === arg)); return true; }
  if (a === 'o-colour') { const b = O.live.get(arg); if (b) colourOpen(b, true); return true; }
  if (a === 'o-m-pct') { const b = O.sample ? O.sdata.map.get(O.modal.id) : O.live.get(O.modal.id), e = $('#m-amt'); if (b && e) { O.modal.pct = +arg; e.value = mDiscounted(b, +arg); $$('.modal [data-act="o-m-pct"]').forEach(x => x.classList.toggle('on', x.getAttribute('data-arg') === arg)); const n = $('#m-net'); if (n) n.innerHTML = modalNet(+e.value, +($('#m-disp') || {}).value || 0); mCalc(''); } return true; }
  if (a === 'o-m-old') { const e = $('#m-old'); if (e) e.value = arg; return true; }
  if (a === 'o-sheet-again') {
    const w = (O.sheetWait || []).includes(arg);
    if (!w && !window.confirm('This payment is already in the Google Sheet. Write it again? Use this only if someone changed or deleted the row.')) return true;
    try { await api('/api/owner/sheet-again', { pin: O.pin, body: { id: arg } }); if (O.sheetWait && !w) O.sheetWait.push(arg); O.sheetErr = null; oSheetMarks(); await oSheetSync(true); await oPoll(); } catch (e) { toast(e.message, 'bad'); }
    return true;
  }
  if (a === 'o-done') {
    const g = id => Math.round(+(($('#' + id) || {}).value) || 0), amt = g('m-amt'), dsp = Math.min(amt, g('m-disp')), bk = O.sample ? O.sdata.map.get(arg) : O.live.get(arg);
    const cv = (oCfg().rewards || {}).coinValue || 1, coins = g('m-coins'), paid = ($('#m-paid') || {}).value === '' ? 0 : g('m-paid'), old = g('m-old'), due = Math.max(0, amt - coins * cv - paid), note = (($('#m-note') || {}).value || '').trim();
    const sSel = $('#m-staff'), who = sSel ? sSel.value : ''; if (sSel && !who) { toast('Choose which stylist did this visit.', 'bad'); sSel.focus(); return true; }
    const mth = O.modal.method, pct = O.modal.pct || 0, typed = ['m-staff', 'm-amt', 'm-coins', 'm-paid', 'm-note', 'm-old', 'm-disp'].map(id => [id, ($('#' + id) || {}).value]); O.modal = null;
    try {
      await oStatus(arg, 'done', O.sample ? { collected: amt, disp: dsp, method: mth, paid, due, coinpay: 0 } : Object.assign({ collected: amt, disp: dsp, method: mth, paid, coins, note, pct }, who ? { staff: who } : {}));
      const oldDue = (O.wal[bk && bk.phone] || {}).due || 0;
      if (!O.sample && old > 0 && oldDue > 0) await api('/api/owner/dues', { pin: O.pin, body: { phone: bk.phone, delta: -Math.min(old, oldDue), note: 'Paid at visit' } })
        .catch(e => toast('Visit saved, but the old balance was not recorded: ' + e.message + ' Add it under Customers.', 'bad', 9000));   // never reported as "not saved"
      O.modal = null; oWallets(true);
      const tabNote = O.sheetPending != null && bk && bk.date !== nowIST().date ? ' · sheet tab ' + dNum(bk.date) + '/' + (+bk.date.slice(5, 7)) : '';
      toast((due ? 'Done — ' + inr(paid) + ' received · ' + inr(due) + ' balance tracked' : 'Done — ' + inr(amt) + ' recorded') + tabNote, 'good', 7000, { act: 'o-wa-thanks', arg: arg, label: 'Thank on WhatsApp' }); renderOwner();
    } catch (e) {   // the window comes back exactly as it was filled in
      O.modal = { type: 'collect', id: arg, method: mth, pct, touched: true, err: 'NOT saved: ' + e.message + ' — tap Mark done again.' }; renderOwner();
      typed.forEach(([id, v]) => { const el = $('#' + id); if (el && v != null) el.value = v; }); mCalc(); toast('Payment NOT saved', 'bad', 6000);
    }
    return true;
  }
  if (a === 'o-noshow') { try { await oStatus(arg, 'noshow'); toast('Marked as no-show', 'info'); renderOwner(); } catch (e) { toast(e.message, 'bad'); } return true; }
  if (a === 'o-close') { O.modal = null; renderOwner(); return true; }
  if (a === 'o-add') { const t = nowIST().date; O.add = { name: '', phone: '', sel: new Set(), date: O.calDate && O.calDate >= t ? O.calDate : t, time: null, staff: '', err: '' }; O.modal = { type: 'add' }; renderOwner(); return true; }
  if (a === 'o-a-save') {
    const x = O.add; x.name = ($('#a-name') || {}).value || x.name; x.phone = ($('#a-phone') || {}).value || x.phone;
    if (O.sample) { toast('Sample view — switch to live to add real bookings.', 'info'); return true; }
    if (x.date < nowIST().date) { x.date = nowIST().date; x.time = null; x.err = 'A new day has started. Pick the time again for today.'; renderOwner(); return true; }
    try { const d = await api('/api/owner/book', { pin: O.pin, body: { name: x.name, phone: x.phone, items: Array.from(x.sel), date: x.date, start: x.time, staff: x.staff || undefined } }); O.live.set(d.booking.id, d.booking); if (d.booking.updated > O.since) O.since = d.booking.updated; O.modal = null; O.calDate = d.booking.date; toast('Booking added', 'good'); renderOwner(); }
    catch (e) { x.err = e.message; oRefreshModal(); }
    return true;
  }
  if (a === 'o-cx-open') { O.cx.open = O.cx.open === arg ? '' : arg; O.cx.tab = 'visits'; O.cx.cn = O.cx.cnote = O.cx.bn = O.cx.bnote = ''; O.led = null; renderOwner(); return true; }
  if (a === 'o-cx-tab') { O.cx.tab = arg; if (arg !== 'visits' && O.cx.open) { if (!O.led || O.led.phone !== O.cx.open) oLedger(O.cx.open); } renderOwner(); return true; }
  if (a === 'o-coin') {
    const p = arg.split('|'), sign = +p[1], c = oCustomers().find(x => x.phone === p[0]); if (!c) return true; if (O.sample) { toast('Not available in the sample view.', 'info'); return true; }
    const n = Math.round(+O.cx.cn) || 0; if (n < 1) { toast('Type how many coins first.', 'bad'); return true; }
    if (sign < 0 && !window.confirm('Use ' + n + ' coins from ' + c.name + '’s wallet?\n\nOnly do this if ' + c.name.split(' ')[0] + ' agreed.')) return true;
    try { const r = await api('/api/owner/coins', { pin: O.pin, body: { phone: c.phone, delta: sign * n, note: O.cx.cnote } }); O.cx.cn = O.cx.cnote = ''; toast((sign > 0 ? n + ' coins added' : n + ' coins used') + ' — balance ' + r.coins, 'good'); await oWallets(true); await oLedger(c.phone); renderOwner(); } catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-due') {
    const p = arg.split('|'), kind = p[1], c = oCustomers().find(x => x.phone === p[0]); if (!c) return true; if (O.sample) { toast('Not available in the sample view.', 'info'); return true; }
    let n = Math.round(+O.cx.bn) || 0; if (!n && kind !== 'add') n = c.due; if (n < 1) { toast('Type the amount first.', 'bad'); return true; }
    if (kind === 'waive' && !window.confirm('Waive ' + inr(n) + ' for ' + c.name + '? They will no longer owe this.')) return true;
    const note = O.cx.bnote.trim() || (kind === 'waive' ? 'Waived' : kind === 'paid' ? 'Paid' : '');
    try { const r = await api('/api/owner/dues', { pin: O.pin, body: { phone: c.phone, delta: kind === 'add' ? n : -n, note } }); O.cx.bn = O.cx.bnote = ''; toast(kind === 'add' ? inr(n) + ' added — ' + inr(r.due) + ' due' : kind === 'waive' ? 'Waived ' + inr(n) : 'Received ' + inr(n) + (r.due ? ' — ' + inr(r.due) + ' still due' : ' — all settled'), 'good'); await oWallets(true); await oLedger(c.phone); renderOwner(); } catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-cx-seg') { O.cx.seg = arg; O.cx.open = ''; renderOwner(); return true; }
  if (a === 'o-csv') { oCsv(); return true; }
  if (a === 'o-csv-cust') { oCustomersCsv(); return true; }
  if (a === 'o-logout') { O.authed = false; O.pin = ''; lsDel('lr.pin'); clearInterval(pollT); O.live = new Map(); O.draft = null; renderLogin(); return true; }
  /* settings */
  if (a === 'o-links' || a === 'o-link-new') { try { const r = await api('/api/owner/stylist-links', a === 'o-link-new' ? { pin: O.pin, body: { id: arg } } : { pin: O.pin }); O.links = r.links; renderOwner(); if (a === 'o-link-new') toast('New link made — the old one stopped working.', 'good'); } catch (er) { toast(er.message, 'bad'); } return true; }
  if (a === 'o-link-copy') { const x = (O.links || []).find(l => l.id === arg); if (x) { const u = location.origin + '/s/' + x.token; try { await navigator.clipboard.writeText(u); toast('Link for ' + x.name + ' copied', 'good'); } catch (e) { prompt('Copy this link', u); } } return true; }
  if (a === 'o-add-staff') { const id = 's' + Date.now().toString(36); oDraft().staff.push({ id, name: 'New stylist', target: 100000, commission: 0 }); O.dirty = true; O.setOpen.staff = true; renderOwner(); toast('Name them, then tap Save.', 'info', 3500); return true; }
  if (a === 'o-t-rm') { const d = oDraft(), i = d.staff.findIndex(x => x.id === arg); if (i < 0) return true; if (d.staff.length < 2) { toast('Keep at least one stylist.', 'info'); return true; } if (!window.confirm('Remove ' + d.staff[i].name + '? Their upcoming bookings become “not assigned” so you can hand them to someone else. Past records stay.')) return true; d.staff.splice(i, 1); O.dirty = true; O.team.sel = ''; renderOwner(); return true; }
  if (a === 'o-fest-add' || a === 'o-fest-rm') { const d = oDraft(), f = (d.salon.festivals || []).slice(); if (a === 'o-fest-rm') f.splice(+arg, 1); else { const day = ($('#fest-d') || {}).value; if (!day) { toast('Pick the date.', 'bad'); return true; } f.push({ date: day, days: 2, name: (($('#fest-n') || {}).value || '').trim() }); f.sort((x, y) => x.date < y.date ? -1 : 1); } d.salon.festivals = f; O.dirty = true; O.setOpen.leave = true; renderOwner(); toast('Tap Save to keep this.', 'info'); return true; }
  if (a === 'o-dp-apply') { const d = oDraft(), amt = Math.round(+d.salon.disp); if (!(amt >= 0 && amt <= 5000)) { toast('Enter an amount in rupees between 0 and 5000.', 'bad'); return true; } d.services.forEach(s => { s.disp = amt; }); O.dirty = true; O.dpOpen = true; renderOwner(); toast('Every service now uses ' + inr(amt) + ' of supplies — tap Save to keep it.', 'good', 4200); return true; }
  if (a === 'o-team-copy') { try { await navigator.clipboard.writeText(location.origin + '/team'); toast('Team link copied', 'good'); } catch (e) { const c = $('#team-url'); if (c) { c.select(); } toast('Select and copy the link', 'info'); } return true; }
  if (a === 'o-gs-kind') { O.gsKind = arg; O.gsMsg = null; renderOwner(); return true; }
  if (a === 'o-gs-copy') { try { await navigator.clipboard.writeText(arg === 'ledger' ? GS_LEDGER : GS_SCRIPT); toast('Script copied', 'good'); } catch (e) { const c = $('#gs-code'); if (c) { const r = document.createRange(); r.selectNodeContents(c); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } toast('Select & copy the script below', ''); } return true; }
  if (a === 'o-gs-connect') { const u = String(oDraft().sheet.url || '').trim(); if (!u) { O.gsMsg = { ok: false, t: 'Paste your link first (step 3).' }; renderOwner(); return true; } await oGsRead(u, ''); if (O.gsMsg && O.gsMsg.ok) { await ownerAct('o-save'); O.gsMsg = { ok: true, t: 'Connected ✓ Now tap “Send a test row”.' }; renderOwner(); } return true; }
  if (a === 'o-gs-off') { const d = oDraft(); d.sheet.on = false; await ownerAct('o-save'); O.gsMsg = { ok: true, t: 'Disconnected.' }; renderOwner(); return true; }
  if (a === 'o-gs-read') { const u = String(oDraft().sheet.url || '').trim(); if (!u) { O.gsMsg = { ok: false, t: 'Paste your Web app link first.' }; renderOwner(); return true; } await oGsRead(u, ''); return true; }
  if (a === 'o-gs-test' || a === 'o-gs-all') {
    if (O.dirty) { O.gsMsg = { ok: false, t: 'Tap Save first, then test.' }; renderOwner(); return true; }
    O.gsMsg = { ok: true, t: 'Sending…' }; const m = $('#gs-msg'); if (m) m.textContent = 'Sending…';
    try { const r = await api('/api/owner/sheet', { pin: O.pin, body: { mode: a === 'o-gs-all' ? 'all' : 'test' } }); O.gsMsg = r.ok ? { ok: true, t: r.info ? 'Done ✓ ' + r.info.replace(/^ok\s*/i, '') : 'Done ✓ ' + r.n + (r.n === 1 ? ' row' : ' rows') + ' sent — check your sheet.' } : { ok: false, t: r.error || 'The sheet did not accept it.' }; } catch (e) { O.gsMsg = { ok: false, t: e.message }; }
    renderOwner(); return true;
  }
  if (a === 'o-add-bundle') { const d = oDraft(), on = d.services.filter(x => x.on).slice(0, 2).map(x => x.id); d.bundles.push({ id: 'b' + Date.now().toString(36), name: 'New bundle', items: on, price: 0, on: true }); O.dirty = true; renderOwner(); return true; }
  if (a === 'o-rm-bundle') { oDraft().bundles.splice(+arg, 1); O.dirty = true; renderOwner(); return true; }
  if (a === 'o-b-item') { const p = arg.split('|'), b = oDraft().bundles[+p[0]]; if (b) { const k = b.items.indexOf(p[1]); k >= 0 ? b.items.splice(k, 1) : b.items.push(p[1]); O.dirty = true; const open = $$('.b-pick').map(x => x.open); renderOwner(); $$('.b-pick').forEach((x, i) => { x.open = !!open[i]; }); } return true; }
  if (a === 'o-wipe') { if (O.sample) { toast('This is sample data — nothing to clear.', 'info'); return true; } O.modal = { type: 'wipe', step: 1 }; renderOwner(); return true; }
  if (a === 'o-wipe2') { O.modal = { type: 'wipe', step: 2 }; renderOwner(); const t = $('#wipe-t'); if (t) t.focus({ preventScroll: true }); return true; }
  if (a === 'o-wipe-go') {
    const ok = (($('#wipe-t') || {}).value || '').trim() === 'DELETE' && (($('#wipe-p') || {}).value || '') === O.pin; if (!ok) { toast('Type DELETE and your owner PIN to continue.', 'bad'); return true; }
    try { await api('/api/owner/reset', { pin: O.pin, body: { confirm: 'DELETE' } }); O.live = new Map(); O.seen = new Set(); O.since = 0; oUpdatePending(); O.modal = null; toast('All data cleared.', 'good'); } catch (e) { toast(e.message, 'bad', 5000); }
    renderOwner(); return true;
  }
  if (a === 'o-cx-pin') {
    const c = oCustomers().find(x => x.phone === arg); if (!c) return true; if (O.sample) { toast('Not available in the sample view.', 'info'); return true; }
    const pin = String(window.prompt('Set a new 4-digit wallet PIN for ' + c.name + ' (' + c.phone + ').\nTell them the PIN in person — they can use it to open their wallet.') || '').trim();
    if (!pin) return true; if (!/^\d{4}$/.test(pin)) { toast('The PIN must be exactly 4 digits.', 'bad'); return true; }
    try { await api('/api/owner/pin-reset', { pin: O.pin, body: { phone: c.phone, pin } }); toast('Wallet PIN reset for ' + c.name + '.', 'good'); } catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-discard') { O.draft = null; O.dirty = false; renderOwner(); return true; }
  if (a === 'o-save') {
    if (O.saving) return true; const d = oDraft(); O.saving = true; renderOwner();
    try { const r = await api('/api/owner/config', { pin: O.pin, body: { salon: d.salon, staff: d.staff, services: d.services, cats: d.cats, rewards: d.rewards, pass: d.pass, bundles: d.bundles, sheet: d.sheet } }); O.cfg = r.config; O.cfgv = r.config.v; if (/^\d{4}$/.test(d.salon.pin)) { O.pin = d.salon.pin; lsSet('lr.pin', O.pin); } O.draft = null; O.dirty = false; O.saving = false; toast('Saved — customers see the changes now.', 'good'); }
    catch (e) { O.saving = false; toast(e.message, 'bad', 5000); }
    renderOwner(); return true;
  }
  return false;
}
function ownerClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return false;
  const a = el.getAttribute('data-act'); if (!a.startsWith('o-') && !a.startsWith('k-') && !a.startsWith('h-')) return false;
  if (el.classList.contains('modal-bg') && e.target.closest('[data-stop]')) return true;     // click inside the dialog
  if (['o-pick', 'o-a-svc', 'o-a-date', 'o-a-time', 'o-a-staff', 'o-cx-sort', 'o-gs-tab'].includes(a)) return false;   // handled on change
  ownerAct(a, el.getAttribute('data-arg'), el); return true;
}
function ownerChange(e) {
  if (stockChange(e)) return;
  if (menuChange(e)) return;
  if (e.target && (e.target.id === 'cc-before' || e.target.id === 'cc-after')) { cardChange(e); return; }
  const t = e.target, a = t.getAttribute && t.getAttribute('data-act');
  if (a === 'o-pick') { O.pick[t.getAttribute('data-arg')] = t.value; return; }
  if (a === 'o-cx-sort') { O.cx.sort = t.value; renderOwner(); return; }
  if (a === 'o-gs-tab') { oGsRead(String(oDraft().sheet.url || '').trim(), t.value); return; }
  if (a === 'o-a-svc') { const id = t.getAttribute('data-arg'); t.checked ? O.add.sel.add(id) : O.add.sel.delete(id); O.add.time = null; oRefreshModal(); return; }
  if (a === 'o-a-date') { O.add.date = t.value; O.add.time = null; oRefreshModal(); return; }
  if (a === 'o-a-time') { O.add.time = +t.value; return; }
  if (a === 'o-a-staff') { O.add.staff = t.value; O.add.time = null; oRefreshModal(); return; }
  if (t.hasAttribute && t.hasAttribute('data-set')) {
    const v = t.hasAttribute('data-bool') ? t.checked : t.hasAttribute('data-num') ? (t.value === '' ? 0 : +t.value) : t.value;
    setPath(oDraft(), t.getAttribute('data-set'), v); O.dirty = true; const sb = $('#savebar'); if (sb) sb.classList.add('show');
    if (t.hasAttribute('data-bool')) { if (t.closest('.star')) t.closest('.star').classList.toggle('on', !!v); else { const row = t.closest('.srow,.mrow'); if (row) { row.classList.toggle('off', !v); const sp = t.parentNode.querySelector('span'); if (sp) sp.textContent = v ? 'On' : 'Off'; } } }
    const mp = /^sheet\.map\.(\d+)$/.exec(t.getAttribute('data-set') || '');
    if (mp && v) { const mm = oDraft().sheet.map; mm.forEach((f, i) => { if (i !== +mp[1] && f === v) mm[i] = ''; }); document.querySelectorAll('select[data-set^="sheet.map."]').forEach(el => { el.value = mm[+el.getAttribute('data-set').split('.')[2]] || ''; }); }
    if (t.getAttribute('data-set') === 'salon.open' || t.getAttribute('data-set') === 'salon.close') renderOwner();
    if (t.getAttribute('data-set') === 'salon.theme') { applySeason(); const sm = $('.set-d[data-k="theme"] summary small'); if (sm) sm.textContent = t.options[t.selectedIndex].text; }
  }
}
function ownerInput(e) {
  if (menuInput(e)) return;
  if (cardInput(e)) return;
  const t = e.target;
  if (t.hasAttribute && t.hasAttribute('data-set') && t.tagName === 'INPUT' && t.type !== 'checkbox') {
    if (t.hasAttribute('data-num')) t.value = t.value.replace(/\D/g, '');
    if (t.getAttribute('data-set') === 'salon.pin') t.value = t.value.replace(/\D/g, '').slice(0, 4);
    const v = t.hasAttribute('data-num') ? (t.value === '' ? 0 : +t.value) : t.value; setPath(oDraft(), t.getAttribute('data-set'), v); O.dirty = true; const sb = $('#savebar'); if (sb) sb.classList.add('show');
  }
  if (t.id === 'm-amt' || t.id === 'm-disp' || t.id === 'm-coins' || t.id === 'm-paid' || t.id === 'm-old') { t.value = t.value.replace(/\D/g, ''); const n = $('#m-net'); if (n) n.innerHTML = modalNet(+($('#m-amt') || {}).value || 0, +($('#m-disp') || {}).value || 0); if (t.id !== 'm-disp' && t.id !== 'm-old') mCalc(t.id === 'm-paid' ? 'paid' : ''); }
  if (t.id === 'cd-n' || t.id === 'bd-n') { t.value = t.value.replace(/\D/g, ''); (t.id === 'cd-n' ? O.cx.cn = t.value : O.cx.bn = t.value); return; }
  if (t.id === 'cd-note') { O.cx.cnote = t.value; return; } if (t.id === 'bd-note') { O.cx.bnote = t.value; return; }
  if (t.id === 'wipe-t' || t.id === 'wipe-p') { if (t.id === 'wipe-p') t.value = t.value.replace(/\D/g, '').slice(0, 4); const go = $('#wipe-go'); if (go) go.disabled = !((($('#wipe-t') || {}).value || '').trim() === 'DELETE' && (($('#wipe-p') || {}).value || '') === O.pin); return; }
  if (t.id === 'cx-q') { O.cx.q = t.value; const l = $('#cx-list'); if (l) l.innerHTML = cxListHTML(); return; }
  if (t.id === 'pin') t.value = t.value.replace(/\D/g, '').slice(0, 4);
  if (t.id === 'a-q' && O.add) { O.add.q = t.value; const l = $('#a-list'); if (l) l.innerHTML = addPickHTML(O.add, oCfg()); return; }
  if (t.id === 'a-name' && O.add) O.add.name = t.value; if (t.id === 'a-phone' && O.add) { t.value = t.value.replace(/\D/g, '').slice(0, 10); O.add.phone = t.value; }
}
/* ---------- Customers tab ---------- */
const CX_SEG = [['all', 'All'], ['due', 'Owes'], ['Regular', 'Regulars'], ['Returning', 'Returning'], ['New', 'New'], ['Lapsed', 'Lapsed']];
const CX_SORT = [['recent', 'Recent'], ['spent', 'Top spenders'], ['visits', 'Most visits'], ['name', 'A–Z']];
const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
function cxFiltered(all) {
  const q = (O.cx.q || '').trim().toLowerCase(), qd = q.replace(/\D/g, '');
  let l = all.filter(c => (O.cx.seg === 'all' || (O.cx.seg === 'due' ? c.due > 0 : c.seg === O.cx.seg)) && (!q || c.name.toLowerCase().includes(q) || (qd && c.phone.includes(qd))));
  const by = { recent: (a, b) => (b.last || '0') < (a.last || '0') ? -1 : (b.last || '0') > (a.last || '0') ? 1 : (b.first < a.first ? -1 : 1), spent: (a, b) => b.spent - a.spent, visits: (a, b) => b.visits - a.visits || b.spent - a.spent, name: (a, b) => a.name.localeCompare(b.name) };
  return l.sort(by[O.cx.sort] || by.recent);
}
function cxMiss(c) { const s = oCfg().salon.name, f = c.name.split(' ')[0]; return 'Hi ' + f + ', it’s ' + s + ' ❤️ it’s been a little while' + (c.since ? ' (' + c.since + ' days!)' : '') + ' and we’d love to see you again.' + (c.favSvc[0] ? ' Your usual ' + c.favSvc[0] + ' is waiting for you.' : '') + (c.coins ? '\n\n🎁 You still have ' + c.coins + ' coins in your wallet — worth ₹' + c.coins * ((oCfg().rewards || {}).coinValue || 1) + ' off.' : '') + '\n\nPick a slot in 30 seconds: ' + location.origin + '\n\n— Team ' + s; }
function cxRow(c) {
  const open = O.cx.open === c.phone, pill = '<span class="seg seg-' + c.seg.replace(/\W/g, '').toLowerCase() + '">' + c.seg + '</span>';
  return '<article class="cx' + (open ? ' open' : '') + '"><button class="cx-h" data-act="o-cx-open" data-arg="' + esc(c.phone) + '" aria-expanded="' + open + '"><span class="mono sm">' + esc(initials(c.name)) + '</span>' +
    '<span class="cx-m"><b>' + esc(c.name) + '</b>' + pill + (c.due ? '<span class="due-chip">' + inr(c.due) + ' due</span>' : '') + '<small>' + esc(c.phone) + '</small></span><span class="cx-s"><b>' + inr(c.spent) + '</b><small>' + c.visits + (c.visits === 1 ? ' visit' : ' visits') + (c.since != null ? ' · ' + (c.since === 0 ? 'today' : c.since + ' d ago') : '') + '</small></span>' + ic('chev', 16) + '</button>' +
    (open ? '<div class="cx-d"><div class="cx-grid"><div><small>Average bill</small><b>' + (c.visits ? inr(c.avg) : '—') + '</b></div><div><small>Coins</small><b>' + c.coins + '</b></div><div><small>Balance due</small><b' + (c.due ? ' class="due-t"' : '') + '>' + (c.due ? inr(c.due) : '—') + '</b></div><div><small>Next visit</small><b>' + (c.next ? relDay(c.next) : '—') + '</b></div></div>' +
      '<div class="cx-tabs" role="tablist">' + [['visits', 'Visits'], ['coins', 'Coins'], ['bal', 'Balance']].map(x => '<button class="' + (O.cx.tab === x[0] ? 'on' : '') + '" data-act="o-cx-tab" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      (O.cx.tab === 'coins' ? cxCoins(c) : O.cx.tab === 'bal' ? cxBal(c) : cxVisits(c)) +
      '<div class="sch-a"><a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, cxMiss(c))) + '">' + ic('wa', 14) + ' WhatsApp</a><a class="btn btn-ghost btn-sm" href="tel:+91' + esc(c.phone) + '">' + ic('phone', 14) + ' Call</a><button class="btn btn-ghost btn-sm" data-act="o-card" data-arg="' + esc(c.phone) + '">★ Achievement card</button><button class="btn btn-ghost btn-sm" data-act="o-cx-pin" data-arg="' + esc(c.phone) + '">' + ic('lock', 14) + ' Reset wallet PIN</button></div></div>' : '') + '</article>';
}
function cxVisits(c) {
  return (c.favSvc.length ? '<p class="cx-f"><small>Loves</small> ' + esc(c.favSvc.join(' · ')) + (c.favStaff ? ' <small>· with</small> ' + esc(c.favStaff) : '') + '</p>' : '') +
    (c.noshow || c.cancelled ? '<p class="cx-f"><small>' + (c.noshow ? c.noshow + ' no-show' + (c.noshow > 1 ? 's' : '') : '') + (c.noshow && c.cancelled ? ' · ' : '') + (c.cancelled ? c.cancelled + ' cancelled' : '') + '</small></p>' : '') +
    '<div class="cx-hist">' + c.hist.slice().reverse().slice(0, 6).map(b => '<div><span>' + relDay(b.date) + '</span><em>' + esc(itemsText(b)) + (b.colour ? '<br>Colour: ' + esc(colourText(b.colour)) : '') + '</em>' + chip(b.status) + '<b>' + (b.status === 'done' ? inr(b.collected) : inr(b.total)) + '</b></div>').join('') + (c.hist.length > 6 ? '<small class="muted">+ ' + (c.hist.length - 6) + ' earlier</small>' : '') + '</div>';
}
const ledList = (list, fmt) => list.length ? '<ul class="led">' + list.map(e => '<li><div><b>' + esc(e.note || '—') + '</b><small>' + relDay(new Date(e.t + 19800000).toISOString().slice(0, 10)) + '</small></div><span class="' + (fmt(e).cls) + '">' + fmt(e).t + '</span></li>').join('') + '</ul>' : '<p class="muted pad">Nothing yet.</p>';
const ledOf = c => O.led && O.led.phone === c.phone ? O.led : null;
function cxCoins(c) {
  const L = ledOf(c), cv = (oCfg().rewards || {}).coinValue || 1;
  return '<div class="desk"><div class="desk-top"><div><small>Coin balance</small><b>' + c.coins + '</b><span>= ' + inr(c.coins * cv) + '</span></div></div>' +
    (O.sample ? '<p class="fine left">Coins can’t be changed in the sample view.</p>' : '<div class="desk-f"><label class="mini"><span>Coins</span><input id="cd-n" inputmode="numeric" placeholder="e.g. 50" value="' + esc(O.cx.cn) + '"></label><label class="mini wide"><span>Note <em>(optional)</em></span><input id="cd-note" maxlength="80" placeholder="Birthday gift · used at counter" value="' + esc(O.cx.cnote) + '"></label></div>' +
      '<div class="sch-a"><button class="btn btn-primary btn-sm" data-act="o-coin" data-arg="' + esc(c.phone) + '|1">' + ic('plus', 14) + ' Add coins</button><button class="btn btn-ghost btn-sm" data-act="o-coin" data-arg="' + esc(c.phone) + '|-1">− Use / remove</button></div><p class="fine left">Customers only see their coins. Use them only after the customer agrees — you’ll be asked to confirm.</p>') +
    (L && L.d ? ledList(L.d.coinEntries, e => ({ cls: e.delta > 0 ? 'plus' : 'minus', t: (e.delta > 0 ? '+' : '−') + Math.abs(e.delta) })) : '<p class="muted pad">' + (L && L.err ? esc(L.err) : O.sample ? '' : 'Loading history…') + '</p>') + '</div>';
}
function cxBal(c) {
  const L = ledOf(c);
  return '<div class="desk"><div class="desk-top"><div><small>Balance due</small><b' + (c.due ? ' class="due-t"' : '') + '>' + inr(c.due) + '</b><span>' + (c.due ? 'to collect on a visit' : 'all settled') + '</span></div></div>' +
    (O.sample ? '<p class="fine left">Balances can’t be changed in the sample view.</p>' : '<div class="desk-f"><label class="mini"><span>Amount ₹' + (c.due ? ' <em>(blank = all)</em>' : '') + '</span><input id="bd-n" inputmode="numeric" placeholder="' + (c.due || 'e.g. 500') + '" value="' + esc(O.cx.bn) + '"></label><label class="mini wide"><span>Note <em>(optional)</em></span><input id="bd-note" maxlength="80" placeholder="Paid cash · will pay Friday" value="' + esc(O.cx.bnote) + '"></label></div>' +
      '<div class="sch-a">' + (c.due ? '<button class="btn btn-primary btn-sm" data-act="o-due" data-arg="' + esc(c.phone) + '|paid">' + ic('check', 14) + ' Received</button><button class="btn btn-ghost btn-sm" data-act="o-due" data-arg="' + esc(c.phone) + '|waive">Waive</button>' : '') + '<button class="btn btn-ghost btn-sm" data-act="o-due" data-arg="' + esc(c.phone) + '|add">' + ic('plus', 14) + ' Add balance</button></div><p class="fine left">This only tracks what the customer owes. No payment is taken through this app.</p>') +
    (L && L.d ? ledList(L.d.dueEntries, e => ({ cls: e.delta > 0 ? 'minus' : 'plus', t: (e.delta > 0 ? '+' : '−') + '₹' + Math.abs(e.delta) })) : '<p class="muted pad">' + (L && L.err ? esc(L.err) : O.sample ? '' : 'Loading history…') + '</p>') + '</div>';
}
function cxListHTML() {
  const l = cxFiltered(oCustomers());
  return l.length ? l.slice(0, 200).map(cxRow).join('') + (l.length > 200 ? '<p class="muted center pad">Showing 200 of ' + l.length + ' — search to narrow down, or export for the full list.</p>' : '') : '<div class="empty sm"><div class="empty-ic">' + ic('user', 24) + '</div><b>No customers found</b><p>Try another search or filter.</p></div>';
}
function customersHTML() {
  const all = oCustomers(), t = nowIST().date, mon = t.slice(0, 7), owing = all.filter(c => c.due > 0);
  const rep = all.filter(c => c.visits >= 2).length, fresh = all.filter(c => c.first.slice(0, 7) === mon).length, ltv = all.filter(c => c.visits).length ? Math.round(all.reduce((a, c) => a + c.spent, 0) / all.filter(c => c.visits).length) : 0;
  return '<div class="cx-top"><div><span class="eyebrow">Your clientele</span><h2 class="cx-title">Customers</h2></div>' + (O.sample ? '' : '<button class="btn btn-primary" data-act="o-csv-cust">' + ic('download', 16) + ' Export customers</button>') + '</div>' +
    '<div class="cx-kpis">' + kpi('Total customers', all.length, '') + kpi('Repeat clients', rep, all.length ? Math.round(rep / all.length * 100) + '% come back' : '') + kpi('New this month', fresh, '') + kpi('Avg lifetime value', inr(ltv), 'per client') + '</div>' +
    (owing.length ? '<div class="due-ban"><span>' + ic('coin', 16) + ' <b>' + inr(owing.reduce((a, c) => a + c.due, 0)) + '</b> to collect from ' + owing.length + (owing.length === 1 ? ' customer' : ' customers') + '</span><button class="btn btn-ghost btn-xs" data-act="o-cx-seg" data-arg="due">Show</button></div>' : '') + '<div class="cx-bar"><label class="cx-q">' + ic('search', 16) + '<input id="cx-q" type="search" placeholder="Search name or number" autocomplete="off" value="' + esc(O.cx.q || '') + '" aria-label="Search customers"></label>' +
    '<div class="cx-chips" role="tablist">' + CX_SEG.map(x => '<button class="chip-b' + (O.cx.seg === x[0] ? ' on' : '') + '" data-act="o-cx-seg" data-arg="' + x[0] + '">' + x[1] + (x[0] === 'all' ? '' : ' <i>' + all.filter(c => x[0] === 'due' ? c.due > 0 : c.seg === x[0]).length + '</i>') + '</button>').join('') + '</div>' +
    '<label class="sel cx-sort"><span>Sort</span><select data-act="o-cx-sort">' + CX_SORT.map(x => '<option value="' + x[0] + '"' + (O.cx.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label></div>' +
    '<div id="cx-list" class="cx-list">' + cxListHTML() + '</div>';
}
function csvSave(rows, name) {
  const cell = c => { let t = String(c == null ? '' : c); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function oCsv() {
  const rows = [['ID', 'Date', 'Time', 'Name', 'Phone', 'Services', 'Stylist', 'Status', 'Total', 'Collected', 'Disposables', 'Net', 'Paid by']].concat(oAll().sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1).map(b => [b.id, b.date, fmtTime(b.start), b.name, b.phone, itemsText(b), oStaff(b.staff), b.status, b.total, b.collected || 0, b.disp || 0, (b.collected || 0) - (b.disp || 0), b.method || '']));
  csvSave(rows, 'look-revived-bookings.csv');
}
/* One row per customer (grouped by mobile number), built from every booking the server has. */
function oCustomers() {
  const by = new Map(), today = nowIST().date;
  oAll().sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1).forEach(b => {
    const c = by.get(b.phone) || { name: b.name, phone: b.phone, first: b.date, last: '', visits: 0, upcoming: 0, spent: 0, disp: 0, noshow: 0, cancelled: 0, earned: 0, used: 0, svc: {}, staff: {}, lastSvc: '', next: '', hist: [] };
    c.name = b.name; c.first = c.first < b.date ? c.first : b.date; c.hist.push(b);
    if (b.status === 'done') { c.visits++; c.spent += b.collected; c.disp += b.disp || 0; c.earned += b.earned || 0; c.last = b.date; c.lastSvc = itemsText(b); b.items.forEach(i => { c.svc[i.name] = (c.svc[i.name] || 0) + 1; }); if (b.staff) c.staff[b.staff] = (c.staff[b.staff] || 0) + 1; }
    if (['new', 'confirmed'].includes(b.status)) { c.upcoming++; if (b.date >= today && (!c.next || b.date < c.next)) c.next = b.date; }
    if (['new', 'confirmed', 'done'].includes(b.status)) c.used += b.coins_used || 0;
    if (b.status === 'noshow') c.noshow++; if (b.status === 'cancelled') c.cancelled++;
    by.set(b.phone, c);
  });
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  return Array.from(by.values()).map(c => {
    const since = c.last ? Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(c.last + 'T00:00:00Z')) / 86400000) : null;
    c.since = since; c.coins = O.walOk && !O.sample ? ((O.wal[c.phone] || {}).coins || 0) : Math.max(0, c.earned - c.used); c.due = O.walOk && !O.sample ? ((O.wal[c.phone] || {}).due || 0) : c.hist.reduce((a, b) => a + (b.status === 'done' ? (b.due || 0) : 0), 0); c.avg = c.visits ? Math.round(c.spent / c.visits) : 0; c.favSvc = top(c.svc).slice(0, 3); c.favStaff = oStaff(top(c.staff)[0]) || '';
    c.seg = c.visits === 0 ? 'Not visited yet' : since > 45 ? 'Lapsed' : c.visits >= 5 ? 'Regular' : c.visits >= 2 ? 'Returning' : 'New';
    return c;
  });
}
function oCustomersCsv() {
  const list = oCustomers().sort((a, b) => b.spent - a.spent);
  const rows = [['Name', 'Phone', 'First booking', 'Last visit', 'Days since last visit', 'Visits', 'Upcoming', 'Next appointment', 'Total spent', 'Average bill', 'Disposables', 'Net to salon', 'Coins earned', 'Coins balance', 'Favourite services', 'Favourite stylist', 'Last services', 'No-shows', 'Cancelled', 'Segment']].concat(
    list.map(c => [c.name, c.phone, c.first, c.last, c.since == null ? '' : c.since, c.visits, c.upcoming, c.next, c.spent, c.avg, c.disp, c.spent - c.disp, c.earned, c.coins, c.favSvc.join(' + '), c.favStaff, c.lastSvc, c.noshow, c.cancelled, c.seg]));
  csvSave(rows, 'look-revived-customers.csv'); toast(rows.length - 1 + ' customers exported', 'good');
}
