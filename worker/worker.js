// Optional Cloudflare Worker proxy, for when you want to share the site with
// people who don't have their own key. The key lives in a Worker secret, never
// in the page or the repo.
//
// Deploy:
//   npm create cloudflare@latest change-my-mind-proxy   (choose "Hello World" Worker)
//   copy this file over src/index.js
//   npx wrangler secret put OPENROUTER_API_KEY
//   npx wrangler deploy
// Then pick "My own proxy" in the site's Model settings and paste the Worker URL.
//
// Anyone who can load your site can spend through this proxy, so set a credit
// limit on the OpenRouter key and keep ALLOWED_ORIGIN to your Pages domain.

const ALLOWED_ORIGIN = "https://navinaamuthan.github.io";
const UPSTREAM = "https://openrouter.ai/api/v1/chat/completions";
const ALLOWED_MODELS = null; // e.g. ["x-ai/grok-4.7"] to pin models

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, HTTP-Referer, X-Title",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return new Response("POST only", { status: 405, headers: cors });
    if (request.headers.get("Origin") !== ALLOWED_ORIGIN) return new Response("Forbidden origin", { status: 403, headers: cors });

    let body;
    try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors }); }
    if (ALLOWED_MODELS && !ALLOWED_MODELS.includes(body.model)) {
      return new Response(JSON.stringify({ error: { message: "Model not allowed" } }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }
    body.max_tokens = Math.min(body.max_tokens || 2500, 2500);

    const upstream = await fetch(UPSTREAM, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": ALLOWED_ORIGIN,
        "X-Title": "Change My Mind",
      },
      body: JSON.stringify(body),
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  },
};
