// The site's own model endpoint: a Cloudflare Worker (worker/worker.js) that
// holds the Groq key as a secret. Visitors use it with no setup.
// Add ?byok to the URL to use your own key instead.
export const HOSTED_API = "https://change-my-mind-api.navinagamuthan.workers.dev";
export const HOSTED_MODEL_LABEL = "open models on Groq (gpt-oss-120b, falling back to Llama 3.3 70B)";
