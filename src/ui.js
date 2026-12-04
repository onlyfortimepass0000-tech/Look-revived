/* =====================================================================
   UI · icons, avatars, chips, tooltip, toasts
   ===================================================================== */

/* shared UI state (not persisted) */
const UI = { mode: 'customer', tab: 'overview', newIds: new Set(), mine: new Set() };

const ICONS = {
  scissors: '<circle cx="6" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="M8 7.6 20 18M8 16.4 20 6"/>',
  sparkle: '<path d="M11 3.5l1.9 5.2 5.2 1.9-5.2 1.9L11 17.7l-1.9-5.2L3.900 10.600l5.200-1.900z"/><path d="M18.500 15l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z"/>',
  nail: '<rect x="8.500" y="11" width="7" height="9.500" rx="2"/><path d="M10 11V7.500h4V11"/><path d="M11 7.500V4h2v3.500"/>',
  leaf: '<path d="M5 19C5 10.500 10 5 19 5c0 9-5.500 14-14 14z"/><path d="M5 19l8-8"/>',
  brush: '<path d="M8.500 21v-6.500h7V21z"/><path d="M10 14.500V10l4-6v10.500"/>',
  lotus: '<path d="M12 20c-4 0-7-2.500-8-6 3 0 5.500 1 8 3 2.500-2 5-3 8-3-1 3.500-4 6-8 6z"/><path d="M12 17c-2-1.500-3-4-3-7 1.500.5 2.500 1.700 3 3.500.5-1.800 1.500-3 3-3.500 0 3-1 5.500-3 7z"/>',
  cup: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.500a2.500 2.500 0 0 1 0 5H16"/><path d="M8.500 3.500v2M12 3.500v2"/>',
  glass: '<path d="M6.500 4h11l-1.200 15.500a1.500 1.500 0 0 1-1.500 1.400H9.200a1.500 1.500 0 0 1-1.500-1.400z"/><path d="M7 9.500h10"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevR: '<path d="M9 5.500l6.500 6.500L9 18.500"/>',
  chevL: '<path d="M15 5.500L8.500 12l6.500 6.500"/>',
  chevD: '<path d="M5.500 9l6.500 6.500L18.500 9"/>',
  arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  calendar: '<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>',
  user: '<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20c.7-3.800 3.800-6 7.500-6s6.800 2.200 7.500 6"/>',
  users: '<circle cx="9" cy="9" r="3.300"/><path d="M2.800 19.500c.6-3.300 3.100-5.200 6.200-5.200s5.600 1.900 6.200 5.200"/><path d="M15.500 5.800a3.300 3.300 0 0 1 0 6.400M17.500 14.600c2 .6 3.300 2.300 3.700 4.900"/>',
  bell: '<path d="M6 17.500V11a6 6 0 0 1 12 0v6.500l1.500 1.500h-15z"/><path d="M10 21h4"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.800"/><rect x="13" y="4" width="7" height="5" rx="1.800"/><rect x="13" y="11" width="7" height="9" rx="1.800"/><rect x="4" y="13" width="7" height="7" rx="1.800"/>',
  list: '<path d="M8.500 6.500H20M8.500 12H20M8.500 17.500H20"/><circle cx="4.500" cy="6.500" r="1"/><circle cx="4.500" cy="12" r="1"/><circle cx="4.500" cy="17.500" r="1"/>',
  target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".8"/>',
  trendUp: '<path d="M4 16l5-5 3.500 3.500L20 7"/><path d="M15 7h5v5"/>',
  trendDown: '<path d="M4 8l5 5 3.500-3.500L20 17"/><path d="M15 17h5v-5"/>',
  alert: '<path d="M12 4l9 15.500H3z"/><path d="M12 10v4.500M12 17.200v.1"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.1"/>',
  download: '<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  star: '<path d="M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700L12 16.800 6.900 19.500l1-5.700-4.100-4 5.700-.8z"/>',
  swap: '<path d="M7 7h12M16 4l3 3-3 3M17 17H5M8 14l-3 3 3 3"/>',
  ban: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>',
  wallet: '<path d="M4 7.500A2.500 2.500 0 0 1 6.500 5H18v3"/><rect x="4" y="8" width="16" height="11.500" rx="2.500"/><circle cx="16" cy="13.800" r="1.200"/>',
  bolt: '<path d="M13 3L5.500 13.500H12l-1 7.500 7.500-10.500H12z"/>',
  home: '<path d="M4 11l8-6.500 8 6.500"/><path d="M6 10v9h12v-9"/>',
  refresh: '<path d="M19.500 12a7.500 7.500 0 0 1-13 5M4.500 12a7.500 7.500 0 0 1 13-5"/><path d="M18 3.500V7.500h-4M6 20.500V16.500h4"/>',
  pin: '<path d="M12 21s6.500-5.800 6.500-11a6.500 6.500 0 0 0-13 0c0 5.200 6.500 11 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  edit: '<path d="M5 19l1-4L16.500 4.500a2 2 0 0 1 3 3L9 18z"/>',
  coffee: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.500a2.500 2.500 0 0 1 0 5H16"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-2.500 0-4-1-4-2.500S9.500 4 12 9zm0 0c2.500 0 4-1 4-2.500S14.500 4 12 9z"/>',
  chat: '<path d="M5 18.500l1.200-3.500A7.500 7.500 0 1 1 9 17.800z"/><path d="M9 10c.5 2 2 3.500 4.500 4.500"/>',
  print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2"/><rect x="7" y="14" width="10" height="6" rx="1"/>',
  percent: '<path d="M18 6L6 18"/><circle cx="7.500" cy="7.500" r="2.200"/><circle cx="16.500" cy="16.500" r="2.200"/>',
  trash: '<path d="M5 7h14M9 7V4.500h6V7M7 7l.8 12.500h8.400L17 7"/>',
  crown: '<path d="M4 18l-1-10 5 4 4-7 4 7 5-4-1 10z"/>',
  sheet: '<rect x="5" y="3.500" width="14" height="17" rx="2"/><path d="M5 9h14M5 14h14M10 9v11"/>',
  receipt: '<path d="M6 3.500h12v17l-2.500-1.500-3.500 1.500-3.500-1.500L6 20.500z"/><path d="M9 8.500h6M9 12.500h6"/>'
};
function ic(name, size, cls) {
  const s = size || 20;
  const fill = name === 'star' ? 'currentColor' : 'none';
  return '<svg class="ic ' + (cls || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="' + fill + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}

function avatar(st, size) {
  return '<span class="av" style="--h:' + st.hue + ';--s:' + (size || 40) + 'px" aria-hidden="true">' + esc(initials(st.name)) + '</span>';
}
function svcIcon(cat) { const c = CATS.find(x => x.id === cat); return ic(c ? c.icon : 'sparkle', 22); }

/* ---------- status chips ---------- */
function statusChip(st, b) {
  const map = {
    completed: ['good', 'checkCircle', 'Completed'], inservice: ['live', 'bolt', 'In service'],
    upcoming: ['neutral', 'clock', 'Upcoming'], cancelled: ['mute', 'ban', 'Cancelled'], noshow: ['bad', 'alert', 'No-show']
  };
  const m = (map[st] || map.upcoming).slice();
  if (st === 'cancelled' && b && b.cancelBy === 'auto') m[2] = 'Auto-cancelled';
  return '<span class="chip ' + m[0] + '">' + ic(m[1], 14) + m[2] + '</span>';
}
const METHOD = { upi: 'UPI', card: 'Card', cash: 'Cash' };
function payChip(b) {
  const st = statusOf(b);
  if (st === 'cancelled' || st === 'noshow') return '<span class="chip mute">—</span>';
  if (b.pay.status === 'paid') return '<span class="chip good">' + ic('wallet', 14) + 'Collected · ' + (METHOD[b.pay.method] || 'Paid') + '</span>';
  if (st === 'completed' || st === 'inservice') return '<span class="chip warn">' + ic('wallet', 14) + 'Collect ' + inr(b.total) + '</span>';
  return '<span class="chip neutral">' + ic('wallet', 14) + 'Pay at salon</span>';
}
function bevText(bev) {
  if (!bev) return '';
  const bits = [];
  if (bev.variant) bits.push(bev.variant);
  if (bev.sugar && bev.sugar !== 'regular') bits.push(bev.sugar === 'none' ? 'no sugar' : 'less sugar');
  return (bev.qty > 1 ? bev.qty + '× ' : '') + bev.name + (bits.length ? ' (' + bits.join(', ') + ')' : '');
}

/* ---------- tooltip (one shared element) ---------- */
function showTip(html, x, y) {
  const t = $('#tip'); if (!t) return;
  t.innerHTML = html; t.hidden = false;
  const r = t.getBoundingClientRect();
  let left = x + 14, top = y + 14;
  if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
  if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
  t.style.left = Math.max(8, left) + 'px'; t.style.top = Math.max(8, top) + 'px';
}
function hideTip() { const t = $('#tip'); if (t) t.hidden = true; }
document.addEventListener('pointermove', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (el) showTip(el.getAttribute('data-tip'), e.clientX, e.clientY); else if (!e.target.closest('.chart')) hideTip();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('[data-tip]') && !e.target.closest('.chart')) hideTip(); });
document.addEventListener('scroll', hideTip, { passive: true, capture: true });

/* ---------- toasts ---------- */
function toast(msg, icon, ms) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = ic(icon || 'checkCircle', 18) + '<span>' + esc(msg) + '</span>';
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms || 3400);
}
