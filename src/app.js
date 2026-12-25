/* =====================================================================
   APP · header, routing, boot
   ===================================================================== */
const UI = { view: 'book' };
const THEME_KEY = 'lr.theme';
const curTheme = () => document.documentElement.getAttribute('data-theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function applyTheme() { const t = lsGet(THEME_KEY); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); }
/* Christmas season: Auto = Dec 1 – Jan 1, or forced On/Off by the owner (Settings → Festive theme). */
function seasonOn() {
  const own = isOwn(), c = own && O.cfg ? O.cfg : S.cfg;
  const m = own && O.draft && O.dirty ? O.draft.salon.theme : (c && c.salon && c.salon.theme);
  if (m === 'on') return true; if (m === 'off') return false;
  const n = new Date(); return n.getMonth() === 11 || (n.getMonth() === 0 && n.getDate() === 1);
}
function applySeason() { const el = document.documentElement; if (seasonOn()) el.setAttribute('data-season', 'xmas'); else el.removeAttribute('data-season'); }
function toggleTheme() { lsSet(THEME_KEY, curTheme() === 'dark' ? 'light' : 'dark'); applyTheme(); renderHeader(); }

function renderHeader() {
  applySeason();
  const own = isOwn(), tm = UI.view === 'team', name = S.cfg ? S.cfg.salon.name : 'Look Revived';
  if (tm) { $('#hdr').innerHTML = '<header class="app-hdr"><div class="hdr-in"><span class="brand"><span class="lg-mark">' + logoSVG() + '</span><span class="bn">' + esc(name) + '</span></span><span class="role">Team</span><div class="hdr-r">' + appBtn() + '<button class="ib" id="theme" aria-label="Switch theme">' + ic(curTheme() === 'dark' ? 'sun' : 'moon', 20) + '</button></div></div></header>'; return; }
  const up = C.my.filter(b => !isPast(b)).length;
  $('#hdr').innerHTML = '<header class="app-hdr"><div class="hdr-in"><a class="brand" href="#/book" aria-label="' + esc(name) + ' home"><span class="lg-mark">' + logoSVG() + '</span><span class="bn">' + esc(name) + '</span></a>' +
    (own ? '<span class="role">' + 'Owner' + '</span>' : '<nav class="tabs" aria-label="Customer"><a class="' + (UI.view === 'book' ? 'on' : '') + '" href="#/book">Book</a><a class="' + (UI.view === 'wallet' ? 'on' : '') + '" href="#/wallet">Wallet' + (S.wallet.coins ? '<em class="coin">' + S.wallet.coins + '</em>' : '') + '</a><a class="' + (UI.view === 'my' ? 'on' : '') + '" href="#/my">Bookings' + (up ? '<em>' + up + '</em>' : '') + '</a><a class="' + (UI.view === 'reviews' ? 'on' : '') + '" href="#/reviews">Reviews</a></nav>') +
    '<div class="hdr-r">' + appBtn() + '<button class="ib" id="theme" aria-label="Switch theme">' + ic(curTheme() === 'dark' ? 'sun' : 'moon', 20) + '</button>' +
    (own ? '<a class="btn btn-ghost btn-xs sw-link" href="#/book">Customer</a>' : '') + '</div></div></header>';
}

function navigate(view, tab) {
  const h = view === 'owner' ? '#/owner/' + (tab || O.tab) : '#/' + view;
  if (location.hash !== h) { try { history.pushState(null, '', h); } catch (e) { location.hash = h; } }
  route(); window.scrollTo(0, 0);
}
function route() {
  const sm = location.pathname.match(/^\/s\/([0-9a-f]{30,})\/?$/); if (sm) T.me = sm[1];
  const h = T.me ? '#/team' : location.hash || (/^\/team\/?$/.test(location.pathname) ? '#/team' : /^\/owner\/?$/.test(location.pathname) ? '#/owner' : '#/book'), m = h.match(/^#\/owner(?:\/(\w+))?/);
  document.body.classList.remove('lock');
  if (h.startsWith('#/team')) UI.view = 'team';
  else if (m) { UI.view = 'owner'; if (m[1] === 'cal') O.tab = 'today'; else if (m[1] === 'insights' || m[1] === 'settings') { O.tab = 'more'; O.more = m[1]; } else if (m[1] && OTABS.some(t => t[0] === m[1])) O.tab = m[1]; }
  else UI.view = h.startsWith('#/my') ? 'my' : h.startsWith('#/wallet') ? 'wallet' : h.startsWith('#/reviews') ? 'reviews' : 'book';
  const tv = UI.view === 'team'; document.body.classList.toggle('m-owner', isOwn() || tv); document.body.classList.toggle('m-team', tv); document.body.classList.toggle('m-cust', !isOwn() && !tv);
  appSync(); renderHeader(); renderFoot();
  if (tv) { document.title = (S.cfg ? S.cfg.salon.name : 'Look Revived') + ' · Team'; tEnter(); return; }
  clearInterval(tPollT); renderView();
}
function renderView() {
  if (isOwn()) {
    document.title = (S.cfg ? S.cfg.salon.name : 'Look Revived') + ' · Owner';
    if (!O.authed && !O.sample && S.pin && !O.checking) { O.checking = true; autoLogin(); }
    renderOwner(); oUpdatePending();
  } else if (UI.view === 'wallet') { document.title = 'Wallet · ' + (S.cfg ? S.cfg.salon.name : 'Look Revived'); renderWallet(); if (validPhone(C.phone)) loadWallet(C.phone).then(() => { if (UI.view === 'wallet') { renderWallet(); renderHeader(); } }); }
  else if (UI.view === 'reviews') { document.title = 'Reviews · ' + (S.cfg ? S.cfg.salon.name : 'Look Revived'); renderReviews(); reviewsLoad(); }
  else if (UI.view === 'my') { document.title = 'My bookings · ' + (S.cfg ? S.cfg.salon.name : 'Look Revived'); C.my.length ? renderMy() : (S.mine.length ? ($('#view').innerHTML = '<div class="shell c-shell"><div class="skeleton"></div></div>') : renderMy()); cLoadMy(); }
  else { document.title = 'Book · ' + (S.cfg ? S.cfg.salon.name : 'Look Revived'); renderBook(); if (!C.my.length && S.mine.length) cLoadMy(true).then(() => { if (UI.view === 'book' && C.step === 1 && C.my.length && !document.activeElement.matches('input')) renderBook(); }); cLoadBusy(false).then(() => { if (UI.view === 'book' && !document.activeElement.matches('input')) renderBook(); }); }
}
async function autoLogin() {
  try {
    const d = await api('/api/owner/state?since=0&cfgv=-1', { pin: S.pin });
    O.pin = S.pin; O.authed = true; O.cfg = d.cfg; O.cfgv = d.cfgv; O.live = new Map(); O.since = 0;
    d.bookings.forEach(b => { O.live.set(b.id, b); O.seen.add(b.id); if (b.updated > O.since) O.since = b.updated; });
    O.firstLoad = false; O.checking = false; oStartPolling(); oUpdatePending(); if (isOwn()) renderOwner();
  } catch (e) { O.checking = false; if (e.status === 401) { lsDel('lr.pin'); S.pin = ''; } if (isOwn()) renderOwner(); }
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('#theme')) { toggleTheme(); return; }
  if (UI.view === 'team') teamClick(e); else if (isOwn()) ownerClick(e); else customerClick(e);
  const t = e.target.closest('.t-act'); if (t && !t.__h) { /* toast action buttons carry data-act and are routed above */ }
});
document.addEventListener('input', e => { if (UI.view === 'team') return; if (isOwn()) ownerInput(e); else customerInput(e); });
document.addEventListener('change', e => { if (UI.view === 'team') return; if (isOwn()) ownerChange(e); else customerChange(e); });
document.addEventListener('toggle', e => { const t = e.target; if (t && t.id === 'svc-fold') O.svcOpen = t.open; if (t && t.id === 'undo-d') O.undoOpen = t.open; if (t && t.id === 'dp-fold') O.dpOpen = t.open; if (t && t.id === 'gs-help') O.gsHelp = t.open; if (t && t.classList && t.classList.contains('mn-cat')) O.mn.open[t.getAttribute('data-cat')] = t.open; if (t && t.id === 'cats-fold') O.mn.catsOpen = t.open; if (t && t.id === 'bn-fold') O.mn.bundlesOpen = t.open; if (t && t.classList && t.classList.contains('set-d')) O.setOpen[t.getAttribute('data-k')] = t.open; }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && O.modal) { O.modal = null; renderOwner(); }
  if (e.key === 'Enter' && e.target.id === 'pin') oLogin();
  if (e.key === 'Enter' && e.target.id === 'tpin') { const b = document.querySelector('[data-act="t-login"]'); if (b) b.click(); }
});
/* The app is often left open overnight: when the date changes, every screen moves to the new day, so nothing is booked on yesterday by mistake. */
let dayShown = nowIST().date;
function dayRoll() {
  const t = nowIST().date; if (t === dayShown || O.sample) return;
  if (isOwn() && (O.modal || oEditing())) return;   // someone is typing: move on as soon as they finish
  const was = dayShown; dayShown = t;
  if (!O.calDate || O.calDate <= was) O.calDate = t;
  if (K.month === was.slice(0, 7)) K.month = t.slice(0, 7);
  if (C.date && C.date < t) { C.date = t; C.time = null; if (C.step > 2) C.step = 2; }
  if (UI.view === 'team') tPoll(); else if (isOwn()) { if (O.authed && !oDraftTab()) renderOwner(); } else if (UI.view === 'book') renderBook();
}
setInterval(dayRoll, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) dayRoll(); });
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (UI.view === 'team') { tPoll(); return; } if (!isOwn()) cRefreshConfig(); if (isOwn()) oPoll(); else if (UI.view === 'my') cLoadMy(true); } });
/* only poll while a booking is still waiting on the salon (keeps load low when thousands use the app) */
setInterval(() => { if (document.hidden) return; if (UI.view === 'my' && C.my.some(b => ['new', 'confirmed'].includes(b.status))) cLoadMy(true); }, 6000);
setInterval(() => { if (!document.hidden && !isOwn() && UI.view !== 'team') cRefreshConfig(); }, 20000);

