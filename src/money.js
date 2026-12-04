/* =====================================================================
   MONEY · owner-editable rules, pricing & discounts, rewards, invoices,
   payroll (slabs, incentive, tips), inventory, policies, alerts,
   WhatsApp messages, Google Sheet sync.
   Everything the owner can change lives in S.cfg / S.inv (saved in the browser).
   ===================================================================== */

function defaultCfg() {
  return {
    biz: { name: 'Look Revived', whatsapp: '919820000000', gst: 18, invPrefix: 'LR' },
    loyalty: {
      earnPer100: 5,                 // points earned per ₹100 spent on services
      redeemValue: 1,                // ₹ of discount per point
      minRedeem: 10,                 // smallest redemption (coins)
      maxPct: 50,                    // coins may cover at most this % of the bill
      includeDrinks: false,
      rewards: [                     // free add-on services a customer can claim with points
        { svc: 'w_brow', pts: 80 }, { svc: 'w_lip', pts: 40 }, { svc: 'u_oilhead', pts: 300 }, { svc: 'u_mani', pts: 600 }, { svc: 'u_pedi', pts: 800 }
      ]
    },
    passes: [
      { id: 'pass_silver', name: 'Look Revived Pass · Silver', price: 999, days: 90, disc: 10, mult: 1.5, perk: '10% off every service · 1.5× points', active: true },
      { id: 'pass_gold', name: 'Look Revived Pass · Gold', price: 1999, days: 180, disc: 15, mult: 2, perk: '15% off every service · 2× points · free chai', active: true }
    ],
    bundles: [
      { id: 'bn1', name: 'Glow Up Package', svc: ['w_gold', 'u_mani', 'u_pedi'], price: 2399, active: true },
      { id: 'bn2', name: 'Pamper Day', svc: ['w_spa', 'u_pedi_spa', 'u_hns'], price: 2599, active: true },
      { id: 'bn3', name: 'Bridal Prep', svc: ['w_hydra', 'w_manipedi', 'w_arms', 'w_legs'], price: 4499, active: true },
      { id: 'bn4', name: 'Groom Grooming', svc: ['m_combo', 'm_facial', 'u_oilhead'], price: 1399, active: true }
    ],
    offers: [
      { id: 'of1', name: 'Weekday morning 15% off', kind: 'pct', value: 15, days: [1, 2, 3, 4], from: 600, to: 780, min: 0, active: true },
      { id: 'of2', name: '₹200 off on ₹2,000+', kind: 'flat', value: 200, days: [], from: 600, to: 1200, min: 2000, active: true }
    ],
    policy: { cancelMin: 30, autoMin: 15, remindMin: 30, stack: false },
    pay: {
      slabs: [{ upTo: 50000, rate: 20 }, { upTo: 100000, rate: 25 }, { upTo: 0, rate: 30 }],   // upTo = cumulative monthly net revenue; 0 = no limit
      incentive: 10,                 // % of the employee's net revenue once their monthly target is hit
      tipStaff: 100,                 // % of each tip that goes to the employees who did the service
      discShared: true               // discounts reduce the employee's base too
    },
    sheet: { url: '', key: '', auto: false, last: '', status: '' },
    svcEdits: {}, customSvc: [], staffEdits: {}, notifOn: false
  };
}
function defaultInv() {
  return { products: PRODUCTS.map(p => Object.assign({}, p)), recipes: JSON.parse(JSON.stringify(RECIPES)), bev: JSON.parse(JSON.stringify(BEV_RECIPES)), log: [] };
}
function reindex() {
  Object.keys(SVC).forEach(k => delete SVC[k]); SERVICES.forEach(s => { SVC[s.id] = s; });
  Object.keys(STF).forEach(k => delete STF[k]); STAFF.forEach(s => { STF[s.id] = s; });
}
/* rebuild the live service/staff lists from defaults + the owner's edits */
function applyCfg() {
  const c = S.cfg;
  SERVICES.length = 0; SVC_DEFAULT.forEach(s => SERVICES.push(Object.assign({}, s)));
  (c.customSvc || []).forEach(s => SERVICES.push(Object.assign({}, s)));
  STAFF.length = 0; STAFF_DEFAULT.forEach(s => STAFF.push(Object.assign({}, s)));
  SERVICES.forEach(s => { const e = c.svcEdits[s.id]; if (e) Object.assign(s, e); });
  STAFF.forEach(s => { const e = c.staffEdits[s.id]; if (e) Object.assign(s, e); });
  reindex();
}
const cleanPh = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

