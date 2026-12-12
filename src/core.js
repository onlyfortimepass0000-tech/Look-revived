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
  wallet: { coins: 0, passUntil: null, phone: '', status: 'none' },   // coins + pass for the phone number on this device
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
  if (opt.wpin) headers['x-wpin'] = opt.wpin;
  if (opt.tpin) headers['x-tpin'] = opt.tpin;
  /* Network blips and brief server hiccups are retried automatically (twice) before the person ever sees an error.
     Safe because bookings are idempotent on the server and everything else is a plain read or overwrite. */
  let res, data = {};
  for (let i = 0; ; i++) {
    try { res = await fetch(path, { method: opt.body ? 'POST' : 'GET', headers, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' }); }
    catch (e) { if (i < 2) { await new Promise(r => setTimeout(r, 500 + i * 900)); continue; } S.net = 'down'; throw Object.assign(new Error('You appear to be offline.'), { offline: true }); }
    if (res.status >= 500 && i < 2) { await new Promise(r => setTimeout(r, 500 + i * 900)); continue; }
    break;
  }
  S.net = 'ok';
  data = {}; try { data = await res.json(); } catch (e) { /* non-JSON */ }
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || 'Something went wrong.'), { status: res.status, code: data.error });
  if (opt.pin && opt.body && /\/api\/owner\/(status|book|coins|dues|config)$/.test(path) && typeof oUndo === 'function') setTimeout(() => oUndo(true), 60);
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
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  drop: '<path d="M12 3.5s6 6.3 6 10.5a6 6 0 0 1-12 0c0-4.2 6-10.5 6-10.5Z"/>', sheet: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M4 9.5h16M4 15h16M10 9.5v11"/>',
  sparkle: '<path d="M12 3.5l1.9 5.4 5.6 1.9-5.6 1.9L12 18.1l-1.9-5.4L4.5 10.8l5.6-1.9zM18.5 3v3M20 4.5h-3"/>', gem: '<path d="M7 4h10l4 5-9 11L3 9zM3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>', leaf: '<path d="M5 19c0-9 5.5-14 14-14 0 8.5-5 14-13.5 14M5 19l8-8"/>', brush: '<path d="M18 3.5 20.5 6l-8.2 8.2-2.5-2.5zM9.8 12.7c-2.3-.3-4 1.4-3.8 3.6.1 1.3-.4 2.2-1.5 3.2 2.6.5 6-.1 6.6-3.2.3-1.4-.2-2.8-1.3-3.6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', chev: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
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
function waThanksText(b, salon, o) {
  o = o || {}; const first = b.name.split(' ')[0], cv = o.coinValue || 1, coins = b.earned || 0;
  return 'Hi ' + first + ' ❤️ thank you for choosing ' + salon + ' today!\n\n' +
    'We loved looking after you — ' + itemsText(b).replace(/ · /g, ' + ') + ' ✨ Hope you’re glowing!\n\n' +
    'One small favour: how was your visit? Just reply with a number from 1 to 5 (5 = loved it!). Takes 5 seconds and helps us look after you even better.\n' +
    (o.review ? 'If you enjoyed it, a quick Google review would mean the world to our small team 🙏 ' + o.review + '\n' : '') +
    (coins ? '\n🎁 ' + coins + ' coins are now in your wallet — worth ₹' + coins * cv + ' off your next visit. They’re yours, we’re just keeping them safe.\n' : '') +
    '\nOur regulars get first pick of the popular slots (weekends fill up fast). Book your next visit here: ' + (o.link || '') + '\n\nSee you soon! — Team ' + salon;
}
function waDeclineText(b, salon) {
  return 'Hi ' + b.name.split(' ')[0] + ', sorry — ' + salon + ' can’t take your ' + longDay(b.date) + ' ' + fmtTime(b.start) + ' request. Please pick another time in the app or reply here and we’ll fit you in.';
}

/* ---------- wallet (coins + pass) ---------- */
const validPhone = p => /^[6-9]\d{9}$/.test(p || '');
/* A wallet is private to its phone number: it opens only with the 4-digit wallet PIN (remembered on this device once entered). */
const wpins = () => { try { return JSON.parse(lsGet('lr.wpins') || '{}') || {}; } catch (e) { return {}; } };
const wpinGet = ph => wpins()[ph] || '';
const wpinSet = (ph, pin) => { const m = wpins(); m[ph] = pin; lsSet('lr.wpins', JSON.stringify(m)); };
const wpinDel = ph => { const m = wpins(); delete m[ph]; lsSet('lr.wpins', JSON.stringify(m)); };
const emptyWallet = (phone, status, msg) => ({ coins: 0, passUntil: null, phone: phone || '', status: status || 'none', earned: 0, due: 0, dues: [], adj: [], history: [], msg: msg || '' });
async function loadWallet(phone, pin) {
  if (!validPhone(phone)) { S.wallet = emptyWallet('', 'none'); return S.wallet; }
  const use = pin || wpinGet(phone);
  try {
    const d = await api('/api/wallet?phone=' + phone, { wpin: use });
    S.wallet = d.status === 'ok' ? { coins: d.coins, passUntil: d.passUntil, phone, status: 'ok', earned: d.earned || 0, due: d.due || 0, dues: d.dues || [], adj: d.adj || [], history: d.history || [], msg: '' } : emptyWallet(phone, d.status);
    if (d.status === 'ok' && use) wpinSet(phone, use);
  } catch (e) {
    if (e.status === 401 || e.status === 429) { if (!pin) wpinDel(phone); S.wallet = emptyWallet(phone, 'locked', e.message); S.wallet.bad = true; }
    /* any other error (offline): keep what we had */
  }
  return S.wallet;
}
const fmtUntil = d => d ? dNum(d) + ' ' + mName(d) + ' ' + d.slice(0, 4) : '';

/* Brand mark: the stylist-and-client silhouette from the salon's card, traced to a vector. It takes the text colour, so it is black on light and white on dark. */
const LOGO_D = 'M298 770C294 768 289 763 287 759C280 750 277 749 264 749C253 750 249 751 235 758C223 764 222 764 212 759C204 755 202 750 207 743C212 738 224 733 251 725C277 718 281 716 281 703C281 691 277 687 252 673C207 647 190 636 171 617C153 599 143 586 134 568C127 553 123 549 117 550C109 551 105 557 96 578C78 622 74 626 53 625C39 624 36 622 35 611C34 604 28 598 19 596C8 594 0 589 0 584C-0 582 8 575 14 570C30 560 37 545 46 505C55 460 58 449 71 427C78 414 79 412 82 401C87 376 92 373 143 365C153 364 165 362 170 360C187 354 199 353 230 351C264 348 255 355 308 294C343 254 354 234 354 214C354 202 353 200 340 190C328 180 322 161 319 118C317 85 335 69 375 69C408 69 417 74 422 94C427 114 437 128 465 152C475 162 475 162 486 165C493 167 500 169 503 170C505 170 509 170 510 170C516 171 541 166 565 159C573 157 583 149 585 144C589 137 588 130 580 118C575 111 569 98 567 88C565 83 563 75 561 72C551 51 556 33 574 19C608 -5 639 -7 656 15C665 27 668 39 671 66C672 86 673 94 677 111C679 125 681 146 681 172C681 206 679 215 666 242C639 300 639 302 639 329C639 347 639 348 642 361C649 387 647 405 636 426C628 443 626 451 625 489C623 548 629 623 638 655C640 661 644 674 646 682C658 721 658 752 648 762C640 769 619 773 582 774C546 775 544 772 549 738C552 719 552 704 549 692C540 661 540 657 540 600C540 557 539 540 536 518C531 482 530 466 528 407C526 347 528 328 535 304C554 244 553 235 528 226C515 222 498 214 493 210C491 209 485 202 479 195C453 166 448 162 431 162C418 162 413 167 414 185C414 200 413 199 440 240C457 266 457 266 473 311C488 353 487 348 486 390C486 429 485 438 481 466C477 499 474 504 460 508C452 511 448 513 442 519C435 525 432 526 419 527C403 529 394 528 382 526C364 522 345 523 340 528C337 531 337 546 340 559C344 579 345 621 343 670C340 715 340 716 372 723C409 732 421 742 405 753C394 760 388 760 376 752C368 747 364 746 352 746C339 746 335 748 329 757C317 776 309 779 298 770Z';
const LOGO_VB = '0 0 681 775';
const logoSVG = cls => '<svg class="lg ' + (cls || '') + '" viewBox="' + LOGO_VB + '" role="img" aria-label="Look Revived"><path fill="currentColor" fill-rule="evenodd" d="' + LOGO_D + '"/></svg>';
