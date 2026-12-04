# Look Revived — salon booking demo

A clickable demo of an appointment system for **Look Revived** salon: a customer booking app and an owner dashboard in one page, pre-filled with about two months of believable demo data (all names and numbers are made up).

**Open it:** double-click `index.html` (works offline; only the web fonts need internet). Works on phones and laptops, light and dark.

Switch between the two sides with the toggle at the top: **Customer app** ⇄ **Owner dashboard**. Deep links: `index.html#/book`, `#/owner/overview`, `#/owner/appointments`, `#/owner/team`, `#/owner/targets`.

## What is in it

**Customer app** (4 steps)
1. **Services** — Women / Men menu (38 services each side): hair, skin & facials, **manicure, pedicure & nails**, waxing & threading, makeup & bridal, massage & spa. Mix and match.
2. **Date & time** — next 7 days, live salon status, and a slot grid. Each open slot shows **who you will be with**. A **full slot shows an estimated time it frees up**, and one tap books the next opening (or jumps to the next available day).
3. **Stylist & extras** — see the stylist assigned to every service (matched by skill, shift, lunch break, day off and existing bookings), swap to another available stylist if you like, and **pre-order a drink** (tea, coffee, soft drink, …) that is waiting on arrival.
4. **Confirm** — name + mobile, pay at the salon, booking ID, add-to-calendar file, cancel.

**Owner dashboard**
- **Overview** — month revenue vs the owner's target, projected month-end, gap and "needed per day", KPIs (today's bookings, money collected, average ticket, chair utilisation, repeat clients, drink pre-orders), revenue-vs-target path, daily revenue, live floor (who is with a client / free / on break), up next, **pantry queue** for drink orders, busiest hours, revenue by category, money collected by UPI / card / cash.
- **Bookings** — every booking: customer, phone, date and slot, services and stylist, drink, amount, **money collected / pending**, status. Collect payment (cash / UPI / card), mark no-show, cancel, search and filter.
- **Team** — per employee: work done this month (services, revenue, clients, hours) **against their monthly target**, ahead / behind pace, editable target, and a full **work log** of every service they performed. Switch to last month.
- **Targets** — set the monthly revenue target and 7 other targets; see target vs so-far vs projected month-end for every number, what it would take to close the gap, a what-if slider and month-end scenarios.

## Version 2 — rewards, money rules, inventory & integrations

Everything below is **owner-editable** (Rewards, Stock, Billing and Settings tabs). Defaults are shown; change any of them.

- **Coins & Pass** — customers earn **5 coins per ₹100**; **1 coin = ₹1**. At checkout a **slider lets them choose exactly how many coins to spend** (in steps of 10, capped at 50% of the bill — both editable), or they can claim a **free add-on service** with coins. The wallet and the colourful **packages** carousel sit at the top of the booking screen. The paid **Look Revived Pass** (Silver / Gold) gives a % discount and faster points. Customers see their balance from their mobile number (*My points & bookings*).
- **Packages, bundles & offers** — bundles sell services together at one price; offers apply automatically by day, time and minimum spend.
- **Disposable cost + revenue split** — each service has a disposable cost (default ≈ 6%). Example: ₹1,000 service − ₹60 disposable = ₹940 shared between the employee (by slab) and the salon (₹188 / ₹752 at a 20% slab).
- **Incremental slabs, incentive, tips** — commission is paid per slab on the employee's monthly net revenue (default 20% up to ₹50K → 25% up to ₹1L → 30% above). Hitting the monthly target adds a **10%** incentive on their net revenue. Tips go to the employees who did the service. Payroll table in the Team tab.
- **Billing** — sequential invoice numbers (`LR/26-27/00001`, per financial year, never reused), GST-inclusive invoice you can print or save as PDF, and a collect-payment flow with tip.
- **WhatsApp** — buttons open WhatsApp with the message ready: payment-received (with invoice and points), booking confirmation, customer verification, and supplier reorders. These are click-to-send links, not automatic sends.
- **Inventory** — products, stock per service (recipes), automatic stock use as services complete, low-stock alerts with a one-tap reorder message to the supplier.
- **Policies** — customers can cancel until **30 min** before; a booking is **auto-cancelled 15 min after** its start if the customer has not checked in; reminders **30 min** before.
- **Chrome notifications** — reminders, auto-cancels and low-stock alerts while the app is open (Settings → Google Sheet & alerts).
- **Google Sheet** — Settings → Google Sheet: paste the supplied Apps Script into your sheet, deploy it as a web app, and paste the URL. Bookings, Invoices, Payroll, Inventory and Customers each go to their own tab (manual sync or every new invoice). CSV export per tab works without any setup.

### Assumptions to confirm
Points are earned on services (not drinks); the 10% incentive is on the employee's net revenue; customer discounts also reduce the employee's base; tips go 100% to employees. All of these are toggles in Settings.

### Owner dashboard layout
The Overview shows only what the owner acts on: revenue vs target, today's appointments, money collected, bills to collect, what is next and who is free. Charts, busiest hours, revenue mix and money flow sit under a collapsed **More insights**. Secondary areas (Rewards, Settings, Targets, payroll) are collapsible, and on phones the bottom bar has four tabs plus **More**.

## Demo tools (slider icon, top right)
Move the salon clock forward (watch chairs free up, services complete, payments fall due), **simulate a new booking** (the owner badge lights up), or **reset all demo data**. Data is generated fresh around today's date and stored in this browser only.

A suggested 2-minute walkthrough: book on the phone layout (pick a full slot to see the estimate) → add a chai → confirm → tap *See it on the owner dashboard* → Overview → Team work log → Targets what-if.

## Customising
Everything a salon would change lives in `src/data.js`: services and prices, team (skills, shifts, lunch breaks, weekly off), beverages, opening hours.

The app is plain HTML/CSS/JS split into `src/`. `index.html` is generated from it:

```
node build.mjs   # rebuilds index.html (no dependencies)
```

## Payments — safety rule
- **This demo never takes, requests or sends a payment.** "UPI / Card / Cash" only record how the owner was paid, and screens say so.
- **In production**, a payment app (GPay, PhonePe or any UPI app) may be opened only **after the customer is asked and taps "Yes, open my payment app"**, with the payee name and the exact amount shown first, and the amount pre-filled in the request. It must never open automatically on booking, and a payment is only marked received after the bank/gateway confirms it — not when the app is opened.
- `build.mjs` refuses to build if payment-launch code (`upi://`, `intent://`, `PaymentRequest` …) appears in the source, so it cannot slip in unnoticed. `PAYMENTS.demo` lives in `src/data.js`.

## Known limits (it is a demo)
- Everything runs in the browser, so a booking made on one device does not appear on another. Going live needs a small backend (database + login for the owner) — the booking and assignment logic in `src/engine.js` can move over as is.
- No real payments or messages are sent; "pay at salon" is recorded by the owner. WhatsApp "verification" is a click-to-send message; true automatic WhatsApp / OTP and reminders when the browser is closed need a backend.
- "Demo time" is a simulated clock so the demo always lands on a busy afternoon.
