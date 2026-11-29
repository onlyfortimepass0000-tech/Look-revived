'use strict';
/* =====================================================================
   LOOK REVIVED · demo configuration
   Everything a salon owner would tweak lives in this file:
   services, staff, shifts, beverages. Prices are in INR.
   Times are minutes since midnight (600 = 10:00 AM, 1200 = 8:00 PM).
   ===================================================================== */

const VERSION = 3;
const DEFAULT_CLOCK = 14 * 60;           // demo clock starts at 2:00 PM

const SALON = {
  name: 'Look Revived',
  tag: 'Hair · Skin · Nails · Beauty',
  open: 600,                             // 10:00 AM
  close: 1200,                           // 8:00 PM
  step: 30                               // slot grid in minutes
};

/* ---------- service categories ---------- */
const CATS = [
  { id: 'hair',   name: 'Hair',               nameM: 'Hair & Beard',  icon: 'scissors' },
  { id: 'skin',   name: 'Skin & Facials',     nameM: 'Skin & Facials', icon: 'sparkle' },
  { id: 'nails',  name: 'Hands & Feet',       nameM: 'Hands & Feet',  icon: 'nail' },
  { id: 'wax',    name: 'Waxing & Threading', nameM: 'Waxing',        icon: 'leaf' },
  { id: 'makeup', name: 'Makeup & Bridal',    nameM: 'Makeup',        icon: 'brush' },
  { id: 'spa',    name: 'Massage & Spa',      nameM: 'Massage & Spa', icon: 'lotus' }
];

/* ---------- services ----------
   g: 'w' women · 'm' men · 'u' unisex
   skill: which staff skill can perform it
   w: popularity weight used only when generating demo data          */
