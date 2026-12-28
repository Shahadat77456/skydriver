# Sales fix: paid export gate

Date: 27 Dec 2026. The owner asked to fix sales. This is what is built, what is broken today, and the shortest path to working sales.

## What exists

- Paid feature in the plan (T-9): persona profile and export of memory + chat.
- Server-side gate in `worker/index.ts`: D1 table `entitlements` (device hash, paid, paid_until, provider, ref). Routes: `GET /api/export/check` and `POST /api/admin/grant-entitlement` (needs `ADMIN_SECRET`, not set yet).
- App: "Export memory + chat (ZIP)" in Settings -> Memory calls the gate and stops with `not_paid` when the device is not granted.
- No payment provider is connected. There is no checkout, no price, no way for a buyer to pay or redeem, and the export button has no purchase path. **So sales cannot complete today.**

## What needs fixing

1. **Choose the payment provider and connect it.** Earlier work shortlisted Freemius (planned, merchant approval pending). Checked facts (Dec 2026): Freemius has no monthly fee, charges a revenue share (about 3.8% + 50 cents + gateway fees), and needs merchant approval. Polar has a free Starter plan (5% + 50 cents per sale, no monthly fee, handles tax as merchant of record, checkout and license keys) and is faster to start. Paddle also has no monthly fee but needs approval.
2. **Buyer identity.** The gate is keyed by the phone's anonymous device token, which the buyer does not see. The fix: Settings shows a short **unlock code** (a server-made public code for this device). The buyer enters that code at checkout (Polar/Freemius custom field or license validation). The provider webhook (or license key check) then calls our Worker to grant `paid` for that code. Never trust the phone.
3. **Purchase button in Settings.** "Unlock export" opens the provider checkout with the unlock code. After payment, the app re-checks `/api/export/check` and unlocks the export.
4. **Backend secrets.** `ADMIN_SECRET`, provider webhook secret, and product/plan id go in Sites secrets (never in chat, repo or `wrangler.toml`). Webhook signature must be verified before granting.
5. **Honest copy and terms.** Show the price before checkout, a refund/contact line, and that memory/persona export is a digital product. Keep the free tier free.

## Shortest safe path if the owner wants sales without a provider

Sell manually (mobile money, bank, cash), then grant the buyer's unlock code with the admin route using `ADMIN_SECRET`. This works with the existing gate and needs only the unlock-code UI and admin step. It is less smooth than a provider checkout and needs manual work per buyer.

## Owner input needed

- Pick one: **Polar** (fast start, free Starter plan), **Freemius** (already planned, approval pending), or **manual unlock codes** first.
- Send the setup details as secrets (never in chat): product/plan id and webhook secret.

Until then, paid export stays locked and the app must not show a fake buy button. No sales work was coded in this step; no payment credentials were added.
