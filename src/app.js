/* =====================================================================
   APP · header, routing, demo tools, theme, boot
   ===================================================================== */

UI.unread = 0;
UI.tools = false;
const THEME_KEY = 'lookrevived.theme';

function curTheme() { return document.documentElement.getAttribute('data-theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
function applyTheme() { const t = lsGet(THEME_KEY); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }
function toggleTheme() { lsSet(THEME_KEY, curTheme() === 'dark' ? 'light' : 'dark'); applyTheme(); renderHeader(); }

function renderHeader() {
  const own = UI.mode === 'owner';
  $('#hdr').innerHTML = '<header class="app-hdr"><div class="hdr-in">' +
    '<a class="brand" href="#/book" aria-label="' + SALON.name + ' home"><span class="mono">LR</span><span class="bn">' + SALON.name + '</span></a>' +
    '<div class="mode" role="group" aria-label="Switch view"><button data-mode="customer" class="' + (!own ? 'on' : '') + '" aria-pressed="' + (!own) + '">' + ic('user', 16) + '<span class="long">Customer app</span><span class="short">Customer</span></button>' +
    '<button data-mode="owner" class="' + (own ? 'on' : '') + '" aria-pressed="' + own + '">' + ic('grid', 16) + '<span class="long">Owner dashboard</span><span class="short">Owner</span>' + (UI.unread && !own ? '<em class="bdg">' + UI.unread + '</em>' : '') + '</button></div>' +
    '<div class="hdr-r">' + (!own ? '<button class="ib" data-act="acct" aria-label="My points and bookings" title="My points &amp; bookings">' + ic('gift', 20) + '</button>' : '') + '<button class="ib" id="theme" aria-label="Switch to ' + (curTheme() === 'dark' ? 'light' : 'dark') + ' theme" title="Light / dark">' + ic(curTheme() === 'dark' ? 'sun' : 'moon', 20) + '</button>' +
    '<div class="tools-w"><button class="ib' + (UI.tools ? ' on' : '') + '" id="tools-btn" aria-label="Demo tools" aria-expanded="' + UI.tools + '" title="Demo tools">' + ic('sliders', 20) + '</button>' + (UI.tools ? toolsHTML() : '') + '</div></div></div></header>';
}
function toolsHTML() {
  return '<div class="tools" role="dialog" aria-label="Demo tools"><h3>Demo tools</h3>' +
    '<div class="tl"><span>Salon clock</span><b>' + fmtTime(S.clock) + '</b></div>' +
    '<div class="tl-b"><button class="btn btn-ghost btn-xs" data-tool="clock:-60">-1 h</button><button class="btn btn-ghost btn-xs" data-tool="clock:-30">-30 m</button><button class="btn btn-ghost btn-xs" data-tool="clock:30">+30 m</button><button class="btn btn-ghost btn-xs" data-tool="clock:60">+1 h</button></div>' +
    '<p class="tn">Move time forward to watch chairs free up, services complete and payments become due.</p>' +
    '<button class="btn btn-ghost btn-sm btn-block" data-tool="clock:reset">' + ic('clock', 16) + 'Reset clock to ' + fmtTime(DEFAULT_CLOCK) + '</button>' +
    '<button class="btn btn-primary btn-sm btn-block" data-tool="sim">' + ic('bell', 16) + 'Simulate a new booking</button>' +
    '<button class="btn btn-ghost btn-sm btn-block danger" data-tool="reset">' + ic('refresh', 16) + 'Reset all demo data</button>' +
    '<p class="tn">Demo data is generated fresh around today and stored in this browser only.</p></div>';
}

/* ---------- routing ---------- */
function navigate(mode, tab, silent) {
  UI.mode = mode;
  if (mode === 'owner') { if (tab) O.tab = tab; if (O.tab === 'appointments') UI.unread = 0; }
  const h = mode === 'owner' ? '#/owner/' + O.tab : '#/book';
  if (location.hash !== h) { try { history.replaceState(null, '', h); } catch (e) { /* sandboxed frames */ } }
  if (!silent) renderAll({ top: true });
}
function route() {
  const m = (location.hash || '').match(/^#\/owner(?:\/(\w+))?/);
  if (m) { UI.mode = 'owner'; if (m[1] && (m[1] === 'more' || OTABS.some(t => t[0] === m[1]))) O.tab = m[1]; if (O.tab === 'appointments') UI.unread = 0; }
  else UI.mode = 'customer';
}
function renderAll(opts) {
  tick();
  document.body.classList.toggle('m-owner', UI.mode === 'owner');
  document.body.classList.remove('lock');
  if (UI.mode !== 'owner') O.drawer = null;
  renderHeader();
  if (UI.mode === 'owner') renderOwner(opts); else renderCustomer(opts);
}
function refreshChrome() { renderHeader(); }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const md = t.closest('[data-mode]');
  if (md) { UI.tools = false; navigate(md.getAttribute('data-mode'), md.getAttribute('data-mode') === 'owner' ? O.tab : null); return; }
  if (t.closest('#theme')) { toggleTheme(); return; }
  if (t.closest('#tools-btn')) { UI.tools = !UI.tools; renderHeader(); return; }
  const tl = t.closest('[data-tool]');
  if (tl) { toolAction(tl.getAttribute('data-tool')); return; }
  if (UI.tools && !t.closest('.tools')) { UI.tools = false; renderHeader(); }
  if (UI.mode === 'customer') customerClick(e); else ownerClick(e);
});
document.addEventListener('input', e => { if (UI.mode === 'customer') customerInput(e); else ownerInput(e); });
document.addEventListener('change', e => { if (UI.mode === 'owner') ownerChange(e); else customerChange(e); });
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); return; }
  if (e.key !== 'Escape') return;
  if (UI.tools) { UI.tools = false; renderHeader(); }
  else if (O.modal) { closeModal(); renderOwner(); }
  else if (O.drawer) { O.drawer = null; document.body.classList.remove('lock'); renderOwner(); }
  else if (C.acct) { C.acct = false; renderCustomer(); }
});
document.addEventListener('toggle', e => {          // remember which folds are open; redraw charts when insights open
  const d = e.target; if (!d || !d.classList) return;
  if (d.classList.contains('more-ins')) { O.insOpen = d.open; if (d.open) drawCharts(); }
  else if (d.getAttribute && d.getAttribute('data-ft')) O.open[d.getAttribute('data-ft')] = d.open;
}, true);
window.addEventListener('hashchange', () => { route(); renderAll({ top: true }); });
let rz = null;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (UI.mode === 'owner') drawCharts(); }, 140); });