/* ---------- customers, passes, rewards ---------- */
function custGet(phone, name) {
  let c = S.customers[phone];
  if (!c) c = S.customers[phone] = { name: name || 'Guest', pts: 0, pass: null, visits: 0, hist: [], since: S.today };
  else if (name && (!c.name || c.name === 'Guest')) c.name = name;
  return c;
}
function passDef(id) { return S.cfg.passes.find(p => p.id === id) || null; }
function passOf(phone) {
  const c = S.customers[phone]; if (!c || !c.pass) return null;
  const def = passDef(c.pass.id); if (!def || c.pass.until < S.today) return null;
  return { def, until: c.pass.until };
}
function rewardPts(id) { const r = S.cfg.loyalty.rewards.find(x => x.svc === id); return r ? r.pts : Math.ceil(SVC[id].price / S.cfg.loyalty.redeemValue); }
function hist(c, pts, note) { c.hist.unshift({ d: S.today, pts, n: note }); if (c.hist.length > 30) c.hist.length = 30; }

/* ---------- offers & pricing ---------- */
function bestOffer(amount, date, start) {
  let best = null;
  for (const o of S.cfg.offers) {
    if (!o.active || amount < o.min) continue;
    if (o.days.length && !o.days.includes(dowOf(date))) continue;
    if (start != null) { if (start < o.from || start >= o.to) continue; }
    else if (o.from > SALON.open || o.to < SALON.close) continue;       // time-limited offer: unknown until a time is chosen
    const amt = o.kind === 'pct' ? Math.round(amount * o.value / 100) : Math.min(o.value, amount);
    if (amt > 0 && (!best || amt > best.amount)) best = { o, amount: amt };
  }
  return best;
}
/* One place that prices a booking. Used by the customer app and when the booking is created. */
function quote(o) {
  const L = S.cfg.loyalty, P = S.cfg.policy, free = new Set(o.free || []);
  const ids = o.ids || [];
  const lines = ids.map(id => ({ id, list: SVC[id].price, price: free.has(id) ? 0 : SVC[id].price, free: free.has(id), pts: free.has(id) ? rewardPts(id) : 0 }));
  const list = lines.reduce((a, l) => a + l.price, 0);
  let bundle = null, bundleDisc = 0;
  const bd = o.bundle ? S.cfg.bundles.find(b => b.id === o.bundle) : null;
  if (bd && bd.active && bd.svc.every(id => ids.includes(id) && !free.has(id))) {
    bundleDisc = Math.max(0, bd.svc.reduce((a, id) => a + SVC[id].price, 0) - bd.price); bundle = bd;
  }
  const after = list - bundleDisc;
  const ph = cleanPh(o.phone), pass = ph ? passOf(ph) : null;
  const member = pass ? Math.round(after * pass.def.disc / 100) : 0;
  const off = bestOffer(after, o.date, o.start), offer = off ? off.amount : 0;
  let dMember = member, dOffer = offer;
  if (!P.stack) { if (member >= offer) dOffer = 0; else dMember = 0; }
  let disc = Math.min(after, dMember + dOffer);
  const cust = ph ? S.customers[ph] : null, bal = cust ? cust.pts : 0;
  const rewardCost = lines.reduce((a, l) => a + l.pts, 0);
  let usePts = Math.max(0, Math.floor(o.usePts || 0));
  const maxByAmount = Math.floor((after - disc) * (L.maxPct || 100) / 100 / L.redeemValue);
  const maxUse = Math.max(0, Math.min(bal - rewardCost, maxByAmount));
  usePts = Math.min(usePts, maxUse);
  if (usePts < L.minRedeem) usePts = 0;
  const ptsDisc = usePts * L.redeemValue;
  const passBuy = o.passBuy ? passDef(o.passBuy) : null;
  const bevT = bevTotal(o.bev), passPrice = passBuy ? passBuy.price : 0;
  const svcPay = after - disc - ptsDisc;
  return {
    lines, list, bundle, bevT, passBuy, passPrice, usePts, maxUse, rewardCost, bal, offerName: dOffer ? off.o.name : '', memberName: dMember ? pass.def.name : '',
    disc: { bundle: bundleDisc, member: dMember, offer: dOffer, points: ptsDisc, total: bundleDisc + disc + ptsDisc },
    svcPay, total: svcPay + bevT + passPrice, error: rewardCost > bal ? 'points' : ''
  };
}

