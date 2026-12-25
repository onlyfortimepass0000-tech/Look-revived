/* =====================================================================
   STOCK · Owner → More → Stock. Items with minimum-level alerts, distributor bills (paid / unpaid, CSV),
   and a monthly distributor ledger: brought forward + purchases − payments = carried forward.
   ===================================================================== */
const K = { d: null, tab: 'stock', month: nowIST().date.slice(0, 7), dist: '', form: '', busy: false, err: '', billLines: 1 };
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
const kIsPaid = b => K.d.pays.some(p => p.bill === b.id);

function stockHTML() {
  const seg = '<div class="k-seg">' + [['stock', 'Stock'], ['bills', 'Bills'], ['ledger', 'Ledger']].map(x => '<button class="' + (K.tab === x[0] ? 'on' : '') + '" data-act="k-tab" data-arg="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' + (K.d ? '<div class="k-pdf"><button class="btn btn-ghost btn-sm" data-act="k-pdf">' + ic('download', 15) + ' ' + { stock: 'Stock', bills: 'Bills', ledger: 'Ledger' }[K.tab] + ' PDF</button></div>' : '');
  if (!K.d) return '<div class="more-body">' + seg + (K.err ? '<div class="alert bad">' + esc(K.err) + '</div>' : '<div class="skeleton" style="height:120px"></div>') + '</div>';
  return '<div class="more-body k-wrap">' + seg + (K.tab === 'bills' ? kBillsHTML() : K.tab === 'ledger' ? kLedgerHTML() : kStockHTML()) + '</div>';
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
  const tot = list.reduce((a, b) => a + b.amount, 0), unpaid = list.filter(b => !kIsPaid(b)).reduce((a, b) => a + b.amount, 0);
  let h = kMonthBar() + '<div class="k-bar"><select id="kb-f" data-act-change="k-filter" aria-label="Distributor filter"><option value="">All distributors</option>' + d.dists.map(x => '<option value="' + esc(x.id) + '"' + (x.id === K.dist ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select><button class="btn btn-primary btn-sm" data-act="k-bill-new">' + ic('plus', 14) + ' Add bill</button></div>';
  if (K.form === 'bill') h += kBillForm();
  h += '<div class="k-sum"><div><small>Bills</small><b>' + list.length + '</b></div><div><small>Total</small><b>' + inr(tot) + '</b></div><div><small>Unpaid</small><b class="' + (unpaid ? 'bad' : '') + '">' + inr(unpaid) + '</b></div></div>';
  h += list.length ? list.map(b => { const paid = kIsPaid(b), pay = d.pays.find(p => p.bill === b.id); return '<article class="card k-bill"><div class="k-bt"><div><b>' + esc(kDist(b.dist).name) + '</b><small>Invoice ' + esc(b.no || '—') + ' · ' + esc(longDay(b.day)) + '</small></div><div class="k-ba"><b>' + inr(b.amount) + '</b><span class="chip ' + (paid ? 'good' : 'warn') + '">' + (paid ? 'Paid' + (pay ? ' ' + esc(dNum(pay.day) + ' ' + mName(pay.day)) : '') : 'Unpaid') + '</span></div></div>' +
    (b.lines.length ? '<div class="k-bl">' + b.lines.map(l => { const it = d.items.find(x => x.id === l.item); return '<span>' + esc(it ? it.name : 'Item') + ' × ' + kQty(l.qty) + '</span>'; }).join('') + '</div>' : '') +
    '<div class="k-bb">' + (paid ? '<button class="linkb" data-act="k-unpay" data-arg="' + esc(b.id) + '">Mark unpaid</button>' : '<button class="btn btn-primary btn-sm" data-act="k-pay" data-arg="' + esc(b.id) + '">Mark paid</button>') + '<button class="linkb bad" data-act="k-bill-del" data-arg="' + esc(b.id) + '">Delete</button></div></article>'; }).join('') : '<div class="empty sm"><b>No bills in ' + kMonthLabel(K.month) + '</b><p>Add each distributor invoice here.</p></div>';
  h += '<div class="center pad"><button class="btn btn-ghost" data-act="k-csv-bills">Download bills (CSV)</button> <button class="linkb" data-act="k-csv-bills-all">All months</button></div>';
  return h;
}
function kBillForm() {
  const d = K.d, t = nowIST().date, rows = [];
  for (let i = 0; i < K.billLines; i++) rows.push('<div class="two"><label class="fld"><span>' + (i ? '' : 'Items received (optional)') + '</span><select id="kb-i' + i + '"><option value="">— item —</option>' + d.items.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select></label><label class="fld"><span>' + (i ? '' : 'Qty') + '</span><input id="kb-q' + i + '" inputmode="decimal" placeholder="0"></label></div>');
  return '<section class="card k-form"><h3 class="sec-h">New distributor bill</h3><label class="fld"><span>Distributor</span><select id="kb-d"><option value="">Choose…</option>' + d.dists.map(x => '<option value="' + esc(x.id) + '"' + (x.id === K.dist ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.brands) + ')</option>').join('') + '</select></label>' +
    '<div class="two"><label class="fld"><span>Invoice number</span><input id="kb-no" maxlength="30"></label><label class="fld"><span>Invoice date</span><input id="kb-day" type="date" value="' + t + '"></label></div>' +
    '<label class="fld"><span>Amount ₹</span><input id="kb-amt" inputmode="numeric"></label>' + rows.join('') + '<button class="linkb" data-act="k-bill-line">+ Another item</button>' +
    '<label class="k-chk"><input type="checkbox" id="kb-paid"> Already paid</label><label class="fld"><span>Note (optional)</span><input id="kb-note" maxlength="80"></label>' +
    '<div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-bill-save">Save bill</button></div></section>';
}
function kLedgerHTML() {
  const L = kLedger(K.month), T0 = L.reduce((a, r) => ({ bf: a.bf + r.bf, purch: a.purch + r.purch, paid: a.paid + r.paid, cf: a.cf + r.cf }), { bf: 0, purch: 0, paid: 0, cf: 0 });
  let h = kMonthBar() + (K.form === 'pay' ? kPayForm() : '<div class="center pad k-top"><button class="btn btn-primary" data-act="k-pay-new">' + ic('plus', 14) + ' Record a payment</button></div>') + '<div class="k-sum"><div><small>Brought forward</small><b>' + kMoney(T0.bf) + '</b></div><div><small>Purchases</small><b>' + kMoney(T0.purch) + '</b></div><div><small>Paid</small><b>' + kMoney(T0.paid) + '</b></div><div><small>Carry forward</small><b class="' + (T0.cf > 0 ? 'bad' : '') + '">' + kMoney(T0.cf) + '</b></div></div>';
  h += L.map(r => K.form === 'dist:' + r.id ? kDistForm() : '<article class="card k-led"><div class="k-bt"><div><b>' + esc(r.name) + '</b><small>' + esc(r.brands) + '</small></div><div class="k-ba"><b class="' + (r.cf > 0 ? 'bad' : '') + '">' + kMoney(r.cf) + '</b><small>owed at month end</small></div></div><div class="k-lr"><span>Brought forward</span><b>' + kMoney(r.bf) + '</b></div><div class="k-lr"><span>+ Purchases</span><b>' + kMoney(r.purch) + '</b></div><div class="k-lr"><span>− Paid</span><b>' + kMoney(r.paid) + '</b></div><div class="k-lr tot"><span>Carried forward</span><b>' + kMoney(r.cf) + '</b></div>' +
    '<div class="k-bb"><button class="linkb" data-act="k-dist-edit" data-arg="' + esc(r.id) + '">Edit distributor</button></div></article>').join('');
  if (K.form === 'dist') h += kDistForm();
  const pays = K.d.pays.filter(p => p.day >= K.month + '-01' && p.day <= K.month + '-31' && !p.bill);
  if (pays.length) h += '<h3 class="sec-h">Payments on account</h3>' + pays.map(p => '<div class="k-lr"><span>' + esc(kDist(p.dist).name) + ' · ' + esc(longDay(p.day)) + '</span><b>' + inr(p.amount) + ' <button class="linkb bad" data-act="k-pay-del" data-arg="' + esc(p.id) + '">Delete</button></b></div>').join('');
  h += '<div class="center pad"><button class="btn btn-ghost" data-act="k-csv-ledger">Download ledger (CSV)</button> <button class="linkb" data-act="k-dist-new">Add distributor</button></div>';
  return h;
}
function kPayForm() {
  return '<section class="card k-form"><h3 class="sec-h">Record a payment</h3><label class="fld"><span>Distributor</span><select id="kp-d"><option value="">Choose…</option>' + K.d.dists.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select></label><div class="two"><label class="fld"><span>Date</span><input id="kp-day" type="date" value="' + nowIST().date + '"></label><label class="fld"><span>Amount ₹</span><input id="kp-amt" inputmode="numeric"></label></div><label class="fld"><span>Note (optional)</span><input id="kp-note" maxlength="80" placeholder="UPI / cheque / cash"></label><p class="fine left">This reduces what you owe (use it for part-payments or paying an old balance). To pay a specific invoice, use “Mark paid” on the bill.</p><div class="two"><button class="btn btn-ghost" data-act="k-cancel">Cancel</button><button class="btn btn-primary" data-act="k-pay-save">Save payment</button></div></section>';
}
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
    const list = d.bills.filter(b => inM(b) && (!K.dist || b.dist === K.dist)).slice().sort((x, y) => x.day < y.day ? -1 : 1), tot = list.reduce((a, b) => a + b.amount, 0), un = list.filter(b => !kIsPaid(b)).reduce((a, b) => a + b.amount, 0);
    return pdfTable({ file: 'bills-' + K.month + '.pdf', title: 'Distributor bills', sub: kMonthLabel(K.month) + ' · ' + (K.dist ? kDist(K.dist).name : 'All distributors'), sums: [['Bills', list.length], ['Total', inr(tot)], ['Unpaid', inr(un)]], cols: [{ t: 'Date', w: 20 }, { t: 'Distributor', w: 30 }, { t: 'Invoice no.', w: 18 }, { t: 'Amount', w: 15, r: 1 }, { t: 'Status', w: 17 }], rows: list.map(b => { const p = d.pays.find(x => x.bill === b.id); return [longDay(b.day), kDist(b.dist).name, b.no || '—', inr(b.amount), p ? 'Paid ' + dNum(p.day) + ' ' + mName(p.day) : 'Unpaid']; }) });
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
  if (a === 'k-tab') { K.tab = arg; K.form = ''; re(); return true; }
  if (a === 'k-month') { K.month = kShift(K.month, +arg); re(); return true; }
  if (a === 'k-cancel') { K.form = ''; K.billLines = 1; re(); return true; }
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
  if (a === 'k-bill-new') { K.form = 'bill'; K.billLines = 1; re(); return true; }
  if (a === 'k-bill-line') { K.billLines = Math.min(12, K.billLines + 1); const keep = []; for (let i = 0; i < K.billLines - 1; i++) keep.push([kv_('kb-i' + i), kv_('kb-q' + i)]); const sv = ['kb-d', 'kb-no', 'kb-day', 'kb-amt', 'kb-note'].map(kv_), pd = (document.getElementById('kb-paid') || {}).checked; re(); ['kb-d', 'kb-no', 'kb-day', 'kb-amt', 'kb-note'].forEach((id, j) => { const e = document.getElementById(id); if (e && sv[j]) e.value = sv[j]; }); keep.forEach((k, i) => { const x = document.getElementById('kb-i' + i), y = document.getElementById('kb-q' + i); if (x) x.value = k[0]; if (y) y.value = k[1]; }); const pc = document.getElementById('kb-paid'); if (pc) pc.checked = !!pd; return true; }
  if (a === 'k-bill-save') {
    const lines = []; for (let i = 0; i < K.billLines; i++) { const it = kv_('kb-i' + i), q = parseFloat(kv_('kb-q' + i)); if (it && q > 0) lines.push({ item: it, qty: q }); }
    const body = { op: 'bill.add', dist: kv_('kb-d'), no: kv_('kb-no'), day: kv_('kb-day'), amount: kv_('kb-amt'), note: kv_('kb-note'), paid: !!(document.getElementById('kb-paid') || {}).checked, lines };
    if (!body.dist) { toast('Choose the distributor.', 'bad'); return true; }
    if (await stockOp(body, 'Bill saved')) { K.form = ''; K.billLines = 1; K.dist = body.dist === K.dist ? K.dist : K.dist; if (body.day) K.month = body.day.slice(0, 7); } re(); return true;
  }
  if (a === 'k-pay') { await stockOp({ op: 'bill.pay', id: arg, day: nowIST().date }, 'Marked paid'); re(); return true; }
  if (a === 'k-unpay') { await stockOp({ op: 'bill.unpay', id: arg }, 'Marked unpaid'); re(); return true; }
  if (a === 'k-bill-del') { if (window.confirm('Delete this bill? Stock it added will be taken off again.')) { await stockOp({ op: 'bill.del', id: arg }, 'Bill deleted'); re(); } return true; }
  if (a === 'k-pay-new') { K.form = 'pay'; re(); return true; }
  if (a === 'k-pay-save') { if (await stockOp({ op: 'pay.add', dist: kv_('kp-d'), day: kv_('kp-day'), amount: kv_('kp-amt'), note: kv_('kp-note') }, 'Payment saved')) K.form = ''; re(); return true; }
  if (a === 'k-pay-del') { if (window.confirm('Delete this payment?')) { await stockOp({ op: 'pay.del', id: arg }, 'Deleted'); re(); } return true; }
  if (a === 'k-dist-new') { K.form = 'dist'; re(); const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
  if (a === 'k-dist-edit') { K.form = 'dist:' + arg; re(); const f = $('.k-form'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
  if (a === 'k-dist-save') { if (await stockOp({ op: 'dist.save', id: arg, name: kv_('kd-name'), brands: kv_('kd-brands'), opening: kv_('kd-open') }, 'Saved')) K.form = ''; re(); return true; }
  if (a === 'k-dist-del') { if (window.confirm('Delete this distributor?') && await stockOp({ op: 'dist.del', id: arg }, 'Deleted')) K.form = ''; re(); return true; }
  if (a === 'k-csv-bills' || a === 'k-csv-bills-all') {
    const all = a === 'k-csv-bills-all', from = K.month + '-01', to = K.month + '-31';
    const rows = [['Distributor', 'Invoice no.', 'Invoice date', 'Amount', 'Status', 'Paid on', 'Note']].concat(K.d.bills.filter(b => (all || (b.day >= from && b.day <= to)) && (!K.dist || b.dist === K.dist)).slice().sort((x, y) => x.day < y.day ? -1 : 1).map(b => { const p = K.d.pays.find(x => x.bill === b.id); return [kDist(b.dist).name, b.no, b.day, b.amount, p ? 'Paid' : 'Unpaid', p ? p.day : '', b.note]; }));
    kCsv('bills-' + (all ? 'all' : K.month) + '.csv', rows); return true;
  }
  if (a === 'k-pdf') { try { await kPdf(); } catch (e) { toast('Could not make the PDF: ' + e.message, 'bad', 6000); } return true; }
  if (a === 'k-csv-ledger') {
    kCsv('ledger-' + K.month + '.csv', [['Distributor', 'Brands', 'Brought forward', 'Purchases', 'Paid', 'Carried forward']].concat(kLedger(K.month).map(r => [r.name, r.brands, r.bf, r.purch, r.paid, r.cf]))); return true;
  }
  return false;
}
function stockChange(e) { const t = e.target; if (t && t.id === 'kb-f') { K.dist = t.value; renderOwner(); return true; } return false; }
