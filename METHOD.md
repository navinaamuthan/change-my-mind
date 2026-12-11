# The method: designing the experiment that could change your mind

Most product opinions are never tested. They are argued.

**Scope.** The method is for product changes whose effect shows up in user behaviour within weeks: conversion, activation, retention, clicks. It is weaker for long-horizon claims (brand, 12-month churn), where it designs a test of the leading indicator and says so. This method turns an opinion into a bet with stated odds and a test that could lose it. It has ten steps. Each step comes from a source that has held up in practice, listed at the end.

## 1. Make the claim falsifiable

Karl Popper's test for a scientific claim is that some possible observation could show it to be false. "Users love simple onboarding" fails that test. "New signups who see a 4-step progress bar complete activation within 7 days more often than those who don't" passes it.

A falsifiable product claim names five things:

| Part | Example |
|---|---|
| Population | new signups on web |
| Change | 4-step progress bar in onboarding |
| Metric | 7-day activation rate |
| Direction | higher |
| Time window | within 7 days, over a 3-week test |

If one of these can't be filled in, the opinion is not ready to test. Saying so is a useful result in itself.

## 2. Find the riskiest assumption

Every claim rests on assumptions. Test the one that is most uncertain and that would do the most damage if it were false. Alberto Savoia calls the cheap early version of this "pretotyping": find out whether people want the thing before building it. David Bland and Alex Osterwalder rank assumptions by importance and by how much evidence already exists, and start in the "important, no evidence" corner.

## 3. State the null hypothesis

Write down what "nothing happened" looks like before collecting data: "7-day activation is the same in both arms." This keeps a flat result from being reinterpreted as a win.

## 4. Choose one primary metric and some guardrails

Kohavi, Tang and Xu (2020) recommend one Overall Evaluation Criterion that the decision rests on, plus guardrail metrics that must not get worse (revenue, latency, unsubscribes, refunds). With many primary metrics, one will move by chance and become the story.

## 5. Anchor the baseline in real data

Sample size depends heavily on the baseline rate. The tool uses public benchmarks where they fit, each with its source:

| Metric | Value | Source |
|---|---|---|
| Cart abandonment | 70.22% (50 studies) | Baymard Institute, updated Oct 2026 |
| Email open / click rate | 35.63% / 2.62% | Mailchimp benchmarks, Dec 2023 |
| Trial to paid, no card / card required | 18.2% / 48.8% | FirstPageSage via Crazy Egg |
| Freemium to paid | 2.6% | FirstPageSage via Crazy Egg |
| Mobile retention day 1 / 7 / 30 | 26% / 13% / 7% | Adjust, 2024 |

When nothing fits, the card says so in red and asks for your own number. The model is never allowed to present a guess as a benchmark.

## 6. Set the minimum detectable effect and compute power

The minimum detectable effect (MDE) is the smallest change that would change your decision. Smaller MDEs need much larger samples, roughly four times the users for half the effect.

For a rate, the tool uses the standard two-sided two-proportion z-test with pooled variance under H0:

n per arm = [z(1−α/2)·√(2p̄(1−p̄)) + z(1−β)·√(p₁(1−p₁) + p₂(1−p₂))]² / (p₂ − p₁)²

For a mean, n per arm = 2(z(1−α/2) + z(1−β))²σ²/δ², which at α = 0.05 and 80% power is Kohavi's rule of thumb n ≈ 16σ²/δ².

The tool also reports run length at your daily traffic and the smallest lift you could detect in four weeks. If the run is longer than eight weeks, it flags the test as impractical and suggests a leading metric or a bolder change. That result is common, and it is the most useful thing a planning tool can tell you.

These numbers are computed in the browser by `js/stats.js` and checked by unit tests. The model proposes the inputs; it does not do the arithmetic.

## 7. Write the decision rule before seeing data

Decide in advance what each possible result means. This is pre-registration, which Nosek et al. (2018) argue is the main defence against reading what you hoped for into noisy data. The tool uses one rule for every test, with the minimum detectable effect from step 6 as the line between "matters" and "doesn't":

| Result after the planned sample | Verdict |
|---|---|
| Sample ratio mismatch (chi-square p < 0.001) | **Invalid.** The split is broken; fix it before reading anything else (Kohavi et al., 2020, ch. 21). |
| Fewer units than planned | **Keep running.** Stopping when the result looks good ("peeking") inflates false positives. |
| 95% CI for the lift is entirely above zero | **Held.** The claim survived a test that could have killed it. Check guardrails before shipping. |
| 95% CI upper bound is below the MDE | **Killed.** Any real effect is too small to be worth it. |
| Anything else | **Inconclusive.** Decide on cost, or run a larger test. Don't call it a win. |

The kill threshold on each card states this rule in plain words for that opinion. If you need to look at results before the planned sample, use a sequential method designed for it rather than repeated fixed-sample tests.

## 8. Run the cheapest test that produces real behaviour

The order is roughly: existing data, then a fake door or painted door, a smoke-test landing page, a concierge or Wizard-of-Oz service, a pre-sale, and finally a full A/B test. Surveys are a last resort because what people say and what they do differ (Fitzpatrick, *The Mom Test*). Each rung should be passed before paying for the next.

## 9. Run a pre-mortem

