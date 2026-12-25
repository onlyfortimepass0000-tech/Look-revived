/* =====================================================================
   LOOK REVIVED · API (Vercel Function). One handler, small JSON endpoints.
   No payment code: the salon collects payment in person; the app only records it.
   ===================================================================== */
import { getDb } from './_db.js';
import { waitUntil } from '@vercel/functions';
import { DEFAULTS, quote, dispOf, dispBase, bookingDisp, catList, SHEET_FIELDS, sheetAutoMap, sheetDetect, ledgerSvc, LOGO_D, bundlePart, SHADE_RANGES, VOLUMES, shadeId, colourText } from './_shared.js';

const IST_MIN = 330;                       // salon runs on Indian Standard Time
const OPEN_STATES = ['new', 'confirmed'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const json = (o, status = 200, cache) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache || 'no-store' } });
const fail = (error, status = 400, extra) => json(Object.assign({ error }, extra || {}), status);

function istNow() { const d = new Date(Date.now() + IST_MIN * 60000); return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), ms: Date.now() }; }
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const cleanPhone = p => String(p || '').replace(/\D/g, '').slice(-10);
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const newId = () => { const a = new Uint8Array(6); crypto.getRandomValues(a); return 'LR-' + Array.from(a, x => ALPHABET[x % ALPHABET.length]).join(''); };
const num = v => Number(v) || 0;

const BK = 'id,name,phone,items,staff,pref,day AS date,start_min AS start,dur,subtotal,bundle_disc,pass_disc,disc_pct AS pct,colour,synced,coins_used,pass_buy,total,status,note,drinks,collected,method,earned,disp,paid,coinpay,due,attended,created,updated';
const escH = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inrS = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const rowOut = r => r && ({ synced: r.synced == null ? null : num(r.synced), colour: r.colour ? parse(r.colour, null) : null, pct: num(r.pct), id: r.id, name: r.name, phone: r.phone, items: parse(r.items, []), staff: r.staff, pref: r.pref, date: r.date, start: num(r.start), dur: num(r.dur),
  subtotal: num(r.subtotal), bundle_disc: num(r.bundle_disc), pass_disc: num(r.pass_disc), coins_used: num(r.coins_used), pass_buy: num(r.pass_buy), total: num(r.total),
  status: r.status, note: r.note || '', drinks: parse(r.drinks, []), collected: num(r.collected), method: r.method, earned: num(r.earned), disp: num(r.disp), paid: r.paid == null ? null : num(r.paid), coinpay: num(r.coinpay), due: num(r.due), attended: num(r.attended), created: num(r.created), updated: num(r.updated) });
function parse(v, d) { if (v && typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return d; } }

/* Create / upgrade tables once per server instance. Wrapped in one transaction behind an advisory lock so that
   many people opening the app at the same instant (cold start) can never collide while creating tables. */
const SCHEMA_V = '14';
let readyP = null;
const tx = (db, stmts) => db.tx ? db.tx(stmts) : stmts.reduce((p, s) => p.then(async out => (out.push(await db.q(s[0], s[1])), out)), Promise.resolve([]));
function ensure(db) {
  if (!readyP) readyP = (async () => {
    let v = ''; try { const r = await db.q("SELECT v FROM kv WHERE k = 'schema'"); v = r[0] ? String(r[0].v) : ''; } catch (e) { /* tables not created yet */ }
    if (v === SCHEMA_V) return;      // normal case: nothing to do, no locks taken (keeps cold starts cheap under heavy traffic)
    await tx(db, [
      ['SELECT pg_advisory_xact_lock(7001)'],
      ['CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, name TEXT, phone TEXT, items JSONB, staff TEXT, pref TEXT, day TEXT, start_min INT, dur INT, subtotal INT DEFAULT 0, bundle_disc INT DEFAULT 0, pass_disc INT DEFAULT 0, coins_used INT DEFAULT 0, pass_buy INT DEFAULT 0, total INT, status TEXT, note TEXT, drinks JSONB, collected INT DEFAULT 0, method TEXT, earned INT DEFAULT 0, created BIGINT, updated BIGINT)'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS disp INT DEFAULT 0'],
      ['CREATE INDEX IF NOT EXISTS b_day ON bookings(day)'],
      ['CREATE INDEX IF NOT EXISTS b_upd ON bookings(updated)'],
      ['CREATE INDEX IF NOT EXISTS b_phone ON bookings(phone)'],
      ['CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'],
      ['CREATE TABLE IF NOT EXISTS passes (phone TEXT PRIMARY KEY, valid_to TEXT)'],
      ['CREATE TABLE IF NOT EXISTS accounts (phone TEXT PRIMARY KEY, name TEXT, salt TEXT, pin_hash TEXT, fails INT DEFAULT 0, locked_until BIGINT DEFAULT 0, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS bookings_archive (LIKE bookings INCLUDING DEFAULTS)'],
      ['ALTER TABLE bookings_archive ADD COLUMN IF NOT EXISTS disp INT DEFAULT 0'],
      ['ALTER TABLE bookings_archive ADD COLUMN IF NOT EXISTS archived BIGINT'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid INT'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coinpay INT DEFAULT 0'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS due INT DEFAULT 0'],
      ['ALTER TABLE bookings_archive ADD COLUMN IF NOT EXISTS paid INT'],
      ['ALTER TABLE bookings_archive ADD COLUMN IF NOT EXISTS coinpay INT DEFAULT 0'],
      ['ALTER TABLE bookings_archive ADD COLUMN IF NOT EXISTS due INT DEFAULT 0'],
      ['CREATE TABLE IF NOT EXISTS dues (id TEXT PRIMARY KEY, phone TEXT, booking_id TEXT, delta INT, note TEXT, created BIGINT)'],
      ['CREATE INDEX IF NOT EXISTS dues_phone ON dues(phone)'],
      ['CREATE TABLE IF NOT EXISTS coin_adj (id TEXT PRIMARY KEY, phone TEXT, booking_id TEXT, delta INT, note TEXT, created BIGINT)'],
      ['CREATE INDEX IF NOT EXISTS coin_adj_phone ON coin_adj(phone)'],
      ['CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, phone TEXT, name TEXT, title TEXT, review TEXT, img TEXT, created BIGINT)'],
      ['CREATE INDEX IF NOT EXISTS cards_phone ON cards(phone)'],
      ['ALTER TABLE cards ADD COLUMN IF NOT EXISTS thumb TEXT'],
      ['CREATE TABLE IF NOT EXISTS dues_archive (id TEXT, phone TEXT, booking_id TEXT, delta INT, note TEXT, created BIGINT, archived BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS coin_adj_archive (id TEXT, phone TEXT, booking_id TEXT, delta INT, note TEXT, created BIGINT, archived BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS passes_archive (phone TEXT, valid_to TEXT, archived BIGINT)'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS attended INT DEFAULT 0'],
      ['CREATE TABLE IF NOT EXISTS undo_log (id TEXT PRIMARY KEY, created BIGINT, label TEXT, kind TEXT, ref TEXT, stamp BIGINT, data TEXT, undone INT DEFAULT 0)'],
      ['CREATE TABLE IF NOT EXISTS blocks (id TEXT PRIMARY KEY, staff TEXT, day TEXT, start_min INT, end_min INT, created BIGINT)'],
      ['CREATE INDEX IF NOT EXISTS blk_day ON blocks(day)'],
      ['CREATE TABLE IF NOT EXISTS dists (id TEXT PRIMARY KEY, name TEXT, brands TEXT, opening INT DEFAULT 0, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS inv_items (id TEXT PRIMARY KEY, name TEXT, brand TEXT, unit TEXT, stock DOUBLE PRECISION DEFAULT 0, min DOUBLE PRECISION DEFAULT 0, dist TEXT, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS inv_bills (id TEXT PRIMARY KEY, dist TEXT, inv_no TEXT, day TEXT, amount INT DEFAULT 0, lines TEXT, note TEXT, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS inv_pay (id TEXT PRIMARY KEY, dist TEXT, day TEXT, amount INT DEFAULT 0, bill_id TEXT, note TEXT, created BIGINT)'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS disc_pct INT DEFAULT 0'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS walkin INT DEFAULT 0'],
      ['CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, name TEXT, stars INT, body TEXT, src TEXT, booking_id TEXT, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS leaves (id TEXT PRIMARY KEY, staff TEXT, from_day TEXT, to_day TEXT, reason TEXT, status TEXT, created BIGINT)'],
      ['CREATE TABLE IF NOT EXISTS attend (staff TEXT, day TEXT, state TEXT, PRIMARY KEY (staff, day))'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS colour TEXT'],
      ['ALTER TABLE bookings ADD COLUMN IF NOT EXISTS synced BIGINT'],
      ["UPDATE bookings SET synced = (kv.v::jsonb ->> bookings.id)::bigint FROM kv WHERE kv.k = 'sheet_sync' AND bookings.synced IS NULL AND (kv.v::jsonb ->> bookings.id) IS NOT NULL"],
      ["DELETE FROM kv WHERE k = 'sheet_sync'"],
      ["INSERT INTO kv (k, v) VALUES ('schema', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v", [SCHEMA_V]]
    ]);
    await seedMenu(db);
    await seedInv(db);
    await seedShades(db);
  })().catch(e => { readyP = null; throw e; });
  return readyP;
}

/* One-time swap of an already-saved demo menu for the salon's real price list (fresh databases just use DEFAULTS). */
async function seedMenu(db) {
  if ((await db.q("SELECT 1 AS x FROM kv WHERE k = 'menu_seed'")).length) return;
  const stmts = [], rows = await db.q("SELECT v FROM kv WHERE k = 'config'");
  if (rows[0]) { const c = parse(rows[0].v, {}); c.services = DEFAULTS.services; c.cats = DEFAULTS.cats; c.bundles = DEFAULTS.bundles; c.v = Date.now(); stmts.push(["UPDATE kv SET v = $1 WHERE k = 'config'", [JSON.stringify(c)]]); }
  stmts.push(["INSERT INTO kv (k, v) VALUES ('menu_seed', '1') ON CONFLICT (k) DO NOTHING"]);
  await tx(db, stmts);
}

let cfgCache = null;     // customers share a 5-second copy of the settings (thousands of readers, one writer)
async function getConfig(db, fresh) {
  if (!fresh && cfgCache && Date.now() - cfgCache.at < 5000) return cfgCache.cfg;
  const cfg = await loadConfig(db); cfgCache = { at: Date.now(), cfg }; return cfg;
}
async function loadConfig(db) {
  const rows = await db.q('SELECT v FROM kv WHERE k = $1', ['config']);
  const saved = rows[0] ? parse(rows[0].v, {}) : {};
  const pick = (k, d) => Array.isArray(d) ? (Array.isArray(saved[k]) && saved[k].length ? saved[k] : d) : Object.assign({}, d, saved[k] || {});
  const cfg = { salon: pick('salon', DEFAULTS.salon), staff: pick('staff', DEFAULTS.staff), services: pick('services', DEFAULTS.services), cats: pick('cats', DEFAULTS.cats), rewards: pick('rewards', DEFAULTS.rewards), pass: pick('pass', DEFAULTS.pass),
    bundles: Array.isArray(saved.bundles) ? saved.bundles : DEFAULTS.bundles, sheet: pick('sheet', DEFAULTS.sheet) };
  cfg.v = saved.v || 0;
  if (!saved.salon || saved.salon.disp == null) { cfg.salon.disp = 60; cfg.services = cfg.services.map(s => { const o = Object.assign({}, s); delete o.disp; return o; }); }
  return cfg;
}
const publicConfig = cfg => ({
  salon: { name: cfg.salon.name, open: cfg.salon.open, close: cfg.salon.close, step: cfg.salon.step, theme: cfg.salon.theme || 'auto', closedDays: cfg.salon.closedDays || [1] },
  staff: cfg.staff.map(s => ({ id: s.id, name: s.name })), services: cfg.services.filter(s => s.on).map(s => { const o = Object.assign({}, s); delete o.disp; return o; }),
  cats: cfg.cats, rewards: cfg.rewards, pass: cfg.pass, bundles: cfg.bundles.filter(b => b.on), v: cfg.v
});

/* ---------- accounts: a wallet belongs to a phone number AND a private 4-digit wallet PIN ---------- */
const goodPin = p => /^\d{4}$/.test(String(p || ''));
const hex = a => Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
async function pinHash(phone, pin, salt) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + phone + ':' + pin)))); }
async function getAcct(db, phone) { const r = await db.q('SELECT phone, salt, pin_hash, fails, locked_until FROM accounts WHERE phone = $1', [phone]); return r[0] || null; }
async function hasHistory(db, phone) { return (await db.q('SELECT 1 AS x FROM bookings WHERE phone = $1 LIMIT 1', [phone])).length > 0; }
async function setPin(db, phone, name, pin, replace) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(12))), h = await pinHash(phone, pin, salt);
  await db.q('INSERT INTO accounts (phone, name, salt, pin_hash, created) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (phone) DO ' + (replace ? 'UPDATE SET salt = EXCLUDED.salt, pin_hash = EXCLUDED.pin_hash, fails = 0, locked_until = 0' : 'NOTHING'), [phone, name || '', salt, h, Date.now()]);
}
/* Wrong guesses are counted per phone: 5 misses lock that wallet for 15 minutes, so a PIN cannot be brute-forced. */
async function verifyPin(db, acct, pin, now) {
  if (num(acct.locked_until) > now.ms) return { ok: false, locked: true, mins: Math.max(1, Math.ceil((num(acct.locked_until) - now.ms) / 60000)) };
  if (!goodPin(pin)) return { ok: false };
  if (await pinHash(acct.phone, String(pin), acct.salt) === acct.pin_hash) { if (num(acct.fails)) await db.q('UPDATE accounts SET fails = 0, locked_until = 0 WHERE phone = $1', [acct.phone]); return { ok: true }; }
  const f = num(acct.fails) + 1, lock = f >= 5;
  await db.q('UPDATE accounts SET fails = $1, locked_until = $2 WHERE phone = $3', [lock ? 0 : f, lock ? now.ms + 900000 : 0, acct.phone]);
  return { ok: false, wrong: true, locked: lock, mins: 15, left: lock ? 0 : 5 - f };
}
const pinFail = v => v.locked ? fail('wallet_locked', 429, { message: 'Too many wrong PINs. This wallet is locked for ' + v.mins + ' minutes.' }) : fail('wrong_pin', 401, { message: v.wrong ? 'That wallet PIN is not right. ' + v.left + (v.left === 1 ? ' try' : ' tries') + ' left.' : 'Enter your 4-digit wallet PIN.' });
async function proofOk(db, phone, ids) {
  const list = (Array.isArray(ids) ? ids : []).map(String).filter(s => /^LR-[A-Z0-9]{6}$/.test(s)).slice(0, 30); if (!list.length) return false;
  return (await db.q('SELECT 1 AS x FROM bookings WHERE phone = $1 AND id = ANY($2::text[]) LIMIT 1', [phone, list])).length > 0;
}
/* Decide whether this request may see / spend the wallet of `phone`. */
async function walletAuth(db, phone, name, pin, proof, now) {
  const acct = await getAcct(db, phone);
  if (!acct) {
    if (!goodPin(pin)) return { verified: false, status: 'new' };
    if (await hasHistory(db, phone) && !(await proofOk(db, phone, proof))) return { verified: false, status: 'claim' };
    await setPin(db, phone, name, String(pin), false); return { verified: true, status: 'ok' };
  }
  if (pin === undefined || pin === null || pin === '') return { verified: false, status: 'locked' };
  const v = await verifyPin(db, acct, pin, now);
  return v.ok ? { verified: true, status: 'ok' } : { verified: false, error: v };
}

