# Change my mind

**Type a product opinion. Get the experiment that could prove it wrong.**

Live: https://navinaamuthan.github.io/change-my-mind/

![An experiment card](docs/card.png)

## The problem

Product teams argue about opinions: "guest checkout will lift conversion", "dark mode will help retention", "users will pay for AI summaries". The loudest view usually wins, and the idea ships without anyone saying what result would have proved it wrong. When ideas are tested, most don't win: at Google and Bing only about 10–20% of experiments produce positive results, and at Microsoft roughly a third do (Kohavi & Thomke, HBR 2017).

## What it does

You type an opinion. A real language model (Grok, Claude, GPT or any model on OpenRouter, or open models on Groq) designs the experiment using a ten-step method, and the page returns an experiment card with:

- the opinion rewritten as a **falsifiable claim**
- the **riskiest assumption** to test first
- the **null hypothesis**
- one **primary metric** and **guardrails**
- a **baseline from a public benchmark** with its source, or a red flag saying it's an estimate
- **sample size and run length**, computed in the browser, not by the model
- a **kill threshold** written before any data
- the **cheapest test** that produces real behaviour, and what comes next
- a **pre-mortem**: three ways the result could fool you
- your **confidence as a bet**, anchored on the base rate above

Then the card gets smarter than a template:

- **Outcome simulator.** Before you run anything, the page runs 3,000 Monte Carlo versions of your experiment. In each one, your stated confidence decides whether the idea really works, realistic data is generated at the planned sample size, and the pre-registered decision rule is applied. You see how often the test will say held, kill or inconclusive, the **false positive risk** (if it says "held", how likely it is that the idea still doesn't work) and the **miss rate**. Low-confidence ideas get a high false positive risk, which is the point Kohavi, Deng and Vermeer make in "A/B Testing Intuition Busters" (KDD 2022).
- **Power curve.** A chart of the chance of detecting each possible true lift at your sample size, with your MDE marked.
- **AI critic.** A second, independent model call grades the design from 1 to 5 on six criteria (falsifiability, riskiest assumption, metric validity, decision rule, test economy, threats) and names the two most valuable fixes. This is the LLM-as-judge evaluation pattern, used here as a second opinion on every design.
- **Bayesian confidence after.** When you enter real results, the card updates your confidence with Bayes' rule, comparing "no effect" against "an effect the size of the MDE", so "confidence after" is computed, not guessed.

Then you **log the bet**. When the test finishes, you enter users and conversions for each arm. The card checks for sample ratio mismatch, computes the lift, confidence interval and p-value, and applies the decision rule you committed to: held, killed, inconclusive, invalid or keep running. The outcome goes into the bets log, which scores your calibration with the Brier score.

## Design decisions

**The model writes, the code calculates.** Language models are unreliable at arithmetic and tend to invent statistics. The model proposes the baseline, the minimum detectable effect and the traffic; `js/stats.js` computes the sample size, run length and detectable lift. Those functions are unit-tested against hand calculations and Kohavi's 16σ²/δ² rule.

**Benchmarks are curated, not generated.** The model can only cite a benchmark from a fixed list, each read from its source. Anything else is shown as an estimate in red.

**One decision rule, set before the data.** Every card uses the same pre-registered rule (see METHOD.md, step 7), so a flat result can't be reinterpreted as a win after the fact.

**The key never reaches the browser.** GitHub Pages is static hosting, so any key in the page would be public. The site calls a small Cloudflare Worker ([`worker/worker.js`](worker/worker.js)) that holds the Groq key as a server-side secret and forwards requests to `openai/gpt-oss-120b`, falling back to `gpt-oss-20b` when the first model's free daily quota runs out, and shrinking the output budget when a request would exceed Groq's per-minute token limit. Upstream error details, which can name the account, are never passed to the browser. The Worker only accepts calls from this site, pins the model, caps output length and limits each visitor to 60 model calls an hour (30 designs, since each design is graded by a second call). Visitors need no setup. Add `?byok` to the URL to use your own OpenRouter, xAI or Groq key instead; that key stays in your browser's localStorage.

**Planning tells you when not to test.** If a test would take more than eight weeks at your traffic, the card says so. The dark-mode example shows this: a 5% lift on 7% day-30 retention needs about 85,000 users per arm.

## The casebook

The landing page has a flip-through casebook: eight opinions run through the method by hand, one per page. Turn pages with the arrows, the numbered index or the ← → keys. Every page is live: change any input and the sample size, simulation and power curve update.

| Opinion | Baseline | Cheapest test | Prior |
|---|---|---|---|
| Requiring a card for trials will increase revenue | 1.82% paid per visitor (derived from 18.2% trial-to-paid) | Holdout A/B | 40% |
| Guest checkout will increase conversion | 29.78% (Baymard) | Exit survey, then A/B | 45% |
| Users would pay for AI summaries | 2% upgrade CTR (estimate) | Fake door with price | 30% |
| Dark mode will improve retention | 7% day-30 (Adjust) | Existing data and a survey | 15% |
| Push reminders increase day-7 retention | 13% day-7 (Adjust) | A/B with holdout | 40% |
| Shorter subject lines get more clicks | 2.62% click (Mailchimp) | Email split test × 6 sends | 30% |
| A progress bar increases activation | 35% (estimate) | Funnel analysis, then A/B | 30% |
| Annual plans with 2 months free reduce churn | 4% (estimate) | A/B on upgrade page | 45% |

## Use it

Open the live site, type an opinion and press **Design the experiment**. That's it.

To use your own model instead, open the site with `?byok` at the end of the URL, press **⚙ Model**, pick OpenRouter, xAI or Groq, and paste your key.

## As a Claude Skill

[`skill/SKILL.md`](skill/SKILL.md) packages the same method as a Claude Skill, so Claude follows it in any conversation.

## Run locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
npm test                      # stats and parser unit tests
```

## Method and sources

See [METHOD.md](METHOD.md) for the full method and citations: Popper, Duke, Kohavi, Klein, Nosek, Savoia, Tetlock and the benchmark sources.

## License

MIT
