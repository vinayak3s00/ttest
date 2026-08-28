/* ==========================================================================
   Shared plan config — SINGLE SOURCE OF TRUTH for the Pro upgrade price.
   Loaded by both the browser (window.PLAN) and the Node server (require),
   so the server never trusts a price sent by the client.

   Prices in INR (whole rupees). Razorpay charges in paise (× 100).
   ========================================================================== */

(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;   // Node
  else root.PLAN = data;                                                     // Browser
})(typeof self !== "undefined" ? self : this, function () {

  const PLANS = {
    pro_lifetime: {
      id: "pro_lifetime",
      name: "Abetworks Tools Pro — Lifetime",
      price: 499,            // one-time, INR
      kind: "one_time",
      blurb: "Unlock every Pro feature across all tools, forever.",
    },
  };

  function getPlan(id) { return PLANS[id] || null; }

  return { PLANS, getPlan, CURRENCY: "INR", DEFAULT_PLAN: "pro_lifetime" };
});
