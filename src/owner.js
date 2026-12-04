/* =====================================================================
   OWNER DASHBOARD · Overview · Appointments · Team · Targets & projection
   ===================================================================== */

const O = { tab: 'overview', scope: 'today', q: '', status: 'all', limit: 15, tm: 'this', drawer: null, collect: null, editStaff: null, wi: { extra: 0, ticket: 0 } };
const OPRIMARY = ['overview', 'appointments', 'team', 'inventory'];
const OTABS = [['overview', 'Overview', 'grid'], ['appointments', 'Bookings', 'list'], ['team', 'Team', 'users'], ['inventory', 'Stock', 'box'], ['billing', 'Billing', 'receipt'], ['rewards', 'Rewards', 'gift'], ['targets', 'Targets', 'target'], ['settings', 'Settings', 'sliders']];

const TONE_ICON = { ahead: 'trendUp', on: 'checkCircle', warn: 'alert', bad: 'trendDown' };
function toneOf(ratio, lowerBetter) {
  if (lowerBetter) return ratio <= 1 ? 'ahead' : ratio <= 1.3 ? 'warn' : 'bad';
  return ratio >= 1 ? 'ahead' : ratio >= 0.94 ? 'on' : ratio >= 0.85 ? 'warn' : 'bad';
}
const TONE_LABEL = { ahead: 'Ahead', on: 'On track', warn: 'Slightly behind', bad: 'Behind' };
function toneChip(t, label) { return '<span class="chip ' + (t === 'ahead' || t === 'on' ? 'good' : t) + '">' + ic(TONE_ICON[t], 14) + (label || TONE_LABEL[t]) + '</span>'; }
function fmtPhone(p) { return '+91 ' + p.slice(0, 5) + ' ' + p.slice(5); }
function greeting() { return S.clock < 720 ? 'Good morning' : S.clock < 1020 ? 'Good afternoon' : 'Good evening'; }

/* ---------- shell ---------- */
function renderOwner(opts) {
  opts = opts || {};
  const root = $('#view'), sy = window.scrollY, p = projection();
  let content;
  if (O.tab === 'overview') content = ovHTML(p);
  else if (O.tab === 'appointments') content = apHTML();
  else if (O.tab === 'team') content = teamHTML(p);
  else if (O.tab === 'inventory') content = inventoryHTML();
  else if (O.tab === 'billing') content = billingHTML();
  else if (O.tab === 'rewards') content = rewardsHTML();
  else if (O.tab === 'settings') content = settingsHTML();
  else if (O.tab === 'more') content = moreHTML();
  else content = targetsHTML(p);
  const titles = {
    overview: [greeting() + ', owner', 'Here is how ' + SALON.name + ' is doing · ' + dayLong(S.today)],
    appointments: ['Bookings', 'Everyone who booked — when, with whom, and what has been collected'],
    team: ['Team performance', 'Work done by each employee this month against their monthly target'],
    targets: ['Targets & projection', 'Where the business stands against the targets you set'],
    more: ['More', 'Billing, rewards, targets and settings'],
    inventory: ['Inventory', 'Products, stock used by each service and low-stock alerts'],
    billing: ['Billing & invoices', 'Every invoice number, GST and payment — export to your Google Sheet'],
    rewards: ['Rewards, passes & offers', 'What customers earn and redeem — every rule is yours to edit'],
    settings: ['Settings', 'You control every rule: prices, costs, commission slabs, policies and integrations']
  }[O.tab];
  const moreOn = O.tab === 'more' || !OPRIMARY.includes(O.tab);
  const nav = OTABS.map(t => '<button class="ni' + (OPRIMARY.includes(t[0]) ? '' : ' sec') + (O.tab === t[0] ? ' on' : '') + '" data-act="tab:' + t[0] + '" aria-current="' + (O.tab === t[0]) + '">' + ic(t[2], 22) + '<span>' + t[1] + '</span>' +
    (t[0] === 'appointments' && UI.unread ? '<em class="bdg">' + UI.unread + '</em>' : '') + '</button>').join('') +
    '<button class="ni more-btn' + (moreOn ? ' on' : '') + '" data-act="tab:more" aria-current="' + moreOn + '">' + ic('more', 22) + '<span>More</span></button>';
  root.innerHTML = '<div class="own"><nav class="own-nav" aria-label="Owner sections"><div class="own-brand"><span class="mono">LR</span><div><b>' + SALON.name + '</b><small>Owner dashboard</small></div></div>' + nav +
    '<div class="own-clock">' + ic('clock', 16) + '<div><small>Demo time</small><b>' + fmtTime(S.clock) + '</b></div></div></nav>' +
    '<section class="own-main"><header class="own-head"><div><h1>' + esc(titles[0]) + '</h1><p>' + esc(titles[1]) + '</p></div>' +
    '<div class="own-act"><button class="btn btn-ghost btn-sm" data-act="sim">' + ic('plus', 16) + 'Simulate a booking</button></div></header>' + content + '</section></div>' +
    (O.drawer ? drawerHTML() : '') + modalHTML();
  drawCharts();
  if (opts.top) window.scrollTo({ top: 0, behavior: 'auto' }); else window.scrollTo({ top: sy, behavior: 'auto' });
}

O.open = {};
function card(title, body, o) {
  o = o || {};
  if (o.fold) return '<details class="card cd fold ' + (o.cls || '') + '" data-ft="' + esc(title) + '"' + (o.open || O.open[title] ? ' open' : '') + '><summary><span><b>' + title + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span>' + ic('chevD', 18) + '</summary><div class="fold-b">' + body + '</div></details>';
  return '<section class="card cd ' + (o.cls || '') + '"><header class="cd-h"><div><h2>' + title + '</h2>' + (o.sub ? '<p>' + o.sub + '</p>' : '') + '</div>' + (o.right || '') + '</header>' + body + '</section>';
}
function deltaChip(cur, prev, mode, label) {
  if (!prev) return '';
  const d = mode === 'pp' ? cur - prev : (cur - prev) / prev * 100;
  const up = d >= 0, cls = Math.abs(d) < 0.5 ? 'flat' : up ? 'up' : 'down';
  return '<span class="dl ' + cls + '">' + ic(up ? 'trendUp' : 'trendDown', 13) + (up ? '+' : '') + (Math.round(d * 10) / 10) + (mode === 'pp' ? ' pts' : '%') + ' <i>vs ' + label + '</i></span>';
}
function kpi(label, value, sub, extra) { return '<div class="kpi"><div class="kpi-l">' + label + '</div><div class="kpi-v">' + value + '</div><div class="kpi-s">' + sub + '</div>' + (extra || '') + '</div>'; }

/* =====================================================================
   OVERVIEW
   ===================================================================== */
