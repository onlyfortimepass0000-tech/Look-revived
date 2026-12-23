/* =====================================================================
   DEFAULTS · the starting menu + settings. Everything here is editable by
   the owner in Settings; the live database only stores what they change.
   ===================================================================== */
const CATS = {};   // id → name; kept in sync with the owner's categories by applyCats()
const DEFAULTS = {
  salon: { name: 'Look Revived', open: 630, close: 1230, step: 30, pin: '1234', teamPin: '1234', target: 400000, review: '', disp: 60, theme: 'auto' },
  staff: [
    { id: 'riya', name: 'Riya', target: 100000, commission: 0 },
    { id: 'imran', name: 'Imran', target: 100000, commission: 0 },
    { id: 'karan', name: 'Karan', target: 100000, commission: 0 },
    { id: 'neha', name: 'Neha', target: 100000, commission: 0 }
  ],
  // g: w = women, m = men, u = both
  services: [
  {"id":"sv001","name":"Hair Cut (Men)","cat":"cuts","g":"m","mins":30,"price":340,"on":true},
  {"id":"sv002","name":"Hair Cut (Boy)","cat":"cuts","g":"m","mins":25,"price":250,"on":true},
  {"id":"sv003","name":"Beard Trim / Shave – Normal","cat":"cuts","g":"m","mins":20,"price":230,"on":true},
  {"id":"sv004","name":"Beard Trim / Shave – Faded","cat":"cuts","g":"m","mins":25,"price":250,"on":true},
  {"id":"sv005","name":"Beard Colour","cat":"cuts","g":"m","mins":30,"price":300,"on":true},
  {"id":"sv006","name":"Moustache Trim / Side Locks","cat":"cuts","g":"m","mins":10,"price":50,"on":true},
  {"id":"sv007","name":"Hair Trim (Men) – handwritten note","cat":"cuts","g":"m","mins":20,"price":250,"on":false},
  {"id":"sv008","name":"Hair Cut (Women)","cat":"cuts","g":"w","mins":45,"price":750,"on":true},
  {"id":"sv009","name":"Hair Trim (Straight Line)","cat":"cuts","g":"w","mins":30,"price":650,"on":true},
  {"id":"sv010","name":"Pixie Hair Cut","cat":"cuts","g":"w","mins":30,"price":500,"on":true},
  {"id":"sv011","name":"Baby Cut (Boy Cut)","cat":"cuts","g":"w","mins":30,"price":400,"on":true},
  {"id":"sv012","name":"Baby Cut (Blunt / Advanced Cut)","cat":"cuts","g":"w","mins":40,"price":550,"on":true},
  {"id":"sv013","name":"Head Massage (Men)","cat":"wash","g":"m","mins":20,"price":350,"on":true},
  {"id":"sv014","name":"Head Massage (Women)","cat":"wash","g":"w","mins":20,"price":500,"on":true},
  {"id":"sv015","name":"Hair Wash (Men)","cat":"wash","g":"m","mins":15,"price":150,"on":true},
  {"id":"sv016","name":"Hair Wash (Women)","cat":"wash","g":"w","mins":20,"price":400,"on":true},
  {"id":"sv017","name":"Hair Wash for Global","cat":"wash","g":"w","mins":15,"price":200,"on":true},
  {"id":"sv018","name":"Hair Wash for Touchup","cat":"wash","g":"w","mins":15,"price":200,"on":true},
  {"id":"sv019","name":"Blow Dry (Regular)","cat":"wash","g":"w","mins":30,"price":450,"on":true},
  {"id":"sv020","name":"Blow Dry (Curls / Iron)","cat":"wash","g":"w","mins":40,"price":600,"on":true},
  {"id":"sv021","name":"Blow Dry (Iron Touch)","cat":"wash","g":"w","mins":30,"price":500,"on":true},
  {"id":"sv022","name":"Blow Dry (Tongs)","cat":"wash","g":"w","mins":40,"price":600,"from":true,"on":true},
  {"id":"sv023","name":"Hair Wash Before Spa (Men)","cat":"spa","g":"m","mins":15,"price":150,"on":true},
  {"id":"sv024","name":"Hair Wash Before Spa (Women)","cat":"spa","g":"w","mins":15,"price":200,"on":true},
  {"id":"sv025","name":"Hair Spa – Upto Shoulder – Loreal","cat":"spa","g":"w","mins":60,"price":1500,"on":true},
  {"id":"sv026","name":"Hair Spa – Below Shoulder – Loreal","cat":"spa","g":"w","mins":75,"price":1700,"on":true},
  {"id":"sv027","name":"Hair Spa – Loreal","cat":"spa","g":"m","mins":45,"price":900,"on":true},
  {"id":"sv028","name":"Hair Spa – Upto Shoulder – Schwarzkopf","cat":"spa","g":"w","mins":60,"price":1600,"on":true},
  {"id":"sv029","name":"Hair Spa – Below Shoulder – Schwarzkopf","cat":"spa","g":"w","mins":75,"price":1800,"on":true},
  {"id":"sv030","name":"Hair Spa – Schwarzkopf","cat":"spa","g":"m","mins":45,"price":1000,"on":true},
  {"id":"sv031","name":"Deep Condition – Loreal (Men)","cat":"spa","g":"m","mins":30,"price":500,"on":true},
  {"id":"sv032","name":"Deep Condition – Loreal (Women)","cat":"spa","g":"w","mins":30,"price":600,"on":true},
  {"id":"sv033","name":"Hair Colour – Majirel (with ammonia)","cat":"colour","g":"m","mins":45,"price":850,"on":true},
  {"id":"sv034","name":"Root Touchup – Majirel (with ammonia)","cat":"colour","g":"w","mins":60,"price":1250,"on":true},
  {"id":"sv035","name":"Global Colour – Majirel (with ammonia)","cat":"colour","g":"w","mins":120,"price":3000,"from":true,"on":true},
  {"id":"sv036","name":"Hair Colour – Inoa & Diarichesse (no ammonia)","cat":"colour","g":"m","mins":45,"price":1000,"on":true},
  {"id":"sv037","name":"Root Touchup – Inoa & Diarichesse (no ammonia)","cat":"colour","g":"w","mins":60,"price":1400,"on":true},
  {"id":"sv038","name":"Global Colour – Inoa & Diarichesse (no ammonia)","cat":"colour","g":"w","mins":120,"price":3500,"from":true,"on":true},
  {"id":"sv039","name":"Hair Colour – Schwarzkopf (with ammonia)","cat":"colour","g":"m","mins":45,"price":950,"on":true},
  {"id":"sv040","name":"Root Touchup – Schwarzkopf (with ammonia)","cat":"colour","g":"w","mins":60,"price":1350,"on":true},
  {"id":"sv041","name":"Global Colour – Schwarzkopf (with ammonia)","cat":"colour","g":"w","mins":120,"price":3000,"from":true,"on":true},
  {"id":"sv042","name":"Hair Colour – Schwarzkopf (no ammonia)","cat":"colour","g":"m","mins":45,"price":1100,"on":true},
  {"id":"sv043","name":"Root Touchup – Schwarzkopf (no ammonia)","cat":"colour","g":"w","mins":60,"price":1500,"on":true},
  {"id":"sv044","name":"Global Colour – Schwarzkopf (no ammonia)","cat":"colour","g":"w","mins":120,"price":3500,"from":true,"on":true},
  {"id":"sv045","name":"Global with deposits – handwritten note","cat":"colour","g":"u","mins":120,"price":2000,"on":false},
  {"id":"sv046","name":"Smoothening","cat":"treat","g":"w","mins":180,"price":4500,"from":true,"on":true},
  {"id":"sv047","name":"Cysteine, Keratin, Botox","cat":"treat","g":"w","mins":180,"price":5000,"from":true,"on":true},
  {"id":"sv048","name":"Highlights – Global","cat":"treat","g":"w","mins":150,"price":2500,"from":true,"on":true},
  {"id":"sv049","name":"Highlights – Crown","cat":"treat","g":"w","mins":90,"price":1800,"from":true,"on":true},
  {"id":"sv050","name":"Highlights","cat":"treat","g":"m","mins":45,"price":600,"on":true},
  {"id":"sv051","name":"Per Streak (Red)","cat":"treat","g":"w","mins":20,"price":400,"on":true},
  {"id":"sv052","name":"Per Streak (Red) Prelighting","cat":"treat","g":"w","mins":30,"price":600,"on":true},
  {"id":"sv053","name":"Hair Colour – Ombre","cat":"treat","g":"w","mins":120,"price":1800,"from":true,"on":true},
  {"id":"sv054","name":"Eyebrow Threading","cat":"thread","g":"u","mins":10,"price":60,"on":true},
  {"id":"sv055","name":"Between Eyebrows Threading","cat":"thread","g":"u","mins":5,"price":15,"on":true},
  {"id":"sv056","name":"Upper Lips Threading","cat":"thread","g":"u","mins":5,"price":40,"on":true},
  {"id":"sv057","name":"Lower Lips Threading","cat":"thread","g":"u","mins":5,"price":40,"on":true},
  {"id":"sv058","name":"Forehead Threading","cat":"thread","g":"u","mins":5,"price":40,"on":true},
  {"id":"sv059","name":"Chin Threading","cat":"thread","g":"u","mins":5,"price":40,"on":true},
  {"id":"sv060","name":"Side Locks Threading","cat":"thread","g":"u","mins":10,"price":70,"on":true},
  {"id":"sv061","name":"Full Face Threading","cat":"thread","g":"u","mins":25,"price":250,"on":true},
  {"id":"sv062","name":"Neck Threading","cat":"thread","g":"u","mins":10,"price":60,"on":true},
  {"id":"sv063","name":"Forehead Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv064","name":"Forehead Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":120,"on":true},
  {"id":"sv065","name":"Nose Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv066","name":"Nose Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":120,"on":true},
  {"id":"sv067","name":"Upper Lips Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv068","name":"Upper Lips Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":120,"on":true},
  {"id":"sv069","name":"Lower Lips Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv070","name":"Lower Lips Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":120,"on":true},
  {"id":"sv071","name":"Chin Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv072","name":"Chin Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":120,"on":true},
  {"id":"sv073","name":"Side Locks Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":180,"on":true},
  {"id":"sv074","name":"Side Locks Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv075","name":"Neck Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv076","name":"Neck Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":130,"on":true},
  {"id":"sv077","name":"Face Wax (Brazilian)","cat":"wax","g":"u","mins":20,"price":450,"on":true},
  {"id":"sv078","name":"Face Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":20,"price":400,"on":true},
  {"id":"sv079","name":"Full Arms Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":25,"price":400,"on":true},
  {"id":"sv080","name":"Under Arms Wax (Brazilian)","cat":"wax","g":"u","mins":10,"price":180,"on":true},
  {"id":"sv081","name":"Under Arms Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv082","name":"3/4th Arms Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":20,"price":400,"on":true},
  {"id":"sv083","name":"Full Legs Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":40,"price":650,"on":true},
  {"id":"sv084","name":"Half Legs Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":25,"price":450,"on":true},
  {"id":"sv085","name":"3/4th Legs Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":30,"price":500,"on":true},
  {"id":"sv086","name":"Half Back Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":25,"price":400,"on":true},
  {"id":"sv087","name":"Full Back Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":35,"price":700,"on":true},
  {"id":"sv088","name":"Stomach Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":25,"price":600,"on":true},
  {"id":"sv089","name":"Feet Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":15,"price":350,"on":true},
  {"id":"sv090","name":"Hips Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":25,"price":550,"on":true},
  {"id":"sv091","name":"Butt Wax (Brazilian)","cat":"wax","g":"u","mins":20,"price":550,"on":true},
  {"id":"sv092","name":"Bikini Wax (Brazilian)","cat":"wax","g":"u","mins":30,"price":1200,"on":true},
  {"id":"sv093","name":"Bikini Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":30,"price":1500,"on":true},
  {"id":"sv094","name":"Full Body Wax (Chocolate / Green Apple / Aloe Vera)","cat":"wax","g":"u","mins":90,"price":2500,"on":true},
  {"id":"sv095","name":"Oxy Bleach – Face, Neck & Back","cat":"bleach","g":"u","mins":40,"price":500,"on":true},
  {"id":"sv096","name":"Oxy Bleach – Under Arms","cat":"bleach","g":"u","mins":10,"price":200,"on":true},
  {"id":"sv097","name":"Oxy Bleach – Half Arms","cat":"bleach","g":"u","mins":20,"price":350,"on":true},
  {"id":"sv098","name":"Oxy Bleach – Full Arms","cat":"bleach","g":"u","mins":30,"price":550,"on":true},
  {"id":"sv099","name":"Oxy Bleach – 3/4th Legs","cat":"bleach","g":"u","mins":35,"price":510,"on":true},
  {"id":"sv100","name":"Oxy Bleach – Half Legs","cat":"bleach","g":"u","mins":25,"price":400,"on":true},
  {"id":"sv101","name":"Oxy Bleach – Full Legs","cat":"bleach","g":"u","mins":40,"price":650,"on":true},
  {"id":"sv102","name":"Oxy Bleach – Feet / Palms","cat":"bleach","g":"u","mins":15,"price":250,"on":true},
  {"id":"sv103","name":"Oxy Bleach – Half Back","cat":"bleach","g":"u","mins":25,"price":330,"on":true},
  {"id":"sv104","name":"Oxy Bleach – Full Back","cat":"bleach","g":"u","mins":30,"price":450,"on":true},
  {"id":"sv105","name":"Oxy Bleach – Full Body","cat":"bleach","g":"u","mins":90,"price":2300,"on":true},
  {"id":"sv106","name":"D-Tan – Face, Neck & Back","cat":"bleach","g":"u","mins":40,"price":450,"on":true},
  {"id":"sv107","name":"D-Tan – Full Hand","cat":"bleach","g":"u","mins":30,"price":470,"on":true},
  {"id":"sv108","name":"D-Tan – Half Leg","cat":"bleach","g":"u","mins":25,"price":350,"on":true},
  {"id":"sv109","name":"D-Tan – Underarms","cat":"bleach","g":"u","mins":10,"price":150,"on":true},
  {"id":"sv110","name":"D-Tan – Feet","cat":"bleach","g":"u","mins":15,"price":200,"on":true},
  {"id":"sv111","name":"D-Tan – Half Back","cat":"bleach","g":"u","mins":25,"price":300,"on":true},
  {"id":"sv112","name":"D-Tan – Full Back","cat":"bleach","g":"u","mins":30,"price":400,"on":true},
  {"id":"sv113","name":"Polishing – Back","cat":"bleach","g":"u","mins":30,"price":700,"on":true},
  {"id":"sv114","name":"Polishing – Hand","cat":"bleach","g":"u","mins":25,"price":600,"on":true},
  {"id":"sv115","name":"Polishing – Leg","cat":"bleach","g":"u","mins":35,"price":800,"on":true},
  {"id":"sv116","name":"Polishing – Body","cat":"bleach","g":"u","mins":90,"price":4000,"on":true},
  {"id":"sv117","name":"Cleanup – O3+","cat":"facial","g":"u","mins":45,"price":1500,"on":true},
  {"id":"sv118","name":"Cleanup – Raaga","cat":"facial","g":"u","mins":45,"price":1300,"on":true},
  {"id":"sv119","name":"Facial – Vitamin C","cat":"facial","g":"u","mins":60,"price":1750,"on":true},
  {"id":"sv120","name":"Facial – Ozone Gold","cat":"facial","g":"u","mins":60,"price":1750,"on":true},
  {"id":"sv121","name":"Facial – Raaga","cat":"facial","g":"u","mins":70,"price":2200,"on":true},
  {"id":"sv122","name":"Facial – O3+","cat":"facial","g":"u","mins":70,"price":2200,"on":true},
  {"id":"sv123","name":"Facial – O3+ Age Lock","cat":"facial","g":"u","mins":75,"price":3000,"on":true},
  {"id":"sv124","name":"Regular Manicure","cat":"nails","g":"u","mins":30,"price":500,"on":true},
  {"id":"sv125","name":"Regular Pedicure","cat":"nails","g":"u","mins":40,"price":600,"on":true},
  {"id":"sv126","name":"Spa Manicure","cat":"nails","g":"u","mins":45,"price":750,"on":true},
  {"id":"sv127","name":"Spa Pedicure","cat":"nails","g":"u","mins":55,"price":850,"on":true},
  {"id":"sv128","name":"French Nail Paint","cat":"nails","g":"u","mins":20,"price":150,"on":true},
  {"id":"sv129","name":"Nail Filing, Buffing & Paint","cat":"nails","g":"u","mins":20,"price":150,"on":true},
  {"id":"sv130","name":"Gel Nail Paint","cat":"nails","g":"u","mins":20,"price":100,"on":true},
  {"id":"sv131","name":"Face Massage","cat":"massage","g":"u","mins":20,"price":450,"on":true},
  {"id":"sv132","name":"Back Massage","cat":"massage","g":"u","mins":20,"price":450,"on":true},
  {"id":"sv133","name":"Foot Massage","cat":"massage","g":"u","mins":20,"price":450,"on":true},
  {"id":"sv134","name":"Head Massage","cat":"massage","g":"u","mins":20,"price":500,"on":true},
  {"id":"sv135","name":"Body Massage","cat":"massage","g":"u","mins":60,"price":1400,"on":true},
  {"id":"sv136","name":"Light Makeup","cat":"makeup","g":"u","mins":45,"price":750,"on":true},
  {"id":"sv137","name":"Bun","cat":"makeup","g":"u","mins":30,"price":350,"on":true},
  {"id":"sv138","name":"Sari Drape","cat":"makeup","g":"u","mins":30,"price":350,"on":true}
  ]
};

