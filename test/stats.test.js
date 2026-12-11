import test from "node:test";
import assert from "node:assert/strict";
import { normInv, normCdf, sampleSizeProportions, sampleSizeMeans,
  mdeForSampleSize, durationDays, brier, posterior } from "../js/stats.js";

test("normInv matches known quantiles", () => {
  assert.ok(Math.abs(normInv(0.975) - 1.959964) < 1e-5);
  assert.ok(Math.abs(normInv(0.8) - 0.841621) < 1e-5);
  assert.ok(Math.abs(normInv(0.01) + 2.326348) < 1e-5);
});

test("normCdf inverts normInv", () => {
  for (const p of [0.01, 0.2, 0.5, 0.9, 0.999]) {
    assert.ok(Math.abs(normCdf(normInv(p)) - p) < 1e-6);
  }
});

test("two-proportion sample size matches a hand calculation", () => {
  // 20% -> 22%, alpha .05 two-sided, power .8, pooled-variance formula:
  // (1.95996*sqrt(2*.21*.79) + 0.84162*sqrt(.16+.1716))^2 / .02^2 = 6509.5
  const n = sampleSizeProportions({ baseline: 0.2, mdeRel: 0.1 });
  assert.equal(n, 6510);
  // Cross-check against the arcsine (Cohen's h) method, about 6,428 per arm.
  const h = 2 * Math.asin(Math.sqrt(0.22)) - 2 * Math.asin(Math.sqrt(0.2));
  const nH = 2 * ((1.959964 + 0.841621) / h) ** 2;
  assert.ok(Math.abs(n - nH) / nH < 0.02, `got ${n} vs ${nH}`);
});

test("means sample size matches Kohavi 16σ²/δ² rule of thumb", () => {
  const n = sampleSizeMeans({ sd: 10, delta: 1 });
  assert.ok(Math.abs(n - 1600) / 1600 < 0.03, `got ${n}`);
});

test("mdeForSampleSize inverts sampleSizeProportions", () => {
  const n = sampleSizeProportions({ baseline: 0.05, mdeRel: 0.15 });
  const mde = mdeForSampleSize({ baseline: 0.05, nPerArm: n });
  assert.ok(Math.abs(mde - 0.15) < 0.002, `got ${mde}`);
});

test("duration, brier, posterior", () => {
  assert.equal(durationDays({ nPerArm: 1000, dailyUnits: 400 }), 5);
  assert.equal(brier(0.7, 1).toFixed(2), "0.09");
  assert.ok(Math.abs(posterior(0.5, 3) - 0.75) < 1e-12);
});
