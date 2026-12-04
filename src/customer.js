/* =====================================================================
   CUSTOMER APP · 4 steps: Services → Date & time → Stylist & extras → Confirm
   ===================================================================== */

const C = { step: 1, g: 'w', cat: 'all', cart: [], date: null, time: null, prefer: {}, swap: null, bev: null, name: '', phone: '', notes: '', done: null, info: null, free: [], fromReward: [], bundle: null, usePts: 0, passBuy: null, wa: true, acct: false };
const STEP_NAMES = ['Services', 'Date & time', 'Stylist & extras', 'Confirm'];

function cReset(keepContact) {
  const n = C.name, p = C.phone;
  Object.assign(C, { step: 1, g: C.g || 'w', cat: 'all', cart: [], date: S.today, time: null, prefer: {}, swap: null, bev: null, done: null, info: null, notes: '', free: [], fromReward: [], bundle: null, usePts: 0, passBuy: null, acct: false });
  if (keepContact) { C.name = n; C.phone = p; } else { C.name = ''; C.phone = ''; }
}
const cleanPhone = cleanPh;
const phoneOk = v => /^[6-9]\d{9}$/.test(cleanPhone(v));
const firstName = n => String(n).split(' ')[0];

/* ---------- derived booking summary ---------- */
function cSummary() {
  const res = C.time != null && C.cart.length ? assignFlexible(C.date, C.time, C.cart, { prefer: C.prefer }) : null;
  const items = res && res.ok ? res.items : null;
  const svcs = items ? items.map(i => SVC[i.svc]) : C.cart.map(id => SVC[id]);
  const dur = svcs.reduce((a, s) => a + s.dur, 0);
  const q = quote({ ids: C.cart, date: C.date, start: C.time, phone: cleanPhone(C.phone), free: C.free, bundle: C.bundle, usePts: C.usePts, bev: C.bev, passBuy: C.passBuy });
  return { res, items, svcs, dur, svcTotal: q.list, bevT: q.bevT, total: q.total, q, reordered: !!(res && res.reordered), end: items ? items[items.length - 1].end : null };
}
function cValidContact() { return C.name.trim().length >= 2 && phoneOk(C.phone); }
function cCanNext() {
  if (C.step === 1) return C.cart.length > 0;
  if (C.step === 2) return C.time != null;
  if (C.step === 3) return true;
  if (C.step === 4) return cValidContact();
  return false;
}

/* ---------- live status of the floor ---------- */
function liveSummary() {
  const f = floorNow();
  const busy = f.filter(x => x.state === 'busy'), free = f.filter(x => x.state === 'free');
  const onDuty = f.filter(x => ['busy', 'free', 'break'].includes(x.state)).length;
  const nextFree = busy.length ? Math.min.apply(null, busy.map(x => x.until)) : null;
  return { f, busy: busy.length, free: free.length, onDuty, nextFree };
}
function floorCard(x, relevant) {
  const st = x.st;
  let txt = '', cls = x.state;
  if (x.state === 'busy') txt = 'With a client · free ~' + fmtTime(x.until);
  else if (x.state === 'free') txt = 'Free now' + (x.nextAt < SALON.close ? ' · till ' + fmtTime(x.nextAt) : '');
  else if (x.state === 'break') txt = 'On break · back ' + fmtTime(x.until);
  else if (x.state === 'off') txt = 'Day off';
  else if (x.state === 'soon') txt = 'Starts ' + fmtTime(x.at);
  else txt = 'Done for the day';
  return '<div class="fl ' + cls + (relevant ? ' rel' : '') + '">' + avatar(st, 34) + '<div><b>' + esc(firstName(st.name)) + '</b><span>' + esc(txt) + '</span></div><i class="dot" aria-hidden="true"></i></div>';
}