function ovParts(p) {
  const A = agg(), ms = p.ms, lm = monthStats(addMonths(p.ym, -1)), lmLabel = MON[+addMonths(p.ym, -1).slice(5, 7) - 1];
  const pct = p.target ? p.rev / p.target * 100 : 0;
  const tone = p.status;

  /* hero */
  const hero = '<section class="card hero-t"><div class="ht-top"><div><p class="eyebrow">' + monthName(p.ym) + ' revenue · month to date</p><div class="hero-fig">' + inr(p.rev) + '</div>' +
    '<p class="ht-sub">of <b>' + inr(p.target) + '</b> target · <b>' + pctStr(pct, 1) + '</b> achieved · ' + plural(p.D - p.dayNum, 'day') + ' left after today</p></div>' +
    '<div class="ht-status ' + tone + '">' + ic(TONE_ICON[tone] || 'checkCircle', 22) + '<div><b>' + p.label + '</b><small>Projected ' + inr(p.projected) + ' · ' + pctStr(p.projPct, 0) + ' of target</small></div></div></div>' +
    '<div class="hmeter" role="img" aria-label="' + pctStr(pct) + ' of target collected"><span class="hm-proj" style="width:' + clamp(p.projected / p.target * 100, 0, 100) + '%"></span><span class="hm-fill" style="width:' + clamp(pct, 0, 100) + '%"></span><span class="hm-tick" style="left:' + clamp(p.elapsed * 100, 0, 100) + '%"></span></div>' +
    '<div class="hm-legend"><span><i class="sw act"></i>Revenue so far</span><span><i class="sw proj"></i>Projected month-end</span><span><i class="sw tick"></i>Where you should be today (' + inrShort(p.pace) + ')</span></div>' +
    '<div class="ht-grid"><div><small>Gap to target</small><b>' + inr(p.gap) + '</b></div><div><small>Needed per day from here</small><b>' + inrShort(p.need) + '</b><em>vs ' + inrShort(p.avg14) + ' recent avg</em></div>' +
    '<div><small>Projected month-end</small><b>' + inr(p.projected) + '</b><em>' + (p.projected >= p.target ? '+' + inrShort(p.projected - p.target) + ' over' : inrShort(p.target - p.projected) + ' short') + '</em></div>' +
    '<div><small>Booked ahead (rest of month)</small><b>' + inrShort(p.pipeFuture + p.pipeToday) + '</b><em>already confirmed</em></div></div></section>';

  /* today */
  const tb = bookingsOn(S.today).filter(b => b.status !== 'cancelled');
  let done = 0, inSvc = 0, upc = 0, collected = 0, pending = 0, toCome = 0;
  tb.forEach(b => {
    const st = statusOf(b);
    if (st === 'completed') { done++; if (b.pay.status === 'paid') collected += b.total; else pending += b.total; }
    else if (st === 'inservice') { inSvc++; toCome += b.total; } else if (st === 'upcoming') { upc++; toCome += b.total; }
  });
  const series = f => { const o = []; for (let i = 13; i >= 0; i--) o.push(f(A.get(addDays(S.today, -i)))); return o; };
  const kpis = '<div class="kpis">' +
    kpi('Today’s appointments', tb.length, done + ' done · ' + inSvc + ' in chair · ' + upc + ' to come', '<div class="kpi-sp">' + sparkline(series(o => o.appts + o.pipeN)) + '</div>') +
    kpi('Collected today', inr(collected), (pending ? '<b class="warn-t">' + inr(pending) + ' to collect at desk</b> · ' : '') + inrShort(toCome) + ' still to come', '<div class="kpi-sp">' + sparkline(series(o => o.coll)) + '</div>') +
    kpi('Average ticket', inr(ms.avgTicket), 'Target ' + inr(S.targets.ticket), deltaChip(ms.avgTicket, lm.avgTicket, 'pct', lmLabel)) +
    kpi('Chair utilisation', pctStr(ms.util, 0), 'Target ' + S.targets.util + '% of staff hours', deltaChip(ms.util, lm.util, 'pp', lmLabel)) +
    kpi('Repeat clients', pctStr(ms.repeatPct, 0), ms.newN + ' new clients this month', deltaChip(ms.repeatPct, lm.repeatPct, 'pp', lmLabel)) +
    kpi('Drink pre-orders', ms.bevN, pctStr(ms.bevAttach, 0) + ' of visits · ' + inr(ms.bevRev), deltaChip(ms.bevAttach, lm.bevAttach, 'pp', lmLabel)) + '</div>';

  /* charts */
  const cumCard = card('Revenue vs target path', chartSlot('cum', { type: 'cum', p }) +
    '<div class="legend lg"><span><i class="ln act"></i>Actual</span><span><i class="ln proj"></i>Projected</span><span><i class="ln tgt"></i>Target pace</span></div>' + tableView(p),
    { sub: 'Cumulative this month · projection = confirmed bookings + same-weekday averages of the last 4 weeks', cls: 'c7' });
  const dailyCard = card('Daily revenue', chartSlot('daily', { type: 'daily', p }) +
    '<div class="legend lg"><span><i class="sw bar-act"></i>Completed</span><span><i class="sw bar-pipe"></i>Booked ahead</span></div>', { sub: monthName(p.ym) + ' · hover a day for details', cls: 'c5' });

  /* live floor + up next */
  const fl = floorNow(), cnt = st => fl.filter(x => x.state === st).length;
  const floorCardHTML = card('Right now', '<div class="fl-sum"><span class="chip live">' + ic('bolt', 14) + cnt('busy') + ' with clients</span><span class="chip good">' + ic('check', 14) + cnt('free') + ' free</span><span class="chip neutral">' + ic('coffee', 14) + cnt('break') + ' on break</span></div><details class="tv" data-ft="floor"' + (O.open.floor ? ' open' : '') + '><summary>See who is where</summary><div class="ofloor">' + ownerFloor() + '</div></details>', { sub: 'Demo time ' + fmtTime(S.clock), cls: 'c5' });
  const next = S.bookings.filter(b => b.status !== 'cancelled' && (statusOf(b) === 'upcoming' || statusOf(b) === 'inservice')).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start).slice(0, 4);
  const nextHTML = next.length ? '<ul class="upnext">' + next.map(b => '<li><div class="un-t"><b>' + fmtTime(b.start) + '</b><small>' + relDay(b.date) + '</small></div><div class="un-b"><b>' + esc(b.customer.name) + (b.customer.isNew ? ' <span class="badge">New</span>' : '') + '</b><span>' +
    b.items.map(i => esc(SVC[i.svc].name) + ' · ' + esc(firstName(STF[i.staff].name))).join(' + ') + '</span></div><div class="un-r"><b>' + inr(b.total) + '</b>' + (b.bev ? '<span title="' + esc(bevText(b.bev)) + '">' + ic('cup', 14) + '</span>' : '') + '</div></li>').join('') + '</ul>' : '<p class="muted">No upcoming appointments.</p>';
  const nextCard = card('Up next', nextHTML, { sub: 'Next appointments across the salon', cls: 'c7', right: '<button class="link" data-act="tab:appointments">All bookings ' + ic('arrowR', 14) + '</button>' });

  /* service mix */
  const cats = CATS.map(c => ({ label: c.name, value: ms.cat[c.id] || 0, sub: pctStr((ms.cat[c.id] || 0) / Math.max(1, ms.svcRev) * 100, 0) + ' of service revenue' })).sort((a, b) => b.value - a.value);
  const top = Object.keys(ms.svcCount).map(id => ({ label: SVC[id].name, value: ms.svcCount[id], sub: inr(ms.svcRevBy[id]) + ' revenue' })).sort((a, b) => b.value - a.value).slice(0, 5);
  const mixCard = card('Where revenue comes from', '<h3 class="mini">By category</h3>' + hbars(cats, inrShort) + '<h3 class="mini">Most booked services</h3>' + hbars(top, v => v + '×'), { sub: monthName(p.ym) + ' · completed services', cls: 'c5' });

  /* busiest hours */
  const hc = hourCounts();
  let pk = { v: -1, d: 0, h: 0 }, quiet = { v: 1e9, d: 0 };
  hc.forEach((row, dw) => { row.forEach((v, i) => { if (v > pk.v) pk = { v, d: dw, h: i + 10 }; }); if (dw >= 1 && dw <= 4) { const m = (row[0] + row[1] + row[2]) / 3; if (m < quiet.v) quiet = { v: m, d: dw }; } });
  const heatCard = card('Busiest hours', heatmap(hc) + '<div class="heat-leg"><span>Quiet</span><i></i><span>Busy</span></div>' +
    '<p class="insight">' + ic('bolt', 16) + '<span><b>Peak:</b> ' + DOWL[pk.d] + 's around ' + fmtTime(pk.h * 60) + ' (~' + (Math.round(pk.v * 10) / 10) + ' starts/hour). <b>Quietest:</b> ' + DOWL[quiet.d] + ' mornings — a good window for a morning-only offer.</span></p>',
    { sub: 'Average appointments starting each hour · last 4 weeks', cls: 'c7' });

  /* money collected + pantry */
  const mm = { upi: 0, card: 0, cash: 0 }; let pendAll = 0, pendN = 0;
  S.bookings.forEach(b => { if (b.date.slice(0, 7) !== p.ym || statusOf(b) !== 'completed') return; if (b.pay.status === 'paid') mm[b.pay.method] = (mm[b.pay.method] || 0) + b.total; else { pendAll += b.total; pendN++; } });
  const tot = mm.upi + mm.card + mm.cash || 1;
  const mlist = [['upi', 'UPI'], ['card', 'Card'], ['cash', 'Cash']];
  const moneyCard = card('Money collected', '<div class="mc-wrap"><div class="mc-top"><div><b class="mc-v">' + inr(ms.coll) + '</b><small>collected this month</small></div>' + (pendAll ? '<div class="mc-p"><b>' + inr(pendAll) + '</b><small>' + plural(pendN, 'bill') + ' pending at the desk</small></div>' : '<div class="mc-p ok"><b>All clear</b><small>nothing pending</small></div>') + '</div>' +
    '<div class="mc-m"><div class="segbar" role="img" aria-label="Payment methods">' + mlist.map((m, i) => '<span class="s' + (i + 1) + '" style="width:' + (mm[m[0]] / tot * 100) + '%" data-tip="' + esc('<div class="tt-h">' + m[1] + '</div><div class="tt-r"><b>' + inr(mm[m[0]]) + '</b><i>' + pctStr(mm[m[0]] / tot * 100, 0) + '</i></div>') + '"></span>').join('') + '</div>' +
    '<ul class="seg-leg">' + mlist.map((m, i) => '<li><i class="sw s' + (i + 1) + '"></i>' + m[1] + '<b>' + inr(mm[m[0]]) + '</b><small>' + pctStr(mm[m[0]] / tot * 100, 0) + '</small></li>').join('') + '</ul>' +
    (pendAll ? '<button class="btn btn-ghost btn-sm" data-act="collect-all">' + ic('wallet', 16) + 'Mark all pending as collected</button>' : '') + '</div></div>', { sub: 'Completed visits · pay-at-salon · by payment method', cls: 'c7' });

  const pantry = S.bookings.filter(b => b.date === S.today && b.bev && (statusOf(b) === 'upcoming' || statusOf(b) === 'inservice')).sort((a, b) => a.start - b.start);
  const pantryAll = S.bookings.filter(b => b.date === S.today && b.bev && b.status !== 'cancelled');
  const pantryRev = pantryAll.reduce((a, b) => a + bevTotal(b.bev), 0);
  const pantryCard = card('Pantry queue', pantry.length ? '<ul class="pantry">' + pantry.slice(0, 7).map(b => '<li><span class="pt">' + fmtTime(Math.max(S.clock, b.start - 5)) + '</span><span class="pb"><b>' + esc(bevText(b.bev)) + '</b><small>for ' + esc(b.customer.name) + ' · sits at ' + fmtTime(b.start) + '</small></span></li>').join('') + '</ul>' + (pantry.length > 7 ? '<p class="muted">+' + (pantry.length - 7) + ' more later today</p>' : '') : '<p class="muted">No drink orders waiting.</p>',
    { sub: plural(pantryAll.length, 'drink order') + ' today · ' + inr(pantryRev) + ' · prepared 5 min before the customer sits', cls: 'c5' });

  return { tb, done, inSvc, upc, collected, pending, toCome, cumCard, dailyCard, floorCardHTML, nextCard, pantryCard, heatCard, mixCard, moneyCard, flow: ovFlow(p) };
}

