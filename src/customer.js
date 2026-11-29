/* =====================================================================
   CUSTOMER APP · 4 steps: Services → Date & time → Stylist & extras → Confirm
   ===================================================================== */

const C = { step: 1, g: 'w', cat: 'all', cart: [], date: null, time: null, prefer: {}, swap: null, bev: null, name: '', phone: '', notes: '', done: null, info: null };
const STEP_NAMES = ['Services', 'Date & time', 'Stylist & extras', 'Confirm'];

function cReset(keepContact) {
  const n = C.name, p = C.phone;
  Object.assign(C, { step: 1, g: C.g || 'w', cat: 'all', cart: [], date: S.today, time: null, prefer: {}, swap: null, bev: null, done: null, info: null, notes: '' });
  if (keepContact) { C.name = n; C.phone = p; } else { C.name = ''; C.phone = ''; }
}
const cleanPhone = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
const phoneOk = v => /^[6-9]\d{9}$/.test(cleanPhone(v));
const firstName = n => String(n).split(' ')[0];

/* ---------- derived booking summary ---------- */
function cSummary() {
  const res = C.time != null && C.cart.length ? assignFlexible(C.date, C.time, C.cart, { prefer: C.prefer }) : null;
  const items = res && res.ok ? res.items : null;
  const svcs = items ? items.map(i => SVC[i.svc]) : C.cart.map(id => SVC[id]);
  const dur = svcs.reduce((a, s) => a + s.dur, 0);
  const svcTotal = svcs.reduce((a, s) => a + s.price, 0);
  const bevT = bevTotal(C.bev);
  return { res, items, svcs, dur, svcTotal, bevT, total: svcTotal + bevT, reordered: !!(res && res.reordered), end: items ? items[items.length - 1].end : null };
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
    (showSide ? mobileBarHTML(sum) : '');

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
function visibleServices() { return SERVICES.filter(s => s.g === C.g || s.g === 'u'); }
function step1() {
  const vis = visibleServices();
  const cats = CATS.filter(c => vis.some(s => s.cat === c.id));
  const chips = [{ id: 'all', name: 'All services' }].concat(cats.map(c => ({ id: c.id, name: C.g === 'm' ? c.nameM : c.name })));
  if (C.cat !== 'all' && !cats.some(c => c.id === C.cat)) C.cat = 'all';
  const groups = cats.filter(c => C.cat === 'all' || C.cat === c.id).map(c => {
    const list = vis.filter(s => s.cat === c.id);
    return '<div class="grp"><h3>' + ic(c.icon, 18) + (C.g === 'm' ? c.nameM : c.name) + '<small>' + list.length + '</small></h3><div class="svc-grid">' + list.map(svcCard).join('') + '</div></div>';
  }).join('');
  return '<div class="who"><div class="seg" role="group" aria-label="Who is this for">' +
    '<button data-act="g:w" class="' + (C.g === 'w' ? 'on' : '') + '" aria-pressed="' + (C.g === 'w') + '">' + ic('sparkle', 16) + 'Women</button>' +
    '<button data-act="g:m" class="' + (C.g === 'm' ? 'on' : '') + '" aria-pressed="' + (C.g === 'm') + '">' + ic('scissors', 16) + 'Men</button></div>' +
    '<span class="hint">' + vis.length + ' services · prices include all taxes</span></div>' +
    '<div class="chips" data-keep="cats">' + chips.map(c => '<button class="cchip ' + (C.cat === c.id ? 'on' : '') + '" data-act="cat:' + c.id + '">' + esc(c.name) + '</button>').join('') + '</div>' +
    groups;
}
function svcCard(s) {
  const on = C.cart.includes(s.id);
  return '<button class="svc' + (on ? ' on' : '') + '" data-act="svc:' + s.id + '" aria-pressed="' + on + '">' +
    '<span class="svc-ic">' + svcIcon(s.cat) + '</span>' +
    '<span class="svc-b"><span class="svc-n">' + esc(s.name) + (s.pop ? '<span class="badge">Popular</span>' : '') + '</span>' +
    '<span class="svc-d">' + esc(s.desc) + '</span>' +
    '<span class="svc-m"><span>' + ic('clock', 14) + fmtDur(s.dur) + '</span><b>' + inr(s.price) + '</b></span></span>' +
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
function step4(sum) {
  if (!sum.items) return '<div class="empty"><p>Please choose a time first.</p><button class="btn btn-primary" data-act="step:2">Pick a time</button></div>';
  const lines = sum.items.map(it => '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · ' + esc(STF[it.staff].name) + '</small></span><b>' + inr(it.price) + '</b></li>').join('');
  return '<div class="head"><button class="back" data-act="back">' + ic('chevL', 18) + 'Back</button><h2>Almost done</h2><p class="sub">Tell us who is coming. We will hold the slot for you.</p></div>' +
    '<form class="form card" onsubmit="return false" autocomplete="on"><label><span>Your name</span><input data-f="name" type="text" inputmode="text" autocomplete="name" placeholder="e.g. Aanya Shah" value="' + esc(C.name) + '" maxlength="40"></label>' +
    '<label><span>Mobile number</span><div class="phone"><i>+91</i><input data-f="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="98765 43210" value="' + esc(C.phone) + '" maxlength="14"></div><small class="err" id="phone-err"></small></label>' +
    '<label><span>Anything we should know? <em>(optional)</em></span><textarea data-f="notes" rows="2" placeholder="Allergies, reference photo, running late…" maxlength="160">' + esc(C.notes) + '</textarea></label></form>' +
    '<div class="card recap"><h3>Your appointment</h3><div class="recap-h">' + ic('calendar', 18) + '<div><b>' + esc(dayLong(C.date)) + '</b><span>' + fmtRange(C.time, sum.end) + ' · ' + fmtDur(sum.dur) + '</span></div></div>' +
    '<ul class="lines">' + lines + (C.bev ? '<li><span><b>' + esc(bevText(C.bev)) + '</b><small>Served at ' + fmtTime(C.time) + '</small></span><b>' + inr(sum.bevT) + '</b></li>' : '') + '</ul>' +
    '<div class="tot"><span>Total to pay at the salon</span><b>' + inr(sum.total) + '</b></div>' +
    '<p class="pay-note">' + ic('wallet', 16) + 'Pay after your service — cash, UPI or card. No advance needed, free to cancel.</p></div>';
}

/* ---------- done ---------- */
function stepDone() {
  const b = BID.get(C.done);
  if (!b) return '<div class="empty"><p>Nothing here.</p><button class="btn btn-primary" data-act="again">Book an appointment</button></div>';
  const cancelled = b.status === 'cancelled';
  const lines = b.items.map(it => '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · with ' + esc(STF[it.staff].name) + '</small></span><b>' + inr(it.price) + '</b></li>').join('');
  return '<div class="done card">' +
    '<div class="done-ic' + (cancelled ? ' x' : '') + '">' + ic(cancelled ? 'ban' : 'check', 34) + '</div>' +
    '<h2>' + (cancelled ? 'Appointment cancelled' : 'You are booked, ' + esc(firstName(b.customer.name)) + '!') + '</h2>' +
    '<p class="sub">' + (cancelled ? 'The slot has been released. We hope to see you soon.' : 'Show this booking ID at reception. We have notified your stylist' + (new Set(b.items.map(i => i.staff)).size > 1 ? 's' : '') + '.') + '</p>' +
    '<div class="ticket"><div><small>Booking ID</small><b>' + esc(b.id) + '</b></div><div><small>When</small><b>' + esc(dayShort(b.date)) + ' · ' + fmtTime(b.start) + '</b></div><div><small>Finish by</small><b>~' + fmtTime(b.end) + '</b></div></div>' +
    '<ul class="lines">' + lines + (b.bev ? '<li><span><b>' + esc(bevText(b.bev)) + '</b><small>Waiting for you at ' + fmtTime(b.start) + '</small></span><b>' + inr(bevTotal(b.bev)) + '</b></li>' : '') + '</ul>' +
    '<div class="tot"><span>To pay at the salon</span><b>' + inr(b.total) + '</b></div>' +
    '<div class="done-act">' + (cancelled ? '' : '<button class="btn btn-ghost" data-act="ics">' + ic('download', 18) + 'Add to calendar</button>') +
    '<button class="btn btn-primary" data-act="again">' + ic('plus', 18) + 'Book another</button></div>' +
    '<div class="done-sub">' + (cancelled ? '' : '<button class="link danger" data-act="cancel-last">Cancel this appointment</button>') +
    '<button class="link" data-act="to-owner">See it on the owner dashboard ' + ic('arrowR', 15) + '</button></div></div>';
}

/* ---------- summary (desktop sticky card + mobile bar) ---------- */
function ctaLabel() { return ['Choose a time', 'Continue', 'Continue', 'Confirm appointment'][C.step - 1]; }
function summaryHTML(sum) {
  const list = sum.items
    ? sum.items.map(it => '<li><span><b>' + esc(SVC[it.svc].name) + '</b><small>' + fmtTime(it.start) + ' · ' + esc(firstName(STF[it.staff].name)) + '</small></span><b>' + inr(it.price) + '</b></li>').join('')
    : C.cart.map(id => '<li><span><b>' + esc(SVC[id].name) + '</b><small>' + fmtDur(SVC[id].dur) + '</small></span><b>' + inr(SVC[id].price) + '</b>' + (C.step === 1 || C.step === 2 ? '<button class="rm" data-act="rm:' + id + '" aria-label="Remove ' + esc(SVC[id].name) + '">' + ic('x', 14) + '</button>' : '') + '</li>').join('');
  const when = C.time != null ? '<div class="sm"><span>' + ic('calendar', 16) + esc(dayShort(C.date)) + ' · ' + fmtTime(C.time) + '</span></div>' : '';
  return '<div class="sum card"><h3>Your visit</h3>' +
    (C.cart.length ? '<ul class="lines">' + list + (C.bev ? '<li><span><b>' + esc(bevText(C.bev)) + '</b><small>Drink on arrival</small></span><b>' + inr(sum.bevT) + '</b></li>' : '') + '</ul>' +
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
  const a = el.getAttribute('data-act').split(':'), act = a[0], v = a.slice(1).join(':');
  switch (act) {
    case 'g': if (C.g !== v) { C.g = v; C.cat = 'all'; C.cart = C.cart.filter(id => SVC[id].g === 'u' || SVC[id].g === v); C.time = null; renderCustomer(); } break;
    case 'cat': C.cat = v; renderCustomer(); break;
    case 'svc': {
      const i = C.cart.indexOf(v);
      if (i >= 0) { C.cart.splice(i, 1); delete C.prefer[v]; } else C.cart.push(v);
      C.time = null; C.info = null; renderCustomer(); break;
    }
    case 'rm': C.cart = C.cart.filter(id => id !== v); delete C.prefer[v]; C.time = null; if (!C.cart.length) C.step = 1; renderCustomer({ anim: C.step === 1 }); break;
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
    case 'cancel-last': cancelBooking(C.done); toast('Appointment cancelled — slot released', 'ban'); renderCustomer(); refreshChrome(); break;
    case 'ics': downloadIcs(BID.get(C.done)); break;
    case 'to-owner': navigate('owner', 'appointments'); break;
    default: return false;
  }
  return true;
}
function customerInput(e) {
  const f = e.target.getAttribute && e.target.getAttribute('data-f');
  if (!f) return;
  C[f] = e.target.value;
  const ok = cCanNext();
  $$('[data-act="next"]').forEach(b => { b.disabled = !ok; });
  if (f === 'phone') { const er = $('#phone-err'); if (er) er.textContent = (C.phone && !phoneOk(C.phone) && cleanPhone(C.phone).length >= 10) ? 'Enter a valid 10-digit mobile number' : ''; }
}
function cConfirm() {
  if (!cValidContact()) { toast('Please add your name and a valid mobile number', 'alert'); return; }
  const r = createBooking({ date: C.date, start: C.time, ids: C.cart, prefer: C.prefer, bev: C.bev, name: C.name.trim(), phone: cleanPhone(C.phone), notes: C.notes.trim(), source: 'app' });
  if (!r.ok) {
    toast('That time was just taken — please pick another', 'alert'); C.time = null; C.step = 2; renderCustomer({ anim: true, top: true }); return;
  }
  C.done = r.b.id; C.step = 5; UI.newIds.add(r.b.id);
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
