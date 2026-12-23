/* =====================================================================
   TEAM · the stylists' own page (open /team). Completely separate from the Owner and Customer areas:
   its own link, its own 4-digit Team PIN (the owner sets it in Settings), its own data feed.
   It only ever shows names, services, times and who has arrived — no phone numbers, money or settings.
   ===================================================================== */
const T = { att: null, leaves: [], away: false, closed: false, leaveOpen: false, blocks: [], money: null, hours: null, walk: null, hist: {}, me: '', authed: false, pin: lsGet('lr.tpin') || '', checking: false, err: '', off: false, live: new Map(), since: 0, staff: [], salon: '', sel: '', date: null, busy: false };
const TVIS = ['confirmed', 'done', 'noshow', 'cancelled'];
const tAll = () => Array.from(T.live.values());
const tDate = () => T.date || nowIST().date;
const tBook = (id, date) => tAll().filter(b => b.staff === id && b.date === date && TVIS.includes(b.status)).sort((a, b) => a.start - b.start);
const tNoStylist = date => tAll().filter(b => !b.staff && b.date === date && b.status === 'confirmed').sort((a, b) => a.start - b.start);
const tTake = d => { (d.bookings || []).forEach(b => { if (TVIS.includes(b.status)) T.live.set(b.id, b); else T.live.delete(b.id); if (b.updated > T.since) T.since = b.updated; }); if (d.staff) T.staff = d.staff; if (d.salon) T.salon = d.salon; if (d.att) { T.att = d.att; T.leaves = d.leaves || []; T.away = !!d.away; T.closed = !!d.closed; } if (d.blocks) T.blocks = d.blocks; if (d.money) T.money = d.money; if (d.hours) T.hours = d.hours; };

