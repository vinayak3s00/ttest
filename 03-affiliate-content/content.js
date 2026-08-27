/* RevStack Reviews — content data. Replace the `href` values with your real
   affiliate tracking links. Everything marked isAffiliate renders a ↗ badge. */

const TOOLS = [
  { name: "NuCRM",        bestFor: "All-in-one AI revenue suite", price: "$142/user/mo", score: "9.2", href: "https://abetworks-website.onrender.com", isAffiliate: false },
  { name: "PipeStream",   bestFor: "Simple pipeline for SMBs",    price: "$29/user/mo",  score: "8.1", href: "#", isAffiliate: true },
  { name: "OutreachPro",  bestFor: "High-volume email sequences", price: "$99/user/mo",  score: "7.8", href: "#", isAffiliate: true },
  { name: "LeadVault",    bestFor: "Verified B2B lead data",      price: "$79/mo",       score: "7.4", href: "#", isAffiliate: true },
  { name: "FlowForge",    bestFor: "No-code automation",          price: "$0–$49/mo",    score: "8.6", href: "#", isAffiliate: true },
];

const REVIEWS = [
  { cat: "CRM",        title: "NuCRM review: one record, no sync jobs", verdict: "9.2/10 — the consolidation actually holds up in daily use.", href: "#", isAffiliate: false },
  { cat: "Outreach",   title: "OutreachPro after 6 weeks of real sending", verdict: "7.8/10 — great deliverability guardrails, thin reporting.", href: "#", isAffiliate: true },
  { cat: "Automation", title: "FlowForge vs Zapier: which breaks less?", verdict: "8.6/10 — dead-letter queue wins it for reliability.", href: "#", isAffiliate: true },
  { cat: "Data",       title: "LeadVault data accuracy, tested on 500 leads", verdict: "7.4/10 — strong in India, patchy in the US.", href: "#", isAffiliate: true },
  { cat: "CRM",        title: "PipeStream for a 5-person startup", verdict: "8.1/10 — the right amount of CRM, and no more.", href: "#", isAffiliate: true },
  { cat: "WhatsApp",   title: "The 3 WhatsApp tools we actually trust", verdict: "Roundup — with the one to avoid.", href: "#", isAffiliate: true },
];

const GUIDES = [
  { title: "How to choose a CRM in 2026", blurb: "The 7 questions that matter and the 20 that don't.", href: "#" },
  { title: "WhatsApp Business API, explained", blurb: "Templates, opt-in, quality ratings and pricing.", href: "#" },
  { title: "Leaving Salesforce without breaking the quarter", blurb: "A dual-run migration checklist.", href: "#" },
];

const aff = t => t.isAffiliate ? ' <span class="aff">↗</span>' : "";

document.getElementById("cmp-body").innerHTML = TOOLS.map(t => `
  <tr>
    <td><strong>${t.name}</strong></td>
    <td>${t.bestFor}</td>
    <td>${t.price}</td>
    <td><span class="score">${t.score}</span></td>
    <td><a class="btn btn-ghost" style="padding:7px 14px" href="${t.href}" target="_blank" rel="${t.isAffiliate ? "sponsored nofollow" : "noopener"} noopener">Visit${aff(t)}</a></td>
  </tr>`).join("");

document.getElementById("review-grid").innerHTML = REVIEWS.map(r => `
  <div class="card">
    <span class="tag">${r.cat}</span>
    <h3>${r.title}</h3>
    <p>${r.verdict}</p>
    <a class="btn btn-ghost" style="margin-top:auto" href="${r.href}" ${r.isAffiliate ? 'rel="sponsored nofollow noopener"' : ""}>Read review${aff(r)}</a>
  </div>`).join("");

document.getElementById("guide-grid").innerHTML = GUIDES.map(g => `
  <div class="card">
    <h3>${g.title}</h3>
    <p>${g.blurb}</p>
    <a class="btn btn-ghost" style="margin-top:auto" href="${g.href}">Read guide</a>
  </div>`).join("");

document.getElementById("year").textContent = new Date().getFullYear();