/* ---------- categories (owner-editable): id, name, k = colour family, ic = icon ---------- */
DEFAULTS.cats = [{"id":"cuts","name":"Hair Cuts & Shave","k":"hair","ic":"scissors"},
  {"id":"wash","name":"Hair Wash & Styling","k":"hair","ic":"drop"},
  {"id":"spa","name":"Hair Spa & Conditioning","k":"spa","ic":"drop"},
  {"id":"colour","name":"Hair Colour","k":"makeup","ic":"brush"},
  {"id":"treat","name":"Treatments & Highlights","k":"makeup","ic":"sparkle"},
  {"id":"thread","name":"Threading","k":"wax","ic":"leaf"},
  {"id":"wax","name":"Waxing","k":"wax","ic":"leaf"},
  {"id":"bleach","name":"Bleach, D-Tan & Polishing","k":"skin","ic":"sparkle"},
  {"id":"facial","name":"Cleanups & Facials","k":"skin","ic":"sparkle"},
  {"id":"nails","name":"Manicure & Pedicure","k":"nails","ic":"gem"},
  {"id":"massage","name":"Massages","k":"spa","ic":"drop"},
  {"id":"makeup","name":"Makeup & Sari Drape","k":"makeup","ic":"brush"}];

/* ---------- rewards: coins, bundles and the Look Revived Pass (all owner-editable in Settings) ---------- */
DEFAULTS.rewards = { earnPer100: 5, coinValue: 1, maxPct: 50, minRedeem: 10 };      // ₹100 spent = 5 coins; 1 coin = ₹1 off; coins can cover up to 50% of a bill
DEFAULTS.pass = { on: true, name: 'Look Revived Pass', price: 999, days: 90, pct: 10 };   // 10% off every service for 90 days
DEFAULTS.bundles = [
  {"id":"b_glow","name":"Cut + Blow-dry","items":["sv008","sv019"],"price":1099,"on":true},
  {"id":"b_men","name":"Men’s Grooming","items":["sv001","sv003"],"price":520,"on":true},
  {"id":"b_hands","name":"Hands & Feet Spa","items":["sv126","sv127"],"price":1450,"on":true}
];

