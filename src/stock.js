/* =====================================================================
   STOCK · Owner → More → Stock. Items with minimum-level alerts, distributor bills (paid / unpaid, CSV),
   and a monthly distributor ledger: brought forward + purchases − payments = carried forward.
   ===================================================================== */
const K = { d: null, tab: 'stock', month: nowIST().date.slice(0, 7), dist: '', form: '', busy: false, err: '' };
const kMoney = n => (n < 0 ? '−' : '') + inr(Math.abs(n));
const kQty = n => String(Math.round(n * 100) / 100);
const kMonthLabel = m => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const kShift = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const kDist = id => ((K.d && K.d.dists) || []).find(x => x.id === id) || { name: '—' };
async function stockLoad(force) {
  if (K.d && !force) return;
  try { K.d = await api('/api/owner/inv', { pin: O.pin }); K.err = ''; } catch (e) { K.err = e.message; }
  if (isOwn() && O.tab === 'more' && O.more === 'stock') renderOwner();
}
async function stockOp(body, okMsg) {
  if (K.busy) return false; K.busy = true;
  try { K.d = await api('/api/owner/inv', { pin: O.pin, body }); K.err = ''; if (okMsg) toast(okMsg, 'good'); K.busy = false; return true; }
  catch (e) { K.busy = false; toast(e.message, 'bad'); return false; }
}
const kv_ = id => { const e = document.getElementById(id); return e ? e.value : ''; };
function kBalance(dist, upto) {   // what we owe a distributor before `upto` (a date), or in total when upto is omitted
  const d = K.d, di = d.dists.find(x => x.id === dist) || { opening: 0 };
  return di.opening + d.bills.filter(b => b.dist === dist && (!upto || b.day < upto)).reduce((a, b) => a + b.amount, 0) - d.pays.filter(p => p.dist === dist && (!upto || p.day < upto)).reduce((a, p) => a + p.amount, 0);
}
function kLedger(month) {
  const d = K.d, from = month + '-01', to = month + '-31';
  return d.dists.map(di => {
    const bf = kBalance(di.id, from), purch = d.bills.filter(b => b.dist === di.id && b.day >= from && b.day <= to).reduce((a, b) => a + b.amount, 0), paid = d.pays.filter(p => p.dist === di.id && p.day >= from && p.day <= to).reduce((a, p) => a + p.amount, 0);
    return { id: di.id, name: di.name, brands: di.brands, bf, purch, paid, cf: bf + purch - paid };
  });
}
function kCsv(name, rows) {
  const t = '\ufeff' + rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/* How much of each bill is still to pay. A payment made against one bill goes to that bill; every other payment clears the
   old balance first, then the oldest bills. */
function kLeft(b) {
  const d = K.d;
  if (!d.left) {
    d.left = {};
    d.dists.forEach(di => {
      let pool = -di.opening; const mine = d.bills.filter(x => x.dist === di.id).sort(kOld), own = {};
      d.pays.forEach(p => { if (p.dist !== di.id) return; if (p.bill && mine.some(x => x.id === p.bill)) own[p.bill] = (own[p.bill] || 0) + p.amount; else pool += p.amount; });
      mine.forEach(x => { const o = own[x.id] || 0; d.left[x.id] = Math.max(0, x.amount - o); pool += Math.max(0, o - x.amount); });
      mine.forEach(x => { const t = Math.min(Math.max(0, pool), d.left[x.id]); d.left[x.id] -= t; pool -= t; });
    });
  }
  return d.left[b.id] == null ? b.amount : d.left[b.id];
}
const kOld = (a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at || 0) - (b.at || 0);
const kStat = b => { const l = kLeft(b); return l <= 0 ? 'Paid' : l < b.amount ? inr(l) + ' left' : 'Unpaid'; };
const kChip = b => '<span class="chip ' + (kLeft(b) <= 0 ? 'good' : 'warn') + '">' + kStat(b) + '</span>';
const kOwe = n => n < 0 ? 'Advance ' + inr(-n) : inr(n);
const kDate = day => longDay(day) + (day.slice(0, 4) !== nowIST().date.slice(0, 4) ? ' ' + day.slice(0, 4) : '');
const kAt = t => { if (!t) return ''; const x = new Date(t + IST * 60000), day = x.toISOString().slice(0, 10); return dNum(day) + ' ' + mName(day) + ', ' + fmtTime(x.getUTCHours() * 60 + x.getUTCMinutes()); };

function stockHTML() {
  const seg = '<div class="k-seg">' + [['stock', 'Stock'], ['bills', 'Bills'], ['ledger', 'Ledger']].map(x => '<button class="' + (K.tab === x[0] ? 'on' : '') + '" data-act="k-tab" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' + (K.d ? '<div class="k-pdf"><button class="btn btn-ghost btn-sm" data-act="k-pdf">' + ic('download', 15) + ' ' + { stock: 'Stock', bills: 'Bills', ledger: 'Ledger' }[K.tab] + ' PDF</button></div>' : '');
  if (!K.d) return '<div class="more-body">' + seg + (K.err ? '<div class="alert bad">' + esc(K.err) + '</div>' : '<div class="skeleton" style="height:120px"></div>') + '</div>';
  return '<div class="more-body k-wrap">' + seg + (K.tab === 'bills' ? kBillsHTML() : K.tab === 'ledger' ? (K.hist && K.d.dists.some(x => x.id === K.hist) ? kHistHTML() : kLedgerHTML()) : kStockHTML()) + '</div>';
}
function kStockHTML() {
  const d = K.d, low = d.items.filter(i => i.min > 0 && i.stock <= i.min), other = d.items.filter(i => !i.id.startsWith('sh:'));
  let h = '';
  if (low.length) {
    const by = {}; low.forEach(i => { (by[i.dist || ''] = by[i.dist || ''] || []).push(i); });
    h += '<section class="card k-low"><div class="card-h"><h2>Reorder now <em class="pill bad">' + low.length + '</em></h2></div>' + Object.keys(by).map(did => '<div class="k-lowg"><b>' + esc(did ? kDist(did).name : 'No distributor set') + '</b>' + by[did].map(i => '<div class="k-lowi"><span>' + esc(i.name) + '</span><em>' + kQty(i.stock) + ' / min ' + kQty(i.min) + ' ' + esc(i.unit) + '</em></div>').join('') + '</div>').join('') + '<button class="btn btn-ghost btn-sm" data-act="k-copy-low">Copy reorder list</button></section>';
  }
  h += '<div class="k-bar"><h3 class="sec-h">Items <em class="pill">' + other.length + '</em></h3><button class="btn btn-primary btn-sm" data-act="k-item-new">' + ic('plus', 14) + ' Add item</button></div>';
  if (K.form === 'item' || (K.form || '').startsWith('item:')) h += kItemForm();
  const brands = {}; other.forEach(i => { (brands[i.brand || 'Other'] = brands[i.brand || 'Other'] || []).push(i); });
  h += Object.keys(brands).sort().map(b => '<section class="card k-brand"><div class="card-h"><h2>' + esc(b) + '</h2></div>' + brands[b].map(i => '<div class="k-item' + (i.min > 0 && i.stock <= i.min ? ' low' : '') + '"><div class="k-in"><b>' + esc(i.name) + '</b><small>' + (i.dist ? esc(kDist(i.dist).name) : 'no distributor') + ' · min ' + kQty(i.min) + '</small></div><div class="k-step"><button class="icon-b" aria-label="One less" data-act="k-adj" data-arg="' + esc(i.id) + '|-1">−</button><span><b>' + kQty(i.stock) + '</b><small>' + esc(i.unit) + '</small></span><button class="icon-b" aria-label="One more" data-act="k-adj" data-arg="' + esc(i.id) + '|1">+</button></div><div class="k-ia"><button class="linkb" data-act="k-item-edit" data-arg="' + esc(i.id) + '">Edit</button><button class="linkb bad" data-act="k-item-del" data-arg="' + esc(i.id) + '">Delete</button></div></div>').join('') + '</section>').join('');
  h += kShadeHTML();
  if (!other.length) h += '<div class="empty sm"><div class="empty-ic">' + ic('cal', 24) + '</div><b>No items yet</b><p>Tap “Add item” for each product you keep in stock. Set a minimum and you’ll get a reorder list when it runs low.</p></div>';
  return h;
}
function kItemForm() {
  const d = K.d, id = (K.form.split(':')[1] || ''), it = d.items.find(x => x.id === id) || { name: '', brand: '', unit: 'pcs', stock: 0, min: 0, dist: '' };
  return '<section class="card k-form"><h3 class="sec-h">' + (id ? 'Edit item' : 'New item') + '</h3><label class="fld"><span>Item name</span><input id="ki-name" maxlength="60" value="' + esc(it.name) + '" placeholder="e.g. Majirel 6.1"></label>' +
    '<div class="two"><label class="fld"><span>Brand</span><input id="ki-brand" maxlength="40" value="' + esc(it.brand) + '" list="k-brands" placeholder="L’Oréal"><datalist id="k-brands">' + Array.from(new Set(d.dists.map(x => x.brands).join(', ').split(',').map(s => s.trim()).filter(Boolean))).map(b => '<option value="' + esc(b) + '">').join('') + '</datalist></label><label class="fld"><span>Unit</span><input id="ki-unit" maxlength="12" value="' + esc(it.unit) + '" placeholder="tube / bottle / box"></label></div>' +
    '<div class="two"><label class="fld"><span>In stock now</span><input id="ki-stock" inputmode="decimal" value="' + esc(kQty(it.stock)) + '"></label><label class="fld"><span>Minimum (alert at or below)</span><input id="ki-min" inputmode="decimal" value="' + esc(kQty(it.min)) + '"></label></div>' +
    '<label class="fld"><span>Distributor</span><select id="ki-dist"><option value="">— none —</option>' + d.dists.map(x => '<option value="' + esc(x.id) + '"' + (x.id === it.dist ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.brands) + ')</option>').join('') + '</select></label>' +
    '<div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-item-save" data-arg="' + esc(id) + '">Save item</button></div></section>';
}
function kMonthBar() {
  return '<div class="k-month"><button class="icon-b" aria-label="Previous month" data-act="k-month" data-arg="-1">‹</button><b>' + kMonthLabel(K.month) + '</b><button class="icon-b" aria-label="Next month" data-act="k-month" data-arg="1">›</button></div>';
}
function kBillsHTML() {
  const d = K.d, from = K.month + '-01', to = K.month + '-31', list = d.bills.filter(b => b.day >= from && b.day <= to && (!K.dist || b.dist === K.dist));
  const tot = list.reduce((a, b) => a + b.amount, 0), unpaid = list.reduce((a, b) => a + kLeft(b), 0);
  let h = kMonthBar() + '<div class="k-bar"><select id="kb-f" data-act-change="k-filter" aria-label="Distributor filter"><option value="">All distributors</option>' + d.dists.map(x => '<option value="' + esc(x.id) + '"' + (x.id === K.dist ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select><button class="btn btn-primary btn-sm" data-act="k-bill-new">' + ic('plus', 14) + ' Add bill</button></div>';
  if (K.form === 'bill') h += kBillForm();
  h += '<div class="k-sum"><div><small>Total · ' + list.length + ' bill' + (list.length === 1 ? '' : 's') + '</small><b>' + inr(tot) + '</b></div><div><small>Unpaid</small><b class="' + (unpaid ? 'bad' : '') + '">' + inr(unpaid) + '</b></div></div>';
  h += list.length ? list.map(b => '<article class="card k-bill"><div class="k-bt"><div><b>' + esc(kDist(b.dist).name) + '</b><small>Invoice ' + esc(b.no || '—') + ' · ' + esc(kDate(b.day)) + '</small>' + (b.at ? '<small>Added ' + esc(kAt(b.at)) + '</small>' : '') + '</div><div class="k-ba"><b>' + inr(b.amount) + '</b>' + kChip(b) + '</div></div>' +
    (b.lines.length ? '<div class="k-bl">' + b.lines.map(l => { const it = d.items.find(x => x.id === l.item); return '<span>' + esc(it ? it.name : 'Item') + ' × ' + kQty(l.qty) + '</span>'; }).join('') + '</div>' : '') +
    '<div class="k-bb"><button class="linkb" data-act="k-hist" data-arg="' + esc(b.dist) + '|buy|e:b:' + esc(b.id) + '">Edit in Ledger</button></div></article>').join('') : '<div class="empty sm"><b>No bills in ' + kMonthLabel(K.month) + '</b><p>Add each distributor invoice here.</p></div>';
  h += '<div class="center pad"><button class="btn btn-ghost" data-act="k-csv-bills">Download bills (CSV)</button> <button class="linkb" data-act="k-csv-bills-all">All months</button></div>';
  return h;
}
function kBillForm() {
  const d = K.d, t = nowIST().date;
  return '<section class="card k-form"><h3 class="sec-h">New distributor bill</h3><label class="fld"><span>Distributor</span><select id="kb-d"><option value="">Choose…</option>' + d.dists.map(x => '<option value="' + esc(x.id) + '"' + (x.id === K.dist ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.brands) + ')</option>').join('') + '</select></label>' +
    '<div class="two"><label class="fld"><span>Invoice number</span><input id="kb-no" maxlength="30"></label><label class="fld"><span>Invoice date</span><input id="kb-day" type="date" value="' + t + '"></label></div>' +
    '<label class="fld"><span>Amount ₹</span><input id="kb-amt" inputmode="numeric"></label>' +
    '<div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-bill-save">Save bill</button></div></section>';
}
function kLedgerHTML() {
  const L = kLedger(K.month), T0 = L.reduce((a, r) => ({ bf: a.bf + r.bf, purch: a.purch + r.purch, paid: a.paid + r.paid, cf: a.cf + r.cf }), { bf: 0, purch: 0, paid: 0, cf: 0 });
  let h = kMonthBar() + (K.form === 'pay' ? kPayForm() : '<div class="center pad k-top"><button class="btn btn-primary" data-act="k-pay-new">' + ic('plus', 14) + ' Record a payment</button></div>') + '<div class="k-sum"><div><small>Brought forward</small><b>' + kMoney(T0.bf) + '</b></div><div><small>Purchases</small><b>' + kMoney(T0.purch) + '</b></div><div><small>Paid</small><b>' + kMoney(T0.paid) + '</b></div><div><small>Carry forward</small><b class="' + (T0.cf > 0 ? 'bad' : '') + '">' + kMoney(T0.cf) + '</b></div></div>';
  h += L.map(r => K.form === 'dist:' + r.id ? kDistForm() : '<article class="card k-led" id="kl-' + esc(r.id) + '"><div class="k-bt"><div><b>' + esc(r.name) + '</b><small>' + esc(r.brands) + '</small></div><div class="k-ba"><b class="' + (r.cf > 0 ? 'bad' : '') + '">' + inr(Math.abs(r.cf)) + '</b><small>' + (r.cf < 0 ? 'paid in advance' : r.cf ? 'still to pay' : 'all clear') + '</small></div></div><div class="k-lr"><span>Brought forward</span><b>' + kMoney(r.bf) + '</b></div><button class="k-lr k-tap" data-act="k-hist" data-arg="' + esc(r.id) + '|buy"><span>+ Purchases</span><b>' + kMoney(r.purch) + ic('chev', 16) + '</b></button><button class="k-lr k-tap" data-act="k-hist" data-arg="' + esc(r.id) + '|paid"><span>− Paid</span><b>' + kMoney(r.paid) + ic('chev', 16) + '</b></button><div class="k-lr tot"><span>Carried forward</span><b>' + kOwe(r.cf) + '</b></div>' +
     '<div class="k-bb"><button class="btn btn-ghost btn-sm" data-act="k-hist" data-arg="' + esc(r.id) + '|all">' + ic('clock', 15) + ' Full history</button><button class="linkb" data-act="k-dist-edit" data-arg="' + esc(r.id) + '">Edit distributor</button></div></article>').join('');
  if (K.form === 'dist') h += kDistForm();
  h += '<div class="center pad"><button class="btn btn-ghost" data-act="k-csv-ledger">Download ledger (CSV)</button> <button class="linkb" data-act="k-dist-new">Add distributor</button></div>';
  return h;
}
function kPayForm() {
  return '<section class="card k-form"><h3 class="sec-h">Record a payment</h3><label class="fld"><span>Distributor</span><select id="kp-d"><option value="">Choose…</option>' + K.d.dists.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select></label><div class="two"><label class="fld"><span>Date</span><input id="kp-day" type="date" value="' + nowIST().date + '"></label><label class="fld"><span>Amount ₹</span><input id="kp-amt" inputmode="numeric"></label></div><label class="fld"><span>Note (optional)</span><input id="kp-note" maxlength="80" placeholder="UPI / cheque / cash"></label><p class="fine left">This clears the old balance first, then the oldest bills.</p><div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-pay-save">Save payment</button></div></section>';
}
/* one distributor's whole story: every purchase and payment, newest first, each one tappable to edit */
function kEntries(id) {   // oldest first, with the running balance after each entry
  const d = K.d, di = kDist(id); let bal = di.opening || 0;
  return d.bills.filter(b => b.dist === id).map(b => ({ k: 'b', id: b.id, day: b.day, at: b.at, amount: b.amount, x: b })).concat(d.pays.filter(p => p.dist === id).map(p => ({ k: 'p', id: p.id, day: p.day, at: p.at, amount: p.amount, x: p }))).sort((a, b) => kOld(a, b) || (a.k < b.k ? -1 : 1)).map(e => { bal += e.k === 'b' ? e.amount : -e.amount; e.bal = bal; return e; });
}
const kPayName = p => { const n = p.note || '', b = p.bill && K.d.bills.find(x => x.id === p.bill); return b ? 'Invoice ' + (b.no || '—') : n === 'Payment on account' ? '' : n; };
function kEntryForm(k, e) {
  const buy = k === 'b', x = e ? e.x : {}, due = kBalance(K.hist);
  return '<section class="card k-form"><h3 class="sec-h">' + (e ? 'Edit ' : 'Add ') + (buy ? 'purchase' : 'payment') + '</h3>' +
    '<div class="two"><label class="fld"><span>Amount ₹</span><input id="ke-amt" inputmode="numeric" value="' + (e ? e.amount : '') + '"></label><label class="fld"><span>Date</span><input id="ke-day" type="date" value="' + esc(e ? e.day : nowIST().date) + '"></label></div>' +
    (!e && !buy && due > 0 ? '<button class="linkb" data-act="k-fill" data-arg="' + due + '">Pay full ' + inr(due) + '</button>' : '') +
    (buy ? '<label class="fld"><span>Invoice number</span><input id="ke-txt" maxlength="30" value="' + esc(x.no || '') + '"></label>' : '<label class="fld"><span>Paid by (optional)</span><input id="ke-txt" maxlength="80" value="' + esc(x.note === 'Payment on account' ? '' : x.note || '') + '" placeholder="UPI / cheque / cash"></label>') +
    (e && e.at ? '<p class="fine left">Added ' + esc(kAt(e.at)) + '</p>' : '') +
    '<div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-e-save" data-arg="' + k + '|' + esc(e ? e.id : '') + '">Save</button></div>' + (e ? '<button class="linkb bad" data-act="k-e-del" data-arg="' + k + '|' + esc(e.id) + '">Delete this ' + (buy ? 'purchase' : 'payment') + '</button>' : '') + '</section>';
}
function kHistHTML() {
  const id = K.hist, di = kDist(id), kind = K.hk || 'all', all = kEntries(id), bal = kBalance(id), sum = k => all.filter(e => e.k === k).reduce((a, e) => a + e.amount, 0);
  const list = all.filter(e => kind === 'all' || e.k === (kind === 'buy' ? 'b' : 'p')).reverse();
  let h = '<button class="linkb k-back" data-act="k-back">' + ic('back', 16) + ' All distributors</button><section class="card k-hh"><div class="k-bt"><div><b>' + esc(di.name) + '</b><small>' + esc(di.brands) + '</small></div><div class="k-ba"><b class="' + (bal > 0 ? 'bad' : '') + '">' + inr(Math.abs(bal)) + '</b><small>' + (bal < 0 ? 'paid in advance' : bal ? 'still to pay' : 'all clear') + '</small></div></div>' +
    '<div class="k-lr"><span>Old balance</span><b>' + kMoney(di.opening) + '</b></div><div class="k-lr"><span>+ All purchases</span><b>' + inr(sum('b')) + '</b></div><div class="k-lr"><span>− All paid</span><b>' + inr(sum('p')) + '</b></div></section>' +
    '<div class="k-seg">' + [['all', 'All'], ['buy', 'Purchases'], ['paid', 'Paid']].map(x => '<button class="' + (kind === x[0] ? 'on' : '') + '" data-act="k-kind" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  if (K.form === 'hb' || K.form === 'hp') h += kEntryForm(K.form[1]);
  else h += '<div class="k-add">' + (kind !== 'paid' ? '<button class="btn ' + (kind === 'all' ? 'btn-ghost' : 'btn-primary') + '" data-act="k-e-new" data-arg="hb">' + ic('plus', 14) + ' Add purchase</button>' : '') + (kind !== 'buy' ? '<button class="btn btn-primary" data-act="k-e-new" data-arg="hp">' + ic('plus', 14) + ' Add payment</button>' : '') + '</div>';
  let m = '';
  list.forEach(e => {
    if (e.day.slice(0, 7) !== m) { m = e.day.slice(0, 7); h += '<h3 class="k-mh">' + kMonthLabel(m) + '</h3>'; }
    if (K.form === 'e:' + e.k + ':' + e.id) { h += kEntryForm(e.k, e); return; }
    const buy = e.k === 'b', nm = buy ? (e.x.no ? 'Invoice ' + e.x.no : '') : kPayName(e.x);
    h += '<button class="k-h" data-act="k-e-edit" data-arg="' + e.k + ':' + esc(e.id) + '"><span class="k-hl"><b>' + (buy ? 'Purchase' : 'Paid') + (nm ? ' · ' + esc(nm) : '') + '</b><small>' + esc(kDate(e.day)) + '</small>' + (e.at ? '<small>Added ' + esc(kAt(e.at)) + '</small>' : '') + '</span><span class="k-hr"><b class="' + (buy ? '' : 'good') + '">' + (buy ? '+ ' : '− ') + inr(e.amount) + '</b>' + (buy ? kChip(e.x) : '') + (kind === 'all' ? '<small>' + (e.bal < 0 ? 'Advance ' : 'Balance ') + inr(Math.abs(e.bal)) + '</small>' : '') + '</span>' + ic('chev', 16) + '</button>';
  });
  if (!list.length) h += '<div class="empty sm"><b>' + (kind === 'paid' ? 'No payments yet' : kind === 'buy' ? 'No purchases yet' : 'Nothing here yet') + '</b></div>';
  if (kind === 'all') h += K.form === 'dist:' + id ? kDistForm() : '<button class="k-h" data-act="k-dist-edit" data-arg="' + esc(id) + '"><span class="k-hl"><b>Old balance</b><small>Before you started using this</small></span><span class="k-hr"><b>' + kMoney(di.opening) + '</b></span>' + ic('chev', 16) + '</button>';
  return h;
}
/* the phone's Back button leaves the history page, not the app */
window.addEventListener('popstate', () => { if (K.hist) { K.gone = K.hist; K.hist = ''; K.form = ''; setTimeout(() => { const e = document.getElementById('kl-' + K.gone); if (e) e.scrollIntoView({ block: 'center' }); }, 0); } });
function kDistForm() {
  const id = K.form.split(':')[1] || '', x = K.d.dists.find(d => d.id === id) || { name: '', brands: '', opening: 0 };
  return '<section class="card k-form"><h3 class="sec-h">' + (id ? 'Edit distributor' : 'New distributor') + '</h3><label class="fld"><span>Name</span><input id="kd-name" maxlength="60" value="' + esc(x.name) + '"></label><label class="fld"><span>Brands they supply</span><input id="kd-brands" maxlength="80" value="' + esc(x.brands) + '"></label><label class="fld"><span>Balance already owed before you started using this (₹)</span><input id="kd-open" inputmode="numeric" value="' + (x.opening || '') + '" placeholder="0"></label><div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-dist-save" data-arg="' + esc(id) + '">Save</button></div>' + (id ? '<button class="linkb bad" data-act="k-dist-del" data-arg="' + esc(id) + '">Delete distributor</button>' : '') + '</section>';
}
function kPdf() {   // whichever tab is open, for the month (and distributor) on screen
  const d = K.d, inM = x => x.day >= K.month + '-01' && x.day <= K.month + '-31';
  if (K.tab === 'stock') {
    const low = i => i.min > 0 && i.stock <= i.min, by = {}, rows = []; d.items.forEach(i => { const b = i.brand || 'Other'; (by[b] = by[b] || []).push(i); });
    Object.keys(by).sort().forEach(b => { rows.push({ group: b }); by[b].forEach(i => rows.push([i.name, i.dist ? kDist(i.dist).name : '—', kQty(i.stock) + ' ' + i.unit, i.min ? kQty(i.min) : '—', low(i) ? 'Reorder' : i.stock > 0 ? 'OK' : 'None'])); });
    return pdfTable({ file: 'stock-' + nowIST().date + '.pdf', title: 'Stock', sub: 'As on ' + longDay(nowIST().date), sums: [['Items', d.items.length], ['In stock', d.items.filter(i => i.stock > 0).length], ['To reorder', d.items.filter(low).length]], cols: [{ t: 'Item', w: 34 }, { t: 'Distributor', w: 28 }, { t: 'In stock', w: 15, r: 1 }, { t: 'Minimum', w: 12, r: 1 }, { t: 'Status', w: 13 }], rows });
  }
  if (K.tab === 'bills') {
    const list = d.bills.filter(b => inM(b) && (!K.dist || b.dist === K.dist)).slice().sort((x, y) => x.day < y.day ? -1 : 1), tot = list.reduce((a, b) => a + b.amount, 0), un = list.reduce((a, b) => a + kLeft(b), 0);
    return pdfTable({ file: 'bills-' + K.month + '.pdf', title: 'Distributor bills', sub: kMonthLabel(K.month) + ' · ' + (K.dist ? kDist(K.dist).name : 'All distributors'), sums: [['Bills', list.length], ['Total', inr(tot)], ['Unpaid', inr(un)]], cols: [{ t: 'Date', w: 20 }, { t: 'Distributor', w: 30 }, { t: 'Invoice no.', w: 18 }, { t: 'Amount', w: 15, r: 1 }, { t: 'Status', w: 17 }], rows: list.map(b => [kDate(b.day), kDist(b.dist).name, b.no || '—', inr(b.amount), kStat(b)]) });
  }
  if (K.hist) {
    const di = kDist(K.hist), all = kEntries(K.hist), bal = kBalance(K.hist), sum = k => all.filter(e => e.k === k).reduce((a, e) => a + e.amount, 0);
    return pdfTable({ file: 'ledger-' + di.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.pdf', title: di.name, sub: 'Full history · as on ' + longDay(nowIST().date), sums: [['Old balance', kMoney(di.opening)], ['Purchases', inr(sum('b'))], ['Paid', inr(sum('p'))], [bal < 0 ? 'Paid in advance' : 'Still to pay', inr(Math.abs(bal))]], cols: [{ t: 'Date', w: 18 }, { t: 'Details', w: 28 }, { t: 'Added', w: 18 }, { t: 'Purchase', w: 15, r: 1 }, { t: 'Paid', w: 15, r: 1 }, { t: 'Balance', w: 16, r: 1 }], rows: [['', 'Old balance', '', '', '', kMoney(di.opening)]].concat(all.map(e => { const nm = e.k === 'b' ? (e.x.no ? 'Invoice ' + e.x.no : '') : kPayName(e.x); return [kDate(e.day), (e.k === 'b' ? 'Purchase' : 'Paid') + (nm ? ' · ' + nm : ''), kAt(e.at), e.k === 'b' ? inr(e.amount) : '', e.k === 'p' ? inr(e.amount) : '', kMoney(e.bal)]; })) });
  }
  const L = kLedger(K.month), S0 = k => L.reduce((a, r) => a + r[k], 0), pays = d.pays.filter(inM).slice().sort((x, y) => x.day < y.day ? -1 : 1), rows = L.map(r => [r.name, kMoney(r.bf), kMoney(r.purch), kMoney(r.paid), kMoney(r.cf)]);
  rows.push({ total: ['Total', kMoney(S0('bf')), kMoney(S0('purch')), kMoney(S0('paid')), kMoney(S0('cf'))] });
  if (pays.length) { rows.push({ group: 'Payments made' }); pays.forEach(p => rows.push([kDist(p.dist).name, dNum(p.day) + ' ' + mName(p.day), p.note, inr(p.amount), ''])); }
  return pdfTable({ file: 'ledger-' + K.month + '.pdf', title: 'Distributor ledger', sub: kMonthLabel(K.month), sums: [['Brought forward', kMoney(S0('bf'))], ['Purchases', kMoney(S0('purch'))], ['Paid', kMoney(S0('paid'))], ['Carry forward', kMoney(S0('cf'))]], cols: [{ t: 'Distributor', w: 30 }, { t: 'Brought fwd', w: 17, r: 1 }, { t: 'Purchases', w: 17, r: 1 }, { t: 'Paid', w: 17, r: 1 }, { t: 'Carry fwd', w: 17, r: 1 }], rows });
}
async function stockAct(a, arg) {
  if (!a.startsWith('k-')) return false;
  const re = () => { renderOwner(); };
  if (a === 'k-shade') { K.shade = arg; re(); return true; }
  if (a === 'k-tab') { K.tab = arg; K.hist = ''; K.form = ''; re(); return true; }
  if (a === 'k-month') { K.month = kShift(K.month, +arg); re(); return true; }
  if (a === 'k-cancel') { K.form = ''; re(); return true; }
  if (a === 'k-item-new') { K.form = 'item'; re(); return true; }
  if (a === 'k-item-edit') { K.form = 'item:' + arg; re(); const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
  if (a === 'k-item-save') {
    const name = kv_('ki-name').trim(); if (name.length < 2) { toast('Give the item a name.', 'bad'); return true; }
    if (await stockOp({ op: 'item.save', id: arg, name, brand: kv_('ki-brand'), unit: kv_('ki-unit'), stock: kv_('ki-stock'), min: kv_('ki-min'), dist: kv_('ki-dist') }, 'Item saved')) K.form = ''; re(); return true;
  }
  if (a === 'k-item-del') { const it = K.d.items.find(x => x.id === arg); if (it && window.confirm('Delete ' + it.name + '?')) { await stockOp({ op: 'item.del', id: arg }, 'Item deleted'); re(); } return true; }
  if (a === 'k-adj') { const p = arg.split('|'); await stockOp({ op: 'item.adj', id: p[0], delta: +p[1] }); re(); return true; }
  if (a === 'k-copy-low') {
    const low = K.d.items.filter(i => i.min > 0 && i.stock <= i.min), by = {}; low.forEach(i => { (by[i.dist || ''] = by[i.dist || ''] || []).push(i); });
    const txt = Object.keys(by).map(did => (did ? kDist(did).name : 'Other') + ':\n' + by[did].map(i => '• ' + i.name + ' — have ' + kQty(i.stock) + ' ' + i.unit).join('\n')).join('\n\n');
    try { await navigator.clipboard.writeText(txt); toast('Reorder list copied', 'good'); } catch (e) { window.prompt('Copy the list', txt); } return true;
  }
  if (a === 'k-bill-new') { K.form = 'bill'; re(); return true; }
  if (a === 'k-bill-save') {
    const body = { op: 'bill.add', dist: kv_('kb-d'), no: kv_('kb-no'), day: kv_('kb-day'), amount: kv_('kb-amt') };
    if (!body.dist) { toast('Choose the distributor.', 'bad'); return true; }
    if (await stockOp(body, 'Bill saved')) { K.form = ''; if (K.dist) K.dist = body.dist; if (body.day) K.month = body.day.slice(0, 7); re(); } return true;
  }
  const show = () => { const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); };
  if (a === 'k-hist') { const p = arg.split('|'); K.tab = 'ledger'; K.hist = p[0]; K.hk = p[1] || 'all'; K.form = p[2] || ''; try { history.pushState(null, '', location.href); } catch (e) { /* fine */ } re(); if (K.form) show(); else window.scrollTo(0, Math.max(0, $('.k-back').getBoundingClientRect().top + window.scrollY - 90)); return true; }
  if (a === 'k-back') { history.back(); return true; }
  if (a === 'k-kind') { K.hk = arg; K.form = ''; re(); return true; }
  if (a === 'k-e-new') { K.form = arg; re(); show(); const f = document.getElementById('ke-amt'); if (f) f.focus(); return true; }
  if (a === 'k-e-edit') { K.form = 'e:' + arg; re(); show(); return true; }
  if (a === 'k-fill') { const f = document.getElementById('ke-amt'); if (f) f.value = arg; return true; }
  if (a === 'k-e-save') {
    const p = arg.split('|'), buy = p[0] === 'b', body = { op: (buy ? 'bill.' : 'pay.') + (p[1] ? 'edit' : 'add'), id: p[1], dist: K.hist, day: kv_('ke-day'), amount: kv_('ke-amt') }; body[buy ? 'no' : 'note'] = kv_('ke-txt');
    if (await stockOp(body, 'Saved')) { K.form = ''; re(); } return true;
  }
  if (a === 'k-e-del') {
    const p = arg.split('|'), buy = p[0] === 'b', tied = buy && K.d.pays.filter(x => x.bill === p[1]).reduce((t, x) => t + x.amount, 0);
    if (window.confirm(buy ? 'Delete this purchase?' + (tied ? ' The ' + inr(tied) + ' payment made against it will be deleted too.' : '') : 'Delete this payment?') && await stockOp({ op: buy ? 'bill.del' : 'pay.del', id: p[1] }, 'Deleted')) { K.form = ''; re(); } return true;
  }
  if (a === 'k-pay-new') { K.form = 'pay'; re(); return true; }
  if (a === 'k-pay-save') { if (await stockOp({ op: 'pay.add', dist: kv_('kp-d'), day: kv_('kp-day'), amount: kv_('kp-amt'), note: kv_('kp-note') }, 'Payment saved')) { K.form = ''; re(); } return true; }
  if (a === 'k-dist-new') { K.form = 'dist'; re(); const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
  if (a === 'k-dist-edit') { K.form = 'dist:' + arg; re(); const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
  if (a === 'k-dist-save') { if (await stockOp({ op: 'dist.save', id: arg, name: kv_('kd-name'), brands: kv_('kd-brands'), opening: kv_('kd-open') }, 'Saved')) { K.form = ''; re(); } return true; }
  if (a === 'k-dist-del') { if (window.confirm('Delete this distributor?') && await stockOp({ op: 'dist.del', id: arg }, 'Deleted')) K.form = ''; re(); return true; }
  if (a === 'k-csv-bills' || a === 'k-csv-bills-all') {
    const all = a === 'k-csv-bills-all', from = K.month + '-01', to = K.month + '-31';
    const rows = [['Distributor', 'Invoice no.', 'Invoice date', 'Amount', 'Still to pay', 'Status', 'Added', 'Note']].concat(K.d.bills.filter(b => (all || (b.day >= from && b.day <= to)) && (!K.dist || b.dist === K.dist)).slice().sort(kOld).map(b => [kDist(b.dist).name, b.no, b.day, b.amount, kLeft(b), kLeft(b) <= 0 ? 'Paid' : kLeft(b) < b.amount ? 'Part paid' : 'Unpaid', kAt(b.at), b.note]));
    kCsv('bills-' + (all ? 'all' : K.month) + '.csv', rows); return true;
  }
  if (a === 'k-pdf') { try { await kPdf(); } catch (e) { toast('Could not make the PDF: ' + e.message, 'bad', 6000); } return true; }
  if (a === 'k-csv-ledger') {
    kCsv('ledger-' + K.month + '.csv', [['Distributor', 'Brands', 'Brought forward', 'Purchases', 'Paid', 'Carried forward']].concat(kLedger(K.month).map(r => [r.name, r.brands, r.bf, r.purch, r.paid, r.cf]))); return true;
  }
  return false;
}
function stockChange(e) { const t = e.target; if (t && t.id === 'kb-f') { K.dist = t.value; renderOwner(); return true; } return false; }
