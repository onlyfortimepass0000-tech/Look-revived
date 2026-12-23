/* =====================================================================
   CUSTOMER · 4-step booking (Services → Time → Extras → Confirm) + "My bookings"
   Coins, bundles and the Look Revived Pass are shown up-front in step 1.
   ===================================================================== */
const DRINKS = ['Tea', 'Coffee', 'Cold drink', 'Water'];
const STEPS = ['Services', 'Date & time', 'Extras', 'Confirm'];
const C = {
  step: 1, g: lsGet('lr.g') || 'w', cat: 'all', q: '', sel: new Set(), date: null, time: null, pref: '',
  name: lsGet('lr.name') || '', phone: lsGet('lr.phone') || '', drinks: new Set(), note: '', buyPass: false, coins: 0,
  busy: {}, busyAt: 0, sending: false, err: '',
  my: [], myAt: 0, just: null, cancelArm: null, pin: '', pinBusy: false
};

/* ---------- derived ---------- */
const cSvcs = () => (S.cfg ? S.cfg.services : []).filter(s => C.g === 'all' || s.g === 'u' || s.g === C.g);
function cQuote(coins) {
  return quote(S.cfg, Array.from(C.sel), { passActive: !!S.wallet.passUntil, balance: S.wallet.coins, coins: 0, buyPass: C.buyPass });
}
function cDays() { const t = nowIST().date; return Array.from({ length: 8 }, (_, i) => addDays(t, i)); }
const walletOk = () => validPhone(C.phone) && S.wallet.phone === C.phone && S.wallet.status === 'ok';
const needsNewPin = () => validPhone(C.phone) && S.wallet.phone === C.phone && (S.wallet.status === 'new' || S.wallet.status === 'claim');
const cDetailsOk = () => C.name.trim().length >= 2 && validPhone(C.phone) && (!needsNewPin() || /^\d{4}$/.test(C.pin));
const cSlotOk = () => C.time != null && cSlots(C.date).some(x => x.t === C.time && x.ok);
function cValid(step) { return step === 1 ? C.sel.size > 0 : step === 2 ? !!C.date && C.time != null : step === 3 ? cSlotOk() : cSlotOk() && cDetailsOk(); }

/* slots for a day given the total time; each slot is {t, ok, freeAt} */
function cSlots(date) {
  if (closedDay(date)) return [];
  const mins = cQuote(0).mins, cfg = S.cfg.salon, need = mins || 30, now = nowIST(), cap = S.cfg.staff.length;
  const busy = C.busy[date] || [], out = [];
  for (let t = cfg.open; t + need <= cfg.close; t += cfg.step) {
    if (date === now.date && t < now.min + 15) continue;
    const over = busy.filter(b => b.s < t + need && b.e > t);
    let ok = over.length < cap;
    if (ok && C.pref && over.some(b => b.p === C.pref)) ok = false;
    out.push({ t, ok, n: Math.max(0, cap - over.length), cap, freeAt: ok ? null : Math.min.apply(null, over.map(b => b.e)) });
  }
  return out;
}
const cDayFull = date => { const s = cSlots(date); return s.length > 0 && !s.some(x => x.ok); };

/* ---------- data ---------- */
async function cLoadBusy(force) {
  if (!force && Date.now() - C.busyAt < 8000) return;
  try { const d = await api('/api/busy?from=' + nowIST().date); C.busy = d.days || {}; C.busyAt = Date.now(); } catch (e) { /* keep old */ }
}
async function cWallet() { const key = () => S.wallet.coins + '|' + S.wallet.passUntil + '|' + S.wallet.status + '|' + S.wallet.phone; const before = key(); await loadWallet(C.phone); if (before !== key()) cRefreshLive(); }
function cRefreshLive() {
  if (UI.view === 'book') { if (C.step === 1) { const r = $('#rw-host'); if (r) r.innerHTML = rewardsHTML(); } if (C.step === 4) { const h = $('#pin-host'); if (h) h.innerHTML = pinBlockHTML(); const s = $('#sum'); if (s) s.innerHTML = sumHTML(); } refreshBar(); }
  else if (UI.view === 'my') { const w = $('#wal-host'); if (w) w.innerHTML = walletCardHTML(); }
}

/* ---------- step 1 pieces ---------- */
function rewardsHTML() {
  const r = S.cfg.rewards, w = S.wallet, ok = walletOk();
  return '<div class="rw"><div class="rw-ic">' + ic('coin', 26) + '</div><div class="rw-t"><b>Earn ' + r.earnPer100 + ' coins on every ₹100</b>' +
    '<small>' + (ok ? (w.coins > 0 ? 'You have <b>' + w.coins + ' coins</b> = ₹' + w.coins * r.coinValue + ' off — coins can be redeemed at the shop counter.' : 'Your coins will show here after your first visit.') + (w.due > 0 ? ' <b class="bad-t">Balance due ₹' + w.due + '</b> from a past visit.' : '') : '1 coin = ₹' + r.coinValue + ' off · coins can be redeemed at the shop counter · your coins are private to your mobile number, protected by a wallet PIN.') + '</small></div></div>';
}
function bundlesHTML(inTab) {
  const bs = S.cfg.bundles || []; if (!bs.length) return '';
  const byId = {}; S.cfg.services.forEach(s => { byId[s.id] = s; });
  return (inTab ? '<p class="hint">' + ic('gift', 14) + ' Tap to add both — the price drops automatically.</p>' : '<div id="bundles-sec" class="sec-lbl big">' + ic('gift', 18) + ' Bundle &amp; save <small>Tap to add both — price drops automatically</small></div>') + '<div class="bundles' + (inTab ? ' bundles-v' : ' scroll') + '">' + bs.filter(b => b.items.every(i => byId[i])).map(b => {
    const sum = b.items.reduce((a, i) => a + byId[i].price, 0), on = b.items.every(i => C.sel.has(i)), save = sum - b.price;
    return '<div class="bundle' + (on ? ' on' : '') + '"><span class="save">Save ' + inr(save) + '</span><b>' + esc(b.name) + '</b><small>' + b.items.map(i => esc(byId[i].name)).join(' + ') + '</small>' +
      '<div class="bp"><s>' + inr(sum) + '</s> <strong>' + inr(b.price) + '</strong></div><button class="btn ' + (on ? 'btn-ghost' : 'btn-primary') + ' btn-sm" data-act="bundle" data-arg="' + esc(b.id) + '">' + (on ? ic('check', 14) + ' Added' : 'Add bundle') + '</button></div>';
  }).join('') + '</div>';
}
function passHTML() {
  const p = S.cfg.pass; if (!p || !p.on) return '';
  if (S.wallet.passUntil) return '<div class="passc active"><div class="pi">' + ic('star', 22) + '</div><div><b>' + esc(p.name) + ' · active</b><small>You get ' + p.pct + '% off every service until ' + fmtUntil(S.wallet.passUntil) + '.</small></div></div>';
  return '<div class="passc' + (C.buyPass ? ' on' : '') + '"><div class="pi">' + ic('star', 22) + '</div><div class="pt"><b>' + esc(p.name) + '</b><small>' + p.pct + '% off every service for ' + p.days + ' days · just ' + inr(p.price) + ', paid at the salon. Discount applies from your next booking.</small></div>' +
    '<button class="btn ' + (C.buyPass ? 'btn-ghost' : 'btn-primary') + ' btn-sm" data-act="pass">' + (C.buyPass ? ic('check', 14) + ' Added' : 'Add pass') + '</button></div>';
}

