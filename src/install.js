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
  if (k === appKindNow) return; appKindNow = k; appPrompt = null;
  const put = (sel, tag, attrs) => { let e = document.head.querySelector(sel); if (!e) { e = document.createElement(tag); document.head.appendChild(e); } Object.keys(attrs).forEach(n => e.setAttribute(n, attrs[n])); };
  put('link[rel="manifest"]', 'link', { rel: 'manifest', href: k === 'team' ? '/api/app-manifest?t=' + T.me : '/' + k + '.webmanifest' });
  put('link[rel="apple-touch-icon"]', 'link', { rel: 'apple-touch-icon', href: '/icons/' + k + '-192.png' });
  put('meta[name="apple-mobile-web-app-title"]', 'meta', { name: 'apple-mobile-web-app-title', content: a.name });
}
const appBtn = () => appOffer() ? '<button class="ib app-get" data-app="open" aria-label="Download app to home screen" title="Download app">' + ic('download', 19) + '</button>' : '';
const appFootBtn = () => appOffer() ? '<button class="btn btn-ghost btn-sm" data-app="open">' + ic('download', 16) + ' Download the app</button>' : '';
function appSheet() {
  const k = appKind(), ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1), mob = ios || /android/i.test(navigator.userAgent);
  const steps = ios ? ['Tap the <b>Share</b> button in Safari', 'Tap <b>Add to Home Screen</b>', 'Tap <b>Add</b>'] : mob ? ['Tap <b>⋮</b> at the top right of Chrome', 'Tap <b>Add to Home screen</b> or <b>Install app</b>', 'Tap <b>Install</b>'] : ['Open the browser menu', 'Choose <b>Install</b> or <b>Add to Home screen</b>'];
  let h = $('#app-pop'); if (!h) { h = document.createElement('div'); h.id = 'app-pop'; document.body.appendChild(h); }
  h.innerHTML = '<div class="modal-bg" data-app="close"><div class="modal app-m" role="dialog" aria-label="Download app"><img src="/icons/' + k + '-192.png" width="84" height="84" alt=""><h2>' + esc(APPS[k].name) + '</h2><p class="muted">Keep it on your home screen and open it like any other app.</p>' +
    (appPrompt ? '<button class="btn btn-primary btn-lg btn-block" data-app="install">' + ic('download', 18) + ' Download</button>' : '<ol>' + steps.map(s => '<li>' + s + '</li>').join('') + '</ol>') +
    '<button class="btn btn-ghost btn-block" data-app="close">Close</button></div></div>';
}
const appClose = () => { const h = $('#app-pop'); if (h) h.remove(); };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); appPrompt = e; if ($('#app-pop')) appSheet(); });
window.addEventListener('appinstalled', () => { appPrompt = null; appClose(); toast('Added to your home screen', 'good'); });
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-app]'); if (!t) return; const a = t.getAttribute('data-app');
  if (a === 'open') appSheet();
  else if (a === 'install' && appPrompt) { const p = appPrompt; appPrompt = null; appClose(); try { await p.prompt(); } catch (x) { /* dismissed */ } }
  else if (a === 'close' && (e.target === t || t.tagName === 'BUTTON')) appClose();
});