function hourCounts() {
  const counts = [0, 1, 2, 3, 4, 5, 6].map(() => Array(10).fill(0)), weeks = [0, 0, 0, 0, 0, 0, 0];
  const from = addDays(S.today, -28), to = addDays(S.today, -1);
  for (let d = from; d <= to; d = addDays(d, 1)) weeks[dowOf(d)]++;
  S.bookings.forEach(b => {
    if (b.date < from || b.date > to || b.status === 'cancelled') return;
    const hr = Math.floor(b.start / 60); if (hr < 10 || hr > 19) return;
    counts[dowOf(b.date)][hr - 10]++;
  });
  return counts.map((row, dw) => row.map(v => weeks[dw] ? v / weeks[dw] : 0));
}
function tableView(p) {
  const rows = p.days.map(r => '<tr><td>' + esc(dayShort(r.date)) + '</td><td>' + (r.actual != null ? inr(r.actual) : '—') + '</td><td>' + (r.d > p.dayNum ? inr(r.proj) : '—') + '</td><td>' + inr(r.target) + '</td><td>' + inr(r.dayRev) + '</td><td>' + inr(r.dayPipe) + '</td></tr>').join('');
  return '<details class="tv"><summary>View as table</summary><div class="tv-w"><table class="tbl mini-t"><thead><tr><th>Day</th><th>Actual (cum.)</th><th>Projected</th><th>Target pace</th><th>Day revenue</th><th>Booked ahead</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
}
function itemNow(st, id) {
  const b = BID.get(id); if (!b) return null;
  return { b, it: b.items.find(i => i.staff === st.id && i.start <= S.clock && S.clock < i.end) || b.items.find(i => i.staff === st.id) };
}
function ownerFloor() {
  return floorNow().map(x => {
    const st = x.st; let chip = '', line = '';
    const todays = [];
    bookingsOn(S.today).forEach(b => { if (b.status === 'cancelled') return; b.items.forEach(i => { if (i.staff === st.id) todays.push({ i, b }); }); });
    todays.sort((a, b) => a.i.start - b.i.start);
    if (x.state === 'busy') {
      const cur = itemNow(st, x.bid);
      chip = '<span class="chip live">' + ic('bolt', 14) + 'With client</span>';
      line = cur ? esc(SVC[cur.it.svc].name) + ' · ' + esc(firstName(cur.b.customer.name)) + ' · free ~' + fmtTime(x.until) : 'Free ~' + fmtTime(x.until);
    } else if (x.state === 'free') {
      const nx = todays.find(t => t.i.start > S.clock);
      chip = '<span class="chip good">' + ic('check', 14) + 'Free now</span>';
      line = nx ? 'Next: ' + fmtTime(nx.i.start) + ' · ' + esc(SVC[nx.i.svc].name) : 'No more bookings today';
    } else if (x.state === 'break') { chip = '<span class="chip neutral">' + ic('coffee', 14) + 'On break</span>'; line = 'Back at ' + fmtTime(x.until); }
    else if (x.state === 'off') { chip = '<span class="chip mute">Day off</span>'; line = 'Weekly off · ' + DOWL[st.off]; }
    else { chip = '<span class="chip mute">Off shift</span>'; line = ''; }
    const doneN = todays.filter(t => t.i.end <= S.clock).length;
    return '<div class="ofr">' + avatar(st, 38) + '<div class="ofr-b"><b>' + esc(st.name) + '</b><span>' + line + '</span></div><div class="ofr-r">' + chip + '<small>' + doneN + ' done · ' + (todays.length - doneN) + ' to go</small></div></div>';
  }).join('');
}

