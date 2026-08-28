/* ==========================================================================
   Tools registry. Each tool = { id, name, icon, desc, render(el, ctx) }.
   ctx = { isPro(), requirePro(featureName), download(filename, text), toast() }
   Free features always work. Pro features call ctx.requirePro(...) which either
   proceeds (if licensed) or opens the upgrade modal and returns false.
   ========================================================================== */

window.TOOLS = (function () {
  const h = (html) => html; // tag for readability

  /* ---------- helpers shared by tools ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const $ = (root, sel) => root.querySelector(sel);
  const $$ = (root, sel) => Array.from(root.querySelectorAll(sel));

  /* ======================================================================
     1) UTM LINK BUILDER
     Free: build one URL. Pro: batch build + CSV export + saved presets.
     ====================================================================== */
  const utm = {
    id: "utm", name: "UTM Link Builder", icon: "🔗",
    desc: "Build clean, consistent campaign tracking URLs.",
    render(el, ctx) {
      el.innerHTML = h(`
        <div class="tool-body">
          <div class="field-grid">
            <label class="fld">Website URL<input id="u-url" placeholder="https://abetworks.in/pricing"></label>
            <label class="fld">Campaign source (utm_source)<input id="u-source" placeholder="newsletter"></label>
            <label class="fld">Medium (utm_medium)<input id="u-medium" placeholder="email"></label>
            <label class="fld">Campaign name (utm_campaign)<input id="u-campaign" placeholder="aug_launch"></label>
            <label class="fld">Term (utm_term) <span class="badge-note">optional</span><input id="u-term" placeholder="ai crm"></label>
            <label class="fld">Content (utm_content) <span class="badge-note">optional</span><input id="u-content" placeholder="hero_button"></label>
          </div>
          <div>
            <div class="out-box" id="u-out">Your tracked URL will appear here…</div>
            <div class="row-actions" style="margin-top:12px">
              <button class="btn btn-primary" id="u-build">Build URL</button>
              <button class="btn btn-ghost" id="u-copy">Copy</button>
            </div>
          </div>

          <hr style="border:none;border-top:1px solid var(--line);margin:6px 0">
          <div>
            <strong>Batch builder <span class="pro-tag">Pro</span></strong>
            <p class="pro-note">Paste one base URL per line — build all at once and export a CSV.</p>
            <label class="fld">Base URLs (one per line)<textarea id="u-batch" placeholder="https://abetworks.in/a&#10;https://abetworks.in/b"></textarea></label>
            <div class="row-actions">
              <button class="btn btn-ghost" id="u-batch-build">Build batch</button>
              <button class="btn btn-ghost" id="u-batch-csv">⬇ Export CSV</button>
            </div>
            <div class="out-box light" id="u-batch-out" style="margin-top:12px;display:none"></div>
          </div>
        </div>`);

      const build = (base) => {
        let url;
        try { url = new URL(base.trim()); } catch { return null; }
        const map = { utm_source:"u-source", utm_medium:"u-medium", utm_campaign:"u-campaign", utm_term:"u-term", utm_content:"u-content" };
        for (const [k, id] of Object.entries(map)) {
          const v = $(el, "#" + id).value.trim();
          if (v) url.searchParams.set(k, v);
        }
        return url.toString();
      };

      $(el, "#u-build").onclick = () => {
        const out = build($(el, "#u-url").value);
        $(el, "#u-out").textContent = out || "⚠ Enter a valid URL (including https://).";
      };
      $(el, "#u-copy").onclick = () => {
        const t = $(el, "#u-out").textContent;
        if (t && t.startsWith("http")) { navigator.clipboard?.writeText(t); ctx.toast("Copied"); }
      };

      const runBatch = () => {
        const lines = $(el, "#u-batch").value.split("\n").map(s => s.trim()).filter(Boolean);
        const rows = lines.map(b => ({ base: b, url: build(b) })).filter(r => r.url);
        $(el, "#u-batch-out").style.display = rows.length ? "block" : "none";
        $(el, "#u-batch-out").textContent = rows.map(r => r.url).join("\n") || "No valid URLs.";
        return rows;
      };
      $(el, "#u-batch-build").onclick = () => { if (ctx.requirePro("Batch UTM building")) runBatch(); };
      $(el, "#u-batch-csv").onclick = () => {
        if (!ctx.requirePro("CSV export")) return;
        const rows = runBatch();
        if (!rows.length) return ctx.toast("Nothing to export");
        const csv = "base_url,tracked_url\n" + rows.map(r => `"${r.base}","${r.url}"`).join("\n");
        ctx.download("utm-links.csv", csv);
      };
    }
  };

  /* ======================================================================
     2) CONSOLIDATION ROI CALCULATOR
     Free: on-screen result. Pro: CSV export of the breakdown.
     ====================================================================== */
  const roi = {
    id: "roi", name: "Consolidation ROI", icon: "📊",
    desc: "Model the savings of moving from many point tools to one platform.",
    render(el, ctx) {
      el.innerHTML = h(`
        <div class="tool-body two-col">
          <div class="card">
            <label class="fld">Seats<input type="number" id="r-seats" value="25" min="1"></label>
            <label class="fld">Current cost / seat / month (₹)<input type="number" id="r-per" value="2400" min="0"></label>
            <label class="fld">Target cost / seat / month (₹)<input type="number" id="r-target" value="1100" min="0"></label>
            <label class="fld">Ops hours lost weekly to integrations<input type="number" id="r-ops" value="19" min="0"></label>
            <label class="fld">Blended hourly cost (₹)<input type="number" id="r-rate" value="600" min="0"></label>
          </div>
          <div class="card" style="background:var(--brand-soft);border-color:#d5deff">
            <h3 class="mt-0">Result</h3>
            <div class="result-row"><span>Current annual spend</span><strong id="r-cur">—</strong></div>
            <div class="result-row"><span>Platform annual spend</span><strong id="r-tar">—</strong></div>
            <div class="result-row"><span>Ops time recovered / yr</span><strong id="r-opsv">—</strong></div>
            <hr style="border:none;border-top:1px solid #cdd8ff;margin:12px 0">
            <div class="result-row big"><span>Annual saving</span><strong id="r-total">—</strong></div>
            <button class="btn btn-primary" id="r-calc" style="width:100%;margin-top:14px">Calculate</button>
            <button class="btn btn-ghost" id="r-csv" style="width:100%;margin-top:10px">⬇ Export CSV <span class="pro-tag">Pro</span></button>
          </div>
        </div>`);
      const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
      const calc = () => {
        const g = id => +$(el, id).value || 0;
        const seats=g("#r-seats"), per=g("#r-per"), tar=g("#r-target"), ops=g("#r-ops"), rate=g("#r-rate");
        const cur=seats*per*12, tarA=seats*tar*12, opsA=ops*52*rate, total=(cur-tarA)+opsA;
        $(el,"#r-cur").textContent=inr(cur); $(el,"#r-tar").textContent=inr(tarA);
        $(el,"#r-opsv").textContent=inr(opsA); $(el,"#r-total").textContent=inr(total);
        return {seats,cur,tarA,opsA,total};
      };
      $(el,"#r-calc").onclick = calc;
      $(el,"#r-csv").onclick = () => {
        if (!ctx.requirePro("CSV export")) return;
        const d = calc();
        const csv = `metric,value_inr\nseats,${d.seats}\ncurrent_annual,${Math.round(d.cur)}\nplatform_annual,${Math.round(d.tarA)}\nops_recovered_annual,${Math.round(d.opsA)}\nannual_saving,${Math.round(d.total)}\n`;
        ctx.download("consolidation-roi.csv", csv);
      };
      calc();
    }
  };

  /* ======================================================================
     3) CSV CLEANER
     Free: clean up to 50 rows on screen. Pro: unlimited + download.
     ====================================================================== */
  const csv = {
    id: "csv", name: "CSV Cleaner", icon: "🧹",
    desc: "Trim whitespace, drop empty rows and remove duplicates.",
    render(el, ctx) {
      el.innerHTML = h(`
        <div class="tool-body">
          <label class="fld">Paste CSV<textarea id="c-in" placeholder="name,email&#10; Rohit , rohit@x.com &#10;Rohit,rohit@x.com&#10;,,"></textarea></label>
          <div class="field-grid">
            <label class="fld"><input type="checkbox" id="c-trim" checked> Trim whitespace in each cell</label>
            <label class="fld"><input type="checkbox" id="c-empty" checked> Remove fully-empty rows</label>
            <label class="fld"><input type="checkbox" id="c-dupe" checked> Remove duplicate rows</label>
            <label class="fld"><input type="checkbox" id="c-lower"> Lowercase all cells</label>
          </div>
          <div class="row-actions">
            <button class="btn btn-primary" id="c-run">Clean</button>
            <button class="btn btn-ghost" id="c-dl">⬇ Download cleaned CSV <span class="pro-tag">Pro</span></button>
            <span class="count-pill" id="c-count"></span>
          </div>
          <div class="out-box light" id="c-out" style="display:none;max-height:320px;overflow:auto"></div>
        </div>`);
      const FREE_LIMIT = 50;
      const parse = (text) => text.split(/\r?\n/).map(line => line.split(","));
      const clean = () => {
        let rows = parse($(el,"#c-in").value);
        const trim=$(el,"#c-trim").checked, dropEmpty=$(el,"#c-empty").checked, dedupe=$(el,"#c-dupe").checked, lower=$(el,"#c-lower").checked;
        if (trim) rows = rows.map(r => r.map(c => c.trim()));
        if (lower) rows = rows.map(r => r.map(c => c.toLowerCase()));
        if (dropEmpty) rows = rows.filter(r => r.some(c => c !== ""));
        if (dedupe) { const seen=new Set(); rows = rows.filter(r => { const k=r.join("\u0001"); if(seen.has(k))return false; seen.add(k); return true; }); }
        return rows;
      };
      const toCsv = rows => rows.map(r => r.map(c => /[",\n]/.test(c) ? `"${c.replace(/"/g,'""')}"` : c).join(",")).join("\n");
      const showRun = () => {
        const rows = clean();
        const limited = rows.slice(0, FREE_LIMIT);
        const capped = !ctx.isPro() && rows.length > FREE_LIMIT;
        $(el,"#c-out").style.display = "block";
        $(el,"#c-out").textContent = toCsv(capped ? limited : rows) + (capped ? `\n… ${rows.length - FREE_LIMIT} more rows — upgrade to Pro for unlimited.` : "");
        $(el,"#c-count").textContent = `${rows.length} rows after cleaning` + (capped ? ` (showing first ${FREE_LIMIT})` : "");
        return rows;
      };
      $(el,"#c-run").onclick = showRun;
      $(el,"#c-dl").onclick = () => {
        if (!ctx.requirePro("Download cleaned CSV")) return;
        const rows = clean();
        if (!rows.length) return ctx.toast("Nothing to download");
        ctx.download("cleaned.csv", toCsv(rows));
      };
    }
  };

  /* ======================================================================
     4) EMAIL SIGNATURE GENERATOR
     Free: live preview. Pro: copy/export HTML + remove promo line.
     ====================================================================== */
  const sig = {
    id: "sig", name: "Email Signature", icon: "✉️",
    desc: "Generate a clean, copy-ready HTML email signature.",
    render(el, ctx) {
      el.innerHTML = h(`
        <div class="tool-body two-col">
          <div class="card">
            <label class="fld">Full name<input id="s-name" value="Rohit Kulkarni"></label>
            <label class="fld">Title<input id="s-title" value="Co-founder & CEO"></label>
            <label class="fld">Company<input id="s-co" value="Abetworks"></label>
            <label class="fld">Phone<input id="s-phone" value="+91 98xxxxxx"></label>
            <label class="fld">Email<input id="s-email" value="rohit@abetworks.in"></label>
            <label class="fld">Website<input id="s-web" value="https://abetworks.in"></label>
            <label class="fld">Accent colour<input type="color" id="s-color" value="#2f5fff"></label>
          </div>
          <div>
            <div class="sig-preview" id="s-preview"></div>
            <div class="row-actions" style="margin-top:12px">
              <button class="btn btn-primary" id="s-copy">Copy HTML <span class="pro-tag">Pro</span></button>
              <button class="btn btn-ghost" id="s-dl">⬇ Download .html <span class="pro-tag">Pro</span></button>
            </div>
          </div>
        </div>`);
      const g = id => esc($(el, id).value);
      const buildHtml = (promo) => {
        const color = $(el,"#s-color").value;
        return `<table cellpadding="0" cellspacing="0" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#0e1420;line-height:1.5">
  <tr><td><strong style="font-size:15px">${g("#s-name")}</strong></td></tr>
  <tr><td style="color:#3a4256">${g("#s-title")} · <span style="color:${color};font-weight:bold">${g("#s-co")}</span></td></tr>
  <tr><td style="padding-top:6px">${g("#s-phone")} · <a href="mailto:${g("#s-email")}" style="color:${color}">${g("#s-email")}</a></td></tr>
  <tr><td><a href="${g("#s-web")}" style="color:${color}">${g("#s-web")}</a></td></tr>${promo ? `
  <tr><td style="padding-top:6px;color:#9aa2b1;font-size:11px">Made with Abetworks Tools</td></tr>` : ""}
</table>`;
      };
      const refresh = () => { $(el,"#s-preview").innerHTML = buildHtml(!ctx.isPro()); };
      $$(el, "input").forEach(i => i.addEventListener("input", refresh));
      $(el,"#s-copy").onclick = () => {
        if (!ctx.requirePro("Copy signature HTML")) return;
        navigator.clipboard?.writeText(buildHtml(false)); ctx.toast("HTML copied");
      };
      $(el,"#s-dl").onclick = () => {
        if (!ctx.requirePro("Download signature")) return;
        ctx.download("email-signature.html", buildHtml(false));
      };
      refresh();
    }
  };

  /* ======================================================================
     5) SLUGIFY / CASE CONVERTER  — fully free utility
     ====================================================================== */
  const slug = {
    id: "slug", name: "Slug & Case", icon: "🔤",
    desc: "Convert text to slugs and common cases. Free, unlimited.",
    render(el) {
      el.innerHTML = h(`
        <div class="tool-body">
          <label class="fld">Input text<textarea id="sl-in" placeholder="The AI Revenue Stack 2026!"></textarea></label>
          <div class="two-col">
            <div class="card"><div class="badge-note">slug</div><div class="out-box light" id="sl-slug"></div></div>
            <div class="card"><div class="badge-note">Title Case</div><div class="out-box light" id="sl-title"></div></div>
            <div class="card"><div class="badge-note">camelCase</div><div class="out-box light" id="sl-camel"></div></div>
            <div class="card"><div class="badge-note">CONSTANT_CASE</div><div class="out-box light" id="sl-const"></div></div>
          </div>
        </div>`);
      const words = s => s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean);
      const run = () => {
        const raw = $(el,"#sl-in").value; const w = words(raw);
        $(el,"#sl-slug").textContent = w.join("-");
        $(el,"#sl-title").textContent = raw.replace(/\w\S*/g, t => t.charAt(0).toUpperCase()+t.slice(1).toLowerCase());
        $(el,"#sl-camel").textContent = w.map((x,i)=> i? x.charAt(0).toUpperCase()+x.slice(1):x).join("");
        $(el,"#sl-const").textContent = w.map(x=>x.toUpperCase()).join("_");
      };
      $(el,"#sl-in").addEventListener("input", run); run();
    }
  };

  /* ======================================================================
     6) QR CODE GENERATOR (uses a lightweight inline QR encoder)
     Free: on-screen QR. Pro: high-res PNG download.
     ====================================================================== */
  const qr = {
    id: "qr", name: "QR Code", icon: "▦",
    desc: "Turn a URL or text into a QR code.",
    render(el, ctx) {
      el.innerHTML = h(`
        <div class="tool-body two-col">
          <div class="card">
            <label class="fld">Text or URL<textarea id="q-in" placeholder="https://abetworks.in">https://abetworks.in</textarea></label>
            <label class="fld">Size (px)<input type="number" id="q-size" value="240" min="80" max="1024"></label>
            <div class="row-actions">
              <button class="btn btn-primary" id="q-gen">Generate</button>
              <button class="btn btn-ghost" id="q-dl">⬇ Download PNG <span class="pro-tag">Pro</span></button>
            </div>
          </div>
          <div class="qr-wrap"><canvas id="q-canvas" width="240" height="240"></canvas></div>
        </div>`);
      const gen = () => {
        const text = $(el,"#q-in").value || " ";
        const size = Math.max(80, Math.min(1024, +$(el,"#q-size").value || 240));
        const canvas = $(el,"#q-canvas");
        window.QR.render(canvas, text, size);
      };
      $(el,"#q-gen").onclick = gen;
      $(el,"#q-dl").onclick = () => {
        if (!ctx.requirePro("QR PNG download")) return;
        const url = $(el,"#q-canvas").toDataURL("image/png");
        const a = document.createElement("a"); a.href = url; a.download = "qr.png"; a.click();
      };
      gen();
    }
  };

  return [utm, roi, csv, sig, slug, qr];
})();