/* ---------- bookings: create / cancel / policy ---------- */
function createBooking(o) {
  const r = assignFlexible(o.date, o.start, o.ids, { prefer: o.prefer });
  if (!r.ok) return { ok: false, error: 'slot' };
  const ph = cleanPh(o.phone);
  const q = quote({ ids: o.ids, date: o.date, start: o.start, phone: ph, free: o.free, bundle: o.bundle, usePts: o.usePts, bev: o.bev, passBuy: o.passBuy });
  if (q.error) return { ok: false, error: q.error };
  const items = r.items.map(it => Object.assign({}, it, { price: q.lines.find(l => l.id === it.svc).price }));
  const b = makeBookingRecord({ date: o.date, items, name: o.name, phone: ph, bev: o.bev, source: o.source, notes: o.notes });
  b.total = q.total; b.disc = q.disc; b.ptsUsed = q.usePts + q.rewardCost; b.free = Array.from(o.free || []);
  b.bundle = q.bundle ? q.bundle.id : null; b.offer = q.offerName || ''; b.passBuy = q.passBuy ? q.passBuy.id : null;
  b.wa = !!o.wa; b.arrived = false; b.consumed = false;
  const c = custGet(ph, o.name);
  if (b.ptsUsed) { c.pts -= b.ptsUsed; hist(c, -b.ptsUsed, 'Redeemed · ' + b.id); }
  S.bookings.push(b); addIdx(b); bump(); save();
  return { ok: true, b };
}
function cancelCore(b, by) {
  b.status = 'cancelled'; b.cancelBy = by;
  if (b.ptsUsed) { const c = S.customers[b.customer.phone]; if (c) { c.pts += b.ptsUsed; hist(c, b.ptsUsed, 'Refund · ' + b.id); } b.ptsUsed = 0; }
}
function cancelBooking(id, by) { const b = BID.get(id); if (!b || b.status === 'cancelled') return; cancelCore(b, by || 'owner'); rebuildIdx(); save(); }
/* customers may cancel until `cancelMin` minutes before the start (owner can always cancel) */
function canCustomerCancel(b) {
  if (b.status !== 'booked' || statusOf(b) !== 'upcoming') return false;
  return b.date > S.today || b.start - S.clock >= S.cfg.policy.cancelMin;
}

