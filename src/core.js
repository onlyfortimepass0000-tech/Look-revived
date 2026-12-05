/* =====================================================================
   CORE · helpers, shared state, API client
   ===================================================================== */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');

/* ---------- time (the salon runs on IST) ---------- */
const IST = 330;
function nowIST() { const d = new Date(Date.now() + IST * 60000); return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dow = date => new Date(date + 'T00:00:00Z').getUTCDay();
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dNum = date => +date.slice(8, 10);
const mName = date => MONTHS[+date.slice(5, 7) - 1];
function fmtTime(m) { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM', hh = h % 12 || 12; return hh + ':' + String(mm).padStart(2, '0') + ' ' + ap; }
function relDay(date) {
  const t = nowIST().date;
  if (date === t) return 'Today'; if (date === addDays(t, 1)) return 'Tomorrow'; if (date === addDays(t, -1)) return 'Yesterday';
  return DAYS[dow(date)] + ' ' + dNum(date) + ' ' + mName(date);
}
const longDay = date => DAYS[dow(date)] + ', ' + dNum(date) + ' ' + mName(date);
const dur = m => m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + ' min';
const ym = date => date.slice(0, 7);

/* ---------- local storage (never required) ---------- */
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

/* ---------- shared state ---------- */
const S = {
  wallet: { coins: 0, passUntil: null, phone: '' },   // coins + pass for the phone number on this device
  cfg: null,            // public config (customer) or full config (owner)
  net: 'ok',            // ok | down
  mine: (lsGet('lr.mine') || '').split(',').filter(Boolean),   // booking ids made on this device
  pin: lsGet('lr.pin') || ''
};

/* ---------- API ---------- */
async function api(path, opt) {
  opt = opt || {};
  const headers = { 'content-type': 'application/json' };
  if (opt.pin) headers['x-pin'] = opt.pin;
  let res;
  try {
    res = await fetch(path, { method: opt.body ? 'POST' : 'GET', headers, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' });
  } catch (e) { S.net = 'down'; throw Object.assign(new Error('You appear to be offline.'), { offline: true }); }
  S.net = 'ok';
  let data = {}; try { data = await res.json(); } catch (e) { /* non-JSON */ }
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || 'Something went wrong.'), { status: res.status, code: data.error });
  return data;
}

/* ---------- toasts ---------- */
function toast(msg, kind, ms, action) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.innerHTML = '<span>' + esc(msg) + '</span>' + (action ? '<button class="t-act" data-act="' + esc(action.act) + '" data-arg="' + esc(action.arg || '') + '">' + esc(action.label) + '</button>' : '');
  box.appendChild(el);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms || 3600);
}

/* ---------- icons (stroke, 24px grid) ---------- */
const ICONS = {
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', chev: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-3.6 3.7-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  home: '<path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5V11Z"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1.5 1.5 0 0 1-1.6 1.5C10 20 4 14 3.5 5.6A1.5 1.5 0 0 1 5 4Z"/>',
  wa: '<path d="M4 20l1.3-4.2A8 8 0 1 1 8.2 18.8L4 20Z"/><path d="M9 9.2c.3 2.2 2.6 4.5 5 5.2l1.3-1.3-1.7-1-.9.6c-.8-.3-1.9-1.3-2.3-2.2l.6-.9-1-1.7L9 9.2Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  coffee: '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
  eye: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5C10 8.5 8 7.8 8 6.2 8 4.9 9 4 10.2 4 11.5 4 12 6 12 8.5Zm0 0c2 0 4-.7 4-2.3C16 4.9 15 4 13.8 4 12.5 4 12 6 12 8.5Z"/>', star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"/>', coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 10c0-1 1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.4-2.5 1.6-2.5.6-2.5 1.6 1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', repeat: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>'
};
const ic = (n, s) => '<svg class="ic" width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';

/* ---------- status labels ---------- */
const STATUS = {
  new: { label: 'Waiting for salon', cls: 'warn' }, confirmed: { label: 'Confirmed', cls: 'good' }, done: { label: 'Completed', cls: 'plain' },
  declined: { label: 'Not available', cls: 'bad' }, cancelled: { label: 'Cancelled', cls: 'plain' }, noshow: { label: 'No-show', cls: 'bad' }
};
const chip = st => '<span class="chip ' + ((STATUS[st] || {}).cls || '') + '">' + esc((STATUS[st] || { label: st }).label) + '</span>';
const itemsText = b => b.items.map(i => i.name).join(' · ');

/* ---------- WhatsApp click-to-send (opens WhatsApp with a typed message; the owner taps send) ---------- */
function waLink(phone, text) { return 'https://wa.me/91' + String(phone).replace(/\D/g, '').slice(-10) + '?text=' + encodeURIComponent(text); }
function waConfirmText(b, salon, staffName) {
  return 'Hi ' + b.name.split(' ')[0] + ', your booking at ' + salon + ' is confirmed ✅\n' +
    longDay(b.date) + ' · ' + fmtTime(b.start) + (staffName ? ' · with ' + staffName : '') + '\n' + itemsText(b) + '\nTotal ' + inr(b.total) + ' (pay at the salon).\nSee you soon! Reply here to reschedule.';
}
function waDeclineText(b, salon) {
  return 'Hi ' + b.name.split(' ')[0] + ', sorry — ' + salon + ' can’t take your ' + longDay(b.date) + ' ' + fmtTime(b.start) + ' request. Please pick another time in the app or reply here and we’ll fit you in.';
}

/* ---------- wallet (coins + pass) ---------- */
const validPhone = p => /^[6-9]\d{9}$/.test(p || '');
async function loadWallet(phone) {
  if (!validPhone(phone)) { S.wallet = { coins: 0, passUntil: null, phone: '' }; return S.wallet; }
  try { const d = await api('/api/wallet?phone=' + phone); S.wallet = { coins: d.coins, passUntil: d.passUntil, phone, earned: d.earned || 0, history: d.history || [] }; } catch (e) { /* keep previous */ }
  return S.wallet;
}
const fmtUntil = d => d ? dNum(d) + ' ' + mName(d) + ' ' + d.slice(0, 4) : '';
