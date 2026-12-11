---
name: change-my-mind
description: Turn a product opinion into the cheapest experiment that could prove it wrong, with falsifiable claim, riskiest assumption, null hypothesis, metrics, sample size, kill threshold, pre-mortem and a confidence bet.
---

# Change my mind

Use this when someone states a product opinion, hypothesis or feature bet ("X will increase Y", "users want Z", "we should do W") and wants to know how to test it, or when they ask to "design an experiment", "pressure-test this idea" or "what would change my mind".

Do not argue for or against the opinion. Design the test that could lose it.

## Steps

Work through all ten. If a step can't be completed, say what information is missing instead of inventing it.

1. **Falsifiable claim (Popper).** Restate the opinion naming population, change, metric, direction and time window. If it can't be falsified as stated, say so and give the closest testable version.
2. **Riskiest assumption.** List 2–4 assumptions the claim needs. Pick the one that is most uncertain and most damaging if false, and say why.
3. **Null hypothesis.** The exact "nothing happens" result, plus the alternative.
4. **Metrics (Kohavi).** One primary metric with a precise definition (numerator ÷ denominator, window). Two or three guardrail metrics, each with a threshold.
5. **Baseline.** Use a public benchmark when one fits and cite it. Otherwise ask the user for their number, or label your estimate clearly as an estimate. Verified benchmarks (read 11 Dec 2026):
   - Cart abandonment 70.22% (Baymard Institute, 50 studies)
   - Email open 35.63%, click 2.62% (Mailchimp, Dec 2023). Opens are inflated by Apple Mail Privacy Protection; prefer clicks.
   - SaaS trial to paid: 18.2% no card, 48.8% card required; freemium to paid 2.6% (FirstPageSage via Crazy Egg)
   - Mobile retention day 1 / 7 / 30: 26% / 13% / 7% (Adjust, 2024)
6. **MDE and sample size.** Pick the smallest relative lift that would change the decision. Compute the sample size per arm, do not estimate it:
   - Proportions (two-sided, pooled): n = [z₁₋α/₂·√(2p̄(1−p̄)) + z₁₋β·√(p₁(1−p₁)+p₂(1−p₂))]² / (p₂−p₁)², with z = 1.96 and 0.8416 for α = 0.05 and 80% power.
   - Means: n ≈ 16σ²/δ² per arm (Kohavi rule of thumb, same α and power).
   - Use code to calculate when a tool is available. Convert to run length using the user's daily traffic. If it exceeds 8 weeks, say the test is impractical and suggest a leading metric, a bigger change or a cheaper non-A/B test.
7. **Decision rule and kill threshold.** Write it now, before data. After the planned sample: if a sample ratio mismatch test fails (chi-square p < 0.001) the test is invalid; if the 95% CI for the lift is entirely above zero the claim held; if the CI upper bound is below the MDE the claim is killed; otherwise it is inconclusive, which is not a win. State this in plain words for the opinion, plus any guardrail breach that also kills it. Warn against stopping early when results look good.
8. **Cheapest test first.** Choose the cheapest test that produces real behaviour: existing data, fake door, smoke test, concierge / Wizard of Oz, pre-sale, then A/B. Surveys only when nothing else works. Give cost, time and the pass signal, then the next 1–2 rungs.
9. **Pre-mortem (Klein).** "The test said yes and we were still wrong. Why?" Give three specific reasons (novelty effect, self-selection, sample ratio mismatch, seasonality, metric switching, measuring opens instead of clicks, etc.).
10. **Confidence as a bet (Duke).** Give a probability from 1–99% that the claim is true. Start from the outside view: at Google and Bing only about 10–20% of experiments are positive; at Microsoft about one third are positive, one third neutral and one third negative (Kohavi & Thomke, HBR 2017). Explain any move away from that base rate. Say which result would move you most. Suggest the user log the bet and score it later with the Brier score, (p − outcome)².

## Output format

Lead with the falsifiable claim in one sentence. Then use short labelled sections in the order above. Put the sample size, run length and kill threshold where they are easy to find. End with the bet: "Prior: N% that this holds. I'd change my mind if …".

If the user wants structured output, use this JSON shape:

```json
{
  "falsifiable_claim": "", "riskiest_assumption": "", "null_hypothesis": "",
  "primary_metric": {"name": "", "definition": "", "type": "proportion|mean"},
  "baseline": {"value": 0, "source": "benchmark name or 'estimate'"},
  "mde_relative": 0, "sample_size_per_arm": 0, "run_length_days": 0,
  "guardrails": [{"metric": "", "threshold": ""}],
  "kill_threshold": "", "cheapest_test": {"type": "", "cost": "", "time": ""},
  "premortem": [""], "prior_confidence": 0
}
```

## Sources

Popper, *The Logic of Scientific Discovery* (1959); Duke, *Thinking in Bets* (2018); Kohavi, Tang & Xu, *Trustworthy Online Controlled Experiments* (2020); Kohavi & Thomke, "The Surprising Power of Online Experiments", HBR (2017); Klein, "Performing a Project Premortem", HBR (2007); Nosek et al., "The preregistration revolution", PNAS (2018); Savoia, *The Right It* (2019); Tetlock & Gardner, *Superforecasting* (2015).
