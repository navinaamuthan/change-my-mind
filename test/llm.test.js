import test from "node:test";
import assert from "node:assert/strict";
import { extractJson, validateCard } from "../js/llm.js";
import { EXAMPLES } from "../js/examples.js";
import { BENCHMARKS } from "../js/benchmarks.js";
import { systemPrompt } from "../js/prompt.js";

test("extractJson handles fences, prose and braces inside strings", () => {
  const t = 'Sure!\n```json\n{"a": "x } y", "b": {"c": 1}}\n```\nthanks';
  assert.deepEqual(extractJson(t), { a: "x } y", b: { c: 1 } });
});

test("extractJson reports truncated replies", () => {
  assert.throws(() => extractJson('{"a": 1, "b": {'), /cut off/);
});

test("validateCard normalises percentages and clamps prior", () => {
  const c = validateCard({ ...EXAMPLES[0], mde_relative: 10, prior_confidence: 1.4 });
  assert.equal(c.mde_relative, 0.1);
  assert.equal(c.prior_confidence, 0.99);
});

test("every worked example is a valid card with a known or null benchmark", () => {
  assert.ok(EXAMPLES.length >= 5 && EXAMPLES.length <= 10);
  for (const ex of EXAMPLES) {
    validateCard(structuredClone(ex));
    const k = ex.baseline.benchmark_key;
    assert.ok(k === null || k in BENCHMARKS, k);
  }
});

test("system prompt lists every benchmark key", () => {
  const p = systemPrompt();
  for (const k of Object.keys(BENCHMARKS)) assert.ok(p.includes(k), k);
});
