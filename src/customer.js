/* =====================================================================
   CUSTOMER · one-page booking + "My bookings"
   ===================================================================== */
const DRINKS = ['Tea', 'Coffee', 'Cold drink', 'Water'];
const C = {
  g: lsGet('lr.g') || 'w', cat: 'all', sel: new Set(), date: null, time: null, pref: '',
  name: lsGet('lr.name') || '', phone: lsGet('lr.phone') || '', drinks: new Set(), note: '',
  busy: {}, busyAt: 0, sending: false, err: '',
  my: [], myAt: 0, just: null, cancelArm: null
};

/* ---------- derived ---------- */
function cSvcs() { return (S.cfg ? S.cfg.services : []).filter(s => C.g === 'all' || s.g === 'u' || s.g === C.g); }
function cPicked() { return (S.cfg ? S.cfg.services : []).filter(s => C.sel.has(s.id)); }
function cTotals() { const p = cPicked(); return { n: p.length, mins: p.reduce((a, s) => a + s.mins, 0), price: p.reduce((a, s) => a + s.price, 0) }; }
function cDays() { const t = nowIST().date; return Array.from({ length: 8 }, (_, i) => addDays(t, i)); }

/* slots for a day given the total time; each slot is {t, ok, freeAt} */
function cSlots(date) {
  const { mins } = cTotals(), cfg = S.cfg.salon, need = mins || 30, now = nowIST(), cap = S.cfg.staff.length;
  const busy = C.busy[date] || [], out = [];
  for (let t = cfg.open; t + need <= cfg.close; t += cfg.step) {
    if (date === now.date && t < now.min + 15) continue;
    const over = busy.filter(b => b.s < t + need && b.e > t);
    let ok = over.length < cap;
    if (ok && C.pref && over.some(b => b.p === C.pref)) ok = false;
    out.push({ t, ok, freeAt: ok ? null : Math.min.apply(null, over.map(b => b.e)) });
  }
  return out;
}
const cDayFull = date => { const s = cSlots(date); return s.length > 0 && !s.some(x => x.ok); };
function cStep() {
  const t = cTotals();
  if (!t.n) return 1; if (!C.date || C.time == null) return 2;
  if (C.name.trim().length < 2 || !/^[6-9]\d{9}$/.test(C.phone)) return 3; return 4;
}

/* ---------- data ---------- */
async function cLoadBusy(force) {
  if (!force && Date.now() - C.busyAt < 8000) return;
  try { const d = await api('/api/busy?from=' + nowIST().date); C.busy = d.days || {}; C.busyAt = Date.now(); } catch (e) { /* keep old */ }
}

