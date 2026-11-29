/* =====================================================================
   ENGINE · dates, formatting, state, availability, assignment, stats
   ===================================================================== */

/* ---------- tiny helpers ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const roundTo = (n, step) => Math.round(n / step) * step;

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---------- dates ('YYYY-MM-DD' strings, local time) ---------- */
function dateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseDate(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); }
function dowOf(s) { return parseDate(s).getDay(); }
function diffDays(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 864e5); }
function ymOf(s) { return s.slice(0, 7); }
function daysInMonth(ym) { const p = ym.split('-').map(Number); return new Date(p[0], p[1], 0).getDate(); }
function addMonths(ym, n) { const p = ym.split('-').map(Number); const d = new Date(p[0], p[1] - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
function monthName(ym) { return MONL[+ym.slice(5, 7) - 1]; }
function monthLabel(ym) { return monthName(ym) + ' ' + ym.slice(0, 4); }

/* ---------- formatting ---------- */
function fmtTime(m) { let h = Math.floor(m / 60); const mm = m % 60; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad(mm) + ' ' + ap; }
function fmtTimeShort(m) { let h = Math.floor(m / 60); const mm = m % 60; const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (mm ? ':' + pad(mm) : '') + ap; }
function fmtRange(s, e) { return fmtTime(s) + ' – ' + fmtTime(e); }
function fmtDur(min) { const h = Math.floor(min / 60), m = min % 60; return h ? (m ? h + ' h ' + m + ' min' : h + ' h') : m + ' min'; }
function dayShort(s) { const d = parseDate(s); return DOW[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()]; }
function dayLong(s) { const d = parseDate(s); return DOWL[d.getDay()] + ', ' + d.getDate() + ' ' + MONL[d.getMonth()]; }
function relDay(s) { if (S && s === S.today) return 'Today'; if (S && s === addDays(S.today, 1)) return 'Tomorrow'; return dayShort(s); }
function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
function inrShort(n) {
  const a = Math.abs(n), sg = n < 0 ? '-' : '';
  const f = (v, u) => sg + '₹' + (v >= 100 ? Math.round(v) : (Math.round(v * 10) / 10)) + u;
  if (a >= 1e7) return sg + '₹' + (Math.round(a / 1e7 * 100) / 100) + ' Cr';
  if (a >= 1e5) return f(a / 1e5, ' L');
  if (a >= 1e3) return f(a / 1e3, 'K');
  return sg + '₹' + Math.round(a);
}
function pctStr(n, d) { return (Math.round(n * Math.pow(10, d || 0)) / Math.pow(10, d || 0)) + '%'; }
function initials(name) { return name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

/* ---------- persistence (falls back to memory if storage is blocked) ---------- */
const LSKEY = 'lookrevived.demo.v' + VERSION;
const memStore = {};
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return memStore[k] === undefined ? null : memStore[k]; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } }

/* ---------- state ---------- */
let S = null;                       // persisted demo state
const IDX = new Map();              // date -> Map(staffId -> [[start, end, bookingId]])
const PH = new Set();               // every phone number we have seen (to detect new clients)
const BID = new Map();              // bookingId -> booking
let AGG = null;                     // memoised per-day aggregates

function save() { lsSet(LSKEY, JSON.stringify(S)); }
function bump() { AGG = null; }
function dayMap(date) { let m = IDX.get(date); if (!m) { m = new Map(); IDX.set(date, m); } return m; }
function addIdx(b) {
  BID.set(b.id, b);
  PH.add(b.customer.phone);
  if (b.status === 'cancelled') return;
  const m = dayMap(b.date);
  for (const it of b.items) {
    let a = m.get(it.staff);
    if (!a) { a = []; m.set(it.staff, a); }
    a.push([it.start, it.end, b.id]);
  }
}
function rebuildIdx() { IDX.clear(); PH.clear(); BID.clear(); for (const b of S.bookings) addIdx(b); bump(); }

function loadState() {
  const today = dateStr(new Date());
  let st = null;
  const raw = lsGet(LSKEY);
  if (raw) { try { st = JSON.parse(raw); } catch (e) { st = null; } }
  if (st && st.v === VERSION && st.today === today) { S = st; rebuildIdx(); }
  else { seedState(today); save(); }
}
function resetDemo() { seedState(dateStr(new Date())); save(); }

/* ---------- availability ---------- */
function staffWorks(st, date) { return dowOf(date) !== st.off; }
function isFree(st, date, s, e, ignoreBid) {
  if (!staffWorks(st, date)) return false;
  if (s < st.shift[0] || e > st.shift[1]) return false;
  if (s < st.brk[1] && e > st.brk[0]) return false;
  const a = dayMap(date).get(st.id);
  if (a) for (const iv of a) { if (iv[2] !== ignoreBid && s < iv[1] && e > iv[0]) return false; }
  return true;
}
function loadMin(date, id) { const a = dayMap(date).get(id); let t = 0; if (a) for (const iv of a) t += iv[1] - iv[0]; return t; }
function candidates(date, svcId, s, e, ignoreBid) {
  const sk = SVC[svcId].skill;
  return STAFF.filter(st => st.skills.includes(sk) && isFree(st, date, s, e, ignoreBid));
}
function totalDur(ids) { return ids.reduce((a, id) => a + SVC[id].dur, 0); }

/* Assign a stylist to every service, back-to-back from `start`.
   opts.prefer: { serviceId: staffId } · opts.rng: random fn (demo seeding only) */
function assign(date, start, ids, opts) {
  opts = opts || {};
  const prefer = opts.prefer || {};
  let cur = start, prev = null;
  const items = [];
  for (let i = 0; i < ids.length; i++) {
    const sv = SVC[ids[i]];
    const s = cur, e = cur + sv.dur;
    const cands = candidates(date, sv.id, s, e, opts.ignoreBid);
    if (!cands.length) return { ok: false, at: i };
    let pick = null;
    if (prefer[sv.id]) pick = cands.find(c => c.id === prefer[sv.id]) || null;
    if (!pick && prev) pick = cands.find(c => c.id === prev) || null;        // keep the same pro for back-to-back services
    if (!pick) {
      cands.sort((a, b) => loadMin(date, a.id) - loadMin(date, b.id) || a.rank - b.rank);
      pick = cands[0];
      if (opts.rng) { const pool = cands.slice(0, Math.min(3, cands.length)); pick = pool[Math.floor(opts.rng() * pool.length)]; }
    }
    items.push({ svc: sv.id, staff: pick.id, start: s, end: e, price: sv.price });
    prev = pick.id; cur = e;
  }
  return { ok: true, items, end: cur };
}
function permutations(arr) {
  if (arr.length <= 1) return [arr];
  const out = [];
  arr.forEach((x, i) => { permutations(arr.slice(0, i).concat(arr.slice(i + 1))).forEach(p => out.push([x].concat(p))); });
  return out;
}
/* Same as assign, but if the order the customer picked doesn't fit, try other orders. */
function assignFlexible(date, start, ids, opts) {
  let r = assign(date, start, ids, opts);
  if (r.ok || ids.length < 2 || ids.length > 4) return r;
  const perms = permutations(ids);
  for (let i = 1; i < perms.length; i++) { r = assign(date, start, perms[i], opts); if (r.ok) { r.reordered = true; return r; } }
  return { ok: false };
}
function minSpots(date, items) {
  let m = 99;
  for (const it of items) m = Math.min(m, candidates(date, it.svc, it.start, it.end).length);
  return m;
}
function nextOpen(date, from, ids, prefer, total) {
  for (let t = from + 5; t + total <= SALON.close; t += 5) {
    if (date === S.today && t < S.clock) continue;
    if (assignFlexible(date, t, ids, { prefer }).ok) return t;
  }
  return null;
}
/* When does the earliest-finishing occupied stylist (qualified for any chosen service) become free? Breaks count as busy. */
function busyUntil(date, t, ids) {
  const skills = new Set(ids.map(id => SVC[id].skill));
  let best = null;
  for (const st of STAFF) {
    if (!staffWorks(st, date) || !st.skills.some(k => skills.has(k))) continue;
    const ivs = (dayMap(date).get(st.id) || []).map(iv => [iv[0], iv[1]]).concat([[st.brk[0], st.brk[1]]]).sort((a, b) => a[0] - b[0]);
    const cur = ivs.find(iv => iv[0] <= t && t < iv[1]);
    if (!cur) continue;
    let until = cur[1], ch = true;
    while (ch) { ch = false; for (const iv of ivs) { if (iv[0] <= until && iv[1] > until) { until = iv[1]; ch = true; } } }
    if (until > t && (best == null || until < best)) best = until;
  }
  return best;
}
/* First open start time over the coming days */
function nextAvailable(ids, prefer, fromDate) {
  for (let i = 0; i < 8; i++) {
    const d = addDays(fromDate || S.today, i);
    const sl = slotsFor(d, ids, prefer).find(x => x.open);
    if (sl) return { date: d, t: sl.t };
  }
  return null;
}
/* Every start time on the grid for a date: open (with the team that would serve you) or full (with an estimate for when it frees up). */
function slotsFor(date, ids, prefer) {
  const total = totalDur(ids), out = [], isToday = date === S.today;
  for (let t = SALON.open; t + total <= SALON.close; t += SALON.step) {
    if (isToday && t < S.clock) continue;
    const r = assignFlexible(date, t, ids, { prefer });
    if (r.ok) out.push({ t, open: true, items: r.items, end: r.end, spots: minSpots(date, r.items) });
    else out.push({ t, open: false, next: nextOpen(date, t, ids, prefer, total), until: busyUntil(date, t, ids) });
  }
  return out;
}

/* ---------- live floor (who is doing what at the demo clock) ---------- */
function floorNow() {
  const date = S.today, now = S.clock;
  return STAFF.map(st => {
    if (!staffWorks(st, date)) return { st, state: 'off' };
    if (now < st.shift[0]) return { st, state: 'soon', at: st.shift[0] };
    if (now >= st.shift[1]) return { st, state: 'done' };
    if (now >= st.brk[0] && now < st.brk[1]) return { st, state: 'break', until: st.brk[1] };
    const ivs = (dayMap(date).get(st.id) || []).slice().sort((a, b) => a[0] - b[0]);
    const cur = ivs.find(iv => iv[0] <= now && now < iv[1]);
    if (cur) {
      let until = cur[1], changed = true;
      while (changed) { changed = false; for (const iv of ivs) { if (iv[0] <= until && iv[1] > until) { until = iv[1]; changed = true; } } }
      return { st, state: 'busy', until, bid: cur[2] };
    }
    let nextAt = st.shift[1];
    for (const iv of ivs) if (iv[0] > now) { nextAt = Math.min(nextAt, iv[0]); break; }
    if (st.brk[0] > now) nextAt = Math.min(nextAt, st.brk[0]);
    return { st, state: 'free', nextAt };
  });
}
function dayLoad(date) {      // 0..1 booked share of chair time that day
  let booked = 0, cap = 0;
  for (const st of STAFF) {
    if (!staffWorks(st, date)) continue;
    cap += (st.shift[1] - st.shift[0]) - (st.brk[1] - st.brk[0]);
    booked += loadMin(date, st.id);
  }
  return cap ? booked / cap : 0;
}

/* ---------- bookings ---------- */
function statusOf(b) {
  if (b.status === 'cancelled') return 'cancelled';
  if (b.status === 'noshow') return 'noshow';
  if (b.date < S.today) return 'completed';
  if (b.date > S.today) return 'upcoming';
  if (S.clock >= b.end) return 'completed';
  if (S.clock >= b.start) return 'inservice';
  return 'upcoming';
}
function bevTotal(bev) { return bev ? bev.price * bev.qty : 0; }

function makeBookingRecord(o) {
  const items = o.items;
  const svcTotal = items.reduce((a, i) => a + i.price, 0);
  return {
    id: 'LR-' + (S.seq++), date: o.date, start: items[0].start, end: items[items.length - 1].end,
    customer: { name: o.name, phone: o.phone, isNew: !PH.has(o.phone) },
    items, bev: o.bev || null, svcTotal, total: svcTotal + bevTotal(o.bev),
    status: 'booked', pay: { status: 'pending', method: null, at: null },
    createdAt: o.createdAt || Date.now(), source: o.source || 'app', notes: o.notes || ''
  };
}
function createBooking(o) {
  const r = assignFlexible(o.date, o.start, o.ids, { prefer: o.prefer });
  if (!r.ok) return { ok: false, error: 'slot' };
  const b = makeBookingRecord({ date: o.date, items: r.items, name: o.name, phone: o.phone, bev: o.bev, source: o.source, notes: o.notes });
  S.bookings.push(b); addIdx(b); bump(); save();
  return { ok: true, b };
}
function cancelBooking(id) { const b = BID.get(id); if (!b) return; b.status = 'cancelled'; rebuildIdx(); save(); }
function markNoShow(id) { const b = BID.get(id); if (!b) return; b.status = 'noshow'; bump(); save(); }
function collectPayment(id, method) { const b = BID.get(id); if (!b) return; b.pay = { status: 'paid', method, at: Date.now() }; bump(); save(); }
function collectAllPending() {
  const ms = ['upi', 'upi', 'card', 'cash']; let n = 0;
  for (const b of S.bookings) if (statusOf(b) === 'completed' && b.pay.status !== 'paid') { b.pay = { status: 'paid', method: ms[n % ms.length], at: Date.now() }; n++; }
  bump(); save(); return n;
}
function setClock(min) { S.clock = clamp(min, SALON.open, SALON.close); bump(); save(); }
function bookingsOn(date) { return S.bookings.filter(b => b.date === date).sort((a, b) => a.start - b.start); }

/* ---------- aggregates ---------- */
function agg() {
  if (AGG) return AGG;
  const days = new Map();
  const get = d => { let o = days.get(d); if (!o) { o = { rev: 0, coll: 0, pend: 0, appts: 0, pipe: 0, pipeN: 0, noshow: 0, cancel: 0 }; days.set(d, o); } return o; };
  for (const b of S.bookings) {
    const o = get(b.date), st = statusOf(b);
    if (st === 'completed') { o.rev += b.total; o.appts++; if (b.pay.status === 'paid') o.coll += b.total; else o.pend += b.total; }
    else if (st === 'upcoming' || st === 'inservice') { o.pipe += b.total; o.pipeN++; }
    else if (st === 'noshow') o.noshow++;
    else if (st === 'cancelled') o.cancel++;
  }
  AGG = { days, get: d => days.get(d) || { rev: 0, coll: 0, pend: 0, appts: 0, pipe: 0, pipeN: 0, noshow: 0, cancel: 0 } };
  return AGG;
}

function availMinutes(ym) {
  let tot = 0; const D = daysInMonth(ym);
  for (let d = 1; d <= D; d++) {
    const date = ym + '-' + pad(d);
    if (date > S.today) break;
    const upto = date < S.today ? SALON.close : S.clock;
    for (const st of STAFF) {
      if (!staffWorks(st, date)) continue;
      const a = st.shift[0], b = Math.min(st.shift[1], upto);
      if (b <= a) continue;
      const brk = Math.max(0, Math.min(b, st.brk[1]) - Math.max(a, st.brk[0]));
      tot += (b - a) - brk;
    }
  }
  return tot;
}

function monthStats(ym) {
  const m = { ym, rev: 0, coll: 0, pend: 0, svcRev: 0, bevRev: 0, bevN: 0, appts: 0, newN: 0, retN: 0, noshow: 0, cancel: 0, bookedMin: 0, pipe: 0, pipeN: 0, cat: {}, svcCount: {}, svcRevBy: {} };
  for (const b of S.bookings) {
    if (b.date.slice(0, 7) !== ym) continue;
    const st = statusOf(b);
    if (st === 'completed') {
      m.appts++; m.rev += b.total; m.svcRev += b.svcTotal;
      if (b.pay.status === 'paid') m.coll += b.total; else m.pend += b.total;
      if (b.bev) { m.bevN += b.bev.qty; m.bevRev += bevTotal(b.bev); }
      if (b.customer.isNew) m.newN++; else m.retN++;
      for (const it of b.items) {
        m.bookedMin += it.end - it.start;
        const c = SVC[it.svc].cat; m.cat[c] = (m.cat[c] || 0) + it.price;
        m.svcCount[it.svc] = (m.svcCount[it.svc] || 0) + 1; m.svcRevBy[it.svc] = (m.svcRevBy[it.svc] || 0) + it.price;
      }
    } else if (st === 'upcoming' || st === 'inservice') { m.pipe += b.total; m.pipeN++; }
    else if (st === 'noshow') m.noshow++;
    else if (st === 'cancelled') m.cancel++;
  }
  m.bevOrders = 0;
  for (const b of S.bookings) if (b.date.slice(0, 7) === ym && b.bev && statusOf(b) === 'completed') m.bevOrders++;
  m.avgTicket = m.appts ? m.rev / m.appts : 0;
  m.bevAttach = m.appts ? m.bevOrders / m.appts * 100 : 0;
  m.repeatPct = m.appts ? m.retN / m.appts * 100 : 0;
  m.noshowPct = (m.appts + m.noshow) ? m.noshow / (m.appts + m.noshow) * 100 : 0;
  m.avail = availMinutes(ym);
  m.util = m.avail ? m.bookedMin / m.avail * 100 : 0;
  return m;
}

function staffStatsBetween(a, b) {
  const out = {};
  STAFF.forEach(s => { out[s.id] = { id: s.id, rev: 0, svc: 0, clients: 0, min: 0, log: [], bySvc: {} }; });
  for (const bk of S.bookings) {
    if (bk.date < a || bk.date > b || statusOf(bk) !== 'completed') continue;
    const seen = new Set();
    for (const it of bk.items) {
      const o = out[it.staff];
      o.rev += it.price; o.svc++; o.min += it.end - it.start;
      o.bySvc[it.svc] = (o.bySvc[it.svc] || 0) + 1;
      if (!seen.has(it.staff)) { o.clients++; seen.add(it.staff); }
      o.log.push({ date: bk.date, start: it.start, end: it.end, svc: it.svc, price: it.price, cust: bk.customer.name, bid: bk.id, paid: bk.pay.status === 'paid' });
    }
  }
  return out;
}
function staffStats(ym) { return staffStatsBetween(ym + '-01', ym + '-31'); }

/* ---------- projection ---------- */
function dowAverages() {
  const A = agg(), sum = [0, 0, 0, 0, 0, 0, 0], sa = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 1; i <= 28; i++) { const d = addDays(S.today, -i), w = dowOf(d); sum[w] += A.get(d).rev; sa[w] += A.get(d).appts; cnt[w]++; }
  return { rev: sum.map((v, i) => cnt[i] ? v / cnt[i] : 0), appts: sa.map((v, i) => cnt[i] ? v / cnt[i] : 0) };
}
function projection() {
  const ym = ymOf(S.today), D = daysInMonth(ym), dayNum = +S.today.slice(8);
  const A = agg(), ms = monthStats(ym), dwa = dowAverages(), dw = dwa.rev;
  const target = S.targets.revenue;
  const todayFrac = clamp((S.clock - SALON.open) / (SALON.close - SALON.open), 0, 1);
  const pipeToday = A.get(S.today).pipe;
  const days = [];
  let cum = 0, pipeFuture = 0, projRest = 0, apptsRest = 0;
  const exp = {};
  for (let d = dayNum + 1; d <= D; d++) {
    const date = ym + '-' + pad(d);
    const pipe = A.get(date).pipe;
    pipeFuture += pipe;
    exp[d] = Math.max(pipe, dw[dowOf(date)]);
    projRest += exp[d];
    apptsRest += Math.max(A.get(date).pipeN, dwa.appts[dowOf(date)]);
  }
  const projected = ms.rev + pipeToday + projRest;
  const projAppts = ms.appts + A.get(S.today).pipeN + apptsRest;
  let projCum = null;
  for (let d = 1; d <= D; d++) {
    const date = ym + '-' + pad(d);
    const row = { d, date, dayRev: A.get(date).rev, dayPipe: A.get(date).pipe, dayAppts: A.get(date).appts, dayPipeN: A.get(date).pipeN, target: target * d / D, actual: null, proj: null };
    if (d <= dayNum) { cum += row.dayRev; row.actual = cum; }
    if (d === dayNum) { projCum = cum; row.proj = cum; }
    else if (d > dayNum) { projCum += (d === dayNum + 1 ? pipeToday : 0) + exp[d]; row.proj = projCum; }
    days.push(row);
  }
  const avg14 = (() => { let s = 0; for (let i = 1; i <= 14; i++) s += A.get(addDays(S.today, -i)).rev; return s / 14; })();
  const remDays = (D - dayNum) + (1 - todayFrac);
  const gap = Math.max(0, target - ms.rev);
  const need = remDays > 0 ? gap / remDays : gap;
  const elapsed = (dayNum - 1 + todayFrac) / D;
  const pace = target * elapsed;
  const projPct = target ? projected / target * 100 : 0;
  let status = 'on', label = 'On track';
  if (projPct >= 100) { status = 'ahead'; label = 'On track to beat target'; }
  else if (projPct >= 94) { status = 'on'; label = 'On track'; }
  else if (projPct >= 85) { status = 'warn'; label = 'Slightly behind'; }
  else { status = 'bad'; label = 'Behind target'; }
  return { ym, D, dayNum, ms, target, rev: ms.rev, pace, elapsed, projected, projPct, gap, need, remDays, avg14, pipeToday, pipeFuture, days, status, label, dowAvg: dw, projRest, projAppts };
}
/* what-if: extra appointments per remaining day and an average-ticket uplift */
function whatIf(p, extraPerDay, ticketPct) {
  const remaining = p.projected - p.rev;                        // expected revenue still to come
  const tk = p.ms.avgTicket || 1;
  const upl = 1 + ticketPct / 100;
  const extraRev = extraPerDay * Math.max(0, p.D - p.dayNum) * tk * upl;
  return p.rev + remaining * upl + extraRev;
}
