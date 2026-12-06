/* =====================================================================
   DEFAULTS · the starting menu + settings. Everything here is editable by
   the owner in Settings; the live database only stores what they change.
   ===================================================================== */
const CATS = { hair: 'Hair', skin: 'Skin & Facials', nails: 'Hands & Feet', wax: 'Waxing & Threading', makeup: 'Makeup & Bridal', spa: 'Massage & Spa' };
const DEFAULTS = {
  salon: { name: 'Look Revived', open: 600, close: 1200, step: 30, pin: '1234', target: 400000, review: '', disp: 60 },
  staff: [
    { id: 'riya', name: 'Riya', target: 100000 },
    { id: 'imran', name: 'Imran', target: 100000 },
    { id: 'karan', name: 'Karan', target: 100000 },
    { id: 'neha', name: 'Neha', target: 100000 }
  ],
  // g: w = women, m = men, u = both
  services: [
  {"id":"w_cut","name":"Haircut & Blow-dry","cat":"hair","g":"w","mins":45,"price":799,"on":true},
  {"id":"w_trim","name":"Trim & Style","cat":"hair","g":"w","mins":30,"price":549,"on":true},
  {"id":"w_blow","name":"Blow-dry & Styling","cat":"hair","g":"w","mins":30,"price":499,"on":true},
  {"id":"w_spa","name":"Nourishing Hair Spa","cat":"hair","g":"w","mins":60,"price":1299,"on":true},
  {"id":"w_colour","name":"Global Hair Colour","cat":"hair","g":"w","mins":120,"price":2999,"on":true},
  {"id":"u_scalp","name":"Anti-dandruff Scalp Treatment","cat":"hair","g":"u","mins":40,"price":899,"on":true},
  {"id":"m_cut","name":"Men's Haircut","cat":"hair","g":"m","mins":30,"price":399,"on":true},
  {"id":"m_beard","name":"Beard Trim & Shape","cat":"hair","g":"m","mins":20,"price":249,"on":true},
  {"id":"m_combo","name":"Haircut + Beard Combo","cat":"hair","g":"m","mins":45,"price":599,"on":true},
  {"id":"m_shave","name":"Hot-Towel Shave","cat":"hair","g":"m","mins":25,"price":349,"on":true},
  {"id":"m_colour","name":"Men's Hair Colour","cat":"hair","g":"m","mins":60,"price":1199,"on":true},
  {"id":"u_cleanup","name":"Classic Clean-up","cat":"skin","g":"u","mins":45,"price":899,"on":true},
  {"id":"w_gold","name":"Gold Radiance Facial","cat":"skin","g":"w","mins":60,"price":1499,"on":true},
  {"id":"w_hydra","name":"HydraGlow Facial (Premium)","cat":"skin","g":"w","mins":75,"price":2799,"on":true},
  {"id":"u_detan","name":"De-tan Treatment","cat":"skin","g":"u","mins":40,"price":799,"on":true},
  {"id":"w_bleach","name":"Face Bleach","cat":"skin","g":"w","mins":25,"price":399,"on":true},
  {"id":"m_facial","name":"Men's Express Facial","cat":"skin","g":"m","mins":40,"price":899,"on":true},
  {"id":"u_mani","name":"Classic Manicure","cat":"nails","g":"u","mins":40,"price":599,"on":true},
  {"id":"u_mani_spa","name":"Spa Manicure","cat":"nails","g":"u","mins":50,"price":899,"on":true},
  {"id":"u_pedi","name":"Classic Pedicure","cat":"nails","g":"u","mins":50,"price":799,"on":true},
  {"id":"u_pedi_spa","name":"Spa Pedicure (Premium)","cat":"nails","g":"u","mins":60,"price":1199,"on":true},
  {"id":"w_manipedi","name":"Manicure + Pedicure Combo","cat":"nails","g":"w","mins":90,"price":1399,"on":true},
  {"id":"w_gel","name":"Gel Polish","cat":"nails","g":"w","mins":30,"price":499,"on":true},
  {"id":"w_nailart","name":"Nail Art (per hand)","cat":"nails","g":"w","mins":45,"price":899,"on":true},
  {"id":"w_brow","name":"Eyebrow Threading","cat":"wax","g":"w","mins":10,"price":80,"on":true},
  {"id":"w_lip","name":"Upper Lip Threading","cat":"wax","g":"w","mins":10,"price":40,"on":true},
  {"id":"w_face","name":"Full Face Threading","cat":"wax","g":"w","mins":25,"price":249,"on":true},
  {"id":"w_arms","name":"Full Arms Waxing","cat":"wax","g":"w","mins":30,"price":499,"on":true},
  {"id":"w_legs","name":"Full Legs Waxing","cat":"wax","g":"w","mins":40,"price":699,"on":true},
  {"id":"w_ua","name":"Underarms Waxing","cat":"wax","g":"w","mins":10,"price":149,"on":true},
  {"id":"w_body","name":"Full Body Waxing","cat":"wax","g":"w","mins":90,"price":2499,"on":true},
  {"id":"m_back","name":"Back / Chest Waxing","cat":"wax","g":"m","mins":40,"price":899,"on":true},
  {"id":"w_party","name":"Party Makeup","cat":"makeup","g":"w","mins":60,"price":2499,"on":true},
  {"id":"w_bridal","name":"Bridal Makeup (HD / Airbrush)","cat":"makeup","g":"w","mins":150,"price":14999,"on":true},
  {"id":"w_saree","name":"Saree Draping","cat":"makeup","g":"w","mins":20,"price":499,"on":true},
  {"id":"w_updo","name":"Hair Styling — Curls & Updo","cat":"makeup","g":"w","mins":40,"price":999,"on":true},
  {"id":"u_oilhead","name":"Hot-Oil Head Massage","cat":"spa","g":"u","mins":20,"price":299,"on":true},
  {"id":"u_hns","name":"Head, Neck & Shoulder Massage","cat":"spa","g":"u","mins":30,"price":599,"on":true},
  {"id":"u_foot","name":"Foot Reflexology","cat":"spa","g":"u","mins":30,"price":599,"on":true},
  {"id":"u_body","name":"Full Body Relaxation Massage","cat":"spa","g":"u","mins":60,"price":1799,"on":true}
  ]
};

/* ---------- rewards: coins, bundles and the Look Revived Pass (all owner-editable in Settings) ---------- */
DEFAULTS.rewards = { earnPer100: 5, coinValue: 1, maxPct: 50, minRedeem: 10 };      // ₹100 spent = 5 coins; 1 coin = ₹1 off; coins can cover up to 50% of a bill
DEFAULTS.pass = { on: true, name: 'Look Revived Pass', price: 999, days: 90, pct: 10 };   // 10% off every service for 90 days
DEFAULTS.bundles = [
  { id: 'b_glow', name: 'Glow Up', items: ['w_cut', 'w_gold'], price: 1999, on: true },
  { id: 'b_hands', name: 'Hands & Feet Spa', items: ['u_mani_spa', 'u_pedi_spa'], price: 1799, on: true },
  { id: 'b_men', name: 'Men’s Grooming', items: ['m_combo', 'm_facial'], price: 1299, on: true }
];

/* Google Sheet sync (optional): the owner pastes an Apps Script web-app URL in Settings; every booking is mirrored to the sheet. */
DEFAULTS.sheet = { on: false, url: '' };
