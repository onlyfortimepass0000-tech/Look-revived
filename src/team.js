/* =====================================================================
   TEAM · the stylists' own page (open /team). Completely separate from the Owner and Customer areas:
   its own link, its own 4-digit Team PIN (the owner sets it in Settings), its own data feed.
   It only ever shows names, services, times and who has arrived — no phone numbers, money or settings.
   ===================================================================== */
const T = { me: '', authed: false, pin: lsGet('lr.tpin') || '', checking: false, err: '', off: false, live: new Map(), since: 0, staff: [], salon: '', sel: '', date: null, busy: false };
const TVIS = ['confirmed', 'done', 'noshow', 'cancelled'];
const tAll = () => Array.from(T.live.values());
const tDate = () => T.date || nowIST().date;
const tBook = (id, date) => tAll().filter(b => b.staff === id && b.date === date && TVIS.includes(b.status)).sort((a, b) => a.start - b.start);
const tNoStylist = date => tAll().filter(b => !b.staff && b.date === date && b.status === 'confirmed').sort((a, b) => a.start - b.start);
const tTake = d => { (d.bookings || []).forEach(b => { if (TVIS.includes(b.status)) T.live.set(b.id, b); else T.live.delete(b.id); if (b.updated > T.since) T.since = b.updated; }); if (d.staff) T.staff = d.staff; if (d.salon) T.salon = d.salon; };

const T_LEAD = 60;
function tWait(b) { const n = nowIST(); return Math.max(0, ((Date.parse(b.date + 'T00:00:00Z') - Date.parse(n.date + 'T00:00:00Z')) / 60000 + b.start - n.min) - T_LEAD); }
function tRow(b, nextId, ro) {
  const conf = b.status === 'confirmed', at = b.attended || 0, here = conf && at === 1, nope = conf && at === 2, auto = b.status === 'cancelled' && at === 3, id = esc(b.id);
  let acts = '';
  if (!ro) {
    if (conf && !at && tWait(b) > 0) acts = '<span class="chip warn">' + ic('clock', 13) + ' Window closed · opens ' + fmtTime(b.start - T_LEAD) + '</span>';
    else if (conf && !at) acts = '<button class="btn btn-primary btn-sm" data-act="t-att" data-arg="' + id + '|1">' + ic('check', 14) + ' Attended</button><button class="btn btn-ghost btn-sm t-no" data-act="t-att" data-arg="' + id + '|2">✕ Not attended</button>';
    else if (here) acts = '<span class="chip good">Attended</span><button class="btn btn-ghost btn-sm" data-act="t-att" data-arg="' + id + '|0">Undo</button>';
    else if (nope) acts = '<span class="chip bad">Not attended</span><button class="btn btn-ghost btn-sm" data-act="t-att" data-arg="' + id + '|0">Undo</button>';
    else if (auto) acts = '<span class="chip bad">Auto-cancelled · not marked in time</span>';
    else acts = chip(b.status);
  }
  return '<article class="t-bk ' + b.status + (here ? ' here' : '') + (nope ? ' nope' : '') + (b.id === nextId ? ' next' : '') + '"><div class="t-bk-t">' + fmtTime(b.start).replace(' ', '<small> ') + '</small></div><div class="t-bk-m"><b>' + esc(b.name) + '</b><span>' + (b.id === nextId ? '<em class="t-next">Next up</em> ' : '') + esc(itemsText(b)) + '</span></div>' +
    (acts ? '<div class="t-bk-a">' + acts + '</div>' : '') + '</article>';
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
    return (T.me ? '' : '<button class="linkb back-b" data-act="t-sel" data-arg="">‹ All stylists</button>') + '<div class="t-who"><span class="av">' + esc(initials(st.name || '?')) + '</span><h2>' + esc(st.name) + '</h2></div>' + dayBar + (l.length ? l.map(b => tRow(b, nx)).join('') : empty) + tUpHTML(st.id, t, date);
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
    const before = T.since, bs = JSON.stringify(T.staff) + T.salon, d = await tLoad(T.pin, false);
    if (d.bookings.length || T.since !== before || bs !== JSON.stringify(T.staff) + T.salon) renderTeam(); else { const n = $('#net'); if (n) n.className = 'net ok'; }
  } catch (e) { if (e.status === 401 || e.status === 403) { T.authed = false; T.off = e.status === 403; T.err = e.status === 401 ? 'The Team PIN was changed — please sign in again.' : ''; lsDel('lr.tpin'); T.pin = ''; renderTeam(); } }
  T.busy = false;
}
function tStart() { clearInterval(tPollT); let m = -1; tPollT = setInterval(() => { tPoll(); const n = nowIST().min; if (n !== m) { if (m >= 0 && T.authed && UI.view === 'team') renderTeam(); m = n; } }, 2000); }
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
  if (a === 't-login') { const v = ($('#tpin') || {}).value || ''; if (v.length !== 4) { T.err = 'Enter the 4-digit PIN.'; tLogin(); return; } await tSignIn(v); return; }
  if (a === 't-logout') { T.authed = false; T.pin = ''; lsDel('lr.tpin'); T.live = new Map(); T.since = 0; clearInterval(tPollT); renderTeam(); return; }
  if (a === 't-sel') { T.sel = arg; T.date = null; renderTeam(); window.scrollTo(0, 0); return; }
  if (a === 't-day') { T.date = arg; renderTeam(); return; }
  if (a === 't-att') {
    const p = arg.split('|'), v = Number(p[1]) || 0;
    try { const d = await api(T.me ? '/api/me/attend' : '/api/team/attend', { tpin: T.pin, st: T.me, body: { id: p[0], attended: v } }); tTake({ bookings: [d.booking] }); toast(v === 1 ? d.booking.name.split(' ')[0] + ' marked attended' : v === 2 ? d.booking.name.split(' ')[0] + ' marked not attended' : 'Mark removed', 'good', 2500); renderTeam(); }
    catch (er) { toast(er.message, 'bad'); tPoll(); }
  }
}