/* ---------- render: book ---------- */
function renderBook() {
  if (!S.cfg) { $('#view').innerHTML = '<div class="shell"><div class="skeleton"></div></div>'; return; }
  if (!C.date) { C.date = nowIST().date; }
  const svcs = cSvcs(), cats = Array.from(new Set(svcs.map(s => s.cat)));
  if (C.cat !== 'all' && !cats.includes(C.cat)) C.cat = 'all';
  const list = svcs.filter(s => C.cat === 'all' || s.cat === C.cat);
  const slots = cSlots(C.date), t = cTotals();
  const part = (a, b) => slots.filter(s => s.t >= a && s.t < b);
  const slotGrid = (title, arr) => arr.length ? '<div class="sl-h">' + title + '</div><div class="slots">' + arr.map(s =>
    '<button class="slot' + (s.ok ? '' : ' full') + (C.time === s.t && C.date ? ' on' : '') + '" data-act="slot" data-arg="' + s.t + '" ' + (s.ok ? '' : 'data-free="' + s.freeAt + '"') + '>' + fmtTime(s.t) + '</button>').join('') + '</div>' : '';
  const nextOpen = cDays().find(d => d > C.date && !cDayFull(d) && cSlots(d).length);
  const step = cStep();

  $('#view').innerHTML = '<div class="shell c-shell">' +
    '<section class="hero"><h1>Book your visit</h1><p>Pick services, choose a time — the salon confirms on WhatsApp. Pay at the salon.</p></section>' +

    /* 1 services */
    '<section class="card" id="sec1"><div class="card-h"><span class="num' + (t.n ? ' ok' : '') + '">' + (t.n ? ic('check', 14) : '1') + '</span><h2>Choose services</h2></div>' +
    '<div class="seg" role="tablist">' + [['w', 'Women'], ['m', 'Men'], ['all', 'All']].map(a => '<button role="tab" aria-selected="' + (C.g === a[0]) + '" class="' + (C.g === a[0] ? 'on' : '') + '" data-act="g" data-arg="' + a[0] + '">' + a[1] + '</button>').join('') + '</div>' +
    '<div class="chips scroll">' + ['all'].concat(cats).map(c => '<button class="chip-b' + (C.cat === c ? ' on' : '') + '" data-act="cat" data-arg="' + c + '">' + (c === 'all' ? 'All' : esc(CATS[c] || c)) + '</button>').join('') + '</div>' +
    '<div class="svc-list">' + (list.length ? list.map(s => '<label class="svc' + (C.sel.has(s.id) ? ' on' : '') + '"><input type="checkbox" data-act="svc" data-arg="' + esc(s.id) + '" ' + (C.sel.has(s.id) ? 'checked' : '') + '>' +
      '<span class="box">' + ic('check', 14) + '</span><span class="svc-t"><b>' + esc(s.name) + '</b><small>' + dur(s.mins) + '</small></span><span class="svc-p">' + inr(s.price) + '</span></label>').join('') : '<p class="muted pad">No services here yet.</p>') + '</div></section>' +

    /* 2 time */
    '<section class="card" id="sec2"><div class="card-h"><span class="num' + (C.time != null ? ' ok' : '') + '">' + (C.time != null ? ic('check', 14) : '2') + '</span><h2>Pick a day &amp; time</h2></div>' +
    '<div class="days scroll">' + cDays().map(d => '<button class="day' + (C.date === d ? ' on' : '') + (cDayFull(d) ? ' full' : '') + '" data-act="day" data-arg="' + d + '"><small>' + (d === nowIST().date ? 'Today' : DAYS[dow(d)]) + '</small><b>' + dNum(d) + '</b><small>' + mName(d) + '</small></button>').join('') + '</div>' +
    (t.n ? '<p class="hint">' + ic('clock', 14) + ' Slots fit your ' + dur(t.mins) + ' of services.</p>' : '<p class="hint">Showing 30-minute slots — choose services to see exact fits.</p>') +
    (slots.length ? slotGrid('Morning', part(0, 720)) + slotGrid('Afternoon', part(720, 960)) + slotGrid('Evening', part(960, 1440)) +
      (slots.some(s => !s.ok) ? '<p class="hint dim">Greyed-out slots are full — tap one to see when a chair frees up.</p>' : '') :
      '<div class="empty-s"><b>No more slots ' + (C.date === nowIST().date ? 'today' : 'this day') + '</b>' + (nextOpen ? '<button class="btn btn-ghost" data-act="day" data-arg="' + nextOpen + '">Try ' + relDay(nextOpen) + '</button>' : '') + '</div>') +
    (slots.length && !slots.some(s => s.ok) ? '<div class="empty-s"><b>Fully booked</b>' + (nextOpen ? '<button class="btn btn-ghost" data-act="day" data-arg="' + nextOpen + '">Next day with space: ' + relDay(nextOpen) + '</button>' : '') + '</div>' : '') +
    '</section>' +

    /* 3 details */
    '<section class="card" id="sec3"><div class="card-h"><span class="num' + (step > 3 ? ' ok' : '') + '">' + (step > 3 ? ic('check', 14) : '3') + '</span><h2>Your details</h2></div>' +
    '<label class="fld"><span>Name</span><input id="f-name" autocomplete="name" placeholder="Your full name" value="' + esc(C.name) + '" maxlength="40"></label>' +
    '<label class="fld"><span>Mobile number</span><div class="phone"><i>+91</i><input id="f-phone" inputmode="numeric" autocomplete="tel-national" placeholder="10-digit number" value="' + esc(C.phone) + '" maxlength="10"></div></label>' +
    '<div class="fld"><span>Stylist <em>(optional)</em></span><div class="chips">' + [['', 'Any stylist']].concat(S.cfg.staff.map(s => [s.id, s.name])).map(s => '<button class="chip-b' + (C.pref === s[0] ? ' on' : '') + '" data-act="pref" data-arg="' + esc(s[0]) + '">' + esc(s[1]) + '</button>').join('') + '</div></div>' +
    '<div class="fld"><span>' + ic('coffee', 14) + ' A drink when you arrive <em>(optional)</em></span><div class="chips">' + DRINKS.map(d => '<button class="chip-b' + (C.drinks.has(d) ? ' on' : '') + '" data-act="drink" data-arg="' + d + '">' + d + '</button>').join('') + '</div></div>' +
    '<label class="fld"><span>Note for the salon <em>(optional)</em></span><input id="f-note" placeholder="Anything we should know?" value="' + esc(C.note) + '" maxlength="140"></label>' +
    (C.err ? '<div class="alert bad" role="alert">' + esc(C.err) + '</div>' : '') +
    '<p class="fine">No payment is taken in the app — you pay at the salon after your service.</p></section>' +
    '</div>' + barHTML();
}

