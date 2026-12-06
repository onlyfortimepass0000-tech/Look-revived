/* =====================================================================
   OWNER · Today · Calendar · Insights · Settings
   Live data comes from the server (polled every few seconds). "Sample view"
   swaps in clearly-labelled fake data so the dashboard can be shown fully
   populated — it never touches the live database.
   ===================================================================== */
const O = {
  tab: 'today', authed: false, pin: S.pin, checking: false, loginErr: '',
  live: new Map(), cfg: null, since: 0, cfgv: -1, seen: new Set(), firstLoad: true,
  sample: false, sdata: null,
  cx: { q: '', seg: 'all', sort: 'recent', open: '' }, calDate: null, pick: {}, modal: null, draft: null, dirty: false, saving: false, pending: 0, alertsOn: false
};
const OTABS = [['today', 'Today', 'home'], ['cal', 'Calendar', 'cal'], ['customers', 'Customers', 'user'], ['insights', 'Insights', 'chart'], ['settings', 'Settings', 'gear']];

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
    if (d.cfg) { O.cfg = d.cfg; O.cfgv = d.cfgv; }
    const fresh = []; let changed = !!d.cfg;
    d.bookings.forEach(b => {
      const old = O.live.get(b.id); if (!old || old.updated !== b.updated || old.status !== b.status) changed = true;
      if (b.updated > O.since) O.since = b.updated;
      if (b.status === 'new' && !O.seen.has(b.id)) fresh.push(b);
      O.seen.add(b.id); O.live.set(b.id, b);
    });
    if (fresh.length && !O.firstLoad) oAlert(fresh);
    O.firstLoad = false;
    oUpdatePending();
    if (changed && UI.view === 'owner' && !O.modal && !oEditing() && O.tab !== 'settings') renderOwner();
    else if (UI.view === 'owner') oUpdateBadges();
  } catch (e) {
    if (e.status === 401) { O.authed = false; O.loginErr = 'PIN changed — please sign in again.'; lsDel('lr.pin'); if (UI.view === 'owner') renderOwner(); }
    else oUpdateBadges();
  }
}
function oEditing() { const a = document.activeElement; return a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && (O.tab === 'settings' || O.tab === 'customers'); }
function oStartPolling() { clearInterval(pollT); pollT = setInterval(oPoll, 3000); }
function oUpdatePending() {
  O.pending = oAll().filter(b => b.status === 'new').length;
  document.title = (O.pending && UI.view === 'owner' ? '(' + O.pending + ') New inquiry · ' : '') + (S.cfg ? S.cfg.salon.name : 'Look Revived');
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
  $('#view').innerHTML = '<div class="shell narrow"><section class="card login"><div class="lock-ic">' + ic('user', 26) + '</div><h1>Owner sign-in</h1><p class="muted">Enter your 4-digit PIN to see bookings.</p>' +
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
    O.cfg = d.cfg; O.cfgv = d.cfgv; d.bookings.forEach(b => { O.live.set(b.id, b); O.seen.add(b.id); if (b.updated > O.since) O.since = b.updated; });
    O.firstLoad = false; oUpdatePending(); oStartPolling(); renderOwner();
  } catch (e) { O.checking = false; O.authed = false; O.loginErr = e.status === 401 ? 'That PIN is not right.' : e.message; renderLogin(); }
}

/* ---------- shell ---------- */
function renderOwner() {
  if (!O.authed && !O.sample) { renderLogin(); return; }
  const cfg = oCfg();
  const nav = '<nav class="onav" aria-label="Owner sections">' + OTABS.map(t => '<button class="ni' + (O.tab === t[0] ? ' on' : '') + '" data-act="o-tab" data-arg="' + t[0] + '" aria-current="' + (O.tab === t[0]) + '">' + ic(t[2], 20) + '<span>' + t[1] + '</span>' + (t[0] === 'today' && O.pending ? '<em class="nb" id="nav-badge">' + O.pending + '</em>' : '') + '</button>').join('') + '</nav>';
  const body = O.tab === 'today' ? todayHTML() : O.tab === 'cal' ? calHTML() : O.tab === 'customers' ? customersHTML() : O.tab === 'insights' ? insightsHTML() : settingsHTML();
  $('#view').innerHTML = '<div class="shell o-shell">' + (O.sample ? '<div class="sample-bar">' + ic('eye', 16) + '<span><b>Sample view</b> — made-up data to show how the dashboard looks. Nothing here is real.</span><button class="btn btn-ghost btn-xs" data-act="o-sample-off">Back to live</button></div>' : '') +
    '<div class="o-head"><div><span class="o-date">' + longDay(nowIST().date) + '</span><h1>' + esc(cfg.salon.name) + '</h1><small><i id="net" class="net ' + (S.net === 'ok' ? 'ok' : 'down') + '"></i>' + (O.sample ? 'Sample data' : S.net === 'ok' ? 'Live · syncing' : 'Reconnecting…') + '</small></div>' +
    '<div class="o-head-r">' + (O.sample ? '' : '<button class="btn btn-ghost btn-sm" data-act="o-sample-on">' + ic('eye', 16) + '<span class="hide-s"> Sample view</span></button>') +
    (window.Notification && Notification.permission === 'default' && !O.sample ? '<button class="btn btn-ghost btn-sm" data-act="o-notify">' + ic('bell', 16) + '<span class="hide-s"> Alerts</span></button>' : '') + '</div></div>' +
    nav + '<div class="o-body">' + body + '</div></div><div id="modal-host">' + modalHTML() + '</div>';
  if (O.tab === 'cal') { const a = $('.dstrip .on'); if (a && a.scrollIntoView) a.scrollIntoView({ inline: 'center', block: 'nearest' }); }
}

