/* ==========================================================================
   License log — persistent record of issued Pro licenses.
   Flat JSON file for zero-infra operation; swap for a DB at scale.
   Keyed by paymentId, upserted so /verify and /webhook can both write.
   Required only by server.js — writes private/licenses.json (gitignored).
   ========================================================================== */

const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "licenses.json");

function readAll() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch (_) { return []; }
}
function writeAll(list) {
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, FILE);
}

function save(record) {
  if (!record || !record.paymentId) throw new Error("license record needs a paymentId");
  const list = readAll();
  const i = list.findIndex(r => r.paymentId === record.paymentId);
  const now = new Date().toISOString();
  if (i === -1) { list.push({ createdAt: now, updatedAt: now, ...record }); }
  else { list[i] = { ...list[i], ...record, updatedAt: now }; }
  writeAll(list);
  return record;
}
function get(paymentId) { return readAll().find(r => r.paymentId === paymentId) || null; }
function list() { return readAll(); }

module.exports = { save, get, list };
