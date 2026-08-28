/* ==========================================================================
   Shared catalog — SINGLE SOURCE OF TRUTH for products, bundles and prices.
   Loaded by both the browser (via <script>) and the Node server (via require),
   so the server never trusts a price sent by the client.

   Prices are in INR (whole rupees). Razorpay charges in paise (× 100).
   download = the file/link delivered to the buyer after a verified payment.
   Keep real download URLs out of this file if it's public — see server.js.
   ========================================================================== */

(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = data;              // Node
  } else {
    root.CATALOG = data;                // Browser -> window.CATALOG
  }
})(typeof self !== "undefined" ? self : this, function () {

  const PRODUCTS = [
    { id: "crm-notion",   tag: "Notion / CRM",  name: "NuCRM Notion Template",          price: 999,  blurb: "A full sales CRM in Notion: pipeline stages, lead scoring formulas, activity log and dashboards." },
    { id: "outreach-pb",  tag: "Playbook",      name: "Multichannel Outreach Playbook", price: 799,  blurb: "The exact email + WhatsApp sequences behind 3.2x reply rates, with copy templates and cadence maps." },
    { id: "revops-sheet", tag: "Spreadsheet",   name: "RevOps Forecast Model",          price: 1299, blurb: "A plug-and-play pipeline forecast + quota model. Enter deals, get a defensible number." },
    { id: "ai-crm-book",  tag: "E-book",        name: "The AI Revenue Stack (2026)",    price: 499,  blurb: "120-page field guide on sequencing AI across sales, marketing and support without six disconnected pilots." },
    { id: "wa-course",    tag: "Course",        name: "WhatsApp Business API Course",    price: 2499, blurb: "6 hours of video: templates, opt-in, quality ratings and pricing — never get a number throttled again." },
    { id: "speed-lead",   tag: "Playbook",      name: "Speed-to-Lead Automation Kit",   price: 699,  blurb: "Routing rules, SLA design and the automations that make sub-minute first touch normal." },
  ];

  const BUNDLES = [
    { id: "starter",    name: "Starter Bundle",    price: 1599, includes: ["crm-notion", "outreach-pb"],                 save: "Save ₹199" },
    { id: "revops",     name: "RevOps Bundle",     price: 2299, includes: ["revops-sheet", "speed-lead", "ai-crm-book"], save: "Save ₹198" },
    { id: "everything", name: "Everything Bundle", price: 4999, includes: PRODUCTS.map(p => p.id),                       save: "Save ₹1794" },
  ];

  // Look up any purchasable item (product or bundle) by id.
  function findItem(id) {
    return PRODUCTS.find(p => p.id === id) || BUNDLES.find(b => b.id === id) || null;
  }

  // Server-trusted total (in whole rupees) for a list of item ids.
  // Ignores unknown ids so a tampered cart can't inject arbitrary prices.
  function totalFor(ids) {
    return (ids || []).reduce((sum, id) => {
      const it = findItem(id);
      return sum + (it ? it.price : 0);
    }, 0);
  }

  return { PRODUCTS, BUNDLES, findItem, totalFor, CURRENCY: "INR" };
});
