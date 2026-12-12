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
  const cv = $('#cc'), k = O.card; if (!cv || !k) return; const c = cv.getContext('2d'), W = 1080, H = 1350, SER = 'Georgia, "Times New Roman", serif', SAN = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', GOLD = '#E9C47A', CREAM = '#F6ECDC';
  const salon = oCfg().salon.name, first = (k.name || '').split(' ')[0] || 'Your', ls = v => { try { c.letterSpacing = v + 'px'; } catch (e) { /* older browsers: no spacing */ } };
  const logo = (x, y, sc, col) => { c.save(); c.fillStyle = col; c.translate(x, y); c.scale(sc, sc); c.fill(new Path2D(LOGO_D), 'evenodd'); c.restore(); };
  const ctr = (t, y) => { c.textAlign = 'center'; c.fillText(t, W / 2, y); c.textAlign = 'left'; };
  c.textBaseline = 'alphabetic'; ls(0);
  /* backdrop: deep warm black, golden light from the top, soft rose glow at the bottom */
  c.fillStyle = '#0D0809'; c.fillRect(0, 0, W, H);
  let g = c.createRadialGradient(W * .5, -80, 40, W * .5, -80, 900); g.addColorStop(0, 'rgba(233,196,122,.34)'); g.addColorStop(1, 'rgba(233,196,122,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  g = c.createRadialGradient(W * .5, H + 60, 60, W * .5, H + 60, 760); g.addColorStop(0, 'rgba(176,64,84,.30)'); g.addColorStop(1, 'rgba(176,64,84,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  /* double gold frame */
  c.strokeStyle = 'rgba(233,196,122,.85)'; c.lineWidth = 3; ccRR(c, 30, 30, W - 60, H - 60, 38); c.stroke(); c.strokeStyle = 'rgba(233,196,122,.30)'; c.lineWidth = 1.5; ccRR(c, 44, 44, W - 88, H - 88, 28); c.stroke();
  /* brand */
  logo(W / 2 - 24, 78, 0.0707, GOLD); c.fillStyle = CREAM; ls(6); c.font = '700 26px ' + SAN; ctr(salon.toUpperCase(), 172);
  ls(10); c.fillStyle = GOLD; c.font = '800 21px ' + SAN; ctr('ACHIEVEMENT UNLOCKED', 218); ls(0);
  /* headline */
  c.fillStyle = CREAM; c.font = ccFit(c, k.title || 'Achievement unlocked', W - 200, 104, 700, SER); c.textAlign = 'center'; c.fillText(k.title || 'Achievement unlocked', W / 2, 322); c.textAlign = 'left';
  c.fillStyle = 'rgba(246,236,220,.72)'; c.font = 'italic 500 32px ' + SER; ctr(first === 'Your' ? 'a glow-up worth sharing' : first + '’s glow-up, in one frame', 376);
  /* the two photos: a tilted pair, the AFTER lifted and glowing */
  const pw = 440, ph = 500, py = 410;
  c.save(); c.translate(W / 2 - 205, py + ph / 2 + 22); c.rotate(-0.045); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 40; c.shadowOffsetY = 18; c.fillStyle = '#000'; ccRR(c, -pw / 2, -ph / 2, pw, ph, 28); c.fill(); c.shadowColor = 'transparent'; ccPhoto(c, k.before, -pw / 2, -ph / 2, pw, ph, 'BEFORE'); c.restore();
  c.save(); c.translate(W / 2 + 205, py + ph / 2 - 6); c.rotate(0.04); c.shadowColor = 'rgba(233,196,122,.55)'; c.shadowBlur = 60; c.shadowOffsetY = 10; c.fillStyle = '#000'; ccRR(c, -pw / 2, -ph / 2, pw, ph, 28); c.fill(); c.shadowColor = 'transparent'; ccPhoto(c, k.after, -pw / 2, -ph / 2, pw, ph, 'AFTER'); c.lineWidth = 6; c.strokeStyle = GOLD; ccRR(c, -pw / 2, -ph / 2, pw, ph, 28); c.stroke(); c.restore();
  /* gold seal between them */
  g = c.createLinearGradient(0, py + 220, 0, py + 320); g.addColorStop(0, '#F6DC9C'); g.addColorStop(1, '#C99A4E'); c.fillStyle = g; c.beginPath(); c.arc(W / 2, py + 270, 54, 0, 6.2832); c.fill(); c.strokeStyle = '#0D0809'; c.lineWidth = 5; c.stroke();
  logo(W / 2 - 25, py + 242, 0.0655, '#0D0809');
  /* round "approved" stamp, slightly tilted, on the corner of the AFTER photo */
  c.save(); c.translate(925, py + ph - 20); c.rotate(-0.22); c.globalAlpha = .96;
  g = c.createRadialGradient(0, 0, 10, 0, 0, 84); g.addColorStop(0, '#2A1A14'); g.addColorStop(1, '#120B0B'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 84, 0, 6.2832); c.fill();
  c.strokeStyle = GOLD; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 80, 0, 6.2832); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 49, 0, 6.2832); c.stroke();
  const arc = (txt, rad, mid, dir) => { c.font = '800 15px ' + SAN; c.fillStyle = GOLD; const step = 0.155; let a = mid - dir * (txt.length - 1) * step / 2; for (const ch of txt) { c.save(); c.rotate(a); c.translate(0, dir > 0 ? -rad : rad); c.textAlign = 'center'; c.fillText(ch, 0, 0); c.restore(); a += dir * step; } };
  arc('LOOK REVIVED', 63, 0, 1); arc('★ THANE ★', 71, 0, -1);
  logo(-17, -20, 0.05, GOLD); c.restore();
  /* sparkles around the pair */
  const spark = (x, y, r, a) => { c.save(); c.globalAlpha = a; c.fillStyle = '#FFF3CF'; c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill(); c.restore(); };
  spark(130, 440, 26, .9); spark(960, 420, 34, 1); spark(1010, 900, 22, .8); spark(80, 880, 18, .7); spark(540, 405, 16, .8);
  /* quote */
  let y = py + ph + 56;
  if (k.review) { c.fillStyle = GOLD; c.font = '700 84px ' + SER; ctr('“', y); c.fillStyle = CREAM; c.font = 'italic 500 36px ' + SER; c.textAlign = 'center'; ccWrap(c, k.review.replace(/^[“"]|[”"]$/g, ''), W - 220).slice(0, 2).forEach((l, i) => c.fillText(l, W / 2, y + 34 + i * 44)); c.textAlign = 'left'; y += 34 + 44 * Math.min(2, ccWrap(c, k.review, W - 220).length) + 20; } else y += 40;
  /* service chips, centred */
  c.font = '700 24px ' + SAN; const labs = (k.chips || []).map(t => t.length > 22 ? t.slice(0, 21) + '…' : t).slice(0, 4), ws = labs.map(t => c.measureText(t).width + 40), tot = ws.reduce((a, b) => a + b + 12, -12);
  let x = (W - tot) / 2; labs.forEach((t, i) => { c.fillStyle = 'rgba(233,196,122,.14)'; ccRR(c, x, y, ws[i], 46, 23); c.fill(); c.strokeStyle = 'rgba(233,196,122,.6)'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = CREAM; c.fillText(t, x + 20, y + 31); x += ws[i] + 12; });
  /* five stars + divider */
  c.fillStyle = GOLD; c.font = '700 30px ' + SAN; ls(8); ctr('★★★★★', Math.min(y + 84, 1160)); ls(0);
  /* call to action: one bold gold bar */
  g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#F6DC9C'); g.addColorStop(1, '#D3A455'); c.fillStyle = g; ccRR(c, 96, 1182, W - 192, 84, 42); c.fill();
  c.fillStyle = '#0D0809'; c.font = '800 38px ' + SER; c.textAlign = 'center'; c.fillText('Book your glow-up  →', W / 2, 1238); c.textAlign = 'left';
  c.fillStyle = 'rgba(246,236,220,.62)'; c.font = '600 20px ' + SAN; ls(3); ctr(location.host + '  ·  WHERE BEAUTY MEETS TREND', 1296); ls(0);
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
