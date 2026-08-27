/* Abetworks Store — data + cart logic (vanilla JS, no build step) */

const PRODUCTS = [
  { id: "crm-notion",   tag: "Notion / CRM",  name: "NuCRM Notion Template",        price: 39, blurb: "A full sales CRM in Notion: pipeline stages, lead scoring formulas, activity log and dashboards." },
  { id: "outreach-pb",  tag: "Playbook",      name: "Multichannel Outreach Playbook", price: 29, blurb: "The exact email + WhatsApp sequences behind 3.2x reply rates, with copy templates and cadence maps." },
  { id: "revops-sheet", tag: "Spreadsheet",   name: "RevOps Forecast Model",        price: 49, blurb: "A plug-and-play pipeline forecast + quota model. Enter deals, get a defensible number." },
  { id: "ai-crm-book",  tag: "E-book",        name: "The AI Revenue Stack (2026)",  price: 19, blurb: "120-page field guide on sequencing AI across sales, marketing and support without six disconnected pilots." },
  { id: "wa-course",    tag: "Course",        name: "WhatsApp Business API Course",  price: 89, blurb: "6 hours of video: templates, opt-in, quality ratings and pricing — never get a number throttled again." },
  { id: "speed-lead",   tag: "Playbook",      name: "Speed-to-Lead Automation Kit",  price: 24, blurb: "Routing rules, SLA design and the automations that make sub-minute first touch normal." },
];

const BUNDLES = [
  { id: "starter",   name: "Starter Bundle",   price: 69,  includes: ["crm-notion", "outreach-pb"],               save: "Save $9" },
  { id: "revops",    name: "RevOps Bundle",    price: 99,  includes: ["revops-sheet", "speed-lead", "ai-crm-book"], save: "Save $12" },
  { id: "everything",name: "Everything Bundle",price: 199, includes: PRODUCTS.map(p => p.id),                      save: "Save $50" },
];

const money = n => "$" + n;
let cart = JSON.parse(localStorage.getItem("cart") || "[]");

/* ---------- rendering ---------- */
function renderProducts() {
  document.getElementById("product-grid").innerHTML = PRODUCTS.map(p => `
    <div class="card">
      <span class="tag">${p.tag}</span>
      <h3>${p.name}</h3>
      <p>${p.blurb}</p>
      <div style="margin-top:auto; display:flex; align-items:center; justify-content:space-between; gap:10px">
        <span class="price">${money(p.price)}</span>
        <button class="btn btn-primary" data-add="${p.id}">Add to cart</button>
      </div>
    </div>`).join("");
}

function renderBundles() {
  document.getElementById("bundle-grid").innerHTML = BUNDLES.map(b => {
    const items = b.includes.map(id => PRODUCTS.find(p => p.id === id)?.name).filter(Boolean);
    return `
    <div class="card">
      <span class="tag">${b.save}</span>
      <h3>${b.name}</h3>
      <p>${items.map(i => "• " + i).join("<br>")}</p>
      <div style="margin-top:auto; display:flex; align-items:center; justify-content:space-between; gap:10px">
        <span class="price">${money(b.price)}</span>
        <button class="btn btn-primary" data-add="${b.id}">Add bundle</button>
      </div>
    </div>`;
  }).join("");
}

/* ---------- cart ---------- */
function findItem(id) {
  return PRODUCTS.find(p => p.id === id) || BUNDLES.find(b => b.id === id);
}
function saveCart() { localStorage.setItem("cart", JSON.stringify(cart)); }
function addToCart(id) { cart.push(id); saveCart(); updateCart(); openCart(); }
function removeFromCart(idx) { cart.splice(idx, 1); saveCart(); updateCart(); }

function updateCart() {
  document.getElementById("cart-count").textContent = cart.length;
  const itemsEl = document.getElementById("cart-items");
  if (!cart.length) { itemsEl.innerHTML = `<p class="badge-note" style="padding:16px 0">Your cart is empty.</p>`; }
  else {
    itemsEl.innerHTML = cart.map((id, i) => {
      const it = findItem(id);
      return `<div class="cart-row"><span>${it.name}</span><span>${money(it.price)} <button data-remove="${i}" class="linkbtn">✕</button></span></div>`;
    }).join("");
  }
  const total = cart.reduce((s, id) => s + (findItem(id)?.price || 0), 0);
  document.getElementById("cart-total").textContent = money(total);
}

/* ---------- drawer ---------- */
const drawer = document.getElementById("cart-drawer");
function openCart() { drawer.classList.add("open"); }
function closeCart() { drawer.classList.remove("open"); }

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const add = e.target.closest("[data-add]");
  if (add) return addToCart(add.getAttribute("data-add"));
  const rm = e.target.closest("[data-remove]");
  if (rm) return removeFromCart(+rm.getAttribute("data-remove"));
});
document.getElementById("cart-btn").addEventListener("click", e => { e.preventDefault(); openCart(); });
document.getElementById("cart-close").addEventListener("click", closeCart);
document.getElementById("cart-overlay").addEventListener("click", closeCart);
document.getElementById("checkout-btn").addEventListener("click", () => {
  if (!cart.length) return alert("Your cart is empty.");
  const total = cart.reduce((s, id) => s + (findItem(id)?.price || 0), 0);
  alert(`Demo checkout — ${cart.length} item(s), total ${money(total)}.\n\nConnect Stripe or Razorpay in store.js to accept real payments and deliver download links.`);
});

document.getElementById("year").textContent = new Date().getFullYear();
renderProducts(); renderBundles(); updateCart();
