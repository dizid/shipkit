# LaunchPilot: Stripe and webhook audit (31 Dec 2026, T-1116)

Read-only: no product, price, webhook endpoint, env var or deploy setting was changed. No customer data was read. No payment was made.

## 1. Prices: site vs Stripe (live mode)

| Plan | Site shows | Stripe price | Stripe amount | Verdict |
|---|---|---|---|---|
| Free | $0 forever | none | none | match |
| Launcher | $29 one-time, USD | `price_1UiWJy8gBja0qkMxTaNIPm3x` ("LaunchPilot Launcher") | 29.00 USD, one-time, active | match |
| Pro | $9/month, USD | `price_1UiWJy8gBja0qkMxrTo4iBoa` ("LaunchPilot Pro") | 9.00 USD, every month, no trial, active | match |

- Env var names: `VITE_STRIPE_LAUNCHER_PRICE_ID`, `VITE_STRIPE_PRO_PRICE_ID`. The ids in the live site bundle are the ones above.
- Each product has exactly one price. An old "LaunchPilot Pro monthly" product is archived (no action needed).

## 2. Plan text vs what the product does

Prices match, but some promises do not. All are **proposals for Marc** (they change the offer).

| Severity | Site says | Product does | Proposal |
|---|---|---|---|
| High | Launcher $29: "All 33 tasks across 4 phases"; FAQ "access all 33 tasks forever"; upgrade prompt "All 33 launch tasks"; page metadata | Phase 4 (10 tasks) is locked to Pro, so Launcher unlocks 23 | Either give Launcher phase 4 (matches what is sold) or change the texts to 23 |
| Medium | "Unlimited AI" (Launcher card, upgrade prompt, metadata) | 400 AI calls a month, and 100 a day for all users together | Say "400 AI generations a month" |
| Medium | Pro: monthly new strategies, private Discord, founder office hours, priority support 24h | Nothing in the code delivers these; whether they happen by hand is for Marc to say | Remove what will not be delivered before the first sale |
| Low | Free: "5 uses/month" | 40 a month | Say 40, or lower the limit |

## 3. Webhook

- Code: `netlify/functions/stripe-webhook.cjs`, live at `https://launchpilot.dizid.com/.netlify/functions/stripe-webhook`.
- Signature check: present (`stripe.webhooks.constructEvent` on the raw body). A request with a bad signature gets 400 on the live site. Whether the stored secret matches this endpoint's secret cannot be read back; only a real event proves it.
- Env var names: `STRIPE_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`. Same names in code, `.env.example` and Netlify.
- Stripe endpoint: enabled, live mode, no API version of its own (follows the account). No undelivered events in the last 30 days.

| Event | Handled in code | Enabled in Stripe |
|---|---|---|
| `checkout.session.completed` | yes | yes |
| `customer.subscription.updated` | yes | yes |
| `customer.subscription.deleted` | yes | yes |
| `invoice.payment_failed` | yes | yes |

No missing or extra events. A disabled endpoint for the old domain `launchpilot.marketing` still exists (harmless; deleting it is Marc's call).

## 4. Findings in code

| Severity | Finding | Label |
|---|---|---|
| High | Renewals, cancellations and failed payments are not stored with the account's current API version | code fix, already in PR #10 (T-1115), not merged |
| Medium | The webhook did not check which app an event belongs to. Another app's event with a `supabase_user_id` would be stored as a LaunchPilot subscription | code fix, this branch |
| Low | `.env.example` missed the two price id env vars; `CLAUDE.md` said Stripe was not implemented | code fix, this branch |
| Low | A Pro subscriber still sees the Launcher button. Buying it sets the tier to Launcher while Pro keeps billing $9 | proposal (billing logic): block Launcher checkout for Pro users |
| Low | `checkout.session.completed` does not check `payment_status`. Only matters if a delayed payment method (bank debit) is switched on | proposal (billing logic) |
| Low | Netlify still has unused Supabase env vars | proposal for Marc (env change) |