/* ---------- Today ---------- */
function kpi(label, val, sub, hot) { return '<div class="kpi' + (hot ? ' hot' : '') + '"><small>' + label + '</small><b>' + val + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>'; }
function freeStaff(b) { const busy = oAll().filter(x => x.id !== b.id && x.status === 'confirmed' && x.date === b.date && x.start < b.start + b.dur && x.start + x.dur > b.start).map(x => x.staff); return oCfg().staff.filter(s => !busy.includes(s.id)); }
function ago(ms) { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function perks(b) {
  const p = []; if (b.bundle_disc) p.push('Bundle −' + inr(b.bundle_disc)); if (b.pass_disc) p.push('Pass −' + inr(b.pass_disc)); if (b.coins_used) p.push(b.coins_used + ' coins used'); if (b.pass_buy) p.push('Buying ' + esc(oCfg().pass ? oCfg().pass.name : 'Pass'));
  return p.length ? '<p class="rq-perk">' + ic('gift', 14) + ' ' + p.join(' · ') + '</p>' : '';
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
function schRow(b) {
  const done = b.status === 'done', conf = b.status === 'confirmed';
  return '<article class="sch ' + b.status + '"><div class="sch-t"><b>' + fmtTime(b.start).replace(' ', '<small> ') + '</small></b></div><div class="sch-m"><div class="sch-n"><b>' + esc(b.name) + '</b>' + chip(b.status) + '</div>' +
    '<p>' + esc(itemsText(b)) + '</p>' + perks(b) + '<small>' + (b.staff ? 'with <b>' + esc(oStaff(b.staff)) + '</b> · ' : '') + dur(b.dur) + ' · ' + (done ? 'collected ' + inr(b.collected) + (b.disp ? ' · disposables ' + inr(b.disp) : '') + (b.earned ? ' · +' + b.earned + ' coins' : '') : inr(b.total)) + '</small>' +
    '<div class="sch-a">' + (conf ? '<button class="btn btn-primary btn-sm" data-act="o-collect" data-arg="' + esc(b.id) + '">' + ic('check', 14) + ' Done · collect</button><button class="btn btn-ghost btn-sm" data-act="o-noshow" data-arg="' + esc(b.id) + '">No-show</button>' : '') +
    (conf ? '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(b.phone, waConfirmText(b, oCfg().salon.name, oStaff(b.staff)))) + '">' + ic('wa', 14) + ' WhatsApp</a>' : '') +
    (done ? '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(b.phone, thanksFor(b))) + '">' + ic('wa', 14) + ' Thank &amp; ask feedback</a>' : '') +
    '<a class="btn btn-ghost btn-sm" href="tel:+91' + esc(b.phone) + '">' + ic('phone', 14) + '</a></div></div></article>';
}
function todayHTML() {
  const t = nowIST().date, all = oAll(), today = all.filter(b => b.date === t);
  const reqs = all.filter(b => b.status === 'new').sort((a, b) => a.created - b.created);
  const sch = today.filter(b => ['confirmed', 'done', 'noshow'].includes(b.status)).sort(oSortT);
  const collected = today.filter(b => b.status === 'done').reduce((a, b) => a + b.collected, 0);
  const expected = today.filter(b => b.status === 'confirmed').reduce((a, b) => a + b.total, 0);
  return '<div class="kpis">' + kpi('New requests', reqs.length, reqs.length ? 'waiting for you' : 'all caught up', reqs.length > 0) + kpi('Today', sch.filter(b => b.status !== 'noshow').length, 'bookings') + kpi('Revenue today', inr(collected), expected ? '+ ' + inr(expected) + ' expected' : 'collected') + '</div>' +
    '<div class="o-cols"><section><h2 class="sec-h">New requests' + (reqs.length ? ' <em class="pill hot">' + reqs.length + '</em>' : '') + '</h2>' +
    (reqs.length ? reqs.map(reqCard).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('bell', 24) + '</div><b>No new requests</b><p>' + (O.sample ? '' : 'When a customer books, it pops up here instantly with a sound.') + '</p></div>') + '</section>' +
    '<section><h2 class="sec-h">Today’s schedule' + (sch.length ? ' <em class="pill">' + sch.length + '</em>' : '') + '</h2>' +
    (sch.length ? sch.map(schRow).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>Nothing scheduled today</b><p>Confirmed bookings for today appear here.</p></div>') + '</section></div>';
}

/* ---------- Calendar ---------- */
function calHTML() {
  const t = nowIST().date; if (!O.calDate) O.calDate = t;
  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i - 1));
  const list = oOn(O.calDate).sort(oSortT), active = list.filter(b => ['new', 'confirmed', 'done', 'noshow'].includes(b.status)), gone = list.filter(b => ['declined', 'cancelled'].includes(b.status));
  return '<div class="dstrip scroll">' + days.map(d => { const n = oOn(d).filter(b => ['new', 'confirmed', 'done'].includes(b.status)).length; return '<button class="dchip' + (d === O.calDate ? ' on' : '') + '" data-act="o-day" data-arg="' + d + '"><small>' + (d === t ? 'Today' : DAYS[dow(d)]) + '</small><b>' + dNum(d) + '</b><i>' + (n ? n : '·') + '</i></button>'; }).join('') + '</div>' +
    '<div class="cal-h"><h2 class="sec-h">' + longDay(O.calDate) + ' <em class="pill">' + active.length + '</em></h2><button class="btn btn-primary btn-sm" data-act="o-add">' + ic('plus', 16) + ' Add booking</button></div>' +
    (active.length ? active.map(b => b.status === 'new' ? reqCard(b) : schRow(b)).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>No bookings this day</b><p>Use “Add booking” for walk-ins and phone calls.</p></div>') +
    (gone.length ? '<details class="fold"><summary>Cancelled / declined (' + gone.length + ')</summary>' + gone.map(b => '<div class="gone"><b>' + fmtTime(b.start) + ' · ' + esc(b.name) + '</b><small>' + esc(itemsText(b)) + '</small>' + chip(b.status) + '</div>').join('') + '</details>' : '');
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
    (md.done.length ? '<p class="meter-n net-n">Disposables <b>−' + inr(md.disp) + '</b> · net after supplies <b>' + inr(md.net) + '</b></p>' : '') + '<div class="mini3"><div><small>Bookings done</small><b>' + md.done.length + '</b></div><div><small>Average bill</small><b>' + (md.done.length ? inr(md.rev / md.done.length) : '—') + '</b></div><div><small>No-shows</small><b>' + md.all.filter(b => b.status === 'noshow').length + '</b></div></div></section>' +
    '<section class="card span2"><div class="card-h"><h2>Revenue · last 14 days</h2></div>' + (has ? barChart(vals, short) : noData) + '</section>' +
    '<section class="card span2"><div class="card-h"><h2>Disposable costs</h2><small>supplies used on completed work</small></div><div class="mini3"><div><small>This month</small><b>' + inr(md.disp) + '</b></div><div><small>Per service</small><b>' + (md.nSvc ? inr(Math.round(md.disp / md.nSvc)) : '—') + '</b></div><div><small>Per booking</small><b>' + (md.done.length ? inr(Math.round(md.disp / md.done.length)) : '—') + '</b></div></div>' +
      (md.disp ? '<p class="sub-t">Last 14 days</p>' + barChart(dvals, short) : '<p class="muted pad">Appears once you complete a booking. Supplies per service are set in Settings → Services &amp; prices.</p>') + '</section>' +
    '<section class="card"><div class="card-h"><h2>Top services</h2><small>last 30 days</small></div>' + (top.length ? top.map(x => '<div class="hb"><span>' + esc(x[0]) + '</span><div><i style="width:' + Math.round(x[1] / topMax * 100) + '%"></i></div><b>' + x[1] + '</b></div>').join('') : '<p class="muted pad">Appears after your first completed booking.</p>') + '</section>' +
    '<section class="card"><div class="card-h"><h2>Busiest hours</h2><small>last 30 days</small></div>' + (Object.keys(hrs).length ? '<div class="hours">' + Array.from({ length: Math.ceil((cfg.salon.close - cfg.salon.open) / 60) }, (_, i) => Math.floor(cfg.salon.open / 60) + i).map(h => '<div title="' + fmtTime(h * 60) + ': ' + (hrs[h] || 0) + ' bookings"><i style="height:' + Math.round((hrs[h] || 0) / hMax * 100) + '%"></i><small>' + ((h % 12) || 12) + '</small></div>').join('') + '</div>' : '<p class="muted pad">Shows when you get busy once bookings come in.</p>') + '</section>' +
    '<section class="card span2"><div class="card-h"><h2>Team vs monthly target</h2><small>after disposables · tick = on pace for month end</small></div>' + staff.map(x => '<div class="tm"><div class="tm-n"><b>' + esc(x.s.name) + '</b><small>' + x.n + ' services · ' + inr(x.r) + ' net' + (x.s.target ? ' of ' + inr(x.s.target) : '') + '</small></div><div class="meter sm"><i style="width:' + x.p + '%"></i>' + (x.s.target && x.r ? '<u style="left:' + x.pp + '%" title="On pace for ' + inr(x.pace) + '"></u>' : '') + '</div><span class="tm-p">' + (x.s.target ? x.p + '%' : '—') + '</span></div>').join('') + '</section>' +
    '</div>' + '';
}

/* ---------- Settings ---------- */
function oDraft() { if (!O.draft) { const c = oCfg(); O.draft = JSON.parse(JSON.stringify({ salon: c.salon, staff: c.staff, services: c.services, rewards: c.rewards || DEFAULTS.rewards, pass: c.pass || DEFAULTS.pass, bundles: c.bundles || DEFAULTS.bundles, sheet: c.sheet || DEFAULTS.sheet })); O.dirty = false; } return O.draft; }
function timeOpts(sel, from, to) { let h = ''; for (let m = from; m <= to; m += 30) h += '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + fmtTime(m) + '</option>'; return h; }
function settingsHTML() {
  if (O.sample) return '<div class="empty"><div class="empty-ic">' + ic('gear', 28) + '</div><b>Settings are live-only</b><p>Switch back to live data to edit your menu, team and targets.</p><button class="btn btn-primary" data-act="o-sample-off">Back to live</button></div>';
  const d = oDraft();
  const svc = d.services.map((s, i) => ({ s, i })).sort((a, b) => (Object.keys(CATS).indexOf(a.s.cat) - Object.keys(CATS).indexOf(b.s.cat)));
  let lastCat = '';
  return '<div class="set-grid">' +
    '<section class="card"><div class="card-h"><h2>Salon</h2></div>' +
    '<label class="fld"><span>Salon name</span><input data-set="salon.name" value="' + esc(d.salon.name) + '" maxlength="40"></label>' +
    '<div class="two"><label class="fld"><span>Opens</span><select data-set="salon.open" data-num="1">' + timeOpts(d.salon.open, 360, 840) + '</select></label><label class="fld"><span>Closes</span><select data-set="salon.close" data-num="1">' + timeOpts(d.salon.close, 720, 1380) + '</select></label></div>' +
    '<label class="fld"><span>Monthly revenue target (₹)</span><input inputmode="numeric" data-set="salon.target" data-num="1" value="' + (d.salon.target || '') + '" placeholder="e.g. 400000"></label>' +
    '<label class="fld"><span>Google review link <em>(optional — added to the thank-you WhatsApp)</em></span><input data-set="salon.review" value="' + esc(d.salon.review || '') + '" placeholder="https://g.page/r/…" autocapitalize="off" spellcheck="false"></label>' +
    '<label class="fld"><span>Owner PIN (4 digits)</span><input inputmode="numeric" maxlength="4" data-set="salon.pin" value="' + esc(d.salon.pin) + '"></label></section>' +
    '<section class="card"><div class="card-h"><h2>Team</h2><small>' + d.staff.length + ' stylists · each can take one customer at a time</small></div>' +
    d.staff.map((s, i) => '<div class="trow"><input aria-label="Stylist name" data-set="staff.' + i + '.name" value="' + esc(s.name) + '" maxlength="24"><label class="mini"><span>Monthly target ₹</span><input inputmode="numeric" data-set="staff.' + i + '.target" data-num="1" value="' + (s.target || '') + '"></label><button class="icon-b" aria-label="Remove ' + esc(s.name) + '" data-act="o-rm-staff" data-arg="' + i + '">' + ic('trash', 18) + '</button></div>').join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-add-staff">' + ic('plus', 16) + ' Add stylist</button></section>' +
    '<section class="card"><div class="card-h"><h2>' + ic('coin', 20) + ' Coins</h2><small>customers see this on the booking page</small></div>' +
    '<div class="two"><label class="fld"><span>Coins per ₹100 spent</span><input inputmode="numeric" data-set="rewards.earnPer100" data-num="1" value="' + d.rewards.earnPer100 + '"></label><label class="fld"><span>1 coin = ₹</span><input inputmode="numeric" data-set="rewards.coinValue" data-num="1" value="' + d.rewards.coinValue + '"></label></div>' +
    '<div class="two"><label class="fld"><span>Max % of bill payable in coins</span><input inputmode="numeric" data-set="rewards.maxPct" data-num="1" value="' + d.rewards.maxPct + '"></label><label class="fld"><span>Minimum coins to use</span><input inputmode="numeric" data-set="rewards.minRedeem" data-num="1" value="' + d.rewards.minRedeem + '"></label></div>' +
    '<p class="fine left">Coins are earned when you mark a booking Done and can be used on the next booking.</p></section>' +
    '<section class="card"><div class="card-h"><h2>' + ic('star', 20) + ' Membership pass</h2><label class="sw"><input type="checkbox" data-set="pass.on" data-bool="1"' + (d.pass.on ? ' checked' : '') + '><i></i><span>' + (d.pass.on ? 'On' : 'Off') + '</span></label></div>' +
    '<label class="fld"><span>Pass name</span><input data-set="pass.name" value="' + esc(d.pass.name) + '" maxlength="30"></label>' +
    '<div class="two"><label class="fld"><span>Price ₹</span><input inputmode="numeric" data-set="pass.price" data-num="1" value="' + d.pass.price + '"></label><label class="fld"><span>Valid for (days)</span><input inputmode="numeric" data-set="pass.days" data-num="1" value="' + d.pass.days + '"></label></div>' +
    '<label class="fld"><span>Discount on every service (%)</span><input inputmode="numeric" data-set="pass.pct" data-num="1" value="' + d.pass.pct + '"></label>' +
    '<p class="fine left">Customer adds the pass to a booking and pays at the salon. It starts when you mark that booking Done.</p></section>' +
    '<section class="card span2"><div class="card-h"><h2>' + ic('gift', 20) + ' Bundles</h2><small>' + d.bundles.filter(b => b.on).length + ' live · auto-applied when a customer picks all the services</small></div>' +
    d.bundles.map((b, i) => { const sum = b.items.reduce((a, id) => a + ((d.services.find(s => s.id === id) || {}).price || 0), 0);
      return '<div class="brow' + (b.on ? '' : ' off') + '"><div class="brow-h"><input class="sn" aria-label="Bundle name" data-set="bundles.' + i + '.name" value="' + esc(b.name) + '" maxlength="32">' +
        '<label class="mini"><span>₹</span><input inputmode="numeric" data-set="bundles.' + i + '.price" data-num="1" value="' + b.price + '"></label>' +
        '<label class="sw"><input type="checkbox" data-set="bundles.' + i + '.on" data-bool="1"' + (b.on ? ' checked' : '') + '><i></i><span>' + (b.on ? 'On' : 'Off') + '</span></label>' +
        '<button class="icon-b" aria-label="Remove bundle" data-act="o-rm-bundle" data-arg="' + i + '">' + ic('trash', 18) + '</button></div>' +
        '<small class="b-sum">' + (b.items.length > 1 ? 'Separately ' + inr(sum) + ' → customer saves ' + inr(Math.max(0, sum - b.price)) : 'Pick at least 2 services') + '</small>' +
        '<details class="b-pick"><summary>Services in this bundle (' + b.items.length + ')</summary><div class="chips wrap">' + d.services.filter(s => s.on).map(s => '<button class="chip-b' + (b.items.includes(s.id) ? ' on' : '') + '" data-act="o-b-item" data-arg="' + i + '|' + esc(s.id) + '">' + esc(s.name) + '</button>').join('') + '</div></details></div>'; }).join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-add-bundle">' + ic('plus', 16) + ' Add bundle</button></section>' +
    '<section class="card span2 dp-card"><div class="card-h"><h2>' + ic('drop', 20) + ' Disposable costs</h2><small>taken off stylist revenue</small></div>' +
      '<p class="fine left">Gloves, wax strips, towels, sachets… set what each service uses up. You can still change the amount for any single visit when you tap “Done · collect”.</p>' +
      '<div class="dp-bulk"><label class="mini"><span>₹ per service</span><input inputmode="numeric" data-set="salon.disp" data-num="1" aria-label="Disposable cost per service in rupees" value="' + dispBase(d) + '"></label><button class="btn btn-ghost btn-sm" data-act="o-dp-apply">Set all services to this ₹ amount</button></div>' +
      '<details id="dp-fold" class="dp-fold"' + (O.dpOpen ? ' open' : '') + '><summary>Edit per service <small>' + d.services.length + ' services · average ₹' + Math.round(d.services.reduce((a, s) => a + dispOf(s, dispBase(d)), 0) / Math.max(1, d.services.length)) + '</small></summary>' +
      svc.map(x => { const s = x.s, i = x.i; return '<div class="dp-row' + (s.on ? '' : ' off') + '"><div class="dp-n"><b>' + esc(s.name) + '</b><small>' + inr(s.price) + ' · you keep ' + inr(Math.max(0, s.price - dispOf(s, dispBase(d)))) + '</small></div><label class="mini"><span>₹</span><input inputmode="numeric" aria-label="Disposables for ' + esc(s.name) + '" data-set="services.' + i + '.disp" data-num="1" value="' + dispOf(s, dispBase(d)) + '"></label></div>'; }).join('') + '</details></section>' +
    '<section class="card span2"><div class="card-h"><h2>' + ic('sheet', 20) + ' Google Sheet</h2><label class="sw"><input type="checkbox" data-set="sheet.on" data-bool="1"' + ((d.sheet || {}).on ? ' checked' : '') + '><i></i><span>' + ((d.sheet || {}).on ? 'On' : 'Off') + '</span></label></div>' +
      '<p class="fine left">Every booking and payment is copied into your own Google Sheet, live. Paste the link from the one-time setup below.</p>' +
      '<label class="fld"><span>Sheet link (Apps Script web app)</span><input data-set="sheet.url" value="' + esc((d.sheet || {}).url || '') + '" placeholder="https://script.google.com/macros/s/…/exec" autocapitalize="off" spellcheck="false"></label>' +
      '<div class="gs-act"><button class="btn btn-ghost btn-sm" data-act="o-gs-test">Send a test row</button><button class="btn btn-ghost btn-sm" data-act="o-gs-all">Send all bookings now</button></div>' +
      '<p class="gs-msg' + (O.gsMsg && !O.gsMsg.ok ? ' bad' : '') + '" id="gs-msg">' + (O.gsMsg ? esc(O.gsMsg.t) : (O.dirty ? 'Save changes first, then test.' : '')) + '</p>' +
      '<details id="gs-help"' + (O.gsHelp ? ' open' : '') + '><summary>One-time setup (2 minutes)</summary><ol class="how gs-how"><li><b>Open your Google Sheet</b><span>Extensions → Apps Script. Delete everything in the editor.</span></li><li><b>Paste this script</b><span><button class="btn btn-ghost btn-xs" data-act="o-gs-copy">Copy script</button></span></li><li><b>Deploy</b><span>Deploy → New deployment → type “Web app” → Execute as <i>Me</i> → Who has access <i>Anyone</i> → Deploy. Allow access when asked.</span></li><li><b>Paste the “Web app” link above</b><span>Turn the switch on, tap Save, then “Send a test row”.</span></li></ol><pre class="gs-code" id="gs-code">' + esc(GS_SCRIPT) + '</pre></details></section>' +
    '<details class="card fold-card span2" id="svc-fold"' + (O.svcOpen ? ' open' : '') + '><summary><h2>Services &amp; prices</h2><small>' + d.services.filter(s => s.on).length + ' of ' + d.services.length + ' shown to customers</small></summary>' +
    svc.map(x => { const s = x.s, i = x.i, head = s.cat !== lastCat ? '<h3 class="cat-h">' + esc(CATS[s.cat] || s.cat) + '</h3>' : ''; lastCat = s.cat;
      return head + '<div class="srow' + (s.on ? '' : ' off') + '"><input class="sn" aria-label="Service name" data-set="services.' + i + '.name" value="' + esc(s.name) + '" maxlength="48">' +
        '<label class="mini"><span>₹</span><input inputmode="numeric" data-set="services.' + i + '.price" data-num="1" value="' + s.price + '"></label>' +
        '<label class="mini"><span>min</span><input inputmode="numeric" data-set="services.' + i + '.mins" data-num="1" value="' + s.mins + '"></label>' +
        '<select aria-label="For" data-set="services.' + i + '.g"><option value="w"' + (s.g === 'w' ? ' selected' : '') + '>Women</option><option value="m"' + (s.g === 'm' ? ' selected' : '') + '>Men</option><option value="u"' + (s.g === 'u' ? ' selected' : '') + '>Both</option></select>' +
        '<label class="sw"><input type="checkbox" data-set="services.' + i + '.on" data-bool="1"' + (s.on ? ' checked' : '') + '><i></i><span>' + (s.on ? 'On' : 'Off') + '</span></label></div>'; }).join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-add-svc">' + ic('plus', 16) + ' Add service</button></details>' +
    '</div><div class="savebar' + (O.dirty ? ' show' : '') + '" id="savebar"><span>Unsaved changes</span><button class="btn btn-ghost btn-sm" data-act="o-discard">Discard</button><button class="btn btn-primary" data-act="o-save">' + (O.saving ? 'Saving…' : 'Save changes') + '</button></div>' +
    '<div class="center pad"><button class="btn btn-ghost btn-sm" data-act="o-csv">' + ic('download', 16) + ' Download all bookings (backup CSV)</button></div>' +
    '<section class="card danger-zone"><div class="card-h"><h2>Danger zone</h2></div><p class="muted">Clears every booking, customer record, coin and pass from the live app. A safety copy stays in the database, but it can’t be restored from here. You’ll be asked twice before anything happens.</p><button class="btn btn-ghost btn-sm danger" data-act="o-wipe">' + ic('x', 14) + ' Clear all data…</button></section>' +
    '<div class="center pad"><button class="linkb" data-act="o-logout">Sign out</button></div>';
}
const GS_SCRIPT = `function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var head = ['Booking ID','Date','Time','Customer','Phone','Services','Stylist','Status','Total','Collected','Disposables','Net','Paid by','Coins earned','Created'];
  if (sh.getLastRow() === 0) { sh.appendRow(head); sh.setFrozenRows(1); }
  var ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  (d.rows || []).forEach(function (r) {
    var i = ids.indexOf(r[0]);
    if (i >= 0) sh.getRange(i + 2, 1, 1, r.length).setValues([r]);
    else { sh.appendRow(r); ids.push(r[0]); }
  });
  return ContentService.createTextOutput('ok');
}`;
function setPath(obj, path, val) { const p = path.split('.'); let o = obj; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = val; }

/* ---------- modals ---------- */
function modalHTML() {
  const m = O.modal; if (!m) return '';
  if (m.type === 'collect') { const b = O.sample ? O.sdata.map.get(m.id) : O.live.get(m.id); if (!b) return '';
    return '<div class="modal-bg" data-act="o-close"><div class="modal" role="dialog" aria-label="Collect payment" data-stop="1"><h2>Collect ' + esc(b.name.split(' ')[0]) + '’s payment</h2><p class="muted">Record what the customer paid at the salon. No payment is taken through this app.</p>' +
      '<label class="fld"><span>Amount collected (₹)</span><input id="m-amt" inputmode="numeric" value="' + b.total + '"></label><label class="fld"><span>Disposables used (₹)</span><input id="m-disp" inputmode="numeric" value="' + bookingDisp(oCfg(), b.items) + '"></label><p class="hint" id="m-net">' + modalNet(b.total, bookingDisp(oCfg(), b.items)) + '</p><div class="fld"><span>Paid by</span><div class="chips">' + ['cash', 'upi', 'card'].map(x => '<button class="chip-b' + (m.method === x ? ' on' : '') + '" data-act="o-method" data-arg="' + x + '">' + x.toUpperCase() + '</button>').join('') + '</div></div>' +
      '<div class="m-act"><button class="btn btn-ghost" data-act="o-close">Cancel</button><button class="btn btn-primary" data-act="o-done" data-arg="' + esc(b.id) + '">Mark done</button></div></div></div>'; }
  if (m.type === 'add') { const a = O.add, t = nowIST().date, cfg = oCfg(), days = Array.from({ length: 8 }, (_, i) => addDays(t, i));
    const picked = cfg.services.filter(s => a.sel.has(s.id)), mins = picked.reduce((x, s) => x + s.mins, 0), total = picked.reduce((x, s) => x + s.price, 0), slots = addSlots(a.date, mins || 30, a.staff);
    return '<div class="modal-bg" data-act="o-close"><div class="modal wide" role="dialog" aria-label="Add booking" data-stop="1"><h2>Add a booking</h2><p class="muted">For walk-ins and phone calls — it is confirmed straight away.</p>' +
      '<div class="two"><label class="fld"><span>Name</span><input id="a-name" value="' + esc(a.name) + '" maxlength="40"></label><label class="fld"><span>Mobile</span><input id="a-phone" inputmode="numeric" maxlength="10" value="' + esc(a.phone) + '"></label></div>' +
      '<div class="fld"><span>Services <em>' + (picked.length ? picked.length + ' · ' + dur(mins) + ' · ' + inr(total) : '') + '</em></span><div class="pick-list">' + cfg.services.filter(s => s.on).map(s => '<label class="pk' + (a.sel.has(s.id) ? ' on' : '') + '"><input type="checkbox" data-act="o-a-svc" data-arg="' + esc(s.id) + '"' + (a.sel.has(s.id) ? ' checked' : '') + '><span>' + esc(s.name) + '</span><small>' + inr(s.price) + '</small></label>').join('') + '</div></div>' +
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
function oRefreshModal() { const host = $('#modal-host'); if (host) host.innerHTML = modalHTML(); else renderOwner(); }

/* ---------- actions ---------- */
async function oStatus(id, status, extra) {
  if (O.sample) { const b = O.sdata.map.get(id); if (!b) return null; Object.assign(b, { status, updated: Date.now() }, extra || {}); if (status === 'done' && b.collected == null) b.collected = b.total; if (status === 'done' && b.disp == null) b.disp = bookingDisp(O.sdata.cfg, b.items); if (status === 'confirmed' && !b.staff) b.staff = (extra && extra.staff) || b.pref || null; return b; }
  const d = await api('/api/owner/status', { pin: O.pin, body: Object.assign({ id, status }, extra || {}) });
  O.live.set(d.booking.id, d.booking); if (d.booking.updated > O.since) O.since = d.booking.updated; return d.booking;
}
async function ownerAct(a, arg, el) {
  if (a === 'o-login') { oLogin(); return true; }
  if (a === 'o-sample-login' || a === 'o-sample-on') { startSample(); return true; }
  if (a === 'o-sample-off') { O.sample = false; O.sdata = null; O.draft = null; if (!O.authed) renderLogin(); else { oPoll(); renderOwner(); } return true; }
  if (a === 'o-tab') { O.tab = arg; if (arg !== 'settings') { O.draft = null; O.dirty = false; } history.replaceState(null, '', '#/owner/' + arg); renderOwner(); window.scrollTo(0, 0); return true; }
  if (a === 'o-day') { O.calDate = arg; renderOwner(); return true; }
  if (a === 'o-open-req') { O.tab = 'today'; renderOwner(); const c = $('#rq-' + arg); if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); } return true; }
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
  if (a === 'o-collect') { O.modal = { type: 'collect', id: arg, method: 'cash' }; renderOwner(); return true; }
  if (a === 'o-method') { O.modal.method = arg; oRefreshModal(); return true; }
  if (a === 'o-done') {
    const amt = Math.round(+(($('#m-amt') || {}).value) || 0), dsp = Math.min(amt, Math.round(+(($('#m-disp') || {}).value) || 0));
    try { await oStatus(arg, 'done', { collected: amt, disp: dsp, method: O.modal.method }); O.modal = null; toast('Done — ' + inr(amt) + ' recorded', 'good', 7000, { act: 'o-wa-thanks', arg: arg, label: 'Thank on WhatsApp' }); renderOwner(); } catch (e) { toast(e.message, 'bad', 5000); }
    return true;
  }
  if (a === 'o-noshow') { try { await oStatus(arg, 'noshow'); toast('Marked as no-show', 'info'); renderOwner(); } catch (e) { toast(e.message, 'bad'); } return true; }
  if (a === 'o-close') { O.modal = null; renderOwner(); return true; }
  if (a === 'o-add') { const t = nowIST().date; O.add = { name: '', phone: '', sel: new Set(), date: O.calDate && O.calDate >= t ? O.calDate : t, time: null, staff: '', err: '' }; O.modal = { type: 'add' }; renderOwner(); return true; }
  if (a === 'o-a-save') {
    const x = O.add; x.name = ($('#a-name') || {}).value || x.name; x.phone = ($('#a-phone') || {}).value || x.phone;
    if (O.sample) { toast('Sample view — switch to live to add real bookings.', 'info'); return true; }
    try { const d = await api('/api/owner/book', { pin: O.pin, body: { name: x.name, phone: x.phone, items: Array.from(x.sel), date: x.date, start: x.time, staff: x.staff || undefined } }); O.live.set(d.booking.id, d.booking); if (d.booking.updated > O.since) O.since = d.booking.updated; O.modal = null; O.calDate = d.booking.date; toast('Booking added', 'good'); renderOwner(); }
    catch (e) { x.err = e.message; oRefreshModal(); }
    return true;
  }
  if (a === 'o-cx-open') { O.cx.open = O.cx.open === arg ? '' : arg; renderOwner(); return true; }
  if (a === 'o-cx-seg') { O.cx.seg = arg; O.cx.open = ''; renderOwner(); return true; }
  if (a === 'o-csv') { oCsv(); return true; }
  if (a === 'o-csv-cust') { oCustomersCsv(); return true; }
  if (a === 'o-logout') { O.authed = false; O.pin = ''; lsDel('lr.pin'); clearInterval(pollT); O.live = new Map(); O.draft = null; renderLogin(); return true; }
  /* settings */
  if (a === 'o-add-staff') { oDraft().staff.push({ id: 's' + Date.now().toString(36), name: 'New stylist', target: 100000 }); O.dirty = true; renderOwner(); return true; }
  if (a === 'o-rm-staff') { const d = oDraft(); if (d.staff.length > 1) { d.staff.splice(+arg, 1); O.dirty = true; renderOwner(); } else toast('Keep at least one stylist.', 'info'); return true; }
  if (a === 'o-dp-apply') { const d = oDraft(), amt = Math.round(+d.salon.disp); if (!(amt >= 0 && amt <= 5000)) { toast('Enter an amount in rupees between 0 and 5000.', 'bad'); return true; } d.services.forEach(s => { s.disp = amt; }); O.dirty = true; O.dpOpen = true; renderOwner(); toast('Every service now uses ' + inr(amt) + ' of supplies — tap Save to keep it.', 'good', 4200); return true; }
  if (a === 'o-gs-copy') { try { await navigator.clipboard.writeText(GS_SCRIPT); toast('Script copied', 'good'); } catch (e) { const c = $('#gs-code'); if (c) { const r = document.createRange(); r.selectNodeContents(c); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } toast('Select & copy the script below', ''); } return true; }
  if (a === 'o-gs-test' || a === 'o-gs-all') {
    if (O.dirty) { O.gsMsg = { ok: false, t: 'Tap Save first, then test.' }; renderOwner(); return true; }
    O.gsMsg = { ok: true, t: 'Sending…' }; const m = $('#gs-msg'); if (m) m.textContent = 'Sending…';
    try { const r = await api('/api/owner/sheet', { pin: O.pin, body: { mode: a === 'o-gs-all' ? 'all' : 'test' } }); O.gsMsg = r.ok ? { ok: true, t: 'Done ✓ ' + r.n + (r.n === 1 ? ' row' : ' rows') + ' sent — check your sheet.' } : { ok: false, t: r.error || 'The sheet did not accept it.' }; } catch (e) { O.gsMsg = { ok: false, t: e.message }; }
    renderOwner(); return true;
  }
  if (a === 'o-add-svc') { oDraft().services.push({ id: 'x' + Date.now().toString(36), name: 'New service', cat: 'hair', g: 'u', mins: 30, price: 500, disp: dispBase(oDraft()), on: true }); O.dirty = true; renderOwner(); const rows = $$('.srow .sn'); if (rows.length) { const last = rows[rows.length - 1]; last.focus(); last.select(); } return true; }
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
    try { const r = await api('/api/owner/config', { pin: O.pin, body: { salon: d.salon, staff: d.staff, services: d.services, rewards: d.rewards, pass: d.pass, bundles: d.bundles, sheet: d.sheet } }); O.cfg = r.config; O.cfgv = r.config.v; if (/^\d{4}$/.test(d.salon.pin)) { O.pin = d.salon.pin; lsSet('lr.pin', O.pin); } O.draft = null; O.dirty = false; O.saving = false; toast('Saved — customers see the changes now.', 'good'); }
    catch (e) { O.saving = false; toast(e.message, 'bad', 5000); }
    renderOwner(); return true;
  }
  return false;
}
function ownerClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return false;
  const a = el.getAttribute('data-act'); if (!a.startsWith('o-')) return false;
  if (el.classList.contains('modal-bg') && e.target.closest('[data-stop]')) return true;     // click inside the dialog
  if (['o-pick', 'o-a-svc', 'o-a-date', 'o-a-time', 'o-a-staff', 'o-cx-sort'].includes(a)) return false;   // handled on change
  ownerAct(a, el.getAttribute('data-arg'), el); return true;
}
function ownerChange(e) {
  const t = e.target, a = t.getAttribute && t.getAttribute('data-act');
  if (a === 'o-pick') { O.pick[t.getAttribute('data-arg')] = t.value; return; }
  if (a === 'o-cx-sort') { O.cx.sort = t.value; renderOwner(); return; }
  if (a === 'o-a-svc') { const id = t.getAttribute('data-arg'); t.checked ? O.add.sel.add(id) : O.add.sel.delete(id); O.add.time = null; oRefreshModal(); return; }
  if (a === 'o-a-date') { O.add.date = t.value; O.add.time = null; oRefreshModal(); return; }
  if (a === 'o-a-time') { O.add.time = +t.value; return; }
  if (a === 'o-a-staff') { O.add.staff = t.value; O.add.time = null; oRefreshModal(); return; }
  if (t.hasAttribute && t.hasAttribute('data-set')) {
    const v = t.hasAttribute('data-bool') ? t.checked : t.hasAttribute('data-num') ? (t.value === '' ? 0 : +t.value) : t.value;
    setPath(oDraft(), t.getAttribute('data-set'), v); O.dirty = true; const sb = $('#savebar'); if (sb) sb.classList.add('show');
    if (t.hasAttribute('data-bool')) { const row = t.closest('.srow'); if (row) { row.classList.toggle('off', !v); const sp = t.parentNode.querySelector('span'); if (sp) sp.textContent = v ? 'On' : 'Off'; } }
    if (t.getAttribute('data-set') === 'salon.open' || t.getAttribute('data-set') === 'salon.close') renderOwner();
  }
}
function ownerInput(e) {
  const t = e.target;
  if (t.hasAttribute && t.hasAttribute('data-set') && t.tagName === 'INPUT' && t.type !== 'checkbox') {
    if (t.hasAttribute('data-num')) t.value = t.value.replace(/\D/g, '');
    if (t.getAttribute('data-set') === 'salon.pin') t.value = t.value.replace(/\D/g, '').slice(0, 4);
    const v = t.hasAttribute('data-num') ? (t.value === '' ? 0 : +t.value) : t.value; setPath(oDraft(), t.getAttribute('data-set'), v); O.dirty = true; const sb = $('#savebar'); if (sb) sb.classList.add('show');
  }
  if (t.id === 'm-amt' || t.id === 'm-disp') { t.value = t.value.replace(/\D/g, ''); const n = $('#m-net'); if (n) n.innerHTML = modalNet(+($('#m-amt') || {}).value || 0, +($('#m-disp') || {}).value || 0); }
  if (t.id === 'wipe-t' || t.id === 'wipe-p') { if (t.id === 'wipe-p') t.value = t.value.replace(/\D/g, '').slice(0, 4); const go = $('#wipe-go'); if (go) go.disabled = !((($('#wipe-t') || {}).value || '').trim() === 'DELETE' && (($('#wipe-p') || {}).value || '') === O.pin); return; }
  if (t.id === 'cx-q') { O.cx.q = t.value; const l = $('#cx-list'); if (l) l.innerHTML = cxListHTML(); return; }
  if (t.id === 'pin') t.value = t.value.replace(/\D/g, '').slice(0, 4);
  if (t.id === 'a-name' && O.add) O.add.name = t.value; if (t.id === 'a-phone' && O.add) { t.value = t.value.replace(/\D/g, '').slice(0, 10); O.add.phone = t.value; }
}
/* ---------- Customers tab ---------- */
const CX_SEG = [['all', 'All'], ['Regular', 'Regulars'], ['Returning', 'Returning'], ['New', 'New'], ['Lapsed', 'Lapsed']];
const CX_SORT = [['recent', 'Recent'], ['spent', 'Top spenders'], ['visits', 'Most visits'], ['name', 'A–Z']];
const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
function cxFiltered(all) {
  const q = (O.cx.q || '').trim().toLowerCase(), qd = q.replace(/\D/g, '');
  let l = all.filter(c => (O.cx.seg === 'all' || c.seg === O.cx.seg) && (!q || c.name.toLowerCase().includes(q) || (qd && c.phone.includes(qd))));
  const by = { recent: (a, b) => (b.last || '0') < (a.last || '0') ? -1 : (b.last || '0') > (a.last || '0') ? 1 : (b.first < a.first ? -1 : 1), spent: (a, b) => b.spent - a.spent, visits: (a, b) => b.visits - a.visits || b.spent - a.spent, name: (a, b) => a.name.localeCompare(b.name) };
  return l.sort(by[O.cx.sort] || by.recent);
}
function cxMiss(c) { const s = oCfg().salon.name, f = c.name.split(' ')[0]; return 'Hi ' + f + ', it’s ' + s + ' ❤️ it’s been a little while' + (c.since ? ' (' + c.since + ' days!)' : '') + ' and we’d love to see you again.' + (c.favSvc[0] ? ' Your usual ' + c.favSvc[0] + ' is waiting for you.' : '') + (c.coins ? '\n\n🎁 You still have ' + c.coins + ' coins in your wallet — worth ₹' + c.coins * ((oCfg().rewards || {}).coinValue || 1) + ' off.' : '') + '\n\nPick a slot in 30 seconds: ' + location.origin + '\n\n— Team ' + s; }
function cxRow(c) {
  const open = O.cx.open === c.phone, pill = '<span class="seg seg-' + c.seg.replace(/\W/g, '').toLowerCase() + '">' + c.seg + '</span>';
  return '<article class="cx' + (open ? ' open' : '') + '"><button class="cx-h" data-act="o-cx-open" data-arg="' + esc(c.phone) + '" aria-expanded="' + open + '"><span class="mono sm">' + esc(initials(c.name)) + '</span>' +
    '<span class="cx-m"><b>' + esc(c.name) + '</b>' + pill + '<small>' + esc(c.phone) + '</small></span><span class="cx-s"><b>' + inr(c.spent) + '</b><small>' + c.visits + (c.visits === 1 ? ' visit' : ' visits') + (c.since != null ? ' · ' + (c.since === 0 ? 'today' : c.since + ' d ago') : '') + '</small></span>' + ic('chev', 16) + '</button>' +
    (open ? '<div class="cx-d"><div class="cx-grid"><div><small>Average bill</small><b>' + (c.visits ? inr(c.avg) : '—') + '</b></div><div><small>Coins</small><b>' + c.coins + '</b></div><div><small>Next visit</small><b>' + (c.next ? relDay(c.next) : '—') + '</b></div><div><small>Customer since</small><b>' + longDay(c.first).replace(/^\w+, /, '') + '</b></div></div>' +
      (c.favSvc.length ? '<p class="cx-f"><small>Loves</small> ' + esc(c.favSvc.join(' · ')) + (c.favStaff ? ' <small>· with</small> ' + esc(c.favStaff) : '') + '</p>' : '') +
      (c.noshow || c.cancelled ? '<p class="cx-f"><small>' + (c.noshow ? c.noshow + ' no-show' + (c.noshow > 1 ? 's' : '') : '') + (c.noshow && c.cancelled ? ' · ' : '') + (c.cancelled ? c.cancelled + ' cancelled' : '') + '</small></p>' : '') +
      '<div class="cx-hist">' + c.hist.slice().reverse().slice(0, 6).map(b => '<div><span>' + relDay(b.date) + '</span><em>' + esc(itemsText(b)) + '</em>' + chip(b.status) + '<b>' + (b.status === 'done' ? inr(b.collected) : inr(b.total)) + '</b></div>').join('') + (c.hist.length > 6 ? '<small class="muted">+ ' + (c.hist.length - 6) + ' earlier</small>' : '') + '</div>' +
      '<div class="sch-a"><a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, cxMiss(c))) + '">' + ic('wa', 14) + ' WhatsApp</a><a class="btn btn-ghost btn-sm" href="tel:+91' + esc(c.phone) + '">' + ic('phone', 14) + ' Call</a><button class="btn btn-ghost btn-sm" data-act="o-cx-pin" data-arg="' + esc(c.phone) + '">' + ic('lock', 14) + ' Reset wallet PIN</button></div></div>' : '') + '</article>';
}
function cxListHTML() {
  const l = cxFiltered(oCustomers());
  return l.length ? l.slice(0, 200).map(cxRow).join('') + (l.length > 200 ? '<p class="muted center pad">Showing 200 of ' + l.length + ' — search to narrow down, or export for the full list.</p>' : '') : '<div class="empty sm"><div class="empty-ic">' + ic('user', 24) + '</div><b>No customers found</b><p>Try another search or filter.</p></div>';
}
function customersHTML() {
  const all = oCustomers(), t = nowIST().date, mon = t.slice(0, 7);
  const rep = all.filter(c => c.visits >= 2).length, fresh = all.filter(c => c.first.slice(0, 7) === mon).length, ltv = all.filter(c => c.visits).length ? Math.round(all.reduce((a, c) => a + c.spent, 0) / all.filter(c => c.visits).length) : 0;
  return '<div class="cx-top"><div><span class="eyebrow">Your clientele</span><h2 class="cx-title">Customers</h2></div>' + (O.sample ? '' : '<button class="btn btn-primary" data-act="o-csv-cust">' + ic('download', 16) + ' Export customers</button>') + '</div>' +
    '<div class="cx-kpis">' + kpi('Total customers', all.length, '') + kpi('Repeat clients', rep, all.length ? Math.round(rep / all.length * 100) + '% come back' : '') + kpi('New this month', fresh, '') + kpi('Avg lifetime value', inr(ltv), 'per client') + '</div>' +
    '<div class="cx-bar"><label class="cx-q">' + ic('search', 16) + '<input id="cx-q" type="search" placeholder="Search name or number" autocomplete="off" value="' + esc(O.cx.q || '') + '" aria-label="Search customers"></label>' +
    '<div class="cx-chips" role="tablist">' + CX_SEG.map(x => '<button class="chip-b' + (O.cx.seg === x[0] ? ' on' : '') + '" data-act="o-cx-seg" data-arg="' + x[0] + '">' + x[1] + (x[0] === 'all' ? '' : ' <i>' + all.filter(c => c.seg === x[0]).length + '</i>') + '</button>').join('') + '</div>' +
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
    c.since = since; c.coins = Math.max(0, c.earned - c.used); c.avg = c.visits ? Math.round(c.spent / c.visits) : 0; c.favSvc = top(c.svc).slice(0, 3); c.favStaff = oStaff(top(c.staff)[0]) || '';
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