/* Google Sheet sync (optional): the owner pastes an Apps Script web-app URL in Settings; every booking is mirrored to the sheet. */
DEFAULTS.sheet = { on: false, url: '', tab: '', cols: [], map: [], datefmt: 'iso', timefmt: '12', ledger: false };
/* Daily-ledger sheets write the service as the short names the salon already uses (HC, TH, TUP…). Best guess from the service name; the sheet owner can correct any of them by hand. */
const LEDGER_ABBR = [[/hair\s*cut|baby cut|pixie|hair trim/i, 'HC'], [/beard colou?r/i, 'B COL'], [/beard|shave/i, 'B TRIM'], [/moustache|side locks$/i, 'M TRIM'], [/head massage/i, 'HM'], [/wash/i, 'HW'], [/blow dry/i, 'BD'], [/deep condition/i, 'DEEP COND'], [/hair spa|spa/i, 'H SPA'], [/global/i, 'GLOBAL'], [/touch\s*up/i, 'TUP'], [/colou?r/i, 'COL'], [/smoothening/i, 'SMOOTH'], [/cysteine|keratin|botox/i, 'KERATIN'], [/highlight/i, 'HLIGHTS'], [/streak/i, 'STREAK'], [/ombre/i, 'OMBRE'], [/thread/i, 'TH'], [/wax/i, 'WAX'], [/d-tan/i, 'DTAN'], [/bleach/i, 'BLEACH'], [/polish/i, 'POLISH'], [/clean\s*up/i, 'CLEANUP'], [/facial/i, 'FACIAL'], [/pedicure/i, 'PD'], [/manicure/i, 'MANI'], [/nail/i, 'NAIL'], [/massage/i, 'MASSAGE'], [/makeup/i, 'MAKEUP'], [/bun/i, 'BUN'], [/sari|saree/i, 'DRAPE']];
function ledgerSvc(items) {
  const out = [];
  (items || []).forEach(i => { const n = String((i && i.name) || ''), m = LEDGER_ABBR.find(r => r[0].test(n)), a = m ? m[1] : n.replace(/\(.*?\)|–.*$/g, '').trim().toUpperCase().slice(0, 14); if (a && !out.includes(a)) out.push(a); });
  return out.join(' & ');
}
/* Mapping: the owner's own sheet decides the columns. Each column header is matched to one of these fields (auto-guessed, then confirmable). */
const SHEET_FIELDS = [['id', 'Booking ID'], ['date', 'Date'], ['time', 'Time'], ['name', 'Customer name'], ['phone', 'Phone'], ['services', 'Services'], ['stylist', 'Stylist'], ['total', 'Bill total'], ['collected', 'Amount billed (final)'], ['paid', 'Paid now'], ['due', 'Balance due'], ['method', 'Paid by'], ['coins', 'Coins used'], ['earned', 'Coins earned'], ['disp', 'Supplies cost'], ['net', 'Net after supplies'], ['status', 'Status']];
const SHEET_GUESS = [['id', /\b(id|ref|booking no|invoice|bill no|receipt)\b/], ['date', /date|day/], ['time', /time|slot/], ['phone', /phone|mobile|contact|whats|number/], ['name', /name|customer|client/], ['services', /service|treatment|work|item|particular/], ['stylist', /stylist|staff|artist|employee|attended|done by|by$/],
  ['due', /due|balance|pending|owe|remaining/], ['paid', /paid|received|cash|payment received/], ['method', /method|mode|paid by|payment/], ['disp', /dispos|suppl|consum|material/], ['net', /\bnet\b|profit/], ['coins', /coins? (used|redeem)|redeem/], ['earned', /earn|points|reward/], ['collected', /collect|final|billed/], ['total', /total|bill|amount|price|charge|fee/], ['status', /status/]];
