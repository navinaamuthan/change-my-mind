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
