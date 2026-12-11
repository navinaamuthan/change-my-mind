import { PROVIDERS, BYOK, loadSettings, saveSettings, clearKey, listModels, chat, extractJson, validateCard } from "./llm.js?v=5";
import { systemPrompt, userPrompt, criticPrompt, RUBRIC } from "./prompt.js?v=5";
import { BENCHMARKS, REFERENCE_CLASS } from "./benchmarks.js?v=5";
import { sampleSizeProportions, sampleSizeMeans, mdeForSampleSize, durationDays, brier, analyzeAB, powerAt, simulateExperiment, posteriorFromResult } from "./stats.js?v=5";
import { EXAMPLES } from "./examples.js?v=5";

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const fmt = (n) => (n == null || !isFinite(n) ? "—" : Math.round(n).toLocaleString());

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
function showTab(name) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== `tab-${name}`));
  if (name === "bets") renderBets();
}

// ---------- settings ----------
const dlg = $("#settings");
function fillSettings() {
  const s = loadSettings();
  const sel = $("#provider");
  sel.innerHTML = Object.entries(PROVIDERS).filter(([k]) => k !== "hosted" || PROVIDERS.hosted.chatUrl).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join("");
  sel.value = s.provider;
  $("#api-key").value = s.key;
  $("#proxy-url").value = s.proxyUrl;
  $("#model").value = s.model;
  syncProviderUi();
}
function syncProviderUi() {
  const p = PROVIDERS[$("#provider").value];
  const isProxy = $("#provider").value === "proxy";
  $("#key-wrap").hidden = isProxy || $("#provider").value === "hosted";
  $("#proxy-wrap").hidden = !isProxy;
  $("#api-key").placeholder = p.keyHint;
  $("#key-link").href = p.keyUrl || "#";
  $("#model").placeholder = p.defaultModel;
  refreshModels();
}
async function refreshModels() {
  const s = { ...loadSettings(), provider: $("#provider").value, key: $("#api-key").value.trim() };
  const dl = $("#model-list");
  dl.innerHTML = "";
  try {
    const ids = await listModels(s);
    dl.innerHTML = ids.map((id) => `<option value="${esc(id)}">`).join("");
  } catch { /* list is a convenience; typing a model id still works */ }
}
function readSettingsForm() {
  return {
    provider: $("#provider").value,
    key: $("#api-key").value.trim(),
    proxyUrl: $("#proxy-url").value.trim(),
    model: $("#model").value.trim(),
  };
}
$("#provider").addEventListener("change", syncProviderUi);
$("#api-key").addEventListener("change", refreshModels);
$("#open-settings").addEventListener("click", () => { fillSettings(); $("#test-result").textContent = ""; dlg.showModal(); });
$("#settings-form").addEventListener("submit", (e) => {
  if (e.submitter?.value === "save") saveSettings(readSettingsForm());
  updateModelLabel();
});
$("#forget-key").addEventListener("click", () => { clearKey(); $("#api-key").value = ""; $("#test-result").textContent = "Key removed from this browser."; updateModelLabel(); });
$("#test-model").addEventListener("click", async () => {
  const out = $("#test-result");
  out.innerHTML = `<span class="spinner"></span>Asking the model to reply "ok"…`;
  try {
    const r = await chat(readSettingsForm(), [{ role: "user", content: "Reply with the single word ok." }], { temperature: 0 });
    out.textContent = `Connected. ${r.model} replied: "${r.content.trim().slice(0, 40)}"`;
  } catch (e) { out.textContent = e.message; }
});
function updateModelLabel() {
  const s = loadSettings();
  if (s.provider === "hosted") {
    $("#model-label").textContent = `Powered by ${PROVIDERS.hosted.defaultModel}`;
    return;
  }
  const ready = s.provider === "proxy" ? !!s.proxyUrl : !!s.key;
  $("#model-label").innerHTML = ready
    ? `Using ${esc(s.model || PROVIDERS[s.provider].defaultModel)} via ${esc(PROVIDERS[s.provider].label)}`
    : `No model set. <a href="#" id="set-model">Add your key</a> or browse the worked examples.`;
  $("#set-model")?.addEventListener("click", (e) => { e.preventDefault(); $("#open-settings").click(); });
}

