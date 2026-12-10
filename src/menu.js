/* =====================================================================
   OWNER · Menu — every service and category is editable here: add, delete, rename, re-price,
   mark a price as "starting price" (★), and import / auto-map prices from a sheet (CSV).
   ===================================================================== */
O.mn = { q: '', open: {}, catsOpen: false };

const saveBarHTML = () => '<div class="savebar' + (O.dirty ? ' show' : '') + '" id="savebar"><span>Unsaved changes</span><button class="btn btn-ghost btn-sm" data-act="o-discard">Discard</button><button class="btn btn-primary" data-act="o-save">' + (O.saving ? 'Saving…' : 'Save changes') + '</button></div>';

function mnRow(s, i, d) {
  const gOpt = (v, t) => '<option value="' + v + '"' + (s.g === v ? ' selected' : '') + '>' + t + '</option>';
  return '<div class="mrow' + (s.on ? '' : ' off') + '"><input class="sn" aria-label="Service name" data-set="services.' + i + '.name" value="' + esc(s.name) + '" maxlength="64">' +
    '<div class="mrow-f"><label class="mini"><span>₹</span><input inputmode="numeric" data-set="services.' + i + '.price" data-num="1" value="' + s.price + '"></label>' +
    '<label class="mini"><span>min</span><input inputmode="numeric" data-set="services.' + i + '.mins" data-num="1" value="' + s.mins + '"></label>' +
    '<label class="mini"><span>For</span><select aria-label="For" data-set="services.' + i + '.g">' + gOpt('w', 'Women') + gOpt('m', 'Men') + gOpt('u', 'Both') + '</select></label>' +
    '<label class="mini"><span>Category</span><select aria-label="Category" data-set="services.' + i + '.cat">' + catList(d).map(c => '<option value="' + esc(c.id) + '"' + (s.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label></div>' +
    '<div class="mrow-b"><label class="star' + (s.from ? ' on' : '') + '" title="Shows “from ₹X*” to customers, with a note that the final price depends on the service"><input type="checkbox" data-set="services.' + i + '.from" data-bool="1"' + (s.from ? ' checked' : '') + '><b>★</b><span>Starting price</span></label>' +
    '<label class="sw"><input type="checkbox" data-set="services.' + i + '.on" data-bool="1"' + (s.on ? ' checked' : '') + '><i></i><span>' + (s.on ? 'On' : 'Off') + '</span></label>' +
    '<button class="icon-b" aria-label="Delete ' + esc(s.name) + '" data-act="o-rm-svc" data-arg="' + i + '">' + ic('trash', 18) + '</button></div></div>';
}

function mnListHTML() {
  const d = oDraft(), qs = O.mn.q.trim().toLowerCase();
  const groups = catList(d).map(c => ({ c, rows: d.services.map((s, i) => ({ s, i })).filter(x => x.s.cat === c.id && (!qs || x.s.name.toLowerCase().includes(qs))) }));
  const known = new Set(catList(d).map(c => c.id)), stray = d.services.map((s, i) => ({ s, i })).filter(x => !known.has(x.s.cat) && (!qs || x.s.name.toLowerCase().includes(qs)));
  if (stray.length) groups.push({ c: { id: '_', name: 'No category' }, rows: stray });
  const shown = groups.filter(g => g.rows.length || !qs);
  if (!shown.length || (qs && !shown.some(g => g.rows.length))) return '<div class="empty sm"><b>Nothing matches “' + esc(O.mn.q.trim()) + '”</b><p>Try a shorter word, or add it as a new service.</p></div>';
  return shown.map(g => '<details class="card fold-card mn-cat" data-cat="' + esc(g.c.id) + '"' + (qs || O.mn.open[g.c.id] ? ' open' : '') + '><summary><h2>' + esc(g.c.name) + '</h2><small>' + g.rows.filter(x => x.s.on).length + ' of ' + g.rows.length + ' shown to customers</small></summary>' +
    g.rows.map(x => mnRow(x.s, x.i, d)).join('') + (g.c.id !== '_' ? '<button class="btn btn-ghost btn-sm" data-act="o-add-svc" data-arg="' + esc(g.c.id) + '">' + ic('plus', 16) + ' Add to ' + esc(g.c.name) + '</button>' : '') + '</details>').join('');
}

function mnCatsHTML() {
  const d = oDraft(), cats = catList(d);
  return '<details class="card fold-card" id="cats-fold"' + (O.mn.catsOpen ? ' open' : '') + '><summary><h2>Categories</h2><small>' + cats.length + ' · rename, reorder, add</small></summary>' +
    cats.map((c, i) => { const n = d.services.filter(s => s.cat === c.id).length;
      return '<div class="trow cat-r"><input aria-label="Category name" data-set="cats.' + i + '.name" value="' + esc(c.name) + '" maxlength="40"><small class="cat-n">' + n + '</small>' +
        '<button class="icon-b" aria-label="Move up" data-act="o-cat-mv" data-arg="' + i + '|-1"' + (i ? '' : ' disabled') + '>▲</button><button class="icon-b" aria-label="Move down" data-act="o-cat-mv" data-arg="' + i + '|1"' + (i < cats.length - 1 ? '' : ' disabled') + '>▼</button>' +
        '<button class="icon-b" aria-label="Delete category" data-act="o-cat-rm" data-arg="' + i + '">' + ic('trash', 18) + '</button></div>'; }).join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-cat-add">' + ic('plus', 16) + ' Add category</button></details>';
}

function mnBundlesHTML() {
  const d = oDraft();
  return '<details class="card fold-card" id="bn-fold"' + (O.mn.bundlesOpen ? ' open' : '') + '><summary><h2>' + ic('gift', 20) + ' Bundles</h2><small>' + d.bundles.filter(b => b.on).length + ' live · auto-applied when a customer picks all the services</small></summary>' +
    d.bundles.map((b, i) => { const sum = b.items.reduce((a, id) => a + ((d.services.find(s => s.id === id) || {}).price || 0), 0);
      return '<div class="brow' + (b.on ? '' : ' off') + '"><div class="brow-h"><input class="sn" aria-label="Bundle name" data-set="bundles.' + i + '.name" value="' + esc(b.name) + '" maxlength="32">' +
        '<label class="mini"><span>₹</span><input inputmode="numeric" data-set="bundles.' + i + '.price" data-num="1" value="' + b.price + '"></label>' +
        '<label class="sw"><input type="checkbox" data-set="bundles.' + i + '.on" data-bool="1"' + (b.on ? ' checked' : '') + '><i></i><span>' + (b.on ? 'On' : 'Off') + '</span></label>' +
        '<button class="icon-b" aria-label="Remove bundle" data-act="o-rm-bundle" data-arg="' + i + '">' + ic('trash', 18) + '</button></div>' +
        '<small class="b-sum">' + (b.items.length > 1 ? 'Separately ' + inr(sum) + ' → customer saves ' + inr(Math.max(0, sum - b.price)) : 'Pick at least 2 services') + '</small>' +
        '<details class="b-pick"><summary>Services in this bundle (' + b.items.length + ')</summary><div class="chips wrap">' + d.services.filter(s => s.on).map(s => '<button class="chip-b' + (b.items.includes(s.id) ? ' on' : '') + '" data-act="o-b-item" data-arg="' + i + '|' + esc(s.id) + '">' + esc(s.name) + '</button>').join('') + '</div></details></div>'; }).join('') +
    '<button class="btn btn-ghost btn-sm" data-act="o-add-bundle">' + ic('plus', 16) + ' Add bundle</button></details>';
}

function menuHTML() {
  if (O.sample) return '<div class="empty"><div class="empty-ic">' + ic('scissors', 28) + '</div><b>The menu is live-only</b><p>Switch back to live data to edit your services and prices.</p><button class="btn btn-primary" data-act="o-sample-off">Back to live</button></div>';
  const d = oDraft(), live = d.services.filter(s => s.on).length;
  return '<div class="menu-w"><section class="card"><div class="card-h"><h2>Menu</h2><small>' + live + ' shown to customers · ' + d.services.length + ' in total</small></div>' +
    '<p class="fine left">Everything here is editable. ★ marks a starting price — customers see “from ₹X*” and a note that the final price depends on the service. Customers only ever see services that are On.</p>' +
    '<div class="mn-tools"><label class="svc-q">' + ic('search', 16) + '<input id="mn-q" type="search" placeholder="Search your menu…" value="' + esc(O.mn.q) + '" autocomplete="off" aria-label="Search your menu"></label>' +
    '<button class="btn btn-primary btn-sm" data-act="o-add-svc">' + ic('plus', 16) + ' Add service</button><button class="btn btn-ghost btn-sm" data-act="o-imp-open">' + ic('sheet', 16) + ' Import prices</button></div></section>' +
    '<div id="mn-list">' + mnListHTML() + '</div>' + mnCatsHTML() + mnBundlesHTML() + '</div>';
}

/* ---------- price import: CSV text → services (auto-mapped by headers) ---------- */
function csvParse(text) {
  const rows = []; let row = [], f = '', q = false;
  text = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === '\t') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x));
}
const mnNorm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const mnTitle = s => String(s || '').toLowerCase().replace(/\b[a-z]/g, m => m.toUpperCase()).replace(/\bO3\+/gi, 'O3+');
function mnPrices(cell) {
  const out = []; const re = /(\d[\d,]*)\s*(\*)?/g; let m; const txt = String(cell || '').replace(/₹|rs\.?/gi, '');
  while ((m = re.exec(txt)) && out.length < 2) { const v = +m[1].replace(/,/g, ''); if (v > 0 && v < 200000) out.push({ price: v, from: !!m[2] }); }
  return out;
}
/* Finds the header row (a "Service/Item/Name" column plus price columns), reads all-caps / price-less rows as category headings. */
function mnParse(text) {
  const rows = csvParse(text), items = [];
  let hi = rows.findIndex(r => r.some(c => /^(service|item|name|treatment)/i.test(c)) && r.some(c => /men|women|cost|price|₹|rate|brazilian|threading|bleach|wax/i.test(c)));
  if (hi < 0) return { items, error: 'Could not find a header row. Use a first row like: Service, Men (₹), Women (₹)  — or: Service, Price.' };
  const head = rows[hi], nameCol = head.findIndex(c => /^(service|item|name|treatment)/i.test(c));
  const cols = head.map((c, i) => ({ c, i })).filter(x => x.i !== nameCol && x.c);
  let cat = 'Imported';
  for (let r = hi + 1; r < rows.length; r++) {
    const row = rows[r], name = (row[nameCol] || '').trim(); if (!name) continue;
    if (/^\*|^additional|^note/i.test(name)) continue;
    const any = cols.some(x => mnPrices(row[x.i]).length);
    if (!any) { cat = /^[A-Z0-9 &,\-\/()']+$/.test(name) ? mnTitle(name) : name; continue; }
    cols.forEach(x => {
      const ps = mnPrices(row[x.i]); if (!ps.length) return;
      const lbl = x.c.replace(/\(₹\)|₹|\(rs\.?\)/gi, '').trim(), g = /\bwomen\b|\bladies\b|\bfemale\b/i.test(lbl) ? 'w' : /\bmen\b|\bgents\b|\bmale\b/i.test(lbl) ? 'm' : 'u';
      const variant = g === 'u' && !/^(cost|price|rate|mrp)$/i.test(lbl) && cols.length > 1 ? mnTitle(lbl) : '';
      ps.forEach((p, k) => items.push({ name: name + (variant ? ' (' + variant + ')' : '') + (ps.length > 1 ? ' (' + (k + 1) + ')' : ''), cat, g, price: p.price, from: p.from }));
    });
  }
  return { items, error: items.length ? '' : 'No prices found in that sheet.' };
}
/* compare to the current draft menu: matched by name + audience */
function mnPlan(items) {
  const d = oDraft(), key = (n, g) => mnNorm(n) + '|' + g;
  const have = new Map(); d.services.forEach((s, i) => have.set(key(s.name, s.g), i));
  return items.map(it => { const i = have.get(key(it.name, it.g)) ; if (i == null) return Object.assign({ st: 'new' }, it); const s = d.services[i]; return Object.assign({ st: s.price !== it.price || !!s.from !== !!it.from ? 'changed' : 'same', i, was: s.price }, it); });
}
function importModalHTML() {
  const m = O.modal, plan = m.plan || [], c = k => plan.filter(x => x.st === k).length;
  return '<div class="modal-bg" data-act="o-close"><div class="modal wide" role="dialog" aria-label="Import prices" data-stop="1"><h2>Import prices</h2>' +
    '<p class="muted">Paste your price sheet or pick a CSV file. Headers are mapped automatically (Service · Men · Women · Cost…), a <b>*</b> after a price becomes a ★ starting price, and rows without prices become categories. Nothing is deleted — existing services are only updated.</p>' +
    '<div class="imp-src"><label class="btn btn-ghost btn-sm file-b">' + ic('download', 16) + ' Choose CSV file<input id="imp-file" type="file" accept=".csv,text/csv,text/plain" hidden></label>' +
    '<span class="imp-or">or paste a published Google Sheet link</span><input id="imp-url" placeholder="https://docs.google.com/spreadsheets/d/…" autocapitalize="off" spellcheck="false"><button class="btn btn-ghost btn-sm" data-act="o-imp-url">Load</button></div>' +
    '<textarea id="imp-text" rows="6" placeholder="Service,Men (₹),Women (₹)&#10;HAIR CUTS&#10;Hair Cut,340,750">' + esc(m.text || '') + '</textarea>' +
    (m.err ? '<div class="alert bad">' + esc(m.err) + '</div>' : '') +
    (plan.length ? '<p class="hint"><b>' + c('new') + '</b> new · <b>' + c('changed') + '</b> price changes · ' + c('same') + ' unchanged</p><div class="imp-prev">' + plan.filter(x => x.st !== 'same').slice(0, 60).map(x => '<div class="imp-r ' + x.st + '"><span>' + (x.st === 'new' ? 'NEW' : 'EDIT') + '</span><b>' + esc(x.name) + '</b><small>' + esc(x.cat) + ' · ' + (x.g === 'w' ? 'Women' : x.g === 'm' ? 'Men' : 'Both') + '</small><em>' + (x.st === 'changed' ? inr(x.was) + ' → ' : '') + inr(x.price) + (x.from ? '*' : '') + '</em></div>').join('') + (plan.filter(x => x.st !== 'same').length > 60 ? '<p class="fine">…and ' + (plan.filter(x => x.st !== 'same').length - 60) + ' more</p>' : '') + '</div>' : '') +
    '<div class="m-act"><button class="btn btn-ghost" data-act="o-close">Cancel</button><button class="btn btn-primary" data-act="o-imp-apply"' + (plan.some(x => x.st !== 'same') ? '' : ' disabled') + '>Apply to menu</button></div></div></div>';
}
function impRefresh(text) {
  const m = O.modal; if (!m || m.type !== 'import') return;
  m.text = text; const r = text.trim() ? mnParse(text) : { items: [], error: '' }; m.err = r.error; m.plan = mnPlan(r.items);
  const host = $('#modal-host'); if (host) { const ta = $('#imp-text'), pos = ta ? ta.selectionStart : 0; host.innerHTML = modalHTML(); const n = $('#imp-text'); if (n && ta) { n.focus({ preventScroll: true }); try { n.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }
}

/* ---------- actions ---------- */
async function menuAct(a, arg) {
  if (a === 'o-add-svc') {
    const d = oDraft(), cat = arg || (catList(d)[0] || {}).id || 'hair', id = 'x' + Date.now().toString(36);
    d.services.push({ id, name: 'New service', cat, g: 'u', mins: 30, price: 500, disp: dispBase(d), on: true });
    O.dirty = true; O.mn.open[cat] = true; O.mn.q = ''; renderOwner();
    const row = $$('.mn-cat[data-cat="' + cat + '"] .mrow .sn'), last = row[row.length - 1]; if (last) { last.scrollIntoView({ block: 'center' }); last.focus(); last.select(); }
    return true;
  }
  if (a === 'o-rm-svc') {
    const d = oDraft(), s = d.services[+arg]; if (!s) return true;
    if (!window.confirm('Delete “' + s.name + '”?\n\nIt disappears from the menu and from any bundle. Past bookings keep their record.')) return true;
    d.services.splice(+arg, 1); d.bundles.forEach(b => { b.items = b.items.filter(id => id !== s.id); }); d.bundles = d.bundles.filter(b => b.items.length > 1);
    O.dirty = true; renderOwner(); toast('Deleted — tap Save to keep it.', 'info', 3500); return true;
  }
  if (a === 'o-cat-add') { const d = oDraft(); d.cats = catList(d).slice(); d.cats.push({ id: 'c' + Date.now().toString(36), name: 'New category', k: 'hair', ic: 'sparkle' }); O.dirty = true; O.mn.catsOpen = true; renderOwner(); const r = $$('.cat-r input'); if (r.length) { const l = r[r.length - 1]; l.focus(); l.select(); } return true; }
  if (a === 'o-cat-rm') { const d = oDraft(); d.cats = catList(d).slice(); const c = d.cats[+arg]; if (!c) return true; if (d.services.some(s => s.cat === c.id)) { toast('Move or delete the services in “' + c.name + '” first.', 'info', 4200); return true; } if (d.cats.length < 2) { toast('Keep at least one category.', 'info'); return true; } d.cats.splice(+arg, 1); O.dirty = true; O.mn.catsOpen = true; renderOwner(); return true; }
  if (a === 'o-cat-mv') { const p = arg.split('|'), i = +p[0], j = i + +p[1], d = oDraft(); d.cats = catList(d).slice(); if (j < 0 || j >= d.cats.length) return true; const t = d.cats[i]; d.cats[i] = d.cats[j]; d.cats[j] = t; O.dirty = true; O.mn.catsOpen = true; renderOwner(); return true; }
  if (a === 'o-imp-open') { O.modal = { type: 'import', text: '', plan: [], err: '' }; renderOwner(); return true; }
  if (a === 'o-imp-url') {
    const u = (($('#imp-url') || {}).value || '').trim(); if (!u) { toast('Paste the sheet link first.', 'info'); return true; }
    try { const r = await api('/api/owner/fetch-csv', { pin: O.pin, body: { url: u } }); impRefresh(r.csv || ''); } catch (e) { if (O.modal) { O.modal.err = e.message; oRefreshModal(); } }
    return true;
  }
  if (a === 'o-imp-apply') {
    const m = O.modal; if (!m || !m.plan) return true; const d = oDraft(); d.cats = catList(d).slice();
    const catId = name => { const n = mnNorm(name); let c = d.cats.find(x => mnNorm(x.name) === n); if (!c) { c = { id: 'c' + Date.now().toString(36) + d.cats.length, name: String(name).slice(0, 40), k: 'hair', ic: 'sparkle' }; d.cats.push(c); } return c.id; };
    let added = 0, edited = 0;
    m.plan.forEach(x => {
      if (x.st === 'changed') { const s = d.services[x.i]; s.price = x.price; s.from = x.from ? true : undefined; edited++; }
      else if (x.st === 'new') { d.services.push(Object.assign({ id: 'x' + Date.now().toString(36) + added, name: x.name.slice(0, 64), cat: catId(x.cat), g: x.g, mins: 30, price: x.price, disp: dispBase(d), on: true }, x.from ? { from: true } : {})); added++; }
    });
    O.modal = null; O.dirty = true; renderOwner(); toast('Imported — ' + added + ' new, ' + edited + ' updated. Check the minutes, then tap Save.', 'good', 6000); return true;
  }
  return false;
}
function menuChange(e) {
  const t = e.target;
  if (t.id === 'imp-file' && t.files && t.files[0]) { const f = t.files[0]; if (f.size > 1000000) { toast('That file is too large.', 'bad'); return true; } const r = new FileReader(); r.onload = () => impRefresh(String(r.result || '')); r.readAsText(f); t.value = ''; return true; }
  if (t.hasAttribute && t.hasAttribute('data-set') && /^services\.\d+\.cat$/.test(t.getAttribute('data-set'))) { setPath(oDraft(), t.getAttribute('data-set'), t.value); O.dirty = true; renderOwner(); return true; }
  return false;
}
function menuInput(e) {
  const t = e.target;
  if (t.id === 'mn-q') { O.mn.q = t.value; const l = $('#mn-list'); if (l) l.innerHTML = mnListHTML(); return true; }
  if (t.id === 'imp-text') { clearTimeout(menuInput.tm); menuInput.tm = setTimeout(() => impRefresh(t.value), 250); return true; }
  return false;
}
