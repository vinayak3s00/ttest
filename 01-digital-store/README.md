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
   HMAC-SHA256 signature and, only if valid, returns the **download links**
   (kept private in `downloads.js`, never exposed before purchase).

## Files

| File | Role |
|------|------|
| `index.html` | Storefront markup (loads Razorpay Checkout + `catalog.js` + `store.js`) |
| `store.js` | Cart UI + Razorpay Checkout flow |
| `catalog.js` | **Shared** products/bundles/prices — used by browser *and* server |
| `server.js` | Express backend: create-order, verify, config, static hosting |
| `private/downloads.js` | **Server-only** map of item → download URL (replace placeholders; blocked from HTTP access) |
| `.env.example` | Where your Razorpay keys go |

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

## Before going live

1. Replace the placeholder URLs in `downloads.js` with your real files
   (ideally signed/expiring links, e.g. S3 pre-signed URLs).
2. Adjust products, bundles and prices in `catalog.js`.
3. Swap TEST keys for LIVE keys in `.env`.
4. (Recommended) Record orders in a database and email download links, and add
   a [Razorpay webhook](https://razorpay.com/docs/webhooks/) as a backup source
   of truth for successful payments.

## Deploy on Render (Web Service — not a static site)

Because this project has a backend, deploy it as a **Web Service**:

1. Render → **New → Web Service** → connect this repo.
2. **Root Directory:** `01-digital-store`
3. **Build Command:** `npm install`
4. **Start Command:** `npm start`
5. Add environment variables `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
6. Deploy. Render provides `PORT` automatically.