/* =====================================================================
   APPOINTMENTS
   ===================================================================== */
function apFiltered() {
  const t = S.today, d1 = addDays(t, 1);
  let list = S.bookings.slice();
  if (O.scope === 'today') list = list.filter(b => b.date === t);
  else if (O.scope === 'tomorrow') list = list.filter(b => b.date === d1);
  else if (O.scope === 'upcoming') list = list.filter(b => b.date > t);
  else if (O.scope === 'past7') list = list.filter(b => b.date < t && b.date >= addDays(t, -7));
  else if (O.scope === 'month') list = list.filter(b => b.date.slice(0, 7) === ymOf(t));
  if (O.status !== 'all') list = list.filter(b => {
    const st = statusOf(b);
    if (O.status === 'pay') return (st === 'completed' || st === 'inservice') && b.pay.status !== 'paid';
    if (O.status === 'closed') return st === 'cancelled' || st === 'noshow';
    return st === O.status;
  });
  const q = O.q.trim().toLowerCase();
  if (q) list = list.filter(b => (b.customer.name + ' ' + b.customer.phone + ' ' + b.id + ' ' + b.items.map(i => STF[i.staff].name + ' ' + SVC[i.svc].name).join(' ')).toLowerCase().includes(q));
  const desc = O.scope === 'past7' || O.scope === 'month';
  list.sort((a, b) => (a.date.localeCompare(b.date) || a.start - b.start) * (desc ? -1 : 1));
  return list;
}
function apHTML() {
  const scopes = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['upcoming', 'Upcoming'], ['past7', 'Past 7 days'], ['month', 'This month']];
  const sts = [['all', 'All'], ['upcoming', 'Upcoming'], ['inservice', 'In service'], ['completed', 'Completed'], ['pay', 'Payment pending'], ['closed', 'Cancelled / no-show']];
  return '<div class="ap-tools"><div class="seg sm" role="group" aria-label="Date range">' + scopes.map(s => '<button data-act="scope:' + s[0] + '" class="' + (O.scope === s[0] ? 'on' : '') + '">' + s[1] + '</button>').join('') + '</div>' +
    '<div class="ap-f"><label class="search">' + ic('search', 16) + '<input id="ap-q" type="search" placeholder="Search name, phone, ID, stylist" value="' + esc(O.q) + '" autocomplete="off"></label>' +
    '<select id="ap-s" aria-label="Status">' + sts.map(s => '<option value="' + s[0] + '"' + (O.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></div></div>' +
    '<div id="ap-list">' + apList() + '</div>';
}
function apList() {
  const all = apFiltered(), list = all.slice(0, O.limit);
  let bill = 0, coll = 0, pend = 0;
  all.forEach(b => { const st = statusOf(b); if (st === 'cancelled' || st === 'noshow') return; bill += b.total; if (b.pay.status === 'paid') coll += b.total; else if (st === 'completed' || st === 'inservice') pend += b.total; });
  const sum = '<div class="ap-sum"><div><small>Bookings</small><b>' + all.length + '</b></div><div><small>Billed value</small><b>' + inr(bill) + '</b></div><div><small>Money collected</small><b class="ok-t">' + inr(coll) + '</b></div><div><small>Pending at desk</small><b class="' + (pend ? 'warn-t' : '') + '">' + inr(pend) + '</b></div>' +
    (pend ? '<button class="btn btn-ghost btn-sm" data-act="collect-all">' + ic('wallet', 16) + 'Collect all</button>' : '') + '</div>';
  if (!all.length) return sum + '<div class="empty card">' + ic('calendar', 28) + '<p>No bookings match these filters.</p></div>';
  return sum + '<div class="card tw ap-tw"><table class="tbl ap-t"><thead><tr><th>Booking</th><th>Date &amp; slot</th><th>Customer</th><th>Services · stylist · drink</th><th class="r">Amount</th><th>Status &amp; payment</th><th></th></tr></thead><tbody>' + list.map(apRow).join('') + '</tbody></table></div>' +
    '<div class="ap-cards">' + list.map(apCard).join('') + '</div>' +
    (all.length > list.length ? '<div class="more"><button class="btn btn-ghost" data-act="more">Show ' + Math.min(15, all.length - list.length) + ' more <small>(' + (all.length - list.length) + ' left)</small></button></div>' : '');
}
function apActions(b) {
  const st = statusOf(b);
  if (st === 'cancelled' || st === 'noshow') return '';
  let h = '';
  if ((st === 'completed' || st === 'inservice') && b.pay.status !== 'paid') h += '<button class="btn btn-primary btn-xs" data-act="collect:' + b.id + '">' + ic('wallet', 14) + 'Collect</button>';
  if (b.pay.status === 'paid') h += '<button class="ib" data-act="inv:' + b.id + '" title="View invoice" aria-label="View invoice">' + ic('receipt', 16) + '</button><a class="ib wa" href="' + esc(waUrl(b.customer.phone, waPay(b))) + '" target="_blank" rel="noopener" title="Send payment message on WhatsApp" aria-label="WhatsApp payment message">' + ic('chat', 16) + '</a>';
  else if (st === 'upcoming' || st === 'inservice') h += '<a class="ib wa" href="' + esc(waUrl(b.customer.phone, waBook(b))) + '" target="_blank" rel="noopener" title="Send booking confirmation on WhatsApp" aria-label="WhatsApp booking message">' + ic('chat', 16) + '</a>';
  if (b.status === 'booked' && !b.arrived && b.date === S.today && b.start - S.clock <= 30) h += '<button class="btn btn-ghost btn-xs" data-act="checkin:' + b.id + '">Check in</button>';
  if (st === 'upcoming' || st === 'inservice') h += '<button class="ib" data-act="noshow:' + b.id + '" title="Mark no-show" aria-label="Mark no-show">' + ic('alert', 16) + '</button><button class="ib" data-act="cancelb:' + b.id + '" title="Cancel booking" aria-label="Cancel booking">' + ic('ban', 16) + '</button>';
  return h;
}
function arrivalNote(b) {
  let h = '';
  if (b.wa === 'verified') h += ' · <span class="ok-t">WhatsApp ✓</span>';
  if (b.status === 'booked' && !b.arrived && b.date === S.today && S.clock >= b.start - 15) h += '<small class="late">' + (S.clock >= b.start ? 'Not arrived · auto-cancels ' + fmtTime(b.start + S.cfg.policy.autoMin) : 'Arrives ' + fmtTime(b.start)) + '</small>';
  else if (b.arrived && b.date === S.today && statusOf(b) !== 'completed') h += '<small class="ok-t">Checked in</small>';
  return h ? (h.indexOf('<small') === 0 ? h : '<small>' + h.replace(/^ · /, '') + '</small>') : '';
}
function bkChip(b) {
  const st = statusOf(b);
  if (st === 'cancelled' || st === 'noshow') return statusChip(st, b);
  if (b.pay.status === 'paid') return '<span class="chip good">' + ic('checkCircle', 14) + 'Paid · ' + (METHOD[b.pay.method] || '') + '</span>';
  if (st === 'completed') return '<span class="chip warn">' + ic('wallet', 14) + 'Collect ' + inr(b.total) + '</span>';
  return statusChip(st, b);
}
function apSvc(b) { return b.items.map(i => '<span class="sv">' + esc(SVC[i.svc].name) + '<i>' + esc(firstName(STF[i.staff].name)) + '</i></span>').join(''); }
function isNewRow(b) { return UI.newIds.has(b.id) ? '<span class="badge new">NEW</span>' : ''; }
function apRow(b) {
  return '<tr class="' + (UI.newIds.has(b.id) ? 'hl' : '') + '"><td><b>' + esc(b.id) + '</b> ' + isNewRow(b) + '</td>' +
    '<td><b>' + esc(relDay(b.date)) + '</b><small>' + fmtRange(b.start, b.end) + '</small></td>' +
    '<td><b>' + esc(b.customer.name) + '</b><small>' + fmtPhone(b.customer.phone) + (b.customer.isNew ? ' · <span class="newc">New client</span>' : '') + '</small>' + arrivalNote(b) + '</td>' +
    '<td class="svs-c"><div class="svs">' + apSvc(b) + '</div>' + (b.bev ? '<div class="bv" title="' + esc(bevText(b.bev)) + '">' + ic('cup', 15) + esc(bevText(b.bev)) + '</div>' : '') + '</td>' +
    '<td class="r"><b>' + inr(b.total) + '</b>' + (b.bev ? '<small>incl. ' + inr(bevTotal(b.bev)) + ' drink</small>' : '') + '</td><td class="stp">' + bkChip(b) + '</td><td class="act">' + apActions(b) + '</td></tr>';
}
function apCard(b) {
  return '<article class="ap' + (UI.newIds.has(b.id) ? ' hl' : '') + '"><div class="ap-t1"><div><b>' + esc(relDay(b.date)) + ' · ' + fmtTime(b.start) + '</b><small>' + fmtRange(b.start, b.end) + '</small></div>' + bkChip(b) + '</div>' +
    '<div class="ap-n"><b>' + esc(b.customer.name) + ' ' + isNewRow(b) + '</b><small>' + fmtPhone(b.customer.phone) + (b.customer.isNew ? ' · <span class="newc">New client</span>' : '') + '</small>' + arrivalNote(b) + '</div>' +
    '<div class="svs">' + apSvc(b) + '</div>' + (b.bev ? '<div class="bv">' + ic('cup', 15) + esc(bevText(b.bev)) + '</div>' : '') +
    '<div class="ap-f1"><div><b>' + inr(b.total) + '</b></div><div class="ap-a">' + apActions(b) + '</div></div></article>';
}

/* =====================================================================
   TEAM
   ===================================================================== */
function teamMonth() { return O.tm === 'last' ? addMonths(ymOf(S.today), -1) : ymOf(S.today); }
function teamHTML(p) {
  const ym = teamMonth(), isNow = ym === ymOf(S.today), D = daysInMonth(ym), stats = staffStats(ym), pr = payroll(ym);
  const elapsed = isNow ? p.elapsed : 1;
  const rows = STAFF.map(s => {
    const x = stats[s.id], t = S.staffTargets[s.id], pr = t.rev ? x.rev / t.rev : 0, sr = t.svc ? x.svc / t.svc : 0;
    const pace = elapsed ? pr / elapsed : pr;
    return { s, x, t, pr, sr, pace };
  }).sort((a, b) => b.pr - a.pr);
  const tr = rows.reduce((a, r) => a + r.x.rev, 0), tt = rows.reduce((a, r) => a + r.t.rev, 0), ts = rows.reduce((a, r) => a + r.x.svc, 0), tts = rows.reduce((a, r) => a + r.t.svc, 0);
  const ahead = rows.filter(r => r.pace >= 1.0).length, behind = rows.filter(r => r.pace < 0.9).length;
  const head = '<div class="ap-tools"><div class="seg sm" role="group" aria-label="Month"><button data-act="tm:this" class="' + (isNow ? 'on' : '') + '">' + monthName(ymOf(S.today)) + ' (so far)</button><button data-act="tm:last" class="' + (!isNow ? 'on' : '') + '">' + monthName(addMonths(ymOf(S.today), -1)) + '</button></div>' +
    '<p class="muted tm-note">Revenue = value of services the employee completed. Tick on each bar = where they should be today.</p></div>' +
    '<div class="team-sum card"><div><small>Team services done</small><b>' + ts + '</b><em>of ' + tts + ' target</em></div><div><small>Team revenue from services</small><b>' + inr(tr) + '</b><em>' + pctStr(tt ? tr / tt * 100 : 0, 0) + ' of ' + inrShort(tt) + ' target</em></div><div><small>' + (isNow ? 'Ahead of pace' : 'Hit their target') + '</small><b class="ok-t">' + (isNow ? ahead : rows.filter(r => r.pr >= 1).length) + ' of ' + STAFF.length + '</b></div><div><small>' + (isNow ? 'Need attention' : 'Missed by 10%+') + '</small><b class="' + ((isNow ? behind : rows.filter(r => r.pr < 0.9).length) ? 'warn-t' : '') + '">' + (isNow ? behind : rows.filter(r => r.pr < 0.9).length) + '</b></div></div>';
  const floor = {}; if (isNow) floorNow().forEach(f => { floor[f.st.id] = f; });
  const cards = rows.map((r, i) => {
    const { s, x, t } = r;
    let tone = r.pace >= 1.05 ? 'ahead' : r.pace >= 0.95 ? 'on' : r.pace >= 0.85 ? 'warn' : 'bad';
    let label = isNow ? (tone === 'ahead' ? 'Ahead of pace' : tone === 'on' ? 'On pace' : tone === 'warn' ? 'Slightly behind' : 'Behind pace') : (r.pr >= 1 ? 'Target hit' : r.pr >= 0.9 ? 'Just short' : 'Missed target');
    if (!isNow) tone = r.pr >= 1 ? 'ahead' : r.pr >= 0.9 ? 'warn' : 'bad';
    const f = floor[s.id]; let st = '';
    if (f) st = '<span class="chip ' + (f.state === 'busy' ? 'live' : f.state === 'free' ? 'good' : 'mute') + '">' + ({ busy: 'With client', free: 'Free now', break: 'On break', off: 'Day off', soon: 'Not in yet', done: 'Off shift' }[f.state]) + '</span>';
    if (O.editStaff === s.id) {
      return '<article class="sc edit"><header>' + avatar(s, 46) + '<div><b>' + esc(s.name) + '</b><span>Set monthly target</span></div></header>' +
        '<div class="tf"><label><span>Revenue target (₹)</span><input id="t-rev" type="number" min="0" step="2500" value="' + t.rev + '"></label><label><span>Services target (count)</span><input id="t-svc" type="number" min="0" step="1" value="' + t.svc + '"></label></div>' +
        '<footer><button class="btn btn-ghost btn-sm" data-act="tcancel">Cancel</button><button class="btn btn-primary btn-sm" data-act="tsave:' + s.id + '">Save target</button></footer></article>';
    }
    return '<article class="sc"><header>' + avatar(s, 46) + '<div><b>' + esc(s.name) + '</b><span>' + esc(s.role) + '</span></div>' + (st || '<span class="rank">#' + (i + 1) + '</span>') + '</header>' +
      '<div class="sc-fig"><div><b>' + inr(x.rev) + '</b><span>of ' + inr(t.rev) + ' monthly target</span></div><div class="pct ' + tone + '">' + pctStr(r.pr * 100, 0) + '</div></div>' +
      meter(r.pr * 100, isNow ? elapsed * 100 : null, tone) +
      '<p class="sc-line"><b>' + x.svc + '</b> of ' + t.svc + ' services · ' + x.clients + ' clients</p>' + '<footer>' + toneChip(tone, label) + '<span class="sp"></span><button class="link" data-act="tedit:' + s.id + '">' + ic('edit', 14) + 'Target</button><button class="btn btn-ghost btn-xs" data-act="staff:' + s.id + '">Work log ' + ic('chevR', 14) + '</button></footer></article>';
  }).join('');
  return head + '<div class="sc-grid">' + cards + '</div><div style="margin-top:16px">' + payrollHTML(ym) + '</div>';
}
function drawerHTML() {
  const s = STF[O.drawer], ym = teamMonth(), D = daysInMonth(ym), x = staffStats(ym)[s.id], t = S.staffTargets[s.id];
  const days = []; for (let d = 1; d <= D; d++) days.push({ date: ym + '-' + pad(d), rev: 0, n: 0 });
  x.log.forEach(l => { const r = days[+l.date.slice(8) - 1]; r.rev += l.price; r.n++; });
  const log = x.log.slice().sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start);
  const lim = log.slice(0, O.dlimit || 25);
  const mix = Object.keys(x.bySvc).map(id => ({ label: SVC[id].name, value: x.bySvc[id], sub: inr(x.bySvc[id] * SVC[id].price) })).sort((a, b) => b.value - a.value).slice(0, 5);
  return '<div class="drawer-bg" data-act="drawer:close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="Work log for ' + esc(s.name) + '"><header class="dr-h">' + avatar(s, 52) + '<div><b>' + esc(s.name) + '</b><span>' + esc(s.role) + ' · ' + monthLabel(ym) + '</span></div><button class="ib" data-act="drawer:close" aria-label="Close">' + ic('x', 20) + '</button></header>' +
    '<div class="dr-b"><div class="dr-k"><div><small>Revenue</small><b>' + inr(x.rev) + '</b><em>' + pctStr(t.rev ? x.rev / t.rev * 100 : 0, 0) + ' of target</em></div><div><small>Services</small><b>' + x.svc + '</b><em>' + pctStr(t.svc ? x.svc / t.svc * 100 : 0, 0) + ' of ' + t.svc + '</em></div><div><small>Clients</small><b>' + x.clients + '</b><em>' + (x.clients ? (Math.round(x.svc / x.clients * 10) / 10) : 0) + ' per client</em></div></div>' +
    '<h3 class="mini">Revenue by day</h3>' + chartSlot('sd', { type: 'staffDaily', days }) +
    (mix.length ? '<h3 class="mini">Most performed</h3>' + hbars(mix, v => v + '×') : '') +
    '<h3 class="mini">Work log <small>' + log.length + ' services</small></h3>' +
    (lim.length ? '<div class="tw"><table class="tbl log-t"><thead><tr><th>Date</th><th>Time</th><th>Service</th><th>Customer</th><th class="r">Amount</th></tr></thead><tbody>' + lim.map(l => '<tr><td>' + esc(dayShort(l.date)) + '</td><td>' + fmtTimeShort(l.start) + '</td><td>' + esc(SVC[l.svc].name) + '</td><td>' + esc(l.cust) + '</td><td class="r">' + inr(l.price) + '</td></tr>').join('') + '</tbody></table></div>' +
      (log.length > lim.length ? '<div class="more"><button class="btn btn-ghost btn-sm" data-act="dmore">Show more</button></div>' : '') : '<p class="muted">No completed services yet.</p>') + '</div></aside>';
}