/* ---------- wallet: coins and pass for a phone number ---------- */
async function wallet(db, phone, today) {
  const r = await db.q("SELECT COALESCE(SUM(CASE WHEN status = 'done' THEN earned ELSE 0 END), 0) AS earned, COALESCE(SUM(CASE WHEN status IN ('new','confirmed','done') THEN coins_used ELSE 0 END), 0) AS used, " +
    "(SELECT COALESCE(SUM(delta), 0) FROM coin_adj WHERE phone = $1) AS adj, (SELECT COALESCE(SUM(delta), 0) FROM dues WHERE phone = $1) AS due FROM bookings WHERE phone = $1", [phone]);
  const p = await db.q('SELECT valid_to FROM passes WHERE phone = $1', [phone]);
  const until = p[0] && p[0].valid_to >= today ? p[0].valid_to : null, x = r[0] || {};
  return { coins: Math.max(0, num(x.earned) - num(x.used) + num(x.adj)), passUntil: until, earned: num(x.earned), due: Math.max(0, num(x.due)) };
}

async function overlapping(db, date, start, dur, exceptId) {
  const rows = await db.q("SELECT id, staff, pref FROM bookings WHERE day = $1 AND status IN ('new','confirmed') AND start_min < $2 AND start_min + dur > $3", [date, start + dur, start]);
  return rows.filter(r => r.id !== exceptId);
}

/* ---------- create a booking (customer, or owner for walk-ins) ---------- */
async function createBooking(db, cfg, body, byOwner) {
  const name = cleanText(body.name, 40), phone = cleanPhone(body.phone);
  if (name.length < 2) return fail('Please enter your name.');
  if (!/^[6-9]\d{9}$/.test(phone)) return fail('Please enter a valid 10-digit mobile number.');
  const ids = Array.isArray(body.items) ? body.items.slice(0, 14) : [];
  const live = cfg.services.filter(s => s.on);
  if (!ids.length || ids.length !== new Set(ids).size || !ids.every(id => live.some(s => s.id === id))) return fail('Please choose at least one service.');
  const now = istNow();
  let w = { coins: 0, passUntil: null }, wstatus = 'ok';
  if (byOwner) w = await wallet(db, phone, now.date);
  else { const au = await walletAuth(db, phone, name, body.pin, body.proof, now); if (au.error) return pinFail(au.error); wstatus = au.status; if (au.verified) w = await wallet(db, phone, now.date); }
  const q = quote(Object.assign({}, cfg, { services: live }), ids, { passActive: !!w.passUntil, balance: w.coins, coins: 0, buyPass: !byOwner && !!body.buyPass });
  const date = String(body.date || ''), start = Number(body.start), { open, close, step } = cfg.salon;
  if (!validDate(date) || !Number.isInteger(start)) return fail('Please pick a date and time.');
  if (date < now.date || date > addDays(now.date, 30)) return fail('That date is not available.');
  if (start < open || start + q.mins > close || start % step) return fail('That time is outside salon hours.');
  if (!byOwner && date === now.date && start < now.min + 15) return fail('That time has just passed — please pick a later slot.');
  const pref = cfg.staff.some(s => s.id === body.staff) ? body.staff : null;
  if (!byOwner && closedOn(cfg, date)) return fail('We are closed on that day. Please pick the next day.');
  if (!byOwner) {
    const n = await db.q("SELECT COUNT(*) AS n FROM bookings WHERE phone = $1 AND status IN ('new','confirmed') AND day >= $2", [phone, now.date]);
    if (num(n[0] && n[0].n) >= 5) return fail('You already have several upcoming bookings. Please cancel one first.');
  }
  if (!byOwner) {   // a double-tap or an automatic retry must not create two bookings: hand back the one just made
    const dup = await db.q("SELECT " + BK + " FROM bookings WHERE phone = $1 AND day = $2 AND start_min = $3 AND status IN ('new','confirmed') AND created > $4 ORDER BY created DESC LIMIT 1", [phone, date, start, now.ms - 120000]);
    if (dup[0]) return json({ ok: true, booking: rowOut(dup[0]), wallet: wstatus });
  }
  const drinks = (Array.isArray(body.drinks) ? body.drinks : []).map(d => cleanText(d, 20)).filter(Boolean).slice(0, 3);
  const items = q.list.map(s => Object.assign({ id: s.id, name: s.name, mins: s.mins, price: s.price }, s.from ? { from: 1 } : {}));
  const status = byOwner ? 'confirmed' : 'new', staff = byOwner ? pref : null;
  /* The slot check and the insert happen in ONE transaction, under a per-day lock: if 50 people tap the last slot
     at the same moment, exactly as many bookings are saved as there are stylists free; everyone else gets "slot just taken". */
  const INSERT = "INSERT INTO bookings (id,name,phone,items,staff,pref,day,start_min,dur,subtotal,bundle_disc,pass_disc,coins_used,pass_buy,total,status,note,drinks,collected,created,updated) " +
    "SELECT $1::text,$2::text,$3::text,$4::jsonb,$5::text,$6::text,$7::text,$8::int,$9::int,$10::int,$11::int,$12::int,$13::int,$14::int,$15::int,$16::text,$17::text,$18::jsonb,0,$19::bigint,$19::bigint " +
    "WHERE ((SELECT COUNT(*) FROM bookings WHERE day = $7::text AND status IN ('new','confirmed') AND start_min < $20::int AND start_min + dur > $8::int) + (SELECT COUNT(*) FROM blocks WHERE day = $7::text AND start_min < $20::int AND end_min > $8::int)) < $21::int " +
    "AND ($22::text IS NULL OR (NOT EXISTS (SELECT 1 FROM bookings WHERE day = $7::text AND status IN ('new','confirmed') AND start_min < $20::int AND start_min + dur > $8::int AND COALESCE(staff, pref) = $22::text) AND NOT EXISTS (SELECT 1 FROM blocks WHERE day = $7::text AND start_min < $20::int AND end_min > $8::int AND staff = $22::text))) RETURNING id";
  for (let i = 0; i < 5; i++) {
    const id = newId();
    let res;
    try {
      res = await tx(db, [['SELECT pg_advisory_xact_lock(hashtext($1))', [date]],
        [INSERT, [id, name, phone, JSON.stringify(items), staff, pref, date, start, q.mins, q.subtotal, q.bundleDisc, q.passDisc, q.coins, q.passBuy, q.total, status, cleanText(body.note, 140), JSON.stringify(drinks), now.ms, start + q.mins, cfg.staff.length, pref]]]);
    } catch (e) { if (i === 4) return fail('Could not save the booking. Please try again.', 500); continue; }
    if (!res[1].length) {
      const over = await overlapping(db, date, start, q.mins);
      if (pref && over.length < cfg.staff.length) return fail('slot_full', 409, { message: 'That stylist is busy then. Try "Any stylist" or another time.' });
      return fail('slot_full', 409, { message: 'Sorry, that slot was just taken. Please pick another time.' });
    }
    if (byOwner) await db.q('UPDATE bookings SET walkin = 1 WHERE id = $1', [id]);
    const row = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [id]);
    await legacyPush(db, cfg, rowOut(row[0]));
    return json({ ok: true, booking: rowOut(row[0]), wallet: wstatus });
  }
}

/* ---------- owner status changes ---------- */
const STATUSES = ['new', 'confirmed', 'declined', 'done', 'noshow', 'cancelled'];
async function setStatus(db, cfg, body) {
  const rows = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [String(body.id || '')]);
  const row = rows[0]; if (!row) return fail('Booking not found.', 404);
  const status = body.status || row.status;
  if (!STATUSES.includes(status)) return fail('Unknown status.');
  let staff = row.staff, collected = num(row.collected), method = row.method, earned = num(row.earned), disp = num(row.disp), paid = row.paid == null ? null : num(row.paid), coinpay = num(row.coinpay), due = num(row.due);
  let attended = num(row.attended); if (body.attended !== undefined) attended = [1, 2].includes(Number(body.attended)) ? Number(body.attended) : 0;
  if (body.staff !== undefined) staff = cfg.staff.some(s => s.id === body.staff) ? body.staff : null;
  const snap = { status: row.status, staff: row.staff, collected: num(row.collected), method: row.method, earned: num(row.earned), disp: num(row.disp), paid: row.paid == null ? null : num(row.paid), coinpay: num(row.coinpay), due: num(row.due), attended: num(row.attended) };
  const undoData = { snap };
  if (status === 'done' || row.status === 'done') {
    undoData.led = true; undoData.c = (await db.q('SELECT id, phone, booking_id, delta, note, created FROM coin_adj WHERE id = $1', ['c:' + row.id]))[0] || null; undoData.d = (await db.q('SELECT id, phone, booking_id, delta, note, created FROM dues WHERE id = $1', ['d:' + row.id]))[0] || null;
    if (num(row.pass_buy)) { undoData.passCap = true; undoData.pass = (await db.q('SELECT phone, valid_to FROM passes WHERE phone = $1', [row.phone]))[0] || null; }
  }
  if (status === 'confirmed') {
    if (!staff) staff = row.pref || null;
    if (staff && (row.status !== 'confirmed' || body.staff !== undefined) && (await db.q("SELECT 1 AS x FROM blocks WHERE id LIKE 'lv:%' AND staff = $1 AND day = $2", [staff, row.date])).length) return fail('That stylist is on holiday that day.', 409);
    const over = await overlapping(db, row.date, num(row.start), num(row.dur), row.id);
    if ((row.status !== 'confirmed' || body.staff !== undefined) && staff && over.some(o => (o.staff || o.pref) === staff)) return fail('That stylist already has a booking at this time.', 409);
  }
  const now = istNow();
  if (status === 'done') {
    if (!staff) staff = row.pref || null;
    if (!cfg.staff.some(s => s.id === staff) && cfg.sheet && cfg.sheet.on && sheetLedger(cfg.sheet)) return fail('Choose which stylist did this visit, so the payment goes in the right column of the sheet.');
    collected = Number.isFinite(+body.collected) && body.collected !== undefined && body.collected !== '' ? Math.max(0, Math.round(+body.collected)) : num(row.total);
    disp = body.disp !== undefined && body.disp !== '' && Number.isFinite(+body.disp) ? Math.round(+body.disp) : bookingDisp(cfg, parse(row.items, []));
    disp = Math.min(collected, Math.max(0, disp));
    method = ['cash', 'upi', 'card'].includes(body.method) ? body.method : (row.method || 'cash');
    let bp = bundlePart(cfg, parse(row.items, []), num(row.bundle_disc)); if (num(row.pass_disc)) bp = Math.round(bp * (100 - num(cfg.pass.pct)) / 100); bp = Math.min(bp, collected);   // bundles already carry their own saving: no coins earned or spent on them
    earned = Math.floor(Math.max(0, collected - bp - (num(row.pass_buy) ? cfg.pass.price : 0)) / 100) * num(cfg.rewards.earnPer100);
    await db.q('UPDATE bookings SET disc_pct = $2 WHERE id = $1', [row.id, [5, 10, 15, 20].includes(Number(body.pct)) ? Number(body.pct) : 0]);
    /* coins the customer agreed to spend at the counter, cash actually received, and what is left to pay next visit */
    const cv = Math.max(1, num(cfg.rewards.coinValue) || 1);
    let cpay = body.coins !== undefined && body.coins !== '' ? Math.max(0, Math.round(+body.coins) || 0) : 0;
    if (cpay) {
      const prev = (await db.q('SELECT delta FROM coin_adj WHERE id = $1', ['c:' + row.id]))[0], w = await wallet(db, row.phone, now.date), avail = w.coins - (prev ? num(prev.delta) : 0);
      if (cpay > avail) return fail('Not enough coins — this customer has ' + Math.max(0, avail) + '.');
      if (cpay > Math.floor((collected - bp) / cv)) return fail('Coins cannot be used on a bundle. At most ' + Math.max(0, Math.floor((collected - bp) / cv)) + ' here.');
    }
    coinpay = cpay;
    const given = body.paid !== undefined && body.paid !== '' && Number.isFinite(+body.paid) ? Math.max(0, Math.round(+body.paid)) : null;
    paid = given == null ? Math.max(0, collected - cpay * cv) : given;
    due = Math.max(0, collected - cpay * cv - paid);
    if (num(row.pass_buy) && row.status !== 'done') {
      const ex = await db.q('SELECT valid_to FROM passes WHERE phone = $1', [row.phone]);
      const base = ex[0] && ex[0].valid_to > now.date ? ex[0].valid_to : now.date;
      await db.q('INSERT INTO passes (phone, valid_to) VALUES ($1, $2) ON CONFLICT (phone) DO UPDATE SET valid_to = EXCLUDED.valid_to', [row.phone, addDays(base, num(cfg.pass.days) || 90)]);
    }
  } else if (row.status === 'done') { collected = 0; method = null; earned = 0; disp = 0; paid = null; coinpay = 0; due = 0; }
  const stampMs = Date.now();
  await db.q('UPDATE bookings SET status=$1, staff=$2, collected=$3, method=$4, earned=$5, disp=$6, paid=$7, coinpay=$8, due=$9, attended=$10, updated=$11 WHERE id=$12', [status, staff, collected, method, earned, disp, paid, coinpay, due, attended, stampMs, row.id]);
  if (status === 'done' || row.status === 'done') {
    const ts = Date.now(), up = (tbl, id, delta, note) => db.q('INSERT INTO ' + tbl + ' (id, phone, booking_id, delta, note, created) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET delta = EXCLUDED.delta, note = EXCLUDED.note, created = EXCLUDED.created', [id, row.phone, row.id, delta, note, ts]);
    if (status === 'done' && coinpay) await up('coin_adj', 'c:' + row.id, -coinpay, 'Used at the counter'); else await db.q('DELETE FROM coin_adj WHERE id = $1', ['c:' + row.id]);
    if (status === 'done' && due) await up('dues', 'd:' + row.id, due, cleanText(body.note, 80) || 'Pay next visit'); else await db.q('DELETE FROM dues WHERE id = $1', ['d:' + row.id]);
  }
  const out = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [row.id]);
  const recollect = status === 'done' && row.status === 'done';
  if (status !== row.status || staff !== row.staff || attended !== num(row.attended) || recollect) {
    const f = String(row.name || '').split(' ')[0], sn = (cfg.staff.find(x => x.id === staff) || {}).name;
    const label = recollect && status === row.status ? 'Changed payment · ' + inrS(collected) + ' — ' + f : status !== row.status ? ({ confirmed: 'Confirmed ' + f, declined: 'Declined ' + f, done: 'Done · ' + inrS(collected) + ' — ' + f, noshow: 'No-show — ' + f, cancelled: 'Cancelled ' + f, new: 'Moved ' + f + ' back to requests' }[status] || 'Changed ' + f) : attended !== num(row.attended) ? (attended ? 'Marked ' + f + ' attended' : 'Marked ' + f + ' not attended') : 'Gave ' + f + ' to ' + (sn || 'nobody');
    await logUndo(db, 'booking', label, row.id, stampMs, undoData);
  }
  await legacyPush(db, cfg, rowOut(out[0]));
  return json({ ok: true, booking: rowOut(out[0]) });
}