const SERVICES = [];
function svc(id, name, cat, skill, g, dur, price, o) {
  o = o || {};
  SERVICES.push({ id, name, cat, skill, g, dur, price, w: o.w == null ? 1 : o.w, pop: !!o.pop, desc: o.desc || '' });
}
/* hair */
svc('w_cut',    'Haircut & Blow-dry',            'hair', 'hair', 'w', 45, 799,  { pop: 1, w: 3,   desc: 'Consultation, wash, precision cut and blow-dry' });
svc('w_trim',   'Trim & Style',                  'hair', 'hair', 'w', 30, 549,  { w: 1.5, desc: 'Fringe or split-end trim with a quick style' });
svc('w_blow',   'Blow-dry & Styling',            'hair', 'hair', 'w', 30, 499,  { w: 2,   desc: 'Wash and blow-dry — sleek, bouncy or wavy' });
svc('w_spa',    'Nourishing Hair Spa',           'hair', 'hair', 'w', 60, 1299, { pop: 1, w: 2.5, desc: 'Deep-conditioning mask with scalp massage' });
svc('w_colour', 'Global Hair Colour',            'hair', 'hair', 'w', 120, 2999, { w: 0.8, desc: 'Ammonia-free colour, root to tip' });
svc('w_highl',  'Highlights / Balayage',         'hair', 'hair', 'w', 150, 4499, { w: 0.4, desc: 'Hand-painted lightening with toner and gloss' });
svc('w_keratin','Keratin Smoothening',           'hair', 'hair', 'w', 180, 5999, { w: 0.25, desc: 'Frizz-free, glossy hair for up to 4 months' });
svc('u_scalp',  'Anti-dandruff Scalp Treatment', 'hair', 'hair', 'u', 40, 899,  { w: 0.6, desc: 'Cleansing scrub, serum and steam' });
svc('m_cut',    "Men's Haircut",                 'hair', 'barber', 'm', 30, 399, { pop: 1, w: 4, desc: 'Wash, cut and style' });
svc('m_beard',  'Beard Trim & Shape',            'hair', 'barber', 'm', 20, 249, { w: 3,   desc: 'Line-up, trim and conditioning oil' });
svc('m_combo',  'Haircut + Beard Combo',         'hair', 'barber', 'm', 45, 599, { pop: 1, w: 3.5, desc: 'The most-booked grooming pair' });
svc('m_shave',  'Hot-Towel Shave',               'hair', 'barber', 'm', 25, 349, { w: 1,   desc: 'Classic shave with a steam towel' });
svc('m_colour', "Men's Hair Colour",             'hair', 'barber', 'm', 60, 1199, { w: 0.6, desc: 'Natural-look colour and grey cover' });
/* skin */
svc('u_cleanup','Classic Clean-up',              'skin', 'skin', 'u', 45, 899,  { pop: 1, w: 2.5, desc: 'Cleanse, scrub, steam and mask' });
svc('w_gold',   'Gold Radiance Facial',          'skin', 'skin', 'w', 60, 1499, { w: 2,   desc: 'Brightening facial for a visible glow' });
svc('w_hydra',  'HydraGlow Facial (Premium)',    'skin', 'skin', 'w', 75, 2799, { pop: 1, w: 1, desc: 'Deep hydration with serum infusion' });
svc('u_detan',  'De-tan Treatment',              'skin', 'skin', 'u', 40, 799,  { w: 1.5, desc: 'Lifts tan and evens skin tone' });
svc('w_bleach', 'Face Bleach',                   'skin', 'skin', 'w', 25, 399,  { w: 1,   desc: 'Quick brightening for face and neck' });
svc('m_facial', "Men's Express Facial",          'skin', 'skin', 'm', 40, 899,  { w: 1.5, desc: 'Cleanse, exfoliate and refresh' });
/* hands & feet */
svc('u_mani',     'Classic Manicure',            'nails', 'nails', 'u', 40, 599, { w: 1.8, desc: 'Shape, cuticle care, scrub and polish' });
svc('u_mani_spa', 'Spa Manicure',                'nails', 'nails', 'u', 50, 899, { w: 1,   desc: 'Adds a paraffin soak and hand massage' });
svc('u_pedi',     'Classic Pedicure',            'nails', 'nails', 'u', 50, 799, { w: 1.8, desc: 'Soak, scrub, nail care and polish' });
svc('u_pedi_spa', 'Spa Pedicure (Premium)',      'nails', 'nails', 'u', 60, 1199, { pop: 1, w: 1.3, desc: 'Foot mask, callus care and reflex massage' });
svc('w_manipedi', 'Manicure + Pedicure Combo',   'nails', 'nails', 'w', 90, 1399, { pop: 1, w: 1.8, desc: 'Both, done together — saves ₹199' });
svc('w_gel',      'Gel Polish',                  'nails', 'nails', 'w', 30, 499, { w: 1.2, desc: 'Chip-free shine for 2–3 weeks' });
svc('w_nailart',  'Nail Art (per hand)',         'nails', 'nails', 'w', 45, 899, { w: 0.6, desc: 'Hand-painted designs and accents' });
svc('w_ext',      'Gel Extensions',              'nails', 'nails', 'w', 90, 2499, { w: 0.3, desc: 'Length and shape sculpted to your style' });
/* waxing & threading */
svc('w_brow',   'Eyebrow Threading',             'wax', 'wax', 'w', 10, 80,   { w: 5,   desc: 'Clean, defined shape' });
svc('w_lip',    'Upper Lip Threading',           'wax', 'wax', 'w', 10, 40,   { w: 3,   desc: 'Quick and precise' });
svc('w_face',   'Full Face Threading',           'wax', 'wax', 'w', 25, 249,  { w: 1.5, desc: 'Brows, lip, chin, forehead and sides' });
svc('w_arms',   'Full Arms Waxing',              'wax', 'wax', 'w', 30, 499,  { w: 2,   desc: 'Rica or chocolate wax' });
svc('w_legs',   'Full Legs Waxing',              'wax', 'wax', 'w', 40, 699,  { w: 2,   desc: 'Smooth finish with soothing gel' });
svc('w_ua',     'Underarms Waxing',              'wax', 'wax', 'w', 10, 149,  { w: 2.5, desc: 'Gentle, fast and hygienic' });
svc('w_body',   'Full Body Waxing',              'wax', 'wax', 'w', 90, 2499, { w: 0.5, desc: 'Arms, legs, underarms and back' });
svc('m_back',   'Back / Chest Waxing',           'wax', 'wax', 'm', 40, 899,  { w: 0.5, desc: 'Clean, comfortable, discreet' });
/* makeup & bridal */
svc('w_party',  'Party Makeup',                  'makeup', 'makeup', 'w', 60, 2499, { pop: 1, w: 1.2, desc: 'A look that lasts the whole night' });
svc('w_engage', 'Engagement / Reception Makeup', 'makeup', 'makeup', 'w', 90, 4999, { w: 0.4, desc: 'HD finish with lashes and hair set' });
svc('w_bridal', 'Bridal Makeup (HD / Airbrush)', 'makeup', 'makeup', 'w', 150, 14999, { w: 0.15, desc: 'Trial included · hair styling extra' });
svc('w_saree',  'Saree Draping',                 'makeup', 'makeup', 'w', 20, 499,  { w: 0.8, desc: 'Neat pleats, perfect pinning' });
svc('w_updo',   'Hair Styling — Curls & Updo',   'makeup', 'hair',   'w', 40, 999,  { w: 1,   desc: 'Event-ready curls, buns and braids' });
/* massage & spa */
svc('u_oilhead','Hot-Oil Head Massage',          'spa', 'spa', 'u', 20, 299,  { w: 2.5, desc: 'Warm oil and pressure points, instant calm' });
svc('u_hns',    'Head, Neck & Shoulder Massage', 'spa', 'spa', 'u', 30, 599,  { pop: 1, w: 2, desc: 'Melts desk-day tension' });
svc('u_foot',   'Foot Reflexology',              'spa', 'spa', 'u', 30, 599,  { w: 1,   desc: 'Pressure-point therapy for tired feet' });
svc('u_body',   'Full Body Relaxation Massage',  'spa', 'spa', 'u', 60, 1799, { w: 1,   desc: 'Swedish-style, aromatherapy oils' });
svc('w_polish', 'Body Polishing',                'spa', 'spa', 'w', 75, 2499, { w: 0.4, desc: 'Scrub, wrap and moisturise' });