/* ---------- invoices, payment, loyalty ---------- */
function fyOf(date) { const y = +date.slice(0, 4), m = +date.slice(5, 7), a = m >= 4 ? y : y - 1; return pad(a % 100) + '-' + pad((a + 1) % 100); }
function nextInvNo(date) { const fy = fyOf(date); S.invSeq[fy] = (S.invSeq[fy] || 0) + 1; return S.cfg.biz.invPrefix + '/' + fy + '/' + String(S.invSeq[fy]).padStart(5, '0'); }
function nextInvPreview() { const fy = fyOf(S.today); return S.cfg.biz.invPrefix + '/' + fy + '/' + String((S.invSeq[fy] || 0) + 1).padStart(5, '0'); }
function gstOf(total) { const g = S.cfg.biz.gst; return g ? total - total / (1 + g / 100) : 0; }
function earnBase(b) {
  const L = S.cfg.loyalty, pp = b.passBuy && passDef(b.passBuy) ? passDef(b.passBuy).price : 0;
  return Math.max(0, b.total - pp - (L.includeDrinks ? 0 : bevTotal(b.bev)));
}
function collectPayment(id, o) {
  o = o || {}; const b = BID.get(id);
  if (!b || b.pay.status === 'paid') return null;
  const L = S.cfg.loyalty;
  b.pay = { status: 'paid', method: o.method || 'upi', at: Date.now() };
  b.tip = Math.max(0, Math.round(o.tip || 0));
  b.inv = { no: nextInvNo(b.date), at: Date.now() };
  const c = custGet(b.customer.phone, b.customer.name), pass = passOf(b.customer.phone);
  b.ptsEarned = Math.floor(earnBase(b) / 100 * L.earnPer100 * (pass ? pass.def.mult : 1));
  c.pts += b.ptsEarned; c.visits = (c.visits || 0) + 1;
  if (b.ptsEarned) hist(c, b.ptsEarned, 'Earned · ' + b.inv.no);
  if (b.passBuy && passDef(b.passBuy)) { const d = passDef(b.passBuy); c.pass = { id: d.id, until: addDays(S.today, d.days) }; hist(c, 0, d.name + ' activated'); }
  bump(); save(); sheetAuto(b);
  return b;
}
function collectAllPending() {
  const ms = ['upi', 'upi', 'card', 'cash']; let n = 0;
  for (const b of S.bookings) if (statusOf(b) === 'completed' && b.pay.status !== 'paid') { collectPayment(b.id, { method: ms[n % ms.length] }); n++; }
  return n;
}

/* ---------- payroll: disposables → net → employee slab share → salon ---------- */
function marginalComm(a, b) {                       // commission on net revenue that falls between cumulative a and b
  let lo = 0, comm = 0;
  for (const s of S.cfg.pay.slabs) {
    const hi = s.upTo ? s.upTo : Infinity, from = Math.max(a, lo), to = Math.min(b, hi);
    if (to > from) comm += (to - from) * s.rate / 100;
    lo = hi; if (hi >= b) break;
  }
  return comm;
}
function slabAt(cum) { const sl = S.cfg.pay.slabs; for (let i = 0; i < sl.length; i++) if (!sl[i].upTo || cum < sl[i].upTo) return { i, rate: sl[i].rate, next: sl[i].upTo || 0, nextRate: sl[i + 1] ? sl[i + 1].rate : null }; const l = sl[sl.length - 1]; return { i: sl.length - 1, rate: l.rate, next: 0, nextRate: null }; }
function splitOf(amount, disp, cum) {               // the worked example: ₹1,000 − ₹60 = ₹940 → employee / salon
  const net = Math.max(0, amount - disp), comm = marginalComm(cum, cum + net);
  return { amount, disp, net, comm, salon: net - comm, rate: slabAt(cum).rate };
}
function payroll(ym, rec) {
  const P = S.cfg.pay, out = {};
  STAFF.forEach(s => { out[s.id] = { id: s.id, rev: 0, disc: 0, disp: 0, net: 0, comm: 0, inc: 0, tips: 0, svc: 0 }; });
  const T = { coll: 0, disp: 0, comm: 0, inc: 0, tips: 0, tipsKept: 0, disc: 0, bev: 0, pass: 0 };
  const list = S.bookings.filter(b => b.date.slice(0, 7) === ym && statusOf(b) === 'completed').sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  for (const b of list) {
    T.coll += b.total; T.bev += bevTotal(b.bev); if (b.passBuy && passDef(b.passBuy)) T.pass += passDef(b.passBuy).price;
    const dt = b.disc ? b.disc.total : 0, base = b.svcTotal || 0;
    for (const it of b.items) {
      const o = out[it.staff], alloc = base ? it.price / base * dt : 0, d = it.disp || 0;
      const net = Math.max(0, it.price - (P.discShared ? alloc : 0) - d);
      o.rev += it.price; o.disc += alloc; o.disp += d; o.svc++;
      const cm = marginalComm(o.net, o.net + net); o.comm += cm; o.net += net; T.disp += d; T.disc += alloc;
      if (rec) (rec[b.id] = rec[b.id] || []).push({ staff: it.staff, svc: it.svc, price: it.price, disp: d, net, comm: cm });
    }
    if (b.tip) {
      const tot = b.items.reduce((a, i) => a + i.price, 0), share = b.tip * P.tipStaff / 100;
      b.items.forEach(it => { out[it.staff].tips += share * (tot ? it.price / tot : 1 / b.items.length); });
      T.tips += share; T.tipsKept += b.tip - share;
    }
  }
  STAFF.forEach(s => {
    const o = out[s.id], t = S.staffTargets[s.id];
    o.inc = t && o.rev >= t.rev ? o.net * P.incentive / 100 : 0;
    o.hit = !!(t && o.rev >= t.rev);
    o.pay = o.comm + o.inc + o.tips; o.salon = o.net - o.comm - o.inc;
    T.comm += o.comm; T.inc += o.inc;
  });
  T.salon = T.coll - T.disp - T.comm - T.inc;
  return { by: out, T };
}