/* ---------- 15-minute undo (owner mistakes): every owner action stores what it changed, and can be reversed for 15 minutes ---------- */
const UNDO_MS = 15 * 60000;
async function logUndo(db, kind, label, ref, stamp, data) {
  const ts = Date.now();
  try {
    await db.q('INSERT INTO undo_log (id, created, label, kind, ref, stamp, data, undone) VALUES ($1,$2,$3,$4,$5,$6,$7,0)', [newId(), ts, cleanText(label, 100), kind, ref || '', stamp || 0, JSON.stringify(data || {})]);
    if (Math.random() < 0.05) await db.q('DELETE FROM undo_log WHERE created < $1', [ts - 86400000]);
  } catch (e) { console.error('logUndo', kind, e && e.message); }
}
const nameOf = async (db, ph) => { const r = await db.q('SELECT name FROM bookings WHERE phone = $1 ORDER BY created DESC LIMIT 1', [ph]); return r[0] ? String(r[0].name).split(' ')[0] : ph; };
async function undoList(db) {
  const rows = await db.q('SELECT id, created, label, kind FROM undo_log WHERE undone = 0 AND created > $1 ORDER BY created DESC LIMIT 20', [Date.now() - UNDO_MS]);
  return json({ items: rows.map(r => ({ id: r.id, created: num(r.created), label: r.label, kind: r.kind })), window: UNDO_MS });
}
async function undoRun(db, cfg, body) {
  const u = (await db.q('SELECT id, created, label, kind, ref, stamp, data, undone FROM undo_log WHERE id = $1', [String(body.id || '')]))[0];
  if (!u || num(u.undone)) return fail('That action was already undone.', 404);
  if (Date.now() - num(u.created) > UNDO_MS) return fail('Too late — undo is only possible for 15 minutes.', 410);
  const d = parse(u.data, {});
  let booking = null, removed = null, duesPhone = null;
  if (u.kind === 'booking') {
    const r = (await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [u.ref]))[0]; if (!r) return fail('That booking no longer exists.', 404);
    if (num(r.updated) !== num(u.stamp)) return fail('This booking was changed after that action. Undo the later change first.', 409);
    const s = d.snap, ts = Date.now();
    await db.q('UPDATE bookings SET status=$1, staff=$2, collected=$3, method=$4, earned=$5, disp=$6, paid=$7, coinpay=$8, due=$9, attended=$10, updated=$11 WHERE id=$12', [s.status, s.staff, s.collected, s.method, s.earned, s.disp, s.paid, s.coinpay, s.due, s.attended, ts, u.ref]);
    /* the booking is now back in the state the previous action left it in — so that earlier action can be undone next (undo several steps in a row) */
    await db.q("UPDATE undo_log SET stamp = $1 WHERE id = (SELECT id FROM undo_log WHERE ref = $2 AND kind = 'booking' AND undone = 0 AND id <> $3 AND created < $4 ORDER BY created DESC LIMIT 1)", [ts, u.ref, u.id, num(u.created)]);
    if (d.led) {
      for (const [tbl, key] of [['coin_adj', 'c'], ['dues', 'd']]) {
        await db.q('DELETE FROM ' + tbl + ' WHERE id = $1', [key + ':' + u.ref]);
        const e = d[key]; if (e) await db.q('INSERT INTO ' + tbl + ' (id, phone, booking_id, delta, note, created) VALUES ($1,$2,$3,$4,$5,$6)', [e.id, e.phone, e.booking_id, num(e.delta), e.note, num(e.created)]);
      }
      if (d.passCap) { if (d.pass) await db.q('INSERT INTO passes (phone, valid_to) VALUES ($1,$2) ON CONFLICT (phone) DO UPDATE SET valid_to = EXCLUDED.valid_to', [d.pass.phone, d.pass.valid_to]); else await db.q('DELETE FROM passes WHERE phone = $1', [r.phone]); }
    }
    const out = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [u.ref]); booking = rowOut(out[0]); await legacyPush(db, cfg, booking);
  } else if (u.kind === 'bookdel') {
    const r = (await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [u.ref]))[0];
    if (r && num(r.updated) !== num(u.stamp)) return fail('This booking was changed after it was added. Undo the later change first.', 409);
    if (r && r.synced != null) await goneSave(db, (await goneList(db)).concat(rowOut(r)));
    await db.q('DELETE FROM bookings WHERE id = $1', [u.ref]); removed = u.ref;
  } else if (u.kind === 'ledger') {
    const tbl = d.tbl === 'dues' ? 'dues' : 'coin_adj', has = (await db.q('SELECT id FROM ' + tbl + ' WHERE id = $1', [u.ref]))[0]; if (!has) return fail('That entry is already gone.', 404);
    const w = await wallet(db, d.phone, istNow().date);
    if (tbl === 'coin_adj' ? w.coins - num(d.delta) < 0 : w.due - num(d.delta) < 0) return fail(tbl === 'coin_adj' ? 'Those coins have already been used.' : 'Part of that balance was already settled — undo that first.', 409);
    await db.q('DELETE FROM ' + tbl + ' WHERE id = $1', [u.ref]); if (tbl === 'dues') duesPhone = d.phone;
  } else if (u.kind === 'config') {
    if (num(cfg.v) !== num(u.stamp)) return fail('Settings were saved again after that. Undo the later save first.', 409);
    const prev = parse(d.prev, null); if (!prev) return fail('Nothing to restore.');
    prev.salon = Object.assign({}, prev.salon || {}, { pin: cfg.salon.pin, teamPin: cfg.salon.teamPin || '1234' }); prev.v = Date.now();
    await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', ['config', JSON.stringify(prev)]); cfgCache = null;
  } else return fail('Unknown action.');
  await db.q('UPDATE undo_log SET undone = 1 WHERE id = $1', [u.id]);
  if (duesPhone) await duesTouch(db, cfg, istNow(), duesPhone);
  return json({ ok: true, label: u.label, booking, removed });
}

/* ---------- config saving ---------- */
async function saveConfig(db, cfg, body) {
  const next = { salon: Object.assign({}, cfg.salon), staff: cfg.staff, services: cfg.services, cats: cfg.cats, rewards: Object.assign({}, cfg.rewards), pass: Object.assign({}, cfg.pass), bundles: cfg.bundles, sheet: Object.assign({}, cfg.sheet) };
  const uniq = (list, mk) => { const seen = new Set(); return list.map((x, i) => { const o = mk(x, i); while (seen.has(o.id)) o.id += 'x'; seen.add(o.id); return o; }); };
  if (body.salon) {
    const s = body.salon;
    if (s.name !== undefined) next.salon.name = cleanText(s.name, 40) || cfg.salon.name;
    const open = Math.round(+s.open), close = Math.round(+s.close);
    if (Number.isFinite(open) && Number.isFinite(close) && open >= 0 && close <= 1440 && close - open >= 120) { next.salon.open = open; next.salon.close = close; }
    if (s.leaveFree !== undefined) next.salon.leaveFree = Math.max(0, Math.min(60, Math.round(+s.leaveFree) || 0));
    if (s.leavePer !== undefined) next.salon.leavePer = s.leavePer === 'year' ? 'year' : 'month';
    if (s.weekendDays !== undefined) next.salon.weekendDays = Math.max(1, Math.min(3, Math.round(+s.weekendDays) || 1));
    if (Array.isArray(s.festivals)) next.salon.festivals = s.festivals.filter(f => f && validDate(String(f.date || ''))).slice(0, 80).map(f => ({ date: String(f.date), days: Math.max(1, Math.min(3, Math.round(+f.days) || 2)), name: cleanText(f.name, 30) }));
    if (s.theme !== undefined) next.salon.theme = ['auto', 'on', 'off'].includes(s.theme) ? s.theme : 'auto';
    if (s.target !== undefined) next.salon.target = Math.max(0, Math.round(+s.target) || 0);
    if (s.disp !== undefined) next.salon.disp = Math.min(5000, Math.max(0, Math.round(+s.disp) || 0));
    if (s.review !== undefined) { const r = String(s.review || '').trim().slice(0, 300); next.salon.review = /^https:\/\/[^\s]+$/.test(r) ? r : ''; }
    if (s.pin !== undefined) { if (!/^\d{4}$/.test(String(s.pin))) return fail('PIN must be 4 digits.'); next.salon.pin = String(s.pin); }
    if (s.teamPin !== undefined) { const tp = String(s.teamPin || '').trim(); if (tp && !/^\d{4}$/.test(tp)) return fail('Team PIN must be 4 digits.'); next.salon.teamPin = tp || '1234'; }
  }
  if (Array.isArray(body.staff)) {
    next.staff = uniq(body.staff.slice(0, 20), (s, i) => ({ id: cleanText(s.id, 20) || ('s' + Date.now().toString(36) + i), name: cleanText(s.name, 24) || 'Stylist', target: Math.max(0, Math.round(+s.target) || 0), commission: Math.max(0, Math.min(100, Math.round(+s.commission) || 0)), salary: Math.max(0, Math.min(10000000, Math.round(+s.salary) || 0)), cut: Math.max(0, Math.min(1000000, Math.round(+s.cut) || 0)) }));
    if (!next.staff.length) return fail('Keep at least one stylist.');
  }
  if (Array.isArray(body.cats)) {
    const K = ['hair', 'skin', 'nails', 'wax', 'makeup', 'spa'], I = ['scissors', 'sparkle', 'gem', 'leaf', 'brush', 'drop'];
    next.cats = uniq(body.cats.slice(0, 40), (c, i) => ({ id: cleanText(c.id, 20).replace(/[^A-Za-z0-9_-]/g, '') || ('c' + Date.now().toString(36) + i), name: cleanText(c.name, 40) || 'Category', k: K.includes(c.k) ? c.k : 'hair', ic: I.includes(c.ic) ? c.ic : 'sparkle' }));
    if (!next.cats.length) return fail('Keep at least one category.');
  }
  if (Array.isArray(body.services)) {
    const okCat = new Set(catList(next).map(c => c.id)), firstCat = catList(next)[0].id;
    next.services = uniq(body.services.slice(0, 300), (s, i) => Object.assign({ id: cleanText(s.id, 24) || ('x' + Date.now().toString(36) + i), name: cleanText(s.name, 64) || 'Service', cat: okCat.has(s.cat) ? s.cat : firstCat, g: ['w', 'm', 'u'].includes(s.g) ? s.g : 'u',
      mins: Math.min(480, Math.max(5, Math.round(+s.mins) || 30)), price: Math.min(200000, Math.max(0, Math.round(+s.price) || 0)), disp: Math.min(5000, dispOf({ disp: s.disp }, dispBase(next))), on: s.on !== false }, s.from ? { from: true } : {}));
    next.bundles = next.bundles.filter(b => b.items.every(id => next.services.some(s => s.id === id)));
  }
  if (body.rewards) { const r = body.rewards; next.rewards = { earnPer100: Math.min(100, Math.max(0, Math.round(+r.earnPer100) || 0)), coinValue: Math.min(100, Math.max(1, Math.round(+r.coinValue) || 1)), maxPct: Math.min(100, Math.max(0, Math.round(+r.maxPct) || 0)), minRedeem: Math.max(0, Math.round(+r.minRedeem) || 0) }; }
  if (body.pass) { const p = body.pass; next.pass = { on: p.on !== false, name: cleanText(p.name, 30) || 'Look Revived Pass', price: Math.min(100000, Math.max(0, Math.round(+p.price) || 0)), days: Math.min(730, Math.max(1, Math.round(+p.days) || 90)), pct: Math.min(60, Math.max(0, Math.round(+p.pct) || 0)) }; }
  if (Array.isArray(body.bundles)) {
    const ok = new Set(next.services.map(s => s.id));
    next.bundles = uniq(body.bundles.slice(0, 12), (b, i) => ({ id: cleanText(b.id, 24) || ('b' + Date.now().toString(36) + i), name: cleanText(b.name, 32) || 'Bundle', items: (Array.isArray(b.items) ? b.items : []).filter(id => ok.has(id)).slice(0, 8), price: Math.min(200000, Math.max(0, Math.round(+b.price) || 0)), on: b.on !== false })).filter(b => b.items.length > 1);
  }
  if (body.sheet) {
    const b = body.sheet, u = String(b.url || '').trim(); if (u && !sheetOk(u)) return fail('That does not look like a Google Apps Script web-app link (it starts with https://script.google.com/macros/s/…).');
    const cols = (Array.isArray(b.cols) ? b.cols : []).slice(0, 60).map(c => cleanText(c, 60)), okF = new Set(SHEET_FIELDS.map(f => f[0])), used = new Set();
    const map = cols.map((_, i) => { const f = String((Array.isArray(b.map) ? b.map : [])[i] || ''); if (!okF.has(f) || used.has(f)) return ''; used.add(f); return f; });
    next.sheet = { on: !!b.on && sheetOk(u), url: sheetOk(u) ? u : '', tab: cleanText(b.tab, 80), cols, map, datefmt: ['iso', 'dmy', 'dmy-', 'dMy'].includes(b.datefmt) ? b.datefmt : 'iso', timefmt: b.timefmt === '24' ? '24' : '12', ledger: !!b.ledger };
  }
  next.v = Date.now();
  /* a removed stylist's upcoming bookings become unassigned so the owner can hand them to someone else */
  const keepIds = new Set(next.staff.map(s => s.id)), goneIds = (cfg.staff || []).map(s => s.id).filter(id => !keepIds.has(id));
  if (goneIds.length) await db.q("UPDATE bookings SET staff = NULL, updated = $1 WHERE staff = ANY($2::text[]) AND status IN ('new','confirmed')", [Date.now(), goneIds]);
  await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', ['config', JSON.stringify(next)]);
  cfgCache = null;
  return json({ ok: true, config: next });
}

