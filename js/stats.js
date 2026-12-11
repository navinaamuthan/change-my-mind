// Statistics used by the dashboard. Everything here is deterministic, so the
// numbers on an experiment card come from these formulas, not from the model.

// Inverse of the standard normal CDF (Acklam's rational approximation,
// relative error below 1.15e-9).
export function normInv(p) {
  if (!(p > 0 && p < 1)) throw new RangeError("p must be in (0, 1)");
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416];
  const pLow = 0.02425;
  let q, r;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pLow) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// Standard normal CDF (Zelen & Severo 26.2.17, error < 7.5e-8).
export function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 +
    t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

// Sample size per arm for comparing two proportions (two-sided z-test,
// pooled variance under H0). Same formula as Fleiss/Evan Miller's calculator.
// baseline: control rate, e.g. 0.05. mdeRel: relative lift to detect, e.g. 0.10.
export function sampleSizeProportions({ baseline, mdeRel, alpha = 0.05, power = 0.8 }) {
  const p1 = baseline;
  const p2 = baseline * (1 + mdeRel);
  if (!(p1 > 0 && p1 < 1) || !(p2 > 0 && p2 < 1) || p1 === p2) return null;
  const za = normInv(1 - alpha / 2);
  const zb = normInv(power);
  const pBar = (p1 + p2) / 2;
  const num = za * Math.sqrt(2 * pBar * (1 - pBar)) +
    zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((num * num) / ((p2 - p1) ** 2));
}

// Sample size per arm for a difference in means (two-sided).
// Kohavi et al. (2020) rule of thumb n ≈ 16σ²/δ² is this at α=.05, power=.8.
export function sampleSizeMeans({ sd, delta, alpha = 0.05, power = 0.8 }) {
  if (!(sd > 0) || !delta) return null;
  const za = normInv(1 - alpha / 2);
  const zb = normInv(power);
  return Math.ceil(2 * ((za + zb) ** 2) * sd * sd / (delta * delta));
}

// Smallest relative lift detectable for a given per-arm sample size
// (inverts sampleSizeProportions by bisection).
export function mdeForSampleSize({ baseline, nPerArm, alpha = 0.05, power = 0.8 }) {
  let lo = 1e-4, hi = Math.min(10, (1 / baseline) - 1 - 1e-9);
  if (hi <= lo) return null;
  const hiN = sampleSizeProportions({ baseline, mdeRel: hi, alpha, power });
  if (hiN === null || hiN > nPerArm) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const n = sampleSizeProportions({ baseline, mdeRel: mid, alpha, power });
    if (n > nPerArm) lo = mid; else hi = mid;
  }
  return hi;
}

// Days needed when traffic is split evenly across `arms`.
export function durationDays({ nPerArm, arms = 2, dailyUnits }) {
  if (!(dailyUnits > 0) || !nPerArm) return null;
  return Math.ceil((nPerArm * arms) / dailyUnits);
}

// Brier score for one resolved bet: (forecast - outcome)², outcome 1 or 0.
export function brier(prob, outcome) {
  return (prob - outcome) ** 2;
}

// Bayes update on a binary hypothesis, given a likelihood ratio.
export function posterior(prior, likelihoodRatio) {
  const odds = (prior / (1 - prior)) * likelihoodRatio;
  return odds / (1 + odds);
}

// Analyse a finished A/B test on a proportion metric and apply the
// pre-registered decision rule:
//   SRM p < 0.001          -> invalid (traffic split is broken, don't trust it)
//   n below plan           -> underpowered, keep running
//   CI lower bound > 0     -> held (significant improvement)
//   CI upper bound < MDE   -> killed (any real effect is too small to matter)
//   otherwise              -> inconclusive
export function analyzeAB({ nA, xA, nB, xB, alpha = 0.05, mdeRel = null, plannedPerArm = null, split = 0.5 }) {
  if (!(nA > 0 && nB > 0) || xA < 0 || xB < 0 || xA > nA || xB > nB) return null;
  const pA = xA / nA, pB = xB / nB;
  const diff = pB - pA;
  const z = normInv(1 - alpha / 2);
  const se = Math.sqrt(pA * (1 - pA) / nA + pB * (1 - pB) / nB);
  const ciAbs = [diff - z * se, diff + z * se];
  const pPool = (xA + xB) / (nA + nB);
  const sePool = Math.sqrt(pPool * (1 - pPool) * (1 / nA + 1 / nB));
  const zStat = sePool > 0 ? diff / sePool : 0;
  const pValue = 2 * (1 - normCdf(Math.abs(zStat)));
  // Sample ratio mismatch: chi-square goodness of fit, 1 df.
  const N = nA + nB, eA = N * split, eB = N * (1 - split);
  const chi2 = (nA - eA) ** 2 / eA + (nB - eB) ** 2 / eB;
  const srmP = 2 * (1 - normCdf(Math.sqrt(chi2)));
  // Relative CI divides the absolute CI by the control rate. This ignores the
  // uncertainty in pA, which is small at the sample sizes this tool plans for.
  const rel = pA > 0 ? { lift: diff / pA, ci: [ciAbs[0] / pA, ciAbs[1] / pA] } : null;

  let verdict, reason;
  if (srmP < 0.001) {
    verdict = "invalid";
    reason = `Sample ratio mismatch (p = ${srmP.toExponential(1)}): the arms got different traffic than planned, so the result can't be trusted. Find the bug first.`;
  } else if (plannedPerArm && Math.min(nA, nB) < plannedPerArm) {
    verdict = "running";
    reason = `Only ${Math.min(nA, nB).toLocaleString()} of ${plannedPerArm.toLocaleString()} planned units per arm. Don't stop early; peeking inflates false positives.`;
  } else if (ciAbs[0] > 0) {
    verdict = "held";
    reason = "The whole confidence interval is above zero: the claim survived a test that could have killed it. Check guardrails before shipping.";
  } else if (rel && mdeRel != null && rel.ci[1] < mdeRel) {
    verdict = "killed";
    reason = `The upper end of the interval (+${(rel.ci[1] * 100).toFixed(1)}%) is below the minimum worthwhile lift (+${(mdeRel * 100).toFixed(1)}%). Any real effect is too small to matter.`;
  } else {
    verdict = "inconclusive";
    reason = "The interval includes both zero and a worthwhile lift. The test can't tell; decide on cost, or run a bigger test.";
  }
  return { pA, pB, diff, se, ciAbs, rel, pValue, srmP, verdict, reason };
}