/* ---------- inventory ---------- */
function prodOf(id) { return S.inv.products.find(p => p.id === id); }
function useStock(pid, q, note) {
  const p = prodOf(pid); if (!p || !q) return;
  p.stock = Math.max(0, Math.round((p.stock - q) * 100) / 100);
  S.inv.log.unshift({ t: Date.now(), p: pid, d: -q, n: note }); if (S.inv.log.length > 60) S.inv.log.length = 60;
}
function consume(b) {
  if (b.consumed) return; b.consumed = true;
  for (const it of b.items) for (const r of (S.inv.recipes[it.svc] || [])) useStock(r[0], r[1], SVC[it.svc].name + ' · ' + b.id);
  if (b.bev) for (const r of (S.inv.bev[b.bev.id] || [])) useStock(r[0], r[1] * b.bev.qty, b.bev.name + ' · ' + b.id);
}
function lowStock() { return S.inv.products.filter(p => p.stock <= p.reorder); }
function restock(pid, qty) { const p = prodOf(pid); if (!p) return; qty = qty == null ? p.restock : qty; p.stock = Math.round((p.stock + qty) * 100) / 100; p.alerted = false; S.inv.log.unshift({ t: Date.now(), p: pid, d: qty, n: 'Restocked' }); save(); }
function svcStockCost(id) { return (S.inv.recipes[id] || []).reduce((a, r) => { const p = prodOf(r[0]); return a + (p ? p.cost * r[1] : 0); }, 0); }

