/* ==========================================================================
   Order store — a tiny persistent log of paid orders.

   This is deliberately a flat JSON file so the store works with zero
   infrastructure. It is a BACKUP SOURCE OF TRUTH: both the /api/verify call
   (browser confirmed the payment) and the /api/webhook call (Razorpay told us
   server-to-server) write here, so a sale is recorded even if the buyer closes
   the tab before the success screen.

   For real scale, swap these three functions for a database (Postgres, etc.).
   Records are keyed by paymentId and upserted, so double-writes are safe.

   Lives in /private and is required only by server.js — never served over HTTP.
   ========================================================================== */

const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "orders.json");

function readAll() {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return []; // file missing or unreadable -> empty log
  }
}

function writeAll(list) {
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, FILE); // atomic-ish replace to avoid partial writes
}

/**
 * Upsert an order record by paymentId. Merges new fields into any existing
 * record so /verify and /webhook can each fill in what they know.
 * @returns the stored record
 */
function save(record) {
  if (!record || !record.paymentId) throw new Error("order record needs a paymentId");
  const list = readAll();
  const idx = list.findIndex(o => o.paymentId === record.paymentId);
  const now = new Date().toISOString();
  if (idx === -1) {
    const created = { createdAt: now, updatedAt: now, ...record };
    list.push(created);
    writeAll(list);
    return created;
  }
  const merged = { ...list[idx], ...record, updatedAt: now };
  list[idx] = merged;
  writeAll(list);
  return merged;
}

function get(paymentId) {
  return readAll().find(o => o.paymentId === paymentId) || null;
}

function list() {
  return readAll();
}

module.exports = { save, get, list };