/* =====================================================================
   TARGETS & PROJECTION
   ===================================================================== */
function targetRows(p) {
  const ms = p.ms, T = S.targets, D = p.D, dn = p.dayNum;
  const projAppts = p.projAppts;
  const projTicket = projAppts ? p.projected / projAppts : ms.avgTicket;
  const projNew = Math.round(ms.newN / Math.max(1, dn - 1 + clamp((S.clock - SALON.open) / (SALON.close - SALON.open), 0, 1)) * D);
  return [
    { k: 'revenue', name: 'Revenue', unit: '₹', t: T.revenue, now: ms.rev, proj: p.projected, f: inr, step: 25000 },
    { k: 'appts', name: 'Appointments', unit: '', t: T.appts, now: ms.appts, proj: projAppts, f: v => Math.round(v), step: 10 },
    { k: 'ticket', name: 'Average ticket', unit: '₹', t: T.ticket, now: ms.avgTicket, proj: projTicket, f: inr, step: 50 },
    { k: 'util', name: 'Chair utilisation', unit: '%', t: T.util, now: ms.util, proj: ms.util, f: v => pctStr(v, 0), step: 1 },
    { k: 'repeat', name: 'Repeat clients', unit: '%', t: T.repeat, now: ms.repeatPct, proj: ms.repeatPct, f: v => pctStr(v, 0), step: 1 },
    { k: 'newc', name: 'New clients', unit: '', t: T.newc, now: ms.newN, proj: projNew, f: v => Math.round(v), step: 5 },
    { k: 'bev', name: 'Drink pre-order rate', unit: '%', t: T.bev, now: ms.bevAttach, proj: ms.bevAttach, f: v => pctStr(v, 0), step: 1 },
    { k: 'noshow', name: 'No-show rate', unit: '%', t: T.noshow, now: ms.noshowPct, proj: ms.noshowPct, f: v => pctStr(v, 1), step: 0.5, lower: true }
  ];
}
function targetsHTML(p) {
  const rows = targetRows(p), T = S.targets;
  const hero = '<section class="card tg-hero"><div class="tg-l"><p class="eyebrow">' + monthName(p.ym) + ' revenue target</p><div class="tg-in"><span>₹</span><input id="tg-rev" type="number" min="0" step="25000" value="' + T.revenue + '" aria-label="Monthly revenue target in rupees"></div>' +
    '<p class="muted" id="tg-fmt">= ' + inr(T.revenue) + '</p><div class="tg-q"><button class="btn btn-ghost btn-xs" data-act="tgq:-5">-5%</button><button class="btn btn-ghost btn-xs" data-act="tgq:5">+5%</button><button class="btn btn-ghost btn-xs" data-act="tgq:10">+10%</button></div></div>' +
    '<div class="tg-r"><div class="tgs ' + p.status + '">' + ic(TONE_ICON[p.status], 22) + '<div><b>' + p.label + '</b><small>Projected ' + inr(p.projected) + ' (' + pctStr(p.projPct, 0) + ')</small></div></div>' +
    '<p class="tg-need">To reach the target you need <b>' + inr(p.need) + '</b> a day for the next <b>' + (Math.round(p.remDays * 10) / 10) + ' days</b> — recent average is <b>' + inr(p.avg14) + '</b>.</p></div></section>';

  const table = '<div class="card tw"><table class="tbl sc-t"><thead><tr><th>Metric</th><th class="r">Target</th><th class="r">So far</th><th class="r">Projected month-end</th><th>Status</th></tr></thead><tbody>' + rows.map(r => {
    const ratio = r.t ? r.proj / r.t : 0, ratioNow = r.t ? r.now / r.t : 0;
    const tone = r.lower ? toneOf(r.proj / (r.t || 1), true) : toneOf(ratio, false);
    const isRatio = ['util', 'repeat', 'bev', 'noshow', 'ticket'].includes(r.k);
    return '<tr><td><b>' + r.name + '</b></td><td class="r"><label class="ti"><input data-tk="' + r.k + '" type="number" min="0" step="' + r.step + '" value="' + r.t + '" aria-label="' + r.name + ' target">' + (r.unit === '%' ? '<i>%</i>' : '') + '</label></td>' +
      '<td class="r"><b>' + r.f(r.now) + '</b>' + (r.lower ? '' : '<small>' + pctStr(ratioNow * 100, 0) + ' of target</small>') + '</td><td class="r"><b>' + r.f(r.proj) + '</b><small>' + (isRatio ? 'at current rate' : pctStr(ratio * 100, 0) + ' of target') + '</small></td><td>' + toneChip(tone) + '</td></tr>';
  }).join('') + '</tbody></table><div class="tbl-f"><span class="muted">Edit any target, then save — every dashboard number updates.</span><button class="btn btn-primary btn-sm" data-act="tgsave">' + ic('check', 16) + 'Save targets</button></div></div>';

  /* what it takes */
  const short = Math.max(0, p.target - p.projected), tk = p.ms.avgTicket || 1, remExp = Math.max(1, p.projected - p.rev);
  const xtra = short / Math.max(0.5, p.remDays) / tk, upl = short / remExp * 100;
  const takes = '<div class="takes">' + (short <= 0 ? '<p class="ok-p">' + ic('trendUp', 18) + 'You are on course to beat this target by <b>' + inr(p.projected - p.target) + '</b>. Consider a stretch goal next month.</p>' :
    '<p>You are projected <b>' + inr(short) + '</b> short. Any one of these closes it:</p><ul class="levers"><li>' + ic('users', 18) + '<span><b>' + (p.remDays < 4 ? Math.ceil(short / tk) + ' extra appointments before month-end' : (Math.round(xtra * 10) / 10) + ' extra appointments a day for the rest of the month') + '</b> at today’s average ticket of ' + inr(tk) + '</span></li>' +
      '<li>' + ic('sparkle', 18) + '<span><b>' + pctStr(upl, 1) + ' higher average ticket</b> on everything still to come (upsell a spa or a drink)</span></li>' +
      '<li>' + ic('calendar', 18) + '<span>Fill quiet slots: utilisation is <b>' + pctStr(p.ms.util, 0) + '</b> against a ' + T.util + '% target</span></li></ul>') + '</div>';
  const wi = whatIf(p, O.wi.extra, O.wi.ticket);
  const whatCard = card('What if…', takes + '<div class="wi"><label><span>Extra appointments per day <b id="wi-e">+' + O.wi.extra + '</b></span><input id="wi-extra" type="range" min="0" max="10" step="1" value="' + O.wi.extra + '"></label>' +
    '<label><span>Average ticket uplift <b id="wi-t">+' + O.wi.ticket + '%</b></span><input id="wi-ticket" type="range" min="0" max="25" step="1" value="' + O.wi.ticket + '"></label>' +
    '<div class="wi-out"><small>Projected month-end</small><b id="wi-v">' + inr(wi) + '</b><span id="wi-p" class="chip ' + (wi >= p.target ? 'good' : 'warn') + '">' + pctStr(wi / p.target * 100, 0) + ' of target</span></div></div>', { sub: 'Try levers and see where the month lands', cls: 'c5', fold: true });

  const rem = p.projected - p.rev;
  const scen = [['Cautious', 0.9], ['Expected', 1], ['Strong', 1.1]].map(s => { const v = p.rev + rem * s[1]; return '<li><span>' + s[0] + '<small>remaining days ' + (s[1] === 1 ? 'as forecast' : (s[1] < 1 ? '10% weaker' : '10% stronger')) + '</small></span><b>' + inr(v) + '</b>' + toneChip(toneOf(v / p.target, false), pctStr(v / p.target * 100, 0)) + '</li>'; }).join('');
  const scenCard = card('Month-end scenarios', '<ul class="scen">' + scen + '</ul>', { sub: 'Based on revenue still expected from here', fold: true });
  const pathCard = card('Path to target', chartSlot('cum', { type: 'cum', p }) + '<div class="legend lg"><span><i class="ln act"></i>Actual</span><span><i class="ln proj"></i>Projected</span><span><i class="ln tgt"></i>Target pace</span></div>', { sub: 'Cumulative revenue · ' + monthName(p.ym), fold: true });
  return hero + table + '<div class="grid"><div class="c7 col">' + pathCard + scenCard + '</div>' + whatCard + '</div>';
}