/* ---------- alerts & reminders (toast + Chrome notification) ---------- */
function notify(title, body) {
  toast(title + ' — ' + body, 'bell', 5200);
  if (S.cfg.notifOn && 'Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body, icon: '' }); } catch (e) { /* ignore */ } }
}
function enableNotifications() {
  if (!('Notification' in window)) { toast('This browser does not support notifications', 'alert'); return; }
  Notification.requestPermission().then(p => {
    S.cfg.notifOn = p === 'granted'; save();
    toast(p === 'granted' ? 'Chrome notifications are on' : 'Notifications were blocked in the browser', p === 'granted' ? 'bell' : 'alert');
    if (p === 'granted') notify('Look Revived', 'Reminders and low-stock alerts will appear here.');
    renderAll();
  });
}
/* Idempotent housekeeping: arrivals, 15-min auto-cancel, stock use, reminders, low-stock alerts. */
function tick() {
  if (!S || !S.cfg) return false;
  let ch = false; const P = S.cfg.policy, auto = [], soon = [];
  for (const b of S.bookings) {
    if (b.date > S.today) continue;
    const st = statusOf(b);
    if (b.date < S.today) { if (!b.consumed && st === 'completed') { consume(b); ch = true; } continue; }
    if (b.status === 'booked' && !b.arrived) {
      if (b.willShow === true && S.clock >= b.start) { b.arrived = true; ch = true; }
      else if (S.clock >= b.start + P.autoMin) { cancelCore(b, 'auto'); ch = true; auto.push(b); continue; }
      else if (b.start > S.clock && b.start - S.clock <= P.remindMin) soon.push(b);
    }
    if (!b.consumed && statusOf(b) === 'completed') { consume(b); ch = true; }
  }
  if (ch) { rebuildIdx(); }
  if (S.alerts !== false && typeof UI !== 'undefined') {
    const fresh = soon.filter(b => !b.rem);
    if (UI.mode === 'owner' && fresh.length) {
      fresh.forEach(b => { b.rem = true; });
      notify('Coming up in ' + P.remindMin + ' min', fresh.length > 1 ? fresh.length + ' appointments, first ' + fmtTime(fresh[0].start) + ' · ' + fresh[0].customer.name : fmtTime(fresh[0].start) + ' · ' + fresh[0].customer.name);
    }
    if (UI.mode === 'customer' && UI.mine) soon.filter(b => UI.mine.has(b.id) && !b.remC).forEach(b => { b.remC = true; notify('Your appointment is soon', 'Today at ' + fmtTime(b.start) + ' · ' + b.items.map(i => SVC[i.svc].name).join(' + ')); });
    if (auto.length) notify('Auto-cancelled', auto.map(b => b.customer.name + ' (' + fmtTime(b.start) + ')').join(', ') + ' — not arrived within ' + P.autoMin + ' min');
    const lows = lowStock().filter(p => !p.alerted);
    if (lows.length && UI.mode === 'owner') {
      lows.forEach(p => { p.alerted = true; });
      notify('Low stock — time to reorder', lows.slice(0, 3).map(p => p.name).join(', ') + (lows.length > 3 ? ' +' + (lows.length - 3) + ' more' : ''));
      ch = true;
    }
  }
  if (ch) save();
  return ch;
}

/* ---------- WhatsApp (opens WhatsApp with the message ready to send) ---------- */
function waUrl(phone, text) { let p = String(phone || '').replace(/\D/g, ''); if (p.length === 10) p = '91' + p; return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text); }
function waCode(b) { return String((parseInt(b.id.replace(/\D/g, ''), 10) * 7919) % 10000).padStart(4, '0'); }
function waPay(b) {
  const c = S.customers[b.customer.phone], pts = b.ptsEarned || 0;
  return 'Hi ' + firstName(b.customer.name) + ', thank you for visiting ' + S.cfg.biz.name + '! ✅\nPayment of ' + inr(b.total + (b.tip || 0)) + ' received' + (b.pay.method ? ' via ' + METHOD[b.pay.method] : '') + '.\nInvoice: ' + (b.inv ? b.inv.no : '-') + '\n' +
    (pts ? 'You earned ' + pts + ' coins' + (c ? ' (balance ' + c.pts + ' coins = ' + inr(c.pts * S.cfg.loyalty.redeemValue) + ' off)' : '') + '.\n' : '') + 'See you again soon 💜';
}
function waBook(b) {
  return 'Hi ' + firstName(b.customer.name) + ', your appointment at ' + S.cfg.biz.name + ' is confirmed ✅\nBooking ' + b.id + ' · ' + dayShort(b.date) + ' · ' + fmtTime(b.start) + '\n' +
    b.items.map(i => '• ' + SVC[i.svc].name + ' with ' + STF[i.staff].name).join('\n') + (b.bev ? '\n• Drink: ' + bevText(b.bev) : '') + '\nTotal to pay at the salon: ' + inr(b.total) +
    '\nFree cancellation until ' + S.cfg.policy.cancelMin + ' min before. We hold your slot for ' + S.cfg.policy.autoMin + ' min after the start time.';
}
function waVerify(b) { return 'Hi ' + S.cfg.biz.name + ', I am confirming my booking ' + b.id + ' on ' + dayShort(b.date) + ' at ' + fmtTime(b.start) + '. Verification code: ' + waCode(b); }
function waReorder(supplier, items) {
  return 'Hi, this is ' + S.cfg.biz.name + '. Please send us:\n' + items.map(p => '• ' + p.name + ' — ' + p.restock + ' ' + p.unit).join('\n') + '\nPlease confirm price and delivery date. Thank you!';
}

