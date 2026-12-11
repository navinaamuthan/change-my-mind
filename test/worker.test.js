import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/worker.js";

const ORIGIN = "https://navinaamuthan.github.io";
const env = { GROQ_API_KEY: "test-secret" };
const req = (body, origin = ORIGIN, method = "POST") =>
  new Request("https://w.example/", { method, headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": Math.random().toString() }, body: method === "POST" ? JSON.stringify(body) : undefined });

test("forwards to Groq with the secret and a pinned model", async () => {
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response('{"choices":[{"message":{"content":"ok"}}]}', { status: 200 }); };
  const r = await worker.fetch(req({ model: "something-expensive", messages: [{ role: "user", content: "hi" }], max_tokens: 99999 }), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(seen.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(seen.init.headers.Authorization, "Bearer test-secret");
  const sent = JSON.parse(seen.init.body);
  assert.equal(sent.model, "openai/gpt-oss-120b");
  assert.equal(sent.max_tokens, 4500);
});

test("rejects other origins and never leaks the key", async () => {
  const r = await worker.fetch(req({ messages: [] }, "https://evil.example"), env);
  assert.equal(r.status, 403);
  assert.ok(!(await r.text()).includes("test-secret"));
});

test("health check reports configuration without the key", async () => {
  const r = await worker.fetch(req(null, ORIGIN, "GET"), env);
  const j = await r.json();
  assert.equal(j.configured, true);
  assert.ok(!JSON.stringify(j).includes("test-secret"));
});

test("rate limits a single IP", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  const mk = () => new Request("https://w.example/", { method: "POST", headers: { Origin: ORIGIN, "CF-Connecting-IP": "1.2.3.4" }, body: JSON.stringify({ messages: [{ role: "user", content: "x" }] }) });
  let last;
  for (let i = 0; i < 61; i++) last = await worker.fetch(mk(), env);
  assert.equal(last.status, 429);
});

test("falls back to the next model on 429 and hides upstream error details", async () => {
  const tried = [];
  globalThis.fetch = async (url, init) => {
    const m = JSON.parse(init.body).model; tried.push(m);
    if (m === "openai/gpt-oss-120b") return new Response('{"error":{"message":"org_secret rate limit"}}', { status: 429 });
    return new Response('{"model":"' + m + '","choices":[{"message":{"content":"ok"}}]}', { status: 200 });
  };
  const r = await worker.fetch(req({ messages: [{ role: "user", content: "hi" }] }), env);
  assert.equal(r.status, 200);
  assert.deepEqual(tried, ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);

  globalThis.fetch = async () => new Response('{"error":{"message":"org_secret rate limit"}}', { status: 429 });
  const r2 = await worker.fetch(req({ messages: [{ role: "user", content: "hi" }] }), env);
  assert.equal(r2.status, 429);
  assert.ok(!(await r2.text()).includes("org_secret"));
});

test("shrinks max_tokens to fit a per-minute limit and retries the same model", async () => {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body); sent.push([b.model, b.max_tokens]);
    if (b.model === "openai/gpt-oss-120b" && b.max_tokens === 4500)
      return new Response(JSON.stringify({ error: { message: "Rate limit reached for model in organization org_abc on tokens per minute (TPM): Limit 6000, Used 0, Requested 7300. Please try again in 13s." } }), { status: 429 });
    return new Response('{"choices":[{"message":{"content":"ok"}}]}', { status: 200 });
  };
  const r = await worker.fetch(req({ messages: [{ role: "user", content: "hi" }] }), env);
  assert.equal(r.status, 200);
  assert.deepEqual(sent, [["openai/gpt-oss-120b", 4500], ["openai/gpt-oss-120b", 3100]]);
});