/* =====================================================================
   EVENTS
   ===================================================================== */
function ownerClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return false;
  const a = el.getAttribute('data-act').split(':'), act = a[0], v = a.slice(1).join(':');
  switch (act) {
    case 'tab': O.tab = v; O.collect = null; O.editStaff = null; if (v === 'appointments') UI.unread = 0; navigate('owner', v, true); renderOwner({ top: true }); refreshChrome(); break;
    case 'scope': O.scope = v; O.limit = 15; O.collect = null; renderOwner(); break;
    case 'more': O.limit += 15; renderOwner(); break;
    case 'collect': O.modal = { type: 'collect', id: v }; O.cm = { method: 'upi', tip: 0 }; document.body.classList.add('lock'); renderOwner(); break;
    case 'pay': { const p = v.split(':'); collectPayment(p[0], p[1]); O.collect = null; toast('Collected ' + inr(BID.get(p[0]).total) + ' via ' + METHOD[p[1]], 'wallet'); renderOwner(); break; }
    case 'collect-all': { const n = collectAllPending(); toast(n ? n + ' pending bills marked as collected' : 'Nothing pending', 'wallet'); renderOwner(); break; }
    case 'noshow': markNoShow(v); toast('Marked as no-show', 'alert'); renderOwner(); break;
    case 'cancelb': cancelBooking(v); toast('Booking cancelled — slot released', 'ban'); renderOwner(); break;
    case 'sim': {
      const b = simulateBooking();
      if (b) { UI.newIds.add(b.id); UI.unread = (UI.unread || 0) + 1; toast('New booking · ' + b.customer.name + ' · ' + relDay(b.date) + ' ' + fmtTime(b.start) + ' · ' + inr(b.total), 'bell', 4200); renderOwner(); refreshChrome(); }
      else toast('No free slots found to simulate', 'alert');
      break;
    }
    case 'tm': O.tm = v; O.editStaff = null; renderOwner(); break;
    case 'staff': O.drawer = v; O.dlimit = 25; renderOwner(); document.body.classList.add('lock'); break;
    case 'dmore': O.dlimit = (O.dlimit || 25) + 25; renderOwner(); break;
    case 'drawer': O.drawer = null; document.body.classList.remove('lock'); renderOwner(); break;
    case 'tedit': O.editStaff = v; renderOwner(); break;
    case 'tcancel': O.editStaff = null; renderOwner(); break;
    case 'tsave': {
      const rev = +($('#t-rev').value), svc = +($('#t-svc').value);
      if (!(rev > 0) || !(svc > 0)) { toast('Enter targets greater than zero', 'alert'); break; }
      S.staffTargets[v] = { rev: Math.round(rev), svc: Math.round(svc) }; save(); O.editStaff = null; toast('Target updated for ' + STF[v].name, 'target'); renderOwner(); break;
    }
    case 'tgq': { const cur = +($('#tg-rev').value) || S.targets.revenue; S.targets.revenue = roundTo(cur * (1 + (+v) / 100), 5000); save(); toast('Revenue target set to ' + inr(S.targets.revenue), 'target'); renderOwner(); break; }
    case 'tgsave': {
      const nv = {};
      $$('[data-tk]').forEach(i => { nv[i.getAttribute('data-tk')] = +i.value; });
      nv.revenue = +($('#tg-rev').value);
      if (!(nv.revenue > 0)) { toast('Revenue target must be greater than zero', 'alert'); break; }
      Object.assign(S.targets, nv); save(); toast('Targets saved — dashboard updated', 'target'); renderOwner(); break;
    }
    default: return owner2Click(e);
  }
  return true;
}
function ownerInput(e) {
  const t = e.target;
  owner2Input(e);
  if (t.id === 'ap-q') { O.q = t.value; O.limit = 15; clearTimeout(ownerInput.t); ownerInput.t = setTimeout(() => { const box = $('#ap-list'); if (box) box.innerHTML = apList(); }, 120); }
  else if (t.id === 'tg-rev') { const f = $('#tg-fmt'); if (f) f.textContent = '= ' + inr(+t.value || 0); }
  else if (t.id === 'wi-extra' || t.id === 'wi-ticket') {
    O.wi.extra = +$('#wi-extra').value; O.wi.ticket = +$('#wi-ticket').value;
    const p = projection(), v = whatIf(p, O.wi.extra, O.wi.ticket);
    $('#wi-e').textContent = '+' + O.wi.extra; $('#wi-t').textContent = '+' + O.wi.ticket + '%'; $('#wi-v').textContent = inr(v);
    const c = $('#wi-p'); c.textContent = pctStr(v / p.target * 100, 0) + ' of target'; c.className = 'chip ' + (v >= p.target ? 'good' : 'warn');
  }
}
function ownerChange(e) {
  owner2Change(e);
  if (e.target.id === 'ap-s') { O.status = e.target.value; O.limit = 15; const box = $('#ap-list'); if (box) box.innerHTML = apList(); }
}