/* ---------- Google Sheet: Apps Script web app + CSV ---------- */
const APPS_SCRIPT = [
  "var SECRET = 'CHANGE-ME';   // must match the secret you type in Look Revived",
  "function doPost(e) {",
  "  var d = JSON.parse(e.postData.contents);",
  "  if (d.key !== SECRET) return ContentService.createTextOutput('denied');",
  "  var ss = SpreadsheetApp.getActiveSpreadsheet();",
  "  var sh = ss.getSheetByName(d.tab) || ss.insertSheet(d.tab);",
  "  if (d.mode === 'append') {",
  "    if (sh.getLastRow() === 0) sh.appendRow(d.header);",
  "    d.rows.forEach(function (r) { sh.appendRow(r); });",
  "  } else {",
  "    sh.clearContents();",
  "    var all = [d.header].concat(d.rows);",
  "    sh.getRange(1, 1, all.length, d.header.length).setValues(all);",
  "    sh.setFrozenRows(1);",
  "  }",
  "  return ContentService.createTextOutput('ok');",
  "}"
].join('\n');

function sheetTabs() {
  const ym = ymOf(S.today), prev = addMonths(ym, -1), pr = payroll(ym);
  const bks = S.bookings.filter(b => b.date.slice(0, 7) >= prev).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const paid = S.bookings.filter(b => b.inv).sort((a, b) => a.inv.no.localeCompare(b.inv.no));
  return {
    Bookings: { header: ['Booking', 'Date', 'Start', 'End', 'Customer', 'Phone', 'Services', 'Stylists', 'Drink', 'Amount', 'Discount', 'Status', 'Payment', 'Method', 'Invoice', 'Tip', 'Source'],
      rows: bks.map(b => [b.id, b.date, fmtTime(b.start), fmtTime(b.end), b.customer.name, b.customer.phone, b.items.map(i => SVC[i.svc].name).join(' + '), b.items.map(i => STF[i.staff].name).join(' + '), b.bev ? bevText(b.bev) : '', Math.round(b.total), Math.round(b.disc ? b.disc.total : 0), statusOf(b), b.pay.status, b.pay.method || '', b.inv ? b.inv.no : '', b.tip || 0, b.source]) },
    Invoices: { header: ['Invoice no', 'Date', 'Booking', 'Customer', 'Phone', 'Services', 'Discount', 'Drink', 'Total', 'GST included', 'Method', 'Tip', 'Points earned'],
      rows: paid.map(invRow) },
    Payroll: { header: ['Month', 'Employee', 'Service value', 'Disposables', 'Net revenue', 'Commission', 'Incentive', 'Tips', 'Total payout', 'Salon share'],
      rows: STAFF.map(s => { const o = pr.by[s.id]; return [ym, s.name, Math.round(o.rev), Math.round(o.disp), Math.round(o.net), Math.round(o.comm), Math.round(o.inc), Math.round(o.tips), Math.round(o.pay), Math.round(o.salon)]; }) },
    Inventory: { header: ['Product', 'Unit', 'In stock', 'Reorder level', 'Status', 'Restock qty', 'Cost per unit', 'Supplier', 'Supplier phone'],
      rows: S.inv.products.map(p => [p.name, p.unit, p.stock, p.reorder, p.stock <= p.reorder ? 'LOW' : 'OK', p.restock, p.cost, p.supplier, p.phone]) },
    Customers: { header: ['Name', 'Phone', 'Points', 'Pass', 'Pass valid till', 'Visits'],
      rows: Object.keys(S.customers).map(ph => { const c = S.customers[ph], p = passOf(ph); return [c.name, ph, c.pts, p ? p.def.name : '', p ? p.until : '', c.visits || 0]; }) }
  };
}
function invRow(b) {
  return [b.inv.no, b.date, b.id, b.customer.name, b.customer.phone, b.items.map(i => SVC[i.svc].name).join(' + '), Math.round(b.disc ? b.disc.total : 0), Math.round(bevTotal(b.bev)), Math.round(b.total), Math.round(gstOf(b.total)), b.pay.method || '', b.tip || 0, b.ptsEarned || 0];
}
function toCsv(header, rows) {
  const q = v => { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [header].concat(rows).map(r => r.map(q).join(',')).join('\n');
}
function downloadCsv(name, tab) {
  const t = sheetTabs()[tab]; if (!t) return;
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(t.header, t.rows)], { type: 'text/csv' }));
    a.download = name + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast('Could not create the file here', 'alert'); }
}
function sheetPost(tab, mode, header, rows) {
  const sh = S.cfg.sheet; if (!sh.url) return Promise.reject(new Error('no url'));
  return fetch(sh.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: sh.key, tab, mode, header, rows }) });
}
function sheetAuto(b) {
  const sh = S.cfg.sheet; if (!sh.auto || !sh.url || !b.inv) return;
  sheetPost('Invoices', 'append', sheetTabs().Invoices.header, [invRow(b)]).then(() => { sh.last = new Date().toLocaleTimeString(); sh.status = 'Invoice ' + b.inv.no + ' sent'; save(); }).catch(() => { sh.status = 'Could not reach the sheet'; });
}
async function sheetSyncAll() {
  const tabs = sheetTabs(), names = Object.keys(tabs);
  for (const n of names) await sheetPost(n, 'replace', tabs[n].header, tabs[n].rows);
  S.cfg.sheet.last = new Date().toLocaleTimeString(); S.cfg.sheet.status = 'Sent ' + names.length + ' tabs: ' + names.join(', '); save();
  return names.length;
}