function toolAction(a) {
  const p = a.split(':');
  if (p[0] === 'clock') {
    setClock(p[1] === 'reset' ? DEFAULT_CLOCK : S.clock + (+p[1]));
    if (C.date === S.today && C.time != null && C.time < S.clock) C.time = null;
    toast('Salon clock is now ' + fmtTime(S.clock), 'clock', 2200);
    renderAll(); return;
  }
  if (p[0] === 'sim') {
    const b = simulateBooking();
    if (b) { UI.newIds.add(b.id); UI.unread++; toast('New booking · ' + b.customer.name + ' · ' + relDay(b.date) + ' ' + fmtTime(b.start) + ' · ' + inr(b.total), 'bell', 4200); }
    else toast('No free slots found to simulate', 'alert');
    renderAll(); return;
  }
  if (p[0] === 'reset') {
    resetDemo(); UI.newIds.clear(); UI.mine.clear(); UI.unread = 0; UI.tools = false; O.modal = null;
    Object.assign(O, { scope: 'today', q: '', status: 'all', limit: 15, tm: 'this', drawer: null, collect: null, editStaff: null, wi: { extra: 0, ticket: 0 } });
    cReset(false); toast('Demo data reset', 'refresh'); renderAll({ top: true });
  }
}

/* ---------- boot ---------- */
function boot() {
  loadState(); applyTheme(); cReset(false); route(); tick();
  renderAll({ top: true });
}
boot();
