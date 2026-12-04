/* =====================================================================
   LOOK REVIVED · backend (Cloudflare Worker + D1)
   Serves the app (HTML) and a small JSON API. No payment code: the salon
   collects payment in person, the app only records what was collected.
   `DEFAULTS`, `CATS` and the page HTML are injected by build.mjs.
   ===================================================================== */
const HTML = '@@HTML@@';
const IST_MIN = 330;                       // salon runs on Indian Standard Time
const OPEN_STATES = ['new', 'confirmed'];  // states that hold a chair
const BUSY_STATES = ['new', 'confirmed', 'done'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const fail = (error, status = 400, extra) => json(Object.assign({ error }, extra || {}), status);

function istNow() {
  const d = new Date(Date.now() + IST_MIN * 60000);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), ms: Date.now() };
}
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const cleanPhone = p => String(p || '').replace(/\D/g, '').slice(-10);
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const newId = () => { const a = new Uint8Array(6); crypto.getRandomValues(a); return 'LR-' + Array.from(a, x => ALPHABET[x % ALPHABET.length]).join(''); };

let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, name TEXT, phone TEXT, items TEXT, staff TEXT, pref TEXT, date TEXT, start INTEGER, dur INTEGER, total INTEGER, status TEXT, note TEXT, drinks TEXT, collected INTEGER DEFAULT 0, method TEXT, created INTEGER, updated INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS b_date ON bookings(date)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS b_upd ON bookings(updated)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)')
  ]);
  ready = true;
}

async function getConfig(env) {
  const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind('config').first();
  let saved = {}; try { saved = row ? JSON.parse(row.v) : {}; } catch (e) { saved = {}; }
  const cfg = {
    salon: Object.assign({}, DEFAULTS.salon, saved.salon || {}),
    staff: Array.isArray(saved.staff) && saved.staff.length ? saved.staff : DEFAULTS.staff,
    services: Array.isArray(saved.services) && saved.services.length ? saved.services : DEFAULTS.services
  };
  cfg.v = saved.v || 0;
  return cfg;
}
const publicConfig = cfg => ({
  salon: { name: cfg.salon.name, open: cfg.salon.open, close: cfg.salon.close, step: cfg.salon.step },
  staff: cfg.staff.map(s => ({ id: s.id, name: s.name })),
  services: cfg.services.filter(s => s.on),
  v: cfg.v
});

const rowOut = r => r && Object.assign({}, r, { items: safeJson(r.items, []), drinks: safeJson(r.drinks, []) });
function safeJson(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }

/* ---------- capacity ---------- */
async function overlapping(env, date, start, dur, exceptId) {
  const { results } = await env.DB.prepare(
    "SELECT id, staff, pref, start, dur FROM bookings WHERE date = ? AND status IN ('new','confirmed') AND start < ? AND start + dur > ?"
  ).bind(date, start + dur, start).all();
  return (results || []).filter(r => r.id !== exceptId);
}

/* ---------- create a booking (customer, or owner for walk-ins) ---------- */
async function createBooking(env, cfg, body, byOwner) {
  const name = cleanText(body.name, 40), phone = cleanPhone(body.phone);
  if (name.length < 2) return fail('Please enter your name.');
  if (!/^[6-9]\d{9}$/.test(phone)) return fail('Please enter a valid 10-digit mobile number.');
  const ids = Array.isArray(body.items) ? body.items.slice(0, 12) : [];
  const picked = ids.map(id => cfg.services.find(s => s.id === id && s.on)).filter(Boolean);
  if (!picked.length || picked.length !== new Set(ids).size) return fail('Please choose at least one service.');
  const dur = picked.reduce((a, s) => a + s.mins, 0), total = picked.reduce((a, s) => a + s.price, 0);
  const date = String(body.date || ''), start = Number(body.start);
  if (!validDate(date) || !Number.isInteger(start)) return fail('Please pick a date and time.');
  const now = istNow(), { open, close, step } = cfg.salon;
  if (date < now.date || date > addDays(now.date, 30)) return fail('That date is not available.');
  if (start < open || start + dur > close || start % step) return fail('That time is outside salon hours.');
  if (!byOwner && date === now.date && start < now.min + 15) return fail('That time has just passed — please pick a later slot.');
  const pref = cfg.staff.some(s => s.id === body.staff) ? body.staff : null;

  if (!byOwner) {
    const open5 = await env.DB.prepare("SELECT COUNT(*) AS n FROM bookings WHERE phone = ? AND status IN ('new','confirmed') AND date >= ?").bind(phone, now.date).first();
    if (open5 && open5.n >= 5) return fail('You already have several upcoming bookings. Please cancel one first.');
  }
  const over = await overlapping(env, date, start, dur);
  if (over.length >= cfg.staff.length) return fail('slot_full', 409, { message: 'Sorry, that slot was just taken. Please pick another time.' });
  if (pref && over.some(o => (o.staff || o.pref) === pref)) return fail('slot_full', 409, { message: 'That stylist is busy then. Try "Any stylist" or another time.' });

  const drinks = (Array.isArray(body.drinks) ? body.drinks : []).map(d => cleanText(d, 20)).filter(Boolean).slice(0, 3);
  const items = picked.map(s => ({ id: s.id, name: s.name, mins: s.mins, price: s.price }));
  const status = byOwner ? 'confirmed' : 'new';
  const staff = byOwner ? pref : null;
  for (let i = 0; i < 5; i++) {
    const id = newId();
    try {
      await env.DB.prepare('INSERT INTO bookings (id,name,phone,items,staff,pref,date,start,dur,total,status,note,drinks,collected,created,updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)')
        .bind(id, name, phone, JSON.stringify(items), staff, pref, date, start, dur, total, status, cleanText(body.note, 140), JSON.stringify(drinks), now.ms, now.ms).run();
      const row = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
      return json({ ok: true, booking: rowOut(row) });
    } catch (e) { if (i === 4) return fail('Could not save the booking. Please try again.', 500); }
  }
}