/* ---------- seed the money side of the demo (called at the end of seedState) ---------- */
function seedMoney(rng) {
  const L = S.cfg.loyalty;
  const paid = S.bookings.filter(b => b.pay.status === 'paid').sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  paid.forEach(b => {
    b.inv = { no: nextInvNo(b.date), at: parseDate(b.date).getTime() + b.end * 60000 };
    if (rng() < 0.32) b.tip = [50, 50, 100, 100, 200][Math.floor(rng() * 5)]; else b.tip = 0;
    b.ptsEarned = Math.floor(earnBase(b) / 100 * L.earnPer100);
  });
  S.bookings.forEach(b => {
    if (b.status === 'cancelled' && !b.cancelBy) b.cancelBy = 'customer';
    const c = custGet(b.customer.phone, b.customer.name);
    if (b.pay.status === 'paid') { c.pts += b.ptsEarned; c.visits = (c.visits || 0) + 1; }
  });
  const phones = Object.keys(S.customers);
  phones.forEach(ph => { const c = S.customers[ph]; const spent = Math.floor(c.pts * (0.2 + rng() * 0.45)); c.pts -= spent; if (spent) c.hist.unshift({ d: addDays(S.today, -Math.floor(rng() * 20) - 2), pts: -spent, n: 'Redeemed at the salon' }); if (c.pts > 0) c.hist.push({ d: addDays(S.today, -1), pts: c.pts, n: 'Balance from past visits' }); });
  phones.sort((a, b) => (S.customers[b].visits || 0) - (S.customers[a].visits || 0)).slice(0, 16).forEach((ph, i) => {
    S.customers[ph].pass = { id: i % 3 === 0 ? 'pass_gold' : 'pass_silver', until: addDays(S.today, 12 + Math.floor(rng() * 70)) };
  });
}
