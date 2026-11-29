/* =====================================================================
   CHARTS · hand-rolled SVG/HTML charts (no libraries)
   Rules followed: thin marks, 2px surface gaps, one hue per ranked set,
   solid hairline grid, legends for 2+ series, hover on every mark.
   ===================================================================== */

const CH = new Map();                 // chart id -> data (set while rendering HTML, read while drawing)

function niceScale(max, n) {
  if (max <= 0) return { step: 1, max: 1 };
  const raw = max / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { step, max: Math.ceil(max / step - 1e-9) * step };
}
function axisInr(v) {
  if (v === 0) return '₹0';
  if (v >= 1e5) return '₹' + (Math.round(v / 1e5 * 10) / 10) + 'L';
  if (v >= 1e3) return '₹' + (Math.round(v / 1e3 * 10) / 10) + 'K';
  return '₹' + v;
}
function topRounded(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.max(0, Math.min(r, h, w / 2));
  if (r === 0) return 'M' + x + ',' + (y + h) + 'V' + y + 'H' + (x + w) + 'V' + (y + h) + 'Z';
  return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
}
const f1 = n => Math.round(n * 10) / 10;

/* ---------- slot for a chart in the HTML ---------- */
function chartSlot(id, data, cls) {
  CH.set(id, data);
  return '<div class="chart ' + (cls || '') + '" data-chart="' + id + '"></div>';
}
function drawCharts() {
  $$('.chart[data-chart]').forEach(el => {
    const id = el.getAttribute('data-chart'), d = CH.get(id);
    if (!d) return;
    if (d.type === 'cum') drawCum(el, d);
    else if (d.type === 'daily') drawDaily(el, d);
    else if (d.type === 'staffDaily') drawStaffDaily(el, d);
  });
}