function passUpsell() {
  const p = S.cfg.pass, q = cQuote(); if (!p || !p.on || S.wallet.passUntil || C.buyPass) return '';
  const per = Math.max(1, Math.round((q.subtotal - q.bundleDisc) * p.pct / 100)), n = Math.max(2, Math.ceil(p.price / per));
  return '<div class="upsell">' + ic('star', 20) + '<div><b>Save ' + p.pct + '% on every visit</b><small>' + esc(p.name) + ' · ' + inr(p.price) + ' for ' + p.days + ' days. Pays for itself in about ' + n + ' visits like this one.</small></div><button class="btn btn-primary btn-sm" data-act="pass">Add</button></div>';
}
/* ---------- private wallet PIN (step 4) ---------- */
function pinBlockHTML() {
  if (!validPhone(C.phone) || S.wallet.phone !== C.phone) return '';
  const st = S.wallet.status;
  if (st === 'ok') return '<p class="pin-ok">' + ic('lock', 14) + ' Your wallet is unlocked on this phone</p>';
  const inp = auto => '<input id="f-wpin" type="password" inputmode="numeric" autocomplete="' + auto + '" maxlength="4" placeholder="• • • •" value="' + esc(C.pin) + '">';
  if (st === 'new' || st === 'claim') return '<label class="fld pin-f"><span>' + ic('lock', 14) + ' Create your wallet PIN <em>(4 digits)</em></span>' + inp('new-password') + '<small>Your coins and pass belong to this mobile number and are locked with this PIN. Nobody else can spend them. Remember it — you’ll enter it on any other phone.</small></label>';
  return '<label class="fld pin-f"><span>' + ic('lock', 14) + ' Wallet PIN <em>(to use your coins &amp; pass)</em></span>' + inp('current-password') + (S.wallet.msg ? '<small class="bad-t">' + esc(S.wallet.msg) + '</small>' : '<small>Enter it to use your coins. Skip to book without them. Forgot it? Ask the salon to reset it.</small>') + '</label>';
}

/* ---------- step 4 summary ---------- */
function sumHTML() {
  const q = cQuote(), r = S.cfg.rewards, w = S.wallet, ok = walletOk();
  const line = (l, v, cls) => '<div class="ln ' + (cls || '') + '"><span>' + l + '</span><b>' + v + '</b></div>';
  let h = '<div class="sumbox">' + q.list.map(s => line(esc(s.name), (s.from ? 'from ' : '') + inr(s.price) + (s.from ? '*' : ''))).join('');
  if (q.bundleDisc) h += line('Bundle saving', '−' + inr(q.bundleDisc), 'save');
  if (q.passDisc) h += line(esc(S.cfg.pass.name) + ' · ' + S.cfg.pass.pct + '% off', '−' + inr(q.passDisc), 'save');
  if (q.passBuy) h += line(esc(S.cfg.pass.name) + ' (new)', inr(q.passPrice));
  h += '<div class="ln tot' + (q.est ? ' est' : '') + '"><span>' + (q.est ? 'Estimated total at the salon' : 'To pay at the salon') + '</span><b>' + (q.est ? 'from ' : '') + inr(q.total) + (q.est ? '*' : '') + '</b></div></div>' + (q.est ? '<div class="from-note">' + '<i class="fn-ic">!</i>' + '<p>' + FROM_NOTE + '</p></div>' : '');
  if (ok && w.coins > 0) h += '<p class="hint">' + ic('coin', 14) + ' You have <b>' + w.coins + ' coins</b> — they can be redeemed at the shop counter.</p>';
  else if (ok && w.coins === 0) h += '<p class="hint">' + ic('coin', 14) + ' No coins yet — you’ll earn <b>' + q.earn + '</b> on this visit.</p>';
  else if (!validPhone(C.phone)) h += '<p class="hint">' + ic('coin', 14) + ' Enter your mobile number above to see your coins.</p>';
  else if (!ok && w.phone === C.phone && w.status === 'locked') h += '<p class="hint">' + ic('lock', 14) + ' Enter your wallet PIN above to see your coins and use your pass on this booking.</p>';
  if (q.earn && validPhone(C.phone)) h += '<p class="earn">' + ic('star', 14) + ' You’ll earn <b>' + q.earn + ' coins</b> after this visit.</p>';
  return h;
}

