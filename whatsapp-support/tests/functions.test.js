// Runs each Kapso function locally with the payload shape Kapso sends.
// Kapso functions have no exports, so the source is wrapped and evaluated.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function load(slug) {
  const src = readFileSync(new URL(`../functions/${slug}/index.js`, import.meta.url), "utf8");
  return new Function(`${src}\nreturn handler;`)();
}

async function run(slug, payload, env = {}) {
  const handler = load(slug);
  const req = new Request("https://local.test", { method: "POST", body: JSON.stringify(payload) });
  const res = await handler(req, env);
  return res.json();
}

const ctx = (vars, extra = {}) => ({
  execution_context: { vars, system: {}, context: { phone_number: "+972500000000", contact: { profile_name: "Test" } }, metadata: {} },
  ...extra,
});

const EDGES = ["faq", "ask", "ask_direct", "bug", "human"];

test("resolve-app: button press", async () => {
  const out = await run("resolve-app", ctx({ app_choice: { interactive: { button_reply: { id: "triptogether", title: "TripTogether" } } } }));
  assert.equal(out.vars.app, "triptogether");
  assert.equal(out.vars.app_name, "TripTogether");
});

test("resolve-app: typed Hebrew text", async () => {
  const out = await run("resolve-app", ctx({ app_choice: "יש לי בעיה ברשימת הקניות" }));
  assert.equal(out.vars.app, "smart_shopping");
  assert.equal(out.vars.app_choice_text, "יש לי בעיה ברשימת הקניות");
});

test("resolve-app: unknown text", async () => {
  const out = await run("resolve-app", ctx({ app_choice: "שלום" }));
  assert.equal(out.vars.app, "unknown");
  assert.equal(out.vars.app_name, "כללי");
});

test("route-topic: menu rows", async () => {
  for (const [id, edge, topic] of [
    ["faq_delete", "faq", "delete_account"],
    ["faq_privacy", "faq", "privacy"],
    ["faq_login", "faq", "login_sync"],
    ["ask", "ask", ""],
    ["bug", "bug", ""],
    ["human", "human", ""],
  ]) {
    const out = await run("route-topic", ctx({ topic_choice: { list_reply: { id, title: "x" } } }, { available_edges: EDGES }));
    assert.equal(out.next_edge, edge, id);
    assert.equal(out.vars.faq_topic, topic, id);
  }
});

test("route-topic: free text keywords", async () => {
  assert.equal((await run("route-topic", ctx({ topic_choice: "האפליקציה קורסת כל פעם" }, { available_edges: EDGES }))).next_edge, "bug");
  assert.equal((await run("route-topic", ctx({ topic_choice: "אפשר לדבר עם נציג?" }, { available_edges: EDGES }))).next_edge, "human");
  const del = await run("route-topic", ctx({ topic_choice: "איך מוחקים חשבון" }, { available_edges: EDGES }));
  assert.equal(del.next_edge, "faq");
  assert.equal(del.vars.faq_topic, "delete_account");
});

test("route-topic: other free text goes to the agent with the question", async () => {
  const out = await run("route-topic", ctx({ topic_choice: "איך מצטרפים לטיול של חבר?" }, { available_edges: EDGES }));
  assert.equal(out.next_edge, "ask_direct");
  assert.equal(out.vars.user_question, "איך מצטרפים לטיול של חבר?");
});

test("faq-answer: every app and topic has an answer", async () => {
  for (const app of ["smart_shopping", "triptogether", "woodfit", "unknown"]) {
    for (const topic of ["delete_account", "privacy", "login_sync"]) {
      const out = await run("faq-answer", ctx({ app, faq_topic: topic }));
      assert.ok(!out.vars.faq_text.startsWith("לא מצאתי"), `${app}/${topic}`);
      assert.ok(out.vars.faq_text.length < 4096, `${app}/${topic} fits a WhatsApp message`);
    }
  }
});

test("create-ticket: workflow node mode stores in KV and forwards", async () => {
  const stored = {};
  const env = { KV: { get: async () => null, put: async (k, v) => { stored[k] = JSON.parse(v); } }, TICKET_WEBHOOK_URL: "https://hook.test/x" };
  const realFetch = globalThis.fetch;
  let posted;
  globalThis.fetch = async (url, init) => { posted = JSON.parse(init.body); return new Response("ok"); };
  try {
    const out = await run("create-ticket", ctx({ app: "triptogether", app_name: "TripTogether", bug_description: "הצ'אט לא נטען", bug_device: "Pixel 8, Android 15" }), env);
    assert.match(out.vars.ticket_id, /^\d{4}-\d{4}$/);
    assert.equal(out.vars.ticket_forwarded, true);
    const t = stored[`ticket:${out.vars.ticket_id}`];
    assert.equal(t.app, "triptogether");
    assert.equal(t.device, "Pixel 8, Android 15");
    assert.equal(t.customer_phone, "+972500000000");
    assert.equal(posted.ticket_id, out.vars.ticket_id);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("create-ticket: agent tool mode", async () => {
  const out = await run("create-ticket", ctx({}, { input: { type: "purchase", app: "triptogether", summary: "Premium not unlocked" } }));
  assert.match(out.ticket_id, /^\d{4}-\d{4}$/);
  assert.equal(out.forwarded, false);
});

test("create-ticket: long text is clipped for emit_event limits", async () => {
  const out = await run("create-ticket", ctx({ bug_description: "א".repeat(5000) }));
  assert.ok(Buffer.byteLength(out.vars.ticket_summary) <= 1024);
  assert.ok(out.vars.ticket_summary.endsWith("…"));
});

function memoryKV() {
  const data = {};
  return { data, get: async (k) => data[k] ?? null, put: async (k, v) => { data[k] = v; } };
}

test("create-ticket: daily limit per phone returns the latest ticket and stops storing", async () => {
  const KV = memoryKV();
  const ids = [];
  for (let i = 0; i < 7; i++) {
    const out = await run("create-ticket", ctx({ bug_description: `bug ${i}` }), { KV });
    ids.push(out.vars);
  }
  const stored = Object.keys(KV.data).filter((k) => k.startsWith("ticket:"));
  assert.ok(stored.length <= 5, `stored ${stored.length}`);
  assert.equal(ids[6].ticket_rate_limited, true);
  assert.equal(ids[6].ticket_id, ids[4].ticket_id);
  assert.equal(ids[0].ticket_rate_limited, false);
});

test("create-ticket: webhook must be https, gets the secret header, and no redirects", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response("ok"); };
  try {
    const insecure = await run("create-ticket", ctx({ bug_description: "x" }), { TICKET_WEBHOOK_URL: "http://hook.test" });
    assert.equal(insecure.vars.ticket_forwarded, false);
    assert.equal(calls.length, 0);

    const out = await run("create-ticket", ctx({ bug_description: "x" }), { TICKET_WEBHOOK_URL: "https://hook.test", TICKET_WEBHOOK_SECRET: "s3cret" });
    assert.equal(out.vars.ticket_forwarded, true);
    assert.equal(calls[0].init.headers["X-Ticket-Secret"], "s3cret");
    assert.equal(calls[0].init.redirect, "manual");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("create-ticket: a redirect from the webhook is not counted as delivered", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: "https://elsewhere.test" } });
  try {
    const out = await run("create-ticket", ctx({ bug_description: "x" }), { TICKET_WEBHOOK_URL: "https://hook.test" });
    assert.equal(out.vars.ticket_forwarded, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});
