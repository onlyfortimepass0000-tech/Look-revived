/* =====================================================================
   SAMPLE VIEW · fake, clearly-labelled data used only to *show* the owner
   dashboard fully populated (for pitching / screenshots). It lives in
   memory, is never sent to the server and disappears on refresh.
   ===================================================================== */
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SAMPLE_NAMES = ['Aarohi Shah', 'Priya Nair', 'Kavya Mehta', 'Rhea Kapoor', 'Ishita Jain', 'Meera Desai', 'Ananya Rao', 'Sneha Patil', 'Tanvi Joshi', 'Diya Bhatt', 'Rohan Gupta', 'Kunal Shetty', 'Arjun Malhotra', 'Vikram Sethi', 'Aditya Rane', 'Neha Kulkarni', 'Pooja Iyer', 'Simran Kaur', 'Zoya Khan', 'Nisha Verma'];

function startSample() {
  const cfg = JSON.parse(JSON.stringify({ salon: DEFAULTS.salon, staff: DEFAULTS.staff, services: DEFAULTS.services, cats: DEFAULTS.cats }));
  cfg.salon.target = 300000;
  const rnd = mulberry(20260117), t = nowIST(), map = new Map(), svcs = cfg.services;
  const pickSvc = g => { for (;;) { const s = svcs[Math.floor(rnd() * svcs.length)]; if (s.on && (g === 'm' ? s.g !== 'w' : s.g !== 'm') && s.mins <= 120) return s; } };
  /* a fixed book of ~150 regulars so the Customers tab shows realistic repeat visits */
  const POOL = Array.from({ length: 150 }, (_, i) => ({ name: SAMPLE_NAMES[Math.floor(rnd() * SAMPLE_NAMES.length)] + (i >= SAMPLE_NAMES.length ? ' ' + String.fromCharCode(65 + i % 26) + '.' : ''), phone: '98' + String(10000000 + Math.floor(rnd() * 89999999)), w: Math.pow(rnd(), 2.2) }));
  const POOLW = POOL.reduce((a, c) => a + c.w, 0), pickCust = () => { let r = rnd() * POOLW; for (const c of POOL) { r -= c.w; if (r <= 0) return c; } return POOL[0]; };
  let n = 1000;
  for (let off = -44; off <= 5; off++) {
    const date = addDays(t.date, off), wd = dow(date), count = Math.round((wd === 0 || wd === 6 ? 12 : 8) + rnd() * 4 + (off > 0 ? -1 : 0));
    const used = {};
    for (let i = 0; i < count; i++) {
      const g = rnd() < 0.62 ? 'w' : 'm', parts = [pickSvc(g)]; if (rnd() < 0.55) { const x = pickSvc(g); if (x.id !== parts[0].id) parts.push(x); }
      const mins = parts.reduce((a, s) => a + s.mins, 0), total = parts.reduce((a, s) => a + s.price, 0);
      const start = cfg.salon.open + 30 * Math.floor(rnd() * ((cfg.salon.close - cfg.salon.open - mins) / 30));
      const staff = cfg.staff[Math.floor(rnd() * cfg.staff.length)].id, key = date + staff + start; if (used[key]) continue; used[key] = 1;
      let status, collected = 0, method = null;
      const past = off < 0 || (off === 0 && start + mins < t.min);
      if (past) { const r = rnd(); status = r < 0.88 ? 'done' : r < 0.94 ? 'cancelled' : 'noshow'; if (status === 'done') { collected = total; method = ['cash', 'upi', 'upi', 'card'][Math.floor(rnd() * 4)]; } }
      else status = 'confirmed';
      const id = 'LR-SMP' + (n++);
      const cu = pickCust(); map.set(id, { id, name: cu.name, phone: cu.phone, items: parts.map(s => ({ id: s.id, name: s.name, mins: s.mins, price: s.price })),
        staff: status === 'cancelled' ? null : staff, pref: null, date, start, dur: mins, total, status, note: '', drinks: rnd() < 0.3 ? ['Tea'] : [], collected, disp: status === 'done' ? bookingDisp(cfg, parts) : 0, method, created: Date.now() - (5 - off) * 86400000, updated: Date.now() });
    }
  }
  /* two fresh inquiries so the "new request" flow can be shown */
  [[t.min + 90, 'Aarohi Shah', ['Hair Cut (Women)', 'Hair Spa – Upto Shoulder – Loreal'], 'Coffee'], [Math.min(cfg.salon.close - 150, t.min + 180), 'Rohan Gupta', ['Hair Cut (Men)', 'Beard Trim / Shave – Normal'], '']].forEach((q, i) => {
    const parts = q[2].map(nm => svcs.find(s => s.name === nm)).filter(Boolean), mins = parts.reduce((a, s) => a + s.mins, 0), start = Math.max(cfg.salon.open, Math.ceil(q[0] / 30) * 30);
    const id = 'LR-SMPN' + i;
    map.set(id, { id, name: q[1], phone: '9820012345', items: parts.map(s => ({ id: s.id, name: s.name, mins: s.mins, price: s.price })), staff: null, pref: i ? 'karan' : 'riya', date: start + mins <= cfg.salon.close ? t.date : addDays(t.date, 1), start: start + mins <= cfg.salon.close ? start : cfg.salon.open + 60, dur: mins, total: parts.reduce((a, s) => a + s.price, 0), status: 'new', note: i ? '' : 'First visit', drinks: q[3] ? [q[3]] : [], collected: 0, method: null, created: Date.now() - (i + 1) * 4 * 60000, updated: Date.now() });
  });
  O.sample = true; O.sdata = { cfg, map }; O.calDate = t.date; O.draft = null; O.modal = null;
  oUpdatePending(); renderOwner(); window.scrollTo(0, 0);
}