/* ---------- render: booking wizard ---------- */
function stepperHTML() {
  return '<ol class="stepper" aria-label="Booking steps">' + STEPS.map((s, i) => { const n = i + 1, st = n < C.step ? 'done' : n === C.step ? 'cur' : '';
    return '<li class="' + st + '"' + (n < C.step ? ' data-act="goto" data-arg="' + n + '" role="button" tabindex="0"' : '') + '><i>' + (n < C.step ? ic('check', 13) : n) + '</i><span>' + s + '</span></li>'; }).join('') + '</ol>';
}
const FROM_NOTE = '<b>* This is a starting price, not the final price.</b> The final price depends on your hair length, hair type and the products used, and is confirmed at the salon before your service.';
function svcListHTML() {
  const svcs = cSvcs(), qs = C.q.trim().toLowerCase();
  const list = svcs.filter(s => (C.cat === 'all' || s.cat === C.cat) && (!qs || s.name.toLowerCase().includes(qs) || (CATS[s.cat] || '').toLowerCase().includes(qs)));
  const row = s => { const ci = catInfo(S.cfg, s.cat); return '<label class="svc' + (C.sel.has(s.id) ? ' on' : '') + '"><input type="checkbox" data-act="svc" data-arg="' + esc(s.id) + '" ' + (C.sel.has(s.id) ? 'checked' : '') + '><span class="box">' + ic('check', 14) + '</span><span class="svc-ic c-' + esc(ci.k) + '">' + ic(ci.ic, 18) + '</span><span class="svc-t"><b>' + esc(s.name) + '</b><small>' + dur(s.mins) + '</small></span><span class="svc-p">' + (s.from ? '<small>from</small> ' : '') + inr(s.price) + (s.from ? '<i>*</i>' : '') + '</span></label>'; };
  return (list.length ? list.map(row).join('') : '<p class="muted pad">' + (qs ? 'Nothing matches “' + esc(C.q.trim()) + '”.' : 'No services here yet.') + '</p>') + (list.some(s => s.from) ? '<div class="from-note">' + '<i class="fn-ic">!</i>' + '<p>' + FROM_NOTE + '</p></div>' : '');
}
function openChip() {
  const s = S.cfg.salon, n = nowIST(), isOpen = n.min >= s.open && n.min < s.close;
  if (closedDay(n.date)) return '<span class="open-chip"><i></i>Closed today · book for ' + longDay(nextOpenDay(n.date)) + '</span>';
  return '<span class="open-chip ' + (isOpen ? 'on' : '') + '"><i></i>' + (isOpen ? 'Open now · until ' + fmtTime(s.close) : n.min < s.open ? 'Opens today at ' + fmtTime(s.open) : 'Closed for today · opens ' + fmtTime(s.open) + ' tomorrow') + '</span>';
}
function stepBody() {
  if (C.step === 1) {
    const svcs = cSvcs(), have = new Set(svcs.map(s => s.cat)), cats = catList(S.cfg).map(c => c.id).filter(id => have.has(id));
    if (C.cat !== 'all' && !cats.includes(C.cat)) C.cat = 'all';
    return '<div id="rw-host">' + rewardsHTML() + '</div>' + lastVisitHTML() +
      '<section class="card"><div class="card-h"><h2>Choose your services</h2></div><div class="seg" role="tablist">' + [['w', 'Women'], ['m', 'Men'], ['all', 'All']].map(a => '<button role="tab" aria-selected="' + (!C.bv && C.g === a[0]) + '" class="' + (!C.bv && C.g === a[0] ? 'on' : '') + '" data-act="g" data-arg="' + a[0] + '">' + a[1] + '</button>').join('') + ((S.cfg.bundles || []).length ? '<button role="tab" aria-selected="' + !!C.bv + '" class="hl-b' + (C.bv ? ' on' : '') + '" data-act="to-bundles">' + ic('gift', 14) + ' Bundles</button>' : '') + '</div>' +
      (C.bv ? bundlesHTML(true) : '<label class="svc-q">' + ic('search', 16) + '<input id="f-q" type="search" placeholder="Search services…" value="' + esc(C.q) + '" autocomplete="off" aria-label="Search services"></label>' +
      '<div class="chips scroll">' + ['all'].concat(cats).map(c => '<button class="chip-b' + (C.cat === c ? ' on' : '') + '" data-act="cat" data-arg="' + esc(c) + '">' + (c === 'all' ? 'All' : esc(CATS[c] || c)) + '</button>').join('') + '</div>' +
      '<div class="svc-list" id="svc-host">' + svcListHTML() + '</div>') + '</section>' + passHTML();
  }
  if (C.step === 2) {
    if (closedDay(C.date)) { C.closedPick = C.date; C.date = nextOpenDay(C.date); C.time = null; }
    const slots = cSlots(C.date), t = cQuote(0), part = (a, b) => slots.filter(s => s.t >= a && s.t < b);
    const grid = (title, arr) => arr.length ? '<div class="sl-h">' + title + '</div><div class="slots">' + arr.map(s => '<button class="slot' + (s.ok ? '' : ' full') + (C.time === s.t ? ' on' : '') + '" data-act="slot" data-arg="' + s.t + '" ' + (s.ok ? '' : 'data-free="' + s.freeAt + '"') + '><span>' + fmtTime(s.t) + '</span>' + (s.ok ? (!C.pref && s.n < s.cap ? '<small class="bk-l few">' + s.n + ' of ' + s.cap + ' free</small>' : '') : '<small class="bk-l">Booked</small>') + '</button>').join('') + '</div>' : '';
    const nextOpen = cDays().find(d => d > C.date && !cDayFull(d) && cSlots(d).length);
    return '<section class="card"><div class="card-h"><h2>Pick a day &amp; time</h2></div><div class="days scroll">' + cDays().map(d => '<button class="day' + (C.date === d ? ' on' : '') + (cDayFull(d) ? ' full' : '') + '" data-act="day" data-arg="' + d + '"><small>' + (d === nowIST().date ? 'Today' : DAYS[dow(d)]) + '</small><b>' + dNum(d) + '</b><small>' + (closedDay(d) ? 'Closed' : mName(d)) + '</small></button>').join('') + '</div>' +
      (C.closedPick ? '<div class="alert info">We’re closed on ' + ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][dow(C.closedPick)] + '. Appointments are given for ' + longDay(nextOpenDay(C.closedPick)) + ' instead.</div>' : '') + '<div class="fld first st-pick"><span>Stylist</span><div class="chips scroll">' + [['', 'Any stylist']].concat(S.cfg.staff.map(s => [s.id, s.name])).map(s => '<button class="chip-b' + (C.pref === s[0] ? ' on' : '') + '" data-act="pref" data-arg="' + esc(s[0]) + '">' + esc(s[1]) + '</button>').join('') + '</div></div>' + '<p class="hint">' + ic('clock', 14) + ' Slots fit your ' + dur(t.mins) + ' of services.</p>' +
      (slots.length ? grid('Morning', part(0, 720)) + grid('Afternoon', part(720, 960)) + grid('Evening', part(960, 1440)) + (slots.some(s => !s.ok) ? '<p class="hint dim">Slots marked Booked are taken' + (C.pref ? ' for this stylist' : '') + ' — tap one to see when it frees up.</p>' : '') :
        '<div class="empty-s"><b>No more slots ' + (C.date === nowIST().date ? 'today' : 'this day') + '</b>' + (nextOpen ? '<button class="btn btn-ghost" data-act="day" data-arg="' + nextOpen + '">Try ' + relDay(nextOpen) + '</button>' : '') + '</div>') +
      (slots.length && !slots.some(s => s.ok) ? '<div class="empty-s"><b>Fully booked</b>' + (nextOpen ? '<button class="btn btn-ghost" data-act="day" data-arg="' + nextOpen + '">Next day with space: ' + relDay(nextOpen) + '</button>' : '') + '</div>' : '') + '</section>';
  }
  if (C.step === 3) {
    return '<section class="card"><div class="card-h"><h2>Stylist &amp; extras</h2></div>' +
      '<div class="fld first"><span>Preferred stylist <em>(optional)</em></span><div class="chips">' + [['', 'Any stylist']].concat(S.cfg.staff.map(s => [s.id, s.name])).map(s => '<button class="chip-b' + (C.pref === s[0] ? ' on' : '') + '" data-act="pref" data-arg="' + esc(s[0]) + '">' + esc(s[1]) + '</button>').join('') + '</div></div>' +
      '<div class="fld"><span>' + ic('coffee', 14) + ' A drink when you arrive <em>(optional)</em></span><div class="chips">' + DRINKS.map(d => '<button class="chip-b' + (C.drinks.has(d) ? ' on' : '') + '" data-act="drink" data-arg="' + d + '">' + d + '</button>').join('') + '</div></div>' +
      '<label class="fld"><span>Note for the salon <em>(optional)</em></span><input id="f-note" placeholder="Anything we should know?" value="' + esc(C.note) + '" maxlength="140"></label></section>' + passHTML();
  }
  const stylist = C.pref ? (S.cfg.staff.find(s => s.id === C.pref) || {}).name : 'Any stylist';
  return '<section class="card"><div class="card-h"><h2>Confirm your booking</h2></div>' +
    '<div class="when"><div>' + ic('cal', 18) + '<b>' + longDay(C.date) + '</b></div><div>' + ic('clock', 18) + '<b>' + fmtTime(C.time) + '</b> <small>· ' + dur(cQuote(0).mins) + '</small></div><div>' + ic('user', 18) + '<b>' + esc(stylist) + '</b>' + (C.drinks.size ? ' <small>· ' + esc(Array.from(C.drinks).join(', ')) + '</small>' : '') + '</div></div>' +
    '<label class="fld"><span>Your name</span><input id="f-name" autocomplete="name" placeholder="Full name" value="' + esc(C.name) + '" maxlength="40"></label>' +
    '<label class="fld"><span>Mobile number</span><div class="phone"><i>+91</i><input id="f-phone" inputmode="numeric" autocomplete="tel-national" placeholder="10-digit number" value="' + esc(C.phone) + '" maxlength="10"></div></label>' +
    '<div id="pin-host">' + pinBlockHTML() + '</div><div id="sum">' + sumHTML() + '</div>' + passUpsell() + (C.err ? '<div class="alert bad" role="alert">' + esc(C.err) + '</div>' : '') +
    '<p class="fine">No payment is taken in the app — you pay at the salon after your service.</p></section>';
}
/* "Last time you had…" — the customer's most recent finished visit, from their own bookings */
function lastVisitHTML() {
  const d = C.my.filter(b => b.status === 'done').sort((a, b) => (a.date + b.start) < (b.date + a.start) ? 1 : -1)[0]; if (!d) return '';
  return '<div class="last-visit">' + ic('check', 16) + '<div><b>Last time with us · ' + esc(longDay(d.date)) + '</b><small>' + esc(itemsText(d)) + (d.colour ? '<br>Colour: ' + esc(colourText(d.colour)) : '') + '</small></div></div>';
}
function renderBook() {
  if (!S.cfg) { $('#view').innerHTML = '<div class="shell"><div class="skeleton"></div></div>'; return; }
  if (!C.date) C.date = nowIST().date;
  $('#view').innerHTML = '<div class="shell c-shell">' + (C.step === 1 ? '<section class="hero book-hero"><small class="eyebrow">' + esc(S.cfg.salon.name) + '</small><h1>Book your <em>visit</em></h1><p>Pick services, choose a time — confirmed by the salon in minutes.</p>' + openChip() + '</section>' : '') + stepperHTML() + '<div class="step-b">' + stepBody() + '</div></div>' + barHTML();
}
function barHTML() {
  const q = cQuote(), v = cValid(C.step), last = C.step === 4;
  const label = C.sending ? 'Sending…' : !v ? (C.step === 1 ? 'Choose a service' : C.step === 2 ? 'Pick a time' : 'Add your details') : last ? 'Confirm booking' : 'Continue';
  return '<div class="bar" id="bar"><div class="bar-in">' + (C.step > 1 ? '<button class="btn btn-ghost bar-back" data-act="back" aria-label="Back">' + ic('back', 18) + '</button>' : '') +
    '<div class="bar-s">' + (q.list.length ? '<b>' + (q.est ? 'from ' : '') + inr(q.total) + '</b><small>' + q.list.length + ' service' + (q.list.length > 1 ? 's' : '') + ' · ' + dur(q.mins) + (q.bundleDisc ? ' · saving ' + inr(q.bundleDisc + q.passDisc + q.coinDisc) : '') + '</small>' : '<b>Nothing selected</b><small>Step ' + C.step + ' of 4</small>') + '</div>' +
    '<button class="btn btn-primary btn-lg" id="cta" data-act="cta" ' + (!v || C.sending ? 'disabled' : '') + '>' + label + '</button></div></div>';
}
function refreshBar() { const b = $('#bar'); if (b) b.outerHTML = barHTML(); }
function goStep(n) { if (n >= 3 && !cSlotOk()) { n = 2; toast('Please pick an available time first.', 'info'); } C.step = Math.max(1, Math.min(4, n)); C.err = ''; renderBook(); window.scrollTo(0, 0); { const sb = $('.step-b'); if (sb) { sb.classList.add('enter'); setTimeout(() => sb.classList.remove('enter'), 900); } } if (n === 2) cLoadBusy(true).then(() => { if (UI.view === 'book' && C.step === 2) renderBook(); }); if (n === 4) cWallet(); }