function sheetAutoMap(head) {
  const taken = new Set(), map = head.map(() => '');
  SHEET_GUESS.forEach(g => { const i = head.findIndex((h, k) => !map[k] && g[1].test(String(h || '').toLowerCase().trim())); if (i >= 0 && !taken.has(g[0])) { map[i] = g[0]; taken.add(g[0]); } });
  return map;
}
/* Look at an existing date / time cell so new rows are written the same way the owner already writes them. */
function sheetDetect(sample, kind) {
  const v = String(sample || '').trim();
  if (kind === 'time') return /am|pm/i.test(v) ? '12' : /^\d{1,2}:\d{2}/.test(v) ? '24' : '12';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return 'iso'; if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(v)) return 'dmy'; if (/^\d{1,2}-\d{1,2}-\d{4}/.test(v)) return 'dmy-'; if (/^\d{1,2} [A-Za-z]{3}/.test(v)) return 'dMy'; return 'iso';
}

/* Brand mark: the stylist-and-client silhouette from the salon's card, traced to a vector. It takes the text colour, so it is black on light and white on dark. */
const LOGO_D = 'M298 770C294 768 289 763 287 759C280 750 277 749 264 749C253 750 249 751 235 758C223 764 222 764 212 759C204 755 202 750 207 743C212 738 224 733 251 725C277 718 281 716 281 703C281 691 277 687 252 673C207 647 190 636 171 617C153 599 143 586 134 568C127 553 123 549 117 550C109 551 105 557 96 578C78 622 74 626 53 625C39 624 36 622 35 611C34 604 28 598 19 596C8 594 0 589 0 584C-0 582 8 575 14 570C30 560 37 545 46 505C55 460 58 449 71 427C78 414 79 412 82 401C87 376 92 373 143 365C153 364 165 362 170 360C187 354 199 353 230 351C264 348 255 355 308 294C343 254 354 234 354 214C354 202 353 200 340 190C328 180 322 161 319 118C317 85 335 69 375 69C408 69 417 74 422 94C427 114 437 128 465 152C475 162 475 162 486 165C493 167 500 169 503 170C505 170 509 170 510 170C516 171 541 166 565 159C573 157 583 149 585 144C589 137 588 130 580 118C575 111 569 98 567 88C565 83 563 75 561 72C551 51 556 33 574 19C608 -5 639 -7 656 15C665 27 668 39 671 66C672 86 673 94 677 111C679 125 681 146 681 172C681 206 679 215 666 242C639 300 639 302 639 329C639 347 639 348 642 361C649 387 647 405 636 426C628 443 626 451 625 489C623 548 629 623 638 655C640 661 644 674 646 682C658 721 658 752 648 762C640 769 619 773 582 774C546 775 544 772 549 738C552 719 552 704 549 692C540 661 540 657 540 600C540 557 539 540 536 518C531 482 530 466 528 407C526 347 528 328 535 304C554 244 553 235 528 226C515 222 498 214 493 210C491 209 485 202 479 195C453 166 448 162 431 162C418 162 413 167 414 185C414 200 413 199 440 240C457 266 457 266 473 311C488 353 487 348 486 390C486 429 485 438 481 466C477 499 474 504 460 508C452 511 448 513 442 519C435 525 432 526 419 527C403 529 394 528 382 526C364 522 345 523 340 528C337 531 337 546 340 559C344 579 345 621 343 670C340 715 340 716 372 723C409 732 421 742 405 753C394 760 388 760 376 752C368 747 364 746 352 746C339 746 335 748 329 757C317 776 309 779 298 770Z';
const LOGO_VB = '0 0 681 775';
const logoSVG = cls => '<svg class="lg ' + (cls || '') + '" viewBox="' + LOGO_VB + '" role="img" aria-label="Look Revived"><path fill="currentColor" fill-rule="evenodd" d="' + LOGO_D + '"/></svg>';