/* ---------- owner status changes ---------- */
const STATUSES = ['new', 'confirmed', 'declined', 'done', 'noshow', 'cancelled'];
async function setStatus(env, cfg, body) {
  const row = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(String(body.id || '')).first();
  if (!row) return fail('Booking not found.', 404);
  const status = body.status || row.status;
  if (!STATUSES.includes(status)) return fail('Unknown status.');
  let staff = row.staff, collected = row.collected, method = row.method;
  if (body.staff !== undefined) staff = cfg.staff.some(s => s.id === body.staff) ? body.staff : null;
  if (status === 'confirmed') {
    if (!staff) staff = row.pref || null;
    const over = await overlapping(env, row.date, row.start, row.dur, row.id);
    if (staff && over.some(o => (o.staff || o.pref) === staff)) return fail('That stylist already has a booking at this time.', 409);
  }
  if (status === 'done') { collected = Number.isFinite(+body.collected) ? Math.max(0, Math.round(+body.collected)) : row.total; method = ['cash', 'upi', 'card'].includes(body.method) ? body.method : (row.method || 'cash'); }
  if (status !== 'done' && row.status === 'done') { collected = 0; method = null; }
  const now = Date.now();
  await env.DB.prepare('UPDATE bookings SET status=?, staff=?, collected=?, method=?, updated=? WHERE id=?').bind(status, staff, collected, method, now, row.id).run();
  const out = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(row.id).first();
  return json({ ok: true, booking: rowOut(out) });
}

/* ---------- config saving ---------- */
async function saveConfig(env, cfg, body) {
  const next = { salon: Object.assign({}, cfg.salon), staff: cfg.staff, services: cfg.services };
  if (body.salon) {
    const s = body.salon;
    if (s.name !== undefined) next.salon.name = cleanText(s.name, 40) || cfg.salon.name;
    const open = Math.round(+s.open), close = Math.round(+s.close);
    if (Number.isFinite(open) && Number.isFinite(close) && open >= 0 && close <= 1440 && close - open >= 120) { next.salon.open = open; next.salon.close = close; }
    if (s.target !== undefined) next.salon.target = Math.max(0, Math.round(+s.target) || 0);
    if (s.pin !== undefined) { if (!/^\d{4}$/.test(String(s.pin))) return fail('PIN must be 4 digits.'); next.salon.pin = String(s.pin); }
  }
  if (Array.isArray(body.staff)) {
    const seen = new Set();
    next.staff = body.staff.slice(0, 20).map((s, i) => {
      let id = cleanText(s.id, 20) || ('s' + Date.now().toString(36) + i);
      while (seen.has(id)) id += 'x'; seen.add(id);
      return { id, name: cleanText(s.name, 24) || 'Stylist', target: Math.max(0, Math.round(+s.target) || 0) };
    });
    if (!next.staff.length) return fail('Keep at least one stylist.');
  }
  if (Array.isArray(body.services)) {
    const seen = new Set();
    next.services = body.services.slice(0, 120).map((s, i) => {
      let id = cleanText(s.id, 24) || ('x' + Date.now().toString(36) + i);
      while (seen.has(id)) id += 'x'; seen.add(id);
      return { id, name: cleanText(s.name, 48) || 'Service', cat: Object.keys(CATS).includes(s.cat) ? s.cat : 'hair', g: ['w', 'm', 'u'].includes(s.g) ? s.g : 'u',
        mins: Math.min(480, Math.max(5, Math.round(+s.mins) || 30)), price: Math.min(200000, Math.max(0, Math.round(+s.price) || 0)), on: s.on !== false };
    });
  }
  next.v = Date.now();
  await env.DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('config', JSON.stringify(next)).run();
  return json({ ok: true, config: next });
}