function barHTML() {
  const t = cTotals(), step = cStep();
  const label = C.sending ? 'Sending…' : step === 1 ? 'Choose a service' : step === 2 ? 'Pick a time' : step === 3 ? 'Add your details' : 'Request booking';
  return '<div class="bar" id="bar"><div class="bar-in"><div class="bar-s">' + (t.n ? '<b>' + inr(t.price) + '</b><small>' + t.n + ' service' + (t.n > 1 ? 's' : '') + ' · ' + dur(t.mins) + (C.time != null ? ' · ' + relDay(C.date) + ' ' + fmtTime(C.time) : '') + '</small>' : '<b>Nothing selected</b><small>Tap services above</small>') + '</div>' +
    '<button class="btn btn-primary btn-lg" id="cta" data-act="cta" ' + (C.sending ? 'disabled' : '') + '>' + label + '</button></div></div>';
}
function refreshBar() { const b = $('#bar'); if (b) b.outerHTML = barHTML(); }

/* ---------- render: my bookings ---------- */
function isPast(b) { const n = nowIST(); return !['new', 'confirmed'].includes(b.status) || b.date < n.date || (b.date === n.date && b.start + b.dur < n.min - 30 && b.status !== 'new'); }
function tracker(b) {
  const idx = b.status === 'new' ? 0 : b.status === 'confirmed' ? 1 : b.status === 'done' ? 2 : -1;
  if (idx < 0) return '';
  const steps = ['Request sent', 'Confirmed', 'Completed'];
  return '<ol class="track">' + steps.map((s, i) => '<li class="' + (i < idx ? 'done' : i === idx ? 'cur' : '') + '"><i>' + (i < idx ? ic('check', 12) : i + 1) + '</i><span>' + s + '</span></li>').join('') + '</ol>';
}
function myCard(b, hero) {
  const past = isPast(b), canCancel = ['new', 'confirmed'].includes(b.status) && !past;
  const msg = b.status === 'new' ? 'The salon has your request and will confirm shortly. This page updates by itself.' :
    b.status === 'confirmed' ? (b.staffName ? 'You’re booked with ' + esc(b.staffName) + '. Pay at the salon.' : 'You’re all set. Pay at the salon.') :
    b.status === 'declined' ? 'Sorry, the salon couldn’t take this time. Please book another slot.' : '';
  return '<article class="bk' + (hero ? ' hero-bk' : '') + (past ? ' past' : '') + '">' +
    '<div class="bk-top"><div><b class="bk-when">' + relDay(b.date) + ' · ' + fmtTime(b.start) + '</b><small>' + longDay(b.date) + ' · ' + dur(b.dur) + '</small></div>' + chip(b.status) + '</div>' +
    '<p class="bk-items">' + esc(itemsText(b)) + '</p>' +
    (hero || b.status === 'new' || b.status === 'confirmed' ? tracker(b) : '') +
    (msg ? '<p class="bk-msg">' + msg + '</p>' : '') +
    '<div class="bk-foot"><span>Total <b>' + inr(b.total) + '</b> <em>· ' + (b.status === 'done' ? 'paid at salon' : 'pay at salon') + '</em></span><span class="bk-id">' + esc(b.id) + '</span></div>' +
    '<div class="bk-act">' +
    (canCancel ? '<button class="btn btn-ghost btn-sm' + (C.cancelArm === b.id ? ' danger' : '') + '" data-act="cancel" data-arg="' + esc(b.id) + '">' + (C.cancelArm === b.id ? 'Tap again to cancel' : 'Cancel') + '</button>' : '') +
    '<button class="btn btn-ghost btn-sm" data-act="again" data-arg="' + esc(b.id) + '">' + ic('repeat', 14) + ' Book again</button></div></article>';
}
function renderMy() {
  const mine = C.my.slice().sort((a, b) => (a.date + String(1000 + a.start)) < (b.date + String(1000 + b.start)) ? -1 : 1);
  const up = mine.filter(b => !isPast(b)), past = mine.filter(isPast).reverse();
  const jb = C.just && C.my.find(b => b.id === C.just);
  $('#view').innerHTML = '<div class="shell c-shell"><section class="hero"><h1>My bookings</h1><p>' + (jb ? 'Thanks, ' + esc(jb.name.split(' ')[0]) + '! Here is your request.' : 'Your upcoming and past visits.') + '</p></section>' +
    (jb && !isPast(jb) ? '<div class="sent">' + ic('check', 18) + '<div><b>Request sent to Look Revived</b><small>You’ll see it turn “Confirmed” here as soon as the salon accepts.</small></div></div>' : '') +
    (!mine.length ? '<div class="empty"><div class="empty-ic">' + ic('cal', 28) + '</div><b>No bookings yet</b><p>Your appointments will appear here.</p><button class="btn btn-primary" data-act="go-book">Book an appointment</button></div>' :
      '<h3 class="sec-t">Upcoming <em>' + up.length + '</em></h3>' + (up.length ? up.map(b => myCard(b, b.id === C.just)).join('') : '<p class="muted pad">Nothing upcoming. <a href="#/book">Book a visit</a></p>') +
      '<h3 class="sec-t">Past <em>' + past.length + '</em></h3>' + (past.length ? past.map(b => myCard(b)).join('') : '<p class="muted pad">Your past visits will show here.</p>')) +
    (mine.length ? '<div class="center pad"><button class="btn btn-primary btn-lg" data-act="go-book">' + ic('plus', 18) + ' New booking</button></div>' : '') + '</div>';
}
async function cLoadMy(quiet) {
  if (!S.mine.length) { C.my = []; if (!quiet) renderMy(); return; }
  try {
    const d = await api('/api/my?ids=' + S.mine.join(','));
    const before = Object.fromEntries(C.my.map(b => [b.id, b.status]));
    d.bookings.forEach(b => {
      if (before[b.id] && before[b.id] !== b.status) {
        if (b.status === 'confirmed') toast('Confirmed! ' + relDay(b.date) + ' ' + fmtTime(b.start) + (b.staffName ? ' with ' + b.staffName : ''), 'good', 5000);
        else if (b.status === 'declined') toast('The salon couldn’t take that time — please pick another.', 'bad', 5000);
      }
    });
    const changed = JSON.stringify(d.bookings) !== JSON.stringify(C.my);
    C.my = d.bookings; C.myAt = Date.now();
    if (changed || !quiet) { if (UI.view === 'my') renderMy(); }
  } catch (e) { /* offline: keep what we have */ }
}