// ---------- design ----------
const CHIPS = [
  "Adding testimonials to the pricing page will increase sign-ups.",
  "A weekly digest email will bring dormant users back.",
  "Removing the free plan will increase paid conversions.",
  "Gamified streaks will improve day-30 retention.",
];
$("#chips").innerHTML = CHIPS.map((c) => `<button type="button">${esc(c)}</button>`).join("");
$("#chips").addEventListener("click", (e) => { if (e.target.tagName === "BUTTON") $("#opinion").value = e.target.textContent; });

$("#opinion-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const opinion = $("#opinion").value.trim();
  if (!opinion) return;
  const s = loadSettings();
  const status = $("#status");
  const go = $("#go");
  go.disabled = true;
  status.hidden = false;
  status.className = "status";
  status.innerHTML = `<span class="spinner"></span>Designing an experiment that could prove this wrong…`;
  $("#result").innerHTML = "";
  const t0 = performance.now();
  try {
    const messages = [{ role: "system", content: systemPrompt() }, { role: "user", content: userPrompt(opinion, $("#context").value) }];
    let r = await chat(s, messages);
    let card;
    try { card = validateCard(extractJson(r.content)); }
    catch (parseErr) {
      status.innerHTML = `<span class="spinner"></span>Reply wasn't valid JSON (${esc(parseErr.message)}). Asking the model to fix it…`;
      messages.push({ role: "assistant", content: r.content }, { role: "user", content: "That was not a single valid JSON object matching the schema. Reply again with only the JSON object." });
      r = await chat(s, messages, { temperature: 0 });
      card = validateCard(extractJson(r.content));
    }
    card.opinion = card.opinion || opinion;
    const meta = { model: r.model, usage: r.usage, seconds: ((performance.now() - t0) / 1000).toFixed(1), source: "model" };
    status.hidden = true;
    $("#result").append(renderCard(card, meta));
  } catch (err) {
    status.className = "status error";
    status.textContent = err.message;
  } finally {
    go.disabled = false;
  }
});