/* marking is open 10:30 AM – 9 PM on the day of the visit */
function tWait(b) { const n = nowIST(); return b.date === n.date && n.min >= 630 && n.min <= 1260 ? 0 : 1; }
function tRow(b, nextId, ro) {
  const conf = b.status === 'confirmed', at = b.attended || 0, here = conf && at === 1, nope = conf && at === 2, auto = b.status === 'cancelled' && at === 3, id = esc(b.id);
  let acts = '';
  if (!ro) {
    if (conf && !at && tWait(b) > 0) acts = '<span class="chip warn">' + ic('clock', 13) + ' Window closed · opens 10:30 AM ' + (b.date === nowIST().date ? 'today' : 'that day') + '</span>';
    else if (conf && !at) acts = '<button class="btn btn-primary btn-sm" data-act="t-att" data-arg="' + id + '|1">' + ic('check', 14) + ' Attended</button><button class="btn btn-ghost btn-sm t-no" data-act="t-att" data-arg="' + id + '|2">✕ Not attended</button>';
    else if (here) acts = '<span class="chip good">Attended</span><button class="btn btn-ghost btn-sm" data-act="t-att" data-arg="' + id + '|0">Undo</button>';
    else if (nope) acts = '<span class="chip bad">Not attended</span><button class="btn btn-ghost btn-sm" data-act="t-att" data-arg="' + id + '|0">Undo</button>';
    else if (auto) acts = '<span class="chip bad">Auto-cancelled · not marked in time</span>';
    else acts = chip(b.status);
  }
  return '<article class="t-bk ' + b.status + (here ? ' here' : '') + (nope ? ' nope' : '') + (b.id === nextId ? ' next' : '') + '"><div class="t-bk-t">' + fmtTime(b.start).replace(' ', '<small> ') + '</small></div><div class="t-bk-m"><b>' + esc(b.name) + '</b><span>' + (b.id === nextId ? '<em class="t-next">Next up</em> ' : '') + esc(itemsText(b)) + '</span></div>' +
    (acts ? '<div class="t-bk-a">' + acts + '</div>' : '') + (T.me && !ro && conf ? '<div class="t-ext"><small>' + fmtTime(b.start) + ' – ' + fmtTime(b.start + (b.dur || 30)) + '</small><button class="btn btn-ghost btn-sm" data-act="t-ext" data-arg="' + id + '|-1" aria-label="Release 30 minutes">− 30 min</button><button class="btn btn-ghost btn-sm" data-act="t-ext" data-arg="' + id + '|1">+ 30 min</button></div>' : '') + (T.me && !ro && (conf || b.status === 'done') && b.date <= nowIST().date && b.date >= addDays(nowIST().date, -7) ? colourRow(b, 't-colour') : (b.colour ? '<div class="cl-row"><span><b>Colour</b> ' + esc(colourText(b.colour)) + '</span></div>' : '')) + (T.me && !ro ? tHistHTML(b) : '') + '</article>';
}
function tHistHTML(b) {
  const h = T.hist[b.id];
  if (!h) return '<div class="t-hist"><button class="linkb" data-act="t-hist" data-arg="' + esc(b.id) + '">Past visits</button></div>';
  if (h === 'load') return '<div class="t-hist"><small>Loading…</small></div>';
  return '<div class="t-hist"><b>Past visits</b>' + (h.length ? h.map(v => '<div class="t-hv"><span>' + esc(longDay(v.date)) + '</span><em>' + esc(v.items.join(' + ') || '—') + (v.stylist ? ' · ' + esc(v.stylist) : '') + (v.colour ? '<br>Colour: ' + esc(v.colour) : '') + '</em></div>').join('') : '<small>First visit with us.</small>') + '<button class="linkb" data-act="t-hist-x" data-arg="' + esc(b.id) + '">Hide</button></div>';
}
const tIsoMonth = () => nowIST().date.slice(0, 7);
function tMoneyHTML() {
  const m = T.money; if (!m) return '';
  const pct = m.target > 0 ? Math.min(100, Math.round(m.month.net * 100 / m.target)) : 0;
  return '<section class="t-money"><div class="t-m-top"><div><small>Earned this month</small><b>' + inr(m.month.net) + '</b><i>after supplies cost</i></div>' + (m.target > 0 ? '<div class="t-m-t"><small>Target</small><b>' + inr(m.target) + '</b></div>' : '') + '</div>' +
    (m.target > 0 ? '<div class="t-bar"><span style="width:' + pct + '%"></span></div><div class="t-m-pct">' + pct + '% of target' + (m.month.net < m.target ? ' · ' + inr(m.target - m.month.net) + ' to go' : ' · target reached') + '</div>' : '') +
    '<div class="t-m-row"><div><small>Today</small><b>' + inr(m.today.net) + '</b></div><div><small>Revenue (month)</small><b>' + inr(m.month.rev) + '</b></div><div><small>Visits done</small><b>' + m.month.n + '</b></div>' + (m.pct > 0 ? '<div><small>My share ' + m.pct + '%</small><b>' + inr(m.share) + '</b></div>' : '') + '</div></section>';
}
/* my own time for a day: tap a free half hour to keep it (session running long, a break); tap a kept one to release it */
function tOcc(date) {
  const me = T.staff[0] ? T.staff[0].id : '', occ = new Map();
  tAll().filter(b => b.staff === me && b.date === date && (b.status === 'confirmed' || b.status === 'done')).forEach(b => { for (let x = b.start; x < b.start + (b.dur || 30); x += 30) { occ.set(Math.floor(x / 30) * 30, 'bk'); T.occName = T.occName || {}; T.occName[date + ':' + Math.floor(x / 30) * 30] = (b.name || '').split(' ')[0]; } });
  T.blocks.filter(x => x.date === date).forEach(x => { for (let y = x.start; y < x.end; y += 30) occ.set(y, 'blk'); });
  return occ;
}
function tTimeHTML(date) {
  const H = T.hours || { open: 630, close: 1230 }, n = nowIST(), occ = tOcc(date); let h = '';
  for (let x = H.open; x < H.close; x += 30) {
    const st = occ.get(x), past = date < n.date || (date === n.date && x + 30 <= n.min);
    h += '<button class="t-slot ' + (st || 'free') + '"' + (st === 'bk' || past ? ' disabled' : ' data-act="' + (st === 'blk' ? 't-rel' : 't-blk') + '" data-arg="' + date + '|' + x + '"') + '>' + fmtTime(x).replace(' ', '') + '<small>' + (st === 'bk' ? esc((T.occName || {})[date + ':' + x] || 'Customer') : st === 'blk' ? 'Kept · release' : '') + '</small></button>';
  }
  return '<section class="t-time"><div class="t-time-h"><h3 class="sec-h">My time</h3><button class="btn btn-ghost btn-sm" data-act="t-walk">' + ic('plus', 14) + ' Walk-in</button></div><p class="fine left">Tap a free time to keep it for yourself — customers can’t book you then. Tap a kept time to release it.</p><div class="t-slots">' + h + '</div></section>' + tWalkHTML(date);
}
function tChipsHTML() {
  const w = T.walk, q = (w.q || '').trim().toLowerCase(), all = (S.cfg.services || []).filter(s => s.on);
  const pick = all.filter(s => w.sel.has(s.id)), rest = all.filter(s => !w.sel.has(s.id) && (!q || s.name.toLowerCase().includes(q))).slice(0, q ? 30 : 8);
  return pick.concat(rest).map(s => '<button type="button" class="t-chip' + (w.sel.has(s.id) ? ' on' : '') + '" data-act="t-wsvc" data-arg="' + esc(s.id) + '">' + esc(s.name) + '</button>').join('') + (!q && all.length > pick.length + 8 ? '<small class="muted">Type above to find more services</small>' : '');
}
document.addEventListener('input', e => { if (UI.view === 'team' && e.target && e.target.id === 'tw-q' && T.walk) { T.walk.q = e.target.value; const c = $('#tw-chips'); if (c) c.innerHTML = tChipsHTML(); } });
function tWalkHTML(date) {
  const w = T.walk; if (!w || !w.open) return '';
  const svc = (S.cfg.services || []).filter(s => s.on), mins = svc.filter(s => w.sel.has(s.id)).reduce((a, s) => a + s.mins, 0) || 30, H = T.hours || { open: 630, close: 1230 }, n = nowIST(), occ = tOcc(w.date || date);
  const opts = []; for (let x = H.open; x + mins <= H.close; x += 30) { let ok = true; for (let y = x; y < x + mins; y += 30) if (occ.has(Math.floor(y / 30) * 30)) ok = false; if ((w.date || date) === n.date && x < n.min) ok = false; if (ok) opts.push(x); }
  return '<section class="t-walk"><h3 class="sec-h">Add a walk-in</h3><label class="fld"><span>Customer name</span><input id="tw-name" value="' + esc(w.name) + '" maxlength="40"></label><label class="fld"><span>Mobile number</span><input id="tw-ph" inputmode="numeric" maxlength="10" value="' + esc(w.phone) + '"></label>' +
    '<div class="fld"><span>Services</span><input id="tw-q" placeholder="Search a service…" value="' + esc(w.q || '') + '" autocomplete="off"><div class="t-chips" id="tw-chips">' + tChipsHTML() + '</div></div>' +
    '<label class="fld"><span>Time (' + mins + ' min)</span><select id="tw-time">' + (opts.length ? opts.map(x => '<option value="' + x + '"' + (String(w.time) === String(x) ? ' selected' : '') + '>' + fmtTime(x) + '</option>').join('') : '<option value="">No free time that day</option>') + '</select></label>' +
    (w.err ? '<div class="alert bad">' + esc(w.err) + '</div>' : '') + '<div class="two"><button class="btn btn-ghost" data-act="t-wx">Cancel</button><button class="btn btn-primary" data-act="t-wgo"' + (opts.length ? '' : ' disabled') + '>' + (w.busy ? 'Saving…' : 'Add booking') + '</button></div></section>';
}
const tUp = (id, from, skip) => tAll().filter(b => (id === '' ? !b.staff : b.staff === id) && b.date > from && b.date !== skip && b.status === 'confirmed').sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start);
function tUpHTML(id, t, date) {
  const l = tUp(id, t, date); if (!l.length) return '';
  let h = '<h3 class="sec-h t-up-h">Coming up <em class="pill">' + l.length + '</em></h3>', cur = '';
  l.forEach(b => { if (b.date !== cur) { cur = b.date; h += '<button class="t-up-d" data-act="t-day" data-arg="' + cur + '">' + (relDay(cur) === longDay(cur) ? longDay(cur) : relDay(cur) + ' · ' + longDay(cur)) + '<i>›</i></button>'; } h += tRow(b, '', false); });
  return '<section class="t-up">' + h + '</section>';
}
function tBody() {
  const t = nowIST().date, date = tDate(), sel = T.me && T.staff[0] ? T.staff[0].id : T.sel;
  if (T.me && T.away) return '<div class="empty"><div class="empty-ic">' + ic('cal', 28) + '</div><b>You are on holiday today</b><p>Your page opens again after your leave.</p></div>' + tHrHTML();
  const dayBar = '<div class="t-day"><button class="icon-b" aria-label="Previous day" data-act="t-day" data-arg="' + addDays(date, -1) + '">‹</button><div><b>' + (date === t ? 'Today' : relDay(date)) + '</b><small>' + longDay(date) + '</small></div><button class="icon-b" aria-label="Next day" data-act="t-day" data-arg="' + addDays(date, 1) + '">›</button></div>' +
    (date !== t ? '<div class="center"><button class="linkb" data-act="t-day" data-arg="' + t + '">Back to today</button></div>' : '');
  const empty = '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>No customers ' + (date === t ? 'today' : 'this day') + '</b><p>Confirmed bookings show up here by themselves.</p></div>';
  if (sel === '_un') {
    const l = tNoStylist(date);
    return '<button class="linkb back-b" data-act="t-sel" data-arg="">‹ All stylists</button><div class="t-who"><span class="av">?</span><h2>Not given to a stylist yet</h2></div>' + dayBar + (l.length ? l.map(b => tRow(b, '', true)).join('') : empty) + tUpHTML('', t, date);
  }
  const st = T.staff.find(x => x.id === sel);
  if (st) {
    const l = tBook(st.id, date), nx = date >= t ? (l.find(b => b.status === 'confirmed' && !b.attended) || {}).id : '';
    return (T.me ? tMoneyHTML() + tHrHTML() : '<button class="linkb back-b" data-act="t-sel" data-arg="">‹ All stylists</button>') + '<div class="t-who"><span class="av">' + esc(initials(st.name || '?')) + '</span><h2>' + esc(st.name) + '</h2></div>' + dayBar + (T.me ? tTimeHTML(date) : '') + (l.length ? l.map(b => tRow(b, nx)).join('') : empty) + tUpHTML(st.id, t, date);
  }
  const cnt = id => tBook(id, t).filter(b => b.status === 'confirmed' || b.status === 'done').length, un = tNoStylist(t).length;
  return '<div class="cal-h"><h2 class="sec-h">Stylists <em class="pill">' + T.staff.length + '</em></h2></div><div class="t-list">' + T.staff.map(s => { const n = cnt(s.id), up = tUp(s.id, t, '').length; return '<button class="t-row" data-act="t-sel" data-arg="' + esc(s.id) + '"><span class="av">' + esc(initials(s.name || '?')) + '</span><b>' + esc(s.name) + '</b><small>' + n + (n === 1 ? ' customer' : ' customers') + ' today' + (up ? ' · ' + up + ' coming up' : '') + '</small><i>›</i></button>'; }).join('') +
    (un ? '<button class="t-row warn" data-act="t-sel" data-arg="_un"><span class="av">?</span><b>Not given to a stylist yet</b><small>' + un + ' today</small><i>›</i></button>' : '') + '</div>' +
    '<p class="fine left">Tap your name to see your customers day by day. Tap <b>Attended</b> when a customer arrives, or <b>Not attended</b> if they don’t come. Unmarked bookings are cancelled automatically 30 minutes after their time.</p>';
}
function renderTeam() {
  applySeason();
  if (!T.authed) { tLogin(); return; }
  $('#view').innerHTML = '<div class="shell o-shell t-shell"><div class="o-head"><div><span class="o-date">' + longDay(nowIST().date) + '</span><h1>' + (T.me ? 'My day' : 'Team') + '</h1><small><i id="net" class="net ' + (S.net === 'ok' ? 'ok' : 'down') + '"></i>' + esc(T.salon || (S.cfg ? S.cfg.salon.name : '')) + ' · ' + (S.net === 'ok' ? 'Live · syncing' : 'Reconnecting…') + '</small></div>' + (T.me ? '' : '<button class="btn btn-ghost btn-sm" data-act="t-logout">Sign out</button>') + '</div><div class="o-body">' + tBody() + '</div></div>';
}
function tLogin() {
  if (T.me) { $('#view').innerHTML = '<div class="shell narrow"><section class="card login"><div class="lock-ic lg-login">' + logoSVG() + '</div><h1>' + (T.checking ? 'Opening your page…' : 'Link not valid') + '</h1>' + (T.checking ? '' : '<p class="muted">' + esc(T.err || 'This link is no longer valid. Ask the owner for your new link.') + '</p>') + '</section></div>'; return; }
  $('#view').innerHTML = '<div class="shell narrow"><section class="card login"><div class="lock-ic lg-login">' + logoSVG() + '</div><h1>Team sign-in</h1><p class="muted">' + (T.off ? 'The Team page is switched off. Ask the owner to set a Team PIN in Settings.' : 'Enter the 4-digit Team PIN to see today’s customers.') + '</p>' +
    (T.off ? '' : '<input id="tpin" class="pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" aria-label="4-digit Team PIN">') +
    (T.err ? '<div class="alert bad">' + esc(T.err) + '</div>' : '') +
    (T.off ? '' : '<button class="btn btn-primary btn-lg btn-block" data-act="t-login">' + (T.checking ? 'Checking…' : 'Open team page') + '</button>') + '</section></div>';
  const p = $('#tpin'); if (p) p.focus({ preventScroll: true });
}
async function tLoad(pin, first) {
  const d = T.me ? await api('/api/me/state?since=' + (first ? 0 : T.since), { st: T.me }) : await api('/api/team/state?since=' + (first ? 0 : T.since), { tpin: pin });
  if (first) { T.live = new Map(); T.since = 0; }
  tTake(d); return d;
}
async function tSignIn(pin) {
  T.checking = true; T.err = ''; T.off = false; tLogin();
  try { await tLoad(pin, true); T.authed = true; T.checking = false; T.pin = pin; lsSet('lr.tpin', pin); renderTeam(); tStart(); }
  catch (e) { T.checking = false; T.authed = false; if (e.status === 403) T.off = true; else T.err = e.status === 401 ? (T.me ? 'This link is no longer valid. Ask the owner for your new link.' : 'That PIN is not right.') : e.message; if (!T.me) { lsDel('lr.tpin'); T.pin = ''; } tLogin(); }
}
let tPollT = null;
async function tPoll() {
  if (UI.view !== 'team' || !T.authed || document.hidden || T.busy) return;
  T.busy = true;
  try {
    const before = T.since, bs = JSON.stringify(T.staff) + T.salon + JSON.stringify(T.blocks) + JSON.stringify(T.money), d = await tLoad(T.pin, false);
    if ((d.bookings.length || T.since !== before || bs !== JSON.stringify(T.staff) + T.salon + JSON.stringify(T.blocks) + JSON.stringify(T.money)) && !(T.walk && T.walk.open)) renderTeam(); else { const n = $('#net'); if (n) n.className = 'net ok'; }
  } catch (e) { if (e.status === 401 || e.status === 403) { T.authed = false; T.off = e.status === 403; T.err = e.status === 401 ? 'The Team PIN was changed — please sign in again.' : ''; lsDel('lr.tpin'); T.pin = ''; renderTeam(); } }
  T.busy = false;
}
function tStart() { clearInterval(tPollT); let m = -1; tPollT = setInterval(() => { tPoll(); const n = nowIST().min; if (n !== m) { if (m >= 0 && T.authed && UI.view === 'team' && !(T.walk && T.walk.open)) renderTeam(); m = n; } }, 2000); }
function tEnter() {
  if (!T.me) { $('#view').innerHTML = '<div class="shell narrow"><section class="card login"><div class="lock-ic lg-login">' + logoSVG() + '</div><h1>Use your personal link</h1><p class="muted">Each stylist has their own private link. Ask the owner to send you yours.</p></section></div>'; return; }
  T.sel = ''; T.date = null; clearInterval(tPollT);
  if (T.me) { if (T.authed) { renderTeam(); tStart(); tPoll(); } else tSignIn(''); return; }
  if (T.authed) { renderTeam(); tStart(); tPoll(); }
  else if (T.pin) tSignIn(T.pin);
  else tLogin();
}
async function teamClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.getAttribute('data-act'), arg = el.getAttribute('data-arg') || '';
  if (T.me && await tHrClick(a, arg)) return;
  if (a === 't-colour') { const b = T.live.get(arg); if (b) colourOpen(b, false); return; }
  if (a === 't-login') { const v = ($('#tpin') || {}).value || ''; if (v.length !== 4) { T.err = 'Enter the 4-digit PIN.'; tLogin(); return; } await tSignIn(v); return; }
  if (a === 't-logout') { T.authed = false; T.pin = ''; lsDel('lr.tpin'); T.live = new Map(); T.since = 0; clearInterval(tPollT); renderTeam(); return; }
  if (a === 't-sel') { T.sel = arg; T.date = null; renderTeam(); window.scrollTo(0, 0); return; }
  if (a === 't-day') { T.date = arg; renderTeam(); return; }
  if (a === 't-hist') { T.hist[arg] = 'load'; renderTeam(); try { const d = await api('/api/me/history?id=' + encodeURIComponent(arg), { st: T.me }); T.hist[arg] = d.visits || []; } catch (er) { delete T.hist[arg]; toast(er.message, 'bad'); } renderTeam(); return; }
  if (a === 't-hist-x') { delete T.hist[arg]; renderTeam(); return; }
  if (a === 't-blk' || a === 't-rel') {
    const p = arg.split('|'), url = a === 't-blk' ? '/api/me/block' : '/api/me/release';
    try { await api(url, { st: T.me, body: { date: p[0], start: Number(p[1]), len: 30 } }); toast(a === 't-blk' ? 'Time kept for you' : 'Time released', 'good'); } catch (er) { toast(er.message, 'bad'); }
    T.since = 0; await tLoad('', false).catch(() => 0); renderTeam(); return;
  }
  const wsave = () => { if (T.walk && T.walk.open) { const n = $('#tw-name'), p = $('#tw-ph'), x = $('#tw-time'); if (n) T.walk.name = n.value; if (p) T.walk.phone = p.value; if (x) T.walk.time = x.value; } };
  if (a === 't-walk') { T.walk = { open: true, name: '', phone: '', sel: new Set(), time: '', err: '', busy: false, date: tDate() }; renderTeam(); const n = $('#tw-name'); if (n) n.scrollIntoView({ block: 'center' }); return; }
  if (a === 't-wx') { T.walk = null; renderTeam(); return; }
  if (a === 't-wsvc') { wsave(); if (T.walk.sel.has(arg)) T.walk.sel.delete(arg); else T.walk.sel.add(arg); T.walk.time = ''; renderTeam(); return; }
  if (a === 't-wgo') {
    wsave(); const w = T.walk; if (!w || w.busy) return; w.err = '';
    if (!w.sel.size) w.err = 'Pick at least one service.'; else if (!/^[6-9]\d{9}$/.test(w.phone.replace(/\D/g, ''))) w.err = 'Enter a valid 10-digit mobile number.'; else if (w.name.trim().length < 2) w.err = 'Enter the customer’s name.'; else if (!w.time) w.err = 'Pick a time.';
    if (w.err) { renderTeam(); return; }
    w.busy = true; renderTeam();
    try { const d = await api('/api/me/walkin', { st: T.me, body: { name: w.name.trim(), phone: w.phone.replace(/\D/g, ''), items: Array.from(w.sel), date: w.date, start: Number(w.time) } }); tTake({ bookings: [d.booking] }); T.walk = null; toast('Walk-in added', 'good'); }
    catch (er) { w.busy = false; w.err = er.message === 'slot_full' ? 'That time was just taken. Pick another.' : er.message; }
    T.since = 0; await tLoad('', false).catch(() => 0); renderTeam(); return;
  }
  if (a === 't-ext') {
    const p = arg.split('|');
    try { const d = await api('/api/me/extend', { st: T.me, body: { id: p[0], delta: Number(p[1]) } }); tTake({ bookings: [d.booking] }); toast(Number(p[1]) > 0 ? 'Extended — customers see the time as booked' : 'Released 30 min — it is bookable again', 'good'); } catch (er) { toast(er.message, 'bad', 4500); }
    renderTeam(); return;
  }
  if (a === 't-att') {
    const p = arg.split('|'), v = Number(p[1]) || 0;
    try { const d = await api(T.me ? '/api/me/attend' : '/api/team/attend', { tpin: T.pin, st: T.me, body: { id: p[0], attended: v } }); tTake({ bookings: [d.booking] }); toast(v === 1 ? d.booking.name.split(' ')[0] + ' marked attended' : v === 2 ? d.booking.name.split(' ')[0] + ' marked not attended' : 'Mark removed', 'good', 2500); renderTeam(); }
    catch (er) { toast(er.message, 'bad'); tPoll(); }
  }
}
