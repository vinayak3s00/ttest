# Abetworks income channels

Four independent, standalone websites — each a separate way to earn — styled to
match the [Abetworks](https://abetworks-website.onrender.com) brand. Every
project is plain **HTML + CSS + JavaScript** (no build step), so any of them can
be deployed on Render (or Netlify, Vercel, GitHub Pages) as a static site in
seconds.

| # | Folder | What it is | Income type |
|---|--------|-----------|-------------|
| 1 | [`01-digital-store/`](01-digital-store/) | Digital product store — templates, e-books, courses, bundles, cart & checkout | Passive (buy-once) |
| 2 | [`02-paid-tools/`](02-paid-tools/) | Free calculators with a Pro (freemium) paywall | Semi-passive (subscription) |
| 3 | [`03-affiliate-content/`](03-affiliate-content/) | Reviews & comparison site with affiliate links + disclosure | Passive (commissions) |
| 4 | [`04-subscription-community/`](04-subscription-community/) | Paid newsletter + members community with gating | Recurring (membership) |

`shared/brand.css` is the single source of truth for the design system; a copy
of it lives in each project folder so every project stands alone.

---

## Run locally

No build tools needed. From any project folder, start a static server:

```bash
cd 01-digital-store        # or any of the four folders
python3 -m http.server 8000
# open http://localhost:8000
```

Or just open the `index.html` file in a browser.

## Deploy on Render (static site)

For each project you want live:

1. Push this repo to GitHub (already done — see the branch/PR).
2. In Render: **New → Static Site** → connect this repo.
3. Set **Root Directory** to the project folder, e.g. `01-digital-store`.
4. Leave **Build Command** empty and set **Publish Directory** to `.`.
5. Deploy. Repeat with a new static site per folder (they're independent).

---

## What's real vs. what to wire up

Everything renders and works client-side today. The money-moving pieces are
stubbed with clearly-marked placeholders so you can connect your own provider:

- **Store checkout** (`01-digital-store/store.js`) → connect **Stripe** or
  **Razorpay** Checkout, then deliver download links on success.
- **Pro upgrade / exports** (`02-paid-tools/tools.js`) → connect a subscription
  checkout; gate the export + Pro tools behind real billing state.
- **Affiliate links** (`03-affiliate-content/content.js`) → replace every
  `href: "#"` with your real affiliate tracking URLs. Disclosure is included.
- **Newsletter + membership** (`04-subscription-community/community.js`) →
  connect your email platform (Beehiiv/ConvertKit/Substack) for signup and
  Stripe/Razorpay/Memberful for the paid membership + gated members area.

> Note: these are marketing/commerce front-ends. Actual income depends on the
> product/offer and traffic — the code gives you the storefront to collect it.

## Editing content

All content lives in the JS data arrays at the top of each project's script
(`PRODUCTS`/`BUNDLES`, `TOOLS`/`REVIEWS`/`GUIDES`, etc.) — edit those to change
what's shown. Colors and styling are in `shared/brand.css` (and its per-project
copies).

## Keeping brand.css in sync

If you change `shared/brand.css`, copy it into each project:

```bash
for d in 01-digital-store 02-paid-tools 03-affiliate-content 04-subscription-community; do
  cp shared/brand.css "$d/brand.css"
done
```