/* ---------- cumulative revenue vs target path ---------- */
function drawCum(el, d) {
  const p = d.p, D = p.D, W = Math.max(260, el.clientWidth), H = W < 520 ? 236 : 276;
  const m = { l: 46, r: 12, t: 14, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const top = Math.max(p.target, p.projected, p.rev) * 1.04;
  const sc = niceScale(top, 5);
  const x = i => m.l + (i - 1) / (D - 1) * iw;
  const y = v => m.t + (1 - v / sc.max) * ih;
  let g = '';
  for (let v = 0; v <= sc.max + 1e-6; v += sc.step) g += '<line class="gl" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + f1(y(v)) + '" y2="' + f1(y(v)) + '"/><text class="ax" x="' + (m.l - 8) + '" y="' + f1(y(v) + 4) + '" text-anchor="end">' + axisInr(v) + '</text>';
  const xs = []; for (let i = 1; i <= D; i += (W < 420 ? 7 : 5)) xs.push(i); if (xs[xs.length - 1] !== D && D - xs[xs.length - 1] > 2) xs.push(D);
  xs.forEach(i => { g += '<text class="ax" x="' + f1(x(i)) + '" y="' + (H - 6) + '" text-anchor="middle">' + i + '</text>'; });
  const actual = p.days.filter(r => r.actual != null), proj = p.days.filter(r => r.proj != null);
  const line = rows => rows.map((r, i) => (i ? 'L' : 'M') + f1(x(r.d)) + ',' + f1(y(r.v))).join('');
  const aPath = line(actual.map(r => ({ d: r.d, v: r.actual })));
  const pPts = proj.map(r => ({ d: r.d, v: r.proj }));
  if (p.dayNum === D) pPts.push({ d: D, v: p.projected });
  const pPath = line(pPts);
  const tPath = line([{ d: 1, v: p.days[0].target }, { d: D, v: p.target }]);
  const last = actual[actual.length - 1];
  const area = aPath + 'L' + f1(x(last.d)) + ',' + f1(y(0)) + 'L' + f1(x(1)) + ',' + f1(y(0)) + 'Z';
  const above = p.projected >= p.target;
  const tl = '<text class="lbl" x="' + f1(x(D)) + '" y="' + f1(y(p.target) + (above ? 16 : -8)) + '" text-anchor="end">Target ' + inrShort(p.target) + '</text>';
  const pl = '<text class="lbl strong" x="' + f1(x(D)) + '" y="' + f1(y(p.projected) + (above ? -8 : 16)) + '" text-anchor="end">Projected ' + inrShort(p.projected) + '</text>';
  el.innerHTML =
    '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Revenue this month against target path">' +
    g +
    '<path class="area" d="' + area + '"/>' +
    '<path class="ln target" d="' + tPath + '"/>' +
    '<path class="ln proj" d="' + pPath + '"/>' +
    '<path class="ln act" d="' + aPath + '"/>' + tl + pl +
    '<line class="xh" y1="' + m.t + '" y2="' + (H - m.b) + '" style="display:none"/>' +
    '<circle class="dot act" cx="' + f1(x(last.d)) + '" cy="' + f1(y(last.actual)) + '" r="4.5"/>' +
    '<circle class="dot hov" r="4.5" style="display:none"/>' +
    '<rect class="hit" x="' + m.l + '" y="' + m.t + '" width="' + iw + '" height="' + ih + '"/></svg>';
  const svg = el.firstChild, hit = $('.hit', svg), xh = $('.xh', svg), hov = $('.hov', svg);
  const move = e => {
    const r = svg.getBoundingClientRect();
    const i = clamp(Math.round((e.clientX - r.left - m.l) / iw * (D - 1)) + 1, 1, D);
    const row = p.days[i - 1];
    xh.setAttribute('x1', f1(x(i))); xh.setAttribute('x2', f1(x(i))); xh.style.display = '';
    const v = row.actual != null ? row.actual : row.proj;
    hov.setAttribute('cx', f1(x(i))); hov.setAttribute('cy', f1(y(v))); hov.style.display = '';
    hov.setAttribute('class', 'dot hov' + (row.actual == null ? ' pr' : ''));
    let h = '<div class="tt-h">' + esc(dayShort(row.date)) + (row.d === p.dayNum ? ' · today so far' : '') + '</div>';
    if (row.actual != null) h += '<div class="tt-r"><span class="tt-k act"></span><b>' + inr(row.actual) + '</b><i>Actual to date</i></div>';
    if (row.proj != null && row.d > p.dayNum) h += '<div class="tt-r"><span class="tt-k proj"></span><b>' + inr(row.proj) + '</b><i>Projected</i></div>';
    h += '<div class="tt-r"><span class="tt-k tgt"></span><b>' + inr(row.target) + '</b><i>Target pace</i></div>';
    showTip(h, e.clientX, e.clientY);
  };
  const leave = () => { xh.style.display = 'none'; hov.style.display = 'none'; hideTip(); };
  hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', leave);
}

/* ---------- daily revenue columns (completed + booked ahead) ---------- */
function drawDaily(el, d) {
  const p = d.p, D = p.D, W = Math.max(260, el.clientWidth), H = W < 520 ? 210 : 240;
  const m = { l: 46, r: 8, t: 12, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  let mx = 0; p.days.forEach(r => { mx = Math.max(mx, r.dayRev + r.dayPipe); });
  const sc = niceScale(mx * 1.04, 4);
  const y = v => m.t + (1 - v / sc.max) * ih;
  const slot = iw / D, bw = clamp(Math.min(24, slot - 2), 2, 24);
  let g = '';
  for (let v = 0; v <= sc.max + 1e-6; v += sc.step) g += '<line class="gl" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + f1(y(v)) + '" y2="' + f1(y(v)) + '"/><text class="ax" x="' + (m.l - 8) + '" y="' + f1(y(v) + 4) + '" text-anchor="end">' + axisInr(v) + '</text>';
  let bars = '';
  p.days.forEach((r, i) => {
    const x0 = m.l + i * slot + (slot - bw) / 2;
    const isFuture = r.d > p.dayNum, isToday = r.d === p.dayNum;
    const h1 = (r.dayRev / sc.max) * ih, h2 = (r.dayPipe / sc.max) * ih;
    let seg = '';
    if (!isFuture && r.dayRev > 0) seg += '<path class="b act" d="' + topRounded(f1(x0), f1(m.t + ih - h1), f1(bw), f1(h1), isToday && h2 > 0 ? 0 : 4) + '"/>';
    if (h2 > 0) {
      const yTop = m.t + ih - h1 - h2, hh = h2 - (h1 > 0 ? 2 : 0);
      seg += '<path class="b pipe" d="' + topRounded(f1(x0), f1(yTop), f1(bw), f1(Math.max(0, hh)), 4) + '"/>';
    }
    bars += '<g class="bar' + (isToday ? ' today' : '') + '" data-i="' + i + '">' + seg + '</g>';
  });
  const xs = []; for (let i = 1; i <= D; i += (W < 420 ? 7 : 5)) xs.push(i); if (xs[xs.length - 1] !== D && D - xs[xs.length - 1] > 2) xs.push(D);
  xs.forEach(i => { g += '<text class="ax" x="' + f1(m.l + (i - 0.5) * slot) + '" y="' + (H - 6) + '" text-anchor="middle">' + i + '</text>'; });
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Daily revenue this month">' + g + '<g class="bars">' + bars + '</g>' +
    '<rect class="hit" x="' + m.l + '" y="' + m.t + '" width="' + iw + '" height="' + ih + '"/></svg>';
  const svg = el.firstChild, hit = $('.hit', svg), bg = $$('.bar', svg);
  let cur = -1;
  const move = e => {
    const r = svg.getBoundingClientRect();
    const i = clamp(Math.floor((e.clientX - r.left - m.l) / slot), 0, D - 1);
    if (i !== cur) { if (cur >= 0) bg[cur].classList.remove('hi'); bg[i].classList.add('hi'); svg.classList.add('hasHi'); cur = i; }
    const row = p.days[i];
    let h = '<div class="tt-h">' + esc(dayShort(row.date)) + (row.d === p.dayNum ? ' · today' : '') + '</div>';
    if (row.d <= p.dayNum) h += '<div class="tt-r"><span class="tt-k bar-act"></span><b>' + inr(row.dayRev) + '</b><i>Completed · ' + plural(row.dayAppts, 'appt') + '</i></div>';
    if (row.dayPipe > 0) h += '<div class="tt-r"><span class="tt-k bar-pipe"></span><b>' + inr(row.dayPipe) + '</b><i>Booked ahead · ' + plural(row.dayPipeN, 'appt') + '</i></div>';
    if (row.d > p.dayNum && row.dayPipe === 0) h += '<div class="tt-r"><i>No bookings yet</i></div>';
    showTip(h, e.clientX, e.clientY);
  };
  const leave = () => { if (cur >= 0) bg[cur].classList.remove('hi'); svg.classList.remove('hasHi'); cur = -1; hideTip(); };
  hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', leave);
}

/* ---------- one employee: services per day (compact) ---------- */
function drawStaffDaily(el, d) {
  const D = d.days.length, W = Math.max(240, el.clientWidth), H = 120;
  const m = { l: 4, r: 4, t: 8, b: 20 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const mx = Math.max(1, ...d.days.map(r => r.rev));
  const slot = iw / D, bw = clamp(Math.min(18, slot - 2), 2, 18);
  let bars = '', ax = '';
  d.days.forEach((r, i) => {
    const h = r.rev / mx * ih, x0 = m.l + i * slot + (slot - bw) / 2;
    const tip = '<div class="tt-h">' + esc(dayShort(r.date)) + '</div><div class="tt-r"><b>' + inr(r.rev) + '</b><i>' + plural(r.n, 'service') + '</i></div>';
    if (h > 0) bars += '<path class="b act" data-tip="' + esc(tip) + '" d="' + topRounded(f1(x0), f1(m.t + ih - h), f1(bw), f1(h), 4) + '"/>';
    else bars += '<rect class="b off" x="' + f1(x0) + '" y="' + (m.t + ih - 2) + '" width="' + f1(bw) + '" height="2" rx="1"/>';
  });
  [1, Math.ceil(D / 2), D].forEach(i => { ax += '<text class="ax" x="' + f1(m.l + (i - 0.5) * slot) + '" y="' + (H - 4) + '" text-anchor="middle">' + i + '</text>'; });
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Revenue per day">' + bars + ax + '</svg>';
}

/* ---------- small pieces rendered as HTML ---------- */
function sparkline(vals, w, h) {
  w = w || 92; h = h || 28;
  const mx = Math.max(...vals, 1), mn = Math.min(...vals, 0), n = vals.length;
  const pts = vals.map((v, i) => [2 + i / (n - 1) * (w - 4), 3 + (1 - (v - mn) / (mx - mn || 1)) * (h - 6)]);
  const d = pts.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ',' + f1(q[1])).join('');
  const e = pts[n - 1];
  return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + d + '"/><circle cx="' + f1(e[0]) + '" cy="' + f1(e[1]) + '" r="3"/></svg>';
}
/* ranked horizontal bars, one hue (nominal categories never get a value ramp) */
function hbars(items, fmt) {
  const mx = Math.max(1, ...items.map(i => i.value));
  return '<div class="hbars">' + items.map(i => {
    const tip = '<div class="tt-h">' + esc(i.label) + '</div><div class="tt-r"><b>' + esc(fmt(i.value)) + '</b><i>' + esc(i.sub || '') + '</i></div>';
    return '<div class="hb" data-tip="' + esc(tip) + '"><div class="hb-l">' + esc(i.label) + '</div><div class="hb-t"><span style="width:' + Math.max(1.5, i.value / mx * 100) + '%"></span></div><div class="hb-v">' + esc(fmt(i.value)) + '</div></div>';
  }).join('') + '</div>';
}
/* meter: fill = progress, tick = where you should be by now */
function meter(pct, pace, tone) {
  return '<div class="meter ' + (tone || '') + '"><span class="fill" style="width:' + clamp(pct, 0, 100) + '%"></span>' + (pace != null ? '<span class="tick" style="left:' + clamp(pace, 0, 100) + '%"></span>' : '') + '</div>';
}
/* busiest hours: weekday × hour grid, one hue light → dark */
function heatmap(counts) {
  const hours = []; for (let h = 10; h < 20; h++) hours.push(h);
  let mx = 1; counts.forEach(r => r.forEach(v => { mx = Math.max(mx, v); }));
  const order = [1, 2, 3, 4, 5, 6, 0];
  let h = '<div class="heat" role="img" aria-label="Busiest hours by weekday"><div class="heat-corner"></div>' + hours.map(x => '<div class="heat-h">' + (x % 12 || 12) + (x >= 12 ? 'p' : 'a') + '</div>').join('');
  order.forEach(dw => {
    h += '<div class="heat-d">' + DOW[dw] + '</div>';
    hours.forEach((hr, i) => {
      const v = counts[dw][i];
      const tip = '<div class="tt-h">' + DOWL[dw] + ' · ' + fmtTime(hr * 60) + '</div><div class="tt-r"><b>' + (Math.round(v * 10) / 10) + '</b><i>appointments start on average</i></div>';
      h += '<div class="hc" style="--v:' + (v / mx).toFixed(3) + '" data-tip="' + esc(tip) + '"></div>';
    });
  });
  return h + '</div>';
}