/* ---------- render ---------- */
function renderCustomer(opts) {
  opts = opts || {};
  const root = $('#view');
  const keep = {};
  $$('[data-keep]', root).forEach(el => { keep[el.getAttribute('data-keep')] = el.scrollLeft; });
  const sy = window.scrollY;

  const sum = cSummary();
  let body = '';
  if (C.step === 1) body = step1();
  else if (C.step === 2) body = step2(sum);
  else if (C.step === 3) body = step3(sum);
  else if (C.step === 4) body = step4(sum);
  else body = stepDone();

  const showSide = C.step <= 4;
  root.innerHTML =
    '<div class="cust' + (showSide ? '' : ' solo') + '"><div class="cust-main">' +
    (C.step === 1 ? heroHTML() : '') +
    (C.step <= 4 ? stepperHTML() : '') +
    '<div class="step' + (opts.anim ? ' anim' : '') + '">' + body + '</div></div>' +
    (showSide ? '<aside class="cust-side">' + summaryHTML(sum) + '</aside>' : '') + '</div>' +
    (showSide ? mobileBarHTML(sum) : '') + (C.acct ? accountHTML() : '');

  $$('[data-keep]', root).forEach(el => { const k = el.getAttribute('data-keep'); if (keep[k] != null) el.scrollLeft = keep[k]; });
  if (opts.top) window.scrollTo({ top: 0, behavior: 'auto' }); else window.scrollTo({ top: sy, behavior: 'auto' });
  if (opts.scrollTo) { const t = $(opts.scrollTo, root); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function go(step) { C.step = step; C.swap = null; C.info = null; renderCustomer({ anim: true, top: true }); }

function heroHTML() {
  const L = liveSummary();
  const status = S.clock >= SALON.close ? 'We have closed for today' : L.free > 0 ? plural(L.free, 'stylist') + ' free right now' : (L.nextFree ? 'Next stylist free at ' + fmtTime(L.nextFree) : 'Fully booked for now');
  return '<section class="c-hero"><div class="c-hero-t"><p class="eyebrow">' + esc(SALON.tag) + '</p>' +
    '<h1>Look good.<br><em>Feel revived.</em></h1>' +
    '<p class="lead">Pick your services, choose a time, and we will match you with the right stylist — no calls, no waiting. Pay at the salon.</p></div>' +
    '<div class="live-card"><div class="live-h"><span class="pulse" aria-hidden="true"></span>Live in the salon</div>' +
    '<div class="live-big">' + esc(status) + '</div>' +
    '<div class="live-s">' + L.busy + ' of ' + L.onDuty + ' team members with clients · open till ' + fmtTime(SALON.close) + '</div></div></section>';
}
function stepperHTML() {
  return '<nav class="stepper" aria-label="Booking steps"><ol>' + STEP_NAMES.map((n, i) => {
    const k = i + 1, cls = k === C.step ? 'on' : k < C.step ? 'done' : '';
    const inner = '<span class="n">' + (k < C.step ? ic('check', 14) : k) + '</span><span class="t">' + n + '</span>';
    return '<li class="' + cls + '">' + (k < C.step ? '<span role="button" tabindex="0" data-act="step:' + k + '">' + inner + '</span>' : '<span>' + inner + '</span>') + '</li>';
  }).join('') + '</ol><div class="stepper-m"><b>Step ' + C.step + ' of 4</b> · ' + STEP_NAMES[C.step - 1] + '<span class="bar"><i style="width:' + (C.step * 25) + '%"></i></span></div></nav>';
}

/* ---------- step 1 · services ---------- */
function visibleServices() { return SERVICES.filter(s => s.active !== false && (s.g === C.g || s.g === 'u')); }
function step1() {
  const vis = visibleServices();
  const cats = CATS.filter(c => vis.some(s => s.cat === c.id));
  const bn = visibleBundles();
  const chips = [{ id: 'all', name: 'All services' }].concat(bn.length ? [{ id: 'bundles', name: 'Packages' }] : [], cats.map(c => ({ id: c.id, name: C.g === 'm' ? c.nameM : c.name })));
  if (C.cat !== 'all' && C.cat !== 'bundles' && !cats.some(c => c.id === C.cat)) C.cat = 'all';
  const groups = C.cat === 'bundles' ? '' : cats.filter(c => C.cat === 'all' || C.cat === c.id).map(c => {
    const list = vis.filter(s => s.cat === c.id);
    return '<div class="grp"><h3>' + ic(c.icon, 18) + (C.g === 'm' ? c.nameM : c.name) + '<small>' + list.length + '</small></h3><div class="svc-grid">' + list.map(svcCard).join('') + '</div></div>';
  }).join('');
  const pk = bn.length && (C.cat === 'all' || C.cat === 'bundles') ? '<div class="grp"><h3>' + ic('gift', 18) + 'Packages &amp; bundles<small>' + bn.length + '</small></h3><div class="bn-grid">' + bn.map(bundleCard).join('') + '</div></div>' : '';
  return rewardsStrip() + offersBanner() +
    '<div class="who"><div class="seg" role="group" aria-label="Who is this for">' +
    '<button data-act="g:w" class="' + (C.g === 'w' ? 'on' : '') + '" aria-pressed="' + (C.g === 'w') + '">' + ic('sparkle', 16) + 'Women</button>' +
    '<button data-act="g:m" class="' + (C.g === 'm' ? 'on' : '') + '" aria-pressed="' + (C.g === 'm') + '">' + ic('scissors', 16) + 'Men</button></div>' +
    '<span class="hint">' + vis.length + ' services · prices include all taxes</span></div>' +
    '<div class="chips" data-keep="cats">' + chips.map(c => '<button class="cchip ' + (C.cat === c.id ? 'on' : '') + '" data-act="cat:' + c.id + '">' + esc(c.name) + '</button>').join('') + '</div>' +
    pk + groups;
}
function visibleBundles() { return S.cfg.bundles.filter(b => b.active && b.svc.length && b.svc.every(id => SVC[id] && SVC[id].active !== false && (SVC[id].g === 'u' || SVC[id].g === C.g))); }
function bundleCard(b) {
  const list = b.svc.reduce((a, id) => a + SVC[id].price, 0), dur = b.svc.reduce((a, id) => a + SVC[id].dur, 0);
  const on = C.bundle === b.id && b.svc.every(id => C.cart.includes(id));
  return '<button class="bn' + (on ? ' on' : '') + '" data-act="bundle:' + b.id + '" aria-pressed="' + on + '"><span class="bn-t"><b>' + esc(b.name) + '</b>' + (list > b.price ? '<span class="badge">Save ' + inr(list - b.price) + '</span>' : '') + '</span>' +
    '<span class="bn-l">' + b.svc.map(id => esc(SVC[id].name)).join(' · ') + '</span><span class="bn-p">' + (list > b.price ? '<s>' + inr(list) + '</s>' : '') + '<b>' + inr(b.price) + '</b><small>' + fmtDur(dur) + '</small></span><span class="add" aria-hidden="true">' + ic(on ? 'check' : 'plus', 18) + '</span></button>';
}
function offerText(o) {
  const days = o.days.length && o.days.length < 7 ? o.days.map(d => DOW[d]).join(', ') : 'every day';
  const t = o.from <= SALON.open && o.to >= SALON.close ? '' : ' · ' + fmtTimeShort(o.from) + '–' + fmtTimeShort(o.to);
  return esc(o.name) + ' <small>' + days + t + (o.min ? ' · min ' + inr(o.min) : '') + '</small>';
}
function offersBanner() {
  const off = S.cfg.offers.filter(o => o.active);
  if (!off.length) return '';
  return '<div class="offers" role="note">' + ic('percent', 18) + '<div><b>Offers, applied automatically</b>' + off.map(o => '<span>' + offerText(o) + '</span>').join('') + '</div></div>';
}
function rewardsStrip() {
  const L = S.cfg.loyalty, ph = cleanPhone(C.phone), known = phoneOk(ph), c = known ? S.customers[ph] : null, pass = known ? passOf(ph) : null;
  let body = '';
  if (!known) body = '<div class="rw-in"><input data-f="phone" id="rw-phone" type="tel" inputmode="numeric" placeholder="Your mobile number" value="' + esc(C.phone) + '" maxlength="14" aria-label="Mobile number"><button class="btn btn-ghost btn-sm" data-act="rw-check">See my points</button></div>';
  else if (!c) body = '<p class="rw-p">Welcome! You will earn <b>' + L.earnPer100 + ' points</b> on every ₹100 from this visit. <button class="link" data-act="rw-change">Change number</button></p>';
  else {
    const avail = c.pts - C.free.reduce((a, id) => a + rewardPts(id), 0);
    body = '<div class="rw-bal"><div><b>' + c.pts + ' pts</b><small>worth ' + inr(c.pts * L.redeemValue) + '</small></div>' + (pass ? '<span class="chip live">' + ic('crown', 14) + esc(pass.def.name.replace('Look Revived Pass · ', '')) + ' Pass · till ' + esc(dayShort(pass.until)) + '</span>' : '') +
      '<button class="link" data-act="rw-change">Change number</button></div>' +
      '<div class="rw-list"><small>Free add-ons with points</small>' + L.rewards.filter(r => SVC[r.svc] && SVC[r.svc].active !== false).map(r => {
        const on = C.free.includes(r.svc), can = on || avail >= r.pts;
        return '<button class="rwc' + (on ? ' on' : '') + '" data-act="reward:' + r.svc + '"' + (can ? '' : ' disabled') + ' aria-pressed="' + on + '">' + ic(on ? 'check' : 'gift', 14) + esc(SVC[r.svc].name) + '<i>' + r.pts + ' pts</i></button>';
      }).join('') + '</div>';
  }
  return '<section class="rw card"><div class="rw-h">' + ic('gift', 22) + '<div><b>Look Revived Rewards</b><small>Earn ' + L.earnPer100 + ' points on every ₹100 · 1 point = ' + inr(L.redeemValue) + ' · redeem for a discount or a free add-on</small></div></div>' + body +
    (!pass && S.cfg.passes.some(x => x.active) ? '<p class="rw-pass">' + ic('crown', 16) + '<span>Get the <b>Look Revived Pass</b> — ' + S.cfg.passes.filter(x => x.active).map(x => esc(x.name.replace('Look Revived Pass · ', '')) + ' ' + inr(x.price) + ': ' + x.disc + '% off, ' + x.mult + '× points').join(' · ') + '. Add it at checkout.</span></p>' : '') + '</section>';
}
function svcCard(s) {
  const on = C.cart.includes(s.id), fr = C.free.includes(s.id);
  return '<button class="svc' + (on ? ' on' : '') + '" data-act="svc:' + s.id + '" aria-pressed="' + on + '">' +
    '<span class="svc-ic">' + svcIcon(s.cat) + '</span>' +
    '<span class="svc-b"><span class="svc-n">' + esc(s.name) + (s.pop ? '<span class="badge">Popular</span>' : '') + (fr ? '<span class="badge free">Free · points</span>' : '') + '</span>' +
    '<span class="svc-d">' + esc(s.desc) + '</span>' +
    '<span class="svc-m"><span>' + ic('clock', 14) + fmtDur(s.dur) + '</span><b>' + (fr ? '<s>' + inr(s.price) + '</s> ₹0' : inr(s.price)) + '</b></span></span>' +
    '<span class="add" aria-hidden="true">' + ic(on ? 'check' : 'plus', 18) + '</span></button>';
}

/* ---------- step 2 · date & time ---------- */
function step2(sum) {
  const dates = []; for (let i = 0; i < 7; i++) dates.push(addDays(S.today, i));
  const strip = dates.map(d => {
    const dt = parseDate(d), ld = dayLoad(d);
    const lab = ld >= 0.5 ? 'Busy' : ld >= 0.28 ? 'Filling' : 'Open';
    return '<button class="day' + (d === C.date ? ' on' : '') + '" data-act="date:' + d + '" aria-pressed="' + (d === C.date) + '" aria-label="' + esc(dayLong(d) + ', ' + lab) + '">' +
      '<small>' + (d === S.today ? 'Today' : DOW[dt.getDay()]) + '</small><b>' + dt.getDate() + '</b><span>' + MON[dt.getMonth()] + '</span>' +
      '<i class="dl l-' + lab.toLowerCase() + '"><u style="width:' + clamp(Math.round(ld * 100), 8, 100) + '%"></u></i><em>' + lab + '</em></button>';
  }).join('');

  const slots = slotsFor(C.date, C.cart, C.prefer);
  const openN = slots.filter(s => s.open).length;
  const rel = new Set(C.cart.map(id => SVC[id].skill));
  let floor;
  if (C.date === S.today) {
    floor = '<div class="floor-h"><h3>' + ic('bolt', 16) + 'Live in the salon <small>demo time ' + fmtTime(S.clock) + '</small></h3></div><div class="floor" data-keep="floor">' +
      floorNow().map(x => floorCard(x, x.st.skills.some(k => rel.has(k)))).join('') + '</div>';
  } else {
    floor = '<div class="floor-h"><h3>' + ic('users', 16) + 'Team on duty <small>' + esc(dayLong(C.date)) + '</small></h3></div><div class="floor" data-keep="floor">' +
      STAFF.map(st => floorCard(staffWorks(st, C.date) ? { st, state: 'free', nextAt: SALON.close, onDuty: true } : { st, state: 'off' }, st.skills.some(k => rel.has(k)))
        .replace('Free now · till ' + fmtTime(SALON.close), fmtTimeShort(st.shift[0]) + ' – ' + fmtTimeShort(st.shift[1])).replace('Free now', fmtTimeShort(st.shift[0]) + ' – ' + fmtTimeShort(st.shift[1]))).join('') + '</div>';
  }

  const groups = [['Morning', 0, 720], ['Afternoon', 720, 1020], ['Evening', 1020, 1300]].map(g => {
    const list = slots.filter(s => s.t >= g[1] && s.t < g[2]);
    if (!list.length) return '';
    return '<div class="sg"><h4>' + g[0] + '</h4><div class="slots">' + list.map(slotBtn).join('') + '</div></div>';
  }).join('');

  let info = '';
  const na = nextAvailable(C.cart, C.prefer, C.date === S.today ? S.today : C.date);
  const naBtn = na ? '<button class="btn btn-primary btn-sm" data-act="goslot:' + na.date + ':' + na.t + '">Next available: ' + esc(relDay(na.date)) + ' · ' + fmtTime(na.t) + '</button>' : '';
  if (C.info != null) {
    const s = slots.find(x => x.t === C.info);
    if (s && !s.open) {
      const est = s.until || s.next;
      info = '<div class="slot-info" role="status">' + ic('clock', 22) + '<div><b>' + fmtTime(s.t) + ' is fully booked.</b> ' +
        (est ? 'The stylists for this are with clients until about <b>' + fmtTime(est) + '</b>. ' : '') +
        (s.next ? 'The earliest your whole visit fits is <b>' + fmtTime(s.next) + '</b>.' : 'No gap long enough for your whole visit is left today.') +
        '<div class="si-b">' + (s.next ? '<button class="btn btn-primary btn-sm" data-act="slotnext:' + s.next + '">Book ' + fmtTime(s.next) + ' instead</button>' : naBtn) + '</div></div></div>';
    }
  }
  const empty = !slots.length ? '<div class="empty">' + ic('moon', 28) + '<p>No more start times today for this combination.</p>' + naBtn + '</div>'
    : !openN ? '<div class="empty">' + ic('calendar', 28) + '<p>Fully booked on this day for your selection.<br>Tap a time to see when it frees up, or jump ahead.</p>' + naBtn + '</div>' : '';

  let pick = '';
  if (sum.items) {
    pick = '<div class="pick">' + ic('checkCircle', 20) + '<div><b>' + esc(dayLong(C.date)) + ' · ' + fmtRange(C.time, sum.end) + '</b><span>' +
      sum.items.map(i => esc(firstName(STF[i.staff].name)) + ' for ' + esc(SVC[i.svc].name)).join(' → ') + '</span></div></div>';
  }
  return '<div class="head"><button class="back" data-act="back">' + ic('chevL', 18) + 'Back</button><h2>When would you like to come?</h2>' +
    '<p class="sub">Your visit takes about <b>' + fmtDur(sum.dur) + '</b>. Times shown fit all ' + plural(C.cart.length, 'service') + ' back-to-back.</p></div>' +
    '<div class="datestrip" data-keep="dates">' + strip + '</div>' + floor +
    '<div class="legend"><span><i class="sw open"></i>Open · who you will be with</span><span><i class="sw last"></i>Last spot</span><span><i class="sw full"></i>Full · estimated time it frees up</span></div>' +
    groups + empty + info + pick;
}
function slotBtn(s) {
  const on = C.time === s.t;
  if (s.open) {
    const names = Array.from(new Set(s.items.map(i => firstName(STF[i.staff].name))));
    const who = names.slice(0, 2).join(' + ') + (names.length > 2 ? ' +' + (names.length - 2) : '');
    return '<button class="slot open' + (on ? ' on' : '') + (s.spots === 1 ? ' last' : '') + '" data-act="slot:' + s.t + '" aria-pressed="' + on + '"><b>' + fmtTime(s.t) + '</b><small>' + esc(who) + '</small></button>';
  }
  const inf = C.info === s.t;
  const est = s.next || s.until;
  return '<button class="slot full' + (inf ? ' on' : '') + '" data-act="slot:' + s.t + '" aria-label="' + fmtTime(s.t) + ' full' + (est ? ', free around ' + fmtTime(est) : '') + '"><b>' + fmtTime(s.t) + '</b><small>' + (est ? ic('clock', 11) + 'free ~' + fmtTimeShort(est) : 'Full') + '</small></button>';
}

/* ---------- step 3 · stylists & beverage ---------- */
function step3(sum) {
  if (!sum.items) return '<div class="empty"><p>Please choose a time first.</p><button class="btn btn-primary" data-act="step:2">Pick a time</button></div>';
  const rows = sum.items.map(it => {
    const st = STF[it.staff], sv = SVC[it.svc], open = C.swap === it.svc;
    let swap = '';
    if (open) {
      const opts = candidates(C.date, it.svc, it.start, it.end);
      swap = '<div class="swap" role="group" aria-label="Choose a stylist"><button class="opt' + (!C.prefer[it.svc] ? ' on' : '') + '" data-act="pick:' + it.svc + ':auto">' + ic('bolt', 18) + '<span><b>Auto-assign</b><small>Best available for this time</small></span></button>' +
        opts.map(o => '<button class="opt' + (C.prefer[it.svc] === o.id ? ' on' : '') + '" data-act="pick:' + it.svc + ':' + o.id + '">' + avatar(o, 30) + '<span><b>' + esc(o.name) + '</b><small>' + esc(o.role) + ' · ★ ' + o.rating.toFixed(1) + '</small></span></button>').join('') + '</div>';
    }
    return '<div class="tm"><div class="tm-t"><b>' + fmtTime(it.start)  + '</b><small>' + fmtDur(sv.dur) + '</small></div>' + avatar(st, 46) +
      '<div class="tm-b"><b>' + esc(st.name) + '</b><span>' + esc(st.role) + ' · <span class="rate">★ ' + st.rating.toFixed(1) + '</span> · ' + st.yrs + ' yrs</span><em>' + esc(sv.name) + '</em></div>' +
      '<button class="link" data-act="swap:' + it.svc + '" aria-expanded="' + open + '">' + ic('swap', 15) + (open ? 'Close' : 'Change') + '</button>' + swap + '</div>';
  }).join('');

  const bevCards = BEVERAGES.map(b => {
    const on = C.bev && C.bev.id === b.id;
    return '<button class="bev' + (on ? ' on' : '') + '" data-act="bev:' + b.id + '" aria-pressed="' + on + '"><span class="bev-ic ' + b.kind + '">' + ic(b.icon, 22) + '</span><span class="bev-b"><b>' + esc(b.name) + '</b><small>' + esc(b.note) + '</small></span><span class="bev-p">' + inr(b.price) + '</span></button>';
  }).join('');
  let bevOpts = '';
  if (C.bev) {
    const b = BEV[C.bev.id];
    bevOpts = '<div class="bev-opts">' +
      (b.variants ? '<div class="of"><span>Flavour</span>' + b.variants.map(v => '<button class="cchip sm' + (C.bev.variant === v ? ' on' : '') + '" data-act="variant:' + v + '">' + v + '</button>').join('') + '</div>' : '') +
      (b.sugar ? '<div class="of"><span>Sugar</span>' + [['none', 'No sugar'], ['less', 'Less'], ['regular', 'Regular']].map(v => '<button class="cchip sm' + (C.bev.sugar === v[0] ? ' on' : '') + '" data-act="sugar:' + v[0] + '">' + v[1] + '</button>').join('') + '</div>' : '') +
      '<div class="of"><span>Quantity</span><div class="qty"><button data-act="bevqty:-1" aria-label="Fewer">' + ic('minus', 16) + '</button><b>' + C.bev.qty + '</b><button data-act="bevqty:1" aria-label="More">' + ic('plus', 16) + '</button></div>' +
      '<span class="bev-ready">' + ic('clock', 14) + 'Ready when you sit down at ' + fmtTime(C.time) + '</span></div></div>';
  }
  return '<div class="head"><button class="back" data-act="back">' + ic('chevL', 18) + 'Back</button><h2>Your stylists</h2>' +
    '<p class="sub">Matched on skill and availability for <b>' + esc(dayShort(C.date)) + ' · ' + fmtTime(C.time) + '</b>. Prefer someone in particular? Tap <b>Change</b>.</p></div>' +
    (sum.reordered ? '<div class="note">' + ic('info', 18) + 'We arranged your services in the order that fits the team’s availability.</div>' : '') +
    '<div class="team-list">' + rows + '</div>' +
    '<div class="head sip"><h2>' + ic('cup', 22) + 'Sip before you arrive <span class="opt-tag">Optional</span></h2><p class="sub">Order a drink now — it will be waiting when you settle in. Added to your bill, pay at the salon.</p></div>' +
    '<div class="bev-grid">' + '<button class="bev none' + (!C.bev ? ' on' : '') + '" data-act="bev:none" aria-pressed="' + (!C.bev) + '"><span class="bev-b"><b>No, thanks</b><small>Maybe on the day</small></span></button>' + bevCards + '</div>' + bevOpts;
}

/* ---------- step 4 · confirm ---------- */
function discLis(q) {
  const li = (a, b) => '<li class="dsc"><span><b>' + a + '</b></span><b>' + b + '</b></li>';
  let h = '';
  if (q.disc.bundle) h += li('Package saving' + (q.bundle ? ' · ' + esc(q.bundle.name) : ''), '−' + inr(q.disc.bundle));
  if (q.disc.member) h += li(esc(q.memberName) + ' discount', '−' + inr(q.disc.member));
  if (q.disc.offer) h += li(esc(q.offerName), '−' + inr(q.disc.offer));
  if (q.disc.points) h += li('Points redeemed · ' + q.usePts + ' pts', '−' + inr(q.disc.points));
  if (q.passPrice) h += li(esc(q.passBuy.name) + ' (pay at salon)', inr(q.passPrice));
  return h;
}
function loyaltyBox(sum) {
  const q = sum.q, L = S.cfg.loyalty, ph = cleanPhone(C.phone), known = phoneOk(ph), c = known ? S.customers[ph] : null, pass = known ? passOf(ph) : null;
  let h = '<div class="card lb"><h3>' + ic('gift', 20) + 'Points &amp; Pass</h3>';
  if (!known) h += '<p class="muted">Enter your mobile number above to use your points and member benefits.</p>';
  else if (c && c.pts - q.rewardCost >= L.minRedeem) {
    const after = q.list - q.disc.bundle - q.disc.member - q.disc.offer, max = Math.max(0, Math.min(c.pts - q.rewardCost, Math.floor(after / L.redeemValue)));
    h += '<div class="pts-r"><span>You have <b>' + c.pts + ' points</b> (worth ' + inr(c.pts * L.redeemValue) + ')</span><div class="qty"><button data-act="pts:-10" aria-label="Fewer points">' + ic('minus', 16) + '</button><b>' + q.usePts + '</b><button data-act="pts:10" aria-label="More points">' + ic('plus', 16) + '</button></div><button class="link" data-act="pts:max:' + max + '">Use max</button></div>' +
      '<p class="muted">' + (q.usePts ? 'Saving ' + inr(q.disc.points) + ' on this visit.' : 'Redeem at least ' + L.minRedeem + ' points for ' + inr(L.minRedeem * L.redeemValue) + ' off.') + '</p>';
  } else h += '<p class="muted">' + (c ? 'You have ' + c.pts + ' points. Redeem from ' + L.minRedeem + ' points.' : 'This visit will start your points balance.') + '</p>';
  const earn = Math.floor(q.svcPay / 100 * L.earnPer100 * (pass ? pass.def.mult : 1));
  h += '<p class="earn">' + ic('sparkle', 16) + 'You will earn about <b>' + earn + ' points</b> after this visit' + (pass ? ' (' + pass.def.mult + '× with your Pass)' : '') + '.</p>';
  if (pass) h += '<p class="pass-on">' + ic('crown', 16) + esc(pass.def.name) + ' — ' + pass.def.disc + '% off, valid till ' + esc(dayShort(pass.until)) + '.</p>';
  else h += '<div class="pass-opts">' + S.cfg.passes.filter(x => x.active).map(x => '<button class="pass' + (C.passBuy === x.id ? ' on' : '') + '" data-act="passbuy:' + x.id + '" aria-pressed="' + (C.passBuy === x.id) + '">' + ic('crown', 18) + '<span><b>' + esc(x.name) + ' · ' + inr(x.price) + '</b><small>' + esc(x.perk) + ' · ' + x.days + ' days</small></span><i>' + ic(C.passBuy === x.id ? 'check' : 'plus', 16) + '</i></button>').join('') + '</div>';
  return h + '</div>';
}
function step4(sum) {
  if (!sum.items) return '<div class="empty"><p>Please choose a time first.</p><button class="btn btn-primary" data-act="step:2">Pick a time</button></div>';
  const q = sum.q, P = S.cfg.policy;
  const lines = sum.items.map(it => { const ln = q.lines.find(l => l.id === it.svc); return '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · ' + esc(STF[it.staff].name) + (ln.free ? ' · free with ' + ln.pts + ' points' : '') + '</small></span><b>' + (ln.free ? 'Free' : inr(ln.price)) + '</b></li>'; }).join('');
  return '<div class="head"><button class="back" data-act="back">' + ic('chevL', 18) + 'Back</button><h2>Almost done</h2><p class="sub">Tell us who is coming. We will hold the slot for you.</p></div>' +
    '<form class="form card" onsubmit="return false" autocomplete="on"><label><span>Your name</span><input data-f="name" type="text" inputmode="text" autocomplete="name" placeholder="e.g. Aanya Shah" value="' + esc(C.name) + '" maxlength="40"></label>' +
    '<label><span>Mobile number</span><div class="phone"><i>+91</i><input data-f="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="98765 43210" value="' + esc(C.phone) + '" maxlength="14"></div><small class="err" id="phone-err"></small></label>' +
    '<label><span>Anything we should know? <em>(optional)</em></span><textarea data-f="notes" rows="2" placeholder="Allergies, reference photo, running late…" maxlength="160">' + esc(C.notes) + '</textarea></label>' +
    '<label class="chk"><input type="checkbox" data-f="wa"' + (C.wa ? ' checked' : '') + '><span>' + ic('chat', 18) + 'Confirm my booking on WhatsApp</span></label></form>' +
    loyaltyBox(sum) +
    '<div class="card recap"><h3>Your appointment</h3><div class="recap-h">' + ic('calendar', 18) + '<div><b>' + esc(dayLong(C.date)) + '</b><span>' + fmtRange(C.time, sum.end) + ' · ' + fmtDur(sum.dur) + '</span></div></div>' +
    '<ul class="lines">' + lines + (C.bev ? '<li><span><b>' + esc(bevText(C.bev)) + '</b><small>Served at ' + fmtTime(C.time) + '</small></span><b>' + inr(sum.bevT) + '</b></li>' : '') + discLis(q) + '</ul>' +
    '<div class="tot"><span>Total to pay at the salon</span><b>' + inr(sum.total) + '</b></div>' +
    (PAYMENTS.demo ? '<p class="demo-note">' + ic('info', 16) + '<span><b>Demo only.</b> No payment is taken, requested or sent from this screen.</span></p>' : '') +
    '<p class="pay-note">' + ic('wallet', 16) + 'Pay after your service — cash, UPI or card. Free cancellation until ' + P.cancelMin + ' min before; we hold your slot for ' + P.autoMin + ' min after the start time.</p></div>';
}

/* ---------- done ---------- */
function stepDone() {
  const b = BID.get(C.done);
  if (!b) return '<div class="empty"><p>Nothing here.</p><button class="btn btn-primary" data-act="again">Book an appointment</button></div>';
  const cancelled = b.status === 'cancelled', P = S.cfg.policy;
  const lines = b.items.map(it => '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · with ' + esc(STF[it.staff].name) + '</small></span><b>' + (it.price ? inr(it.price) : 'Free') + '</b></li>').join('');
  const disc = b.disc ? [['Package saving', b.disc.bundle], ['Member discount', b.disc.member], [b.offer || 'Offer', b.disc.offer], ['Points redeemed', b.disc.points]].filter(x => x[1]).map(x => '<li class="dsc"><span><b>' + esc(x[0]) + '</b></span><b>−' + inr(x[1]) + '</b></li>').join('') : '';
  const can = canCustomerCancel(b);
  return '<div class="done card">' +
    '<div class="done-ic' + (cancelled ? ' x' : '') + '">' + ic(cancelled ? 'ban' : 'check', 34) + '</div>' +
    '<h2>' + (cancelled ? 'Appointment cancelled' : 'You are booked, ' + esc(firstName(b.customer.name)) + '!') + '</h2>' +
    '<p class="sub">' + (cancelled ? 'The slot has been released' + (b.ptsUsed === 0 && b.disc && b.disc.points ? ' and your points were returned' : '') + '. We hope to see you soon.' : 'Show this booking ID at reception. We have notified your stylist' + (new Set(b.items.map(i => i.staff)).size > 1 ? 's' : '') + '.') + '</p>' +
    '<div class="ticket"><div><small>Booking ID</small><b>' + esc(b.id) + '</b></div><div><small>When</small><b>' + esc(dayShort(b.date)) + ' · ' + fmtTime(b.start) + '</b></div><div><small>Finish by</small><b>~' + fmtTime(b.end) + '</b></div></div>' +
    '<ul class="lines">' + lines + (b.bev ? '<li><span><b>' + esc(bevText(b.bev)) + '</b><small>Waiting for you at ' + fmtTime(b.start) + '</small></span><b>' + inr(bevTotal(b.bev)) + '</b></li>' : '') + disc + (b.passBuy ? '<li><span><b>' + esc(passDef(b.passBuy).name) + '</b><small>Pay at the salon to activate</small></span><b>' + inr(passDef(b.passBuy).price) + '</b></li>' : '') + '</ul>' +
    '<div class="tot"><span>To pay at the salon</span><b>' + inr(b.total) + '</b></div>' +
    (cancelled ? '' : '<div class="wa-box">' + ic('chat', 20) + '<div><b>' + (b.wa === 'verified' ? 'Verified on WhatsApp ✓' : 'Confirm on WhatsApp') + '</b><small>' + (b.wa === 'verified' ? 'Your booking is confirmed with the salon.' : 'Send the pre-filled message to verify this booking with the salon.') + '</small></div>' +
      '<a class="btn btn-wa btn-sm" href="' + esc(waUrl(S.cfg.biz.whatsapp, waVerify(b))) + '" target="_blank" rel="noopener" data-act="wa-verify">' + (b.wa === 'verified' ? 'Open again' : 'Verify on WhatsApp') + '</a></div>') +
    '<div class="done-act">' + (cancelled ? '' : '<button class="btn btn-ghost" data-act="ics">' + ic('download', 18) + 'Add to calendar</button>') +
    '<button class="btn btn-primary" data-act="again">' + ic('plus', 18) + 'Book another</button></div>' +
    (cancelled ? '' : '<p class="policy">' + (can ? 'You can cancel free until ' + P.cancelMin + ' min before your appointment.' : 'Online cancellation has closed (within ' + P.cancelMin + ' min). Please call the salon.') + ' Slots are released ' + P.autoMin + ' min after the start time if you have not arrived.</p>') +
    '<div class="done-sub">' + (cancelled || !can ? '' : '<button class="link danger" data-act="cancel-last">Cancel this appointment</button>') +
    '<button class="link" data-act="acct">' + ic('gift', 15) + 'My points &amp; bookings</button>' +
    '<button class="link" data-act="to-owner">See it on the owner dashboard ' + ic('arrowR', 15) + '</button></div></div>';
}
function accountHTML() {
  const L = S.cfg.loyalty, ph = cleanPhone(C.phone), known = phoneOk(ph), c = known ? S.customers[ph] : null, pass = known ? passOf(ph) : null, P = S.cfg.policy;
  let body = '<div class="rw-in"><input data-f="phone" id="acct-phone" type="tel" inputmode="numeric" placeholder="Your mobile number" value="' + esc(C.phone) + '" maxlength="14" aria-label="Mobile number"><button class="btn btn-primary btn-sm" data-act="acct-check">Show</button></div>';
  if (known && !c) body += '<p class="muted" style="margin-top:14px">No visits yet for this number. Book your first appointment to start earning points.</p>';
  if (c) {
    const mine = S.bookings.filter(b => b.customer.phone === ph && b.status === 'booked' && b.date >= S.today && statusOf(b) === 'upcoming').sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
    body += '<div class="ac-bal"><div><small>Hello</small><b>' + esc(c.name) + '</b></div><div><small>Points</small><b>' + c.pts + '</b><small>worth ' + inr(c.pts * L.redeemValue) + '</small></div><div><small>Pass</small><b>' + (pass ? esc(pass.def.name.replace('Look Revived Pass · ', '')) : 'None') + '</b><small>' + (pass ? 'till ' + esc(dayShort(pass.until)) : 'ask at the salon') + '</small></div></div>' +
      '<h4>Upcoming appointments</h4>' + (mine.length ? mine.map(b => '<div class="ac-b"><div><b>' + esc(dayShort(b.date)) + ' · ' + fmtTime(b.start) + '</b><small>' + b.items.map(i => esc(SVC[i.svc].name)).join(' + ') + ' · ' + inr(b.total) + '</small></div>' +
        (canCustomerCancel(b) ? '<button class="btn btn-ghost btn-xs danger" data-act="acct-cancel:' + b.id + '">Cancel</button>' : '<span class="chip mute" title="Cancellation closes ' + P.cancelMin + ' min before">Locked</span>') + '</div>').join('') : '<p class="muted">Nothing booked.</p>') +
      '<h4>Points history</h4>' + (c.hist.length ? c.hist.slice(0, 6).map(h => '<div class="ac-h"><span>' + esc(h.n) + '<small>' + esc(dayShort(h.d)) + '</small></span><b class="' + (h.pts < 0 ? 'neg' : 'pos') + '">' + (h.pts > 0 ? '+' : '') + h.pts + '</b></div>').join('') : '<p class="muted">No activity yet.</p>');
  }
  return '<div class="modal-bg" data-act="acct-close"></div><div class="modal" role="dialog" aria-modal="true" aria-label="My points and bookings"><header class="md-h"><h3>' + ic('gift', 22) + 'My points &amp; bookings</h3><button class="ib" data-act="acct-close" aria-label="Close">' + ic('x', 20) + '</button></header><div class="md-b">' + body + '</div></div>';
}

/* ---------- summary (desktop sticky card + mobile bar) ---------- */
function ctaLabel() { return ['Choose a time', 'Continue', 'Continue', 'Confirm appointment'][C.step - 1]; }
function summaryHTML(sum) {
  const q = sum.q;
  const list = sum.items
    ? sum.items.map(it => { const ln = q.lines.find(l => l.id === it.svc); return '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · ' + esc(firstName(STF[it.staff].name)) + '</small></span><b>' + (ln.free ? 'Free' : inr(ln.price)) + '</b></li>'; }).join('')
    : C.cart.map(id => { const ln = q.lines.find(l => l.id === id); return '<li><span><b>' + esc(SVC[id].name) + '</b><small>' + fmtDur(SVC[id].dur) + (ln.free ? ' · ' + ln.pts + ' points' : '') + '</small></span><b>' + (ln.free ? 'Free' : inr(ln.price)) + '</b>' + (C.step === 1 || C.step === 2 ? '<button class="rm" data-act="rm:' + id + '" aria-label="Remove ' + esc(SVC[id].name) + '">' + ic('x', 14) + '</button>' : '') + '</li>'; }).join('');
  const when = C.time != null ? '<div class="sm"><span>' + ic('calendar', 16) + esc(dayShort(C.date)) + ' · ' + fmtTime(C.time) + '</span></div>' : '';
  return '<div class="sum card"><h3>Your visit</h3>' +
    (C.cart.length ? '<ul class="lines">' + list + (C.bev ? '<li><span><b>' + esc(bevText(C.bev)) + '</b><small>Drink on arrival</small></span><b>' + inr(sum.bevT) + '</b></li>' : '') + discLis(q) + '</ul>' +
      '<div class="sm"><span>' + ic('clock', 16) + fmtDur(sum.dur) + (sum.end ? ' · done by ~' + fmtTime(sum.end) : '') + '</span></div>' + when +
      '<div class="tot"><span>Total</span><b>' + inr(sum.total) + '</b></div>' : '<div class="sum-empty">' + ic('scissors', 26) + '<p>Add a service to begin.<br>You can mix hair, nails, skin and more.</p></div>') +
    '<button class="btn btn-primary btn-block" data-act="next"' + (cCanNext() ? '' : ' disabled') + '>' + ctaLabel() + ic('arrowR', 18) + '</button>' +
    '<p class="sum-note">' + ic('wallet', 14) + 'Pay at the salon · Free cancellation</p></div>';
}
function mobileBarHTML(sum) {
  return '<div class="mbar"><div class="mbar-l"><small>' + (C.cart.length ? plural(C.cart.length, 'service') + ' · ' + fmtDur(sum.dur) : 'No services yet') + '</small><b>' + inr(sum.total) + '</b></div>' +
    '<button class="btn btn-primary" data-act="next"' + (cCanNext() ? '' : ' disabled') + '>' + ctaLabel() + ic('arrowR', 18) + '</button></div>';
}

/* ---------- events ---------- */
function customerClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return false;
  clearTimeout(C._rt);
  const a = el.getAttribute('data-act').split(':'), act = a[0], v = a.slice(1).join(':');
  switch (act) {
    case 'g': if (C.g !== v) { C.g = v; C.cat = 'all'; C.cart = C.cart.filter(id => SVC[id].g === 'u' || SVC[id].g === v); C.time = null; renderCustomer(); } break;
    case 'cat': C.cat = v; renderCustomer(); break;
    case 'svc': {
      const i = C.cart.indexOf(v);
      if (i >= 0) { C.cart.splice(i, 1); delete C.prefer[v]; C.free = C.free.filter(id => id !== v); } else C.cart.push(v);
      C.time = null; C.info = null; renderCustomer(); break;
    }
    case 'rm': C.cart = C.cart.filter(id => id !== v); C.free = C.free.filter(id => id !== v); delete C.prefer[v]; C.time = null; if (!C.cart.length) C.step = 1; renderCustomer({ anim: C.step === 1 }); break;
    case 'date': C.date = v; C.time = null; C.info = null; renderCustomer(); break;
    case 'slot': {
      const t = +v, s = slotsFor(C.date, C.cart, C.prefer).find(x => x.t === t);
      if (s && s.open) { C.time = t; C.info = null; renderCustomer({ scrollTo: '.pick' }); }
      else { C.info = t; renderCustomer({ scrollTo: '.slot-info' }); }
      break;
    }
    case 'slotnext': C.time = +v; C.info = null; renderCustomer({ scrollTo: '.pick' }); break;
    case 'goslot': { const q = v.split(':'); C.date = q[0]; C.time = +q[1]; C.info = null; renderCustomer({ scrollTo: '.pick' }); break; }
    case 'step': go(+v); break;
    case 'back': go(Math.max(1, C.step - 1)); break;
    case 'next':
      if (C.step < 4) { if (cCanNext()) go(C.step + 1); }
      else cConfirm();
      break;
    case 'swap': C.swap = C.swap === v ? null : v; renderCustomer(); break;
    case 'pick': { const p = v.split(':'); if (p[1] === 'auto') delete C.prefer[p[0]]; else C.prefer[p[0]] = p[1]; C.swap = null; renderCustomer(); break; }
    case 'bev':
      if (v === 'none') C.bev = null;
      else { const b = BEV[v]; C.bev = { id: b.id, name: b.name, price: b.price, qty: 1 }; if (b.sugar) C.bev.sugar = 'less'; if (b.variants) C.bev.variant = b.variants[0]; }
      renderCustomer(); break;
    case 'variant': if (C.bev) C.bev.variant = v; renderCustomer(); break;
    case 'sugar': if (C.bev) C.bev.sugar = v; renderCustomer(); break;
    case 'bevqty': if (C.bev) C.bev.qty = clamp(C.bev.qty + (+v), 1, 4); renderCustomer(); break;
    case 'again': cReset(true); C.date = S.today; renderCustomer({ anim: true, top: true }); break;
    case 'cancel-last': { const b = BID.get(C.done); if (b && canCustomerCancel(b)) { cancelBooking(C.done, 'customer'); toast('Appointment cancelled — slot released', 'ban'); } else toast('Cancellation has closed for this appointment', 'alert'); renderCustomer(); refreshChrome(); break; }
    case 'ics': downloadIcs(BID.get(C.done)); break;
    case 'to-owner': navigate('owner', 'appointments'); break;
    case 'bundle': {
      const b = S.cfg.bundles.find(x => x.id === v); if (!b) break;
      if (C.bundle === b.id && b.svc.every(id => C.cart.includes(id))) { C.cart = C.cart.filter(id => !b.svc.includes(id)); C.bundle = null; b.svc.forEach(id => { C.free = C.free.filter(x => x !== id); }); }
      else { b.svc.forEach(id => { if (!C.cart.includes(id)) C.cart.push(id); }); C.bundle = b.id; }
      C.time = null; C.info = null; renderCustomer(); break;
    }
    case 'reward': {
      if (C.free.includes(v)) { C.free = C.free.filter(id => id !== v); if (C.fromReward.includes(v)) { C.cart = C.cart.filter(id => id !== v); C.fromReward = C.fromReward.filter(id => id !== v); } }
      else { C.free.push(v); if (!C.cart.includes(v)) { C.cart.push(v); C.fromReward.push(v); } }
      C.time = null; C.info = null; renderCustomer(); break;
    }
    case 'rw-check': if (phoneOk(C.phone)) renderCustomer(); else toast('Enter a valid 10-digit mobile number', 'alert'); break;
    case 'rw-change': C.phone = ''; C.usePts = 0; C.free = []; C.fromReward.forEach(id => { C.cart = C.cart.filter(x => x !== id); }); C.fromReward = []; renderCustomer(); break;
    case 'pts': { const q = cSummary().q; if (v === 'max' || v.indexOf('max') === 0) C.usePts = +a[2] || 0; else C.usePts = Math.max(0, (q.usePts || 0) + (+v)); if (C.usePts < S.cfg.loyalty.minRedeem && C.usePts > 0) C.usePts = S.cfg.loyalty.minRedeem; renderCustomer(); break; }
    case 'passbuy': C.passBuy = C.passBuy === v ? null : v; renderCustomer(); break;
    case 'acct': C.acct = true; renderCustomer(); break;
    case 'acct-close': C.acct = false; renderCustomer(); break;
    case 'acct-check': renderCustomer(); break;
    case 'acct-cancel': { const b = BID.get(v); if (b && canCustomerCancel(b)) { cancelBooking(v, 'customer'); toast('Appointment cancelled — slot released', 'ban'); } else toast('Cancellation has closed for this appointment', 'alert'); renderCustomer(); refreshChrome(); break; }
    case 'wa-verify': { const b = BID.get(C.done); if (b) { b.wa = 'verified'; save(); } setTimeout(() => renderCustomer(), 200); return true; }
    default: return false;
  }
  return true;
}
/* refresh the points box after the phone number is edited — deferred so a tap on a button is never lost to the re-render */
function customerChange(e) { if (e.target.getAttribute && e.target.getAttribute('data-f') === 'phone') { clearTimeout(C._rt); C._rt = setTimeout(() => { if (UI.mode === 'customer') renderCustomer(); }, 350); } }
function customerInput(e) {
  const f = e.target.getAttribute && e.target.getAttribute('data-f');
  if (!f) return;
  if (f === 'wa') { C.wa = e.target.checked; return; }
  C[f] = e.target.value;
  const ok = cCanNext();
  $$('[data-act="next"]').forEach(b => { b.disabled = !ok; });
  if (f === 'phone') { const er = $('#phone-err'); if (er) er.textContent = (C.phone && !phoneOk(C.phone) && cleanPhone(C.phone).length >= 10) ? 'Enter a valid 10-digit mobile number' : ''; }
}
function cConfirm() {
  if (!cValidContact()) { toast('Please add your name and a valid mobile number', 'alert'); return; }
  const r = createBooking({ date: C.date, start: C.time, ids: C.cart, prefer: C.prefer, bev: C.bev, name: C.name.trim(), phone: cleanPhone(C.phone), notes: C.notes.trim(), source: 'app', free: C.free, bundle: C.bundle, usePts: C.usePts, passBuy: C.passBuy, wa: C.wa });
  if (!r.ok) {
    toast(r.error === 'points' ? 'Not enough points for the free add-on' : 'That time was just taken — please pick another', 'alert'); C.time = null; C.step = 2; renderCustomer({ anim: true, top: true }); return;
  }
  C.done = r.b.id; C.step = 5; UI.newIds.add(r.b.id); UI.mine.add(r.b.id); UI.unread = (UI.unread || 0) + 1;
  renderCustomer({ anim: true, top: true }); refreshChrome();
}
function downloadIcs(b) {
  if (!b) return;
  const d = b.date.replace(/-/g, ''), t = m => pad(Math.floor(m / 60)) + pad(m % 60) + '00';
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Look Revived//Demo//EN', 'BEGIN:VEVENT', 'UID:' + b.id + '@lookrevived.demo', 'DTSTAMP:' + d + 'T' + t(b.start),
    'DTSTART:' + d + 'T' + t(b.start), 'DTEND:' + d + 'T' + t(b.end), 'SUMMARY:Look Revived — ' + b.items.map(i => SVC[i.svc].name).join(' + '),
    'DESCRIPTION:Booking ' + b.id + '. Total ' + inr(b.total) + ' to pay at the salon.', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
    a.download = b.id + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    toast('Added — open the file to save it to your calendar', 'calendar');
  } catch (e) { toast('Could not create the calendar file here', 'alert'); }
}