/* ---------- boot ---------- */
function renderFoot() { const f = $('#brandfoot'); if (f && !f.firstChild) f.innerHTML = '<span class="lg-mark">' + logoSVG() + '</span><b>Look Revived</b><em>Where Beauty Meets Trend</em><small>Penrose, Shop No. 10, near Hiranandani Foundation School, Hiranandani Estate, Godhbunder Road, Thane (W) 400607</small><a href="tel:+919833789116">98337 89116</a>' + appFootBtn(); }
function hideSplash() { const sp = $('#splash'); if (!sp) return; sp.classList.add('out'); setTimeout(() => sp.remove(), 500); }
setTimeout(hideSplash, 6000);   // never keep the splash on screen if the network is slow
async function boot() {
  applyTheme();
  $('#view').innerHTML = '<div class="shell"><div class="skeleton"></div></div>';
  try { const d = await api('/api/config'); S.cfg = d.config; }
  catch (e) { S.cfg = JSON.parse(JSON.stringify({ salon: DEFAULTS.salon, staff: DEFAULTS.staff, services: DEFAULTS.services, cats: DEFAULTS.cats, rewards: DEFAULTS.rewards, pass: DEFAULTS.pass, bundles: DEFAULTS.bundles })); toast('You appear to be offline — showing the menu only.', 'bad', 6000); }
  applyCats(S.cfg);
  if (validPhone(C.phone)) loadWallet(C.phone).then(renderHeader);
  route(); renderFoot(); hideSplash();
  if (S.mine.length) cLoadMy(true).then(renderHeader);
}
boot();
