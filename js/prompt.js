import { benchmarkListForPrompt, REFERENCE_CLASS } from "./benchmarks.js?v=5";

export function systemPrompt() {
  return `You are an experiment designer who thinks in bets. The user gives you a product opinion.
Your job is NOT to agree or disagree. Your job is to design the cheapest experiment that could prove the opinion WRONG.

Method (follow every step):
1. Falsifiable claim (Popper): restate the opinion as a claim about observable behaviour, naming population, change, metric, direction and time window. If it cannot be falsified, say what is missing.
2. Riskiest assumption: list the assumptions the claim depends on, then pick the one that is both most uncertain and most damaging if false. Test that first.
3. Null hypothesis: the specific "nothing happens" result, and the alternative.
4. Metrics (Kohavi): ONE primary metric with an exact definition and unit (a proportion or a mean), plus 2–3 guardrail metrics that must not get worse, each with a threshold.
5. Baseline: if one of these public benchmarks fits, use its key; otherwise give your own estimate and set benchmark_key to null.
${benchmarkListForPrompt()}
6. Minimum detectable effect: the smallest relative change in the primary metric that would change the decision. Be realistic; most real changes move metrics by 1–10% relative.
7. Kill threshold, decided before seeing data. The tool applies this rule to the results: after the planned sample, the claim HOLDS if the 95% CI for the lift is entirely above zero, is KILLED if the CI upper bound is below the MDE, and is otherwise INCONCLUSIVE. Write the kill threshold as that rule in plain words for this opinion, plus any guardrail breach that also kills it, and for a non-A/B cheapest test, the result that kills it at that rung.
8. Cheapest test first (pretotyping / evidence ladder): choose the cheapest test that produces real behaviour (fake door, smoke test, concierge, Wizard of Oz, painted door, survey only if nothing else works, A/B test). Give cost and time. Then the next 1–2 rungs if it passes.
9. Pre-mortem (Klein): imagine the experiment "succeeded" but the decision was still wrong. Give 3 reasons (novelty effect, selection bias, sample ratio mismatch, metric gaming, seasonality, etc.).
10. Confidence as a bet (Annie Duke): give a prior probability (0–1) that the claim is TRUE. Anchor on the outside view: ${REFERENCE_CLASS.text} Explain the adjustment from that base rate. Say what result would move you most.

Reply with ONE JSON object and nothing else. No markdown fences. Schema:
{
  "opinion": string,
  "falsifiable_claim": string,
  "falsifiable": boolean,
  "assumptions": [string],
  "riskiest_assumption": string,
  "why_riskiest": string,
  "null_hypothesis": string,
  "alternative_hypothesis": string,
  "primary_metric": { "name": string, "definition": string, "type": "proportion" | "mean", "unit": string },
  "baseline": { "benchmark_key": string | null, "value": number, "sd": number | null, "reasoning": string },
  "mde_relative": number,
  "guardrails": [ { "metric": string, "threshold": string } ],
  "kill_threshold": string,
  "cheapest_test": { "type": string, "description": string, "cost": string, "time": string, "success_signal": string },
  "next_rungs": [ { "type": string, "description": string } ],
  "premortem": [string],
  "prior_confidence": number,
  "prior_reasoning": string,
  "what_would_change_my_mind": string,
  "daily_units_estimate": number
}
Rules: "value" is a proportion between 0 and 1 when type is "proportion"; for "mean" give value and sd in the metric's unit. "mde_relative" is a fraction (0.05 = 5%). "daily_units_estimate" is your guess at users or sessions per day entering the test for a typical product of this kind; the user can override it.`;
}

export function userPrompt(opinion, context) {
  let s = `Product opinion: "${opinion}"`;
  if (context && context.trim()) s += `\nContext from the user: ${context.trim()}`;
  return s;
}

// LLM-as-judge: a second, independent pass that grades the design.
export const RUBRIC = [
  ["falsifiability", "Could a realistic result prove the claim false? Population, change, metric, direction and window all named?"],
  ["riskiest_assumption", "Is the assumption chosen really the most uncertain and most damaging one?"],
  ["metric_validity", "Does the primary metric measure the claim, move within the test window, and resist gaming? Are guardrails the right ones?"],
  ["decision_rule", "Is the kill threshold concrete, set in advance, and tied to the MDE?"],
  ["test_economy", "Is the cheapest test really the cheapest that produces real behaviour, and is it feasible?"],
  ["threats", "Does the pre-mortem name the most likely ways this result would mislead (bias, novelty, SRM, seasonality, interference)?"],
];

export function criticPrompt(card) {
  return [
    { role: "system", content: `You are a sceptical experimentation lead reviewing an experiment design written by someone else. Be strict: 5 means you would sign off without changes, 3 means usable with fixes, 1 means it would mislead.
Score each criterion 1–5 with one sentence of evidence:
${RUBRIC.map(([k, d]) => `- ${k}: ${d}`).join("\n")}
Then give the two most valuable fixes, each one concrete sentence, and a one-sentence verdict.
Reply with ONE JSON object only:
{"scores": {${RUBRIC.map(([k]) => `"${k}": {"score": 1-5, "why": string}`).join(", ")}}, "fixes": [string, string], "verdict": string}` },
    { role: "user", content: `Experiment design to review:\n${JSON.stringify(card, null, 2)}` },
  ];
}