/* ---------- actions ---------- */
async function cSubmit() {
  C.err = '';
  const t = cTotals();
  C.sending = true; refreshBar();
  try {
    const d = await api('/api/book', { body: { name: C.name, phone: C.phone, items: Array.from(C.sel), date: C.date, start: C.time, staff: C.pref || undefined, drinks: Array.from(C.drinks), note: C.note } });
    const b = d.booking; S.mine = [b.id].concat(S.mine.filter(x => x !== b.id)).slice(0, 30);
    lsSet('lr.mine', S.mine.join(',')); lsSet('lr.name', C.name); lsSet('lr.phone', C.phone);
    C.just = b.id; C.sel = new Set(); C.time = null; C.drinks = new Set(); C.note = ''; C.sending = false;
    C.my = [b].concat(C.my.filter(x => x.id !== b.id));
    navigate('my');
  } catch (e) {
    C.sending = false; C.err = e.message; C.busyAt = 0; await cLoadBusy(true);
    if (e.code === 'slot_full') C.time = null;
    renderBook(); const a = $('#sec3'); if (a) a.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function customerClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return false;
  const a = el.getAttribute('data-act'), arg = el.getAttribute('data-arg');
  if (a === 'g') { C.g = arg; lsSet('lr.g', arg); C.cat = 'all'; renderBook(); return true; }
  if (a === 'cat') { C.cat = arg; renderBook(); return true; }
  if (a === 'svc') { return false; }                       // handled by change
  if (a === 'day') { C.date = arg; C.time = null; renderBook(); return true; }
  if (a === 'slot') {
    if (el.classList.contains('full')) { const f = +el.getAttribute('data-free'); toast('Full at ' + fmtTime(+arg) + ' — a chair frees up around ' + fmtTime(f) + '.', 'info', 3600); return true; }
    C.time = +arg; C.err = ''; renderBook(); return true;
  }
  if (a === 'pref') { C.pref = arg; C.time = null; renderBook(); return true; }
  if (a === 'drink') { C.drinks.has(arg) ? C.drinks.delete(arg) : C.drinks.add(arg); renderBook(); return true; }
  if (a === 'cta') {
    const step = cStep();
    if (step < 4) { const s = $('#sec' + step); if (s) s.scrollIntoView({ block: 'start', behavior: 'smooth' }); if (step === 3) setTimeout(() => { const f = (C.name.trim().length < 2 ? $('#f-name') : $('#f-phone')); if (f) f.focus({ preventScroll: true }); }, 350); return true; }
    cSubmit(); return true;
  }
  if (a === 'go-book') { navigate('book'); return true; }
  if (a === 'again') { const b = C.my.find(x => x.id === arg); if (b) { C.sel = new Set(b.items.map(i => i.id)); C.time = null; C.date = nowIST().date; C.pref = b.pref || ''; toast('Services added — pick a new time.', 'info'); navigate('book'); } return true; }
  if (a === 'cancel') {
    if (C.cancelArm !== arg) { C.cancelArm = arg; renderMy(); setTimeout(() => { if (C.cancelArm === arg) { C.cancelArm = null; if (UI.view === 'my') renderMy(); } }, 3500); return true; }
    C.cancelArm = null;
    api('/api/cancel', { body: { id: arg } }).then(() => { toast('Booking cancelled.', 'info'); return cLoadMy(); }).catch(err => { toast(err.message, 'bad', 5000); renderMy(); });
    return true;
  }
  return false;
}
function customerChange(e) {
  const t = e.target;
  if (t.matches('input[data-act="svc"]')) { const id = t.getAttribute('data-arg'); t.checked ? C.sel.add(id) : C.sel.delete(id); C.time = null; C.err = ''; renderBook(); }
}
function customerInput(e) {
  const t = e.target;
  if (t.id === 'f-name') { C.name = t.value; refreshBar(); }
  else if (t.id === 'f-phone') { C.phone = t.value.replace(/\D/g, '').slice(0, 10); if (t.value !== C.phone) t.value = C.phone; refreshBar(); }
  else if (t.id === 'f-note') { C.note = t.value; }
}