// ---------- pre-test intelligence ----------

// Power of the two-sided two-proportion test at a given true relative lift.
export function powerAt({ baseline, liftRel, nPerArm, alpha = 0.05 }) {
  const p1 = baseline, p2 = baseline * (1 + liftRel);
  if (!(p1 > 0 && p1 < 1) || !(p2 > 0 && p2 < 1) || !(nPerArm > 0)) return null;
  const d = Math.abs(p2 - p1);
  const za = normInv(1 - alpha / 2);
  const pBar = (p1 + p2) / 2;
  const se0 = Math.sqrt(2 * pBar * (1 - pBar) / nPerArm);
  const se1 = Math.sqrt((p1 * (1 - p1) + p2 * (1 - p2)) / nPerArm);
  return normCdf((d - za * se0) / se1);
}

// Small seeded PRNG so simulations are repeatable (mulberry32).
export function rng(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

// Binomial draw via normal approximation (fine for the n this tool plans).
function binom(n, p, r) {
  const x = Math.round(n * p + Math.sqrt(n * p * (1 - p)) * gauss(r));
  return Math.min(n, Math.max(0, x));
}

// Monte Carlo of the planned experiment before it runs. With probability
// `prior` the idea really works (true lift = trueLiftRel), otherwise the
// true lift is 0. Each simulated test is judged by the same decision rule
// as real results (analyzeAB). Returns how often each verdict happens and
// the false positive risk: P(idea doesn't work | test says "held").
// See Kohavi, Deng & Vermeer (2022), "A/B Testing Intuition Busters".
export function simulateExperiment({ baseline, mdeRel, nPerArm, prior, alpha = 0.05, trueLiftRel = mdeRel, sims = 4000, seed = 7 }) {
  if (!(baseline > 0 && baseline < 1) || !(nPerArm > 0) || !(prior >= 0 && prior <= 1)) return null;
  const r = rng(seed);
  const c = { held: 0, killed: 0, inconclusive: 0, heldFalse: 0, realMissed: 0, real: 0 };
  for (let i = 0; i < sims; i++) {
    const real = r() < prior;
    const pB = Math.min(0.999, baseline * (1 + (real ? trueLiftRel : 0)));
    const xA = binom(nPerArm, baseline, r), xB = binom(nPerArm, pB, r);
    const res = analyzeAB({ nA: nPerArm, xA, nB: nPerArm, xB, alpha, mdeRel });
    const v = res.verdict === "invalid" || res.verdict === "running" ? "inconclusive" : res.verdict;
    c[v]++;
    if (real) c.real++;
    if (v === "held" && !real) c.heldFalse++;
    if (real && v !== "held") c.realMissed++;
  }
  return {
    pHeld: c.held / sims,
    pKilled: c.killed / sims,
    pInconclusive: c.inconclusive / sims,
    falsePositiveRisk: c.held ? c.heldFalse / c.held : null,
    missRate: c.real ? c.realMissed / c.real : null,
    sims,
  };
}

// Confidence after the test: Bayes' rule with two point hypotheses,
// H0: true difference 0, H1: true difference = the MDE (absolute).
// Likelihoods use the normal sampling distribution of the observed difference.
export function posteriorFromResult({ prior, diff, se, deltaAbs }) {
  if (!(se > 0) || !(prior > 0 && prior < 1)) return null;
  const pdf = (z) => Math.exp(-0.5 * z * z);
  const l1 = pdf((diff - deltaAbs) / se), l0 = pdf(diff / se);
  if (l1 === 0 && l0 === 0) return diff > deltaAbs / 2 ? 0.999 : 0.001;
  const bf = l1 / l0;
  return Math.min(0.999, Math.max(0.001, posterior(prior, bf)));
}