/* ---------- router ---------- */
async function handle(request, env) {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (path === '/' || path === '/index.html') {
    return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
  }
  if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
  await ensure(env);
  const cfg = await getConfig(env);
  const now = istNow();
  let body = {};
  if (method === 'POST') { try { body = await request.json(); } catch (e) { return fail('Bad request.'); } }

  /* ----- public ----- */
  if (path === '/api/config') return json({ config: publicConfig(cfg), now });
  if (path === '/api/busy') {
    const from = validDate(url.searchParams.get('from')) ? url.searchParams.get('from') : now.date;
    const to = addDays(from, 9);
    const { results } = await env.DB.prepare("SELECT date, start, dur, staff, pref FROM bookings WHERE date >= ? AND date <= ? AND status IN ('new','confirmed')").bind(from, to).all();
    const days = {};
    (results || []).forEach(r => { (days[r.date] = days[r.date] || []).push({ s: r.start, e: r.start + r.dur, p: r.staff || r.pref || null }); });
    return json({ days, now });
  }
  if (path === '/api/book' && method === 'POST') return createBooking(env, cfg, body, false);
  if (path === '/api/my') {
    const ids = (url.searchParams.get('ids') || '').split(',').map(s => s.trim()).filter(s => /^LR-[A-Z0-9]{6}$/.test(s)).slice(0, 30);
    if (!ids.length) return json({ bookings: [], now });
    const { results } = await env.DB.prepare('SELECT * FROM bookings WHERE id IN (' + ids.map(() => '?').join(',') + ') ORDER BY date DESC, start DESC').bind(...ids).all();
    const staffName = Object.fromEntries(cfg.staff.map(s => [s.id, s.name]));
    return json({ bookings: (results || []).map(r => Object.assign(rowOut(r), { staffName: staffName[r.staff] || null })), now });
  }
  if (path === '/api/cancel' && method === 'POST') {
    const row = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(String(body.id || '')).first();
    if (!row) return fail('Booking not found.', 404);
    if (!OPEN_STATES.includes(row.status)) return fail('This booking can no longer be cancelled.');
    const minsAway = (Date.parse(row.date + 'T00:00:00Z') - Date.parse(now.date + 'T00:00:00Z')) / 60000 + row.start - now.min;
    if (minsAway < 30) return fail('too_late', 400, { message: 'Bookings can be cancelled up to 30 minutes before. Please call the salon.' });
    await env.DB.prepare("UPDATE bookings SET status='cancelled', updated=? WHERE id=?").bind(Date.now(), row.id).run();
    return json({ ok: true });
  }

  /* ----- owner (4-digit PIN in header) ----- */
  if (path.startsWith('/api/owner/')) {
    if ((request.headers.get('x-pin') || '') !== String(cfg.salon.pin)) return fail('Wrong PIN', 401);
    if (path === '/api/owner/state') {
      const since = Math.max(0, Number(url.searchParams.get('since')) || 0);
      const { results } = await env.DB.prepare('SELECT * FROM bookings WHERE updated > ? ORDER BY updated ASC LIMIT 3000').bind(since).all();
      const haveV = Number(url.searchParams.get('cfgv'));
      return json({ bookings: (results || []).map(rowOut), now, cfg: haveV === cfg.v ? undefined : cfg, cfgv: cfg.v });
    }
    if (path === '/api/owner/status' && method === 'POST') return setStatus(env, cfg, body);
    if (path === '/api/owner/book' && method === 'POST') return createBooking(env, cfg, body, true);
    if (path === '/api/owner/config' && method === 'POST') return saveConfig(env, cfg, body);
    return fail('Unknown endpoint', 404);
  }
  return fail('Unknown endpoint', 404);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (e) { return json({ error: 'Server error', detail: String(e && e.message || e) }, 500); }
  }
};
