/* =====================================================================
   OWNER · Achievement card — a shareable before/after "smart card" for a customer.
   The owner picks two photos from the gallery, the card is drawn on a canvas (no libraries),
   uploaded as a JPEG, and sent to the customer's WhatsApp chat as a link.
   ===================================================================== */
O.card = null;

const cardTitleFor = n => n >= 7 ? 'The Salon Legend' : n >= 4 ? 'The Radiant Regular' : n >= 2 ? 'The Glow Getter' : 'The Fresh Start';
const CARD_QUOTE = '“Walked in as myself. Walked out glowing.”';

function cardOpen(phone) {
  const c = oCustomers().find(x => x.phone === phone), last = c ? c.hist.filter(b => b.status === 'done').slice(-1)[0] : null;
  O.card = { phone, name: c ? c.name : '', visits: c ? c.visits : 0, title: cardTitleFor(c ? c.visits : 0), review: CARD_QUOTE, chips: last ? last.items.map(i => i.name).slice(0, 3) : [], before: null, after: null, busy: false, url: '', dataUrl: '' };
  O.modal = { type: 'card' }; renderOwner();
}

function cardModalHTML() {
  const k = O.card; if (!k) return '';
  const first = (k.name || 'your customer').split(' ')[0];
  if (k.url) {
    const msg = '✨ *' + first + ', your glow-up card is ready!* ✨\n\nWe made a little something from your visit to ' + oCfg().salon.name + ' — tap to see it, save it and share it with your friends 👇\n' + k.url + '\n\n_Book your next glow-up anytime: ' + location.origin + '_';
    return '<div class="modal-bg" data-act="o-close"><div class="modal card-m" role="dialog" aria-label="Achievement card" data-stop="1"><h2>Card ready ✨</h2><canvas id="cc" class="cc" width="1080" height="1350"></canvas>' +
      '<p class="muted">Link for ' + esc(first) + ': <b>' + esc(k.url.replace(/^https?:\/\//, '')) + '</b></p>' +
      '<div class="m-act cc-act"><a class="btn btn-wa" target="_blank" rel="noopener" href="' + esc(waLink(k.phone, msg)) + '">' + ic('wa', 16) + ' Send on WhatsApp</a><button class="btn btn-ghost" data-act="o-card-copy">Copy link</button>' +
      '<a class="btn btn-ghost" href="' + esc(k.dataUrl) + '" download="' + esc(first.toLowerCase()) + '-glow-up.jpg">Save image</a><button class="btn btn-ghost" data-act="o-card-edit">Edit</button><button class="btn btn-ghost" data-act="o-close">Done</button></div></div></div>';
  }
  return '<div class="modal-bg" data-act="o-close"><div class="modal card-m" role="dialog" aria-label="Achievement card" data-stop="1"><h2>Achievement card for ' + esc(first) + '</h2>' +
    '<p class="muted">Add a before and an after photo from your gallery. The card is made for you — send it to ' + esc(first) + ' on WhatsApp.</p><canvas id="cc" class="cc" width="1080" height="1350"></canvas>' +
    '<div class="cc-pick"><label class="btn btn-ghost btn-sm">' + (k.before ? '✓ Before photo' : '＋ Before photo') + '<input id="cc-before" type="file" accept="image/*" hidden></label><label class="btn btn-ghost btn-sm">' + (k.after ? '✓ After photo' : '＋ After photo') + '<input id="cc-after" type="file" accept="image/*" hidden></label></div>' +
    '<label class="fld"><span>Title</span><input id="cc-title" maxlength="32" value="' + esc(k.title) + '"></label>' +
    '<label class="fld"><span>One line from the customer <em>(optional)</em></span><input id="cc-quote" maxlength="90" value="' + esc(k.review) + '"></label><button class="btn btn-ghost btn-sm" data-act="o-card-gen">✨ Write a review for me</button>' +
    '<div class="m-act"><button class="btn btn-ghost" data-act="o-close">Cancel</button><button class="btn btn-primary" data-act="o-card-make"' + (k.busy ? ' disabled' : '') + '>' + (k.busy ? 'Creating…' : 'Create card') + '</button></div></div></div>';
}

/* ---------- drawing ---------- */
function ccRR(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function ccFit(c, txt, max, size, weight, fam) { let s = size; do { c.font = weight + ' ' + s + 'px ' + fam; s -= 2; } while (c.measureText(txt).width > max && s > 28); return c.font; }
function ccWrap(c, txt, max) { const words = String(txt).split(/\s+/), lines = []; let l = ''; words.forEach(w => { const t = l ? l + ' ' + w : w; if (c.measureText(t).width > max && l) { lines.push(l); l = w; } else l = t; }); if (l) lines.push(l); return lines; }
function ccPhoto(c, img, x, y, w, h, label) {
  c.save(); ccRR(c, x, y, w, h, 28); c.clip();
  if (img) { const sc = Math.max(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * sc, dh = img.naturalHeight * sc; c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
  else { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '600 30px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('Add ' + label.toLowerCase() + ' photo', x + w / 2, y + h / 2 + 10); c.textAlign = 'left'; }
  c.restore();
  c.font = '800 24px system-ui, sans-serif'; const tw = c.measureText(label).width + 40; c.fillStyle = 'rgba(18,13,18,.72)'; ccRR(c, x + 18, y + h - 62, tw, 44, 22); c.fill(); c.fillStyle = label === 'AFTER' ? '#E9C47A' : '#F4EAD8'; c.textAlign = 'center'; c.fillText(label, x + 18 + tw / 2, y + h - 32); c.textAlign = 'left';
  c.strokeStyle = 'rgba(233,196,122,.55)'; c.lineWidth = 2; ccRR(c, x, y, w, h, 28); c.stroke();
}
function cardDraw() {
  const cv = $('#cc'), k = O.card; if (!cv || !k) return; const c = cv.getContext('2d'), W = 1080, H = 1350, SER = 'Georgia, "Times New Roman", serif', SAN = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const salon = oCfg().salon.name, first = (k.name || '').split(' ')[0] || 'Your';
  let g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#171016'); g.addColorStop(1, '#2A1B18'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  g = c.createRadialGradient(W * .8, 120, 20, W * .8, 120, 620); g.addColorStop(0, 'rgba(233,196,122,.20)'); g.addColorStop(1, 'rgba(233,196,122,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  /* header */
  c.fillStyle = '#E9C47A'; c.save(); c.translate(70, 42); c.scale(0.106, 0.106); c.fill(new Path2D(LOGO_D), 'evenodd'); c.restore();
  c.fillStyle = '#F4EAD8'; c.textBaseline = 'alphabetic'; c.font = ccFit(c, salon, 340, 50, 700, SER); c.fillText(salon, 158, 108);
  c.font = '800 22px ' + SAN; const pill = 'ACHIEVEMENT UNLOCKED', pw = c.measureText(pill).width + 64; c.strokeStyle = '#E9C47A'; c.lineWidth = 3; c.fillStyle = 'rgba(233,196,122,.10)'; ccRR(c, W - 70 - pw, 62, pw, 64, 32); c.fill(); c.stroke(); c.fillStyle = '#F3D694'; c.textAlign = 'center'; c.fillText(pill, W - 70 - pw / 2, 103); c.textAlign = 'left';
  /* glass card */
  const cx = 70, cy = 190, cw = 940, ch = 830; g = c.createLinearGradient(0, cy, 0, cy + ch); g.addColorStop(0, '#A89479'); g.addColorStop(.55, '#6A5440'); g.addColorStop(1, '#3E2E22'); c.fillStyle = g; ccRR(c, cx, cy, cw, ch, 44); c.fill();
  ccPhoto(c, k.before, cx + 34, cy + 34, 420, 500, 'BEFORE'); ccPhoto(c, k.after, cx + cw - 34 - 420, cy + 34, 420, 500, 'AFTER');
  c.fillStyle = '#E9C47A'; c.beginPath(); c.arc(cx + cw / 2, cy + 34 + 250, 30, 0, 6.2832); c.fill(); c.strokeStyle = '#2A1B18'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + cw / 2 - 11, cy + 284); c.lineTo(cx + cw / 2 + 10, cy + 284); c.moveTo(cx + cw / 2 + 2, cy + 275); c.lineTo(cx + cw / 2 + 11, cy + 284); c.lineTo(cx + cw / 2 + 2, cy + 293); c.stroke();
  c.fillStyle = '#EFE3D0'; c.font = '800 27px ' + SAN; c.fillText((first.toUpperCase() + (first === 'Your' ? '' : '’S')) + ' GLOW-UP', cx + 44, cy + 604);
  c.fillStyle = '#FFFFFF'; c.font = ccFit(c, k.title || 'Achievement unlocked', cw - 88, 78, 700, SER); c.fillText(k.title || 'Achievement unlocked', cx + 44, cy + 688);
  if (k.review) { c.fillStyle = '#EADBC4'; c.font = 'italic 500 34px ' + SER; ccWrap(c, k.review, cw - 88).slice(0, 2).forEach((l, i) => c.fillText(l, cx + 44, cy + 742 + i * 44)); }
  /* service chips */
  let x = cx + 44; const cyy = cy + ch - 62; c.font = '700 25px ' + SAN;
  (k.chips || []).forEach(t => { const lab = t.length > 24 ? t.slice(0, 23) + '…' : t, w = c.measureText(lab).width + 40; if (x + w > cx + cw - 30) return; c.fillStyle = 'rgba(30,20,14,.55)'; ccRR(c, x, cyy, w, 46, 23); c.fill(); c.fillStyle = '#F4EAD8'; c.fillText(lab, x + 20, cyy + 32); x += w + 12; });
  /* call to action */
  c.setLineDash([14, 12]); c.strokeStyle = 'rgba(244,234,216,.45)'; c.lineWidth = 2.5; c.fillStyle = 'rgba(255,255,255,.05)'; ccRR(c, 70, 1056, 940, 190, 36); c.fill(); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#F3D694'; c.font = '800 27px ' + SAN; c.fillText('NOW IT’S YOUR TURN', 112, 1118); c.fillStyle = '#FFFFFF'; c.font = '700 54px ' + SER; c.fillText('Book your glow-up', 112, 1184);
  c.fillStyle = 'rgba(244,234,216,.7)'; c.font = '500 26px ' + SAN; c.fillText(location.host + ' · or message us on WhatsApp', 112, 1226);
  g = c.createLinearGradient(0, 1090, 0, 1210); g.addColorStop(0, '#F3D694'); g.addColorStop(1, '#C99A4E'); c.fillStyle = g; ccRR(c, 818, 1086, 148, 130, 30); c.fill();
  c.fillStyle = '#2A1B18'; c.save(); c.translate(855, 1109); c.scale(0.1084, 0.1084); c.fill(new Path2D(LOGO_D), 'evenodd'); c.restore();
  c.fillStyle = 'rgba(244,234,216,.6)'; c.font = '600 22px ' + SAN; c.textAlign = 'center'; c.fillText(salon.toUpperCase() + '  ·  WHERE BEAUTY MEETS TREND', W / 2 + 28, 1308); const fw = c.measureText(salon.toUpperCase() + '  ·  WHERE BEAUTY MEETS TREND').width; c.textAlign = 'left'; c.fillStyle = '#E9C47A'; c.save(); c.translate(W / 2 + 28 - fw / 2 - 52, 1270); c.scale(0.062, 0.062); c.fill(new Path2D(LOGO_D), 'evenodd'); c.restore();
}
const cardLoad = file => new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('That photo could not be opened.')); im.src = u; });

/* ---------- events ---------- */
async function cardAct(a, arg) {
  if (a === 'o-card-gen') { if (O.card) cardGenReview(); return true; }
  if (a === 'o-card') { cardOpen(arg); return true; }
  if (a === 'o-card-edit') { if (O.card) { O.card.url = ''; renderOwner(); } return true; }
  if (a === 'o-card-copy') { try { await navigator.clipboard.writeText(O.card.url); toast('Link copied', 'good'); } catch (e) { toast(O.card.url, 'info', 6000); } return true; }
  if (a === 'o-card-make') {
    const k = O.card; if (!k || k.busy) return true;
    if (!k.before || !k.after) { toast('Add both the before and the after photo first.', 'info'); return true; }
    if (O.sample) { toast('Sample view — switch to live to create and send a real card.', 'info'); return true; }
    k.busy = true; oRefreshModal();
    try {
      cardDraw(); const cv = $('#cc'); let q = .88, img = cv.toDataURL('image/jpeg', q); while (img.length > 900000 && q > .5) { q -= .08; img = cv.toDataURL('image/jpeg', q); }
      const tc = document.createElement('canvas'); tc.width = 480; tc.height = 600; tc.getContext('2d').drawImage(cv, 0, 0, 480, 600); let tq = .72, thumb = tc.toDataURL('image/jpeg', tq); while (thumb.length > 110000 && tq > .4) { tq -= .08; thumb = tc.toDataURL('image/jpeg', tq); }
      const r = await api('/api/owner/card', { pin: O.pin, body: { phone: k.phone, name: k.name, title: k.title, review: k.review, img, thumb } });
      k.url = location.origin + '/c/' + r.id; k.dataUrl = img;
    } catch (e) { toast(e.message, 'bad', 5000); }
    k.busy = false; oRefreshModal(); return true;
  }
  return false;
}
async function cardChange(e) {
  const t = e.target; if (!t || (t.id !== 'cc-before' && t.id !== 'cc-after') || !O.card) return false;
  const f = t.files && t.files[0]; if (!f) return true;
  try { const im = await cardLoad(f); O.card[t.id === 'cc-before' ? 'before' : 'after'] = im; oRefreshModal(); } catch (err) { toast(err.message, 'bad'); }
  return true;
}
/* Writes a short achievement line from this customer's own history (visits, favourite service) — a fresh one each tap. */
function cardGenReview() {
  const k = O.card, c = oCustomers().find(x => x.phone === k.phone), v = c ? c.visits : 0, fav = c && c.favSvc && c.favSvc[0] ? String(c.favSvc[0]).replace(/\s*\(.*\)/, '') : (k.chips[0] || 'my look');
  const L = [v >= 4 ? '“' + v + ' visits in, and ' + fav + ' still feels like day one.”' : '“Came in for ' + fav + '. Left feeling brand new.”', '“' + fav + ' done right — already booking my next one.”', '“Walked in as myself. Walked out glowing.”', v >= 2 ? '“Visit number ' + v + ' and the glow keeps getting better.”' : '“My first visit — and definitely not my last.”', '“Best ' + fav + ' I’ve had. Truly.”'];
  k.gi = ((k.gi == null ? -1 : k.gi) + 1) % L.length; k.review = L[k.gi].slice(0, 90); oRefreshModal(); cardDraw();
}
function cardInput(e) {
  const t = e.target; if (!O.card || (t.id !== 'cc-title' && t.id !== 'cc-quote')) return false;
  O.card[t.id === 'cc-title' ? 'title' : 'review'] = t.value; cardDraw(); return true;
}
