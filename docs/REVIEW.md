# Critique log

The method doc, README and tool went through three rounds of critique before release. Each round asked: what would a sceptical experimentation lead, a statistician and a security reviewer object to? Changes are listed so the reasoning is visible.

## Round 1

| Objection | Change |
|---|---|
| The kill threshold was free text, so every card could use a different, vague rule. | One pre-registered decision rule for all cards: invalid, keep running, held, killed, inconclusive (METHOD.md step 7). The prompt tells the model to state that rule for its opinion. |
| The tool stopped at planning. "Confidence after" had no evidence behind it. | Added a result checker to every card: lift, 95% CI, p-value, sample ratio mismatch test and an automatic verdict that can be recorded on the bet. |
| No check for sample ratio mismatch, the most common sign of a broken A/B test (Kohavi et al., ch. 21). | Chi-square SRM check; p < 0.001 marks the test invalid before any other verdict. |
| "Most opinions are wrong" overstated the Kohavi & Thomke figure, which is about tested ideas. | Reworded in README; METHOD.md now says the base rate is a reference class from mature experimentation programmes, not a law. |
| The API key in localStorage is only as safe as the page is from injected scripts. | All model output is escaped, and a Content Security Policy blocks inline and third-party scripts. |
| The method didn't say where it fails. | Added a scope note: it is weaker for long-horizon claims and tests a leading indicator instead. |

## Round 2

| Objection | Change |
|---|---|
| Dropping inconclusive results from the Brier score hides losses. | The bets log shows inconclusive and invalid counts next to the score, and "invalid" is a recordable outcome. |
| The relative CI divides by the control rate and ignores its uncertainty. | Documented in code; the error is small at the sample sizes the tool plans for. |
| The Skill and the site could drift apart. | SKILL.md updated to the same decision rule and benchmark list. |
| Does it work on a phone? | Checked at 390 px wide: no horizontal overflow. |

## Round 3

No material objections left. Known limitations, accepted for v1:

- The result checker handles two-arm tests on rates. Means and multi-arm tests are planned but not analysed.
- No sequential-testing method; the tool tells you not to peek instead.
- Model output quality depends on the model chosen. The numbers do not: they come from `js/stats.js`, covered by unit tests.

## Round 4: making it smarter

| Objection | Change |
|---|---|
| A correct design can still be a bad bet: with a low prior, most "wins" are false. | Monte Carlo outcome simulator on every card: verdict probabilities, false positive risk and miss rate, using the same decision rule as real results. |
| Power was one number at one effect size. | Power curve across true lifts, with the MDE marked. |
| The model grades its own homework. | Independent LLM-as-judge critic scores each design on a six-part rubric and names fixes. |
| "Confidence after" was typed in by hand. | Computed with Bayes' rule from the actual result and the stated prior. |
| Worked examples were a long scroll on a separate tab. | Flip-through casebook on the landing page with page index and keyboard navigation. |

## How it was tested

- `npm test`: 26 unit tests for the statistics (including the simulator against known false-positive and power rates), the JSON parser, the worked examples and the proxy Worker.
- A headless-browser run of the full flow with a stubbed model reply: settings, a malformed first reply that triggers the repair retry, the card, logging a bet, the result checker, recording the outcome and the calibration score.
