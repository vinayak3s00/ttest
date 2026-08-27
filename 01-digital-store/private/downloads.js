/* ==========================================================================
   Download links, keyed by product/bundle id.

   This file is required ONLY by server.js and is never sent to the browser,
   so real download URLs stay private until a payment is verified.

   Replace the placeholder URLs with your real, ideally signed/expiring links
   (e.g. an S3 pre-signed URL, a Google Drive share link, or a gated route).
   For bundles, list the combined asset or repeat the individual files.
   ========================================================================== */

module.exports = {
  // Products
  "crm-notion":   "https://example.com/downloads/nucrm-notion-template",
  "outreach-pb":  "https://example.com/downloads/multichannel-outreach-playbook.pdf",
  "revops-sheet": "https://example.com/downloads/revops-forecast-model.xlsx",
  "ai-crm-book":  "https://example.com/downloads/ai-revenue-stack-2026.pdf",
  "wa-course":    "https://example.com/downloads/whatsapp-business-api-course",
  "speed-lead":   "https://example.com/downloads/speed-to-lead-automation-kit.zip",

  // Bundles (point to a combined asset, or the buyer gets each item's link)
  "starter":      "https://example.com/downloads/starter-bundle.zip",
  "revops":       "https://example.com/downloads/revops-bundle.zip",
  "everything":   "https://example.com/downloads/everything-bundle.zip",
};