const SVC = Object.fromEntries(SERVICES.map(s => [s.id, s]));

/* ---------- team ----------
   off: weekly day off (0 = Sun … 6 = Sat) · brk: [start, end] lunch break
   skills must match a service's `skill`                                    */
const STAFF = [
  { id: 'riya',  name: 'Riya Shah',    role: 'Senior Hair & Makeup Stylist', skills: ['hair', 'makeup'],       off: 2, brk: [780, 840],  rating: 4.9, hue: 330, yrs: 9 },
  { id: 'imran', name: 'Imran Shaikh', role: 'Hair & Colour Specialist',     skills: ['hair', 'barber'],       off: 4, brk: [810, 870],  rating: 4.8, hue: 212, yrs: 7 },
  { id: 'karan', name: 'Karan Mehta',  role: "Men's Grooming Expert",        skills: ['barber'],               off: 1, brk: [840, 900],  rating: 4.8, hue: 24,  yrs: 6 },
  { id: 'neha',  name: 'Neha Kapoor',  role: 'Skin & Beauty Therapist',      skills: ['skin', 'wax'],          off: 3, brk: [780, 840],  rating: 4.7, hue: 150, yrs: 5 },
  { id: 'divya', name: 'Divya Iyer',   role: 'Spa & Nails Therapist',        skills: ['spa', 'skin', 'nails'], off: 2, brk: [870, 930],  rating: 4.9, hue: 280, yrs: 8 },
  { id: 'sana',  name: 'Sana Qureshi', role: 'Nail Artist',                  skills: ['nails'],                off: 1, brk: [810, 870],  rating: 4.8, hue: 352, yrs: 4 },
  { id: 'pooja', name: 'Pooja Nair',   role: 'Bridal & Makeup Artist',       skills: ['makeup', 'hair'],       off: 3, brk: [750, 810],  rating: 4.9, hue: 44,  yrs: 10 },
  { id: 'meera', name: 'Meera Joshi',  role: 'Nail Technician',              skills: ['nails', 'wax'],         off: 3, brk: [870, 930],  rating: 4.6, hue: 96,  yrs: 2 },
  { id: 'aarti', name: 'Aarti Desai',  role: 'Wax & Nail Therapist',         skills: ['wax', 'nails', 'skin', 'spa'], off: 4, brk: [840, 900],  rating: 4.6, hue: 182, yrs: 3 }
];
STAFF.forEach((s, i) => { s.shift = [SALON.open, SALON.close]; s.rank = i; });
const STF = Object.fromEntries(STAFF.map(s => [s.id, s]));