/* ---------- render: my bookings ---------- */
function isPast(b) { const n = nowIST(); return !['new', 'confirmed'].includes(b.status) || b.date < n.date || (b.date === n.date && b.start + b.dur < n.min - 30 && b.status !== 'new'); }
function tracker(b) {
  const idx = b.status === 'new' ? 0 : b.status === 'confirmed' ? 1 : b.status === 'done' ? 2 : -1; if (idx < 0) return '';
  return '<ol class="track">' + ['Request sent', 'Confirmed', 'Completed'].map((s, i) => '<li class="' + (i < idx ? 'done' : i === idx ? 'cur' : '') + '"><i>' + (i < idx ? ic('check', 12) : i + 1) + '</i><span>' + s + '</span></li>').join('') + '</ol>';
}
function savedLine(b) {
  const parts = []; if (b.bundle_disc) parts.push('bundle −' + inr(b.bundle_disc)); if (b.pass_disc) parts.push('pass −' + inr(b.pass_disc)); if (b.coins_used) parts.push(b.coins_used + ' coins −' + inr(b.coins_used * (S.cfg.rewards.coinValue || 1)));
  return (parts.length ? '<p class="bk-save">' + ic('gift', 14) + ' You saved ' + parts.join(' · ') + '</p>' : '') + (b.pass_buy ? '<p class="bk-save">' + ic('star', 14) + ' ' + esc(S.cfg.pass.name) + ' added — activates once your visit is complete.</p>' : '');
}
function myCard(b, hero) {
  const past = isPast(b), canCancel = ['new', 'confirmed'].includes(b.status) && !past;
  const msg = b.status === 'new' ? 'The salon has your request and will confirm shortly. This page updates by itself.' : b.status === 'confirmed' ? (b.staffName ? 'You’re booked with ' + esc(b.staffName) + '. Pay at the salon.' : 'You’re all set. Pay at the salon.') :
    b.status === 'declined' ? 'Sorry, the salon couldn’t take this time. Please book another slot.' : b.status === 'done' && b.earned ? 'You earned ' + b.earned + ' coins from this visit 🎉' : '';
  return '<article class="bk' + (hero ? ' hero-bk' : '') + (past ? ' past' : '') + '"><div class="bk-top"><div><b class="bk-when">' + relDay(b.date) + ' · ' + fmtTime(b.start) + '</b><small>' + longDay(b.date) + ' · ' + dur(b.dur) + '</small></div>' + chip(b.status) + '</div>' +
    '<p class="bk-items">' + esc(itemsText(b)) + '</p>' + (hero || b.status === 'new' || b.status === 'confirmed' ? tracker(b) : '') + (['new', 'confirmed'].includes(b.status) && coinsToEarn(b) ? '<div class="earn-b"><span class="eb-ic">' + ic('coin', 22) + '</span><div><b>+' + coinsToEarn(b) + ' coins</b><small>you’ll earn when this visit is complete</small></div></div>' : '') + (msg ? '<p class="bk-msg">' + msg + '</p>' : '') + (b.status === 'done' && b.due ? '<p class="bk-due">' + ic('coin', 14) + ' Balance ₹' + b.due + ' to pay at your next visit</p>' : '') + savedLine(b) +
    '<div class="bk-foot"><span>Total <b>' + inr(b.total) + '</b> <em>· ' + (b.status === 'done' ? 'paid at salon' : 'pay at salon') + '</em></span><span class="bk-id">' + esc(b.id) + '</span></div>' +
    '<div class="bk-act">' + (canCancel ? '<button class="btn btn-ghost btn-sm' + (C.cancelArm === b.id ? ' danger' : '') + '" data-act="cancel" data-arg="' + esc(b.id) + '">' + (C.cancelArm === b.id ? 'Tap again to cancel' : 'Cancel') + '</button>' : '') +
    '<button class="btn btn-ghost btn-sm" data-act="again" data-arg="' + esc(b.id) + '">' + ic('repeat', 14) + ' Book again</button></div></article>';
}
function walletCardHTML() {
  const w = S.wallet, r = S.cfg.rewards, hasPhone = walletOk();
  return '<a class="wal-mini" href="#/wallet"><span class="wm-ic">' + ic('coin', 18) + '</span><span class="wm-t">' + (hasPhone ? '<b>' + w.coins + ' coins</b> in your wallet · worth ' + inr(w.coins * r.coinValue) + (w.due > 0 ? ' · <b class="bad-t">₹' + w.due + ' due</b>' : '') : 'Your coin wallet') + '</span><span class="wm-go">View ' + ic('chev', 14) + '</span></a>';
}
function coinsToEarn(b) {
  const r = S.cfg.rewards, p = S.cfg.pass || {}; let bp = bundlePart(S.cfg, b.items, b.bundle_disc); if (b.pass_disc) bp = Math.round(bp * (100 - (p.pct || 0)) / 100);
  const base = Math.max(0, (b.total || 0) - (b.pass_buy ? (p.price || 0) : 0) - bp);
  return r && r.on !== false ? Math.max(0, Math.floor(base / 100) * (r.earnPer100 || 0)) : 0;
}
function renderMy() {
  const mine = C.my.slice().sort((a, b) => (a.date + String(1000 + a.start)) < (b.date + String(1000 + b.start)) ? -1 : 1);
  const up = mine.filter(b => !isPast(b)), past = mine.filter(isPast).reverse(), jb = C.just && C.my.find(b => b.id === C.just);
  $('#view').innerHTML = '<div class="shell c-shell"><section class="hero"><h1>My <em>bookings</em></h1><p>' + (jb ? 'Thanks, ' + esc(jb.name.split(' ')[0]) + '! Here is your request.' : 'Your upcoming and past visits.') + '</p></section>' +
    '<div id="wal-host">' + walletCardHTML() + '</div>' + lastVisitHTML() +
    (jb && !isPast(jb) ? '<div class="sent">' + ic('check', 18) + '<div><b>Request sent to ' + esc(S.cfg.salon.name) + '</b><small>You’ll see it turn “Confirmed” here as soon as the salon accepts.</small></div></div>' : '') +
    (!mine.length ? '<div class="empty"><div class="empty-ic">' + ic('cal', 28) + '</div><b>No bookings yet</b><p>Your appointments will appear here.</p><button class="btn btn-primary" data-act="go-book">Book an appointment</button></div>' :
      '<h3 class="sec-t">Upcoming <em>' + up.length + '</em></h3>' + (up.length ? up.map(b => myCard(b, b.id === C.just)).join('') : '<p class="muted pad">Nothing upcoming. <a href="#/book">Book a visit</a></p>') +
      '<h3 class="sec-t">Past <em>' + past.length + '</em></h3>' + (past.length ? past.map(b => myCard(b)).join('') : '<p class="muted pad">Your past visits will show here.</p>')) +
    (mine.length ? '<div class="center pad"><button class="btn btn-primary btn-lg" data-act="go-book">' + ic('plus', 18) + ' New booking</button></div>' : '') + '</div>';
}
async function cLoadMy(quiet) {
  if (validPhone(C.phone) && !quiet) cWallet();
  if (!S.mine.length) { C.my = []; if (!quiet) renderMy(); return; }
  try {
    const d = await api('/api/my?ids=' + S.mine.join(',')), before = Object.fromEntries(C.my.map(b => [b.id, b.status]));
    d.bookings.forEach(b => { if (before[b.id] && before[b.id] !== b.status) {
      if (b.status === 'confirmed') toast('Confirmed! ' + relDay(b.date) + ' ' + fmtTime(b.start) + (b.staffName ? ' with ' + b.staffName : ''), 'good', 5000);
      else if (b.status === 'declined') toast('The salon couldn’t take that time — please pick another.', 'bad', 5000);
      else if (b.status === 'done' && b.earned) toast('You earned ' + b.earned + ' coins! 🎉', 'good', 5000); } });
    const changed = JSON.stringify(d.bookings) !== JSON.stringify(C.my); C.my = d.bookings; C.myAt = Date.now();
    if (changed && quiet && validPhone(C.phone)) cWallet();
    if (changed || !quiet) { if (UI.view === 'my') renderMy(); }
  } catch (e) { /* offline: keep what we have */ }
}

