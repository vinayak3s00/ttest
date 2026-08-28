/* ==========================================================================
   Abetworks Store — Node/Express backend for Razorpay payments.

   Endpoints:
     GET  /                     -> serves the static storefront
     GET  /api/config           -> public key + currency for the browser
     POST /api/create-order     -> creates a Razorpay order (server prices the cart)
     POST /api/verify           -> verifies the payment signature, returns downloads
     POST /api/webhook          -> Razorpay server-to-server payment notifications
     GET  /api/order/:paymentId -> look up a recorded order (re-show downloads)

   Security model:
   - The cart from the browser is a list of item IDs only. The server looks up
     prices from catalog.js, so the client can never set its own price.
   - Payment authenticity is proven by HMAC-SHA256 over "order_id|payment_id"
     using your Razorpay key secret. Download links are only returned after
     that signature verifies.
   - The webhook is verified against the RAW request body using the webhook
     secret, and is the backup source of truth: a sale is recorded even if the
     buyer closes the tab before the success screen.
   ========================================================================== */

require("dotenv").config();
const crypto = require("crypto");
const express = require("express");
const Razorpay = require("razorpay");

const catalog = require("./catalog");
const DOWNLOADS = require("./private/downloads");
const orders = require("./private/orders");

const {
  RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET,
  PORT = 3000,
} = process.env;

const app = express();

// The webhook MUST see the raw body to verify its signature, so register it
// with express.raw() BEFORE the global express.json() parser below.
app.post("/api/webhook", express.raw({ type: "*/*" }), handleWebhook);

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

// Build the delivered download list for a set of item IDs (ignores unknown ids).
function buildDownloads(ids) {
  return (Array.isArray(ids) ? ids : [])
    .filter(id => catalog.findItem(id))
    .map(id => ({
      id,
      name: catalog.findItem(id).name,
      url: DOWNLOADS[id] || null, // null => you haven't set a link for this item yet
    }));
}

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

  // Payment is authentic. Record the order (backup source of truth) + deliver.
  const validIds = (Array.isArray(items) ? items : []).filter(id => catalog.findItem(id));
  const downloads = buildDownloads(validIds);
  try {
    orders.save({
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      items: validIds,
      amount: catalog.totalFor(validIds),
      currency: catalog.CURRENCY,
      source: "verify",
      status: "paid",
    });
  } catch (e) {
    console.error("Could not record order on verify:", e.message);
  }

  res.json({ verified: true, paymentId: razorpay_payment_id, downloads });
});

// Look up a recorded order (e.g. to re-show downloads after a refresh).
app.get("/api/order/:paymentId", (req, res) => {
  const order = orders.get(req.params.paymentId);
  if (!order) return res.status(404).json({ error: "Order not found." });
  res.json({
    paymentId: order.paymentId,
    items: order.items || [],
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    downloads: buildDownloads(order.items || []),
  });
});

// --------------------------------------------------------------------------
// Admin dashboard — HTTP Basic auth gated by ADMIN_USER / ADMIN_PASSWORD.
// Protects both the /admin page and the /api/admin/* data endpoints.
// --------------------------------------------------------------------------
const { ADMIN_USER, ADMIN_PASSWORD } = process.env;

function timingSafeStrEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function requireAdmin(req, res, next) {
  if (!ADMIN_USER || !ADMIN_PASSWORD) {
    return res.status(503).json({
      error: "Admin not configured",
      hint: "Set ADMIN_USER and ADMIN_PASSWORD (see .env.example).",
    });
  }
  const header = req.headers.authorization || "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const [user, pass] = Buffer.from(encoded, "base64").toString("utf8").split(":");
    // Evaluate both comparisons to avoid short-circuit timing leaks.
    const userOk = timingSafeStrEqual(user || "", ADMIN_USER);
    const passOk = timingSafeStrEqual(pass || "", ADMIN_PASSWORD);
    if (userOk && passOk) return next();
  }
  res.set("WWW-Authenticate", 'Basic realm="Abetworks Store Admin", charset="UTF-8"');
  return res.status(401).json({ error: "Authentication required." });
}

// Admin data: all recorded orders + a revenue summary.
app.get("/api/admin/orders", requireAdmin, (req, res) => {
  const all = orders.list();
  const paid = all.filter(o => o.status === "paid");
  const revenue = paid.reduce((sum, o) => sum + (typeof o.amount === "number" ? o.amount : 0), 0);
  const bySource = all.reduce((acc, o) => { acc[o.source || "unknown"] = (acc[o.source || "unknown"] || 0) + 1; return acc; }, {});
  res.json({
    summary: {
      count: all.length,
      paidCount: paid.length,
      revenue,
      currency: catalog.CURRENCY,
      bySource,
    },
    // Newest first.
    orders: [...all].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
  });
});

