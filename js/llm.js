import { HOSTED_API, HOSTED_MODEL_LABEL } from "./config.js?v=5";

// Calls a real model from the browser. The key is read from localStorage and
// sent only to the provider the user picked. Nothing is sent anywhere else.

export const BYOK = typeof location !== "undefined" && new URLSearchParams(location.search).has("byok");

export const PROVIDERS = {
  hosted: {
    label: "Change My Mind server",
    chatUrl: HOSTED_API,
    modelsUrl: "",
    defaultModel: HOSTED_MODEL_LABEL,
    keyHint: "",
    keyUrl: "",
  },
  openrouter: {
    label: "OpenRouter",
    chatUrl: "https://openrouter.ai/api/v1/chat/completions",
    modelsUrl: "https://openrouter.ai/api/v1/models",
    defaultModel: "x-ai/grok-4.7",
    keyHint: "sk-or-…",
    keyUrl: "https://openrouter.ai/keys",
  },
  xai: {
    label: "xAI (Grok) direct",
    chatUrl: "https://api.x.ai/v1/chat/completions",
    modelsUrl: "https://api.x.ai/v1/models",
    defaultModel: "grok-4.7",
    keyHint: "xai-…",
    keyUrl: "https://console.x.ai/",
  },
  groq: {
    label: "Groq (fast open models)",
    chatUrl: "https://api.groq.com/openai/v1/chat/completions",
    modelsUrl: "https://api.groq.com/openai/v1/models",
    defaultModel: "openai/gpt-oss-120b",
    keyHint: "gsk_…",
    keyUrl: "https://console.groq.com/keys",
  },
  proxy: {
    label: "My own proxy (Cloudflare Worker)",
    chatUrl: "", // user supplies; see worker/worker.js
    modelsUrl: "",
    defaultModel: "x-ai/grok-4.7",
    keyHint: "not needed, the proxy holds the key",
    keyUrl: "",
  },
};

const LS = "cmm.settings.v1";

export function loadSettings() {
  const hosted = { provider: "hosted", model: "", key: "", proxyUrl: "" };
  if (HOSTED_API && !BYOK) return hosted;
  try {
    const s = { provider: "openrouter", model: "", key: "", proxyUrl: "", ...JSON.parse(localStorage.getItem(LS) || "{}") };
    if (s.provider === "hosted" && !HOSTED_API) s.provider = "openrouter";
    return s;
  } catch {
    return { ...hosted, provider: "openrouter" };
  }
}

export function saveSettings(s) {
  localStorage.setItem(LS, JSON.stringify(s));
}

export function clearKey() {
  const s = loadSettings();
  s.key = "";
  saveSettings(s);
}

function endpoint(s) {
  return s.provider === "proxy" ? s.proxyUrl : PROVIDERS[s.provider].chatUrl;
}

export async function listModels(s) {
  const p = PROVIDERS[s.provider];
  if (!p.modelsUrl) return [];
  const needsAuth = s.provider === "xai" || s.provider === "groq";
  if (needsAuth && !s.key) return [];
  const headers = needsAuth ? { Authorization: `Bearer ${s.key}` } : {};
  const r = await fetch(p.modelsUrl, { headers });
  if (!r.ok) throw new Error(`Model list failed (${r.status})`);
  const j = await r.json();
  return (j.data || []).filter((m) => m.active !== false).map((m) => m.id).sort();
}

export async function chat(s, messages, { temperature = 0.3 } = {}) {
  const url = endpoint(s);
  if (!url) throw new Error("Set a proxy URL in Settings first.");
  const headers = { "Content-Type": "application/json" };
  if (s.provider !== "proxy" && s.provider !== "hosted") {
    if (!s.key) throw new Error("Add your API key in Settings. It stays in this browser only.");
    headers.Authorization = `Bearer ${s.key}`;
  }
  if (s.provider === "openrouter") {
    headers["HTTP-Referer"] = location.origin;
    headers["X-Title"] = "Change My Mind";
  }
  const model = s.model || PROVIDERS[s.provider].defaultModel;
  let r;
  try {
    r = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, messages, temperature }),
    });
  } catch (e) {
    throw new Error(
      s.provider === "hosted" ? `Could not reach the model server: ${e.message}` : s.provider === "xai"
        ? "The browser could not reach api.x.ai. xAI may block direct browser calls (CORS). Use OpenRouter with a Grok model, or the proxy option."
        : `Network error: ${e.message}`
    );
  }
  const text = await r.text();
  if (!r.ok) {
    let msg = text;
    try { msg = JSON.parse(text).error?.message || text; } catch {}
    throw new Error(`${PROVIDERS[s.provider].label} returned ${r.status}: ${msg.slice(0, 300)}`);
  }
  const j = JSON.parse(text);
  return {
    content: j.choices?.[0]?.message?.content ?? "",
    model: j.model || model,
    usage: j.usage || null,
  };
}

// Pull the first complete JSON object out of a model reply.
export function extractJson(text) {
  const cleaned = text.replace(/```(?:json)?/gi, "");
  const start = cleaned.indexOf("{");
  if (start < 0) throw new Error("No JSON object in the reply");
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(cleaned.slice(start, i + 1));
  }
  throw new Error("Reply was cut off before the JSON closed");
}

const REQUIRED = ["falsifiable_claim", "riskiest_assumption", "null_hypothesis",
  "primary_metric", "baseline", "mde_relative", "kill_threshold", "cheapest_test", "prior_confidence"];

export function validateCard(c) {
  const missing = REQUIRED.filter((k) => c[k] === undefined || c[k] === null);
  if (missing.length) throw new Error(`Model reply is missing: ${missing.join(", ")}`);
  c.prior_confidence = Math.min(0.99, Math.max(0.01, Number(c.prior_confidence)));
  c.mde_relative = Math.abs(Number(c.mde_relative));
  if (c.mde_relative > 1 && c.mde_relative < 100) c.mde_relative /= 100; // "10" meaning 10%
  return c;
}
