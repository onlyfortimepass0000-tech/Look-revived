/* =====================================================================
   PEOPLE · public reviews (customer tab + pop-up after payment, owner add/delete),
   holidays & leave requests, attendance, walk-in list, Monday closure.
   ===================================================================== */
const closedDay = d => ((S.cfg && S.cfg.salon.closedDays) || [1]).includes(dow(d));
const nextOpenDay = d => { let x = d; for (let i = 0; i < 8 && closedDay(x); i++) x = addDays(x, 1); return x; };
const starsHTML = n => '<span class="stars" aria-label="' + n + ' of 5 stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
const pv = id => { const e = document.getElementById(id); return e ? e.value : ''; };

/* ---------- customer: public reviews ---------- */
const R = { list: null, stars: 0, err: '', busy: false, pop: null, popStars: 0 };
const reviewCard = (r, owner) => '<article class="card rv"><div class="rv-h"><b>' + esc(r.name) + '</b>' + starsHTML(r.stars) + '</div>' + (r.text ? '<p>' + esc(r.text) + '</p>' : '') + '<small>' + esc(longDay(new Date(r.created + 19800000).toISOString().slice(0, 10))) + (r.salon ? ' · added by the salon' : '') + '</small>' + (owner ? '<button class="linkb bad" data-act="h-rv-del" data-arg="' + esc(r.id) + '">Delete</button>' : '') + '</article>';
const starPick = (act, n) => '<div class="star-pick" role="radiogroup" aria-label="Your rating">' + [1, 2, 3, 4, 5].map(i => '<button type="button" class="' + (i <= n ? 'on' : '') + '" data-act="' + act + '" data-arg="' + i + '" aria-label="' + i + ' star">★</button>').join('') + '</div>';
function reviewsHTML() {
  const l = R.list, avg = l && l.length ? (l.reduce((a, r) => a + r.stars, 0) / l.length).toFixed(1) : '';
  return '<div class="shell c-shell"><section class="hero"><h1>Customer <em>reviews</em></h1><p>' + (avg ? '★ ' + avg + ' from ' + l.length + ' review' + (l.length > 1 ? 's' : '') : 'What people say about their visit.') + '</p></section>' +
    '<section class="card rv-form"><h3 class="sec-h">Write a review</h3><label class="fld"><span>Your name</span><input id="rv-name" maxlength="30" value="' + esc(C.name || '') + '"></label>' + starPick('r-star', R.stars) +
    '<label class="fld"><span>Your review <em>(optional)</em></span><textarea id="rv-text" maxlength="400" rows="3"></textarea></label><p class="alert bad" id="rv-err"' + (R.err ? '' : ' hidden') + '>' + esc(R.err) + '</p><button class="btn btn-primary btn-block" data-act="r-send">Submit review</button></section>' +
    (l === null ? '<div class="skeleton"></div>' : l.length ? l.map(r => reviewCard(r)).join('') : '<p class="muted pad">No reviews yet. Be the first.</p>') + '</div>';
}
function renderReviews() {
  const keep = { n: pv('rv-name'), t: pv('rv-text') };
  $('#view').innerHTML = reviewsHTML();
  if (keep.n) $('#rv-name').value = keep.n; if (keep.t) $('#rv-text').value = keep.t;
}
async function reviewsLoad() { try { const d = await api('/api/reviews'); R.list = d.reviews; } catch (e) { R.list = R.list || []; } if (UI.view === 'reviews') renderReviews(); }
async function sendReview(body) {
  if (R.busy) return false; R.busy = true;
  try { await api('/api/review', { body }); toast('Thank you for your review!', 'good'); R.busy = false; return true; }
  catch (e) { R.busy = false; R.err = e.message; return e.message; }
}
function reviewClick(a, arg) {
  if (a === 'r-star') { R.stars = +arg; renderReviews(); return; }
  if (a === 'r-send') {
    const body = { name: pv('rv-name').trim(), text: pv('rv-text').trim(), stars: R.stars };
    R.err = body.name.length < 2 ? 'Please enter your name.' : !body.stars ? 'Tap a star rating.' : '';
    if (R.err) { renderReviews(); return; }
    sendReview(body).then(ok => { if (ok === true) { R.stars = 0; R.err = ''; const n = $('#rv-name'), t = $('#rv-text'); if (t) t.value = ''; if (n) n.value = ''; reviewsLoad(); } else renderReviews(); });
  }
}