Gary Klein's pre-mortem asks the team to assume the project has already failed and explain why. Research on "prospective hindsight" (Mitchell, Russo & Pennington, 1989) found that imagining an outcome has already happened makes people better at naming its causes. Here the question is: "the test said yes, and we were still wrong. How?" Typical answers are novelty effects, self-selection, sample ratio mismatch, seasonality and switching metrics mid-test.

## 10. State your confidence as a bet, then score it

Annie Duke's question "Wanna bet?" turns an opinion into a probability. The tool asks for a prior from 1% to 99% that the claim is true, anchored on the outside view (Kahneman & Lovallo, 1993): at Google and Bing only about 10–20% of experiments produce positive results, and at Microsoft about one third are positive, one third neutral and one third negative (Kohavi & Thomke, 2017). Starting above 50% needs a reason. These rates describe ideas that reached an A/B test at companies with mature experimentation, so they are a reference class, not a law: an idea already backed by a cheap test can start higher.

After the test, the bets log records the outcome and your updated confidence, and scores each resolved bet with the Brier score, (forecast − outcome)². A Brier score of 0 is perfect and 0.25 is what always saying 50% earns. Inconclusive and invalid results are left out of the score, and the log shows how many there are, because a log that quietly drops its losses is not calibrated. Tetlock and Gardner show that keeping score like this is how forecasters improve.

## 11. Simulate the test before running it

A design can be correct and still be a bad bet. Before running, the tool simulates the experiment 3,000 times. In each run the idea works with probability equal to your stated confidence; the data is drawn at the planned sample size and judged by the step-7 rule. This gives the probability of each verdict, the miss rate, and the **false positive risk**: the share of "held" verdicts where the idea doesn't actually work. With a 10% prior and 80% power, roughly one in five "wins" is false even at α = 0.05, which is why Kohavi, Deng and Vermeer (2022) recommend replicating surprising wins from low-prior ideas.

## 12. Grade the design with an independent critic

A second model call reviews each design as a sceptical experimentation lead, scoring six criteria from 1 to 5 and naming the two most valuable fixes (the LLM-as-judge pattern; Zheng et al., 2023). The critic sees only the finished design, not the prompt that produced it, so its view is independent of the designer's reasoning. It is a second opinion and is labelled as one.

## 13. Update your confidence with Bayes' rule

After the test, confidence is updated rather than re-guessed. The tool compares two hypotheses, no effect and an effect equal to the MDE, using the normal likelihood of the observed difference, and applies Bayes' rule to your prior. This is deliberately simple and transparent; a full Bayesian analysis would place a distribution over effect sizes.

## Sources

- Popper, K. (1959). *The Logic of Scientific Discovery*. Hutchinson. (Original German edition 1934.)
- Duke, A. (2018). *Thinking in Bets: Making Smarter Decisions When You Don't Have All the Facts*. Portfolio.
- Kohavi, R., Tang, D., & Xu, Y. (2020). *Trustworthy Online Controlled Experiments: A Practical Guide to A/B Testing*. Cambridge University Press.
- Kohavi, R., Tang, D., Xu, Y., et al. on sample ratio mismatch: see *Trustworthy Online Controlled Experiments*, chapter 21, "Sample Ratio Mismatch and Other Trust-Related Guardrail Metrics".
- Kohavi, R., & Thomke, S. (2017). The Surprising Power of Online Experiments. *Harvard Business Review*, 95(5). https://hbr.org/2017/09/the-surprising-power-of-online-experiments
- Klein, G. (2007). Performing a Project Premortem. *Harvard Business Review*, 85(9), 18–19.
- Mitchell, D. J., Russo, J. E., & Pennington, N. (1989). Back to the future: Temporal perspective in the explanation of events. *Journal of Behavioral Decision Making*, 2(1), 25–38.
- Kahneman, D., & Lovallo, D. (1993). Timid Choices and Bold Forecasts: A Cognitive Perspective on Risk Taking. *Management Science*, 39(1), 17–31.
- Nosek, B. A., Ebersole, C. R., DeHaven, A. C., & Mellor, D. T. (2018). The preregistration revolution. *PNAS*, 115(11), 2600–2606.
- Savoia, A. (2019). *The Right It: Why So Many Ideas Fail and How to Make Sure Yours Succeed*. HarperOne.
- Bland, D. J., & Osterwalder, A. (2019). *Testing Business Ideas*. Wiley.
- Fitzpatrick, R. (2013). *The Mom Test*. CreateSpace.
- Tetlock, P. E., & Gardner, D. (2015). *Superforecasting: The Art and Science of Prediction*. Crown.
- Kohavi, R., Deng, A., & Vermeer, L. (2022). A/B Testing Intuition Busters: Common Misunderstandings in Online Controlled Experiments. *Proceedings of KDD 2022*.
- Zheng, L., et al. (2023). Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. *NeurIPS 2023 Datasets and Benchmarks*.
- Brier, G. W. (1950). Verification of forecasts expressed in terms of probability. *Monthly Weather Review*, 78(1), 1–3.
- Benchmarks: [Baymard Institute](https://baymard.com/lists/cart-abandonment-rate), [Mailchimp](https://mailchimp.com/resources/email-marketing-benchmarks/), [Crazy Egg / FirstPageSage](https://www.crazyegg.com/blog/free-to-paid-conversion-rate/), [Adjust](https://www.adjust.com/blog/what-makes-a-good-retention-rate/). All read on 11 December 2026.