/* ---------- actions ---------- */
async function cSubmit() {
  C.err = ''; C.sending = true; refreshBar();
  try {
    const d = await api('/api/book', { body: { name: C.name, phone: C.phone, items: Array.from(C.sel), date: C.date, start: C.time, staff: C.pref || undefined, drinks: Array.from(C.drinks), note: C.note, coins: cQuote().coins, buyPass: C.buyPass, pin: C.pin || wpinGet(C.phone) || undefined, proof: S.mine.slice(0, 10) } });
    const b = d.booking; S.mine = [b.id].concat(S.mine.filter(x => x !== b.id)).slice(0, 30);
    lsSet('lr.mine', S.mine.join(',')); lsSet('lr.name', C.name); lsSet('lr.phone', C.phone); if (/^\d{4}$/.test(C.pin)) wpinSet(C.phone, C.pin); C.pin = '';
    C.just = b.id; C.sel = new Set(); C.time = null; C.drinks = new Set(); C.note = ''; C.coins = 0; C.buyPass = false; C.sending = false; C.step = 1;
    C.my = [b].concat(C.my.filter(x => x.id !== b.id)); loadWallet(C.phone).then(() => cRefreshLive());
    navigate('my');
  } catch (e) {
    C.sending = false; C.err = e.message; C.busyAt = 0; if (e.code === 'wrong_pin' || e.code === 'wallet_locked') { wpinDel(C.phone); C.pin = ''; S.wallet = emptyWallet(C.phone, 'locked', e.message); }
    await cLoadBusy(true);
    if (e.code === 'slot_full' || /outside salon hours|just passed|pick a date/.test(e.message)) { C.time = null; C.step = 2; cRefreshConfig(true); }
    renderBook(); window.scrollTo(0, 0);
    if (C.step === 2) toast(e.message, 'bad', 5000);
  }
}
function customerClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return false;
  if (el.getAttribute('data-act').startsWith('r-')) { reviewClick(el.getAttribute('data-act'), el.getAttribute('data-arg')); return true; }
  const a = el.getAttribute('data-act'), arg = el.getAttribute('data-arg');
  if (a === 'g') { C.bv = false; C.g = arg; lsSet('lr.g', arg); C.cat = 'all'; renderBook(); return true; }
  if (a === 'cat') { C.cat = arg; renderBook(); return true; }
  if (a === 'svc') return false;
  if (a === 'bundle') { const b = S.cfg.bundles.find(x => x.id === arg); if (b) { const on = b.items.every(i => C.sel.has(i)); b.items.forEach(i => on ? C.sel.delete(i) : C.sel.add(i)); C.time = null; C.coins = 0; renderBook(); } return true; }
  if (a === 'to-bundles') { C.bv = !C.bv; renderBook(); return true; }
  if (a === 'pass') { C.buyPass = !C.buyPass; renderBook(); return true; }
  if (a === 'day') { C.closedPick = null; C.date = arg; C.time = null; renderBook(); return true; }
  if (a === 'slot') {
    if (el.classList.contains('full')) { toast('Full at ' + fmtTime(+arg) + ' — a chair frees up around ' + fmtTime(+el.getAttribute('data-free')) + '.', 'info', 3600); return true; }
    C.time = +arg; C.err = ''; renderBook(); return true;
  }
  if (a === 'pref') { C.pref = arg; if (C.time != null && !cSlotOk()) { C.time = null; C.step = 2; toast('That stylist is busy at your time — please pick another slot.', 'info', 4500); } renderBook(); return true; }
  if (a === 'drink') { C.drinks.has(arg) ? C.drinks.delete(arg) : C.drinks.add(arg); renderBook(); return true; }
  if (a === 'goto') { goStep(+arg); return true; }
  if (a === 'back') { goStep(C.step - 1); return true; }
  if (a === 'cta') { if (!cValid(C.step)) return true; if (C.step < 4) { if (C.step === 3 && C.time != null) { /* time stays */ } goStep(C.step + 1); } else { if (!cSlotOk()) { goStep(2); return true; } cSubmit(); } return true; }
  if (a === 'w-open') { if (!/^\d{4}$/.test(C.pin)) { toast('Enter your 4-digit wallet PIN.', 'bad'); return true; } const pin = C.pin; loadWallet(C.phone, pin).then(() => { C.pin = ''; renderWallet(); renderHeader(); }); return true; }
  if (a === 'w-create') {
    if (!/^\d{4}$/.test(C.pin)) { toast('Choose a 4-digit PIN.', 'bad'); return true; }
    const pin = C.pin; api('/api/wallet/setpin', { body: { phone: C.phone, pin, proof: S.mine.slice(0, 10), name: C.name } }).then(() => { wpinSet(C.phone, pin); C.pin = ''; toast('Wallet PIN set.', 'good'); return loadWallet(C.phone, pin); }).then(() => { renderWallet(); renderHeader(); }).catch(err => toast(err.message, 'bad', 6500));
    return true;
  }
  if (a === 'w-lock') { wpinDel(C.phone); S.wallet = emptyWallet(C.phone, 'locked'); C.pin = ''; renderWallet(); renderHeader(); toast('Wallet locked on this phone.', 'info'); return true; }
  if (a === 'go-book') { navigate('book'); return true; }
  if (a === 'again') { const b = C.my.find(x => x.id === arg); if (b) { C.sel = new Set(b.items.map(i => i.id).filter(id => S.cfg.services.some(s => s.id === id))); C.time = null; C.date = nowIST().date; C.pref = b.pref || ''; C.step = 2; toast('Services added — pick a new time.', 'info'); navigate('book'); cLoadBusy(true).then(() => { if (UI.view === 'book') renderBook(); }); } return true; }
  if (a === 'cancel') {
    if (C.cancelArm !== arg) { C.cancelArm = arg; renderMy(); setTimeout(() => { if (C.cancelArm === arg) { C.cancelArm = null; if (UI.view === 'my') renderMy(); } }, 3500); return true; }
    C.cancelArm = null; api('/api/cancel', { body: { id: arg } }).then(() => { toast('Booking cancelled.', 'info'); return cLoadMy(); }).catch(err => { toast(err.message, 'bad', 5000); renderMy(); });
    return true;
  }
  return false;
}
function customerChange(e) { const t = e.target; if (t.matches('input[data-act="svc"]')) { const id = t.getAttribute('data-arg'); t.checked ? C.sel.add(id) : C.sel.delete(id); C.time = null; C.coins = 0; C.err = ''; renderBook(); } }
let walT = null;
function customerInput(e) {
  const t = e.target;
  if (t.id === 'f-name') { C.name = t.value; refreshBar(); }
  else if (t.id === 'f-phone') { C.phone = t.value.replace(/\D/g, '').slice(0, 10); if (t.value !== C.phone) t.value = C.phone; C.pin = ''; refreshBar(); clearTimeout(walT); if (validPhone(C.phone)) walT = setTimeout(cWallet, 250); else { S.wallet = emptyWallet('', 'none'); C.coins = 0; cRefreshLive(); } }
  else if (t.id === 'f-wpin') { C.pin = t.value.replace(/\D/g, '').slice(0, 4); if (t.value !== C.pin) t.value = C.pin; refreshBar(); if (S.wallet.status === 'locked' && C.pin.length === 4 && !C.pinBusy) { C.pinBusy = true; const pin = C.pin; loadWallet(C.phone, pin).then(() => { C.pinBusy = false; C.pin = ''; C.coins = 0; cRefreshLive(); }); } }
  else if (t.id === 'w-pin') { C.pin = t.value.replace(/\D/g, '').slice(0, 4); if (t.value !== C.pin) t.value = C.pin; }
  else if (t.id === 'w-phone') { C.phone = t.value.replace(/\D/g, '').slice(0, 10); if (t.value !== C.phone) t.value = C.phone; C.pin = ''; if (validPhone(C.phone)) { lsSet('lr.phone', C.phone); loadWallet(C.phone).then(() => { if (UI.view === 'wallet') renderWallet(); renderHeader(); }); } }
  else if (t.id === 'f-q') { C.q = t.value; const h = $('#svc-host'); if (h) h.innerHTML = svcListHTML(); }
  else if (t.id === 'f-note') C.note = t.value;
}

