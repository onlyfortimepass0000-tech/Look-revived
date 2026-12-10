/* ---------- Team view (#/team) — its own screen, owner-only (reuses the owner session, no extra PIN) ---------- */
const tDate = () => O.team.date || nowIST().date;
const tBook = (id, date) => oOn(date).filter(b => b.staff === id && ['confirmed', 'done', 'noshow', 'cancelled'].includes(b.status)).sort(oSortT);
const tUnassigned = () => oAll().filter(b => b.status === 'confirmed' && !b.staff && b.date >= nowIST().date).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start);
/* Earnings are worked out from completed bookings, so they update the moment you tap Attend → Done. */
function stEarn(id, from, to) {
  const l = oAll().filter(b => b.staff === id && b.status === 'done' && b.date >= from && b.date <= to);
  const c = l.reduce((a, b) => a + (b.collected || 0), 0), net = c - l.reduce((a, b) => a + (b.disp || 0), 0);
  const pct = Math.max(0, Math.min(100, +((oCfg().staff.find(s => s.id === id) || {}).commission) || 0));
  return { n: l.length, c, net, pct, com: Math.round(Math.max(0, net) * pct / 100) };
}
function earnBox(title, e) {
  return '<div class="t-earn"><h3>' + title + ' <small>' + e.n + (e.n === 1 ? ' service' : ' services') + '</small></h3><div class="t-fig"><div><small>Collected</small><b>' + inr(e.c) + '</b></div><div><small>After supplies</small><b>' + inr(e.net) + '</b></div><div><small>Commission' + (e.pct ? ' · ' + e.pct + '%' : '') + '</small>' + (e.pct ? '<b>' + inr(e.com) + '</b>' : '<b class="muted-t">—</b>') + '</div></div></div>';
}
function teamRow(b, assign, nextId) {
  const conf = b.status === 'confirmed';
  const here = conf && b.attended;
  return '<article class="t-bk ' + b.status + (here ? ' here' : '') + (b.id === nextId ? ' next' : '') + '"><div class="t-bk-t">' + fmtTime(b.start).replace(' ', '<small> ') + '</small></div><div class="t-bk-m"><b>' + esc(b.name) + '</b><span>' + (b.id === nextId ? '<em class="t-next">Next up</em> ' : '') + esc(itemsText(b)) + (assign ? ' · ' + relDay(b.date) : '') + '</span>' +
    (assign ? '<label class="sel"><span>Give to</span><select data-act="o-t-assign" data-arg="' + esc(b.id) + '"><option value="">Choose stylist…</option>' + freeStaff(b).map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select></label>' : '') + '</div>' +
    (conf && !assign ? '<div class="t-bk-a">' + (here ? '<span class="chip good">Attended</span><button class="btn btn-ghost btn-sm" data-act="o-t-att" data-arg="' + esc(b.id) + '|0">Unattend</button>' : '<button class="btn btn-primary btn-sm" data-act="o-t-att" data-arg="' + esc(b.id) + '|1">' + ic('check', 14) + ' Attend</button><button class="btn btn-ghost btn-sm danger" data-act="o-t-cancel" data-arg="' + esc(b.id) + '">' + ic('x', 14) + ' Cancel</button>') + '</div>' : (conf ? '' : '<div class="t-bk-a">' + chip(b.status) + '</div>')) + '</article>';
}
function teamHTML() {
  const t = nowIST().date, d = oCfg(), sel = O.team.sel, date = tDate();
  const cnt = id => oOn(t).filter(b => b.staff === id && ['confirmed', 'done'].includes(b.status)).length;
  if (sel === '_un') { const l = tUnassigned();
    return undoSlot() + '<button class="linkb back-b" data-act="o-t-sel" data-arg="">‹ All stylists</button><div class="cal-h"><h2 class="sec-h">Not assigned yet <em class="pill">' + l.length + '</em></h2></div>' +
      (l.length ? l.map(b => teamRow(b, true)).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('check', 24) + '</div><b>Everyone is assigned</b></div>'); }
  const st = d.staff.find(x => x.id === sel);
  if (st) {
    const l = tBook(st.id, date), mon = t.slice(0, 7), nx = date >= t ? (l.find(b => b.status === 'confirmed' && !b.attended) || {}).id : '';
    return undoSlot() + '<button class="linkb back-b" data-act="o-t-sel" data-arg="">‹ All stylists</button>' +
      '<div class="t-who"><span class="av">' + esc(initials(st.name || '?')) + '</span><h2>' + esc(st.name) + '</h2></div>' +
      '<div class="t-earns">' + earnBox('Today', stEarn(st.id, t, t)) + earnBox(mName(t) + ' so far', stEarn(st.id, mon + '-01', mon + '-31')) + '</div>' +
      (stEarn(st.id, t, t).pct ? '' : '<p class="fine left">Set this stylist’s commission % in Owner → More → Settings → Stylists.</p>') +
      '<div class="t-day"><button class="icon-b" aria-label="Previous day" data-act="o-tday" data-arg="' + addDays(date, -1) + '">‹</button><div><b>' + (date === t ? 'Today' : longDay(date)) + '</b><small>' + l.filter(b => b.status !== 'cancelled').length + ' customer' + (l.filter(b => b.status !== 'cancelled').length === 1 ? '' : 's') + (date === t ? ' · ' + longDay(date) : '') + '</small></div><button class="icon-b" aria-label="Next day" data-act="o-tday" data-arg="' + addDays(date, 1) + '">›</button></div>' +
      (date !== t ? '<div class="center"><button class="linkb" data-act="o-tday" data-arg="' + t + '">Back to today</button></div>' : '') +
      (l.length ? l.map(b => teamRow(b, false, nx)).join('') : '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>No customers ' + (date === t ? 'today' : 'this day') + '</b><p>Confirmed bookings for ' + esc(st.name) + ' show up here.</p></div>');
  }
  const un = tUnassigned();
  return undoSlot() + '<div class="cal-h"><h2 class="sec-h">Stylists <em class="pill">' + d.staff.length + '</em></h2></div>' +
    '<div class="t-list">' + d.staff.map(s => { const n = cnt(s.id); return '<button class="t-row" data-act="o-t-sel" data-arg="' + esc(s.id) + '"><span class="av">' + esc(initials(s.name || '?')) + '</span><b>' + esc(s.name) + '</b><small>' + (n ? n + ' today' : 'free today') + '</small>' + ic('chev', 16) + '</button>'; }).join('') +
    (un.length ? '<button class="t-row warn" data-act="o-t-sel" data-arg="_un"><span class="av">?</span><b>Not assigned</b><small>' + un.length + ' waiting</small>' + ic('chev', 16) + '</button>' : '') + '</div>' +
    '<p class="fine left">Tap a name to see their customers day by day. Add, rename or remove stylists in Owner → More → Settings.</p>';
}
function renderTeam() {
  applySeason();
  if (!O.authed && !O.sample) { renderLogin(); return; }
  const cfg = oCfg();
  $('#view').innerHTML = '<div class="shell o-shell t-shell">' + (O.sample ? '<div class="sample-bar">' + ic('eye', 16) + '<span><b>Sample view</b> — made-up data. Nothing here is real.</span><button class="btn btn-ghost btn-xs" data-act="o-sample-off">Back to live</button></div>' : '') +
    '<div class="o-head"><div><span class="o-date">' + longDay(nowIST().date) + '</span><h1>Team</h1><small><i id="net" class="net ' + (S.net === 'ok' ? 'ok' : 'down') + '"></i>' + esc(cfg.salon.name) + ' · ' + (O.sample ? 'Sample data' : S.net === 'ok' ? 'Live · syncing' : 'Reconnecting…') + '</small></div></div>' +
    '<div class="o-body">' + teamHTML() + '</div></div><div id="modal-host">' + modalHTML() + '</div>';
  oUndo();
}