// ---------- card ----------
function renderCard(c, meta) {
  const el = document.createElement("article");
  el.className = "card";
  const bm = c.baseline?.benchmark_key && BENCHMARKS[c.baseline.benchmark_key];
  const isMean = c.primary_metric?.type === "mean";
  const baselineVal = bm ? bm.value : Number(c.baseline?.value);
  const list = (a) => (Array.isArray(a) && a.length ? `<ul>${a.map((x) => `<li>${esc(typeof x === "string" ? x : `${x.metric ?? x.type}: ${x.threshold ?? x.description}`)}</li>`).join("")}</ul>` : "<p class='muted'>None</p>");
  const baselineSrc = bm
    ? `<a href="${esc(bm.url)}" target="_blank" rel="noopener">${esc(bm.source)}</a>. ${esc(bm.note)}`
    : `<span class="warn">Model estimate, not a benchmark.</span> ${esc(c.baseline?.reasoning)} Replace it with your own number.`;

  el.innerHTML = `
    <h2>${esc(c.opinion)}</h2>
    ${c.falsifiable === false ? `<p class="warn">As stated, this can't be proven wrong. The claim below is the closest testable version.</p>` : ""}
    <p class="claim">${esc(c.falsifiable_claim)}</p>
    <div class="grid">
      <div class="box"><h3>Riskiest assumption</h3><p><b>${esc(c.riskiest_assumption)}</b></p><p class="muted">${esc(c.why_riskiest)}</p>
        ${c.assumptions?.length ? `<details><summary>All assumptions</summary>${list(c.assumptions)}</details>` : ""}</div>
      <div class="box"><h3>Null hypothesis</h3><p>${esc(c.null_hypothesis)}</p><p class="muted">H₁: ${esc(c.alternative_hypothesis)}</p></div>
      <div class="box"><h3>Primary metric</h3><p><b>${esc(c.primary_metric?.name)}</b></p><p class="muted">${esc(c.primary_metric?.definition)}</p></div>
      <div class="box"><h3>Guardrails</h3>${list(c.guardrails)}</div>
      <div class="box kill"><h3>Kill threshold (decided now)</h3><p>${esc(c.kill_threshold)}</p></div>
      <div class="box"><h3>Cheapest test first: ${esc(c.cheapest_test?.type)}</h3><p>${esc(c.cheapest_test?.description)}</p>
        <p class="muted small">Cost: ${esc(c.cheapest_test?.cost)} · Time: ${esc(c.cheapest_test?.time)}<br>Pass if: ${esc(c.cheapest_test?.success_signal)}</p>
        ${c.next_rungs?.length ? `<details><summary>Next rungs if it passes</summary>${list(c.next_rungs)}</details>` : ""}</div>
    </div>

    <div class="box" style="margin-top:1rem">
      <h3>Sample size and run length (computed here, not by the model)</h3>
      <div class="calc">
        <label>Baseline ${isMean ? "(mean)" : "(rate %)"}<input data-k="baseline" type="number" step="any" value="${isMean ? baselineVal : +(baselineVal * 100).toFixed(3)}"></label>
        ${isMean ? `<label>Std dev<input data-k="sd" type="number" step="any" value="${Number(c.baseline?.sd) || ""}"></label>` : ""}
        <label>Min. detectable lift (%)<input data-k="mde" type="number" step="any" value="${+(c.mde_relative * 100).toFixed(2)}"></label>
        <label>Significance α<input data-k="alpha" type="number" step="0.01" value="0.05"></label>
        <label>Power<input data-k="power" type="number" step="0.05" value="0.8"></label>
        <label>Units per day<input data-k="daily" type="number" step="1" value="${Number(c.daily_units_estimate) || 1000}"></label>
      </div>
      <div class="stats" data-out></div>
      <p class="small muted">Baseline source: ${baselineSrc}</p>
    </div>

    ${isMean ? "" : `<div class="box sim" style="margin-top:1rem">
      <h3>Before you run it: 3,000 simulated versions of this test</h3>
      <p class="small muted">Each simulation flips a weighted coin with your confidence to decide whether the idea really works, generates realistic data at the planned sample size, and applies the decision rule. This shows what the test is likely to tell you, and how often it would lie.</p>
      <div class="sim-grid"><div data-sim></div><div data-curve></div></div>
    </div>`}

    <div class="box critic" style="margin-top:1rem" data-critic-box>
      <h3>AI critic (a second model grades this design)</h3>
      <div data-critic><button class="ghost" data-critic-run>Ask the critic to grade this design</button></div>
    </div>

    <div class="grid" style="margin-top:1rem">
      <div class="box"><h3>Pre-mortem: how this could fool us</h3>${list(c.premortem)}</div>
      <div class="box"><h3>Confidence as a bet</h3>
        <div class="bet"><input type="range" min="1" max="99" value="${Math.round(c.prior_confidence * 100)}" data-prior><b data-prior-out>${Math.round(c.prior_confidence * 100)}%</b> <span class="muted small">that the claim is true</span></div>
        <p class="muted small">${esc(c.prior_reasoning)}</p>
        <p class="small"><b>What would change my mind:</b> ${esc(c.what_would_change_my_mind)}</p>
        <p class="small muted">Outside view: ${esc(REFERENCE_CLASS.text)} <a href="${REFERENCE_CLASS.url}" target="_blank" rel="noopener">source</a></p>
        <div class="row"><label class="small" style="margin:0">Check back on <input type="date" data-due style="width:auto"></label><button class="primary" data-log>Log this bet</button></div>
      </div>
    </div>
    ${isMean ? "" : `<details class="box results" style="margin-top:1rem">
      <summary><b>After the test: check the result against the kill threshold</b></summary>
      <div class="calc" style="margin-top:.6rem">
        <label>Control users<input data-r="nA" type="number" min="0"></label>
        <label>Control conversions<input data-r="xA" type="number" min="0"></label>
        <label>Variant users<input data-r="nB" type="number" min="0"></label>
        <label>Variant conversions<input data-r="xB" type="number" min="0"></label>
      </div>
      <div data-verdict class="small" style="margin-top:.6rem"></div>
    </details>`}
    <p class="meta">${meta.source === "model"
      ? `Generated by <b>${esc(meta.model)}</b> in ${meta.seconds}s${meta.usage ? ` · ${meta.usage.prompt_tokens ?? "?"} in / ${meta.usage.completion_tokens ?? "?"} out tokens` : ""} · ${new Date().toLocaleString()}`
      : "Worked example, written by hand using the method. Not model output."}
      · <a href="#" data-json>Copy JSON</a></p>`;

  const due = new Date(Date.now() + 28 * 864e5);
  $("[data-due]", el).value = due.toISOString().slice(0, 10);
  const recalc = () => {
    const v = (k) => parseFloat($(`[data-k=${k}]`, el)?.value);
    const alpha = v("alpha"), power = v("power"), mde = v("mde") / 100, daily = v("daily");
    let n, mde4w = null, base;
    if (isMean) {
      base = v("baseline");
      n = sampleSizeMeans({ sd: v("sd"), delta: base * mde, alpha, power });
    } else {
      base = v("baseline") / 100;
      n = sampleSizeProportions({ baseline: base, mdeRel: mde, alpha, power });
      mde4w = mdeForSampleSize({ baseline: base, nPerArm: (daily * 28) / 2, alpha, power });
    }
    el.dataset.planned = n || "";
    el.dataset.mde = mde;
    const days = durationDays({ nPerArm: n, dailyUnits: daily });
    const tooLong = days > 56;
    $("[data-out]", el).innerHTML = `
      <div class="stat"><div class="v">${fmt(n)}</div><div class="k">per arm (A/B)</div></div>
      <div class="stat"><div class="v">${fmt(n && n * 2)}</div><div class="k">total units</div></div>
      <div class="stat"><div class="v ${tooLong ? "warn" : ""}">${days ? `${fmt(days)} days` : "—"}</div><div class="k">run length at ${fmt(daily)}/day${tooLong ? " · too long, test a leading metric or a bigger change" : ""}</div></div>
      ${isMean ? "" : `<div class="stat"><div class="v">${mde4w ? `+${pct(mde4w)}` : "—"}</div><div class="k">smallest lift detectable in 4 weeks</div></div>`}`;
    if (!isMean) simulate(base, mde, n, alpha);
  };
  let simTimer;
  const simulate = (base, mde, n, alpha) => {
    clearTimeout(simTimer);
    simTimer = setTimeout(() => {
      const priorP = $("[data-prior]", el).value / 100;
      const sim = simulateExperiment({ baseline: base, mdeRel: mde, nPerArm: n, prior: priorP, alpha, sims: 3000 });
      const box = $("[data-sim]", el);
      if (!sim) { box.innerHTML = "<p class='muted'>Set a baseline and lift to simulate.</p>"; return; }
      const bar = (label, p, cls) => `<div class="bar"><span>${label}</span><div class="track"><div class="fill ${cls}" style="width:${(p * 100).toFixed(1)}%"></div></div><b>${pct(p, 0)}</b></div>`;
      const fpr = sim.falsePositiveRisk;
      box.innerHTML = `
        ${bar("Says “held”", sim.pHeld, "ok")}
        ${bar("Says “kill it”", sim.pKilled, "bad")}
        ${bar("Inconclusive", sim.pInconclusive, "mid")}
        <p class="small" style="margin-top:.6rem"><b>False positive risk: ${fpr == null ? "—" : pct(fpr, 0)}.</b> If this test says “held”, that's the chance the idea doesn't actually work${fpr != null && fpr > 0.2 ? `, <span class="warn">high because your confidence is low; consider a replication before shipping</span>` : ""}.</p>
        <p class="small"><b>Miss rate: ${sim.missRate == null ? "—" : pct(sim.missRate, 0)}.</b> If the idea does work, how often this test fails to show it.</p>
        <p class="small muted">Assumes the true lift is exactly the MDE when the idea works. Method: Kohavi, Deng &amp; Vermeer (2022), “A/B Testing Intuition Busters”.</p>`;
      $("[data-curve]", el).innerHTML = powerCurve(base, mde, n, alpha);
    }, 120);
  };
  el.querySelectorAll("[data-k]").forEach((i) => i.addEventListener("input", recalc));
  recalc();

  let betId = null;
  const VERDICT_LABEL = { held: "Claim held", killed: "Kill it", inconclusive: "Inconclusive", invalid: "Invalid test", running: "Keep running" };
  const analyse = () => {
    const g = (k) => parseFloat($(`[data-r=${k}]`, el)?.value);
    const r = analyzeAB({ nA: g("nA"), xA: g("xA"), nB: g("nB"), xB: g("xB"),
      alpha: parseFloat($("[data-k=alpha]", el).value), mdeRel: parseFloat(el.dataset.mde), plannedPerArm: parseInt(el.dataset.planned) || null });
    const out = $("[data-verdict]", el);
    if (!r) { out.innerHTML = "<span class='muted'>Enter users and conversions for both arms.</span>"; return; }
    const post = r.se ? posteriorFromResult({ prior: $("[data-prior]", el).value / 100, diff: r.diff, se: r.se, deltaAbs: r.pA * parseFloat(el.dataset.mde) }) : null;
    const canSave = betId && ["held", "killed", "inconclusive", "invalid"].includes(r.verdict);
    out.innerHTML = `<div class="stats">
      <div class="stat"><div class="v">${pct(r.pA, 2)} → ${pct(r.pB, 2)}</div><div class="k">control → variant</div></div>
      <div class="stat"><div class="v">${r.rel ? `${r.rel.lift >= 0 ? "+" : ""}${pct(r.rel.lift)}` : "—"}</div><div class="k">relative lift, CI ${r.rel ? `${pct(r.rel.ci[0])} to ${pct(r.rel.ci[1])}` : "—"}</div></div>
      <div class="stat"><div class="v">${r.pValue < 0.0001 ? "<0.0001" : r.pValue.toFixed(4)}</div><div class="k">p-value · SRM p ${r.srmP < 0.0001 ? "<0.0001" : r.srmP.toFixed(3)}</div></div>
      <div class="stat verdict-${r.verdict}"><div class="v">${VERDICT_LABEL[r.verdict]}</div><div class="k">by the rule set before the test</div></div>
      <div class="stat"><div class="v">${$("[data-prior]", el).value}% → ${post == null ? "—" : post > 0.99 ? "&gt;99%" : post < 0.01 ? "&lt;1%" : pct(post, 0)}</div><div class="k">confidence before → after (Bayes' rule: no effect vs. an effect the size of the MDE)</div></div></div>
      <p>${esc(r.reason)}</p>
      ${canSave ? `<button class="primary" data-save-outcome="${r.verdict}">Record "${r.verdict}" on my bet</button>` : betId ? "" : `<p class="muted">Log the bet first to record the outcome.</p>`}`;
    $("[data-save-outcome]", out)?.addEventListener("click", (e) => {
      setBets(getBets().map((b) => (b.id === betId ? { ...b, outcome: e.target.dataset.saveOutcome, posterior: post, result: { lift: r.rel?.lift, ci: r.rel?.ci, p: r.pValue } } : b)));
      e.target.textContent = "Recorded ✓ · see Bets log";
      e.target.disabled = true;
    });
  };
  el.querySelectorAll("[data-r]").forEach((i) => i.addEventListener("input", analyse));
  el.querySelectorAll("[data-k]").forEach((i) => i.addEventListener("input", () => $("[data-r]", el) && analyse()));

  const prior = $("[data-prior]", el);
  prior.addEventListener("input", () => {
    $("[data-prior-out]", el).textContent = `${prior.value}%`;
    recalc();
    if ($("[data-r]", el)) analyse();
  });
  $("[data-log]", el).addEventListener("click", (e) => {
    const n = $("[data-out] .v", el).textContent;
    betId = crypto.randomUUID();
    addBet({
      id: betId, created: new Date().toISOString(), due: $("[data-due]", el).value,
      opinion: c.opinion, claim: c.falsifiable_claim, kill: c.kill_threshold, metric: c.primary_metric?.name,
      test: c.cheapest_test?.type, sampleSize: n, prior: prior.value / 100, model: meta.model || "worked example",
      outcome: null, posterior: null, notes: "",
    });
    e.target.textContent = "Logged ✓";
    e.target.disabled = true;
    if ($("[data-r]", el)) analyse();
  });
  $("[data-json]", el).addEventListener("click", (e) => { e.preventDefault(); navigator.clipboard.writeText(JSON.stringify(c, null, 2)); e.target.textContent = "Copied"; });
  const runCritic = async () => {
    const box = $("[data-critic]", el);
    box.innerHTML = `<span class="spinner"></span>The critic is grading this design against ${RUBRIC.length} criteria…`;
    try {
      const r = await chat(loadSettings(), criticPrompt(c), { temperature: 0 });
      const j = extractJson(r.content);
      const rows = RUBRIC.map(([k]) => {
        const sc = Math.max(1, Math.min(5, Math.round(Number(j.scores?.[k]?.score) || 0)));
        return `<div class="crit"><span class="crit-name">${esc(k.replace(/_/g, " "))}</span><span class="dots">${"●".repeat(sc)}<span class="off">${"●".repeat(5 - sc)}</span></span><span class="small muted">${esc(j.scores?.[k]?.why)}</span></div>`;
      }).join("");
      const scores = RUBRIC.map(([k]) => Number(j.scores?.[k]?.score) || 0);
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      box.innerHTML = `<div class="crit-head"><div class="v">${avg.toFixed(1)}<span class="small muted"> / 5</span></div><p>${esc(j.verdict)}</p></div>${rows}
        ${Array.isArray(j.fixes) && j.fixes.length ? `<p class="small" style="margin-top:.6rem"><b>Top fixes</b></p><ol class="small">${j.fixes.map((f) => `<li>${esc(f)}</li>`).join("")}</ol>` : ""}
        <p class="small muted">Graded by ${esc(r.model)} as an independent reviewer (LLM-as-judge). Treat it as a second opinion, not ground truth.</p>`;
    } catch (err) {
      box.innerHTML = `<p class="warn small">${esc(err.message)}</p><button class="ghost" data-critic-run>Try again</button>`;
      $("[data-critic-run]", box).addEventListener("click", runCritic);
    }
  };
  $("[data-critic-run]", el).addEventListener("click", runCritic);
  if (meta.source === "model") runCritic();
  return el;
}

// Power curve: chance the test detects a lift, across true lifts.
function powerCurve(base, mde, n, alpha) {
  if (!n || !mde) return "";
  const W = 320, H = 170, L = 38, B = 28, T = 10, R = 10;
  const maxX = mde * 2.5;
  const pts = [];
  for (let i = 0; i <= 50; i++) {
    const x = (maxX * i) / 50;
    const y = i === 0 ? alpha / 2 : powerAt({ baseline: base, liftRel: x, nPerArm: n, alpha }) ?? 0;
    pts.push([L + (x / maxX) * (W - L - R), T + (1 - y) * (H - T - B)]);
  }
  const px = (x) => L + (x / maxX) * (W - L - R), py = (y) => T + (1 - y) * (H - T - B);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const ticks = [0, mde, mde * 2].map((x) => `<text x="${px(x)}" y="${H - 8}" text-anchor="middle">+${(x * 100).toFixed(x * 100 < 10 ? 1 : 0)}%</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="curve" role="img" aria-label="Power curve: chance of detecting each true lift">
    <line x1="${L}" y1="${py(0.8)}" x2="${W - R}" y2="${py(0.8)}" class="ref"/>
    <line x1="${px(mde)}" y1="${T}" x2="${px(mde)}" y2="${H - B}" class="ref"/>
    <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="axis"/>
    <path d="${path}" class="line"/>
    <circle cx="${px(mde)}" cy="${py(powerAt({ baseline: base, liftRel: mde, nPerArm: n, alpha }) ?? 0)}" r="4" class="dot"/>
    <text x="${L - 6}" y="${py(1) + 4}" text-anchor="end">100%</text><text x="${L - 6}" y="${py(0.8) + 4}" text-anchor="end">80%</text><text x="${L - 6}" y="${py(0) + 4}" text-anchor="end">0%</text>
    ${ticks}
    <text x="${px(mde) + 6}" y="${H - B - 6}">your MDE</text>
  </svg><p class="small muted" style="margin:0">Chance the test detects each true lift (power), at ${fmt(n)} per arm.</p>`;
}

// ---------- bets log ----------
const BETS = "cmm.bets.v1";
const getBets = () => { try { return JSON.parse(localStorage.getItem(BETS) || "[]"); } catch { return []; } };
const setBets = (b) => { localStorage.setItem(BETS, JSON.stringify(b)); updateBetCount(); };
function addBet(b) { setBets([b, ...getBets()]); }
function updateBetCount() { const open = getBets().filter((b) => !b.outcome).length; $("#bet-count").textContent = open || ""; }

function renderBets() {
  const bets = getBets();
  const resolved = bets.filter((b) => b.outcome === "held" || b.outcome === "killed");
  const scores = resolved.map((b) => brier(b.prior, b.outcome === "held" ? 1 : 0));
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const meanPrior = resolved.length ? resolved.reduce((a, b) => a + b.prior, 0) / resolved.length : null;
  const unresolved = bets.filter((b) => b.outcome === "inconclusive" || b.outcome === "invalid").length;
  const hitRate = resolved.length ? resolved.filter((b) => b.outcome === "held").length / resolved.length : null;
  $("#calibration").innerHTML = `<div class="stats">
    <div class="stat"><div class="v">${bets.length}</div><div class="k">bets logged</div></div>
    <div class="stat"><div class="v">${resolved.length}</div><div class="k">resolved (held or killed)</div></div>
    <div class="stat"><div class="v">${unresolved}</div><div class="k">inconclusive or invalid (not scored)</div></div>
    <div class="stat"><div class="v">${avg == null ? "—" : avg.toFixed(3)}</div><div class="k">Brier score (0 is perfect, 0.25 is a coin flip)</div></div>
    <div class="stat"><div class="v">${meanPrior == null ? "—" : `${pct(meanPrior, 0)} → ${pct(hitRate, 0)}`}</div><div class="k">average confidence → share that held</div></div>
  </div>`;
  if (!bets.length) { $("#bets-list").innerHTML = `<p class="muted">No bets yet. Design an experiment and press "Log this bet".</p>`; return; }
  const today = new Date().toISOString().slice(0, 10);
  $("#bets-list").innerHTML = `<table><thead><tr><th>Bet</th><th>Before</th><th>Due</th><th>Outcome</th><th>After</th><th></th></tr></thead><tbody>
    ${bets.map((b) => `<tr data-id="${esc(b.id)}">
      <td><b>${esc(b.opinion)}</b><div class="small muted">Kill if: ${esc(b.kill)}</div><div class="small muted">${esc(b.test)} · ${esc(b.sampleSize)} per arm · ${esc(b.model)}</div></td>
      <td>${pct(b.prior, 0)}</td>
      <td class="${!b.outcome && b.due <= today ? "warn" : ""}">${esc(b.due)}</td>
      <td><select data-f="outcome"><option value="">open</option>${["held", "killed", "inconclusive", "invalid"].map((o) => `<option ${b.outcome === o ? "selected" : ""}>${o}</option>`).join("")}</select></td>
      <td><input data-f="posterior" type="number" min="0" max="100" placeholder="%" value="${b.posterior == null ? "" : Math.round(b.posterior * 100)}" style="width:5rem"></td>
      <td><button class="ghost danger small" data-del>✕</button></td></tr>`).join("")}
  </tbody></table>`;
  $("#bets-list").querySelectorAll("tr[data-id]").forEach((tr) => {
    const id = tr.dataset.id;
    const update = (patch) => { setBets(getBets().map((b) => (b.id === id ? { ...b, ...patch } : b))); renderBets(); };
    $("[data-f=outcome]", tr).addEventListener("change", (e) => update({ outcome: e.target.value || null }));
    $("[data-f=posterior]", tr).addEventListener("change", (e) => update({ posterior: e.target.value === "" ? null : e.target.value / 100 }));
    $("[data-del]", tr).addEventListener("click", () => { if (confirm("Delete this bet?")) { setBets(getBets().filter((b) => b.id !== id)); renderBets(); } });
  });
}
$("#export-bets").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(getBets(), null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `bets-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
});
$("#import-bets").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const incoming = JSON.parse(await f.text());
    if (!Array.isArray(incoming)) throw new Error("not a list");
    const seen = new Set(getBets().map((b) => b.id));
    setBets([...getBets(), ...incoming.filter((b) => b && b.id && !seen.has(b.id))]);
    renderBets();
  } catch (err) { alert(`Could not import: ${err.message}`); }
});

