// Cloudflare Worker that lets the public site call Groq without exposing the
// key. The key lives in the Worker secret GROQ_API_KEY, never in the page or
// the repo.
//
// Deploy (dashboard): Workers & Pages -> Create -> Worker -> paste this file ->
// Deploy -> Settings -> Variables and Secrets -> add secret GROQ_API_KEY.
// Deploy (CLI): npx wrangler deploy worker/worker.js --name change-my-mind-api
//               npx wrangler secret put GROQ_API_KEY --name change-my-mind-api
//
// Protections: only the Pages origin may call it, the model is pinned, output
// length is capped, and each IP gets a small hourly allowance.

const ALLOWED_ORIGINS = ["https://navinaamuthan.github.io", "http://localhost:8000", "http://localhost:8765"];
const UPSTREAM = "https://api.groq.com/openai/v1/chat/completions";
// Tried in order. Groq's free tier gives each model its own daily token
// quota, so when one is used up (HTTP 429) the next one answers.
// (qwen3.8-27b and the Llama models are left out: on this key's free tier
// qwen allows only 1,000 output tokens a minute and Llama isn't enabled.)
const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
const MODEL = MODELS[0];
// Groq counts max_tokens against the per-minute token limit (8k on the free
// tier), so keep prompt + max_tokens under it. gpt-oss needs room to reason.
const MAX_TOKENS = 4500;
const PER_IP_PER_HOUR = 60; // each design uses 2 calls: designer + critic

const hits = new Map(); // per-isolate, best effort

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method === "GET") {
      const out = { ok: true, model: MODEL, fallbacks: MODELS.slice(1), configured: !!env.GROQ_API_KEY };
      if (new URL(request.url).searchParams.has("models") && env.GROQ_API_KEY) {
        // Which chat models this key can use (ids only; nothing about the account).
        const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` } });
        out.available = r.ok ? ((await r.json()).data || []).map((m) => m.id).sort() : `error ${r.status}`;
      }
      return json(out, 200, cors);
    }
    if (request.method !== "POST") return json({ error: { message: "POST only" } }, 405, cors);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: { message: "Forbidden origin" } }, 403, cors);
    if (!env.GROQ_API_KEY) return json({ error: { message: "Server key not configured" } }, 500, cors);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const hour = Math.floor(Date.now() / 3.6e6);
    const k = `${ip}:${hour}`;
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    if (hits.size > 5000) hits.clear();
    if (n > PER_IP_PER_HOUR) return json({ error: { message: "Hourly limit reached. Try again later." } }, 429, cors);

    let body;
    try { body = await request.json(); } catch { return json({ error: { message: "Bad JSON" } }, 400, cors); }
    if (!Array.isArray(body.messages) || body.messages.length > 6) return json({ error: { message: "Bad request" } }, 400, cors);
    if (JSON.stringify(body.messages).length > 20000) return json({ error: { message: "Request too large" } }, 413, cors);

    let last = null, lastDetail = "";
    const tried = [];
    const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 1) : 0.3;
    const call = (model, maxTokens) => fetch(UPSTREAM, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({ model, messages: body.messages, temperature, max_tokens: maxTokens }),
    });
    for (const model of MODELS) {
      let maxTokens = MAX_TOKENS;
      let upstream = await call(model, maxTokens);
      let detail = "";
      if (!upstream.ok) {
        try { detail = (await upstream.json()).error?.message || ""; } catch {}
        // A request bigger than the per-minute limit fails however long you
        // wait. Shrink the output budget to fit and try this model once more.
        const m = detail.match(/per minute.*?Limit (\d+), Used (\d+), Requested (\d+)/s);
        if (upstream.status === 429 && m) {
          const [limit, used, requested] = m.slice(1).map(Number);
          const fit = limit - used - (requested - maxTokens) - 100;
          if (fit >= 1200 && fit < maxTokens) {
            maxTokens = fit;
            upstream = await call(model, maxTokens);
            if (!upstream.ok) { try { detail = (await upstream.json()).error?.message || ""; } catch {} }
          }
        }
      }
      if (upstream.ok) {
        return new Response(upstream.body, { status: 200, headers: { ...cors, "Content-Type": "application/json", "X-Model": model } });
      }
      last = upstream.status;
      const clean = detail.replace(/org_[A-Za-z0-9]+/g, "org_…").replace(/https?:\/\/\S+/g, "");
      tried.push(`${model} → ${upstream.status}${upstream.status === 429 ? ` (${clean.match(/on (tokens|requests) per (minute|day) \((\w+)\)/)?.[0] || "rate limit"}, retry ${clean.match(/try again in ([\d.ms]+)/i)?.[1] || "later"})` : ""}`);
      lastDetail += ` [${model}: ${clean.slice(0, 220)}]`;
      // Fall through on quota, capacity or model-availability errors.
      if (![404, 413, 429, 498, 503].includes(upstream.status)) break;
    }
    const msg = last === 429
      ? `The free Groq quota is used up for now (${tried.join("; ")}). Quotas refill on a rolling 24-hour window, so try again in a few minutes, or browse the casebook below.`
      : `The model provider returned an error (${last}). Tried: ${tried.join(", ")}. ${lastDetail}`;
    return json({ error: { message: msg } }, last === 429 ? 429 : 502, cors);
  },
};
