/* ==========================================================================
   Abetworks Tools — Node/Express backend for the Pro upgrade.

   Endpoints:
     GET  /                       -> static tools app
     GET  /api/config             -> public key, currency, plan, Pro state hints
     POST /api/create-order       -> creates a Razorpay order for a Pro plan (server-priced)
     POST /api/verify             -> verifies payment signature -> ISSUES a license token
     POST /api/license/validate   -> checks a license token (browser calls this to gate Pro)
     POST /api/webhook            -> Razorpay server-to-server confirmation
     GET  /admin ...              -> (kept minimal here; store has the full dashboard)

   Security model mirrors the store:
   - Plan price comes from plan.js on the server; the client can't set it.
   - Payment authenticity via HMAC over "order_id|payment_id".
   - Pro is unlocked by a SERVER-SIGNED license token, re-validated on use, so
     editing localStorage alone does nothing.
   ========================================================================== */

require("dotenv").config();
const crypto = require("crypto");
const path = require("path");
const express = require("express");
const Razorpay = require("razorpay");

const plan = require("./plan");
const license = require("./private/license");
const licenseStore = require("./private/licenses-store");

const {
  RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET,
  LICENSE_SECRET,
  PORT = 3000,
} = process.env;

// A license secret is required to sign tokens. Fall back to a random one so the
// app still runs in dev, but warn (tokens won't survive a restart then).
const licenseSecret = LICENSE_SECRET || crypto.randomBytes(32).toString("hex");

const app = express();

// Webhook needs the raw body for signature verification -> register first.
app.post("/api/webhook", express.raw({ type: "*/*" }), handleWebhook);
app.use(express.json());

// Block server-only files before static hosting.
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (p.startsWith("/private") || p === "/server.js" || p === "/.env" ||
      p === "/package.json" || p === "/package-lock.json") {
    return res.status(404).send("Not found");
  }
  next();
});
app.use(express.static(__dirname));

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

app.get("/api/config", (req, res) => {
  const p = plan.getPlan(plan.DEFAULT_PLAN);
  res.json({
    keyId: RAZORPAY_KEY_ID || null,
    currency: plan.CURRENCY,
    configured: Boolean(rzp),
    plan: { id: p.id, name: p.name, price: p.price, blurb: p.blurb },
  });
});

// Create an order for a Pro plan (priced on the server).
app.post("/api/create-order", async (req, res) => {
  if (keysMissing(res)) return;
  try {
    const p = plan.getPlan(req.body.planId || plan.DEFAULT_PLAN);
    if (!p) return res.status(400).json({ error: "Unknown plan." });

    const order = await rzp.orders.create({
      amount: p.price * 100,
      currency: plan.CURRENCY,
      receipt: "tools_" + Date.now(),
      notes: { plan: p.id, email: (req.body.email || "").slice(0, 120) },
    });
    res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: RAZORPAY_KEY_ID });
  } catch (err) {
    console.error("create-order failed:", err);
    res.status(500).json({ error: "Could not create order." });
  }
});

// Verify a payment signature, then ISSUE a signed license token.
app.post("/api/verify", (req, res) => {
  if (keysMissing(res)) return;
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId, email } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing payment fields." });
  }
  const expected = crypto.createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
  const ok = expected.length === razorpay_signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));
  if (!ok) return res.status(400).json({ verified: false, error: "Signature verification failed." });

  const p = plan.getPlan(planId || plan.DEFAULT_PLAN) || plan.getPlan(plan.DEFAULT_PLAN);
  const { token, payload } = license.issue(
    { plan: p.id, email, pid: razorpay_payment_id }, licenseSecret
  );
  try {
    licenseStore.save({
      paymentId: razorpay_payment_id, orderId: razorpay_order_id,
      plan: p.id, email: email || null, amount: p.price, currency: plan.CURRENCY,
      source: "verify", status: "active",
    });
  } catch (e) { console.error("Could not record license:", e.message); }

  res.json({ verified: true, license: token, plan: p.id, expires: payload.exp || null });
});

// Validate a license token (browser calls before enabling Pro features).
app.post("/api/license/validate", (req, res) => {
  const token = (req.body && req.body.license) || "";
  const result = license.verify(token, licenseSecret);
  if (!result.valid) return res.status(200).json({ pro: false, reason: result.reason });
  res.json({ pro: true, plan: result.payload.plan, expires: result.payload.exp || null });
});

function handleWebhook(req, res) {
  if (!RAZORPAY_WEBHOOK_SECRET) return res.status(200).json({ ignored: true });
  const signature = req.headers["x-razorpay-signature"];
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
  const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(raw).digest("hex");
  const valid = typeof signature === "string" && signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  if (!valid) return res.status(400).json({ error: "Invalid signature" });

  let payload;
  try { payload = JSON.parse(raw.toString("utf8")); }
  catch (_) { return res.status(400).json({ error: "Invalid JSON" }); }

  if (payload.event === "payment.captured" || payload.event === "order.paid") {
    const pe = payload.payload?.payment?.entity || null;
    const oe = payload.payload?.order?.entity || null;
    const paymentId = pe?.id || oe?.id || null;
    const planId = pe?.notes?.plan || oe?.notes?.plan || plan.DEFAULT_PLAN;
    const email = pe?.notes?.email || oe?.notes?.email || null;
    if (paymentId) {
      try {
        licenseStore.save({
          paymentId, orderId: pe?.order_id || oe?.id, plan: planId, email,
          amount: plan.getPlan(planId)?.price, currency: plan.CURRENCY,
          source: "webhook", event: payload.event, status: "active",
        });
        console.log(`Webhook recorded ${payload.event} for ${paymentId}`);
      } catch (e) { console.error("Webhook license record failed:", e.message); }
    }
  }
  res.status(200).json({ received: true });
}

app.use("/api", (req, res) => res.status(404).json({ error: "Unknown API route." }));

app.listen(PORT, () => {
  console.log(`Abetworks Tools running on http://localhost:${PORT}`);
  if (!rzp) console.log("⚠  Razorpay keys not set — Pro checkout returns 503 until you add them.");
  if (!LICENSE_SECRET) console.log("⚠  LICENSE_SECRET not set — using a random secret (Pro tokens reset on restart).");
  if (!RAZORPAY_WEBHOOK_SECRET) console.log("⚠  RAZORPAY_WEBHOOK_SECRET not set — webhook will acknowledge but not record.");
});
