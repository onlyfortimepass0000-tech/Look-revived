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

## Demo tools (slider icon, top right)
Move the salon clock forward (watch chairs free up, services complete, payments fall due), **simulate a new booking** (the owner badge lights up), or **reset all demo data**. Data is generated fresh around today's date and stored in this browser only.

A suggested 2-minute walkthrough: book on the phone layout (pick a full slot to see the estimate) → add a chai → confirm → tap *See it on the owner dashboard* → Overview → Team work log → Targets what-if.

## Customising
Everything a salon would change lives in `src/data.js`: services and prices, team (skills, shifts, lunch breaks, weekly off), beverages, opening hours.

The app is plain HTML/CSS/JS split into `src/`. `index.html` is generated from it:

```
node build.mjs   # rebuilds index.html (no dependencies)
```

## Known limits (it is a demo)
- Everything runs in the browser, so a booking made on one device does not appear on another. Going live needs a small backend (database + login for the owner) — the booking and assignment logic in `src/engine.js` can move over as is.
- No real payments or messages are sent; "pay at salon" is recorded by the owner.
- "Demo time" is a simulated clock so the demo always lands on a busy afternoon.
