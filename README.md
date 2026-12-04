# Look Revived — salon booking (live-synced demo)

Simple on purpose: a customer books in under a minute, the owner gets the inquiry instantly and confirms in one tap.

**Live app:** https://look-revived.tool-checklist-tracker.workers.dev (public, no login for customers)
**Owner:** open `/#/owner` → PIN `1234` (change it in Settings)

## The flow
1. **Customer** (`/#/book`) — pick services → day & time → name + mobile → *Request booking*. No payment in the app.
2. Customer lands on **My bookings** (upcoming + past) with a live tracker: Request sent → Confirmed → Completed.
3. **Owner** (`/#/owner`) — the inquiry pops up on their device within ~3 s (sound, toast, tab badge). Pick a stylist → **Confirm** (or Decline). A WhatsApp button opens a pre-typed message to the customer; the owner taps send.
4. Customer's page flips to **Confirmed · with <stylist>** by itself.
5. At the salon the owner taps **Done · collect**, records the amount and cash/UPI/card → revenue, team targets and projection update.

## Owner app — four tabs only
| Tab | What it does |
|---|---|
| Today | New requests (confirm / decline) + today's schedule |
| Calendar | Next 2 weeks; add walk-in / phone bookings |
| Insights | Month vs target + projection, 14-day revenue, top services, busiest hours, team vs target |
| Settings | Name, hours, monthly target, PIN, team, services & prices (all editable) |

**Sample view** (button at the top) swaps in clearly-labelled made-up data so the dashboard can be shown fully populated. It never touches the live database. Screenshots of it are in `docs/screens/`.

## How it's built
- `src/` — vanilla JS/CSS app, inlined into one `index.html` by `node build.mjs`.
- `worker/worker.js` — Cloudflare Worker API (+ serves the app). Data in a Cloudflare **D1** database; the owner app polls every 3 s.
- Rules enforced on the server: slot capacity = number of stylists, hours, 30-min cancellation cut-off, max 5 open bookings per phone, owner PIN on every owner call.
- `node worker/local.mjs` runs the real worker locally with an in-memory SQLite stand-in for D1.
- `./deploy.sh` publishes to Cloudflare (`CF_ACCOUNT`, `D1_ID`).

## Payment safety
The app **never starts, requests or sends a payment**. `build.mjs` fails the build if code that opens UPI / payment apps is added. In production, any payment hand-off must first ask the customer, show payee and amount, and only then open the payment app.

## Known limits (demo)
- "My bookings" is tied to the device/browser that made the booking.
- Owner alerts need the owner page open (sound/vibration/notification while open); closed-app push needs a push service and is a later step.
- Customer WhatsApp messages are click-to-send from the owner's phone (no WhatsApp Business API yet).
- 4-digit PIN is demo-grade security.
- The previous richer version (coins, packages, inventory, payroll) is in git history (PR #3).
