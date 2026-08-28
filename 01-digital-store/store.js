/* Abetworks Store — cart + Razorpay checkout (vanilla JS, no build step).
   Catalog/prices come from window.CATALOG (catalog.js), which the server also
   uses — so the browser and server agree on what exists, and the server prices
   every order itself. */

const { PRODUCTS, BUNDLES, findItem } = window.CATALOG;

const money = n => "₹" + Number(n).toLocaleString("en-IN");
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
    const items = b.includes.map(id => findItem(id)?.name).filter(Boolean);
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
function saveCart() { localStorage.setItem("cart", JSON.stringify(cart)); }
function addToCart(id) { cart.push(id); saveCart(); updateCart(); openCart(); }
function removeFromCart(idx) { cart.splice(idx, 1); saveCart(); updateCart(); }
function cartTotal() { return cart.reduce((s, id) => s + (findItem(id)?.price || 0), 0); }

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
  document.getElementById("cart-total").textContent = money(cartTotal());
}

/* ---------- drawer ---------- */
const drawer = document.getElementById("cart-drawer");
function openCart() { drawer.classList.add("open"); }
function closeCart() { drawer.classList.remove("open"); }

/* ---------- checkout (Razorpay) ---------- */
let RZP_CONFIG = { configured: false, keyId: null, currency: "INR" };

async function loadConfig() {
  try {
    const r = await fetch("/api/config");
    if (r.ok) RZP_CONFIG = await r.json();
  } catch (_) { /* running as static files without the server */ }
}

function setCheckoutBusy(busy) {
  const btn = document.getElementById("checkout-btn");
  btn.disabled = busy;
  btn.textContent = busy ? "Processing…" : "Checkout";
}

async function checkout() {
  if (!cart.length) return alert("Your cart is empty.");

  if (!RZP_CONFIG.configured || typeof Razorpay === "undefined") {
    return alert(
      "Payments aren't configured yet.\n\n" +
      "Run the Node server (npm start) with your Razorpay keys in .env, " +
      "then open the site through it (http://localhost:3000)."
    );
  }

  setCheckoutBusy(true);
  try {
    // 1) Ask the server to create an order (server prices the cart).
    const orderRes = await fetch("/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: cart }),
    });
    const order = await orderRes.json();
    if (!orderRes.ok) throw new Error(order.error || "Could not create order.");

    // 2) Open Razorpay Checkout.
    const rzp = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Abetworks Store",
      description: `${cart.length} item(s)`,
      order_id: order.orderId,
      theme: { color: "#2f5fff" },
      handler: async function (response) {
        // 3) Verify the payment on the server, then reveal downloads.
        const verifyRes = await fetch("/api/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...response, items: cart }),
        });
        const result = await verifyRes.json();
        if (verifyRes.ok && result.verified) {
          showSuccess(result);
        } else {
          alert("Payment could not be verified. If you were charged, contact support with your payment ID.");
        }
      },
      modal: { ondismiss: () => setCheckoutBusy(false) },
    });
    rzp.on("payment.failed", () => {
      setCheckoutBusy(false);
      alert("Payment failed. No charge was made. Please try again.");
    });
    rzp.open();
    setCheckoutBusy(false);
  } catch (err) {
    console.error(err);
    alert(err.message || "Something went wrong starting checkout.");
    setCheckoutBusy(false);
  }
}

/* ---------- success state ---------- */
function showSuccess(result) {
  cart = []; saveCart(); updateCart();
  const links = (result.downloads || []).map(d =>
    d.url
      ? `<li><a href="${d.url}" target="_blank" rel="noopener">${d.name}</a></li>`
      : `<li>${d.name} — <span class="badge-note">download link not set yet</span></li>`
  ).join("");
  document.getElementById("cart-items").innerHTML = `
    <div style="padding:16px 0">
      <div style="font-size:30px">✅</div>
      <h3 style="margin:6px 0">Payment successful</h3>
      <p class="badge-note">Payment ID: ${result.paymentId}</p>
      <p style="margin:12px 0 6px"><strong>Your downloads</strong></p>
      <ul style="margin:0; padding-left:18px; line-height:1.9">${links}</ul>
    </div>`;
  document.getElementById("cart-total").textContent = money(0);
}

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
document.getElementById("checkout-btn").addEventListener("click", checkout);

document.getElementById("year").textContent = new Date().getFullYear();
renderProducts(); renderBundles(); updateCart(); loadConfig();
