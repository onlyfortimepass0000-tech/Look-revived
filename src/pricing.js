/* =====================================================================
   PRICING · one function shared by the app (live preview) and the server
   (the authoritative price). Order: bundle saving → pass % → coins.
   ===================================================================== */
function quote(cfg, ids, o) {
  o = o || {};
  const byId = {}; cfg.services.forEach(s => { byId[s.id] = s; });
  const list = ids.map(id => byId[id]).filter(Boolean);
  const subtotal = list.reduce((a, s) => a + s.price, 0), mins = list.reduce((a, s) => a + s.mins, 0);
  const rest = new Set(list.map(s => s.id)); let bundleDisc = 0, bundlePrice = 0; const applied = [];
  (cfg.bundles || []).filter(b => b.on && b.items.length > 1 && b.items.every(i => byId[i])).map(b => ({ b, save: b.items.reduce((a, i) => a + byId[i].price, 0) - b.price }))
    .filter(x => x.save > 0).sort((a, b) => b.save - a.save).forEach(x => {
      if (x.b.items.every(i => rest.has(i))) { x.b.items.forEach(i => rest.delete(i)); bundleDisc += x.save; bundlePrice += x.b.price; applied.push(x.b.id); }
    });
  const afterB = subtotal - bundleDisc, pass = cfg.pass || {}, r = cfg.rewards || {}, cv = r.coinValue || 1;
  const passDisc = o.passActive && pass.on ? Math.round(afterB * (pass.pct || 0) / 100) : 0;
  const afterP = afterB - passDisc;
  const bundleNet = passDisc ? Math.round(bundlePrice * (100 - (pass.pct || 0)) / 100) : bundlePrice;   // bundles already carry their saving: no coins on them
  const maxCoins = Math.max(0, Math.min(Math.floor(o.balance || 0), Math.floor((afterP - bundleNet) * (r.maxPct || 0) / 100 / cv)));
  let coins = Math.min(Math.max(0, Math.floor(o.coins || 0)), maxCoins); if (coins < (r.minRedeem || 0)) coins = 0;
  const passBuy = o.buyPass && pass.on && !o.passActive ? 1 : 0, passPrice = passBuy ? pass.price : 0;
  const total = afterP - coins * cv + passPrice;
  return { list, est: list.some(s => s.from), mins, subtotal, bundleDisc, applied, passDisc, maxCoins, coins, coinDisc: coins * cv, passBuy, passPrice, total, earn: Math.floor(Math.max(0, total - passPrice - bundleNet) / 100) * (r.earnPer100 || 0), bundleNet };
}

/* the part of a booking that was sold as bundles (no coins, no friend discount on it) */
function bundlePart(cfg, items, disc) {
  if (!(disc > 0)) return 0;
  const rest = new Map((items || []).map(i => [i.id, i.price])); let sum = 0;
  (cfg.bundles || []).filter(b => b.items.length > 1 && b.items.every(i => rest.has(i))).map(b => ({ b, save: b.items.reduce((a, i) => a + rest.get(i), 0) - b.price })).filter(x => x.save > 0).sort((a, b) => b.save - a.save)
    .forEach(x => { if (x.b.items.every(i => rest.has(i))) { x.b.items.forEach(i => rest.delete(i)); sum += x.b.price; } });
  return sum || Math.max(0, (items || []).reduce((a, i) => a + (i.price || 0), 0) - disc);
}

/* ---------- disposables: supplies used per service (gloves, wax strips, towels…). Owner-editable. ---------- */
/* Flat rupees per service (not a % of price). The owner sets the salon-wide amount (salon.disp) and can override any service. */
const DISP_FALLBACK = 60;
function dispBase(cfg) { const d = cfg && cfg.salon ? cfg.salon.disp : null; return d != null && d !== '' && Number.isFinite(+d) ? Math.max(0, Math.round(+d)) : DISP_FALLBACK; }
function dispOf(s, base) { return s && s.disp != null && s.disp !== '' && Number.isFinite(+s.disp) ? Math.max(0, Math.round(+s.disp)) : (base != null ? base : DISP_FALLBACK); }
function bookingDisp(cfg, items) { const by = {}, base = dispBase(cfg); (cfg.services || []).forEach(s => { by[s.id] = s; }); return (items || []).reduce((a, i) => a + dispOf(by[i.id], base), 0); }

/* ---------- categories: the owner's list drives CATS (id → name); colour family and icon come from the category ---------- */
function catList(cfg) { return Array.isArray(cfg && cfg.cats) && cfg.cats.length ? cfg.cats : DEFAULTS.cats; }
function applyCats(cfg) { Object.keys(CATS).forEach(k => { delete CATS[k]; }); catList(cfg).forEach(c => { CATS[c.id] = c.name; }); }
function catInfo(cfg, id) { return catList(cfg).find(c => c.id === id) || { id, name: id, k: 'hair', ic: 'sparkle' }; }
