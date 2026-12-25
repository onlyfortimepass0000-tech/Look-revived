/* =====================================================================
   PDF · makes a real A4 PDF on the device (no library, nothing is sent anywhere). Pages are drawn on a canvas so ₹ and the
   brand fonts come out right on every phone, then wrapped in a small PDF file.
   pdfTable({ file, title, sub, sums: [[label, value]], cols: [{ t, w, r }], rows: [[...] | { group } | { total: [...] }] })
   ===================================================================== */
const PDF_W = 1240, PDF_H = 1754, PDF_M = 80;
function pdfPages(o) {
  const pages = [], F = 'Manrope, Arial, sans-serif', tw = o.cols.reduce((a, c) => a + c.w, 0), inner = PDF_W - PDF_M * 2;
  const cols = []; let cx = PDF_M; o.cols.forEach(c => { const w = c.w / tw * inner; cols.push({ x: cx, w, r: c.r, t: c.t }); cx += w; });
  let c, y;
  const fit = (s, w) => { s = String(s == null ? '' : s); if (c.measureText(s).width <= w) return s; while (s.length > 1 && c.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  const cell = (s, k) => { const q = cols[k]; s = fit(s, q.w - 20); c.textAlign = q.r ? 'right' : 'left'; c.fillText(s, q.r ? q.x + q.w - 10 : q.x + 10, y); };
  const head = () => { c.fillStyle = '#1F3D2E'; c.fillRect(PDF_M, y, inner, 46); c.fillStyle = '#fff'; c.font = '700 20px ' + F; y += 30; cols.forEach((q, k) => cell(q.t, k)); y += 16; };
  const page = () => {
    const cv = document.createElement('canvas'); cv.width = PDF_W; cv.height = PDF_H; c = cv.getContext('2d'); pages.push(cv);
    c.fillStyle = '#fff'; c.fillRect(0, 0, PDF_W, PDF_H); c.fillStyle = '#2B1A15';
    c.save(); c.translate(PDF_M, 64); c.scale(.1, .1); c.fill(new Path2D(LOGO_D), 'evenodd'); c.restore();
    c.textAlign = 'left'; c.font = '600 40px Fraunces, Georgia, serif'; c.fillText(o.title, PDF_M + 92, 104);
    c.font = '600 20px ' + F; c.fillStyle = '#6B5A52'; c.fillText(o.sub, PDF_M + 92, 136);
    y = 176;
  };
  page();
  if (o.sums && o.sums.length) {
    const w = inner / o.sums.length;
    o.sums.forEach((s, i) => { const x = PDF_M + i * w; c.fillStyle = '#F6EFE6'; c.fillRect(x, y, w - (i < o.sums.length - 1 ? 12 : 0), 84); c.fillStyle = '#6B5A52'; c.font = '600 18px ' + F; c.textAlign = 'left'; c.fillText(s[0], x + 16, y + 32); c.fillStyle = '#2B1A15'; c.font = '800 26px ' + F; c.fillText(String(s[1]), x + 16, y + 66); });
    y += 112;
  }
  head();
  const room = h => { if (y + h > PDF_H - 90) { page(); head(); } };
  o.rows.forEach((r, i) => {
    if (r.group) { room(96); c.fillStyle = '#F6EFE6'; c.fillRect(PDF_M, y, inner, 42); c.fillStyle = '#2B1A15'; c.font = '800 20px ' + F; c.textAlign = 'left'; c.fillText(fit(r.group, inner - 20), PDF_M + 10, y + 28); y += 42; return; }
    room(44); const v = r.total || r; if (r.total) { c.fillStyle = '#F6EFE6'; c.fillRect(PDF_M, y, inner, 44); }
    c.fillStyle = '#2B1A15'; c.font = (r.total ? '800' : '600') + ' 20px ' + F; y += 29; v.forEach((s, k) => cell(s, k)); y += 15;
    c.fillStyle = '#E6DACB'; c.fillRect(PDF_M, y - 1, inner, 1);
  });
  if (!o.rows.length) { c.fillStyle = '#6B5A52'; c.font = '600 22px ' + F; c.textAlign = 'left'; c.fillText('Nothing recorded for this period.', PDF_M + 10, y + 44); }
  const n = nowIST(); pages.forEach((p, i) => { c = p.getContext('2d'); c.fillStyle = '#8A7A70'; c.font = '600 17px ' + F; c.textAlign = 'left'; c.fillText('Look Revived · made ' + longDay(n.date) + ', ' + fmtTime(n.min), PDF_M, PDF_H - 44); c.textAlign = 'right'; c.fillText('Page ' + (i + 1) + ' of ' + pages.length, PDF_W - PDF_M, PDF_H - 44); });
  return pages;
}
async function pdfTable(o) {
  try { await Promise.all([document.fonts.load('600 20px Manrope'), document.fonts.load('800 20px Manrope'), document.fonts.load('600 40px Fraunces')]); } catch (e) { /* fallback fonts are fine */ }
  const enc = new TextEncoder(), parts = [], at = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = (n, f) => { at[n] = len; put(n + ' 0 obj\n'); f(); put('\nendobj\n'); };
  const imgs = pdfPages(o).map(cv => Uint8Array.from(atob(cv.toDataURL('image/jpeg', .9).split(',')[1]), ch => ch.charCodeAt(0)));
  put('%PDF-1.4\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put('<< /Type /Pages /Count ' + imgs.length + ' /Kids [' + imgs.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] >>'));
  imgs.forEach((im, i) => {
    const p = 3 + i * 3, s = 'q 595 0 0 842 0 0 cm /I Do Q';
    obj(p, () => put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>'));
    obj(p + 1, () => put('<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream'));
    obj(p + 2, () => { put('<< /Type /XObject /Subtype /Image /Width ' + PDF_W + ' /Height ' + PDF_H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.length + ' >>\nstream\n'); put(im); put('\nendstream'); });
  });
  const x = len, n = 3 + imgs.length * 3;
  put('xref\n0 ' + n + '\n0000000000 65535 f \n' + Array.from({ length: n - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + n + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'application/pdf' })); a.download = o.file; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 30000);
}
