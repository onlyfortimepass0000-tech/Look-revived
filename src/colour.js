/* =====================================================================
   COLOUR · which shades and volume were used on a visit (stylist page and owner), from the salon's colour sheet.
   Saving takes the tubes off stock. Also the colour-tube count in Owner → More → Stock.
   ===================================================================== */
const COLOUR_SVC = /colou?r|highlight|streak|ombre|root ?touch/i;
const isColourVisit = b => (b.items || []).some(i => COLOUR_SVC.test(i.name));
const CL = { b: null, owner: false, range: 'mj', sel: new Map(), vol: '', q: '', err: '', busy: false };
function rangeFor(b) {
  const n = (b.items || []).map(i => i.name).find(x => COLOUR_SVC.test(x)) || '';
  return /majirel/i.test(n) ? 'mj' : /inoa|diari/i.test(n) ? 'in' : /schwarz/i.test(n) ? (/no ammonia/i.test(n) ? 'ze' : 'ro') : 'mj';
}
/* the line + button shown under a booking */
function colourRow(b, act) {
  const t = colourText(b.colour), big = isColourVisit(b);
  return '<div class="cl-row">' + (t ? '<span><b>Colour</b> ' + esc(t) + '</span>' : '') + '<button type="button" class="' + (big && !t ? 'btn btn-ghost btn-sm' : 'linkb') + '" data-act="' + act + '" data-arg="' + esc(b.id) + '">' + (t ? 'Change' : big ? 'Record colour used' : '+ Colour') + '</button></div>';
}
function colourOpen(b, owner) {
  const c = b.colour || {};
  Object.assign(CL, { b, owner, q: '', err: '', busy: false, vol: c.vol || '', sel: new Map((c.lines || []).map(l => [l.id, l.qty])) });
  CL.range = c.lines && c.lines.length ? c.lines[0].id.split(':')[1] : rangeFor(b);
  let h = $('#cl-pop'); if (!h) { h = document.createElement('div'); h.id = 'cl-pop'; document.body.appendChild(h); h.addEventListener('click', colourClick); h.addEventListener('input', e => { if (e.target.id === 'cl-q') { CL.q = e.target.value; const g = $('#cl-grid'); if (g) g.innerHTML = colourGrid(); } }); }
  colourDraw();
}
function colourClose() { CL.b = null; const h = $('#cl-pop'); if (h) h.remove(); }
function colourGrid() {
  const r = SHADE_RANGES.find(x => x.id === CL.range) || SHADE_RANGES[0], q = CL.q.trim().toLowerCase();
  const list = r.nos.filter(no => !q || no.toLowerCase().includes(q));
  return list.length ? list.map(no => { const id = shadeId(r.id, no); return '<button type="button" class="cl-no' + (CL.sel.has(id) ? ' on' : '') + '" data-act="c-no" data-arg="' + esc(id) + '">' + esc(no) + '</button>'; }).join('') : '<p class="muted">No shade “' + esc(CL.q) + '” in ' + esc(r.name) + '.</p>';
}
function colourDraw() {
  const h = $('#cl-pop'); if (!h || !CL.b) return;
  const keep = $('.modal', h), y = keep ? keep.scrollTop : 0;
  const chips = Array.from(CL.sel).map(([id, qty]) => '<div class="cl-pick"><b>' + esc(shadeName(id)) + '</b><span><button type="button" class="icon-b" aria-label="Less" data-act="c-qty" data-arg="' + esc(id) + '|-0.25">−</button><em>' + qty + ' tube</em><button type="button" class="icon-b" aria-label="More" data-act="c-qty" data-arg="' + esc(id) + '|0.25">+</button><button type="button" class="linkb bad" data-act="c-no" data-arg="' + esc(id) + '">Remove</button></span></div>').join('');
  h.innerHTML = '<div class="modal-bg"><div class="modal cl" role="dialog" aria-label="Colour used"><h2>Colour used</h2><p class="muted">' + esc(CL.b.name) + ' · ' + esc(itemsText(CL.b)) + '</p>' +
    '<div class="chips">' + SHADE_RANGES.map(r => '<button type="button" class="chip-b' + (CL.range === r.id ? ' on' : '') + '" data-act="c-range" data-arg="' + r.id + '">' + esc(r.name) + '</button>').join('') + '</div>' +
    '<p class="fine left">' + esc((SHADE_RANGES.find(x => x.id === CL.range) || {}).brand) + ((SHADE_RANGES.find(x => x.id === CL.range) || {}).note ? ' · ' + esc(SHADE_RANGES.find(x => x.id === CL.range).note) : '') + '. Tap one or more numbers; you can mix ranges.</p>' +
    '<input id="cl-q" class="cl-q" inputmode="text" autocomplete="off" placeholder="Type a number…" aria-label="Search shade number" value="' + esc(CL.q) + '"><div class="cl-grid" id="cl-grid">' + colourGrid() + '</div>' +
    (chips ? '<h4 class="hr-sub">Picked</h4>' + chips : '') +
    '<h4 class="hr-sub">Volume</h4><div class="chips">' + VOLUMES.map(v => '<button type="button" class="chip-b' + (CL.vol === v ? ' on' : '') + '" data-act="c-vol" data-arg="' + esc(v) + '">' + esc(v) + '</button>').join('') + '</div>' +
    (CL.err ? '<div class="alert bad">' + esc(CL.err) + '</div>' : '') +
    '<div class="m-act"><button type="button" class="btn btn-ghost" data-act="c-close">Cancel</button><button type="button" class="btn btn-primary" data-act="c-save">' + (CL.busy ? 'Saving…' : 'Save colour') + '</button></div></div></div>';
  const m = $('.modal', h); if (m) m.scrollTop = y;
}
async function colourSave() {
  if (CL.busy || !CL.b) return; CL.busy = true; CL.err = ''; colourDraw();
  const body = { id: CL.b.id, vol: CL.vol, lines: Array.from(CL.sel).map(([id, qty]) => ({ id, qty })) }, id = CL.b.id, owner = CL.owner;
  try {
    const d = await api(owner ? '/api/owner/colour' : '/api/me/colour', owner ? { pin: O.pin, body } : { st: T.me, body });
    const map = owner ? O.live : T.live, b = map.get(id); if (b) map.set(id, Object.assign({}, b, { colour: d.colour }));
    colourClose(); toast('Colour saved', 'good');
    if (owner) { K.d = null; if (O.modal && O.modal.type === 'collect') { const e = $('#m-colour'); if (e && b) e.innerHTML = colourRow(O.live.get(id), 'o-colour'); } else renderOwner(); } else renderTeam();
  } catch (e) { CL.busy = false; CL.err = e.message; colourDraw(); }
}
function colourClick(e) {
  e.stopPropagation();
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.getAttribute('data-act'), arg = el.getAttribute('data-arg') || '';
  if (a === 'c-close') { colourClose(); return; }
  if (a === 'c-save') { colourSave(); return; }
  if (a === 'c-range') { CL.range = arg; CL.q = ''; }
  if (a === 'c-vol') CL.vol = CL.vol === arg ? '' : arg;
  if (a === 'c-no') { if (CL.sel.has(arg)) CL.sel.delete(arg); else CL.sel.set(arg, 1); }
  if (a === 'c-qty') { const p = arg.split('|'); CL.sel.set(p[0], Math.max(0.25, Math.min(10, (CL.sel.get(p[0]) || 1) + +p[1]))); }
  colourDraw();
}

