/* =====================================================================
   SEED · generates ~2 months of believable demo data around "today"
   Uses the same assignment engine as the live app, so nobody is ever
   double-booked, breaks are respected and weekly offs are honoured.
   ===================================================================== */

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function mkCust(rng, g, i, fresh) {
  const FN = g === 'w' ? FN_W : FN_M;
  return {
    name: FN[i % FN.length] + ' ' + LN[(i * 7 + 3 + Math.floor(i / 40)) % LN.length],
    phone: String(7 + Math.floor(rng() * 3)) + String(Math.floor(rng() * 1e9)).padStart(9, '0'),
    fresh: !!fresh                                       // true until their first booking is recorded
  };
}
function wpick(rng, list) {
  let t = 0; for (const s of list) t += s.w;
  let r = rng() * t;
  for (const s of list) { r -= s.w; if (r <= 0) return s; }
  return list[list.length - 1];
}
function pickServices(rng, g) {
  const pool = SERVICES.filter(s => s.g === g || s.g === 'u');
  const r = rng();
  const n = g === 'm' ? (r < 0.62 ? 1 : r < 0.9 ? 2 : 3) : (r < 0.42 ? 1 : r < 0.78 ? 2 : r < 0.94 ? 3 : 4);
  const picks = [], cats = {};
  let guard = 0, dur = 0;
  while (picks.length < n && guard++ < 40) {
    const s = wpick(rng, pool);
    if (picks.includes(s.id)) continue;
    const used = cats[s.cat] || 0;
    if (s.cat === 'wax' ? used >= 2 : used >= 1) continue;
    if (dur + s.dur > 260) continue;
    picks.push(s.id); cats[s.cat] = used + 1; dur += s.dur;
  }
  return picks;
}
const HOUR_W = [0.9, 1.0, 1.0, 0.9, 0.95, 1.1, 1.4, 1.7, 1.7, 1.1];      // start-hour popularity, 10am … 7pm
function pickStart(rng, total, bias) {
  const latest = SALON.close - total, opts = [];
  for (let t = SALON.open; t <= latest; t += 15) opts.push({ t, w: (HOUR_W[Math.floor(t / 60) - 10] || 1) * (bias ? bias(Math.floor(t / 60)) : 1) });
  if (!opts.length) return null;
  let tw = 0; for (const o of opts) tw += o.w;
  let r = rng() * tw;
  for (const o of opts) { r -= o.w; if (r <= 0) return o.t; }
  return opts[opts.length - 1].t;
}
function maybeBev(rng, source) {
  if (rng() > (source === 'app' ? 0.5 : 0.2)) return null;
  const hot = rng() < 0.6;
  const pool = BEVERAGES.filter(b => b.kind === (hot ? 'hot' : 'cold'));
  const weighted = pool.concat(pool.filter(b => b.id === 'chai' || b.id === 'cappu'));
  const b = weighted[Math.floor(rng() * weighted.length)];
  const o = { id: b.id, name: b.name, price: b.price, qty: rng() < 0.12 ? 2 : 1 };
  if (b.sugar) o.sugar = ['none', 'less', 'regular'][Math.floor(rng() * 3)];
  if (b.variants) o.variant = b.variants[Math.floor(rng() * b.variants.length)];
  return o;
}
function pickMethod(rng) { const r = rng(); return r < 0.58 ? 'upi' : r < 0.8 ? 'card' : 'cash'; }

