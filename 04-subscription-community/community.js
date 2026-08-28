/* The RevOps Brief — free signup + paid membership gating (demo)
   In production, wire signup to your email platform (ConvertKit, Beehiiv,
   Substack) and membership to Stripe/Razorpay/Memberful. */

const $ = id => document.getElementById(id);

// --- Free digest signup ---
$("free-form").addEventListener("submit", e => {
  e.preventDefault();
  const email = $("free-email").value.trim();
  if (!email) return;
  // In production: POST to your newsletter API.
  const list = JSON.parse(localStorage.getItem("subscribers") || "[]");
  if (!list.includes(email)) { list.push(email); localStorage.setItem("subscribers", JSON.stringify(list)); }
  $("free-msg").textContent = `You're on the list — welcome, ${email}. (Demo: connect your email platform to send for real.)`;
  $("free-form").reset();
});

// --- Membership state (demo via localStorage) ---
const isMember = () => localStorage.getItem("member") === "true";

function renderMembersArea() {
  const member = isMember();
  $("locked").style.display   = member ? "none" : "flex";
  $("unlocked").style.display = member ? "grid" : "none";
  $("signout-btn").style.display = member ? "inline" : "none";
}

// Plan buttons -> checkout (placeholder)
document.querySelectorAll("[data-plan]").forEach(btn => {
  btn.addEventListener("click", () => {
    const plan = btn.getAttribute("data-plan");
    if (plan === "free") { document.querySelector(".signup input").focus(); window.scrollTo({top:0, behavior:"smooth"}); return; }
    // In production: redirect to Stripe/Razorpay checkout for this plan.
    const go = confirm(`Start the ${plan} membership?\n\n(Demo: OK simulates a successful subscription and unlocks the members area.)`);
    if (go) { localStorage.setItem("member", "true"); renderMembersArea(); document.getElementById("members").scrollIntoView({behavior:"smooth"}); }
  });
});

$("signin-btn").addEventListener("click", () => {
  // In production: real auth. Demo just checks the flag / simulates login.
  if (isMember()) { renderMembersArea(); }
  else if (confirm("No active membership found.\n\n(Demo: OK simulates signing in as a member.)")) {
    localStorage.setItem("member", "true"); renderMembersArea();
  }
});

$("signout-btn").addEventListener("click", () => { localStorage.removeItem("member"); renderMembersArea(); });

$("year").textContent = new Date().getFullYear();
renderMembersArea();