/* Stock tab: tube count per shade */
function kShadeHTML() {
  const d = K.d, by = {}; d.items.forEach(i => { if (i.id.startsWith('sh:')) by[i.id] = i; });
  const r = SHADE_RANGES.find(x => x.id === (K.shade || 'mj')) || SHADE_RANGES[0];
  return '<section class="card k-shades"><div class="card-h"><h2>Colour tubes</h2><small>count · used this month</small></div><div class="chips">' + SHADE_RANGES.map(x => '<button type="button" class="chip-b' + (r.id === x.id ? ' on' : '') + '" data-act="k-shade" data-arg="' + x.id + '">' + esc(x.name) + '</button>').join('') + '</div>' +
    '<p class="fine left">Tap − / + to set how many tubes you have. Tap a number to set an exact count or a minimum for the reorder list. Using a shade on a visit takes it off here.</p>' +
    r.nos.map(no => { const id = shadeId(r.id, no), i = by[id]; if (!i) return ''; const u = (d.used || {})[id] || 0; return '<div class="k-sh' + (i.min > 0 && i.stock <= i.min ? ' low' : '') + '"><button class="linkb" data-act="k-item-edit" data-arg="' + esc(id) + '">' + esc(no) + '</button><small>' + (u ? 'used ' + kQty(u) : '') + '</small><div class="k-step"><button class="icon-b" aria-label="One less" data-act="k-adj" data-arg="' + esc(id) + '|-1">−</button><span><b>' + kQty(i.stock) + '</b></span><button class="icon-b" aria-label="One more" data-act="k-adj" data-arg="' + esc(id) + '|1">+</button></div></div>'; }).join('') + '</section>';
}
