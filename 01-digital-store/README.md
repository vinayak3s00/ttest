# Abetworks Digital Store — with Razorpay checkout

A digital-products storefront (templates, e-books, courses, bundles) with a
**real Razorpay payment flow** and secure, server-side pricing. Prices are in
**INR (₹)**.

## How the payment flow works

1. Browser sends the cart (a list of **item IDs only**) to `POST /api/create-order`.
2. The server prices the cart from `catalog.js` (the client can't set prices),
   creates a Razorpay order, and returns the order ID + public key.
3. Razorpay Checkout opens in the browser and collects payment.
4. On success, the browser calls `POST /api/verify`. The server verifies the
   HMAC-SHA256 signature and, only if valid, **records the order** and returns
   the **download links** (kept private in `private/downloads.js`, never
   exposed before purchase).
5. Independently, Razorpay calls `POST /api/webhook` server-to-server. This is
   the **backup source of truth**: the sale is recorded even if the buyer
   closes the tab before step 4.

## Endpoints

| Method + path | Purpose |
|---------------|---------|
| `GET /api/config` | Public key + currency for the browser |
| `POST /api/create-order` | Prices the cart server-side, creates a Razorpay order |
| `POST /api/verify` | Verifies the payment signature, records the order, returns downloads |
| `POST /api/webhook` | Razorpay server-to-server confirmation (verified against the webhook secret) |
| `GET /api/order/:paymentId` | Look up a recorded order (e.g. to re-show downloads) |
| `GET /admin` | Password-protected orders dashboard (HTML) |
| `GET /api/admin/orders` | Password-protected orders + revenue summary (JSON) |
| `GET /api/admin/orders.csv` | Password-protected CSV export of all orders (download) |

## Files

| File | Role |
|------|------|
| `index.html` | Storefront markup (loads Razorpay Checkout + `catalog.js` + `store.js`) |
| `store.js` | Cart UI + Razorpay Checkout flow |
| `catalog.js` | **Shared** products/bundles/prices — used by browser *and* server |
| `server.js` | Express backend: create-order, verify, webhook, order lookup, admin, static hosting |
| `private/downloads.js` | **Server-only** map of item → download URL (replace placeholders; blocked from HTTP access) |
| `private/orders.js` | **Server-only** append-only order log (writes `private/orders.json`) |
| `private/admin.html` | Admin dashboard page (served only behind auth via `/admin`) |
| `.env.example` | Where your Razorpay keys, webhook secret + admin credentials go |

## Run locally

```bash
cd 01-digital-store
npm install
cp .env.example .env        # then paste your TEST keys into .env
npm start
# open http://localhost:3000
```

Get **test** keys from the Razorpay Dashboard → Settings → API Keys. Use a
[test card](https://razorpay.com/docs/payments/payments/test-card-details/)
to complete a payment without real money.

> Without keys the site still loads and the cart works; checkout returns a clear
> "not configured" message.

## Setting up the webhook (recommended)

The webhook ensures no paid order is lost. To enable it:

1. In the Razorpay Dashboard → **Settings → Webhooks → Add New Webhook**.
2. **Webhook URL:** `https://YOUR-DEPLOYED-URL/api/webhook`
3. **Secret:** choose any strong value, and put the **same value** in your
   environment as `RAZORPAY_WEBHOOK_SECRET`.
4. **Active events:** subscribe to `payment.captured` and `order.paid`.
5. Save. Recorded orders are written to `private/orders.json` (gitignored) and
   can be looked up via `GET /api/order/:paymentId`.

> Locally you can expose your server with a tunnel (e.g. `ngrok http 3000`) and
> point the webhook URL at the tunnel to test end-to-end.

## Admin dashboard

A simple orders dashboard lives at **`/admin`**, protected by HTTP Basic auth.

1. Set `ADMIN_USER` and `ADMIN_PASSWORD` in `.env` (or your host's env vars).
2. Open `http://localhost:3000/admin` and enter those credentials when prompted.

It shows total revenue (from paid orders), order counts, a breakdown by source
(`verify` vs `webhook`), and a table of every recorded order. The page is served
only behind auth, and the data comes from `GET /api/admin/orders` (same auth).

Use the **Export CSV** button (or `GET /api/admin/orders.csv`) to download every
order as a spreadsheet — handy for accounting, GST filing and reconciliation.
The file includes a UTF-8 BOM so Excel renders ₹ and accented text correctly.

> Basic auth is fine for a single operator over HTTPS. If you add multiple
> admins or need sessions, swap `requireAdmin` in `server.js` for a real
> auth layer.

## Before going live

1. Replace the placeholder URLs in `private/downloads.js` with your real files
   (ideally signed/expiring links, e.g. S3 pre-signed URLs).
2. Adjust products, bundles and prices in `catalog.js`.
3. Swap TEST keys for LIVE keys in `.env` and use your LIVE webhook secret.
4. (Optional, for scale) Move the order log from `private/orders.js` to a real
   database, and email download links to buyers on a verified payment.

## Deploy on Render (Web Service — not a static site)

Because this project has a backend, deploy it as a **Web Service**:

1. Render → **New → Web Service** → connect this repo.
2. **Root Directory:** `01-digital-store`
3. **Build Command:** `npm install`
4. **Start Command:** `npm start`
5. Add environment variables `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
   (once you create the webhook) `RAZORPAY_WEBHOOK_SECRET`, plus `ADMIN_USER`
   and `ADMIN_PASSWORD` for the dashboard.
6. Deploy. Render provides `PORT` automatically.

> Note: on Render's default disk, `private/orders.json` is ephemeral and resets
> on redeploys. For a durable order log, attach a Render Disk or move to a
> database — the webhook + `/api/order` lookup keep working either way.