/* Today view: only what the owner acts on. Everything else lives under "More insights". */
function ovHTML(p) {
  const x = ovParts(p), pct = p.target ? p.rev / p.target * 100 : 0, tone = p.status;
  const hero = '<section class="card hero-t hero-s"><div class="ht-top"><div><p class="eyebrow">' + monthName(p.ym) + ' so far</p><div class="hero-fig">' + inr(p.rev) + '</div><p class="ht-sub"><b>' + pctStr(pct, 0) + '</b> of your <b>' + inr(p.target) + '</b> target</p></div>' +
    '<div class="ht-status ' + tone + '">' + ic(TONE_ICON[tone] || 'checkCircle', 22) + '<div><b>' + p.label + '</b><small>' + (p.projected >= p.target ? 'On course to finish ' + inrShort(p.projected - p.target) + ' over' : 'Heading for ' + inrShort(p.projected) + ' · ' + inrShort(p.target - p.projected) + ' short') + '</small></div></div></div>' +
    '<div class="hmeter" role="img" aria-label="' + pctStr(pct) + ' of target"><span class="hm-proj" style="width:' + clamp(p.projected / p.target * 100, 0, 100) + '%"></span><span class="hm-fill" style="width:' + clamp(pct, 0, 100) + '%"></span><span class="hm-tick" style="left:' + clamp(p.elapsed * 100, 0, 100) + '%"></span></div></section>';
  const tiles = '<div class="kpis kpis3">' + kpi('Today’s appointments', x.tb.length, x.done + ' done · ' + x.inSvc + ' in chair · ' + x.upc + ' to come') + kpi('Collected today', inr(x.collected), inrShort(x.toCome) + ' still to come') +
    kpi('Bills to collect', inr(x.pending), x.pending ? '<button class="link" data-act="collect-all">Mark all as collected</button>' : 'All clear') + '</div>';
  const insights = '<details class="more-ins card"' + (O.insOpen ? ' open' : '') + '><summary><span><b>More insights</b><small>Revenue path, daily revenue, busiest hours, what sells, money flow</small></span>' + ic('chevD', 18) + '</summary><div class="grid">' +
    x.cumCard + x.dailyCard + x.heatCard + x.mixCard + x.moneyCard + x.flow + x.pantryCard + '</div></details>';
  return ovAlerts() + hero + tiles + '<div class="grid">' + x.nextCard + x.floorCardHTML + '</div>' + insights;
}
function moreHTML() {
  const items = [['billing', 'receipt', 'Billing & invoices', 'Invoice numbers, GST, payments'], ['rewards', 'gift', 'Rewards & offers', 'Coins, Pass, packages, offers'], ['targets', 'target', 'Targets', 'Targets vs where you are'], ['settings', 'sliders', 'Settings', 'Prices, costs, slabs, policies, Google Sheet']];
  return '<div class="more-grid">' + items.map(i => '<button class="card more-i" data-act="tab:' + i[0] + '">' + ic(i[1], 26) + '<span><b>' + i[2] + '</b><small>' + i[3] + '</small></span>' + ic('chevR', 18) + '</button>').join('') + '</div>';
}