/* pop-up on this customer's phone once the salon has collected the payment for their visit */
const seenReviews = () => { try { return JSON.parse(lsGet('lr.rvd') || '[]'); } catch (e) { return []; } };
const markReviewSeen = id => lsSet('lr.rvd', JSON.stringify(seenReviews().concat(id).slice(-60)));
function popHTML() {
  const b = R.pop;
  return '<div class="modal-bg"><div class="modal" role="dialog" aria-label="Review your visit"><h2>How was your visit?</h2><p class="muted">' + esc(itemsText(b)) + ' · ' + esc(longDay(b.date)) + '</p>' + starPick('p-star', R.popStars) +
    '<label class="fld"><span>Your review <em>(optional)</em></span><textarea id="rp-text" maxlength="400" rows="3"></textarea></label><p class="alert bad" id="rp-err" hidden></p><div class="m-act"><button class="btn btn-ghost" data-act="p-cancel">Cancel</button><button class="btn btn-primary" data-act="p-send">Submit</button></div></div></div>';
}
function popShow() { let h = $('#rv-pop'); if (!h) { h = document.createElement('div'); h.id = 'rv-pop'; document.body.appendChild(h); h.addEventListener('click', popClick); } const t = pv('rp-text'); h.innerHTML = popHTML(); if (t) $('#rp-text').value = t; }
function popClose() { if (R.pop) markReviewSeen(R.pop.id); R.pop = null; R.popStars = 0; const h = $('#rv-pop'); if (h) h.remove(); }
function popClick(e) {
  e.stopPropagation();
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.getAttribute('data-act');
  if (a === 'p-star') { R.popStars = +el.getAttribute('data-arg'); popShow(); return; }
  if (a === 'p-cancel') { popClose(); return; }
  if (a === 'p-send') {
    const err = m => { const x = $('#rp-err'); x.textContent = m; x.hidden = false; };
    if (!R.popStars) { err('Tap a star rating.'); return; }
    sendReview({ name: String(R.pop.name || '').split(' ')[0], text: pv('rp-text').trim(), stars: R.popStars, booking: R.pop.id }).then(ok => { if (ok === true) { popClose(); R.list = null; if (UI.view === 'reviews') reviewsLoad(); } else err(ok || 'Please try again.'); });
  }
}
async function reviewCheck() {
  if (R.pop || document.hidden || isOwn() || UI.view === 'team' || !S.mine || !S.mine.length) return;
  try {
    const d = await api('/api/my?ids=' + S.mine.join(',')), seen = seenReviews(), from = addDays(nowIST().date, -14);
    const b = d.bookings.find(x => x.status === 'done' && x.date >= from && !seen.includes(x.id));
    if (b && !R.pop && !isOwn() && UI.view !== 'team') { R.pop = b; popShow(); }
  } catch (e) { /* try again later */ }
}
setInterval(reviewCheck, 25000); setTimeout(reviewCheck, 2500);