/* ---------- price import: read a Google Sheet as CSV (only docs.google.com sheets, so this can never be pointed elsewhere) ---------- */
async function fetchCsv(body) {
  const raw = String(body.url || '').trim(), m = raw.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/(e\/[A-Za-z0-9_-]+|[A-Za-z0-9_-]+)/);
  if (!m) return fail('That is not a Google Sheets link. Use the sheet’s Share link or File → Share → Publish to web → CSV.');
  const gid = (raw.match(/[#?&]gid=(\d+)/) || [])[1];
  const url = m[1].startsWith('e/') ? 'https://docs.google.com/spreadsheets/d/' + m[1] + '/pub?output=csv' + (gid ? '&gid=' + gid : '') : 'https://docs.google.com/spreadsheets/d/' + m[1] + '/export?format=csv' + (gid ? '&gid=' + gid : '');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow' }), txt = (await r.text()).slice(0, 1000000);
    if (!r.ok || /^\s*<(!doctype|html)/i.test(txt)) return fail('Could not read that sheet. Set sharing to “Anyone with the link can view”, or publish it to the web as CSV — or paste the rows instead.');
    return json({ ok: true, csv: txt });
  } catch (e) { return fail('Could not reach Google Sheets just now. Paste the rows instead.'); }
  finally { clearTimeout(t); }
}

/* ---------- Google Sheet mirror (Apps Script web app; the owner pastes its URL in Settings) ---------- */
const SHEET_OK = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const sheetOk = u => SHEET_OK.test(u) || (typeof process !== 'undefined' && !!process.env.LR_SHEET_TEST && String(u).startsWith(process.env.LR_SHEET_TEST));   // the env override exists only for local tests
const hhmm = m => { const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); return (h % 12 || 12) + ':' + mm + ' ' + (h < 12 ? 'AM' : 'PM'); };
const SHEET_LEGACY_HEAD = ['Booking ID', 'Date', 'Time', 'Customer', 'Phone', 'Services', 'Stylist', 'Status', 'Total', 'Collected', 'Disposables', 'Net', 'Paid by', 'Coins earned', 'Created'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sheetMapped = sh => !!sh && !sh.ledger && Array.isArray(sh.map) && sh.map.some(Boolean);
const sheetLedger = sh => !!sh && !!sh.ledger;
/* Daily-ledger sheet: one booking as the script needs it (it decides the tab, row and columns itself). */
function ledgerB(cfg, b, dueNow) {
  const st = cfg.staff.find(s => s.id === (b.staff || b.pref)), cv = Math.max(1, num(cfg.rewards.coinValue) || 1), planned = b.status !== 'done', col = planned ? 0 : (b.collected || 0);
  return { id: b.id, date: b.date, start: b.start, name: b.name, phone: b.phone, svc: ledgerSvc(b.items), staff: st ? st.name : '', collected: col, disp: planned ? 0 : (b.disp || 0), planned,
    paid: planned ? 0 : (b.paid == null ? Math.max(0, col - (b.coinpay || 0) * cv - (b.due || 0)) : b.paid), method: b.method || 'cash', due: planned ? 0 : (dueNow != null ? dueNow : (b.due || 0)), coins: planned ? 0 : (b.coinpay || 0) * cv };
}
/* One value for one mapped field — written the way the owner's sheet already writes dates and times. */
function sheetCell(f, cfg, b) {
  const sh = cfg.sheet || {}, st = cfg.staff.find(s => s.id === b.staff), p = String(b.date || '').split('-'), cv = Math.max(1, num(cfg.rewards.coinValue) || 1), col = b.collected || 0;
  switch (f) {
    case 'id': return b.id;
    case 'date': return sh.datefmt === 'dmy' ? p[2] + '/' + p[1] + '/' + p[0] : sh.datefmt === 'dmy-' ? p[2] + '-' + p[1] + '-' + p[0] : sh.datefmt === 'dMy' ? (+p[2]) + ' ' + MON3[+p[1] - 1] + ' ' + p[0] : b.date;
    case 'time': return sh.timefmt === '24' ? String(Math.floor(b.start / 60)).padStart(2, '0') + ':' + String(b.start % 60).padStart(2, '0') : hhmm(b.start);
    case 'name': return b.name; case 'phone': return b.phone;
    case 'services': return (b.items || []).map(i => i.name).join(' + ');
    case 'stylist': return st ? st.name : '';
    case 'total': return b.total; case 'collected': return col;
    case 'paid': return b.paid == null ? Math.max(0, col - (b.coinpay || 0) * cv) : b.paid;
    case 'due': return b.due || 0; case 'method': return b.method || ''; case 'coins': return b.coinpay || 0; case 'earned': return b.earned || 0;
    case 'disp': return b.disp || 0; case 'net': return col - (b.disp || 0); case 'status': return b.status;
  } return '';
}
function sheetRow(cfg, b) {
  if (sheetMapped(cfg.sheet)) return cfg.sheet.map.map(f => f ? sheetCell(f, cfg, b) : null);   // null = leave that column alone
  const st = cfg.staff.find(s => s.id === b.staff);
  return [b.id, b.date, hhmm(b.start), b.name, b.phone, (b.items || []).map(i => i.name).join(' + '), st ? st.name : '', b.status, b.total, b.collected || 0, b.disp || 0, (b.collected || 0) - (b.disp || 0), b.method || '', b.earned || 0, new Date(b.created).toISOString()];
}
/* Once the sheet is mapped, a visit is written only when it is marked Done (paid), as one row in the owner's own columns; undoing the Done removes that row again. */
/* What each visit still owes AFTER later balance payments: payments made at the counter ("Paid at visit", "Balance paid") are applied to the oldest unpaid visit first, so the sheet's BALANCE column shrinks / clears when the customer settles up. */
async function effDues(db, phones) {
  const out = {};
  for (const ph of phones) {
    const dr = await db.q("SELECT id, delta FROM dues WHERE phone = $1", [ph]);
    let pool = dr.filter(x => !String(x.id).startsWith('d:') && num(x.delta) < 0).reduce((a, x) => a - num(x.delta), 0);
    const bs = await db.q("SELECT id, due FROM bookings WHERE phone = $1 AND status = 'done' AND due > 0 ORDER BY day, start_min", [ph]);
    bs.forEach(b => { const take = Math.min(pool, num(b.due)); pool -= take; out[b.id] = num(b.due) - take; });
  }
  return out;
}
async function duesTouch(db, cfg, now, phone) {   // a balance was paid / added: re-send that customer's visits so the sheet's BALANCE matches
  await db.q("UPDATE bookings SET updated = $1 WHERE phone = $2 AND status = 'done' AND due > 0", [Date.now(), phone]);
}
/* The old one-list script (no column mapping) is not tracked: it gets each change directly, as before. */
const legacyPush = (db, cfg, b) => cfg.sheet && !sheetLedger(cfg.sheet) && !sheetMapped(cfg.sheet) ? sheetPush(db, cfg, [b]) : null;
/* What belongs on a day's page: finished visits; booked / confirmed visits that have a stylist (name only); and visits the 30-minute rule
   auto-cancelled after they were written (the name stays, so nothing silently disappears from the sheet). */
const onSheet = b => b.status === 'done' || ((b.status === 'confirmed' || b.status === 'new') && !!(b.staff || b.pref)) || (b.status === 'cancelled' && b.attended === 3 && b.synced != null);
/* bookings.synced = the `updated` stamp the sheet last received. Anything different is waiting to be written. */
const pendingSql = ledger => "day >= $1 AND day <= $2 AND synced IS DISTINCT FROM updated AND (status = 'done' OR synced IS NOT NULL" + (ledger ? " OR (status IN ('new','confirmed') AND COALESCE(staff, pref) IS NOT NULL)" : '') + ')';
const pendingSpan = now => [addDays(now.date, -45), addDays(now.date, 31)];
async function sheetPending(db, cfg, now) {
  const sh = cfg.sheet; if (!sh || !sh.on || !(sheetLedger(sh) || sheetMapped(sh))) return null;
  return num((await db.q('SELECT COUNT(*) AS n FROM bookings WHERE ' + pendingSql(sheetLedger(sh)), pendingSpan(now)))[0].n);
}
/* Collected visits whose payment the sheet has not confirmed yet: shown on each visit, so a missing one is never silent. */
async function sheetWait(db, cfg, now) {
  const sh = cfg.sheet; if (!sh || !sh.on || !(sheetLedger(sh) || sheetMapped(sh))) return null;
  return (await db.q('SELECT id FROM bookings WHERE ' + pendingSql(sheetLedger(sh)) + " AND status = 'done' LIMIT 300", pendingSpan(now))).map(r => r.id);
}
async function sheetPush(db, cfg, bookings, opts) {
  const sh = cfg.sheet;
  if (!sh || !sh.on || !sheetOk(sh.url || '') || !bookings.length) return { skipped: true };
  const mapped = sheetMapped(sh), ledger = sheetLedger(sh), track = !(opts && opts.test) && (ledger || mapped);
  let list = bookings, remove = [], res, written = [], gone = [];
  if (ledger) {
    const items = [], dm = await effDues(db, Array.from(new Set(bookings.filter(b => b.status === 'done' && num(b.due) > 0).map(b => b.phone))));
    bookings.forEach(b => {
      if (onSheet(b)) { items.push({ op: 'put', b: ledgerB(cfg, b, dm[b.id]) }); written.push(b); }
      else if (b.synced != null || (opts && (opts.wasDone || opts.test))) { items.push({ op: 'del', b: ledgerB(cfg, b) }); gone.push(b); }
    });
    if (!items.length) return { skipped: true };
    res = await sheetPost(db, sh, { v: 3, items: opts && opts.test ? items.map(i => Object.assign(i, { op: 'test' })) : items }, items.length);
  } else {
    if (mapped) { list = bookings.filter(b => b.status === 'done'); if (opts && opts.wasDone) remove = bookings.filter(b => b.status !== 'done').map(b => b.id); if (!list.length && !remove.length) return { skipped: true }; }
    const payload = mapped ? { v: 2, tab: sh.tab || '', key: sh.map.indexOf('id'), rows: list.map(b => sheetRow(cfg, b)), remove } : { rows: list.map(b => sheetRow(cfg, b)), head: SHEET_LEGACY_HEAD, key: 0 };
    res = await sheetPost(db, sh, payload, list.length);
    written = list; gone = bookings.filter(b => remove.includes(b.id));
  }
  if (res.ok && track && !(bookings.length > 1 && /skipped/i.test(res.info || ''))) {   // a partly refused batch is not marked: each row is then sent on its own
    try { for (const b of written) await db.q('UPDATE bookings SET synced = $2 WHERE id = $1', [b.id, b.updated]); for (const b of gone) await db.q('UPDATE bookings SET synced = NULL WHERE id = $1', [b.id]); } catch (e) { /* the next resync repairs it */ }
  }
  return res;
}
/* A booking that is deleted from the app (undo of "Add booking") must leave the sheet too — remembered here until the sheet confirms. */
async function goneList(db) { const r = await db.q("SELECT v FROM kv WHERE k = 'sheet_gone'"); return r[0] ? parse(r[0].v, []) : []; }
const goneSave = (db, l) => db.q("INSERT INTO kv (k, v) VALUES ('sheet_gone', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v", [JSON.stringify(l.slice(-50))]);
async function flushGone(db, cfg) {
  const done = new Set();
  for (const b of await goneList(db)) {
    const r = await sheetPush(db, cfg, [Object.assign({}, b, { status: 'cancelled', attended: 0 })], { wasDone: true });
    if (r.ok || r.skipped) done.add(b.id); else if (/reach/i.test(r.err || '')) break;
  }
  if (done.size) await goneSave(db, (await goneList(db)).filter(b => !done.has(b.id)));   // re-read: an undo may have added one meanwhile
}
/* One writer at a time across every server instance: a short lease held in the database. Fifty people pressing "collected"
   together become a few grouped calls to the script, never fifty calls queuing on Google's lock. */
async function takeLease(db) {
  const now = Date.now(), v = (now + 90000) + ':' + Math.random().toString(36).slice(2, 10);
  const r = await db.q("INSERT INTO kv (k, v) VALUES ('sheet_lease', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v WHERE split_part(kv.v, ':', 1)::bigint < $2 RETURNING k", [v, now]);
  return r.length ? v : null;
}
const freeLease = (db, v) => db.q("UPDATE kv SET v = '0:' WHERE k = 'sheet_lease' AND v = $1", [v]);
const BATCH = 15;
/* Send whatever the sheet has not received yet, several rows per call. A group with a refused row is re-sent one by one, so that row never holds up the others. */
async function sheetResync(db, cfg, now, budgetMs) {
  const sh = cfg.sheet;
  if (!sh || !sh.on || !sheetOk(sh.url || '') || !(sheetLedger(sh) || sheetMapped(sh))) return { skipped: true, pending: 0 };
  const lease = await takeLease(db);
  if (!lease) return { busy: true, sent: 0, pending: await sheetPending(db, cfg, now), error: null };
  let sent = 0, err = null, errCurrent = false;
  try {
    await flushGone(db, cfg);
    const until = Date.now() + (budgetMs || 25000);
    const todo = (await db.q('SELECT ' + BK + ' FROM bookings WHERE ' + pendingSql(sheetLedger(sh)) + ' ORDER BY day, start_min LIMIT 300', pendingSpan(now))).map(rowOut);
    const failed = (r, b) => { err = r.err || 'The sheet did not accept it.'; if (b.date >= now.date) errCurrent = true; };
    const down = r => /reach/i.test(r.err || '');
    for (let i = 0; i < todo.length && Date.now() < until; i += BATCH) {
      const batch = todo.slice(i, i + BATCH), r = await sheetPush(db, cfg, batch, { wasDone: true });
      if (r.skipped) break;
      if (r.ok && !/skipped/i.test(r.info || '')) { sent += batch.length; continue; }
      if (!r.ok && (down(r) || batch.length === 1)) { failed(r, batch[0]); if (down(r)) break; continue; }
      for (const b of batch) {
        if (Date.now() >= until) break;
        const one = await sheetPush(db, cfg, [b], { wasDone: true });
        if (one.ok) sent++; else if (!one.skipped) { failed(one, b); if (down(one)) break; }
      }
    }
    if (err) await db.q("INSERT INTO kv (k, v) VALUES ('sheet_status', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v", [JSON.stringify({ at: Date.now(), ok: false, err, n: 1 })]);
  } finally { await freeLease(db, lease); }
  return { sent, pending: await sheetPending(db, cfg, now), error: err, fresh: errCurrent };   // counted after letting go, so nothing that arrived meanwhile is missed
}
/* The server keeps the sheet up to date by itself — after every change, once a minute while anyone has the app open, and nightly.
   It does not depend on the owner's phone staying on or the owner screen staying open. */
let lastSync = 0;
async function syncNow() {
  try {
    const db = getDb(); await ensure(db);
    const until = Date.now() + 25000; let idle = 0;
    while (Date.now() < until) {
      lastSync = Date.now();
      const r = await sheetResync(db, await getConfig(db, true), istNow(), until - Date.now());
      if (r.skipped || r.busy || !r.pending) break;                 // all written, or another instance is writing
      if (!r.sent && (r.error || ++idle > 1)) break;                // no progress: try again on the next kick
    }
  } catch (e) { console.error('sheet sync', e && e.message); }
}
function kickSync(force) {
  if (!force && Date.now() - lastSync < 60000) return;
  lastSync = Date.now();
  const p = syncNow(); try { waitUntil(p); } catch (e) { /* not on Vercel: it simply runs */ }
}
async function sheetPost(db, sh, payload, n) {
  const out = { at: Date.now(), ok: false, n };
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), payload.v === 3 && n > 3 ? 30000 : 20000);
    const res = await fetch(sh.url, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl.signal, redirect: 'follow' });
    clearTimeout(t); const txt = (await res.text()).trim().slice(0, 240);
    out.ok = res.ok && /^ok/i.test(txt); if (!out.ok) out.err = res.ok ? (payload.v === 3 && /^err:/i.test(txt) ? txt.replace(/^err:\s*/i, '') : /tab/i.test(txt) ? txt : 'The sheet script answered, but not “ok”. Re-copy the latest script, then Deploy → Manage deployments → Edit → New version.') : 'The sheet script returned an error (' + res.status + ').';
    if (out.ok && payload.v === 3) out.info = txt;
  } catch (e) { out.err = 'Could not reach the sheet script.'; }
  try { await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', ['sheet_status', JSON.stringify(out)]); } catch (e) { /* ignore */ }
  return out;
}
/* Read the owner's sheet: its tabs, its header row and a few sample rows — the first step of mapping. Read-only. */
async function sheetRead(url, tab) {
  if (!sheetOk(url)) return { error: 'That does not look like a Google Apps Script web-app link (it starts with https://script.google.com/macros/s/…).' };
  let d;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    const res = await fetch(url + '?tab=' + encodeURIComponent(tab || ''), { signal: ctl.signal, redirect: 'follow' }); clearTimeout(t);
    const txt = await res.text(); try { d = JSON.parse(txt); } catch (e) { d = null; }
  } catch (e) { return { error: 'Could not reach the sheet script just now. Try again in a moment.' }; }
  if (d && d.ledger) return { ledger: true, tabs: (Array.isArray(d.tabs) ? d.tabs : []).slice(0, 40).map(x => cleanText(x, 80)), stylists: (Array.isArray(d.stylists) ? d.stylists : []).slice(0, 12).map(x => cleanText(x, 40)), ok: !!d.ok };
  if (!d || !Array.isArray(d.head)) return { error: 'The sheet script did not send its columns. Copy the latest script (it now reads your column names), then Deploy → Manage deployments → Edit → New version, and press “Read my sheet” again.' };
  if (d.error) return { error: String(d.error).slice(0, 160) };
  const head = d.head.map(h => cleanText(h, 60)); if (!head.some(Boolean)) return { error: 'Row 1 of that tab is empty. Type your column names in row 1 first (for example Date, Customer, Service, Amount), then try again.' };
  const map = sheetAutoMap(head), di = map.indexOf('date'), ti = map.indexOf('time'), sample = (Array.isArray(d.sample) ? d.sample : []).slice(0, 3).map(r => (Array.isArray(r) ? r : []).map(c => cleanText(c, 40)));
  return { tab: cleanText(d.tab, 80), tabs: (Array.isArray(d.tabs) ? d.tabs : []).slice(0, 30).map(x => cleanText(x, 80)), head, rows: num(d.rows), sample, map, datefmt: di >= 0 && sample[0] ? sheetDetect(sample[0][di], 'date') : 'iso', timefmt: ti >= 0 && sample[0] ? sheetDetect(sample[0][ti], 'time') : '12' };
}

