# Look Revived — booking + owner dashboard

One small web app for a salon:

- **Customers** book in 4 steps (Services → Date & time → Extras → Confirm), earn **coins**, get **bundle** deals and can add the **Look Revived Pass**. "My bookings" updates live.
- **Owner** (PIN `1234`, change it in Settings) sees new requests instantly (sound + alert), confirms with a stylist, marks Done, and sees Insights. Settings controls the menu, team, coins, pass and bundles.
- **No payments in the app.** Customers pay at the salon.

## Rewards (all editable in Owner → Settings)

| What | Default |
| --- | --- |
| Coins earned | 5 per ₹100, added when a booking is marked **Done** |
| Coin value | 1 coin = ₹1 off, up to 50% of a bill, minimum 10 coins |
| Bundles | Owner-defined service sets at a special price, applied automatically |
| Pass | ₹999 · 90 days · 10% off every service; paid at the salon, starts when that booking is marked Done |

Price order: bundle → pass % → coins. The same `quote()` runs in the browser (preview) and on the server (the price that counts).

## Run on Vercel (always on, no sleeping)

1. Import this repo in Vercel (framework: Other, no build command needed — `index.html` and `api/` are committed).
2. In the project → **Storage** → add **Neon (Postgres)** and connect it to the project. This sets `DATABASE_URL`/`POSTGRES_URL`.
3. Redeploy. Tables are created automatically on the first request.
4. Turn off *Vercel Authentication* (Settings → Deployment Protection) so customers can open the link.

## Develop

```
npm install
node build.mjs            # inlines src/* into index.html and api/_shared.js
node scripts/local.mjs    # local server on :8787 using an in-memory Postgres (PGlite)
```

Edit files in `src/`, run `node build.mjs`, commit the generated `index.html` and `api/_shared.js`.