/* ---------- owner: team (leave, attendance, walk-ins) and reviews ---------- */
const H = { d: null, rv: null, month: nowIST().date.slice(0, 7), err: '', open: '' };
const hrRender = () => { if (isOwn() && O.tab === 'more' && (O.more === 'hr' || O.more === 'reviews')) renderOwner(); };
async function hrLoad(body) {
  try { H.d = await api('/api/owner/team-hr' + (body ? '' : '?month=' + H.month), body ? { pin: O.pin, body: Object.assign({ month: H.month }, body) } : { pin: O.pin }); H.err = ''; } catch (e) { H.err = e.message; if (body) toast(e.message, 'bad'); }
  hrRender();
}
async function ownerReviews(body) {
  try { const d = await api('/api/owner/reviews', body ? { pin: O.pin, body } : { pin: O.pin }); H.rv = d.reviews; H.err = ''; hrRender(); return true; } catch (e) { toast(e.message, 'bad'); return false; }
}
const staffName = id => (((oCfg() || {}).staff || []).find(s => s.id === id) || {}).name || 'No stylist';
const rangeText = l => longDay(l.from) + (l.to !== l.from ? ' → ' + longDay(l.to) : '');
const leaveBanner = () => '<div id="leave-banner">' + (O.leaveN ? '<button class="leave-note" data-act="h-open"><b>' + O.leaveN + ' leave request' + (O.leaveN > 1 ? 's' : '') + '</b> waiting for your approval ›</button>' : '') + '</div>';
function hrHTML() {
  if (O.sample) return '<p class="muted pad">Leave and attendance work on the live dashboard.</p>';
  const d = H.d; if (!d) return '<div class="more-body">' + (H.err ? '<div class="alert bad">' + esc(H.err) + '</div>' : '<div class="skeleton" style="height:120px"></div>') + '</div>';
  const pend = d.leaves.filter(l => l.status === 'pending'), appr = d.leaves.filter(l => l.status === 'approved' && l.to >= d.today);
  const lv = (l, btns) => '<div class="hr-lv"><div><b>' + esc(staffName(l.staff)) + '</b><small>' + esc(rangeText(l)) + (l.reason ? ' · ' + esc(l.reason) : '') + '</small>' + (l.clash ? '<small class="bad">' + l.clash + ' booking(s) on these days — move or cancel them</small>' : '') + '</div><div class="hr-b">' + btns + '</div></div>';
  let h = '<div class="more-body"><section class="card"><div class="card-h"><h2>Leave requests</h2></div>' + (pend.length ? pend.map(l => lv(l, '<button class="btn btn-primary btn-sm" data-act="h-lv" data-arg="approve|' + l.id + '">Approve</button><button class="btn btn-ghost btn-sm" data-act="h-lv" data-arg="reject|' + l.id + '">Reject</button>')).join('') : '<p class="muted">No requests waiting.</p>') + '</section>';
  h += '<section class="card"><div class="card-h"><h2>Holidays</h2></div>' + (appr.length ? appr.map(l => lv(l, '<button class="linkb bad" data-act="h-lv" data-arg="remove|' + l.id + '">Remove</button>')).join('') : '<p class="muted">No holidays coming up.</p>') +
    '<h4 class="hr-sub">Give a holiday</h4><label class="fld"><span>Stylist</span><select id="h-st">' + oCfg().staff.map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join('') + '</select></label><div class="two"><label class="fld"><span>From</span><input type="date" id="h-from" value="' + d.today + '"></label><label class="fld"><span>To</span><input type="date" id="h-to" value="' + d.today + '"></label></div><button class="btn btn-ghost btn-sm" data-act="h-add">Block these days</button><p class="fine left">Blocks that stylist’s times for customers and closes their private link for those days.</p></section>';
  const ml = new Date(d.month + '-01T00:00:00Z');
  h += '<div class="k-month"><button class="icon-b" aria-label="Previous month" data-act="h-month" data-arg="-1">‹</button><b>' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][ml.getUTCMonth()] + ' ' + ml.getUTCFullYear() + '</b><button class="icon-b" aria-label="Next month" data-act="h-month" data-arg="1">›</button></div>';
  h += d.att.map(a => '<section class="card"><div class="card-h"><h2>' + esc(a.name) + '</h2><small>' + a.present + ' present · ' + a.absent + ' absent · ' + a.leave + ' leave</small></div><div class="k-lr"><span>Free leave used (' + (a.per === 'year' ? 'this year' : 'this month') + ')</span><b>' + a.freeUsed + ' of ' + a.free + '</b></div><div class="k-lr"><span>Days cut</span><b class="' + (a.cutDays ? 'bad' : '') + '">' + a.cutDays + '</b></div>' +
    (a.perDay ? '<div class="k-lr"><span>Amount cut (' + inr(a.perDay) + ' a day)</span><b>' + inr(a.cutAmt) + '</b></div>' : '<p class="fine left">Set salary and cut per day in Settings → Stylists to see rupees.</p>') + (a.salary ? '<div class="k-lr tot"><span>Salary after cut</span><b>' + inr(Math.max(0, a.salary - a.cutAmt)) + '</b></div>' : '') +
    '<button class="linkb" data-act="h-days" data-arg="' + esc(a.id) + '">' + (H.open === a.id ? 'Hide days' : 'See / correct days') + '</button>' + (H.open === a.id ? '<div class="hr-days">' + a.days.filter(x => x.date <= d.today && x.state !== 'closed').reverse().map(x => '<div class="hr-day"><span>' + esc(longDay(x.date)) + (x.weight > 1 ? ' <em>×' + x.weight + '</em>' : '') + '</span><b class="' + x.state + '">' + (x.state || 'not marked') + '</b><span><button class="btn btn-ghost btn-xs" data-act="h-mark" data-arg="' + esc(a.id) + '|' + x.date + '|present">Present</button><button class="btn btn-ghost btn-xs" data-act="h-mark" data-arg="' + esc(a.id) + '|' + x.date + '|absent">Absent</button></span></div>').join('') + '</div>' : '') + '</section>').join('');
  h += '<section class="card"><div class="card-h"><h2>Walk-ins</h2><small>last 60 days</small></div>' + (d.walkins.length ? d.walkins.map(w => '<div class="hr-lv"><div><b>' + esc(w.name) + '</b><small><a href="tel:' + esc(w.phone) + '">' + esc(w.phone) + '</a> · ' + esc(longDay(w.date)) + ' ' + fmtTime(w.start) + '</small><small>' + esc(w.items.join(' + ')) + ' · ' + esc(staffName(w.staff)) + '</small></div>' + chip(w.status) + '</div>').join('') : '<p class="muted">No walk-ins yet.</p>') + '</section></div>';
  return h;
}
function ownerReviewsHTML() {
  if (O.sample) return '<p class="muted pad">Reviews work on the live dashboard.</p>';
  return '<div class="more-body"><section class="card rv-form"><h3 class="sec-h">Add a review</h3><label class="fld"><span>Customer name</span><input id="ov-name" maxlength="30"></label><label class="fld"><span>Stars</span><select id="ov-stars">' + [5, 4, 3, 2, 1].map(n => '<option value="' + n + '">' + n + ' ★</option>').join('') + '</select></label><label class="fld"><span>Review</span><textarea id="ov-text" maxlength="400" rows="3"></textarea></label><button class="btn btn-primary" data-act="h-rv-add">Add review</button><p class="fine left">Reviews you add are shown to customers as “added by the salon”.</p></section>' +
    (H.rv === null ? '<div class="skeleton" style="height:80px"></div>' : H.rv.length ? H.rv.map(r => reviewCard(r, true)).join('') : '<p class="muted pad">No reviews yet.</p>') + '</div>';
}
async function hrAct(a, arg) {
  if (a === 'h-open') { O.tab = 'more'; O.more = 'hr'; renderOwner(); window.scrollTo(0, 0); await hrLoad(); return true; }
  if (a === 'h-lv') { const p = arg.split('|'); if (p[0] === 'remove' && !window.confirm('Remove this holiday?')) return true; await hrLoad({ op: p[0], id: p[1] }); if (!H.err) { O.leaveN = H.d.leaves.filter(l => l.status === 'pending').length; hrRender(); } return true; }
  if (a === 'h-add') { await hrLoad({ op: 'add', staff: pv('h-st'), from: pv('h-from'), to: pv('h-to') }); if (!H.err) toast('Holiday blocked', 'good'); return true; }
  if (a === 'h-month') { const d = new Date(H.month + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + +arg); H.month = d.toISOString().slice(0, 7); await hrLoad(); return true; }
  if (a === 'h-days') { H.open = H.open === arg ? '' : arg; renderOwner(); return true; }
  if (a === 'h-mark') { const p = arg.split('|'); await hrLoad({ op: 'mark', staff: p[0], day: p[1], state: p[2] }); return true; }
  if (a === 'h-rv-add') { if (await ownerReviews({ op: 'add', name: pv('ov-name'), stars: pv('ov-stars'), text: pv('ov-text') })) toast('Review added', 'good'); return true; }
  if (a === 'h-rv-del') { if (window.confirm('Delete this review?')) await ownerReviews({ op: 'del', id: arg }); return true; }
  return false;
}

