// Public baselines the tool can anchor on. Each one was read from its source
// on 2026-12-11. When no benchmark fits, the card says the baseline is a model
// estimate that must be replaced with your own data before running anything.

export const BENCHMARKS = {
  checkout_completion: {
    label: "Cart-to-order completion rate",
    value: 0.2978,
    note: "1 − 70.22% average documented cart abandonment (50 studies, 2006–2025)",
    source: "Baymard Institute, Cart Abandonment Rate Statistics (updated Oct 2026)",
    url: "https://baymard.com/lists/cart-abandonment-rate",
  },
  email_open_rate: {
    label: "Email open rate (all industries)",
    value: 0.3563,
    note: "Inflated since Apple Mail Privacy Protection (2021); prefer clicks as a primary metric",
    source: "Mailchimp Email Marketing Benchmarks (data as of Dec 2023)",
    url: "https://mailchimp.com/resources/email-marketing-benchmarks/",
  },
  email_click_rate: {
    label: "Email click rate (all industries)",
    value: 0.0262,
    note: "Clicks per delivered email",
    source: "Mailchimp Email Marketing Benchmarks (data as of Dec 2023)",
    url: "https://mailchimp.com/resources/email-marketing-benchmarks/",
  },
  trial_to_paid_opt_in: {
    label: "SaaS free trial to paid, no card required",
    value: 0.182,
    note: "FirstPageSage dataset of 86 SaaS companies, as reported by Crazy Egg",
    source: "Crazy Egg, Free-to-Paid Conversion Rates Explained",
    url: "https://www.crazyegg.com/blog/free-to-paid-conversion-rate/",
  },
  trial_to_paid_opt_out: {
    label: "SaaS free trial to paid, card required",
    value: 0.488,
    note: "Same dataset; fewer people start a card-required trial, so compare per visitor, not per trial",
    source: "Crazy Egg, Free-to-Paid Conversion Rates Explained",
    url: "https://www.crazyegg.com/blog/free-to-paid-conversion-rate/",
  },
  freemium_to_paid: {
    label: "Freemium to paid conversion",
    value: 0.026,
    note: "FirstPageSage, as reported by Crazy Egg",
    source: "Crazy Egg, Free-to-Paid Conversion Rates Explained",
    url: "https://www.crazyegg.com/blog/free-to-paid-conversion-rate/",
  },
  app_retention_d1: {
    label: "Mobile app day-1 retention (median, all verticals)",
    value: 0.26,
    note: "Day 7 is 13%, day 30 is 7%",
    source: "Adjust, What makes a good retention rate (2024)",
    url: "https://www.adjust.com/blog/what-makes-a-good-retention-rate/",
  },
  app_retention_d7: {
    label: "Mobile app day-7 retention (median, all verticals)",
    value: 0.13,
    note: "Day 1 is 26%, day 30 is 7%",
    source: "Adjust, What makes a good retention rate (2024)",
    url: "https://www.adjust.com/blog/what-makes-a-good-retention-rate/",
  },
  app_retention_d30: {
    label: "Mobile app day-30 retention (median, all verticals)",
    value: 0.07,
    note: "Day 1 is 26%, day 7 is 13%",
    source: "Adjust, What makes a good retention rate (2024)",
    url: "https://www.adjust.com/blog/what-makes-a-good-retention-rate/",
  },
};

// The outside view for your prior: how often product ideas actually win.
export const REFERENCE_CLASS = {
  text: "At Google and Bing only about 10–20% of experiments generate positive results; at Microsoft as a whole one third are positive, one third neutral and one third negative.",
  source: "Kohavi & Thomke, “The Surprising Power of Online Experiments”, Harvard Business Review, Sep–Oct 2017",
  url: "https://hbr.org/2017/09/the-surprising-power-of-online-experiments",
};

export function benchmarkListForPrompt() {
  return Object.entries(BENCHMARKS)
    .map(([k, b]) => `- ${k}: ${b.label} = ${(b.value * 100).toFixed(2)}% (${b.source})`)
    .join("\n");
}
