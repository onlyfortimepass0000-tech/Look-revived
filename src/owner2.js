/* =====================================================================
   OWNER 2 · payments & invoices, payroll, inventory, billing, rewards, settings
   Every rule is stored in S.cfg / S.inv and edited with the small table editor below.
   ===================================================================== */

O.modal = null; O.invAll = false; O.cm = { method: 'upi', tip: 0 }; O.st = 'biz'; O.svcCat = 'all'; O.invScope = 'month'; O.invQ = ''; O.custQ = ''; O.rec = null; O.invLimit = 40;

/* ---------- tiny table editor ---------- */
const ED = {
  inv: () => S.inv.products, rewards: () => S.cfg.loyalty.rewards, passes: () => S.cfg.passes, bundles: () => S.cfg.bundles, offers: () => S.cfg.offers,
  slabs: () => S.cfg.pay.slabs, svc: () => SERVICES, staff: () => STAFF, staffT: () => STAFF.map(s => S.staffTargets[s.id]),
  biz: () => [S.cfg.biz], policy: () => [S.cfg.policy], loyalty: () => [S.cfg.loyalty], pay: () => [S.cfg.pay], sheet: () => [S.cfg.sheet], rec: () => O.rec || []
};
function fld(sec, i, k, t, v, o) {
  o = o || {};
  const a = ' data-sec="' + sec + '" data-i="' + i + '" data-k="' + k + '" data-t="' + t + '"' + (o.label ? ' aria-label="' + esc(o.label) + '"' : '');
  if (t === 'check') return '<input type="checkbox"' + a + (v ? ' checked' : '') + '>';
  if (t === 'select') return '<select' + a + '>' + o.opts.map(x => '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>';
  if (t === 'time') return '<input type="time"' + a + ' value="' + pad(Math.floor(v / 60)) + ':' + pad(v % 60) + '">';
  if (t === 'number') return '<input type="number"' + a + ' value="' + (v == null ? '' : v) + '" step="' + (o.step || 1) + '" min="' + (o.min == null ? 0 : o.min) + '">';
  return '<input type="text"' + a + ' value="' + esc(v) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>';
}
function readSec(sec) {
  const arr = ED[sec] ? ED[sec]() : null; if (!arr) return;
  const dayRows = new Set();
  $$('[data-sec="' + sec + '"]').forEach(el => { if (el.dataset.t === 'day') dayRows.add(+el.dataset.i); });
  dayRows.forEach(i => { if (arr[i]) arr[i].days = []; });
  $$('[data-sec="' + sec + '"]').forEach(el => {
    const i = +el.dataset.i, k = el.dataset.k, t = el.dataset.t, row = arr[i]; if (!row) return;
    if (t === 'check') row[k] = el.checked;
    else if (t === 'day') { if (el.checked) row.days.push(+el.dataset.d); }
    else if (t === 'number') { const v = parseFloat(el.value); if (!isNaN(v)) row[k] = v; }
    else if (t === 'time') { const p = el.value.split(':'); if (p.length > 1) row[k] = (+p[0]) * 60 + (+p[1]); }
    else if (t === 'select' && /^-?\d+$/.test(el.value) && typeof row[k] === 'number') row[k] = +el.value;
    else row[k] = el.value;
  });
}
function readAll() { const seen = new Set(); $$('[data-sec]').forEach(el => seen.add(el.dataset.sec)); seen.forEach(readSec); }
function commit(sec) {
  readAll();
  if (sec === 'slabs') { const sl = S.cfg.pay.slabs.filter(s => s.rate >= 0); sl.sort((a, b) => (a.upTo || 1e12) - (b.upTo || 1e12)); if (sl.length) sl[sl.length - 1].upTo = 0; S.cfg.pay.slabs = sl.length ? sl : [{ upTo: 0, rate: 20 }]; }
  if (sec === 'svc') { SERVICES.forEach(s => { S.cfg.svcEdits[s.id] = { name: s.name, price: Math.max(0, Math.round(s.price)), dur: Math.max(5, Math.round(s.dur)), disp: Math.max(0, Math.round(s.disp)), active: s.active !== false }; }); reindex(); }
  if (sec === 'staff' || sec === 'staffT') { STAFF.forEach(s => { S.cfg.staffEdits[s.id] = { name: s.name, role: s.role, off: s.off }; }); reindex(); }
  bump(); save();
}
function btnSave(sec, label) { return '<button class="btn btn-primary btn-sm" data-act="ed-save:' + sec + '">' + ic('check', 16) + (label || 'Save changes') + '</button>'; }

/* =====================================================================
   MODALS
   ===================================================================== */
function modalHTML() {
  const m = O.modal; if (!m) return '';
  let inner = '';
  if (m.type === 'collect') inner = collectModal(m);
  else if (m.type === 'receipt') inner = receiptModal(m);
  else if (m.type === 'invoice') inner = invoiceModal(m);
  else if (m.type === 'cust') inner = custModal(m);
  else if (m.type === 'recipe') inner = recipeModal(m);
  return '<div class="modal-bg" data-act="modal:close"></div><div class="modal ' + (m.type === 'invoice' ? 'wide' : '') + '" role="dialog" aria-modal="true">' + inner + '</div>';
}
function mhead(title, ico) { return '<header class="md-h"><h3>' + ic(ico || 'wallet', 22) + title + '</h3><button class="ib" data-act="modal:close" aria-label="Close">' + ic('x', 20) + '</button></header>'; }

function collectModal(m) {
  const b = BID.get(m.id); if (!b) return mhead('Collect payment');
  const ym = ymOf(b.date), rec = {}; payroll(ym, rec);
  const sp = rec[b.id] || [];
  const disp = sp.reduce((a, x) => a + x.disp, 0), emp = sp.reduce((a, x) => a + x.comm, 0), tipShare = O.cm.tip * S.cfg.pay.tipStaff / 100;
  const extra = bevTotal(b.bev) + (b.passBuy && passDef(b.passBuy) ? passDef(b.passBuy).price : 0), svcPaid = b.total - extra, net = Math.max(0, svcPaid - disp), rest = net - emp;
  const tips = [0, 50, 100, 200];
  return mhead('Collect payment') + '<div class="md-b">' + (PAYMENTS.demo ? '<p class="demo-note">' + ic('info', 16) + '<span><b>Demo mode.</b> This only records the payment. No money moves and no payment request is sent to anyone.</span></p>' : '') + '<div class="cm-top"><div><b>' + esc(b.customer.name) + '</b><small>' + esc(b.id) + ' · ' + b.items.map(i => esc(SVC[i.svc].name)).join(' + ') + '</small></div><b class="cm-amt">' + inr(b.total) + '</b></div>' +
    '<h4>How is the customer paying?</h4><div class="seg" role="group">' + [['upi', 'UPI'], ['card', 'Card'], ['cash', 'Cash']].map(x => '<button data-act="cm-method:' + x[0] + '" class="' + (O.cm.method === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
    '<h4>Tip <small>goes to ' + (b.items.length > 1 ? 'the team who did the service' : esc(STF[b.items[0].staff].name)) + ' (' + S.cfg.pay.tipStaff + '%)</small></h4><div class="tipchips">' + tips.map(t => '<button class="cchip sm' + (O.cm.tip === t ? ' on' : '') + '" data-act="cm-tip:' + t + '">' + (t ? inr(t) : 'No tip') + '</button>').join('') + '<input id="cm-tip" type="number" min="0" step="10" placeholder="Other ₹" value="' + (tips.includes(O.cm.tip) ? '' : O.cm.tip) + '" aria-label="Custom tip"></div>' +
    '<div class="split"><h4>Where this money goes <small>(estimate at the employee\'s current slab)</small></h4>' +
    '<div class="sp-r"><span>Services paid' + (extra ? ' <small>(drinks / pass ' + inr(extra) + ' go to the salon)</small>' : '') + '</span><b>' + inr(svcPaid) + '</b></div><div class="sp-r"><span>− Disposable cost</span><b>−' + inr(disp) + '</b></div><div class="sp-r"><span>= Revenue to share</span><b>' + inr(net) + '</b></div>' +
    '<div class="sp-r"><span>→ Employee share (slab)</span><b>' + inr(emp) + '</b></div><div class="sp-r"><span>→ Salon keeps' + (extra ? ' <small>(+ ' + inr(extra) + ')</small>' : '') + '</span><b class="ok-t">' + inr(rest + extra) + '</b></div>' + (O.cm.tip ? '<div class="sp-r tip"><span>+ Tip to employee' + (b.items.length > 1 ? 's' : '') + '</span><b>' + inr(tipShare) + '</b></div>' : '') + '</div>' +
    '<div class="md-f"><button class="btn btn-ghost" data-act="modal:close">Cancel</button><button class="btn btn-primary" data-act="cm-ok">' + ic('wallet', 18) + 'Collect <span id="cm-tot">' + inr(b.total + O.cm.tip) + '</span></button></div></div>';
}
function receiptModal(m) {
  const b = BID.get(m.id); if (!b) return mhead('Payment received', 'checkCircle');
  const c = S.customers[b.customer.phone];
  return mhead('Payment received', 'checkCircle') + '<div class="md-b rc"><div class="done-ic">' + ic('check', 30) + '</div><h2>' + inr(b.total + (b.tip || 0)) + ' collected</h2><p class="sub">' + esc(b.customer.name) + ' · ' + METHOD[b.pay.method] + (b.tip ? ' · incl. ' + inr(b.tip) + ' tip' : '') + '</p>' +
    '<div class="ticket"><div><small>Invoice number</small><b>' + esc(b.inv.no) + '</b></div><div><small>Points earned</small><b>+' + (b.ptsEarned || 0) + '</b></div><div><small>Points balance</small><b>' + (c ? c.pts : 0) + '</b></div></div>' +
    '<div class="md-f col"><a class="btn btn-wa" href="' + esc(waUrl(b.customer.phone, waPay(b))) + '" target="_blank" rel="noopener">' + ic('chat', 18) + 'Send payment message on WhatsApp</a><button class="btn btn-ghost" data-act="inv:' + b.id + '">' + ic('receipt', 18) + 'View invoice</button><button class="btn btn-primary" data-act="modal:close">Done</button></div></div>';
}
function invoiceModal(m) {
  const b = BID.get(m.id); if (!b || !b.inv) return mhead('Invoice', 'receipt');
  const rec = {}; payroll(ymOf(b.date), rec); const sp = rec[b.id] || [];
  const disp = sp.reduce((a, x) => a + x.disp, 0), emp = sp.reduce((a, x) => a + x.comm, 0), gst = gstOf(b.total + 0), g = S.cfg.biz.gst;
  const rows = b.items.map(it => '<tr><td>' + esc(SVC[it.svc].name) + '<small>with ' + esc(STF[it.staff].name) + ' · ' + fmtTime(it.start) + '</small></td><td class="r">' + (it.price ? inr(it.price) : 'Free (points)') + '</td></tr>').join('');
  const d = b.disc || {};
  const dl = [['Package saving', d.bundle], ['Member discount', d.member], [b.offer || 'Offer', d.offer], ['Points redeemed', d.points]].filter(x => x[1]).map(x => '<tr><td>' + esc(x[0]) + '</td><td class="r">−' + inr(x[1]) + '</td></tr>').join('');
  return mhead('Invoice ' + esc(b.inv.no), 'receipt') + '<div class="md-b"><div class="inv-doc" id="invoice-print"><div class="inv-h"><div><b class="inv-b">' + esc(S.cfg.biz.name) + '</b><small>Tax invoice</small></div><div class="r"><b>' + esc(b.inv.no) + '</b><small>' + esc(dayLong(b.date)) + '</small></div></div>' +
    '<div class="inv-c"><div><small>Billed to</small><b>' + esc(b.customer.name) + '</b><small>' + fmtPhone(b.customer.phone) + '</small></div><div class="r"><small>Booking</small><b>' + esc(b.id) + '</b><small>Paid via ' + (METHOD[b.pay.method] || '—') + '</small></div></div>' +
    '<table class="tbl inv-t"><thead><tr><th>Service</th><th class="r">Amount</th></tr></thead><tbody>' + rows + (b.bev ? '<tr><td>' + esc(bevText(b.bev)) + '</td><td class="r">' + inr(bevTotal(b.bev)) + '</td></tr>' : '') + (b.passBuy && passDef(b.passBuy) ? '<tr><td>' + esc(passDef(b.passBuy).name) + '</td><td class="r">' + inr(passDef(b.passBuy).price) + '</td></tr>' : '') + dl +
    '<tr class="tt"><td>Total</td><td class="r">' + inr(b.total) + '</td></tr>' + (b.tip ? '<tr><td>Tip (thank you!)</td><td class="r">' + inr(b.tip) + '</td></tr><tr class="tt"><td>Amount received</td><td class="r">' + inr(b.total + b.tip) + '</td></tr>' : '') + '</tbody></table>' +
    '<p class="inv-g">' + (g ? 'Total includes GST @ ' + g + '% = ' + inr(gst) : 'GST not applicable') + (b.ptsEarned ? ' · Reward points earned: ' + b.ptsEarned : '') + '</p></div>' +
    '<div class="split no-print"><h4>Owner view — where this invoice goes</h4><div class="sp-r"><span>Disposable cost</span><b>' + inr(disp) + '</b></div>' + sp.map(x => '<div class="sp-r"><span>' + esc(STF[x.staff].name) + ' · ' + esc(SVC[x.svc].name) + ' <small>net ' + inr(x.net) + '</small></span><b>' + inr(x.comm) + '</b></div>').join('') +
    '<div class="sp-r"><span>Salon keeps</span><b class="ok-t">' + inr(b.total - disp - emp) + '</b></div></div>' +
    '<div class="md-f no-print"><a class="btn btn-wa" href="' + esc(waUrl(b.customer.phone, waPay(b))) + '" target="_blank" rel="noopener">' + ic('chat', 18) + 'WhatsApp</a><button class="btn btn-primary" data-act="inv-print">' + ic('print', 18) + 'Print / save PDF</button></div></div>';
}
function custModal(m) {
  const c = S.customers[m.phone]; if (!c) return mhead('Customer', 'user');
  const pass = passOf(m.phone), L = S.cfg.loyalty;
  return mhead(esc(c.name), 'user') + '<div class="md-b"><div class="dr-k"><div><small>Points</small><b>' + c.pts + '</b><em>worth ' + inr(c.pts * L.redeemValue) + '</em></div><div><small>Visits</small><b>' + (c.visits || 0) + '</b><em>' + fmtPhone(m.phone) + '</em></div><div><small>Pass</small><b>' + (pass ? esc(pass.def.name.replace('Look Revived Pass · ', '')) : 'None') + '</b><em>' + (pass ? 'till ' + esc(dayShort(pass.until)) : '') + '</em></div></div>' +
    '<h4>Adjust points</h4><div class="adj"><input id="adj-pts" type="number" step="10" placeholder="+100 or -50"><input id="adj-note" type="text" placeholder="Reason (optional)"><button class="btn btn-ghost btn-sm" data-act="cust-adj:' + m.phone + '">Apply</button></div>' +
    '<h4>Sell a Look Revived Pass</h4><div class="adj"><select id="adj-pass">' + S.cfg.passes.map(p => '<option value="' + p.id + '">' + esc(p.name) + ' · ' + inr(p.price) + ' · ' + p.days + ' days</option>').join('') + '</select><button class="btn btn-primary btn-sm" data-act="cust-pass:' + m.phone + '">Activate</button></div>' +
    '<h4>History</h4>' + (c.hist.length ? c.hist.slice(0, 10).map(h => '<div class="ac-h"><span>' + esc(h.n) + '<small>' + esc(dayShort(h.d)) + '</small></span><b class="' + (h.pts < 0 ? 'neg' : 'pos') + '">' + (h.pts > 0 ? '+' : '') + h.pts + '</b></div>').join('') : '<p class="muted">No activity yet.</p>') + '</div>';
}
function recipeModal(m) {
  const s = SVC[m.id], rows = O.rec || [];
  const opts = S.inv.products.map(p => [p.id, p.name + ' (' + p.unit + ')']);
  return mhead('Stock used by ' + esc(s.name), 'box') + '<div class="md-b"><p class="muted">When this service is completed, these quantities are taken out of stock automatically.</p>' +
    '<table class="tbl ed-t"><thead><tr><th>Product</th><th class="r">Quantity</th><th></th></tr></thead><tbody>' + rows.map((r, i) => '<tr><td>' + fld('rec', i, 'p', 'select', r.p, { opts }) + '</td><td class="r">' + fld('rec', i, 'q', 'number', r.q, { step: 0.5, label: 'Quantity' }) + '</td><td><button class="ib" data-act="rec-del:' + i + '" aria-label="Remove">' + ic('trash', 16) + '</button></td></tr>').join('') + '</tbody></table>' +
    '<div class="md-f"><button class="btn btn-ghost btn-sm" data-act="rec-add">' + ic('plus', 16) + 'Add product</button><span class="sp"></span><button class="btn btn-primary btn-sm" data-act="rec-save">Save</button></div></div>';
}

/* =====================================================================
   OVERVIEW EXTRAS · alerts and "where every rupee goes"
   ===================================================================== */
function ovAlerts() {
  const lows = lowStock(), pend = S.bookings.filter(b => b.date <= S.today && statusOf(b) === 'completed' && b.pay.status !== 'paid').length;
  const auto = S.bookings.filter(b => b.date === S.today && b.cancelBy === 'auto').length, items = [];
  if (lows.length) items.push(['bad', 'box', lows.length + ' product' + (lows.length > 1 ? 's' : '') + ' low on stock', 'Reorder: ' + lows.slice(0, 3).map(p => p.name).join(', ') + (lows.length > 3 ? '…' : ''), 'inventory']);
  if (pend) items.push(['warn', 'wallet', plural(pend, 'bill') + ' to collect', 'Completed visits waiting for payment', 'appointments']);
  if (auto) items.push(['mute', 'ban', plural(auto, 'booking') + ' auto-cancelled today', 'No-shows released after ' + S.cfg.policy.autoMin + ' min', 'appointments']);
  return items.length ? '<div class="alerts">' + items.map(x => '<button class="al ' + x[0] + '" data-act="tab:' + x[4] + '">' + ic(x[1], 20) + '<span><b>' + x[2] + '</b><small>' + x[3] + '</small></span>' + ic('chevR', 16) + '</button>').join('') + '</div>' : '';
}
function ovFlow(p) {
  const pr = payroll(p.ym).T, tot = pr.coll || 1, parts = [['Disposables', pr.disp], ['Employee pay (slab + incentive)', pr.comm + pr.inc], ['Salon keeps', pr.salon]];
  return card('Where every rupee goes', '<div class="mc-top"><div><b class="mc-v">' + inr(pr.coll) + '</b><small>billed this month</small></div></div><div class="segbar" role="img" aria-label="Split of revenue">' +
    parts.map((x, i) => '<span class="s' + (i + 1) + '" style="width:' + Math.max(0.5, x[1] / tot * 100) + '%" data-tip="' + esc('<div class="tt-h">' + x[0] + '</div><div class="tt-r"><b>' + inr(x[1]) + '</b><i>' + pctStr(x[1] / tot * 100, 0) + '</i></div>') + '"></span>').join('') + '</div>' +
    '<ul class="seg-leg">' + parts.map((x, i) => '<li><i class="sw s' + (i + 1) + '"></i>' + x[0] + '<b>' + inr(x[1]) + '</b><small>' + pctStr(x[1] / tot * 100, 0) + '</small></li>').join('') + '</ul>' +
    '<p class="muted">Tips of <b>' + inr(pr.tips) + '</b> are passed to employees on top of this. Edit the rules in <button class="link" data-act="tab:settings">Settings → Pay</button>.</p>', { sub: 'Billed − disposable cost − employee share = what the salon keeps', cls: 'c5' });
}

/* =====================================================================
   TEAM · payroll table
   ===================================================================== */
function payrollHTML(ym) {
  const pr = payroll(ym), T = pr.T, P = S.cfg.pay, isNow = ym === ymOf(S.today);
  const rows = STAFF.map(s => { const o = pr.by[s.id], sl = slabAt(o.net), t = S.staffTargets[s.id]; return { s, o, sl, t }; }).sort((a, b) => b.o.pay - a.o.pay);
  const body = rows.map(r => '<tr><td><b>' + esc(r.s.name) + '</b><small>' + esc(r.s.role) + '</small></td><td class="r">' + inr(r.o.rev) + '</td><td class="r">' + inr(r.o.disp) + '</td><td class="r">' + inr(r.o.net) + '</td>' +
    '<td class="r"><span class="chip ' + (r.sl.i ? 'good' : 'neutral') + '">' + r.sl.rate + '%</span></td><td class="r">' + inr(r.o.comm) + '</td>' +
    '<td class="r">' + (r.o.hit ? '<b class="ok-t">' + inr(r.o.inc) + '</b><small>target hit</small>' : '<span class="muted">' + inr(0) + '</span><small>needs ' + inrShort(Math.max(0, r.t.rev - r.o.rev)) + ' more</small>') + '</td>' +
    '<td class="r">' + inr(r.o.tips) + '</td><td class="r"><b>' + inr(r.o.pay) + '</b></td><td class="r">' + inr(r.o.salon) + '</td></tr>').join('');
  return card('Payroll & incentives · ' + monthLabel(ym), '<div class="tw"><table class="tbl pay-t"><thead><tr><th>Employee</th><th class="r">Service value</th><th class="r">Disposables</th><th class="r">Net revenue</th><th class="r">Slab</th><th class="r">Commission</th><th class="r">' + P.incentive + '% incentive</th><th class="r">Tips</th><th class="r">Total payout</th><th class="r">Salon share</th></tr></thead><tbody>' + body +
    '</tbody><tfoot><tr><td><b>Team total</b></td><td class="r">' + inr(rows.reduce((a, r) => a + r.o.rev, 0)) + '</td><td class="r">' + inr(T.disp) + '</td><td class="r">' + inr(rows.reduce((a, r) => a + r.o.net, 0)) + '</td><td></td><td class="r">' + inr(T.comm) + '</td><td class="r">' + inr(T.inc) + '</td><td class="r">' + inr(T.tips) + '</td><td class="r"><b>' + inr(T.comm + T.inc + T.tips) + '</b></td><td class="r"><b>' + inr(rows.reduce((a, r) => a + r.o.salon, 0)) + '</b></td></tr></tfoot></table></div>' +
    '<p class="muted pay-n">Net revenue = service value − customer discounts − disposable cost. Commission is paid <b>by slab</b>: ' + P.slabs.map((s, i) => s.rate + '%' + (s.upTo ? ' up to ' + inrShort(s.upTo) : ' above that')).join(' → ') + '. Reach the monthly target and the employee earns a further <b>' + P.incentive + '%</b> of their net revenue. <button class="link" data-act="csv:Payroll">' + ic('download', 14) + 'Export</button></p>',
    { sub: isNow ? 'Month to date · updates as services are completed' : 'Final for the month', fold: true });
}

function slabLine(o, t) {
  const sl = slabAt(o.net);
  return '<div class="sc-sl"><span>' + ic('percent', 14) + 'Slab <b>' + sl.rate + '%</b>' + (sl.next ? ' · ' + inrShort(Math.max(0, sl.next - o.net)) + ' to ' + sl.nextRate + '%' : ' · top slab') + '</span><span>' + (o.hit ? '<b class="ok-t">+' + inr(o.inc) + ' incentive</b>' : S.cfg.pay.incentive + '% incentive at ' + inrShort(t.rev)) + '</span></div>';
}

/* =====================================================================
   INVENTORY
   ===================================================================== */
function inventoryHTML() {
  const P = S.inv.products, lows = lowStock(), bySup = {};
  lows.forEach(p => { (bySup[p.supplier] = bySup[p.supplier] || { phone: p.phone, items: [] }).items.push(p); });
  const banner = lows.length ? '<div class="alertbar bad">' + ic('alert', 22) + '<div><b>' + plural(lows.length, 'product') + ' to reorder</b><span>' + lows.map(p => esc(p.name) + ' (' + p.stock + ' ' + p.unit + ')').join(' · ') + '</span></div></div>' +
    '<div class="sup">' + Object.keys(bySup).map(n => '<a class="btn btn-wa btn-sm" href="' + esc(waUrl(bySup[n].phone, waReorder(n, bySup[n].items))) + '" target="_blank" rel="noopener">' + ic('chat', 16) + 'Reorder from ' + esc(n) + ' (' + bySup[n].items.length + ')</a>').join('') + '</div>' :
    '<div class="alertbar ok">' + ic('checkCircle', 22) + '<div><b>All stocked up</b><span>Alerts appear here and as Chrome reminders when a product reaches its reorder level.</span></div></div>';
  const rows = P.map((p, i) => {
    const low = p.stock <= p.reorder, near = !low && p.stock <= p.reorder * 1.5;
    if (!O.invAll && !low && !near) return '';
    return '<tr class="' + (low ? 'lowrow' : '') + '"><td>' + fld('inv', i, 'name', 'text', p.name, { label: 'Product' }) + '</td><td class="u">' + fld('inv', i, 'unit', 'text', p.unit, { label: 'Unit' }) + '</td><td>' + fld('inv', i, 'stock', 'number', p.stock, { step: 'any', label: 'In stock' }) + '</td><td>' + fld('inv', i, 'reorder', 'number', p.reorder, { label: 'Reorder at' }) + '</td><td>' + fld('inv', i, 'restock', 'number', p.restock, { label: 'Restock quantity' }) + '</td><td>' + fld('inv', i, 'cost', 'number', p.cost, { step: 'any', label: 'Cost per unit' }) + '</td><td>' + fld('inv', i, 'supplier', 'text', p.supplier, { label: 'Supplier' }) + '</td><td>' + fld('inv', i, 'phone', 'text', p.phone, { label: 'Supplier phone' }) + '</td>' +
      '<td class="lv"><span class="chip ' + (low ? 'bad' : near ? 'warn' : 'good') + '">' + (low ? 'Reorder' : near ? 'Getting low' : 'OK') + '</span>' + meter(Math.min(100, p.stock / (p.reorder * 3 || 1) * 100), null, low ? 'bad' : near ? 'warn' : '') + '</td>' +
      '<td class="act"><button class="btn btn-ghost btn-xs" data-act="restock:' + p.id + '">+ ' + p.restock + '</button><button class="ib" data-act="inv-del:' + i + '" aria-label="Remove product">' + ic('trash', 16) + '</button></td></tr>';
  }).join('');
  const log = S.inv.log.slice(0, 10).map(l => { const p = prodOf(l.p); return '<li><span>' + new Date(l.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</span><b>' + esc(p ? p.name : l.p) + '</b><i class="' + (l.d < 0 ? 'neg' : 'pos') + '">' + (l.d > 0 ? '+' : '') + (Math.round(l.d * 10) / 10) + ' ' + esc(p ? p.unit : '') + '</i><small>' + esc(l.n) + '</small></li>'; }).join('');
  const val = P.reduce((a, p) => a + p.stock * p.cost, 0);
  return banner + '<div class="ap-sum"><div><small>Products</small><b>' + P.length + '</b></div><div><small>Stock value</small><b>' + inr(val) + '</b></div><div><small>Low / out</small><b class="' + (lows.length ? 'warn-t' : 'ok-t') + '">' + lows.length + '</b></div><span class="sp"></span><button class="btn btn-ghost btn-sm" data-act="csv:Inventory">' + ic('download', 16) + 'CSV</button><button class="btn btn-ghost btn-sm" data-act="inv-all">' + (O.invAll ? 'Only items to watch' : 'All ' + P.length + ' products') + '</button><button class="btn btn-ghost btn-sm" data-act="inv-add">' + ic('plus', 16) + 'Add product</button>' + btnSave('inv') + '</div>' +
    '<div class="card tw"><table class="tbl ed-t inv-tb"><thead><tr><th>Product</th><th>Unit</th><th>In stock</th><th>Reorder at</th><th>Restock qty</th><th>Cost / unit ₹</th><th>Supplier</th><th>Phone</th><th>Level</th><th></th></tr></thead><tbody>' + (rows.replace(/<tr/g, '<tr').trim() || '<tr><td colspan="10"><div class="empty">Nothing needs attention. Press <b>All ' + P.length + ' products</b> to see everything.</div></td></tr>') + '</tbody></table></div>' +
    '<div class="grid" style="margin-top:16px">' + card('Stock used by a service', '<p class="muted">Each completed service and pre-ordered drink takes its products out of stock automatically. Set the quantities per service in <button class="link" data-act="goset:svc">Settings → Services</button> (Recipe).</p>' +
      '<ul class="ulog">' + (log || '<li class="muted">Nothing used yet today. Move the salon clock forward to see stock drop.</li>') + '</ul>', { sub: 'Latest stock movements', cls: 'c12' }) + '</div>';
}

/* =====================================================================
   BILLING
   ===================================================================== */
function invList() {
  const ym = ymOf(S.today);
  let l = S.bookings.filter(b => b.inv);
  if (O.invScope === 'month') l = l.filter(b => b.date.slice(0, 7) === ym); else if (O.invScope === 'last') l = l.filter(b => b.date.slice(0, 7) === addMonths(ym, -1)); else if (O.invScope === 'today') l = l.filter(b => b.date === S.today);
  const q = O.invQ.trim().toLowerCase();
  if (q) l = l.filter(b => (b.inv.no + ' ' + b.customer.name + ' ' + b.customer.phone + ' ' + b.id).toLowerCase().includes(q));
  return l.sort((a, b) => b.inv.no.localeCompare(a.inv.no));
}
function billingHTML() {
  const all = invList(), list = all.slice(0, O.invLimit), tot = all.reduce((a, b) => a + b.total, 0), tips = all.reduce((a, b) => a + (b.tip || 0), 0), gst = all.reduce((a, b) => a + gstOf(b.total), 0);
  const scopes = [['today', 'Today'], ['month', 'This month'], ['last', 'Last month'], ['all', 'All']];
  const rows = list.map(b => '<tr><td><b>' + esc(b.inv.no) + '</b></td><td>' + esc(dayShort(b.date)) + '</td><td><b>' + esc(b.customer.name) + '</b><small>' + fmtPhone(b.customer.phone) + '</small></td><td class="svs-c"><div class="svs">' + apSvc(b) + '</div></td><td class="r"><b>' + inr(b.total) + '</b>' + (b.disc && b.disc.total ? '<small>after ' + inr(b.disc.total) + ' off</small>' : '') + '</td><td class="r">' + inr(gstOf(b.total)) + '</td><td>' + (METHOD[b.pay.method] || '') + '</td><td class="r">' + (b.tip ? inr(b.tip) : '—') + '</td><td class="r">' + (b.ptsEarned || 0) + '</td>' +
    '<td class="act"><button class="ib" data-act="inv:' + b.id + '" aria-label="View invoice">' + ic('receipt', 16) + '</button><a class="ib wa" href="' + esc(waUrl(b.customer.phone, waPay(b))) + '" target="_blank" rel="noopener" aria-label="WhatsApp payment message">' + ic('chat', 16) + '</a></td></tr>').join('');
  return '<div class="ap-tools"><div class="seg sm" role="group" aria-label="Period">' + scopes.map(s => '<button data-act="invscope:' + s[0] + '" class="' + (O.invScope === s[0] ? 'on' : '') + '">' + s[1] + '</button>').join('') + '</div>' +
    '<div class="ap-f"><label class="search">' + ic('search', 16) + '<input id="inv-q" type="search" placeholder="Invoice no, name, phone" value="' + esc(O.invQ) + '" autocomplete="off"></label></div></div>' +
    '<div class="ap-sum"><div><small>Invoices</small><b>' + all.length + '</b></div><div><small>Billed</small><b>' + inr(tot) + '</b></div><div><small>GST included</small><b>' + inr(gst) + '</b></div><div><small>Tips</small><b>' + inr(tips) + '</b></div><div><small>Next invoice no.</small><b>' + esc(nextInvPreview()) + '</b></div><span class="sp"></span><button class="btn btn-ghost btn-sm" data-act="csv:Invoices">' + ic('download', 16) + 'CSV</button><button class="btn btn-primary btn-sm" data-act="sheet-sync">' + ic('sheet', 16) + 'Send to Google Sheet</button></div>' +
    '<div class="card tw"><table class="tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Services</th><th class="r">Total</th><th class="r">GST</th><th>Paid via</th><th class="r">Tip</th><th class="r">Pts</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="10"><div class="empty">No invoices in this period.</div></td></tr>') + '</tbody></table></div>' +
    (all.length > list.length ? '<div class="more"><button class="btn btn-ghost" data-act="inv-more">Show more <small>(' + (all.length - list.length) + ' left)</small></button></div>' : '') +
    '<p class="muted" style="margin-top:12px">Invoice numbers are sequential per financial year (' + esc(S.cfg.biz.invPrefix) + '/' + fyOf(S.today) + '/00001…) and are never reused. Change the prefix and GST in Settings.</p>';
}

/* =====================================================================
   REWARDS · loyalty rules, free add-ons, passes, packages, offers, customers
   ===================================================================== */
function bundleRow(b, i) {
  const list = b.svc.reduce((a, id) => a + (SVC[id] ? SVC[id].price : 0), 0);
  const chips = b.svc.map(id => SVC[id] ? '<span class="mchip">' + esc(SVC[id].name) + '<button data-act="bn-rm:' + i + ':' + id + '" aria-label="Remove">' + ic('x', 12) + '</button></span>' : '').join('');
  return '<tr><td>' + fld('bundles', i, 'name', 'text', b.name, { label: 'Package name' }) + '</td><td class="bn-svc">' + chips + '<select data-bnadd="' + i + '" aria-label="Add service"><option value="">+ add service</option>' + SERVICES.filter(s => !b.svc.includes(s.id)).map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('') + '</select></td><td class="r">' + inr(list) + '</td><td>' + fld('bundles', i, 'price', 'number', b.price, { label: 'Package price' }) + '</td><td class="r ' + (list > b.price ? 'ok-t' : 'warn-t') + '">' + inr(list - b.price) + '</td><td>' + fld('bundles', i, 'active', 'check', b.active, { label: 'Active' }) + '</td><td><button class="ib" data-act="ed-del:bundles:' + i + '" aria-label="Delete">' + ic('trash', 16) + '</button></td></tr>';
}
function rewardsHTML() {
  const L = S.cfg.loyalty, svcOpts = SERVICES.map(s => [s.id, s.name + ' · ' + inr(s.price)]);
  const dayN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const loy = card('Points rules', '<div class="fgrid">' +
    '<label><span>Points per ₹100 spent</span>' + fld('loyalty', 0, 'earnPer100', 'number', L.earnPer100, { step: 0.5 }) + '</label>' +
    '<label><span>1 point is worth (₹)</span>' + fld('loyalty', 0, 'redeemValue', 'number', L.redeemValue, { step: 0.25 }) + '</label>' +
    '<label><span>Smallest coin step to redeem</span>' + fld('loyalty', 0, 'minRedeem', 'number', L.minRedeem) + '</label>' +
    '<label><span>Coins can cover up to (% of bill)</span>' + fld('loyalty', 0, 'maxPct', 'number', L.maxPct == null ? 100 : L.maxPct) + '</label>' +
    '<label class="chk"><span>Also earn points on drinks</span>' + fld('loyalty', 0, 'includeDrinks', 'check', L.includeDrinks) + '</label></div>' +
    '<p class="insight">' + ic('sparkle', 16) + '<span>Example: a <b>₹1,000</b> bill earns <b>' + Math.floor(1000 / 100 * L.earnPer100) + ' points</b> (worth ' + inr(Math.floor(1000 / 100 * L.earnPer100) * L.redeemValue) + '). Passes multiply the points.</span></p><div class="md-f">' + btnSave('loyalty') + '</div>', { cls: 'c5', fold: true, open: true, sub: 'Customers earn when payment is collected' });
  const rew = card('Free add-on rewards', '<table class="tbl ed-t"><thead><tr><th>Service</th><th class="r">Points</th><th></th></tr></thead><tbody>' + L.rewards.map((r, i) => '<tr><td>' + fld('rewards', i, 'svc', 'select', r.svc, { opts: svcOpts, label: 'Service' }) + '</td><td class="r">' + fld('rewards', i, 'pts', 'number', r.pts, { label: 'Points' }) + '</td><td><button class="ib" data-act="ed-del:rewards:' + i + '" aria-label="Delete">' + ic('trash', 16) + '</button></td></tr>').join('') + '</tbody></table><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="ed-add:rewards">' + ic('plus', 16) + 'Add reward</button><span class="sp"></span>' + btnSave('rewards') + '</div>', { cls: 'c7', fold: true, sub: 'Services a customer can claim free using points' });
  const pas = card('Look Revived Pass', '<div class="tw"><table class="tbl ed-t"><thead><tr><th>Name</th><th class="r">Price ₹</th><th class="r">Days</th><th class="r">Discount %</th><th class="r">Points ×</th><th>Perks (shown to customers)</th><th>On</th><th></th></tr></thead><tbody>' + S.cfg.passes.map((p, i) => '<tr><td>' + fld('passes', i, 'name', 'text', p.name, { label: 'Pass name' }) + '</td><td>' + fld('passes', i, 'price', 'number', p.price, { label: 'Price' }) + '</td><td>' + fld('passes', i, 'days', 'number', p.days, { label: 'Days valid' }) + '</td><td>' + fld('passes', i, 'disc', 'number', p.disc, { label: 'Discount %' }) + '</td><td>' + fld('passes', i, 'mult', 'number', p.mult, { step: 0.5, label: 'Points multiplier' }) + '</td><td>' + fld('passes', i, 'perk', 'text', p.perk, { label: 'Perks' }) + '</td><td>' + fld('passes', i, 'active', 'check', p.active, { label: 'Active' }) + '</td><td><button class="ib" data-act="ed-del:passes:' + i + '" aria-label="Delete">' + ic('trash', 16) + '</button></td></tr>').join('') + '</tbody></table></div><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="ed-add:passes">' + ic('plus', 16) + 'Add pass</button><span class="sp"></span>' + btnSave('passes') + '</div>', { cls: 'c12', fold: true, sub: 'A paid membership: discount on every service + faster points. Customers add it at checkout or you sell it from the customer list.' });
  const bun = card('Packages & bundles', '<div class="tw"><table class="tbl ed-t"><thead><tr><th>Name</th><th>Services included</th><th class="r">Separately</th><th class="r">Package price ₹</th><th class="r">Customer saves</th><th>On</th><th></th></tr></thead><tbody>' + S.cfg.bundles.map(bundleRow).join('') + '</tbody></table></div><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="ed-add:bundles">' + ic('plus', 16) + 'Add package</button><span class="sp"></span>' + btnSave('bundles') + '</div>', { cls: 'c12', fold: true, sub: 'Services sold together at one price. Shown on the customer app under Packages.' });
  const off = card('Offers', '<div class="tw"><table class="tbl ed-t"><thead><tr><th>Name</th><th>Type</th><th class="r">Value</th><th>Days</th><th>From</th><th>To</th><th class="r">Min spend ₹</th><th>On</th><th></th></tr></thead><tbody>' + S.cfg.offers.map((o, i) => '<tr><td>' + fld('offers', i, 'name', 'text', o.name, { label: 'Offer name' }) + '</td><td>' + fld('offers', i, 'kind', 'select', o.kind, { opts: [['pct', '% off'], ['flat', '₹ off']], label: 'Type' }) + '</td><td>' + fld('offers', i, 'value', 'number', o.value, { label: 'Value' }) + '</td><td><div class="days">' + dayN.map((d, n) => '<label><input type="checkbox" data-sec="offers" data-i="' + i + '" data-k="days" data-t="day" data-d="' + n + '"' + ((o.days.length === 0 || o.days.includes(n)) ? ' checked' : '') + ' aria-label="' + DOWL[n] + '">' + d + '</label>').join('') + '</div></td><td>' + fld('offers', i, 'from', 'time', o.from, { label: 'From' }) + '</td><td>' + fld('offers', i, 'to', 'time', o.to, { label: 'To' }) + '</td><td>' + fld('offers', i, 'min', 'number', o.min, { label: 'Minimum spend' }) + '</td><td>' + fld('offers', i, 'active', 'check', o.active, { label: 'Active' }) + '</td><td><button class="ib" data-act="ed-del:offers:' + i + '" aria-label="Delete">' + ic('trash', 16) + '</button></td></tr>').join('') + '</tbody></table></div><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="ed-add:offers">' + ic('plus', 16) + 'Add offer</button><span class="sp"></span>' + btnSave('offers') + '</div>', { cls: 'c12', fold: true, sub: 'Applied automatically at booking when the day, time and spend match. Ticking all days = every day.' });
  const q = O.custQ.trim().toLowerCase();
  let cs = Object.keys(S.customers).map(ph => Object.assign({ ph }, S.customers[ph]));
  if (q) cs = cs.filter(c => (c.name + ' ' + c.ph).toLowerCase().includes(q));
  cs.sort((a, b) => b.pts - a.pts);
  const cust = card('Customers · ' + cs.length, '<label class="search">' + ic('search', 16) + '<input id="cust-q" type="search" placeholder="Search name or phone" value="' + esc(O.custQ) + '" autocomplete="off"></label><div class="tw" style="margin-top:12px"><table class="tbl"><thead><tr><th>Customer</th><th class="r">Points</th><th>Pass</th><th class="r">Visits</th><th></th></tr></thead><tbody>' + cs.slice(0, 25).map(c => { const p = passOf(c.ph); return '<tr><td><b>' + esc(c.name) + '</b><small>' + fmtPhone(c.ph) + '</small></td><td class="r"><b>' + c.pts + '</b><small>' + inr(c.pts * L.redeemValue) + '</small></td><td>' + (p ? '<span class="chip live">' + ic('crown', 14) + esc(p.def.name.replace('Look Revived Pass · ', '')) + '</span><small>till ' + esc(dayShort(p.until)) + '</small>' : '<span class="muted">—</span>') + '</td><td class="r">' + (c.visits || 0) + '</td><td class="act"><button class="btn btn-ghost btn-xs" data-act="cust:' + c.ph + '">Manage</button></td></tr>'; }).join('') + '</tbody></table></div>' + (cs.length > 25 ? '<p class="muted">Showing top 25 by points — search to find others.</p>' : ''), { cls: 'c12', fold: true, sub: 'Adjust points or sell a pass' });
  return '<div class="grid">' + loy + rew + pas + bun + off + cust + '</div>';
}

/* =====================================================================
   SETTINGS
   ===================================================================== */
function settingsHTML() {
  const tabs = [['biz', 'Business & policies', 'sliders'], ['pay', 'Pay & incentives', 'wallet'], ['svc', 'Services & costs', 'scissors'], ['team', 'Team', 'users'], ['sheet', 'Google Sheet & alerts', 'sheet']];
  const nav = '<div class="seg sm st-nav" role="group" aria-label="Settings sections">' + tabs.map(t => '<button data-act="st:' + t[0] + '" class="' + (O.st === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>';
  return nav + ({ biz: setBiz, pay: setPay, svc: setSvc, team: setTeam, sheet: setSheet }[O.st] || setBiz)();
}
function setBiz() {
  const b = S.cfg.biz, p = S.cfg.policy;
  return '<div class="grid">' + card('Business', '<div class="fgrid"><label><span>Salon name</span>' + fld('biz', 0, 'name', 'text', b.name) + '</label><label><span>Salon WhatsApp number</span>' + fld('biz', 0, 'whatsapp', 'text', b.whatsapp, { ph: '919820000000' }) + '</label><label><span>GST included in prices (%)</span>' + fld('biz', 0, 'gst', 'number', b.gst, { step: 0.5 }) + '</label><label><span>Invoice prefix</span>' + fld('biz', 0, 'invPrefix', 'text', b.invPrefix) + '</label></div>' +
    '<p class="muted">Next invoice number: <b>' + esc(nextInvPreview()) + '</b>. Numbers continue in order and never repeat.</p><div class="md-f">' + btnSave('biz') + '</div>', { cls: 'c5', sub: 'Shown on invoices and WhatsApp messages' }) +
    card('Cancellation & reminders', '<div class="fgrid"><label><span>Customers can cancel up to (minutes before)</span>' + fld('policy', 0, 'cancelMin', 'number', p.cancelMin) + '</label><label><span>Auto-cancel if not arrived after (minutes)</span>' + fld('policy', 0, 'autoMin', 'number', p.autoMin) + '</label><label><span>Remind before appointment (minutes)</span>' + fld('policy', 0, 'remindMin', 'number', p.remindMin) + '</label><label class="chk"><span>Allow pass + offer discounts together</span>' + fld('policy', 0, 'stack', 'check', p.stack) + '</label></div>' +
    '<p class="insight">' + ic('info', 16) + '<span>Customers can cancel free until <b>' + p.cancelMin + ' min</b> before. If they have not checked in <b>' + p.autoMin + ' min</b> after the start time, the slot is released automatically. You can always cancel or check in from Bookings.</span></p><div class="md-f">' + btnSave('policy') + '</div>', { cls: 'c7', sub: 'Applies to the customer app and the owner dashboard' }) + '</div>';
}
function setPay() {
  const P = S.cfg.pay, ex = { a: +(O.exA || 1000), d: +(O.exD == null ? 60 : O.exD) }, sp = splitOf(ex.a, ex.d, 0);
  return '<div class="grid">' + card('Commission slabs (incremental)', '<table class="tbl ed-t"><thead><tr><th>Net revenue in a month up to ₹</th><th class="r">Employee share %</th><th></th></tr></thead><tbody>' + P.slabs.map((s, i) => '<tr><td>' + (i === P.slabs.length - 1 ? '<span class="muted">Everything above</span><input type="hidden" data-sec="slabs" data-i="' + i + '" data-k="upTo" data-t="number" value="0">' : fld('slabs', i, 'upTo', 'number', s.upTo, { step: 1000, label: 'Up to' })) + '</td><td class="r">' + fld('slabs', i, 'rate', 'number', s.rate, { step: 0.5, label: 'Rate' }) + '</td><td>' + (P.slabs.length > 1 ? '<button class="ib" data-act="ed-del:slabs:' + i + '" aria-label="Delete">' + ic('trash', 16) + '</button>' : '') + '</td></tr>').join('') + '</tbody></table>' +
    '<p class="muted">Incremental: each band pays its own rate on the revenue inside that band — like income-tax slabs. Net revenue = service price − disposable cost' + (P.discShared ? ' − discounts' : '') + '.</p><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="ed-add:slabs">' + ic('plus', 16) + 'Add slab</button><span class="sp"></span>' + btnSave('slabs') + '</div>', { cls: 'c5', sub: 'The more an employee brings in, the higher their rate' }) +
    card('Incentive, tips & discounts', '<div class="fgrid"><label><span>Target incentive (% of net revenue)</span>' + fld('pay', 0, 'incentive', 'number', P.incentive, { step: 0.5 }) + '</label><label><span>Tips that go to employees (%)</span>' + fld('pay', 0, 'tipStaff', 'number', P.tipStaff) + '</label><label class="chk"><span>Customer discounts also reduce the employee\'s base</span>' + fld('pay', 0, 'discShared', 'check', P.discShared) + '</label></div>' +
    '<p class="muted">When an employee reaches their <b>monthly target</b> (set in Targets / Team), they earn the incentive on all their net revenue that month. Tips are split among the employees who did the service in proportion to their service value.</p><div class="md-f">' + btnSave('pay') + '</div>', { cls: 'c7', sub: 'Owner decides every rule' }) +
    card('Try the calculation', '<div class="fgrid"><label><span>Customer pays (₹)</span><input id="ex-a" type="number" value="' + ex.a + '"></label><label><span>Disposable cost (₹)</span><input id="ex-d" type="number" value="' + ex.d + '"></label></div>' +
    '<div class="split" id="ex-out">' + exOut(sp, P) + '</div>', { cls: 'c12', fold: true, sub: 'Example: ₹1,000 service, ₹60 disposable → ₹940 is shared between the employee (by slab) and the salon' }) + '</div>';
}
function exOut(sp, P) {
  return '<div class="sp-r"><span>Customer pays</span><b>' + inr(sp.amount) + '</b></div><div class="sp-r"><span>− Disposable cost</span><b>−' + inr(sp.disp) + '</b></div><div class="sp-r"><span>= Revenue to share</span><b>' + inr(sp.net) + '</b></div>' +
    '<div class="sp-r"><span>→ Employee at slab 1 (' + sp.rate + '%)</span><b>' + inr(sp.comm) + '</b></div><div class="sp-r"><span>→ Salon keeps</span><b class="ok-t">' + inr(sp.salon) + '</b></div>' +
    '<div class="sp-r tip"><span>If the employee reaches target: extra ' + P.incentive + '% of net</span><b>+' + inr(sp.net * P.incentive / 100) + '</b></div>';
}
function setSvc() {
  const cats = [['all', 'All']].concat(CATS.map(c => [c.id, c.name]));
  const list = SERVICES.map((s, i) => ({ s, i })).filter(x => O.svcCat === 'all' || x.s.cat === O.svcCat);
  const rows = list.map(x => { const s = x.s, i = x.i, cost = svcStockCost(s.id); return '<tr><td>' + fld('svc', i, 'active', 'check', s.active !== false, { label: 'Offered' }) + '</td><td>' + fld('svc', i, 'name', 'text', s.name, { label: 'Name' }) + '<small>' + esc((CATS.find(c => c.id === s.cat) || {}).name || '') + ' · ' + ({ w: 'women', m: 'men', u: 'everyone' }[s.g]) + '</small></td><td>' + fld('svc', i, 'price', 'number', s.price, { label: 'Price' }) + '</td><td>' + fld('svc', i, 'dur', 'number', s.dur, { step: 5, label: 'Minutes' }) + '</td><td>' + fld('svc', i, 'disp', 'number', s.disp, { label: 'Disposable cost' }) + '</td><td class="r"><b>' + inr(s.price - s.disp) + '</b><small>' + pctStr(s.price ? s.disp / s.price * 100 : 0, 1) + ' disposable</small></td><td><button class="btn btn-ghost btn-xs" data-act="recipe:' + s.id + '">' + ic('box', 14) + 'Stock ' + (S.inv.recipes[s.id] || []).length + '</button><small>≈ ' + inr(cost) + ' of products</small></td></tr>'; }).join('');
  return '<div class="ap-tools"><div class="chips" data-keep="svcc">' + cats.map(c => '<button class="cchip sm ' + (O.svcCat === c[0] ? 'on' : '') + '" data-act="svccat:' + c[0] + '">' + esc(c[1]) + '</button>').join('') + '</div><div class="ap-f">' + btnSave('svc') + '</div></div>' +
    '<p class="muted" style="margin-bottom:10px">Disposable cost is taken off every time this service is done, <b>before</b> the employee and salon split the rest. Untick a service to hide it from customers.</p>' +
    '<div class="card tw"><table class="tbl ed-t"><thead><tr><th>On</th><th>Service</th><th>Price ₹</th><th>Mins</th><th>Disposable ₹</th><th class="r">After disposables</th><th>Stock used</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="card add-svc"><h3>Add a service</h3><div class="fgrid"><label><span>Name</span><input id="ns-name" type="text" placeholder="e.g. Protein hair treatment"></label><label><span>Category</span><select id="ns-cat">' + CATS.map(c => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('') + '</select></label><label><span>For</span><select id="ns-g"><option value="w">Women</option><option value="m">Men</option><option value="u">Everyone</option></select></label><label><span>Price ₹</span><input id="ns-price" type="number" value="999"></label><label><span>Minutes</span><input id="ns-dur" type="number" value="45" step="5"></label><label><span>Disposable ₹</span><input id="ns-disp" type="number" value="60"></label></div><div class="md-f"><button class="btn btn-primary btn-sm" data-act="svc-add">' + ic('plus', 16) + 'Add service</button></div></div>';
}
function setTeam() {
  const off = DOWL.map((d, i) => [i, d]);
  return card('Team & monthly targets', '<div class="tw"><table class="tbl ed-t"><thead><tr><th>Name</th><th>Role</th><th>Weekly off</th><th class="r">Monthly revenue target ₹</th><th class="r">Services target</th></tr></thead><tbody>' + STAFF.map((s, i) => '<tr><td>' + fld('staff', i, 'name', 'text', s.name, { label: 'Name' }) + '</td><td>' + fld('staff', i, 'role', 'text', s.role, { label: 'Role' }) + '</td><td>' + fld('staff', i, 'off', 'select', s.off, { opts: off, label: 'Weekly off' }) + '</td><td>' + fld('staffT', i, 'rev', 'number', S.staffTargets[s.id].rev, { step: 2500, label: 'Revenue target' }) + '</td><td>' + fld('staffT', i, 'svc', 'number', S.staffTargets[s.id].svc, { label: 'Services target' }) + '</td></tr>').join('') + '</tbody></table></div>' +
    '<p class="muted">Reaching the revenue target unlocks the ' + S.cfg.pay.incentive + '% incentive (see Pay & incentives). Existing bookings keep the stylist they were given.</p><div class="md-f">' + btnSave('staff', 'Save team & targets') + '</div>', { sub: 'Names, roles, days off and each person\'s monthly target' });
}
function setSheet() {
  const sh = S.cfg.sheet, ok = 'Notification' in window, perm = ok ? Notification.permission : 'unsupported';
  const tabs = Object.keys(sheetTabs());
  return '<div class="grid">' + card('Connect your Google Sheet', '<ol class="steps"><li>Open your Google Sheet → <b>Extensions → Apps Script</b>.</li><li>Paste the script below, set your own secret word, then <b>Deploy → New deployment → Web app</b> (access: <b>Anyone</b>).</li><li>Copy the web-app URL and the secret into the boxes here, then press <b>Test</b>.</li></ol>' +
    '<div class="fgrid"><label class="wide"><span>Web-app URL</span>' + fld('sheet', 0, 'url', 'text', sh.url, { ph: 'https://script.google.com/macros/s/…/exec' }) + '</label><label><span>Secret word</span>' + fld('sheet', 0, 'key', 'text', sh.key, { ph: 'same as in the script' }) + '</label><label class="chk"><span>Send every new invoice automatically</span>' + fld('sheet', 0, 'auto', 'check', sh.auto) + '</label></div>' +
    '<div class="md-f wrap">' + btnSave('sheet', 'Save') + '<button class="btn btn-ghost btn-sm" data-act="sheet-test">Test</button><button class="btn btn-primary btn-sm" data-act="sheet-sync">' + ic('sheet', 16) + 'Sync all tabs now</button></div>' +
    (sh.status ? '<p class="insight">' + ic('info', 16) + '<span>' + esc(sh.status) + (sh.last ? ' · ' + esc(sh.last) : '') + '<br><small>Google does not confirm back to the browser — check your sheet for the new tabs.</small></span></p>' : ''), { cls: 'c7', sub: 'Each kind of data goes to its own tab: ' + tabs.join(', ') }) +
    card('Apps Script', '<textarea class="code" readonly rows="14" id="apps-script">' + esc(APPS_SCRIPT) + '</textarea><div class="md-f"><button class="btn btn-ghost btn-sm" data-act="copy-script">Copy script</button></div>', { cls: 'c5', fold: true, sub: 'Paste into your sheet. Change CHANGE-ME to your secret word.' }) +
    card('Export without connecting', '<p class="muted">Download any tab as a CSV and import it into Google Sheets (File → Import).</p><div class="exp">' + tabs.map(t => '<button class="btn btn-ghost btn-sm" data-act="csv:' + t + '">' + ic('download', 14) + t + '</button>').join('') + '</div>', { cls: 'c7', fold: true }) +
    card('Chrome reminders', '<p class="muted">Get a browser notification when an appointment is about to start, when a booking is auto-cancelled and when stock runs low. Reminders appear while Look Revived is open in Chrome.</p><p>Status: <span class="chip ' + (S.cfg.notifOn ? 'good' : perm === 'denied' ? 'bad' : 'neutral') + '">' + (S.cfg.notifOn ? 'On' : perm === 'denied' ? 'Blocked in browser settings' : perm === 'unsupported' ? 'Not supported' : 'Off') + '</span></p><div class="md-f">' + (S.cfg.notifOn ? '<button class="btn btn-ghost btn-sm" data-act="notif-test">Send a test</button>' : '<button class="btn btn-primary btn-sm" data-act="notif-on">' + ic('bell', 16) + 'Turn on notifications</button>') + '</div><p class="muted"><small>Reminders when the browser is closed need a server and push messages — that comes with the live version.</small></p>', { cls: 'c5' }) + '</div>';
}

/* =====================================================================
   EVENTS
   ===================================================================== */
function closeModal() { O.modal = null; document.body.classList.remove('lock'); }
function owner2Click(e) {
  const el = e.target.closest('[data-act]'); if (!el) return false;
  const a = el.getAttribute('data-act').split(':'), act = a[0], v = a.slice(1).join(':');
  switch (act) {
    case 'modal': closeModal(); renderOwner(); break;
    case 'cm-method': O.cm.method = v; renderOwner(); break;
    case 'cm-tip': O.cm.tip = +v; renderOwner(); break;
    case 'cm-ok': { const b = collectPayment(O.modal.id, { method: O.cm.method, tip: O.cm.tip }); if (b) { O.modal = { type: 'receipt', id: b.id }; toast('Collected ' + inr(b.total + b.tip) + ' · invoice ' + b.inv.no, 'wallet'); } else closeModal(); renderOwner(); refreshChrome(); break; }
    case 'inv': O.modal = { type: 'invoice', id: v }; document.body.classList.add('lock'); renderOwner(); break;
    case 'inv-print': window.print(); break;
    case 'checkin': checkIn(v); toast('Checked in — the booking will not auto-cancel', 'checkCircle'); renderOwner(); break;
    case 'cust': O.modal = { type: 'cust', phone: v }; document.body.classList.add('lock'); renderOwner(); break;
    case 'cust-adj': { const n = parseInt($('#adj-pts').value, 10); if (!n) { toast('Enter a number of points, e.g. 100 or -50', 'alert'); break; } const c = S.customers[v]; c.pts = Math.max(0, c.pts + n); hist(c, n, $('#adj-note').value || 'Adjusted by owner'); save(); toast('Points updated · balance ' + c.pts, 'gift'); renderOwner(); break; }
    case 'cust-pass': { const d = passDef($('#adj-pass').value), c = S.customers[v]; if (d && c) { c.pass = { id: d.id, until: addDays(S.today, d.days) }; hist(c, 0, d.name + ' activated by owner'); save(); toast(d.name + ' activated for ' + c.name, 'crown'); } renderOwner(); break; }
    case 'ed-save': commit(v); toast('Saved', 'checkCircle'); renderOwner(); break;
    case 'ed-del': { const p = v.split(':'); readAll(); const arr = ED[p[0]](); if (arr.length > (p[0] === 'slabs' ? 1 : 0)) arr.splice(+p[1], 1); commit(p[0]); renderOwner(); break; }
    case 'ed-add': {
      readAll(); const sec = v;
      if (sec === 'rewards') S.cfg.loyalty.rewards.push({ svc: SERVICES[0].id, pts: 100 });
      else if (sec === 'passes') S.cfg.passes.push({ id: 'pass_' + Date.now(), name: 'New pass', price: 1499, days: 90, disc: 10, mult: 1.5, perk: '', active: true });
      else if (sec === 'bundles') S.cfg.bundles.push({ id: 'bn_' + Date.now(), name: 'New package', svc: [], price: 999, active: true });
      else if (sec === 'offers') S.cfg.offers.push({ id: 'of_' + Date.now(), name: 'New offer', kind: 'pct', value: 10, days: [], from: SALON.open, to: SALON.close, min: 0, active: true });
      else if (sec === 'slabs') { const sl = S.cfg.pay.slabs; sl.splice(sl.length - 1, 0, { upTo: (sl.length > 1 ? sl[sl.length - 2].upTo : 0) + 25000, rate: sl[sl.length - 1].rate }); }
      save(); renderOwner(); break;
    }
    case 'bn-rm': { readAll(); const p = v.split(':'); const b = S.cfg.bundles[+p[0]]; b.svc = b.svc.filter(id => id !== p[1]); save(); renderOwner(); break; }
    case 'inv-add': readAll(); S.inv.products.push({ id: 'p_' + Date.now(), name: 'New product', unit: 'pcs', cost: 0, stock: 0, reorder: 10, restock: 50, supplier: '', phone: '' }); save(); renderOwner(); break;
    case 'inv-all': readAll(); O.invAll = !O.invAll; renderOwner(); break;
    case 'inv-del': readAll(); S.inv.products.splice(+v, 1); save(); renderOwner(); break;
    case 'restock': readAll(); restock(v); toast('Restocked ' + prodOf(v).name, 'box'); renderOwner(); break;
    case 'invscope': O.invScope = v; O.invLimit = 40; renderOwner(); break;
    case 'inv-more': O.invLimit += 40; renderOwner(); break;
    case 'st': O.st = v; renderOwner(); break;
    case 'goset': O.tab = 'settings'; O.st = v; navigate('owner', 'settings', true); renderOwner({ top: true }); refreshChrome(); break;
    case 'svccat': readAll(); O.svcCat = v; renderOwner(); break;
    case 'svc-add': {
      const name = $('#ns-name').value.trim(); if (!name) { toast('Give the service a name', 'alert'); break; }
      readAll(); const cat = $('#ns-cat').value, g = $('#ns-g').value, skill = cat === 'hair' && g === 'm' ? 'barber' : cat;
      const id = 'c_' + Date.now();
      S.cfg.customSvc.push({ id, name, cat, skill, g, dur: Math.max(5, +$('#ns-dur').value || 30), price: Math.max(0, +$('#ns-price').value || 0), w: 1, pop: false, desc: '', active: true, disp: Math.max(0, +$('#ns-disp').value || 0) });
      applyCfg(); S.inv.recipes[id] = []; commit('svc'); toast(name + ' added — customers can book it now', 'checkCircle'); renderOwner(); break;
    }
    case 'recipe': readAll(); O.rec = (S.inv.recipes[v] || []).map(r => ({ p: r[0], q: r[1] })); O.modal = { type: 'recipe', id: v }; document.body.classList.add('lock'); renderOwner(); break;
    case 'rec-add': readSec('rec'); O.rec.push({ p: S.inv.products[0].id, q: 1 }); renderOwner(); break;
    case 'rec-del': readSec('rec'); O.rec.splice(+v, 1); renderOwner(); break;
    case 'rec-save': readSec('rec'); S.inv.recipes[O.modal.id] = O.rec.filter(r => r.q > 0).map(r => [r.p, r.q]); save(); closeModal(); toast('Stock usage saved', 'box'); renderOwner(); break;
    case 'csv': downloadCsv('look-revived-' + v.toLowerCase() + '-' + S.today, v); break;
    case 'copy-script': { const t = $('#apps-script'); t.select(); try { navigator.clipboard.writeText(APPS_SCRIPT); } catch (er) { document.execCommand('copy'); } toast('Script copied', 'checkCircle'); break; }
    case 'sheet-test': readAll(); save(); sheetPost('Log', 'append', ['Time', 'Message'], [[new Date().toISOString(), 'Look Revived connected']]).then(() => { S.cfg.sheet.status = 'Test row sent to the "Log" tab'; S.cfg.sheet.last = new Date().toLocaleTimeString(); save(); toast('Test sent — check the Log tab in your sheet', 'sheet'); renderOwner(); }).catch(() => toast('Add your web-app URL first', 'alert')); break;
    case 'sheet-sync': readAll(); save(); if (!S.cfg.sheet.url) { toast('Connect your sheet first (Settings → Google Sheet)', 'alert'); O.tab = 'settings'; O.st = 'sheet'; navigate('owner', 'settings', true); renderOwner({ top: true }); break; }
      toast('Sending to Google Sheet…', 'sheet', 1800); sheetSyncAll().then(n => { toast('Sent ' + n + ' tabs to your sheet', 'sheet'); renderOwner(); }).catch(() => toast('Could not reach the sheet — check the URL', 'alert')); break;
    case 'notif-on': enableNotifications(); break;
    case 'notif-test': notify('Look Revived', 'This is how reminders will look.'); break;
    default: return false;
  }
  return true;
}
function owner2Input(e) {
  const t = e.target;
  if (t.id === 'cm-tip') { O.cm.tip = Math.max(0, Math.round(+t.value || 0)); const b = BID.get(O.modal.id); const tt = $('#cm-tot'); if (tt && b) tt.textContent = inr(b.total + O.cm.tip); }
  else if (t.id === 'inv-q') { O.invQ = t.value; O.invLimit = 40; clearTimeout(owner2Input.t); owner2Input.t = setTimeout(() => renderOwner(), 200); }
  else if (t.id === 'cust-q') { O.custQ = t.value; clearTimeout(owner2Input.t); owner2Input.t = setTimeout(() => { readAll(); renderOwner(); const i = $('#cust-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); }
  else if (t.id === 'ex-a' || t.id === 'ex-d') { O.exA = +$('#ex-a').value || 0; O.exD = +$('#ex-d').value || 0; $('#ex-out').innerHTML = exOut(splitOf(O.exA, O.exD, 0), S.cfg.pay); }
}
function owner2Change(e) {
  const t = e.target;
  if (t.hasAttribute && t.hasAttribute('data-bnadd') && t.value) { readAll(); const b = S.cfg.bundles[+t.getAttribute('data-bnadd')]; if (b && !b.svc.includes(t.value)) b.svc.push(t.value); save(); renderOwner(); }
}