/* ---------- stylist link: attendance, leave request, holiday screen ---------- */
function tHrHTML() {
  const a = T.att; if (!a) return '';
  const t = nowIST(), today = a.days.find(x => x.date === t.date) || {}, open = t.min >= 630 && t.min <= 1260;
  const mark = T.closed ? '<span class="chip">Closed today</span>' : T.away ? '<span class="chip warn">On holiday today</span>' : today.state === 'present' ? '<span class="chip good">' + ic('check', 13) + ' Present today</span>' : open ? '<button class="btn btn-primary btn-sm" data-act="t-present">Mark me present</button>' : '<span class="chip warn">Attendance opens 10:30 AM – 9 PM</span>';
  return '<section class="t-money t-hr"><div class="t-time-h"><h3 class="sec-h">Attendance</h3>' + mark + '</div><div class="t-m-row"><div><small>Present</small><b>' + a.present + '</b></div><div><small>Absent</small><b>' + a.absent + '</b></div><div><small>Free leave</small><b>' + a.freeUsed + ' / ' + a.free + '</b></div><div><small>Days cut</small><b>' + a.cutDays + '</b></div>' + (a.perDay ? '<div><small>Amount cut</small><b>' + inr(a.cutAmt) + '</b></div>' : '') + '</div>' + tLeaveHTML() + '</section>';
}
function tLeaveHTML() {
  const today = nowIST().date, l = (T.leaves || []).filter(x => x.to >= addDays(today, -30)).slice(0, 6);
  return '<div class="t-leave"><h4 class="hr-sub">Ask for leave</h4>' + (T.leaveOpen ? '<div class="two"><label class="fld"><span>From</span><input type="date" id="tl-from" min="' + today + '" value="' + today + '"></label><label class="fld"><span>To</span><input type="date" id="tl-to" min="' + today + '" value="' + today + '"></label></div><label class="fld"><span>Reason</span><input id="tl-why" maxlength="120"></label><div class="two"><button class="btn btn-ghost" data-act="t-leave-open">Cancel</button><button class="btn btn-primary" data-act="t-leave">Send to owner</button></div>' : '<button class="btn btn-ghost btn-sm" data-act="t-leave-open">' + ic('cal', 14) + ' Request leave</button>') +
    l.map(x => '<div class="hr-lv"><div><small>' + esc(rangeText(x)) + (x.reason ? ' · ' + esc(x.reason) : '') + '</small></div><div class="hr-b"><span class="chip ' + (x.status === 'approved' ? 'good' : x.status === 'rejected' ? 'bad' : 'warn') + '">' + (x.status === 'pending' ? 'Waiting' : x.status === 'approved' ? 'Approved' : 'Rejected') + '</span>' + (x.status === 'pending' ? '<button class="linkb bad" data-act="t-leave-x" data-arg="' + esc(x.id) + '">Cancel</button>' : '') + '</div></div>').join('') + '</div>';
}
async function tHrClick(a, arg) {
  if (a !== 't-present' && a !== 't-leave' && a !== 't-leave-x' && a !== 't-leave-open') return false;
  if (a === 't-leave-open') { T.leaveOpen = !T.leaveOpen; renderTeam(); return true; }
  try {
    if (a === 't-present') { await api('/api/me/present', { st: T.me, body: {} }); toast('Marked present', 'good'); }
    if (a === 't-leave') { await api('/api/me/leave', { st: T.me, body: { from: pv('tl-from'), to: pv('tl-to'), reason: pv('tl-why') } }); T.leaveOpen = false; toast('Sent to the owner for approval', 'good'); }
    if (a === 't-leave-x') { await api('/api/me/leave-cancel', { st: T.me, body: { id: arg } }); }
  } catch (e) { toast(e.message, 'bad', 4500); return true; }
  T.since = 0; await tLoad('', false).catch(() => 0); renderTeam(); return true;
}
