/* ==========================================================================
   License tokens — issue + verify a signed proof of a Pro purchase.

   A license is a compact token:  base64url(payload) + "." + hmac
   where hmac = HMAC-SHA256(payload, LICENSE_SECRET). Because the browser can't
   forge the HMAC without the secret, a Pro feature can't be unlocked by simply
   editing localStorage — the server re-validates the signature.

   Payload fields:
     plan   - plan id (e.g. "pro_lifetime")
     email  - buyer email (optional, for support/lookup)
     pid    - Razorpay payment id the license was issued for
     iat    - issued-at (unix seconds)
     exp    - expiry (unix seconds); 0/absent => never expires (lifetime)

   Required only by server.js — never sent to the browser as source.
   ========================================================================== */

const crypto = require("crypto");

function b64url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  return Buffer.from(str, "base64").toString("utf8");
}

function sign(payloadStr, secret) {
  return crypto.createHmac("sha256", secret).update(payloadStr).digest("hex");
}

/**
 * Create a signed license token.
 * @param {object} claims  { plan, email, pid, ttlSeconds? }
 * @param {string} secret  LICENSE_SECRET
 */
function issue(claims, secret) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    plan: claims.plan,
    email: claims.email || null,
    pid: claims.pid || null,
    iat: now,
    exp: claims.ttlSeconds ? now + claims.ttlSeconds : 0, // 0 => lifetime
  };
  const payloadStr = JSON.stringify(payload);
  const encoded = b64url(payloadStr);
  const mac = sign(encoded, secret);
  return { token: `${encoded}.${mac}`, payload };
}

/**
 * Verify a token. Returns { valid, payload?, reason? }.
 */
function verify(token, secret) {
  if (typeof token !== "string" || !token.includes(".")) {
    return { valid: false, reason: "malformed" };
  }
  const [encoded, mac] = token.split(".");
  if (!encoded || !mac) return { valid: false, reason: "malformed" };

  const expected = sign(encoded, secret);
  // Constant-time compare.
  if (mac.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) {
    return { valid: false, reason: "bad_signature" };
  }

  let payload;
  try { payload = JSON.parse(b64urlDecode(encoded)); }
  catch (_) { return { valid: false, reason: "bad_payload" }; }

  if (payload.exp && payload.exp !== 0 && Math.floor(Date.now() / 1000) > payload.exp) {
    return { valid: false, reason: "expired" };
  }
  return { valid: true, payload };
}

module.exports = { issue, verify };