/* ---------- keep the salon's latest hours/offers in sync with the owner's settings ---------- */
async function cRefreshConfig(force) {
  try {
    const d = await api('/api/config'); if (!S.cfg || d.config.v === S.cfg.v) { if (force && UI.view === 'book') renderBook(); return; }
    S.cfg = d.config; applyCats(S.cfg); applySeason(); C.sel = new Set(Array.from(C.sel).filter(id => S.cfg.services.some(s => s.id === id)));
    if (C.time != null && !cSlotOk()) { C.time = null; if (C.step > 2) { C.step = 2; toast('The salon updated its hours — please pick your time again.', 'info', 5000); } }
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (UI.view === 'book' && !typing) renderBook(); else if (UI.view === 'wallet') renderWallet();
  } catch (e) { /* offline */ }
}

/* ---------- Wallet: coins + pass in one place ---------- */
function renderWallet() {
  const w = S.wallet, r = S.cfg.rewards, p = S.cfg.pass, known = walletOk(), st = validPhone(C.phone) && w.phone === C.phone ? w.status : 'none';
  const hist = (w.history || []).map(h => '<li><div><b>' + esc(h.label || 'Pass') + '</b><small>' + relDay(h.date) + (h.status !== 'done' ? ' · ' + (STATUS[h.status] || {}).label.toLowerCase() : '') + '</small></div><span class="' + (h.earned ? 'plus' : 'minus') + '">' +
    (h.earned ? '+' + h.earned : '') + (h.earned && h.used ? ' / ' : '') + (h.used ? '−' + h.used : '') + (h.pass && !h.earned && !h.used ? 'Pass' : '') + '</span></li>').join('');
  const adjH = (w.adj || []).map(x => '<li><div><b>' + esc(x.note || 'Salon adjustment') + '</b><small>' + relDay(new Date(x.t + 19800000).toISOString().slice(0, 10)) + '</small></div><span class="' + (x.delta > 0 ? 'plus' : 'minus') + '">' + (x.delta > 0 ? '+' : '−') + Math.abs(x.delta) + '</span></li>').join('');
  $('#view').innerHTML = '<div class="shell c-shell"><section class="hero"><h1>My <em>wallet</em></h1><p>Your coins and pass, all in one place.</p></section>' +
    (known ? '<div class="wallet big"><div class="w-main"><div class="w-ic">' + ic('coin', 30) + '</div><div><small>Coin balance</small><b>' + w.coins + '</b><span>= ' + inr(w.coins * r.coinValue) + ' · redeem at the shop counter</span></div></div>' +
      '<div class="w-sub"><span class="tag">Lifetime earned ' + (w.earned || 0) + '</span>' + (w.passUntil ? '<span class="tag ok">' + ic('star', 14) + ' ' + esc(p.name) + ' · until ' + fmtUntil(w.passUntil) + '</span>' : '') + '</div></div>' :
      '<section class="card"><div class="card-h"><h2>' + (st === 'locked' ? 'Unlock my wallet' : st === 'claim' ? 'Set my wallet PIN' : 'Find my wallet') + '</h2></div><p class="hint">Your wallet is tied to your mobile number and a private 4-digit PIN.</p><div class="phone"><i>+91</i><input id="w-phone" inputmode="numeric" placeholder="10-digit number" value="' + esc(C.phone) + '" maxlength="10"></div>' +
      (st === 'new' ? '<p class="hint pin-note">' + ic('lock', 14) + ' No wallet yet for this number. It’s created with your first booking, locked with a PIN you choose.</p>' : '') +
      (st === 'locked' || st === 'claim' ? '<label class="fld pin-f"><span>' + ic('lock', 14) + (st === 'claim' ? ' Choose a wallet PIN <em>(4 digits)</em>' : ' Wallet PIN') + '</span><input id="w-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="' + (st === 'claim' ? 'new-password' : 'current-password') + '" placeholder="• • • •" value="' + esc(C.pin) + '">' + (w.msg ? '<small class="bad-t">' + esc(w.msg) + '</small>' : '<small>' + (st === 'claim' ? 'You have past visits with this number. Set a PIN to unlock your coins.' : 'Forgot your PIN? Ask the salon to reset it.') + '</small>') + '</label><button class="btn btn-primary btn-block" data-act="' + (st === 'claim' ? 'w-create' : 'w-open') + '">' + (st === 'claim' ? 'Set PIN &amp; open wallet' : 'Open wallet') + '</button>' : '') + '</section>') +
    (known && w.due > 0 ? '<section class="card due-card"><div class="card-h"><h2>' + ic('coin', 20) + ' Balance due</h2><b class="due-big">₹' + w.due + '</b></div><p class="hint">This is left over from an earlier visit. You can pay it at your next visit — no need to do anything now.</p>' + ((w.dues || []).length ? '<ul class="hist">' + w.dues.map(x => '<li><div><b>' + esc(x.note || (x.delta > 0 ? 'Balance' : 'Paid')) + '</b><small>' + relDay(new Date(x.t + 19800000).toISOString().slice(0, 10)) + '</small></div><span class="' + (x.delta > 0 ? 'minus' : 'plus') + '">' + (x.delta > 0 ? '+₹' + x.delta : '−₹' + (-x.delta)) + '</span></li>').join('') + '</ul>' : '') + '</section>' : '') +
    (known && !w.passUntil && p && p.on ? '<div class="passc"><div class="pi">' + ic('star', 22) + '</div><div class="pt"><b>Get the ' + esc(p.name) + '</b><small>' + p.pct + '% off every service for ' + p.days + ' days · ' + inr(p.price) + ', paid at the salon.</small></div><a class="btn btn-primary btn-sm" href="#/book">Add to booking</a></div>' : '') +
    '<section class="card"><div class="card-h"><h2>How coins work</h2></div><ol class="how"><li><b>Earn</b><span>' + r.earnPer100 + ' coins on every ₹100 you spend, added after your visit.</span></li><li><b>Use</b><span>Coins can be redeemed at the shop counter — just ask the team. 1 coin = ₹' + r.coinValue + ' off.</span></li><li><b>Save more</b><span>Bundles and the pass stack with coins.</span></li></ol></section>' +
    (known ? '<section class="card"><div class="card-h"><h2>Activity</h2></div>' + (hist || adjH ? '<ul class="hist">' + adjH + hist + '</ul>' : '<p class="muted pad">Coins from your visits will show up here.</p>') + '</section>' : '') +
    (known ? '<div class="center"><button class="linkb" data-act="w-lock">' + ic('lock', 14) + ' Lock wallet on this phone</button></div>' : '') +
    '<div class="center pad"><a class="btn btn-primary btn-lg" href="#/book">' + ic('plus', 18) + ' Book &amp; earn coins</a></div></div>';
}

/* keep the time slots live: other phones' bookings and the stylists' kept times show up within seconds */
(function () {
  let busy = false;
  const tick = async () => {
    if (busy || document.hidden || UI.view !== 'book' || C.step !== 2) return; busy = true;
    try { const before = JSON.stringify(C.busy); await cLoadBusy(true); if (JSON.stringify(C.busy) !== before && UI.view === 'book' && C.step === 2 && !document.activeElement.matches('input')) { const y = window.scrollY; renderBook(); window.scrollTo(0, y); if (C.time != null && !cSlotOk()) { C.time = null; toast('That time was just taken — please pick another.', 'info', 4000); renderBook(); window.scrollTo(0, y); } } } catch (e) { /* retry next tick */ }
    busy = false;
  };
  setInterval(tick, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
})();