/* ---------- hair colour shades, from the salon's colour sheet: only the numbers marked * for each range ---------- */
const SHADE_RANGES = [
  { id: "mj", brand: "L'Oréal", name: "Majirel", note: "with ammonia", nos: ["1", "3", "4", "5", "4.15", "4.2", "4.26", "4.35", "4.45", "4.56", "5.15", "5.32", "5.35", "5.5", "5.8", "6.8", "12.3", "900S", "9.11", "ROUGE", "MAGENTA RED"] },
  { id: "in", brand: "L'Oréal", name: "Inoa", note: "no ammonia", nos: ["1", "3", "4", "5", "4.15", "4.2", "4.26", "4.35", "4.45", "4.56", "5.15", "5.32", "5.35", "5.5"] },
  { id: "di", brand: "L'Oréal", name: "Diarichesse", note: "no ammonia", nos: ["1", "3", "4"] },
  { id: "ro", brand: "Schwarzkopf", name: "Igora Royale", note: "with ammonia", nos: ["1-0", "3-0", "4-0", "5-0", "5-00", "6-0", "7-00", "3-68", "4-6", "4-99", "5-4", "5-6", "5-7", "5-99", "6-6", "6-46", "6-68", "7-55", "7-57", "7-65", "8-46", "9-1", "9-98", "0-89", "0-11", "L-44", "L-00"] },
  { id: "ab", brand: "Schwarzkopf", name: "Absolute", note: "", nos: ["4-60", "5-60", "6-60", "7-60", "5-50", "6-50", "6-80", "7-450"] },
  { id: "ze", brand: "Schwarzkopf", name: "Igora Zero", note: "no ammonia", nos: ["1-0", "3-0", "4-0", "5-0", "5-00", "6-0", "4-6", "4-68", "5-5", "6-6", "6-68", "6-88", "7-55"] }
];
const VOLUMES = ["10", "20", "30", "40", "BLOND ME 30", "BLONDOR 9 PLUS (BROWN)"];
const shadeId = (r, no) => 'sh:' + r + ':' + no;
const shadeName = id => { const p = String(id).split(':'), r = SHADE_RANGES.find(x => x.id === p[1]); return r ? r.name + ' ' + p.slice(2).join(':') : ''; };
const colourText = c => !c || (!(c.lines || []).length && !c.vol) ? '' : (c.lines || []).map(l => shadeName(l.id) + (l.qty !== 1 ? ' (' + l.qty + ' tube)' : '')).concat(c.vol ? [/^\d+$/.test(c.vol) ? 'Vol ' + c.vol : c.vol] : []).join(' · ');