/* PIN guard: after 10 wrong tries from one network address a PIN area locks for 15 minutes (stops PIN guessing). Returns a Response to send, or null when the PIN is right. */
async function pinGate(db, request, now, header, expected, prefix) {
  const ip = String(request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || 'x').trim().slice(0, 45), fk = prefix + ip;
  const fr = await db.q('SELECT v FROM kv WHERE k = $1', [fk]), rec = fr[0] ? parse(fr[0].v, null) : null, live = rec && now.ms - rec.t < 900000 ? rec : null;
  if (live && live.n >= 10) return fail('Too many wrong PINs. Please wait a few minutes and try again.', 429);
  if ((request.headers.get(header) || '') !== expected) {
    await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', [fk, JSON.stringify({ n: (live ? live.n : 0) + 1, t: now.ms })]);
    return fail('Wrong PIN', 401);
  }
  if (rec) await db.q('DELETE FROM kv WHERE k = $1', [fk]);
  return null;
}


/* Per-stylist private links: each stylist has a long random token (kv 'stoken': {staffId: token}). The token alone decides whose bookings are served — the client can never choose another stylist. */
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(20)));
async function stTokens(db, cfg, create) {
  const rows = await db.q("SELECT v FROM kv WHERE k = 'stoken'"), m = rows[0] ? parse(rows[0].v, {}) : {}; let ch = false;
  if (create) cfg.staff.forEach(s => { if (!m[s.id]) { m[s.id] = newToken(); ch = true; } });
  if (ch) await db.q("INSERT INTO kv (k, v) VALUES ('stoken', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v", [JSON.stringify(m)]);
  return m;
}
async function stylistOf(db, cfg, request, now) {
  const tok = String(request.headers.get('x-st') || ''), ip = String(request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || 'x').trim().slice(0, 45), fk = 'sf:' + ip;
  const fr = await db.q('SELECT v FROM kv WHERE k = $1', [fk]), rec = fr[0] ? parse(fr[0].v, null) : null, live = rec && now.ms - rec.t < 900000 ? rec : null;
  if (live && live.n >= 10) return { err: fail('Too many wrong attempts. Please wait a few minutes.', 429) };
  const m = await stTokens(db, cfg, false), id = tok.length >= 30 ? Object.keys(m).find(k => m[k] === tok) : '', st = id ? cfg.staff.find(x => x.id === id) : null;
  if (!st) { await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', [fk, JSON.stringify({ n: (live ? live.n : 0) + 1, t: now.ms })]); return { err: fail('This link is no longer valid. Ask the owner for your new link.', 401) }; }
  return { st };
}


/* Stylists may mark a visit any time 10:30 AM – 9 PM on its own day (auto-cancel 30 min after the time still applies). Returns 0 when open. */
const attendWait = (b, now) => (b.day === now.date && now.min >= WIN_OPEN && now.min <= WIN_CLOSE) ? 0 : 1;


/* The salon's distributors (brand -> who supplies it). Seeded once; the owner can edit them. */
async function seedInv(db) {
  if ((await db.q("SELECT 1 AS x FROM kv WHERE k = 'inv_seed'")).length) return;
  const D = [['Swastik Agencies', "L'Oréal"], ['Calista Beauty Products', "L'Oréal, O3"], ['Mhathre Agencies', 'Schwarzkopf'], ['Shivam Inc', 'Vedic Line'], ['IGM Enterprises', 'Raaga'], ['Beauty Bazaar', 'Beauty Products']];
  await tx(db, D.map((d, i) => ['INSERT INTO dists (id, name, brands, opening, created) VALUES ($1,$2,$3,0,$4) ON CONFLICT (id) DO NOTHING', ['d' + (i + 1), d[0], d[1], Date.now()]]).concat([["INSERT INTO kv (k, v) VALUES ('inv_seed', '1') ON CONFLICT (k) DO NOTHING"]]));
}
async function invState(db) {
  const used = {}, month = istNow().date.slice(0, 7);
  (await db.q('SELECT colour FROM bookings WHERE colour IS NOT NULL AND day >= $1 AND day <= $2', [month + '-01', month + '-31'])).forEach(r => (((parse(r.colour, null) || {}).lines) || []).forEach(l => { used[l.id] = (used[l.id] || 0) + l.qty; }));
  const [dists, items, bills, pays] = await Promise.all([db.q('SELECT id, name, brands, opening FROM dists ORDER BY name'), db.q('SELECT id, name, brand, unit, stock, min, dist FROM inv_items ORDER BY brand, name'), db.q('SELECT id, dist, inv_no, day, amount, lines, note, created FROM inv_bills ORDER BY day DESC, created DESC LIMIT 2000'), db.q('SELECT id, dist, day, amount, bill_id, note, created FROM inv_pay ORDER BY day DESC, created DESC LIMIT 4000')]);
  return { used, dists: dists.map(d => ({ id: d.id, name: d.name, brands: d.brands || '', opening: num(d.opening) })), items: items.map(i => ({ id: i.id, name: i.name, brand: i.brand || '', unit: i.unit || 'pcs', stock: Number(i.stock) || 0, min: Number(i.min) || 0, dist: i.dist || '' })),
    bills: bills.map(b => ({ id: b.id, dist: b.dist, no: b.inv_no || '', day: b.day, amount: num(b.amount), lines: parse(b.lines, []), note: b.note || '', at: num(b.created) })), pays: pays.map(p => ({ id: p.id, dist: p.dist, day: p.day, amount: num(p.amount), bill: p.bill_id || '', note: p.note || '', at: num(p.created) })) };
}
async function invOp(db, body) {
  const op = String(body.op || ''), now = Date.now(), nid = p => p + hex(crypto.getRandomValues(new Uint8Array(5))), rs = v => Math.round(Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')) || 0), amt = v => Math.max(0, rs(v)), tooBig = n => n > 100000000, qty = v => Math.min(1000000, Math.max(0, Math.round((Number(v) || 0) * 100) / 100)), txt = (v, n) => cleanText(v, n || 60);
  const dayOk = v => validDate(String(v || '')) ? String(v) : null;
  if (op === 'item.save') {
    const id = String(body.id || '') || nid('i'), name = txt(body.name, 60); if (name.length < 2) return fail('Give the item a name.');
    await db.q("INSERT INTO inv_items (id, name, brand, unit, stock, min, dist, created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, brand = EXCLUDED.brand, unit = EXCLUDED.unit, stock = EXCLUDED.stock, min = EXCLUDED.min, dist = EXCLUDED.dist", [id, name, txt(body.brand, 40), txt(body.unit, 12) || 'pcs', qty(body.stock), qty(body.min), txt(body.dist, 20), now]);
  } else if (op === 'item.del') await db.q('DELETE FROM inv_items WHERE id = $1', [String(body.id || '')]);
  else if (op === 'item.adj') await db.q('UPDATE inv_items SET stock = GREATEST(0, stock + $2) WHERE id = $1', [String(body.id || ''), Math.max(-100000, Math.min(100000, Number(body.delta) || 0))]);
  else if (op === 'dist.save') {
    const id = String(body.id || '') || nid('d'), name = txt(body.name, 60); if (name.length < 2) return fail('Give the distributor a name.');
    await db.q("INSERT INTO dists (id, name, brands, opening, created) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, brands = EXCLUDED.brands, opening = EXCLUDED.opening", [id, name, txt(body.brands, 80), Math.max(-100000000, Math.min(100000000, rs(body.opening))), now]);
  } else if (op === 'dist.del') {
    const id = String(body.id || ''), n = await db.q('SELECT (SELECT COUNT(*) FROM inv_bills WHERE dist = $1) + (SELECT COUNT(*) FROM inv_pay WHERE dist = $1) AS n', [id]);
    if (num(n[0] && n[0].n)) return fail('This distributor has bills or payments, so it can’t be deleted.', 409);
    await db.q('DELETE FROM dists WHERE id = $1', [id]);
  } else if (op === 'bill.add') {
    const dist = String(body.dist || ''), day = dayOk(body.day), amount = amt(body.amount); if (!(await db.q('SELECT 1 AS x FROM dists WHERE id = $1', [dist])).length) return fail('Choose a distributor.');
    if (!day) return fail('Pick the invoice date.'); if (!amount) return fail('Enter the invoice amount.'); if (tooBig(amount)) return fail('That amount is above ₹10 crore. Please check it.');
    const lines = (Array.isArray(body.lines) ? body.lines : []).slice(0, 60).map(l => ({ item: String(l.item || ''), qty: qty(l.qty) })).filter(l => l.item && l.qty > 0), id = nid('b');
    const st = [['INSERT INTO inv_bills (id, dist, inv_no, day, amount, lines, note, created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, dist, txt(body.no, 30), day, amount, JSON.stringify(lines), txt(body.note, 80), now]]];
    lines.forEach(l => st.push(['UPDATE inv_items SET stock = stock + $2 WHERE id = $1', [l.item, l.qty]]));
    if (body.paid) st.push(['INSERT INTO inv_pay (id, dist, day, amount, bill_id, note, created) VALUES ($1,$2,$3,$4,$5,$6,$7)', [nid('p'), dist, dayOk(body.paidOn) || day, amount, id, 'Invoice ' + txt(body.no, 30), now]]);
    await tx(db, st);
  } else if (op === 'bill.del') {
    const id = String(body.id || ''), b = (await db.q('SELECT lines FROM inv_bills WHERE id = $1', [id]))[0]; if (!b) return fail('Bill not found.', 404);
    const st = parse(b.lines, []).map(l => ['UPDATE inv_items SET stock = GREATEST(0, stock - $2) WHERE id = $1', [l.item, Number(l.qty) || 0]]);
    st.push(['DELETE FROM inv_pay WHERE bill_id = $1', [id]], ['DELETE FROM inv_bills WHERE id = $1', [id]]); await tx(db, st);
  } else if (op === 'bill.pay') {
    const id = String(body.id || ''), b = (await db.q('SELECT dist, inv_no, amount FROM inv_bills WHERE id = $1', [id]))[0]; if (!b) return fail('Bill not found.', 404);
    if ((await db.q('SELECT 1 AS x FROM inv_pay WHERE bill_id = $1', [id])).length) return fail('Already marked paid.', 409);
    await db.q('INSERT INTO inv_pay (id, dist, day, amount, bill_id, note, created) VALUES ($1,$2,$3,$4,$5,$6,$7)', [nid('p'), b.dist, dayOk(body.day) || istNow().date, num(b.amount), id, 'Invoice ' + (b.inv_no || ''), now]);
  } else if (op === 'bill.unpay') await db.q('DELETE FROM inv_pay WHERE bill_id = $1', [String(body.id || '')]);
  else if (op === 'pay.add') {
    const dist = String(body.dist || ''), day = dayOk(body.day), amount = amt(body.amount); if (!(await db.q('SELECT 1 AS x FROM dists WHERE id = $1', [dist])).length) return fail('Choose a distributor.'); if (!day || !amount) return fail('Enter the date and amount paid.'); if (tooBig(amount)) return fail('That amount is above ₹10 crore. Please check it.');
    await db.q('INSERT INTO inv_pay (id, dist, day, amount, bill_id, note, created) VALUES ($1,$2,$3,$4,$5,$6,$7)', [nid('p'), dist, day, amount, '', txt(body.note, 80) || 'Payment on account', now]);
  } else if (op === 'bill.edit' || op === 'pay.edit') {
    const bill = op === 'bill.edit', id = String(body.id || ''), day = dayOk(body.day), amount = amt(body.amount);
    if (!day || !amount) return fail('Enter the date and amount.'); if (tooBig(amount)) return fail('That amount is above ₹10 crore. Please check it.');
    const r = bill ? await db.q('UPDATE inv_bills SET inv_no = $2, day = $3, amount = $4 WHERE id = $1 RETURNING id', [id, txt(body.no, 30), day, amount]) : await db.q('UPDATE inv_pay SET day = $2, amount = $3, note = $4 WHERE id = $1 RETURNING id', [id, day, amount, txt(body.note, 80)]);
    if (!r.length) return fail('This entry was already deleted.', 404);
  } else if (op === 'pay.del') await db.q('DELETE FROM inv_pay WHERE id = $1', [String(body.id || '')]);
  else return fail('Unknown action.');
  return json(await invState(db));
}


/* ---------- holidays, leave and attendance ---------- */
const WIN_OPEN = 630, WIN_CLOSE = 1260;   // stylists mark visits and presence 10:30 AM – 9 PM on the day
const dowOf = d => new Date(d + 'T00:00:00Z').getUTCDay();
const closedOn = (cfg, d) => (cfg.salon.closedDays || [1]).includes(dowOf(d));
const daySpan = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 370; d = addDays(d, 1)) out.push(d); return out; };
const dayWeight = (cfg, d) => { const f = (cfg.salon.festivals || []).find(x => x.date === d); if (f) return f.days; const w = dowOf(d); return (w === 0 || w === 6) ? (cfg.salon.weekendDays || 1) : 1; };
const leaveOut = r => ({ id: r.id, staff: r.staff, from: r.from_day, to: r.to_day, reason: r.reason || '', status: r.status });
async function leavesOf(db, staff) { return (await db.q('SELECT * FROM leaves WHERE staff = $1 ORDER BY from_day DESC LIMIT 200', [staff])).map(leaveOut); }
const onLeave = (list, d) => list.some(l => l.status === 'approved' && l.from <= d && l.to >= d);
async function attStart(db, now) { const r = await db.q("SELECT v FROM kv WHERE k = 'att_start'"); if (r[0]) return String(r[0].v); await db.q("INSERT INTO kv (k, v) VALUES ('att_start', $1) ON CONFLICT (k) DO NOTHING", [now.date]); return now.date; }
/* One stylist's month. Approved leave uses the free quota first; leave beyond it, and any working day not marked present, is cut. Festival (and optionally weekend) days count more. */
async function attSummary(db, cfg, st, month, now) {
  const start = await attStart(db, now), leaves = (await leavesOf(db, st.id)).filter(l => l.status === 'approved');
  const marks = {}; (await db.q('SELECT day, state FROM attend WHERE staff = $1 AND day >= $2 AND day <= $3', [st.id, month + '-01', month + '-31'])).forEach(r => { marks[r.day] = r.state; });
  const per = cfg.salon.leavePer === 'year' ? 'year' : 'month', free = cfg.salon.leaveFree != null ? cfg.salon.leaveFree : 2;
  const leaveDays = new Set(); leaves.forEach(l => daySpan(l.from, l.to).forEach(d => { if (!closedOn(cfg, d) && marks[d] !== 'present') leaveDays.add(d); }));
  let used = 0; const extra = {};
  Array.from(leaveDays).filter(d => per === 'year' ? d.slice(0, 4) === month.slice(0, 4) && d.slice(0, 7) <= month : d.slice(0, 7) === month).sort().forEach(d => { const w = dayWeight(cfg, d), ok = Math.max(0, Math.min(w, free - used)); used += ok; extra[d] = w - ok; });
  const days = []; let present = 0, absent = 0, leave = 0, cutDays = 0;
  daySpan(month + '-01', addDays(month + '-01', 31)).filter(d => d.slice(0, 7) === month).forEach(d => {
    let state = '', cut = 0;
    if (closedOn(cfg, d)) state = 'closed';
    else if (marks[d] === 'present') { state = 'present'; present++; }
    else if (leaveDays.has(d)) { state = 'leave'; leave++; cut = extra[d] || 0; }
    else if (marks[d] === 'absent' || (d < now.date && d >= start)) { state = 'absent'; absent++; cut = dayWeight(cfg, d); }
    cutDays += cut; days.push({ date: d, state, cut, weight: dayWeight(cfg, d) });
  });
  return { month, present, absent, leave, cutDays, cutAmt: cutDays * (st.cut || 0), salary: st.salary || 0, perDay: st.cut || 0, freeUsed: used, free, per, days };
}
/* An approved leave blocks that stylist's whole day(s), so customers cannot book them. */
async function leaveBlocks(db, cfg, l, on) {
  await db.q("DELETE FROM blocks WHERE id LIKE $1", ['lv:' + l.id + ':%']);
  if (!on) return;
  const { open, close } = cfg.salon, stmts = [];
  daySpan(l.from, l.to).forEach(d => { stmts.push(['DELETE FROM blocks WHERE staff = $1 AND day = $2', [l.staff, d]]); stmts.push(['INSERT INTO blocks (id, staff, day, start_min, end_min, created) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING', ['lv:' + l.id + ':' + d, l.staff, d, open, close, Date.now()]]); });
  await tx(db, stmts);
}
function newLeave(body, staff, now, status) {
  const from = String(body.from || ''), to = String(body.to || body.from || '');
  if (!validDate(from) || !validDate(to) || to < from) return { err: 'Pick the first and last day of the leave.' };
  if (from < addDays(now.date, status === 'approved' ? -60 : 0) || to > addDays(now.date, 366) || daySpan(from, to).length > 120) return { err: 'That date range is not allowed.' };
  return { l: { id: newId(), staff, from, to, reason: cleanText(body.reason, 120), status } };
}
const saveLeave = (db, l) => db.q('INSERT INTO leaves (id, staff, from_day, to_day, reason, status, created) VALUES ($1,$2,$3,$4,$5,$6,$7)', [l.id, l.staff, l.from, l.to, l.reason, l.status, Date.now()]);
const clashCount = async (db, l) => num((await db.q("SELECT COUNT(*) AS n FROM bookings WHERE COALESCE(staff, pref) = $1 AND status IN ('new','confirmed') AND day >= $2 AND day <= $3", [l.staff, l.from, l.to]))[0].n);
/* ---------- reviews: open to anyone, the owner can add or delete ---------- */
const reviewRows = async (db, n) => (await db.q('SELECT id, name, stars, body, src, created FROM reviews ORDER BY created DESC LIMIT ' + n)).map(r => ({ id: r.id, name: r.name, stars: num(r.stars), text: r.body || '', salon: r.src === 'owner', created: num(r.created) }));
async function addReview(db, body, src) {
  const name = cleanText(body.name, 30), text = cleanText(body.text, 400), stars = Math.round(+body.stars);
  if (name.length < 2) return 'Please enter your name.';
  if (!(stars >= 1 && stars <= 5)) return 'Tap a star rating.';
  await db.q('INSERT INTO reviews (id, name, stars, body, src, booking_id, created) VALUES ($1,$2,$3,$4,$5,$6,$7)', [newId(), name, stars, text, src, cleanText(body.booking, 12), Date.now()]);
  return '';
}


/* Every shade is a stock item (counted in tubes). Seeded once, with count 0 until the owner enters what is on the shelf. */
async function seedShades(db) {
  if ((await db.q("SELECT 1 AS x FROM kv WHERE k = 'shade_seed'")).length) return;
  const stmts = [];
  SHADE_RANGES.forEach(r => r.nos.forEach(no => stmts.push(['INSERT INTO inv_items (id, name, brand, unit, stock, min, dist, created) VALUES ($1,$2,$3,$4,0,0,$5,$6) ON CONFLICT (id) DO NOTHING', [shadeId(r.id, no), r.name + ' ' + no, r.brand + ' · ' + r.name, 'tube', r.brand === 'Schwarzkopf' ? 'd3' : '', Date.now()]])));
  stmts.push(["INSERT INTO kv (k, v) VALUES ('shade_seed', '1') ON CONFLICT (k) DO NOTHING"]);
  await tx(db, stmts);
}
const SHADE_IDS = new Set(SHADE_RANGES.flatMap(r => r.nos.map(no => shadeId(r.id, no))));
/* Record the shades + volume used on a visit and take the tubes off stock. Editing puts the earlier tubes back first. */
async function saveColour(db, bookingId, body) {
  const r = (await db.q('SELECT colour, updated FROM bookings WHERE id = $1', [bookingId]))[0]; if (!r) return fail('Booking not found.', 404);
  const want = new Map();
  (Array.isArray(body.lines) ? body.lines : []).slice(0, 12).forEach(l => { const id = String((l && l.id) || ''), qty = Math.round((Number(l && l.qty) || 0) * 4) / 4; if (SHADE_IDS.has(id) && qty > 0) want.set(id, Math.min(10, qty)); });
  const vol = VOLUMES.includes(String(body.vol)) ? String(body.vol) : '';
  const old = r.colour ? parse(r.colour, null) : null, have = new Map();
  ((old && old.lines) || []).forEach(l => have.set(l.id, l.took || 0));
  const ids = Array.from(new Set([...want.keys(), ...have.keys()])), stock = new Map();
  if (ids.length) (await db.q('SELECT id, stock FROM inv_items WHERE id = ANY($1::text[])', [ids])).forEach(x => stock.set(x.id, Number(x.stock) || 0));
  const stmts = [], lines = [];
  ids.forEach(id => {
    if (!stock.has(id)) { if (want.has(id)) lines.push({ id, qty: want.get(id), took: 0 }); return; }
    const back = stock.get(id) + (have.get(id) || 0), took = want.has(id) ? Math.min(back, want.get(id)) : 0;
    if (want.has(id)) lines.push({ id, qty: want.get(id), took });
    if (back - took !== stock.get(id)) stmts.push(['UPDATE inv_items SET stock = $2 WHERE id = $1', [id, back - took]]);
  });
  lines.sort((a, b) => Array.from(want.keys()).indexOf(a.id) - Array.from(want.keys()).indexOf(b.id));
  const colour = lines.length || vol ? { lines, vol } : null;
  const at = Date.now();
  stmts.push(['UPDATE bookings SET colour = $2, updated = $3 WHERE id = $1', [bookingId, colour ? JSON.stringify(colour) : null, at]]);
  stmts.push(['UPDATE undo_log SET stamp = $3 WHERE ref = $1 AND stamp = $2 AND undone = 0', [bookingId, num(r.updated), at]]);   // recording colour must not block the owner's undo
  await tx(db, stmts);
  return json({ ok: true, colour });
}

/* A confirmed booking that the team has not marked (attended / not attended) 30 minutes after its start time is cancelled automatically (attended = 3 tells the owner why). */
const AUTO_GRACE = 30; let lastSweep = 0;
async function autoCancelStale(db, now) {
  const t = Date.now(); if (t - lastSweep < 15000) return; lastSweep = t;
  try { await db.q("UPDATE bookings SET status='cancelled', attended=3, updated=$1 WHERE status='confirmed' AND COALESCE(attended,0)=0 AND day >= $2 AND (day < $3 OR (day = $3 AND start_min + $4 <= $5))", [t, addDays(now.date, -1), now.date, AUTO_GRACE, now.min]); } catch (e) { console.error("sweep", e.message); }
}
/* ---------- router ---------- */
async function handle(request) {
  const url = new URL(request.url), method = request.method;
  let path = url.searchParams.get('route'); path = '/api/' + (path != null ? path : url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+/, '');
  if (path === '/api/app-manifest') {   // the stylist's own home-screen app opens their own private link
    const t = String(url.searchParams.get('t') || ''); if (!/^[0-9a-f]{30,64}$/.test(t)) return fail('Not found.', 404);
    const icons = [192, 512].flatMap(s => ['any', 'maskable'].map(purpose => ({ src: '/icons/team-' + s + '.png', sizes: s + 'x' + s, type: 'image/png', purpose })));
    return new Response(JSON.stringify({ id: '/s/' + t, name: 'Look Revived Team', short_name: 'LR Team', start_url: '/s/' + t, scope: '/s/' + t, display: 'standalone', background_color: '#F4EBE2', theme_color: '#2B1A15', icons }), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-store' } });
  }
  const db = getDb(); await ensure(db);
  const cfg = await getConfig(db, path.startsWith('/api/owner/')), now = istNow();
  let body = {};
  if (method === 'POST') { try { body = await request.json(); } catch (e) { return fail('Bad request.'); } }
  const q = k => url.searchParams.get(k);

  if (path === '/api/config') return json({ config: publicConfig(cfg), now }, 200, 'public, s-maxage=8, stale-while-revalidate=20');
  if (path === '/api/card/img') {
    const r = await db.q('SELECT img, thumb FROM cards WHERE id = $1', [String(q('id') || '').slice(0, 24)]);
    if (!r[0]) return new Response('Not found', { status: 404 });
    const bin = atob((q('t') && r[0].thumb) ? r[0].thumb : r[0].img), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Response(u8, { status: 200, headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
  }
  if (path === '/api/card/page') {
    const id = String(q('id') || '').slice(0, 24), r = await db.q('SELECT id, name, title, review FROM cards WHERE id = $1', [id]), origin = url.origin, salon = (cfg.salon || {}).name || 'Look Revived';
    const page = (status, inner, head) => new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' + head + '<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(120% 80% at 50% 0,#3a2620,#120d12 60%);color:#f4ead8;font:500 16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:grid;place-items:center;padding:20px}main{width:100%;max-width:440px;text-align:center}img{width:100%;height:auto;border-radius:22px;display:block;box-shadow:0 0 0 1.5px rgba(233,196,122,.55),0 40px 80px -24px #000,0 0 90px -30px rgba(233,196,122,.5);animation:in .7s ease both}@keyframes in{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}h1{font:600 22px Georgia,serif;margin:18px 0 4px}p{margin:6px 0 16px;color:#d9c9b0}.b{display:flex;flex-direction:column;gap:10px;margin:18px 0}a.btn{display:block;padding:14px 18px;border-radius:14px;text-decoration:none;font-weight:800;background:#e9c47a;color:#2a1a10}a.btn.g{background:transparent;color:#f4ead8;border:1.5px solid #6b5645}small{color:#9d8c78}.lg{height:56px;width:auto;color:#e9c47a;display:block;margin:0 auto 14px}.bf{margin:26px 0 4px;color:#9d8c78;font:600 11px system-ui;letter-spacing:.16em;text-transform:uppercase}.bf b{display:block;color:#d9c9b0;font:600 15px Georgia,serif;letter-spacing:.02em;text-transform:none;margin-bottom:2px}</style></head><body><main><svg class="lg" viewBox="0 0 681 775" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + LOGO_D + '"/></svg>' + inner + '<div class="bf"><b>' + escH(salon) + '</b>Where Beauty Meets Trend</div></main></body></html>', { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' } });
    if (!r[0]) return page(404, '<h1>This card isn’t available</h1><p>The link may be wrong or the card was removed.</p><a class="btn" href="' + escH(origin) + '/">Visit ' + escH(salon) + '</a>', '<title>' + escH(salon) + '</title>');
    const c = r[0], imgUrl = origin + '/api/card/img?id=' + escH(c.id), ogUrl = imgUrl + '&amp;t=1', t = escH(c.name || 'A glow-up') + '’s glow-up at ' + escH(salon), rv = (cfg.salon || {}).review;
    return page(200, '<img src="' + imgUrl + '" alt="' + t + '"><h1>' + escH(c.title || 'Achievement unlocked') + '</h1>' + (c.review ? '<p>' + escH(c.review) + '</p>' : '') +
      '<div class="b"><a class="btn" href="' + escH(origin) + '/">Book your glow-up</a>' + (rv && /^https?:\/\//.test(rv) ? '<a class="btn g" href="' + escH(rv) + '" rel="noopener">Leave us a Google review</a>' : '') + '<a class="btn g" href="' + imgUrl + '" download="glow-up.jpg">Save image</a></div><small>' + escH(salon) + '</small>',
      '<title>' + t + '</title><meta property="og:type" content="website"><meta property="og:title" content="' + t + '"><meta property="og:description" content="' + escH(c.review || 'Achievement unlocked ✨') + '"><meta property="og:image" content="' + ogUrl + '"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="480"><meta property="og:image:height" content="600"><meta name="twitter:card" content="summary_large_image">');
  }
  if (path === '/api/wallet') {
    const none = status => json({ status, coins: 0, passUntil: null, earned: 0, due: 0, dues: [], history: [] });
    const ph = cleanPhone(q('phone')); if (ph.length !== 10) return none('none');
    const acct = await getAcct(db, ph);
    if (!acct) return none(await hasHistory(db, ph) ? 'claim' : 'new');
    const pin = request.headers.get('x-wpin') || ''; if (!pin) return none('locked');
    const v = await verifyPin(db, acct, pin, now); if (!v.ok) return pinFail(v);
    const w = await wallet(db, ph, now.date);
    const rows = await db.q("SELECT id, day, items, coins_used, earned, status, pass_buy FROM bookings WHERE phone = $1 AND status IN ('new','confirmed','done') ORDER BY created DESC LIMIT 30", [ph]);
    const history = rows.map(r => ({ id: r.id, date: r.day, label: parse(r.items, []).map(i => i.name).join(' · '), status: r.status, earned: r.status === 'done' ? num(r.earned) : 0, used: num(r.coins_used), pass: !!num(r.pass_buy) })).filter(h => h.earned || h.used || h.pass);
    const dr = await db.q('SELECT id, delta, note, created FROM dues WHERE phone = $1 ORDER BY created DESC LIMIT 20', [ph]);
    const ad = await db.q('SELECT id, delta, note, created FROM coin_adj WHERE phone = $1 ORDER BY created DESC LIMIT 20', [ph]);
    return json({ status: 'ok', coins: w.coins, passUntil: w.passUntil, earned: w.earned, due: w.due, dues: dr.map(r => ({ id: r.id, delta: num(r.delta), note: r.note || '', t: num(r.created) })), adj: ad.map(r => ({ id: r.id, delta: num(r.delta), note: r.note || '', t: num(r.created) })), history });
  }
  if (path === '/api/wallet/setpin' && method === 'POST') {
    const ph = cleanPhone(body.phone); if (!/^[6-9]\d{9}$/.test(ph)) return fail('Enter a valid 10-digit mobile number.');
    if (!goodPin(body.pin)) return fail('Choose a 4-digit PIN.');
    if (await getAcct(db, ph)) return fail('exists', 409, { message: 'This number already has a wallet PIN. Enter it to open the wallet, or ask the salon to reset it.' });
    if (await hasHistory(db, ph) && !(await proofOk(db, ph, body.proof))) return fail('need_salon', 403, { message: 'For your security, please ask the salon to set your wallet PIN (show them your mobile number).' });
    await setPin(db, ph, cleanText(body.name, 40), String(body.pin), false); return json({ ok: true });
  }
  if (path === '/api/busy') {
    const from = validDate(q('from')) ? q('from') : now.date;
    const rows = await db.q("SELECT day, start_min, dur, staff, pref FROM bookings WHERE day >= $1 AND day <= $2 AND status IN ('new','confirmed')", [from, addDays(from, 9)]);
    const days = {}; rows.forEach(r => { (days[r.day] = days[r.day] || []).push({ s: num(r.start_min), e: num(r.start_min) + num(r.dur), p: r.staff || r.pref || null }); });
    (await db.q('SELECT day, start_min, end_min, staff FROM blocks WHERE day >= $1 AND day <= $2', [from, addDays(from, 9)])).forEach(r => { (days[r.day] = days[r.day] || []).push({ s: num(r.start_min), e: num(r.end_min), p: r.staff }); });
    return json({ days, now }, 200, 'public, s-maxage=3, stale-while-revalidate=6');
  }
  if (path === '/api/book' && method === 'POST') return createBooking(db, cfg, body, false);
  if (path === '/api/cron/sheet') { await syncNow(); return json({ ok: true }); }
  if (path === '/api/reviews') return json({ reviews: await reviewRows(db, 100) });
  if (path === '/api/review' && method === 'POST') {
    const ip = String(request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || 'x').trim().slice(0, 45), k = 'rv:' + ip;
    const r = (await db.q('SELECT v FROM kv WHERE k = $1', [k]))[0], rec = r ? parse(r.v, null) : null, live = rec && now.ms - rec.t < 3600000 ? rec : null;
    if (live && live.n >= 5) return fail('Too many reviews from this connection. Please try later.', 429);
    const err = await addReview(db, body, 'customer'); if (err) return fail(err);
    await db.q('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', [k, JSON.stringify({ n: (live ? live.n : 0) + 1, t: live ? live.t : now.ms })]);
    return json({ ok: true });
  }
  if (path === '/api/my') {
    const ids = (q('ids') || '').split(',').map(s => s.trim()).filter(s => /^LR-[A-Z0-9]{6}$/.test(s)).slice(0, 30);
    if (!ids.length) return json({ bookings: [], now });
    const rows = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = ANY($1::text[]) ORDER BY day DESC, start_min DESC', [ids]);
    const nm = Object.fromEntries(cfg.staff.map(s => [s.id, s.name]));
    return json({ bookings: rows.map(r => Object.assign(rowOut(r), { staffName: nm[r.staff] || null })), now });
  }
  if (path === '/api/cancel' && method === 'POST') {
    const rows = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [String(body.id || '')]); const row = rows[0];
    if (!row) return fail('Booking not found.', 404);
    if (!OPEN_STATES.includes(row.status)) return fail('This booking can no longer be cancelled.');
    const minsAway = (Date.parse(row.date + 'T00:00:00Z') - Date.parse(now.date + 'T00:00:00Z')) / 60000 + num(row.start) - now.min;
    if (minsAway < 30) return fail('too_late', 400, { message: 'Bookings can be cancelled up to 30 minutes before. Please call the salon.' });
    await db.q("UPDATE bookings SET status='cancelled', updated=$1 WHERE id=$2", [Date.now(), row.id]);
    return json({ ok: true });
  }
  if (path.startsWith('/api/me/')) {
    /* A stylist's own private page: only that stylist's bookings (today and future), names/services/times only. */
    const g = await stylistOf(db, cfg, request, now); if (g.err) return g.err;
    const me = g.st; await autoCancelStale(db, now);
    const myLeaves = await leavesOf(db, me.id), away = onLeave(myLeaves, now.date);
    if (method === 'POST' && ['/api/me/attend', '/api/me/walkin', '/api/me/block', '/api/me/extend', '/api/me/present'].includes(path) && (away || onLeave(myLeaves, String(body.date || '')))) return fail('You are on holiday that day.', 409);
    if (path === '/api/me/walkin' && closedOn(cfg, String(body.date || ''))) return fail('The salon is closed that day. Only the owner can book it.', 409);
    if (path === '/api/me/colour' && method === 'POST') {
      const r = (await db.q('SELECT status, staff, day FROM bookings WHERE id = $1', [String(body.id || '')]))[0];
      if (!r || r.staff !== me.id) return fail('Booking not found.', 404);
      if (!['confirmed', 'done'].includes(r.status) || r.day > now.date || r.day < addDays(now.date, -7)) return fail('Colour can be recorded on the day of the visit and up to 7 days after.', 409);
      return saveColour(db, String(body.id), body);
    }
    if (path === '/api/me/present' && method === 'POST') {
      if (closedOn(cfg, now.date)) return fail('The salon is closed today.', 409);
      if (now.min < WIN_OPEN || now.min > WIN_CLOSE) return fail('Attendance is open 10:30 AM – 9 PM.', 409);
      await db.q("INSERT INTO attend (staff, day, state) VALUES ($1,$2,'present') ON CONFLICT (staff, day) DO UPDATE SET state = 'present'", [me.id, now.date]);
      return json({ ok: true });
    }
    if (path === '/api/me/leave' && method === 'POST') {
      const n = newLeave(body, me.id, now, 'pending'); if (n.err) return fail(n.err);
      if (myLeaves.filter(l => l.status === 'pending').length >= 10) return fail('You already have requests waiting for the owner.', 409);
      await saveLeave(db, n.l); return json({ ok: true });
    }
    if (path === '/api/me/leave-cancel' && method === 'POST') { await db.q("DELETE FROM leaves WHERE id = $1 AND staff = $2 AND status = 'pending'", [String(body.id || ''), me.id]); return json({ ok: true }); }
    const slim = b => ({ id: b.id, name: b.name, items: (b.items || []).map(i => ({ name: i.name })), staff: b.staff, date: b.date, start: b.start, dur: b.dur, status: b.status, attended: num(b.attended), updated: b.updated, colour: b.colour });
    if (path === '/api/me/state') {
      const since = Math.max(0, Number(q('since')) || 0);
      const rows = await db.q("SELECT " + BK + " FROM bookings WHERE updated > $1 AND status <> 'new' ORDER BY updated ASC LIMIT 3000", [since]);
      const blocks = (await db.q('SELECT day AS date, start_min AS start, end_min AS "end" FROM blocks WHERE staff = $1 AND day >= $2 ORDER BY day, start_min', [me.id, addDays(now.date, -1)])).map(r => ({ date: r.date, start: num(r.start), end: num(r.end) }));
      const mo = now.date.slice(0, 7), dn = await db.q("SELECT day, collected, disp FROM bookings WHERE staff = $1 AND status = 'done' AND day >= $2 AND day <= $3", [me.id, mo + '-01', mo + '-31']);
      const sum = l => ({ rev: l.reduce((a, r) => a + num(r.collected), 0), net: l.reduce((a, r) => a + Math.max(0, num(r.collected) - num(r.disp)), 0), n: l.length }), mm = sum(dn), td = sum(dn.filter(r => r.day === now.date));
      const money = { month: mm, today: td, target: num(me.target), pct: num(me.commission), share: Math.round(mm.net * num(me.commission) / 100) };
      return json({ bookings: rows.map(rowOut).filter(b => b.staff === me.id).map(slim), staff: [{ id: me.id, name: me.name }], salon: cfg.salon.name, now, blocks, money, away, closed: closedOn(cfg, now.date), leaves: myLeaves.slice(0, 20), att: await attSummary(db, cfg, me, now.date.slice(0, 7), now), hours: { open: cfg.salon.open, close: cfg.salon.close, step: cfg.salon.step } });
    }
    if (path === '/api/me/extend' && method === 'POST') {
      /* Session running long (or finished early): lengthen / shorten this visit by 30 min. The customer calendar follows at once. */
      const r = (await db.q('SELECT id, status, staff, day, start_min, dur FROM bookings WHERE id = $1', [String(body.id || '')]))[0];
      if (!r || r.staff !== me.id) return fail('Booking not found.', 404);
      if (r.status !== 'confirmed') return fail('Only a confirmed visit can be changed.', 409);
      const step = Number(body.delta) < 0 ? -30 : 30, nd = num(r.dur) + step;
      if (nd < 30 || nd > 480) return fail(step > 0 ? 'That is the longest a visit can be.' : 'A visit is at least 30 minutes.', 409);
      const end = num(r.start_min) + nd;
      if (step > 0) {
        if (end > cfg.salon.close) return fail('That goes past closing time.', 409);
        const c1 = await db.q("SELECT 1 AS x FROM bookings WHERE day = $1 AND id <> $2 AND status IN ('new','confirmed') AND COALESCE(staff, pref) = $3 AND start_min < $4 AND start_min + dur > $5 LIMIT 1", [r.day, r.id, me.id, end, num(r.start_min) + num(r.dur)]);
        const c2 = await db.q('SELECT 1 AS x FROM blocks WHERE day = $1 AND staff = $2 AND start_min < $3 AND end_min > $4 LIMIT 1', [r.day, me.id, end, num(r.start_min) + num(r.dur)]);
        if (c1.length || c2.length) return fail('You have another customer or kept time right after — release it first.', 409);
      }
      await db.q('UPDATE bookings SET dur = $2, updated = $3 WHERE id = $1', [r.id, nd, now.ms]);
      const row = await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [r.id]); return json({ ok: true, booking: slim(rowOut(row[0])) });
    }
    if (path === '/api/me/block' && method === 'POST') {
      /* The stylist keeps a stretch of their own time (session running long, break…): customers can no longer book this stylist then. */
      const date = String(body.date || ''), { open, close } = cfg.salon, st0 = Number(body.start), len = Math.min(480, Math.max(30, Math.round(Number(body.len || 30) / 30) * 30));
      if (!validDate(date) || date < now.date || date > addDays(now.date, 30) || !Number.isInteger(st0) || st0 < open || st0 % 30 || st0 + len > close) return fail('That time is outside salon hours.');
      const clash = await db.q("SELECT 1 AS x FROM bookings WHERE day = $1 AND status IN ('new','confirmed') AND COALESCE(staff, pref) = $2 AND start_min < $3 AND start_min + dur > $4 LIMIT 1", [date, me.id, st0 + len, st0]);
      if (clash.length) return fail('You already have a customer in that time.', 409);
      const stmts = []; for (let t = st0; t < st0 + len; t += 30) stmts.push(['INSERT INTO blocks (id, staff, day, start_min, end_min, created) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING', [me.id + ':' + date + ':' + t, me.id, date, t, t + 30, now.ms]]);
      await tx(db, stmts); return json({ ok: true });
    }
    if (path === '/api/me/release' && method === 'POST') {
      const date = String(body.date || ''), st0 = Number(body.start), len = Math.min(480, Math.max(30, Math.round(Number(body.len || 30) / 30) * 30));
      if (!validDate(date) || !Number.isInteger(st0)) return fail('Bad request.');
      const stmts = []; for (let t = st0; t < st0 + len; t += 30) stmts.push(['DELETE FROM blocks WHERE id = $1 AND staff = $2', [me.id + ':' + date + ':' + t, me.id]]);
      await tx(db, stmts); return json({ ok: true });
    }
    if (path === '/api/me/walkin' && method === 'POST') {
      const res = await createBooking(db, cfg, { name: body.name, phone: body.phone, items: body.items, date: body.date, start: body.start, staff: me.id, note: 'Added by ' + me.name }, true);
      if (res.status !== 200) return res;
      const d = await res.json(); return json({ ok: true, booking: slim(d.booking) });
    }
    if (path === '/api/me/history') {
      /* a customer's earlier visits (by phone), shown only for a customer who is booked with this stylist */
      const r = (await db.q('SELECT phone, name FROM bookings WHERE id = $1 AND staff = $2', [String(q('id') || ''), me.id]))[0];
      if (!r) return fail('Booking not found.', 404);
      const rows = await db.q("SELECT day AS date, items, staff, note, drinks, colour FROM bookings WHERE phone = $1 AND status = 'done' ORDER BY day DESC, start_min DESC LIMIT 6", [r.phone]);
      const nm = id => (cfg.staff.find(x => x.id === id) || {}).name || '';
      return json({ name: r.name, visits: rows.map(x => ({ date: x.date, items: parse(x.items, []).map(i => i.name), stylist: nm(x.staff), note: x.note || '', colour: colourText(x.colour ? parse(x.colour, null) : null) })) });
    }
    if (path === '/api/me/attend' && method === 'POST') {
      const r = (await db.q('SELECT status, staff, day, start_min, attended FROM bookings WHERE id = $1', [String(body.id || '')]))[0];
      if (!r || r.staff !== me.id) return fail('Booking not found.', 404);
      const w = attendWait(r, now); if (w > 0 && !num(r.attended)) return fail('Marking is open 10:30 AM – 9 PM on the day of the appointment.', 409);
      if (r.status !== 'confirmed') return fail('This visit is already finished — the owner handles that.', 409);
      const res = await setStatus(db, cfg, { id: String(body.id), status: 'confirmed', attended: [1, 2].includes(Number(body.attended)) ? Number(body.attended) : 0 });
      if (res.status !== 200) return res;
      const d = await res.json(); return json({ ok: true, booking: slim(d.booking) });
    }
    return fail('Not found.', 404);
  }
  if (path.startsWith('/api/team/')) return fail('The shared team page is switched off. Use your personal link.', 410);
  if (false) {
    /* Team page: its own PIN, and it only ever sees names, services, times and who has arrived — never phone numbers, money or settings. */
    const bad = await pinGate(db, request, now, 'x-tpin', String(cfg.salon.teamPin || '1234'), 'tf:'); if (bad) return bad;
    await autoCancelStale(db, now);
    const slim = b => ({ id: b.id, name: b.name, items: (b.items || []).map(i => ({ name: i.name })), staff: b.staff, date: b.date, start: b.start, dur: b.dur, status: b.status, attended: num(b.attended), updated: b.updated });
    if (path === '/api/team/state') {
      const since = Math.max(0, Number(q('since')) || 0);
      const rows = await db.q("SELECT " + BK + " FROM bookings WHERE updated > $1 AND status <> 'new' ORDER BY updated ASC LIMIT 3000", [since]);
      return json({ bookings: rows.map(rowOut).map(slim), staff: cfg.staff.map(s => ({ id: s.id, name: s.name })), salon: cfg.salon.name, now });
    }
    if (path === '/api/team/attend' && method === 'POST') {
      const r = (await db.q('SELECT status FROM bookings WHERE id = $1', [String(body.id || '')]))[0];
      if (!r) return fail('Booking not found.', 404);
      if (r.status !== 'confirmed') return fail('This visit is already finished — the owner handles that.', 409);
      const res = await setStatus(db, cfg, { id: String(body.id), status: 'confirmed', attended: [1, 2].includes(Number(body.attended)) ? Number(body.attended) : 0 });
      if (res.status !== 200) return res;
      const d = await res.json(); return json({ ok: true, booking: slim(d.booking) });
    }
    return fail('Not found.', 404);
  }
  if (path.startsWith('/api/owner/')) {
    const bad = await pinGate(db, request, now, 'x-pin', String(cfg.salon.pin), 'pf:'); if (bad) return bad;
    if (path === '/api/owner/stylist-links') {
      const m = await stTokens(db, cfg, true);
      if (method === 'POST' && cfg.staff.some(s => s.id === String(body.id || ''))) { m[String(body.id)] = newToken(); await db.q("INSERT INTO kv (k, v) VALUES ('stoken', $1) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v", [JSON.stringify(m)]); }
      return json({ links: cfg.staff.map(s => ({ id: s.id, name: s.name, token: m[s.id] })) });
    }
    if (path === '/api/owner/sheet-again' && method === 'POST') {   // someone changed or deleted the row by hand: write this visit again
      const r = await db.q("UPDATE bookings SET synced = 0 WHERE id = $1 AND status = 'done' AND day >= $2 RETURNING id", [String(body.id || ''), pendingSpan(now)[0]]);
      return r.length ? json({ ok: true }) : fail('Only visits from the last 45 days can be sent again.');
    }
    if (path === '/api/owner/sheet-resync' && method === 'POST') return json(await sheetResync(db, cfg, now, 25000));
    if (path === '/api/owner/sheet-sync' && method === 'POST') {
      const r = (await db.q('SELECT ' + BK + ' FROM bookings WHERE id = $1', [String(body.id || '')]))[0]; if (!r) return fail('Booking not found.', 404);
      const res = await sheetPush(db, cfg, [rowOut(r)], { wasDone: !!body.wasDone }); return json({ ok: !res.err, error: res.err || null });
    }
    if (path === '/api/owner/inv') return method === 'POST' ? invOp(db, body) : json(await invState(db));
    if (path === '/api/owner/colour' && method === 'POST') return saveColour(db, String(body.id || ''), body);
    if (path === '/api/owner/reviews') {
      if (method === 'POST') { if (body.op === 'del') await db.q('DELETE FROM reviews WHERE id = $1', [String(body.id || '')]); else { const err = await addReview(db, body, 'owner'); if (err) return fail(err); } }
      return json({ reviews: await reviewRows(db, 300) });
    }
    if (path === '/api/owner/team-hr') {
      if (method === 'POST') {
        const op = String(body.op || '');
        if (op === 'mark') {
          if (!cfg.staff.some(x => x.id === body.staff) || !validDate(String(body.day || ''))) return fail('Bad request.');
          if (body.state === 'present' || body.state === 'absent') await db.q('INSERT INTO attend (staff, day, state) VALUES ($1,$2,$3) ON CONFLICT (staff, day) DO UPDATE SET state = EXCLUDED.state', [body.staff, body.day, body.state]);
          else await db.q('DELETE FROM attend WHERE staff = $1 AND day = $2', [body.staff, body.day]);
        } else if (op === 'add') {
          if (!cfg.staff.some(x => x.id === body.staff)) return fail('Choose a stylist.');
          const n = newLeave(body, body.staff, now, 'approved'); if (n.err) return fail(n.err); await saveLeave(db, n.l); await leaveBlocks(db, cfg, n.l, true);
        } else {
          const r = (await db.q('SELECT * FROM leaves WHERE id = $1', [String(body.id || '')]))[0]; if (!r) return fail('Request not found.', 404); const l = leaveOut(r);
          if (op === 'approve') { await db.q("UPDATE leaves SET status = 'approved' WHERE id = $1", [l.id]); await leaveBlocks(db, cfg, l, true); }
          else if (op === 'reject') { await db.q("UPDATE leaves SET status = 'rejected' WHERE id = $1", [l.id]); await leaveBlocks(db, cfg, l, false); }
          else if (op === 'remove') { await leaveBlocks(db, cfg, l, false); await db.q('DELETE FROM leaves WHERE id = $1', [l.id]); }
          else return fail('Unknown action.');
        }
      }
      const month = /^\d{4}-\d{2}$/.test(String(body.month || q('month') || '')) ? String(body.month || q('month')) : now.date.slice(0, 7);
      const all = (await db.q('SELECT * FROM leaves WHERE to_day >= $1 ORDER BY from_day LIMIT 400', [addDays(now.date, -62)])).map(leaveOut);
      for (const l of all) if (l.status !== 'rejected') l.clash = await clashCount(db, l);
      const att = []; for (const st of cfg.staff) att.push(Object.assign({ id: st.id, name: st.name }, await attSummary(db, cfg, st, month, now)));
      const walk = (await db.q("SELECT name, phone, items, staff, day, start_min, status FROM bookings WHERE (walkin = 1 OR note LIKE 'Added by %') AND day >= $1 ORDER BY day DESC, start_min DESC LIMIT 200", [addDays(now.date, -60)])).map(r => ({ name: r.name, phone: r.phone, items: parse(r.items, []).map(i => i.name), staff: r.staff, date: r.day, start: num(r.start_min), status: r.status }));
      return json({ leaves: all, att, walkins: walk, month, today: now.date });
    }
    if (path === '/api/owner/state') {
      await autoCancelStale(db, now);
      const since = Math.max(0, Number(q('since')) || 0);
      const rows = await db.q('SELECT ' + BK + ' FROM bookings WHERE updated > $1 ORDER BY updated ASC LIMIT 3000', [since]);
      const leaveN = num((await db.q("SELECT COUNT(*) AS n FROM leaves WHERE status = 'pending'"))[0].n);
      let sheetErr = null;   // the last write to the owner's Google Sheet failed — shown on Today so a missed row is never silent
      if (cfg.sheet && cfg.sheet.on) { try { const sr = await db.q('SELECT v FROM kv WHERE k = $1', ['sheet_status']), st = sr[0] ? parse(sr[0].v, null) : null; if (st && st.ok === false && st.err && now.ms - num(st.at) < 172800000) sheetErr = String(st.err).slice(0, 240); } catch (e) { /* ignore */ } }
      return json({ bookings: rows.map(rowOut), now, cfg: Number(q('cfgv')) === cfg.v ? undefined : cfg, cfgv: cfg.v, sheetErr, leaveN, sheetPending: await sheetPending(db, cfg, now), sheetWait: await sheetWait(db, cfg, now) });
    }
    if (path === '/api/owner/status' && method === 'POST') return setStatus(db, cfg, body);
    if (path === '/api/owner/undo') return method === 'POST' ? undoRun(db, cfg, body) : undoList(db);
    if (path === '/api/owner/book' && method === 'POST') {
      const res = await createBooking(db, cfg, body, true);
      if (res.status === 200) { try { const d = await res.clone().json(); if (d.booking) await logUndo(db, 'bookdel', 'Added booking — ' + String(d.booking.name).split(' ')[0], d.booking.id, d.booking.updated, {}); } catch (e) { /* ignore */ } }
      return res;
    }
    if (path === '/api/owner/config' && method === 'POST') {
      const prevRow = (await db.q('SELECT v FROM kv WHERE k = $1', ['config']))[0], res = await saveConfig(db, cfg, body);
      if (res.status === 200 && prevRow) { try { const d = await res.clone().json(); await logUndo(db, 'config', 'Saved settings / menu', 'config', d.config.v, { prev: prevRow.v }); } catch (e) { console.error('cfg-undo', e && e.message); } }
      return res;
    }
    if (path === '/api/owner/sheet-read' && method === 'POST') { const r = await sheetRead(String(body.url || '').trim(), String(body.tab || '')); return r.error ? fail(r.error, 422) : json(r); }
    if (path === '/api/owner/sheet' && method === 'POST') {
      if (!cfg.sheet.on || !sheetOk(cfg.sheet.url || '')) return fail('Turn on the sheet sync and save your link first.');
      const mapped = sheetMapped(cfg.sheet), ledger = sheetLedger(cfg.sheet); let list;
      if (body.mode === 'all') { list = (await db.q('SELECT ' + BK + ' FROM bookings ' + (mapped || ledger ? "WHERE status = 'done' " : '') + 'ORDER BY day, start_min LIMIT 5000')).map(rowOut); if (!list.length) return json({ ok: true, n: 0 }); }
      else if (ledger) { const tb = { id: 'LR-TEST00', name: 'Test (nothing is written)', phone: '', items: [{ name: 'Hair Cut (Men)' }], staff: (cfg.staff[0] || {}).id, status: 'done', date: istNow().date, start: 630, total: 340, collected: 340, disp: 60, paid: 340, method: 'upi', created: Date.now() }; list = [tb]; const r = await sheetPush(db, cfg, list, { test: true }); return json({ ok: r.ok, n: 1, error: r.err, info: r.info }); }
      else list = [{ id: 'LR-TEST00', name: 'Test row (safe to delete)', phone: '9999999999', items: [{ name: 'Connection test' }], staff: null, status: mapped ? 'done' : 'new', date: istNow().date, start: 600, total: 0, collected: 0, disp: 0, created: Date.now() }];
      let r = {};
      for (let i = 0; i < list.length; i += BATCH) { r = await sheetPush(db, cfg, list.slice(i, i + BATCH)); if (!r.ok) break; }   // in groups, so nothing is marked written without being sent
      return json({ ok: r.ok, n: list.length, error: r.err });
    }
    if (path === '/api/owner/pin-reset' && method === 'POST') {
      const ph = cleanPhone(body.phone); if (!/^[6-9]\d{9}$/.test(ph)) return fail('Invalid number.'); if (!goodPin(body.pin)) return fail('PIN must be 4 digits.');
      await setPin(db, ph, '', String(body.pin), true); return json({ ok: true });
    }
    if (path === '/api/owner/coins' && method === 'POST') {
      const ph = cleanPhone(body.phone); if (!/^[6-9]\d{9}$/.test(ph)) return fail('Invalid number.');
      const delta = Math.round(+body.delta); if (!delta || Math.abs(delta) > 100000) return fail('Enter a number of coins (not zero).');
      const w = await wallet(db, ph, now.date); if (w.coins + delta < 0) return fail('This customer only has ' + w.coins + ' coins.');
      const cid = 'a:' + newId();
      await db.q('INSERT INTO coin_adj (id, phone, booking_id, delta, note, created) VALUES ($1,$2,NULL,$3,$4,$5)', [cid, ph, delta, cleanText(body.note, 80) || (delta > 0 ? 'Added by the salon' : 'Used at the counter'), Date.now()]);
      await logUndo(db, 'ledger', (delta > 0 ? 'Added ' + delta + ' coins — ' : 'Used ' + Math.abs(delta) + ' coins — ') + await nameOf(db, ph), cid, 0, { tbl: 'coin_adj', phone: ph, delta });
      return json({ ok: true, coins: w.coins + delta });
    }
    if (path === '/api/owner/dues' && method === 'POST') {
      const ph = cleanPhone(body.phone); if (!/^[6-9]\d{9}$/.test(ph)) return fail('Invalid number.');
      const delta = Math.round(+body.delta); if (!delta || Math.abs(delta) > 1000000) return fail('Enter an amount in rupees (not zero).');
      const w = await wallet(db, ph, now.date); if (w.due + delta < 0) return fail('Only ' + inrS(w.due) + ' is outstanding.');
      const did = 'm:' + newId();
      await db.q('INSERT INTO dues (id, phone, booking_id, delta, note, created) VALUES ($1,$2,NULL,$3,$4,$5)', [did, ph, delta, cleanText(body.note, 80) || (delta > 0 ? 'Added by the salon' : 'Paid'), Date.now()]);
      await logUndo(db, 'ledger', (delta > 0 ? 'Balance +' + inrS(delta) : 'Balance paid ' + inrS(Math.abs(delta))) + ' — ' + await nameOf(db, ph), did, 0, { tbl: 'dues', phone: ph, delta });
      await duesTouch(db, cfg, now, ph);
      return json({ ok: true, due: w.due + delta });
    }
    if (path === '/api/owner/card' && method === 'POST') {
      const ph = cleanPhone(body.phone); if (!/^[6-9]\d{9}$/.test(ph)) return fail('Invalid number.');
      const img = String(body.img || '').replace(/^data:image\/jpeg;base64,/, ''); if (!/^\/9j\//.test(img) || !/^[A-Za-z0-9+/=]+$/.test(img)) return fail('Send the card as a JPEG image.');
      if (img.length > 1200000) return fail('That card image is too large — try smaller photos.');
      let thumb = String(body.thumb || '').replace(/^data:image\/jpeg;base64,/, ''); if (!/^\/9j\//.test(thumb) || !/^[A-Za-z0-9+/=]+$/.test(thumb) || thumb.length > 150000) thumb = '';
      const id = newId().slice(3) + newId().slice(3, 6);
      await db.q('INSERT INTO cards (id, phone, name, title, review, img, thumb, created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, ph, cleanText(body.name, 40), cleanText(body.title, 60), cleanText(body.review, 140), img, thumb || null, Date.now()]);
      return json({ ok: true, id });
    }
    if (path === '/api/owner/wallets') {
      const rows = await db.q("SELECT p.phone, COALESCE(b.earned, 0) - COALESCE(b.used, 0) + COALESCE(a.adj, 0) AS coins, COALESCE(d.due, 0) AS due FROM (SELECT phone FROM bookings UNION SELECT phone FROM coin_adj UNION SELECT phone FROM dues) p " +
        "LEFT JOIN (SELECT phone, SUM(CASE WHEN status = 'done' THEN earned ELSE 0 END) AS earned, SUM(CASE WHEN status IN ('new','confirmed','done') THEN coins_used ELSE 0 END) AS used FROM bookings GROUP BY phone) b ON b.phone = p.phone " +
        "LEFT JOIN (SELECT phone, SUM(delta) AS adj FROM coin_adj GROUP BY phone) a ON a.phone = p.phone LEFT JOIN (SELECT phone, SUM(delta) AS due FROM dues GROUP BY phone) d ON d.phone = p.phone");
      const wallets = {}; rows.forEach(r => { const c = Math.max(0, num(r.coins)), d = Math.max(0, num(r.due)); if (c || d) wallets[r.phone] = { coins: c, due: d }; });
      return json({ wallets });
    }
    if (path === '/api/owner/ledger') {
      const ph = cleanPhone(q('phone')); if (ph.length !== 10) return fail('Invalid number.');
      const w = await wallet(db, ph, now.date);
      const adj = await db.q('SELECT id, delta, note, created FROM coin_adj WHERE phone = $1 ORDER BY created DESC LIMIT 60', [ph]);
      const dues = await db.q('SELECT id, delta, note, booking_id, created FROM dues WHERE phone = $1 ORDER BY created DESC LIMIT 60', [ph]);
      const won = await db.q("SELECT id, items, earned, coins_used, updated FROM bookings WHERE phone = $1 AND status = 'done' AND (earned > 0 OR coins_used > 0) ORDER BY updated DESC LIMIT 60", [ph]);
      const coinEntries = adj.map(r => ({ id: r.id, delta: num(r.delta), note: r.note || '', t: num(r.created) }))
        .concat(won.flatMap(r => { const l = parse(r.items, []).map(i => i.name).join(' · '); return [num(r.earned) ? { id: r.id + ':e', delta: num(r.earned), note: 'Visit · ' + l, t: num(r.updated) } : null, num(r.coins_used) ? { id: r.id + ':u', delta: -num(r.coins_used), note: 'Used when booking · ' + l, t: num(r.updated) } : null].filter(Boolean); }))
        .sort((x, y) => y.t - x.t).slice(0, 60);
      return json({ coins: w.coins, due: w.due, coinEntries, dueEntries: dues.map(r => ({ id: r.id, delta: num(r.delta), note: r.note || '', booking: r.booking_id, t: num(r.created) })) });
    }
    if (path === '/api/owner/fetch-csv' && method === 'POST') return fetchCsv(body);
    if (path === '/api/owner/sheet-status') { const r = await db.q('SELECT v FROM kv WHERE k = $1', ['sheet_status']); return json({ status: r[0] ? parse(r[0].v, null) : null }); }
    if (path === '/api/owner/reset' && method === 'POST') { if (body.confirm !== 'DELETE') return fail('Confirmation missing.', 400); 
      /* Never lose data: everything is copied to an archive table first, then cleared, all in one transaction. */
      const cols = 'id,name,phone,items,staff,pref,day,start_min,dur,subtotal,bundle_disc,pass_disc,coins_used,pass_buy,total,status,note,drinks,collected,method,earned,disp,paid,coinpay,due,created,updated';
      await tx(db, [['INSERT INTO bookings_archive (' + cols + ',archived) SELECT ' + cols + ', $1 FROM bookings', [Date.now()]], ['INSERT INTO passes_archive (phone, valid_to, archived) SELECT phone, valid_to, $1 FROM passes', [Date.now()]], ['INSERT INTO dues_archive (id,phone,booking_id,delta,note,created,archived) SELECT id,phone,booking_id,delta,note,created,$1 FROM dues', [Date.now()]], ['INSERT INTO coin_adj_archive (id,phone,booking_id,delta,note,created,archived) SELECT id,phone,booking_id,delta,note,created,$1 FROM coin_adj', [Date.now()]], ['DELETE FROM dues'], ['DELETE FROM coin_adj'], ['DELETE FROM cards'], ['DELETE FROM undo_log'], ['DELETE FROM bookings'], ['DELETE FROM passes']]);
      return json({ ok: true }); }
  }
  return fail('Unknown endpoint', 404);
}

async function safe(request) {
  try {
    const res = await handle(request), u = new URL(request.url), where = u.searchParams.get('route') || u.pathname;
    if (res.status < 300 && !/sheet|cron/.test(where)) kickSync(request.method === 'POST');   // change → write now; otherwise at most once a minute
    return res;
  }
  catch (e) {
    if (e && e.code === 'no_db') return json({ error: 'no_db', message: 'The database is not connected yet. In Vercel: Storage → add Neon → connect to this project, then redeploy.' }, 503);
    return json({ error: 'Server error', detail: String(e && e.message || e) }, 500);
  }
}
export const GET = safe, POST = safe;
export default { fetch: safe };
