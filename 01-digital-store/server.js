/* ==========================================================================
   Abetworks Store — Node/Express backend for Razorpay payments.

   Endpoints:
     GET  /                     -> serves the static storefront
     GET  /api/config           -> public key + currency for the browser
     POST /api/create-order     -> creates a Razorpay order (server prices the cart)
     POST /api/verify           -> verifies the payment signature, returns downloads

   Security model:
   - The cart from the browser is a list of item IDs only. The server looks up
     prices from catalog.js, so the client can never set its own price.
   - Payment authenticity is proven by HMAC-SHA256 over "order_id|payment_id"
     using your Razorpay key secret. Download links are only returned after
     that signature verifies.
   ========================================================================== */

require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const Razorpay = require("razorpay");

const catalog = require("./catalog");
const DOWNLOADS = require("./private/downloads");

const {
  RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET,
  PORT = 3000,
} = process.env;

const app = express();
app.use(express.json());

// Block direct access to server-only files/folders before static hosting.
// (downloads.js lives in /private and must never be reachable over HTTP.)
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (p.startsWith("/private") || p === "/server.js" || p === "/downloads.js" ||
      p === "/.env" || p === "/package.json" || p === "/package-lock.json") {
    return res.status(404).send("Not found");
  }
  next();
});

app.use(express.static(__dirname)); // serve index.html, brand.css, store.js, catalog.js

// Razorpay client (only if keys are configured)
const rzp = (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET)
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;

function keysMissing(res) {
  if (!rzp) {
    res.status(503).json({
      error: "Payments not configured",
      hint: "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (see .env.example).",
    });
    return true;
  }
  return false;
}

// Expose the PUBLIC key + currency to the browser (never the secret).
app.get("/api/config", (req, res) => {
  res.json({
    keyId: RAZORPAY_KEY_ID || null,
    currency: catalog.CURRENCY,
    configured: Boolean(rzp),
  });
});

// Create an order priced entirely on the server from the cart's item IDs.
app.post("/api/create-order", async (req, res) => {
  if (keysMissing(res)) return;
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const validIds = items.filter(id => catalog.findItem(id));
    if (!validIds.length) return res.status(400).json({ error: "Cart is empty or invalid." });

    const amountRupees = catalog.totalFor(validIds);
    if (amountRupees <= 0) return res.status(400).json({ error: "Cart total is zero." });

    const order = await rzp.orders.create({
      amount: amountRupees * 100,            // Razorpay expects paise
      currency: catalog.CURRENCY,
      receipt: "rcpt_" + Date.now(),
      notes: { items: validIds.join(",") },  // remember what was bought
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error("create-order failed:", err);
    res.status(500).json({ error: "Could not create order." });
  }
});

// Verify the payment signature, then return download links for the purchased items.
app.post("/api/verify", (req, res) => {
  if (keysMissing(res)) return;
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, items } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing payment fields." });
  }

  const expected = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  // Constant-time comparison to avoid timing attacks.
  const ok =
    expected.length === razorpay_signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));

  if (!ok) return res.status(400).json({ verified: false, error: "Signature verification failed." });

  // Payment is authentic. Deliver downloads for the purchased items.
  const validIds = (Array.isArray(items) ? items : []).filter(id => catalog.findItem(id));
  const downloads = validIds.map(id => ({
    id,
    name: catalog.findItem(id).name,
    url: DOWNLOADS[id] || null, // null => you haven't set a link for this item yet
  }));

  // In production you'd also: record the order, email the links, etc.
  res.json({ verified: true, paymentId: razorpay_payment_id, downloads });
});

app.listen(PORT, () => {
  console.log(`Abetworks Store running on http://localhost:${PORT}`);
  if (!rzp) console.log("⚠  Razorpay keys not set — checkout will return 503 until you add them.");
});
