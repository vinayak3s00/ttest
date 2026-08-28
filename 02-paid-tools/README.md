# Abetworks Tools — quality free tools with a Pro upgrade

A multi-tool web app: genuinely useful tools that work fully in the browser,
with a **Pro** upgrade (one-time **₹499**) that unlocks batch processing,
exports, higher limits and saved presets. Pro is sold via **Razorpay** and
protected by a **server-signed license** — so it can't be unlocked by editing
`localStorage`.

## Tools

| Tool | Free | Pro unlocks |
|------|------|-------------|
| **UTM Link Builder** | Build one tracked URL | Batch build + CSV export |
| **Consolidation ROI** | On-screen savings result | CSV export of the breakdown |
| **CSV Cleaner** | Clean up to 50 rows | Unlimited rows + download |
| **Email Signature** | Live HTML preview | Copy/Download HTML, remove promo line |
| **Slug & Case** | Fully free, unlimited | — |
| **QR Code** | On-screen QR | High-res PNG download |

## How Pro is protected

1. Browser asks `POST /api/create-order` for the Pro plan — **priced on the
   server** from `plan.js` (the client can't set the price).
2. Razorpay Checkout collects payment.
3. `POST /api/verify` checks the payment signature and, only if valid, **issues
   a signed license token** (`private/license.js`) and records the sale.
4. The token is stored in `localStorage`; before any Pro action the app calls
   `POST /api/license/validate`, which re-checks the HMAC signature server-side.
5. `POST /api/webhook` records the purchase server-to-server as a backup.

## Files

| File | Role |
|------|------|
| `index.html` / `app.js` / `tools.css` | App shell, navigation, Pro state, upgrade flow |
| `tools/index.js` | The six tools (free + Pro-gated features) |
| `tools/qr.js` | Self-contained QR-code encoder (no dependency) |
| `plan.js` | **Shared** Pro plan + price (browser *and* server) |
| `server.js` | Express backend: config, create-order, verify, license validate, webhook |
| `private/license.js` | **Server-only** license token issue/verify (HMAC) |
| `private/licenses-store.js` | **Server-only** license log (`private/licenses.json`) |
| `.env.example` | Razorpay keys, webhook secret, license secret |

## Run locally

```bash
cd 02-paid-tools
npm install
cp .env.example .env     # paste TEST Razorpay keys; set a LICENSE_SECRET
npm start
# open http://localhost:3000
```

All tools work without keys; only the **Pro upgrade** needs Razorpay configured.
Use a [test card](https://razorpay.com/docs/payments/payments/test-card-details/)
to buy Pro without real money.

> Set a stable `LICENSE_SECRET` (e.g. `openssl rand -hex 32`). If it changes,
> previously-issued customer licenses stop validating.

## Webhook (recommended)

Razorpay Dashboard → **Settings → Webhooks → Add New Webhook**:
- URL: `https://YOUR-URL/api/webhook`
- Secret: your choice, mirrored in `RAZORPAY_WEBHOOK_SECRET`
- Events: `payment.captured`, `order.paid`

## Deploy on Render (Web Service — not a static site)

1. Render → **New → Web Service** → connect this repo.
2. **Root Directory:** `02-paid-tools`
3. **Build Command:** `npm install`  ·  **Start Command:** `npm start`
4. Env vars: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
   `LICENSE_SECRET`.
5. Deploy. Render provides `PORT` automatically.

> `private/licenses.json` is ephemeral on Render's default disk. The webhook +
> `LICENSE_SECRET`-signed tokens mean Pro still works across restarts; attach a
> Render Disk or a database if you want a durable license log.