// ---------- examples & init ----------
if (PROVIDERS.hosted.chatUrl && !BYOK) $("#open-settings").hidden = true;
// Casebook: one worked example per page.
const pages = [];
let pageIdx = 0;
$("#book-index").innerHTML = EXAMPLES.map((ex, i) => `<button data-i="${i}" title="${esc(ex.opinion)}">${i + 1}</button>`).join("");
function turnTo(i, dir = 1) {
  pageIdx = (i + EXAMPLES.length) % EXAMPLES.length;
  if (!pages[pageIdx]) pages[pageIdx] = renderCard(EXAMPLES[pageIdx], { source: "example" });
  const page = $("#book-page");
  page.classList.remove("flip-l", "flip-r");
  void page.offsetWidth;
  page.classList.add(dir > 0 ? "flip-r" : "flip-l");
  page.replaceChildren(pages[pageIdx]);
  $("#book-no").textContent = `Case ${pageIdx + 1} of ${EXAMPLES.length}`;
  document.querySelectorAll("#book-index button").forEach((b) => b.classList.toggle("on", +b.dataset.i === pageIdx));
}
$("#book-prev").addEventListener("click", () => turnTo(pageIdx - 1, -1));
$("#book-next").addEventListener("click", () => turnTo(pageIdx + 1, 1));
$("#book-index").addEventListener("click", (e) => { if (e.target.dataset.i) turnTo(+e.target.dataset.i, +e.target.dataset.i >= pageIdx ? 1 : -1); });
document.addEventListener("keydown", (e) => {
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (e.key === "ArrowRight") turnTo(pageIdx + 1, 1);
  if (e.key === "ArrowLeft") turnTo(pageIdx - 1, -1);
});
turnTo(0);
$("#refclass").innerHTML = `${esc(REFERENCE_CLASS.text)} <a href="${REFERENCE_CLASS.url}" target="_blank" rel="noopener">${esc(REFERENCE_CLASS.source)}</a>`;
updateModelLabel();
updateBetCount();
