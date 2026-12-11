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

Then you **log the bet**. When the test finishes, you enter users and conversions for each arm. The card checks for sample ratio mismatch, computes the lift, confidence interval and p-value, and applies the decision rule you committed to: held, killed, inconclusive, invalid or keep running. The outcome goes into the bets log, which scores your calibration with the Brier score.

## Design decisions

**The model writes, the code calculates.** Language models are unreliable at arithmetic and tend to invent statistics. The model proposes the baseline, the minimum detectable effect and the traffic; `js/stats.js` computes the sample size, run length and detectable lift. Those functions are unit-tested against hand calculations and Kohavi's 16σ²/δ² rule.

**Benchmarks are curated, not generated.** The model can only cite a benchmark from a fixed list, each read from its source. Anything else is shown as an estimate in red.

**One decision rule, set before the data.** Every card uses the same pre-registered rule (see METHOD.md, step 7), so a flat result can't be reinterpreted as a win after the fact.

**Bring your own key.** GitHub Pages is static hosting, so any key in the page would be public. Instead, you paste your OpenRouter or xAI key in Model settings. It is stored only in your browser's localStorage and sent only to the provider you choose. All model output is HTML-escaped and a Content Security Policy blocks inline scripts, which protects the stored key from injected code. For sharing with people who have no key, `worker/worker.js` is a small Cloudflare Worker that keeps the key as a server-side secret.

**Planning tells you when not to test.** If a test would take more than eight weeks at your traffic, the card says so. The dark-mode example shows this: a 5% lift on 7% day-30 retention needs about 85,000 users per arm.

## Worked examples

The Worked examples tab has eight opinions run through the method by hand. Change any input and the numbers update.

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

1. Open the live site and press **⚙ Model**.
2. Choose **OpenRouter** (recommended; Grok models are available there as `x-ai/grok-4.7` (the default)) and paste a key from https://openrouter.ai/keys. Set a credit limit on the key.
3. Press **Test connection**, then **Save**.
4. Type an opinion and press **Design the experiment**.

Groq (a different company from Grok: fast hosting for open models such as Llama and gpt-oss) is also supported with a `gsk_` key from https://console.groq.com/keys. xAI direct is also offered. If xAI blocks browser requests (CORS), the page says so; use Grok through OpenRouter instead.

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
