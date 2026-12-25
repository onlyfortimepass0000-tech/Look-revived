/* =====================================================================
   HOME-SCREEN APPS · customer, owner and stylist each install as their own app with their own icon. Each lives at its own
   address (/book, /owner, /s/<private link>) because a phone treats one address as one app.
   ===================================================================== */
const APPS = { customer: { name: 'Look Revived', path: '/book' }, owner: { name: 'LR Owner', path: '/owner' }, team: { name: 'LR Team', path: '' } };
let appPrompt = null, appKindNow = '';
const appKind = () => UI.view === 'team' ? 'team' : isOwn() ? 'owner' : 'customer';
const appInstalled = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const appOffer = () => !appInstalled() && (UI.view !== 'team' || !!T.me);
function appSync() {
  if (!/^https?:$/.test(location.protocol)) return;
  const k = appKind(), a = APPS[k]; if (k === 'team' && !T.me) return;
  if (k !== 'team' && location.pathname !== a.path) { try { history.replaceState(history.state, '', a.path + location.search + (location.hash || (k === 'owner' ? '#/owner' : '#/book'))); } catch (e) { /* keep the old address */ } }
  if (k === appKindNow) return; if (appKindNow) appPrompt = null; appKindNow = k;
  const put = (sel, tag, attrs) => { let e = document.head.querySelector(sel); if (!e) { e = document.createElement(tag); document.head.appendChild(e); } Object.keys(attrs).forEach(n => e.setAttribute(n, attrs[n])); };
  put('link[rel="manifest"]', 'link', { rel: 'manifest', href: k === 'team' ? '/api/app-manifest?t=' + T.me : '/' + k + '.webmanifest' });
  put('link[rel="apple-touch-icon"]', 'link', { rel: 'apple-touch-icon', href: '/icons/' + k + '-192.png' });
  put('meta[name="apple-mobile-web-app-title"]', 'meta', { name: 'apple-mobile-web-app-title', content: a.name });
}
const appBtn = () => appOffer() ? '<button class="ib app-get" data-app="open" aria-label="Download app to home screen" title="Download app">' + ic('download', 19) + '</button>' : '';
const appFootBtn = () => appOffer() ? '<button class="btn btn-ghost btn-sm" data-app="open">' + ic('download', 16) + ' Download the app</button>' : '';
const appIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
let appWait = 0;
/* One tap opens the phone's own Install box. The browser decides when a page may show it (a first-time visitor may have to
   wait a few seconds), so until then the button waits for it. iPhones have no install box at all, only Share → Add to Home Screen. */
async function appInstall() {
  if (!appPrompt) { appSheet('wait'); clearTimeout(appWait); appWait = setTimeout(() => { if ($('#app-pop') && !appPrompt) appSheet('none'); }, 40000); return; }
  const p = appPrompt; appPrompt = null; clearTimeout(appWait);
  try { await p.prompt(); appClose(); } catch (e) { appPrompt = p; appSheet('ready'); }   // the browser wants a fresh tap
}
function appSheet(st) {
  const k = appKind(); let h = $('#app-pop'); if (!h) { h = document.createElement('div'); h.id = 'app-pop'; document.body.appendChild(h); }
  h.innerHTML = '<div class="modal-bg" data-app="close"><div class="modal app-m" role="dialog" aria-label="Install app"><img src="/icons/' + k + '-192.png" width="84" height="84" alt=""><h2>' + esc(APPS[k].name) + '</h2>' +
    (st === 'ready' ? '<button class="btn btn-primary btn-lg btn-block" data-app="install">' + ic('download', 18) + ' Install</button>' : st === 'wait' ? '<button class="btn btn-primary btn-lg btn-block" disabled>Getting it ready…</button>' :
      '<p class="muted">' + (appIOS ? 'On iPhone, tap <b>Share</b>, then <b>Add to Home Screen</b>.' : 'It may already be installed, so check your home screen. If not, open this page in Chrome and tap download again.') + '</p>') +
    '<button class="btn btn-ghost btn-block" data-app="close">Close</button></div></div>';
}
const appClose = () => { clearTimeout(appWait); const h = $('#app-pop'); if (h) h.remove(); };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); appPrompt = e; if ($('#app-pop')) { if (navigator.userActivation && navigator.userActivation.isActive) appInstall(); else appSheet('ready'); } });
window.addEventListener('appinstalled', () => { appPrompt = null; appClose(); toast('Added to your home screen', 'good'); });
document.addEventListener('click', e => {
  const t = e.target.closest('[data-app]'); if (!t) return; const a = t.getAttribute('data-app');
  if (a === 'open' && appIOS) appSheet('none');
  else if (a === 'open' || a === 'install') appInstall();
  else if (a === 'close' && (e.target === t || t.tagName === 'BUTTON')) appClose();
});
