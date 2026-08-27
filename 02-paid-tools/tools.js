/* Abetworks Tools — free calculator logic + Pro paywall pattern */

const $ = id => document.getElementById(id);
const money = n => "$" + Math.round(n).toLocaleString();

// Is the user "Pro"? In production this would come from your auth/billing.
const isPro = () => localStorage.getItem("pro") === "true";

function calculate() {
  const seats  = +$("seats").value || 0;
  const per    = +$("perseat").value || 0;
  const target = +$("target").value || 0;
  const opshrs = +$("opshrs").value || 0;
  const rate   = +$("rate").value || 0;

  const currentAnnual = seats * per * 12;
  const targetAnnual  = seats * target * 12;
  const opsAnnual     = opshrs * 52 * rate;               // ops time recovered valued in $
  const total         = (currentAnnual - targetAnnual) + opsAnnual;

  $("r-current").textContent = money(currentAnnual);
  $("r-target").textContent  = money(targetAnnual);
  $("r-ops").textContent     = money(opsAnnual);
  $("r-total").textContent   = money(total);
  return { seats, currentAnnual, targetAnnual, opsAnnual, total };
}

$("calc-btn").addEventListener("click", calculate);

// Export is a Pro (paywalled) feature
$("export-btn").addEventListener("click", () => {
  if (!isPro()) {
    return gate("PDF export is a Pro feature.");
  }
  const data = calculate();
  // In production: generate a real PDF/CSV server-side.
  alert(`Exporting report…\n\nSeats: ${data.seats}\nAnnual saving: ${money(data.total)}\n\n(Wire this to a PDF service when you go live.)`);
});

function gate(msg) {
  const go = confirm(`${msg}\n\nUpgrade to Pro for $12/mo to unlock exports, benchmarks and saved scenarios?\n\nOK = simulate upgrade (demo)`);
  if (go) { localStorage.setItem("pro", "true"); alert("You're now Pro (demo). Try the export again."); }
}

$("buy-pro").addEventListener("click", () => {
  // In production: redirect to Stripe/Razorpay checkout for the Pro plan.
  gate("Start your Pro subscription.");
});
$("buy-team").addEventListener("click", () => {
  window.location.href = "mailto:hello@abetworks.example?subject=Abetworks%20Tools%20Team%20plan";
});

$("year").textContent = new Date().getFullYear();
calculate(); // show an initial result