/* Used to make the demo tell a story: >1 means the owner set a stretch target,
   <1 means that person is comfortably ahead.                                   */
const STAFF_TARGET_FACTOR = { riya: 0.88, imran: 1.13, karan: 0.93, neha: 1.0, divya: 0.9, sana: 0.84, pooja: 1.1, aarti: 1.06, meera: 1.0 };

/* ---------- beverages (pre-order before arriving) ---------- */
const BEVERAGES = [
  { id: 'chai',    name: 'Masala Chai',      price: 60,  kind: 'hot',  sugar: true,  icon: 'cup',   note: 'Kadak, with elaichi' },
  { id: 'ginger',  name: 'Ginger Lemon Tea', price: 60,  kind: 'hot',  sugar: true,  icon: 'cup',   note: 'Soothing and zesty' },
  { id: 'green',   name: 'Green Tea',        price: 70,  kind: 'hot',  sugar: false, icon: 'cup',   note: 'Light and clean' },
  { id: 'cappu',   name: 'Cappuccino',       price: 120, kind: 'hot',  sugar: true,  icon: 'cup',   note: 'Frothy and warm' },
  { id: 'filter',  name: 'Filter Coffee',    price: 80,  kind: 'hot',  sugar: true,  icon: 'cup',   note: 'South-Indian style' },
  { id: 'coldc',   name: 'Cold Coffee',      price: 140, kind: 'cold', sugar: true,  icon: 'glass', note: 'Thick and chilled' },
  { id: 'icedtea', name: 'Iced Lemon Tea',   price: 110, kind: 'cold', sugar: true,  icon: 'glass', note: 'Crisp over ice' },
  { id: 'lime',    name: 'Fresh Lime Soda',  price: 90,  kind: 'cold', sugar: true,  icon: 'glass', note: 'Sweet or salted' },
  { id: 'soft',    name: 'Soft Drink',       price: 60,  kind: 'cold', sugar: false, icon: 'glass', note: 'Served chilled', variants: ['Cola', 'Lemon-lime', 'Orange'] },
  { id: 'coco',    name: 'Coconut Water',    price: 70,  kind: 'cold', sugar: false, icon: 'glass', note: 'Fresh and natural' }
];
const BEV = Object.fromEntries(BEVERAGES.map(b => [b.id, b]));

/* ---------- name pools for demo customers ---------- */
const FN_W = ['Aanya','Ishita','Priya','Kavya','Meera','Neha','Sneha','Riddhi','Shruti','Tanvi','Aditi','Pooja','Ananya','Nidhi','Divya','Mansi','Kritika','Simran','Rhea','Sanya','Isha','Jhanvi','Khushi','Payal','Shweta','Vaishnavi','Radhika','Dhara','Foram','Hetal','Komal','Bhumi','Mitali','Rashmi','Sakshi','Trisha','Urvi','Zoya','Anjali','Bhavna'];
const FN_M = ['Rohan','Vikram','Siddharth','Kunal','Harsh','Nikhil','Rahul','Amit','Dhruv','Yash','Mihir','Jay','Parth','Manish','Sagar','Tejas','Varun','Karthik','Ayush','Pranav','Chirag','Jignesh','Hardik','Omkar','Sahil','Rishi','Deepak','Naman','Akash','Vivek','Kabir','Dev','Rajat','Mayur','Saurabh','Tushar','Ketan','Nirav','Darshan','Ajay'];
const LN = ['Shah','Mehta','Desai','Patel','Joshi','Kulkarni','Deshmukh','Iyer','Nair','Gupta','Sharma','Jain','Kapoor','Verma','Rao','Pawar','Chavan','Bhatt','Trivedi','Parekh','Thakkar','Gandhi','Kothari','Naik','Sawant','Singh','Menon','Reddy','Agarwal','Mishra'];