function seedState(today) {
  const rng = mulberry32(90210);
  S = { v: VERSION, today, clock: DEFAULT_CLOCK, bookings: [], seq: 1001, targets: {}, staffTargets: {} };
  S.cfg = defaultCfg(); S.inv = defaultInv(); S.customers = {}; S.invSeq = {}; applyCfg();
  IDX.clear(); PH.clear(); BID.clear(); AGG = null;

  const known = { w: [], m: [] };                           // clients the salon already knows
  const counter = { w: 0, m: 0 };
  for (let i = 0; i < 70; i++) { known.w.push(mkCust(rng, 'w', counter.w++, false)); known.m.push(mkCust(rng, 'm', counter.m++, false)); }
  const BASE = [32, 20, 21, 22, 24, 29, 38];                // Sun … Sat appointments on a normal day
  const ADV = [0, 0.55, 0.42, 0.32, 0.24, 0.2, 0.16, 0.12];    // share already booked, by days ahead
  const pickCust = g => {
    if (rng() < 0.22) { const c = mkCust(rng, g, counter[g]++, true); known[g].push(c); return c; }   // a brand-new client
    return known[g][Math.floor(Math.pow(rng(), 1.5) * known[g].length)];
  };

  function add(date, items, cust, source, fixed) {
    const rel = diffDays(date, today);
    const bev = maybeBev(rng, source);
    const start = items[0].start;
    const created = parseDate(date).getTime() + start * 60000 - Math.floor(rng() * 3 * 864e5);
    const b = makeBookingRecord({ date, items, name: cust.name, phone: cust.phone, bev, source, createdAt: created });
    b.customer.isNew = cust.fresh; cust.fresh = false;
    const past = rel < 0 || (rel === 0 && b.end <= S.clock);
    const rr = rng();
    if (!fixed) { if (rr < 0.05) b.status = 'cancelled'; else if (past && rr < 0.08) b.status = 'noshow'; }
    if (b.status === 'booked' && past && (rel < 0 || rng() < 0.85)) b.pay = { status: 'paid', method: pickMethod(rng), at: created };
    if (b.status === 'booked') {
      if (rel < 0 || b.start <= S.clock) b.arrived = true; else b.willShow = rng() < 0.93;      // ~7% of future bookings will not turn up
      if (rel < 0 || b.end <= S.clock) b.consumed = true;                                           // stock already used for finished visits
    }
    S.bookings.push(b); addIdx(b);
    return b;
  }

  /* anchor appointments on "today" so the demo clock always lands on a busy afternoon with a few full slots */
  function anchors(date) {
    const mk = (start, ids, pref, g) => {
      const r = assign(date, start, ids, { prefer: pref });
      if (r.ok) add(date, r.items, pickCust(g), 'app', true);
    };
    mk(14 * 60,       ['w_bridal'],               { w_bridal: 'pooja' }, 'w');
    mk(14 * 60 + 15,  ['w_party'],                { w_party: 'riya' },   'w');
    mk(14 * 60 + 30,  ['u_pedi_spa', 'w_gel'],    { u_pedi_spa: 'sana' }, 'w');
    mk(15 * 60 + 30,  ['u_mani_spa'],             { u_mani_spa: 'divya' }, 'w');
    mk(15 * 60,       ['m_combo'],                { m_combo: 'karan' },  'm');
    mk(15 * 60,       ['m_combo'],                { m_combo: 'imran' },  'm');
    mk(16 * 60,       ['w_hydra'],                { w_hydra: 'neha' },   'w');
  }

  for (let date = addDays(today, -62); date <= addDays(today, 7); date = addDays(date, 1)) {
    const rel = diffDays(date, today), dw = dowOf(date);
    const grow = rel <= 0 ? 0.9 + 0.12 * (rel + 62) / 62 : 1.02;
    let n = Math.round(BASE[dw] * grow * (0.88 + rng() * 0.24));
    if (rel > 0) n = Math.round(n * (ADV[rel] || 0.15));
    if (rel === 0) n = Math.round(n * 0.95);
    if (rel === 0) anchors(date);
    for (let i = 0; i < n; i++) {
      const g = rng() < 0.6 ? 'w' : 'm';
      const ids = pickServices(rng, g);
      if (!ids.length) continue;
      const total = totalDur(ids), cust = pickCust(g);
      for (let tries = 0; tries < 14; tries++) {
        const start = pickStart(rng, total, rel === 0 ? (h => h >= 14 ? 0.3 : 1.5) : null);
        if (start == null) break;
        const r = assignFlexible(date, start, ids, { rng });
        if (r.ok) {
          const future = rel > 0 || (rel === 0 && r.items[0].start > S.clock);
          add(date, r.items, cust, future || rng() < 0.55 ? 'app' : 'walk-in', false);
          break;
        }
      }
    }
  }
  seedMoney(rng);
  seedTargets();
  bump();
}

function seedTargets() {
  const ym = ymOf(S.today), D = daysInMonth(ym), A = agg();
  let rev = 0, appts = 0, newN = 0;
  for (let i = 1; i <= 28; i++) { const o = A.get(addDays(S.today, -i)); rev += o.rev; appts += o.appts; }
  for (const b of S.bookings) if (b.date < S.today && b.date >= addDays(S.today, -28) && statusOf(b) === 'completed' && b.customer.isNew) newN++;
  const ticket = rev / Math.max(1, appts);
  const tRev = roundTo(rev / 28 * D * 1.12, 25000);
  const tTicket = roundTo(ticket * 1.05, 50);
  S.targets = { revenue: tRev, ticket: tTicket, appts: roundTo(tRev / tTicket, 10), util: 55, repeat: 60, newc: roundTo(newN / 28 * D * 1.1, 5), bev: 40, noshow: 3 };
  const st = staffStatsBetween(addDays(S.today, -28), addDays(S.today, -1));
  STAFF.forEach(s => {
    const f = STAFF_TARGET_FACTOR[s.id] || 1;
    S.staffTargets[s.id] = { rev: Math.max(5000, roundTo(st[s.id].rev / 28 * D * f, 2500)), svc: Math.max(10, Math.round(st[s.id].svc / 28 * D * f)) };
  });
}

/* ---------- demo tool: drop a random app booking in (for live "wow" moments) ---------- */
function simulateBooking() {
  const rng = Math.random;
  for (let attempt = 0; attempt < 40; attempt++) {
    const g = rng() < 0.62 ? 'w' : 'm';
    const ids = pickServices(rng, g);
    if (!ids.length) continue;
    const date = rng() < 0.65 ? S.today : addDays(S.today, 1 + Math.floor(rng() * 3));
    const open = slotsFor(date, ids, {}).filter(s => s.open);
    if (!open.length) continue;
    const slot = open[Math.floor(rng() * Math.min(8, open.length))];
    const FN = g === 'w' ? FN_W : FN_M;
    const name = FN[Math.floor(rng() * FN.length)] + ' ' + LN[Math.floor(rng() * LN.length)];
    const phone = String(7 + Math.floor(rng() * 3)) + String(Math.floor(rng() * 1e9)).padStart(9, '0');
    const r = createBooking({ date, start: slot.t, ids, prefer: {}, name, phone, bev: maybeBev(rng, 'app'), source: 'app' });
    if (r.ok) return r.b;
  }
  return null;
}
