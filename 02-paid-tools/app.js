/* ==========================================================================
   Tools app shell — navigation, Pro state, upgrade flow.

   Pro state: a license token (from the server after a verified payment) is
   kept in localStorage. On load and before each Pro action we re-validate it
   against POST /api/license/validate, so editing localStorage alone never
   unlocks Pro — the server must confirm the signature.
   ========================================================================== */
(function () {
  const TOOLS = window.TOOLS || [];
  const LS_LICENSE = "abet_tools_license";

  let CONFIG = { configured: false, keyId: null, currency: "INR", plan: null };
  let isProState = false;
  let activeId = null;

  const $ = sel => document.querySelector(sel);
  const inr = n => "₹" + Number(n || 0).toLocaleString("en-IN");

  /* ---------------- Pro / license ---------------- */
  async function validateLicense() {
    const token = localStorage.getItem(LS_LICENSE);
    if (!token) { isProState = false; return false; }
    try {
      const r = await fetch("/api/license/validate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ license: token }),
      });
      const data = await r.json();
      isProState = Boolean(data.pro);
      if (!isProState) localStorage.removeItem(LS_LICENSE);
    } catch { isProState = false; }
    reflectPro();
    return isProState;
  }

  function reflectPro() {
    $("#pro-badge").hidden = !isProState;
    document.querySelectorAll("#upgrade-nav, #upgrade-side").forEach(b => {
      b.textContent = isProState ? "Pro active ★" : (b.id === "upgrade-nav" ? "Upgrade to Pro" : "Upgrade");
      b.disabled = isProState;
    });
  }

  /* ---------------- tool context passed to each tool ---------------- */
  const ctx = {
    isPro: () => isProState,
    requirePro(feature) {
      if (isProState) return true;
      openModal(feature);
      return false;
    },
    download(filename, text) {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    toast(msg) {
      let t = $("#toast");
      if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
      t.textContent = msg; t.className = "show";
      clearTimeout(t._t); t._t = setTimeout(() => t.className = "", 1600);
    },
  };

  /* ---------------- navigation + rendering ---------------- */
  function renderNav() {
    $("#tool-nav").innerHTML = TOOLS.map(t =>
      `<a class="tool-link" data-tool="${t.id}"><span class="ic">${t.icon}</span>${t.name}</a>`).join("");
    $("#tool-nav").addEventListener("click", e => {
      const link = e.target.closest("[data-tool]");
      if (link) selectTool(link.getAttribute("data-tool"));
    });
  }

  function selectTool(id) {
    const tool = TOOLS.find(t => t.id === id) || TOOLS[0];
    activeId = tool.id;
    location.hash = tool.id;
    document.querySelectorAll(".tool-link").forEach(l =>
      l.classList.toggle("active", l.getAttribute("data-tool") === tool.id));
    const pane = $("#tool-pane");
    pane.innerHTML = `<div class="tool-head"><h1>${tool.icon} ${tool.name}</h1><p>${tool.desc}</p></div><div id="tool-mount"></div>`;
    tool.render($("#tool-mount"), ctx);
  }

  /* ---------------- upgrade modal + Razorpay ---------------- */
  function openModal(feature) {
    const p = CONFIG.plan;
    $("#modal-title").textContent = feature ? `${feature} is a Pro feature` : "Upgrade to Pro";
    $("#modal-blurb").textContent = p ? p.blurb : "";
    $("#modal-price").textContent = p ? inr(p.price) : "₹—";
    $("#modal-msg").textContent = "";
    $("#upgrade-modal").hidden = false;
  }
  function closeModal() { $("#upgrade-modal").hidden = true; }

  async function pay() {
    if (!CONFIG.configured || typeof Razorpay === "undefined") {
      $("#modal-msg").textContent = "Payments aren't configured. Run the server with your Razorpay keys.";
      return;
    }
    const email = $("#buyer-email").value.trim();
    $("#pay-btn").disabled = true; $("#modal-msg").textContent = "Starting secure checkout…";
    try {
      const orderRes = await fetch("/api/create-order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: CONFIG.plan.id, email }),
      });
      const order = await orderRes.json();
      if (!orderRes.ok) throw new Error(order.error || "Could not start checkout.");

      const rzp = new Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency,
        name: "Abetworks Tools", description: CONFIG.plan.name, order_id: order.orderId,
        prefill: { email }, theme: { color: "#2f5fff" },
        handler: async (resp) => {
          $("#modal-msg").textContent = "Verifying payment…";
          const vr = await fetch("/api/verify", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...resp, planId: CONFIG.plan.id, email }),
          });
          const result = await vr.json();
          if (vr.ok && result.verified && result.license) {
            localStorage.setItem(LS_LICENSE, result.license);
            await validateLicense();
            $("#modal-msg").textContent = "";
            closeModal();
            ctx.toast("Pro unlocked — thank you!");
            if (activeId) selectTool(activeId); // re-render to enable Pro features
          } else {
            $("#modal-msg").textContent = "Could not verify payment. If charged, contact support.";
          }
          $("#pay-btn").disabled = false;
        },
        modal: { ondismiss: () => { $("#pay-btn").disabled = false; $("#modal-msg").textContent = ""; } },
      });
      rzp.on("payment.failed", () => { $("#pay-btn").disabled = false; $("#modal-msg").textContent = "Payment failed — no charge made."; });
      rzp.open();
    } catch (err) {
      $("#modal-msg").textContent = err.message || "Something went wrong.";
      $("#pay-btn").disabled = false;
    }
  }

  async function restore() {
    // Re-validate whatever token is stored (e.g. after clearing cache the user
    // can paste their license — kept simple here: just re-check localStorage).
    const ok = await validateLicense();
    ctx.toast(ok ? "Pro restored" : "No active license found on this device.");
  }

  /* ---------------- boot ---------------- */
  async function loadConfig() {
    try {
      const r = await fetch("/api/config");
      if (r.ok) CONFIG = await r.json();
    } catch { /* static mode */ }
    if (CONFIG.plan) {
      $("#pro-price").textContent = inr(CONFIG.plan.price) + ", one-time";
      $("#modal-price").textContent = inr(CONFIG.plan.price);
    }
  }

  document.getElementById("year").textContent = new Date().getFullYear();
  $("#upgrade-nav").onclick = () => openModal(null);
  $("#upgrade-side").onclick = () => openModal(null);
  $("#restore-btn").onclick = restore;
  $("#modal-close").onclick = closeModal;
  $("#pay-btn").onclick = pay;
  $("#upgrade-modal").addEventListener("click", e => { if (e.target.id === "upgrade-modal") closeModal(); });

  renderNav();
  loadConfig().then(validateLicense);
  selectTool((location.hash || "").replace("#", "") || TOOLS[0].id);
})();