// Escape a single CSV field per RFC 4180: wrap in quotes if it contains a
// comma, quote or newline, and double any embedded quotes.
function csvField(value) {
  const s = value === undefined || value === null ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Admin CSV export: a downloadable spreadsheet of every recorded order.
app.get("/api/admin/orders.csv", requireAdmin, (req, res) => {
  const all = [...orders.list()].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)));

  const headers = [
    "createdAt", "updatedAt", "paymentId", "orderId",
    "items", "amount", "currency", "source", "event", "status",
  ];
  const lines = [headers.join(",")];
  for (const o of all) {
    lines.push([
      o.createdAt, o.updatedAt, o.paymentId, o.orderId,
      (o.items || []).join(" | "), o.amount, o.currency,
      o.source, o.event, o.status,
    ].map(csvField).join(","));
  }
  // Prepend a UTF-8 BOM so Excel opens ₹/accented text correctly.
  const csv = "\uFEFF" + lines.join("\r\n") + "\r\n";

  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="orders-${stamp}.csv"`);
  res.send(csv);
});

// The admin page itself is behind the same auth (served explicitly, not static).
app.get("/admin", requireAdmin, (req, res) => {
  res.sendFile(require("path").join(__dirname, "private", "admin.html"));
});

// --------------------------------------------------------------------------
// Razorpay webhook: server-to-server confirmation. Razorpay signs the RAW
// body with your webhook secret (X-Razorpay-Signature). We verify it and
// record the order, so a paid sale is never lost if the browser flow drops.
// Configure at: Razorpay Dashboard → Settings → Webhooks (subscribe to
// payment.captured and order.paid), using RAZORPAY_WEBHOOK_SECRET.
// --------------------------------------------------------------------------
function handleWebhook(req, res) {
  if (!RAZORPAY_WEBHOOK_SECRET) {
    // Not configured — acknowledge so Razorpay doesn't retry forever, but log.
    console.warn("Webhook hit but RAZORPAY_WEBHOOK_SECRET is not set — ignoring.");
    return res.status(200).json({ ignored: true });
  }

  const signature = req.headers["x-razorpay-signature"];
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
  const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(raw).digest("hex");

  const valid =
    typeof signature === "string" &&
    signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));

  if (!valid) {
    console.warn("Webhook signature verification failed.");
    return res.status(400).json({ error: "Invalid signature" });
  }

  let payload;
  try { payload = JSON.parse(raw.toString("utf8")); }
  catch (_) { return res.status(400).json({ error: "Invalid JSON" }); }

  const event = payload.event;

  if (event === "payment.captured" || event === "order.paid") {
    // A webhook payload may carry a payment entity, an order entity, or both.
    // Pull the fields we need from whichever is present so neither event type
    // is silently dropped.
    const paymentEntity = payload.payload?.payment?.entity || null;
    const orderEntity = payload.payload?.order?.entity || null;

    // We key our order log by paymentId. Prefer the real payment id; for an
    // order.paid event that lacks one, fall back to the order id so the sale
    // is still recorded (and later merged when payment.captured arrives).
    const paymentId = paymentEntity?.id || orderEntity?.id || null;
    const orderId = paymentEntity?.order_id || orderEntity?.id || null;

    // Recover which items were bought from the order notes we set at creation
    // (notes may live on either entity).
    const itemsNote = paymentEntity?.notes?.items || orderEntity?.notes?.items || "";
    const items = itemsNote ? itemsNote.split(",").filter(id => catalog.findItem(id)) : [];

    // Amount: trust our own catalog when we know the items; otherwise fall back
    // to the entity amount (Razorpay reports paise).
    const entityAmount = paymentEntity?.amount ?? orderEntity?.amount;
    const amount = items.length
      ? catalog.totalFor(items)
      : (typeof entityAmount === "number" ? entityAmount / 100 : undefined);

    if (paymentId) {
      try {
        orders.save({
          paymentId,
          orderId,
          items,
          amount,
          currency: paymentEntity?.currency || orderEntity?.currency || catalog.CURRENCY,
          source: "webhook",
          event,
          status: "paid",
        });
        console.log(`Webhook recorded ${event} for ${paymentId}`);
      } catch (e) {
        console.error("Could not record order from webhook:", e.message);
      }
    } else {
      console.warn(`Webhook ${event} had no payment/order id — skipped.`);
    }
  }

  // Always 200 quickly so Razorpay marks the webhook delivered.
  res.status(200).json({ received: true });
}

// Unknown API routes should return JSON 404, not the static/HTML fallthrough.
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Unknown API route." });
});

app.listen(PORT, () => {
  console.log(`Abetworks Store running on http://localhost:${PORT}`);
  if (!rzp) console.log("⚠  Razorpay keys not set — checkout will return 503 until you add them.");
  if (!RAZORPAY_WEBHOOK_SECRET) console.log("⚠  RAZORPAY_WEBHOOK_SECRET not set — webhook will acknowledge but not record.");
});
