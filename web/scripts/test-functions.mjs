// Tests for netlify/functions/chat.mjs with a fake Claude client (no API key, no cost).
import assert from "node:assert/strict";
import { marked } from "marked";
import { makeHandler } from "../netlify/functions/chat.mjs";

const calls = [];
let scriptedTools = null; // optional list of server tool names for the next streamed answer
let scriptedBlocks = null; // optional raw content blocks (e.g. tool errors) for the next streamed answer
let roundScript = null, roundIdx = 0; // optional per-round scripts: [{ uses, blocks, stop }]
let scriptedUses = null; // optional server_tool_use blocks with streamed JSON input
let planFails = false, factsFail = false;
const fakeClient = {
  beta: { messages: { stream(params) {
    calls.push({ kind: "stream", params });
    const words = ["Hello ", "from ", params.model];
    const searching = params.tools && params.messages.at(-1).role === "user"; // first round of a web answer
    const round = roundScript ? roundScript[Math.min(roundIdx++, roundScript.length - 1)] : null; // per-round script (pause_turn tests)
    return {
      async *[Symbol.asyncIterator]() {
        if (round) {
          for (const [i, u] of (round.uses || []).entries()) {
            yield { type: "content_block_start", index: i, content_block: { type: "server_tool_use", id: u.id, name: u.name, input: {} } };
            for (const partial_json of u.json) yield { type: "content_block_delta", index: i, delta: { type: "input_json_delta", partial_json } };
            yield { type: "content_block_stop", index: i };
          }
          for (const block of round.blocks || []) yield { type: "content_block_start", index: 50, content_block: block };
          yield { type: "content_block_delta", delta: { type: "text_delta", text: "ok" } };
          return;
        }
        if (searching) for (const name of scriptedTools || ["web_search"]) yield { type: "content_block_start", content_block: { type: "server_tool_use", name } };
        // scriptedUses: [{ id, name, json: [partial strings] }] stream as start + input_json_delta + stop, keyed by index.
        if (searching) for (const [i, u] of (scriptedUses || []).entries()) {
          yield { type: "content_block_start", index: 100 + i, content_block: { type: "server_tool_use", id: u.id, name: u.name, input: {} } };
          for (const partial_json of u.json) yield { type: "content_block_delta", index: 100 + i, delta: { type: "input_json_delta", partial_json } };
          yield { type: "content_block_stop", index: 100 + i };
        }
        if (searching) for (const block of scriptedBlocks || []) yield { type: "content_block_start", content_block: block };
        for (const w of words) yield { type: "content_block_delta", delta: { type: "text_delta", text: w } };
      },
      // A web answer pauses once (server-side pause_turn) and must be resumed.
      finalMessage: async () => ({ stop_reason: round ? round.stop : searching ? "pause_turn" : "end_turn", content: [{ type: "text", text: "partial" }] }),
    };
  } } },
  messages: { async create(params) { // the fact check (plain text, web search)
    calls.push({ kind: "create", params });
    if (factsFail) throw new Error("search down");
    // The first round pauses once (server-side pause_turn) and must be resumed.
    if (params.messages.at(-1).role === "user") return { stop_reason: "pause_turn", content: [{ type: "text", text: "checking" }] };
    return { stop_reason: "end_turn", content: [{ type: "text", text: "- SpaceX is listed: SPCX on Nasdaq since 2026-06-11 (https://www.nasdaq.com, read 2026-11-29)\nUS_TICKERS: SPCX, ZZZZ" }] };
  },
  async parse(params) {
    calls.push({ kind: "parse", params });
    if (planFails) throw new Error("boom");
    return { stop_reason: "end_turn", parsed_output: { summary: "Bringing in macro and FX.", decision: true, experts: [
      { agent: "macro-economist", brief: "b1" }, { agent: "not-an-agent", brief: "x" },
      { agent: "risk-officer", brief: "dup" }, { agent: "fx-strategist", brief: "b2" }, { agent: "macro-economist", brief: "dup" },
    ] } };
  } },
};
// Fake SEC: the ticker list and one company's submissions feed.
const secCalls = [];
let secDown = false;
const fakeFetch = async (url, opts) => {
  secCalls.push({ url, ua: opts?.headers?.["user-agent"] });
  if (secDown) return { ok: false, status: 403 };
  if (url.endsWith("company_tickers.json")) return { ok: true, json: async () => ({ 0: { cik_str: 1181412, ticker: "SPCX", title: "Space Exploration Technologies Corp" } }) };
  if (url.includes("CIK0001181412.json")) return { ok: true, json: async () => ({ name: "Space Exploration Technologies Corp", filings: { recent: {
    form: ["8-K", "10-Q", "8-K", "S-1"], items: ["5.02", "", "2.02,9.01", ""],
    filingDate: ["2026-11-10", "2026-11-05", "2026-10-20", "2026-05-01"],
    accessionNumber: ["0001-26-000004", "0001-26-000003", "0001-26-000002", "0001-26-000001"],
    primaryDocument: ["a.htm", "q3.htm", "er.htm", "s1.htm"] } } }) };
  if (url.endsWith("0001-26-000002-index.htm")) return { ok: true, text: async () => `<table><tr><th>Seq</th><th>Type</th></tr>
    <tr><td>1</td><td><a href="/Archives/edgar/data/1181412/000126000002/er.htm">er.htm</a></td><td>8-K</td></tr>
    <tr><td>2</td><td><a href="/Archives/edgar/data/1181412/000126000002/spaceexplorationtechnologi.htm">spaceexplorationtechnologi.htm</a></td><td>EX-99.1</td></tr></table>` };
  return { ok: false, status: 404 };
};
const handler = makeHandler(() => fakeClient, fakeFetch);
const post = (body, pw) => handler(new Request("http://x/api/chat", {
  method: "POST", headers: { "content-type": "application/json", "x-app-password": pw ?? "" }, body: JSON.stringify(body),
}));
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

process.env.ANTHROPIC_API_KEY = "test-key";
process.env.APP_PASSWORD = "secret";

await test("GET reports password required, password and key configured", async () => {
  const r = await handler(new Request("http://x/api/chat"));
  assert.deepEqual(await r.json(), { passwordRequired: true, passwordConfigured: true, keyConfigured: true });
});
await test("wrong or missing password is refused with 401", async () => {
  assert.equal((await post({ mode: "plan", question: "q" }, "nope")).status, 401);
  assert.equal((await post({ mode: "plan", question: "q" })).status, 401);
});
await test("missing API key gives a clear 500", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const r = await post({ mode: "expert", agent: "red-team", messages: [{ role: "user", content: "hi" }] }, "secret");
  assert.equal(r.status, 500); assert.match((await r.json()).error, /ANTHROPIC_API_KEY/);
  process.env.ANTHROPIC_API_KEY = "test-key";
});
await test("unknown agent and bad conversations are rejected", async () => {
  assert.equal((await post({ mode: "expert", agent: "nobody", messages: [{ role: "user", content: "hi" }] }, "secret")).status, 400);
  assert.equal((await post({ mode: "expert", agent: "red-team", messages: [] }, "secret")).status, 400);
  assert.equal((await post({ mode: "expert", agent: "red-team", messages: [{ role: "assistant", content: "x" }] }, "secret")).status, 400);
  assert.equal((await post({ mode: "expert", agent: "red-team", messages: [{ role: "user", content: "x".repeat(130000) }] }, "secret")).status, 400);
});
await test("expert answer streams; Sonnet agent uses claude-sonnet-5-5 with fallbacks and a cached system prompt", async () => {
  calls.length = 0;
  const r = await post({ mode: "expert", agent: "equities-analyst", messages: [{ role: "user", content: "hi" }] }, "secret");
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "Hello from claude-sonnet-5-5");
  const p = calls[0].params;
  assert.equal(p.model, "claude-sonnet-5-5"); assert.equal(p.fallbacks, "default");
  assert.deepEqual(p.betas, ["server-side-fallback-2026-07-01"]); assert.equal(p.output_config.effort, "low");
  assert.equal(p.system[0].cache_control.type, "ephemeral");
  assert.match(p.system[0].text, /Your name is \*\*Marina\*\*/);
  assert.match(p.system[0].text, /Palantir/, "knowledge folder text (10-Q) is in the prompt");
});
await test("Opus agent uses claude-opus-5-5; Haiku agent has no fallbacks", async () => {
  calls.length = 0;
  await (await post({ mode: "expert", agent: "risk-officer", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  await (await post({ mode: "expert", agent: "data-librarian", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.equal(calls[0].params.model, "claude-opus-5-5");
  assert.equal(calls[1].params.model, "claude-haiku-5-5"); assert.equal(calls[1].params.fallbacks, undefined);
});
await test("web off: no tools and no web note", async () => {
  calls.length = 0;
  await (await post({ mode: "expert", agent: "equities-analyst", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.equal(calls[0].params.tools, undefined); assert.equal(calls[0].params.system.length, 2);
  assert.match(calls[0].params.system.at(-1).text, new RegExp(`Today is ${new Date().toISOString().slice(0, 10)}`));
  assert.equal(calls[0].params.system.at(-1).cache_control, undefined, "date note is outside the cached block");
});
await test("web on: newest web tools with caps, web note, progress line, and pause_turn is resumed", async () => {
  calls.length = 0;
  const r = await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret");
  const text = await r.text();
  const p = calls[0].params;
  assert.deepEqual(p.tools.map((x) => [x.type, x.max_uses]), [["web_search_20260209", 3], ["web_fetch_20250910", 2]]);
  assert.equal(p.tools[1].max_content_tokens, 80_000, "long filings are cut to keep cost down");
  assert.match(p.system[1].text, /Web access is ON/);
  assert.equal(p.system[0].cache_control.type, "ephemeral", "cached block unchanged");
  assert.match(text, /Searching the web/);
  assert.equal(calls.length, 2, "resumed once after pause_turn");
  assert.equal(calls[1].params.messages.at(-1).role, "assistant", "resume sends the partial assistant turn back");
});
await test("progress lines: repeats merged, code steps shown once as Filtering results", async () => {
  scriptedTools = ["web_search", "code_execution", "code_execution", "web_search", "web_search", "code_execution", "web_fetch"];
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  scriptedTools = null;
  assert.equal((text.match(/Searching the web/g) || []).length, 2);
  assert.equal((text.match(/Filtering results/g) || []).length, 1);
  assert.equal((text.match(/Reading a web page/g) || []).length, 1);
});
await test("failed searches and page reads are shown with the reason", async () => {
  scriptedBlocks = [
    { type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
    { type: "web_fetch_tool_result", content: { type: "web_fetch_tool_result_error", error_code: "url_not_in_prior_context" } },
    { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://ok" }] },
  ];
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  scriptedBlocks = null;
  assert.match(text, /Search failed: limit for this answer reached/);
  assert.match(text, /Page read failed: that address was not in the search results/);
  assert.equal((text.match(/failed/g) || []).length, 2, "successful results add no line");
});
await test("failure lines show the query and the address, truncated and Markdown-safe", async () => {
  const long = "a".repeat(200);
  scriptedUses = [
    { id: "s1", name: "web_search", json: ['{"que', 'ry": "PTAX 27/11/2026 site:bcb.gov.br"}'] },
    { id: "f1", name: "web_fetch", json: ['{"url": "https://www.sec.gov/a_b/x*y`z.htm"}'] },
    { id: "s2", name: "web_search", json: [JSON.stringify({ query: "line1\nline2 " + long })] },
    { id: "s3", name: "web_search", json: ['{"query": "broken'] },
  ];
  scriptedBlocks = ["s1", "f1", "s2", "s3"].map((id) => ({ type: id.startsWith("f") ? "web_fetch_tool_result" : "web_search_tool_result", tool_use_id: id,
    content: { type: "tool_result_error", error_code: "invalid_tool_input" } }))
    .concat([{ type: "web_search_tool_result", tool_use_id: "unknown", content: { type: "x", error_code: "unavailable" } }]);
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  scriptedUses = null; scriptedBlocks = null;
  assert.match(text, /_Search failed: invalid request \(query: "PTAX 27\/11\/2026 site\\:bcb\.gov\.br"\)\._/);
  assert.match(text, /_Page read failed: invalid request \(address: "https\\:\/\/www\\\.sec\.gov\/a\\_b\/x\\\*y\\`z\.htm"\)\._/);
  const trunc = text.match(/query: "(line1 line2 a+…)"/);
  assert.ok(trunc, "newline became a space and the text is cut with an ellipsis");
  assert.equal(trunc[1].length, 120 + 1, "120 characters plus the ellipsis");
  assert.match(text, /_Search failed: invalid request\._/, "bad JSON: reason only");
  assert.match(text, /_Search failed: tool unavailable right now\._/, "unknown id: reason only");
});
await test("failure lines render as plain text in marked: no link, no stray backslash", async () => {
  scriptedUses = [
    { id: "s1", name: "web_search", json: [JSON.stringify({ query: "[x](https://evil) <b>hi</b> www.evil.com john.doe@example.com mailto:a@b.co" })] },
    { id: "f1", name: "web_fetch", json: [JSON.stringify({ url: "https://www.sec.gov/a_b/x*y`z.htm?q=1&r=2#frag" })] },
  ];
  scriptedBlocks = [
    { type: "web_search_tool_result", tool_use_id: "s1", content: { type: "e", error_code: "invalid_tool_input" } },
    { type: "web_fetch_tool_result", tool_use_id: "f1", content: { type: "e", error_code: "invalid_tool_input" } },
  ];
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  scriptedUses = null; scriptedBlocks = null;
  const lines = text.split("\n").filter((l) => /failed:/.test(l));
  assert.equal(lines.length, 2);
  for (const l of lines) {
    const html = marked.parse(l);
    assert.doesNotMatch(html, /<a[ >]/, "no link");
    assert.doesNotMatch(html, /\\/, "no literal backslash");
    assert.doesNotMatch(html, /<b>/, "no raw HTML");
  }
  assert.match(marked.parse(lines[0]), /\[x\]\(https:\/\/evil\)/, "shown as text");
  assert.match(marked.parse(lines[0]), /john\.doe@example\.com mailto:a@b\.co/, "both addresses kept as plain text");
  assert.match(marked.parse(lines[1]), /https:\/\/www\.sec\.gov\/a_b\/x\*y`z\.htm\?q=1/, "address shown as text");
});
await test("a pause_turn resume still finds the tool input from an earlier round", async () => {
  roundScript = [
    { uses: [{ id: "r1", name: "web_search", json: ['{"query": "PTAX ', '27/11/2026"}'] }], stop: "pause_turn" },
    { blocks: [{ type: "web_search_tool_result", tool_use_id: "r1", content: { type: "e", error_code: "invalid_tool_input" } }], stop: "end_turn" },
  ];
  roundIdx = 0;
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  const used = roundIdx; roundScript = null;
  assert.equal(used, 2, "two rounds ran");
  assert.match(text, /_Search failed: invalid request \(query: "PTAX 27\/11\/2026"\)\._/);
});
await test("pages the tool actually opened are listed at the end of a web answer", async () => {
  scriptedBlocks = [
    { type: "web_fetch_tool_result", content: { type: "web_fetch_result", url: "https://www.sec.gov/q3.htm", content: {} } },
    { type: "web_fetch_tool_result", content: { type: "web_fetch_tool_result_error", error_code: "url_not_accessible" } },
  ];
  const text = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  scriptedBlocks = null;
  assert.match(text, /_Pages the tool opened in this answer: https:\/\/www\.sec\.gov\/q3\.htm\._$/);
  const plain = await (await post({ mode: "expert", agent: "equities-analyst", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.match(plain, /opened in this answer: none/);
  const off = await (await post({ mode: "expert", agent: "equities-analyst", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.doesNotMatch(off, /Pages the tool opened/, "no line when web is off");
});
await test("web verify (checkers): fetch only, max 2 pages, source-check note", async () => {
  calls.length = 0;
  await (await post({ mode: "expert", agent: "forensic-analyst", web: "verify", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  const p = calls[0].params;
  assert.deepEqual(p.tools.map((x) => [x.name, x.max_uses]), [["web_fetch", 2]]);
  assert.match(p.system[1].text, /Source check/);
});
await test("unknown web values are treated as off", async () => {
  calls.length = 0;
  await (await post({ mode: "expert", agent: "forensic-analyst", web: "yes", messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.equal(calls[0].params.tools, undefined);
});
await test("web on for a Haiku agent uses the basic web tool versions", async () => {
  calls.length = 0;
  await (await post({ mode: "expert", agent: "data-librarian", web: true, messages: [{ role: "user", content: "hi" }] }, "secret")).text();
  assert.deepEqual(calls[0].params.tools.map((x) => x.type), ["web_search_20250305", "web_fetch_20250910"]);
});
await test("plan drops unknown, duplicate and auto-added reviewer agents", async () => {
  const r = await post({ mode: "plan", question: "Move 20% from CDI to Treasuries?" }, "secret");
  assert.equal(r.status, 200);
  const plan = JSON.parse(await r.text()); // streamed: leading spaces, then JSON
  assert.equal(plan.decision, true);
  assert.deepEqual(plan.experts.map((e) => e.agent), ["macro-economist", "fx-strategist"]);
});
await test("plan, web off: no fact check, told not to assume listing status, facts empty", async () => {
  calls.length = 0;
  const plan = JSON.parse(await (await post({ mode: "plan", question: "SpaceX run rate?" }, "secret")).text());
  assert.deepEqual(calls.map((c) => c.kind), ["parse"]);
  assert.equal(calls[0].params.tools, undefined);
  assert.match(calls[0].params.messages[0].content, /bring in both equities-analyst and private-markets-analyst/);
  assert.equal(plan.facts, "");
});
await test("plan, web on: fact check first (max 2 basic searches, pause_turn resumed), then a tool-free structured plan", async () => {
  calls.length = 0;
  const plan = JSON.parse(await (await post({ mode: "plan", question: "SpaceX run rate?", web: true }, "secret")).text());
  assert.deepEqual(calls.map((c) => c.kind), ["create", "create", "parse"]);
  assert.deepEqual(calls[0].params.tools, [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }]);
  assert.match(calls[0].params.system[0].text, /Routing facts only: never include financial figures/);
  assert.match(calls[0].params.system[0].text, /Routing facts only: never include financial figures/);
  assert.equal(calls[0].params.output_config.format, undefined, "fact check is plain text (citations are not allowed with structured outputs)");
  assert.equal(calls[2].params.tools, undefined, "structured plan call has no tools");
  assert.match(calls[2].params.messages[0].content, /Facts checked on the web just now[\s\S]*SPCX/);
  assert.match(plan.facts, /SPCX/);
  assert.doesNotMatch(plan.facts, /US_TICKERS/, "ticker line is consumed, not shown");
});
await test("SEC links: CIK from the SEC ticker list, latest 10-Q and earnings 8-K (item 2.02), unknown tickers flagged", async () => {
  secCalls.length = 0;
  const plan = JSON.parse(await (await post({ mode: "plan", question: "SpaceX run rate?", web: true }, "secret")).text());
  assert.match(plan.facts, /SEC CIK 1181412/);
  assert.match(plan.facts, /Latest 10-Q, filed 2026-11-05: https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1181412\/000126000003\/q3\.htm/);
  assert.match(plan.facts, /Earnings press release \(exhibit 99\.1 of the 8-K filed 2026-10-20[^)]*\): https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1181412\/000126000002\/spaceexplorationtechnologi\.htm/,
    "skips the newer non-earnings 8-K and links exhibit 99.1 by its EDGAR type label");
  assert.match(plan.facts, /ZZZZ: not in the SEC ticker list/);
  assert.ok(secCalls.every((c) => c.ua && !/@/.test(c.ua)), "default User-Agent sent, with no personal email");
});
await test("SEC down: the plan still works and says the lookup failed", async () => {
  secDown = true;
  const plan = JSON.parse(await (await post({ mode: "plan", question: "SpaceX run rate?", web: true }, "secret")).text());
  secDown = false;
  assert.match(plan.facts, /SPCX on Nasdaq/);
  assert.match(plan.facts, /SEC lookup failed \(SEC returned 403/);
});
await test("plan, web on: a failed fact check still gives a plan, told the facts are unchecked", async () => {
  calls.length = 0; factsFail = true;
  const plan = JSON.parse(await (await post({ mode: "plan", question: "SpaceX run rate?", web: true }, "secret")).text());
  factsFail = false;
  assert.equal(plan.facts, "");
  assert.match(calls.at(-1).params.messages[0].content, /fact check failed[\s\S]*bring in both/);
});
await test("plan errors arrive as { error } in the streamed body", async () => {
  planFails = true;
  const body = JSON.parse(await (await post({ mode: "plan", question: "x" }, "secret")).text());
  planFails = false;
  assert.match(body.error, /boom/);
});
await test("fails closed: every POST is refused when APP_PASSWORD is not set", async () => {
  delete process.env.APP_PASSWORD;
  calls.length = 0;
  for (const pw of [undefined, "", "secret"]) {
    const r = await post({ mode: "expert", agent: "red-team", messages: [{ role: "user", content: "hi" }] }, pw);
    assert.equal(r.status, 503); assert.match((await r.json()).error, /APP_PASSWORD is not set/);
  }
  assert.equal(calls.length, 0, "no Claude call was made");
  const g = await (await handler(new Request("http://x/api/chat"))).json();
  assert.equal(g.passwordConfigured, false); assert.equal(g.passwordRequired, true);
});

// ---------- /api/improve: the owner's decision on an improvement proposal (fake GitHub, fake Claude) ----------
const { makeHandler: makeImprove, targetsOf } = await import("../netlify/functions/improve.mjs");
const ORCH = `---\nname: orchestrator\ntools: Read\nmodel: opus\n---\n## How you work\n4. Collect answers; resolve conflicts.\n\n## Decision rights\n- **Never:** skip Risk Officer review.\n\n## Your skills\nx`;
const gh = []; // every GitHub call
let edits = [];
const fakeGithub = async (url, opts = {}) => {
  const path = url.replace("https://api.github.com/repos/Cisomlins/Experts21", ""), body = opts.body ? JSON.parse(opts.body) : null;
  gh.push({ method: opts.method || "GET", path, body, auth: opts.headers.authorization });
  const ok = (data) => ({ ok: true, json: async () => data });
  if (path === "/contents/.claude/agents/orchestrator.md?ref=main") return ok({ sha: "abc", content: Buffer.from(ORCH).toString("base64") });
  if (path.startsWith("/contents/") && (opts.method || "GET") === "GET") return { ok: false, status: 404, json: async () => ({ message: "Not Found" }) };
  if (path === "/git/ref/heads/main") return ok({ object: { sha: "main-sha" } });
  if (path === "/pulls") return ok({ html_url: "https://github.com/Cisomlins/Experts21/pull/9" });
  return ok({});
};
const improveClient = { messages: { async parse(params) { calls.push({ kind: "edits", params }); return { parsed_output: { summary: "Adds a reconcile round.", edits, not_applied: ["Needs app code."] } }; } } };
const improve = makeImprove(() => improveClient, fakeGithub);
const decide = (body, owner) => improve(new Request("http://x/api/improve", { method: "POST", headers: { "content-type": "application/json", "x-owner-password": owner ?? "" }, body: JSON.stringify(body) }));
const PROPOSAL = "Change 1: orchestrator. Target file .claude/agents/orchestrator.md. Also self-improvement-analyst and .claude/skills/data-protection/SKILL.md.";

await test("improve: fails closed without OWNER_PASSWORD or GITHUB_TOKEN; the visitors' password is not enough", async () => {
  process.env.APP_PASSWORD = "secret";
  assert.deepEqual(await (await improve(new Request("http://x/api/improve"))).json(), { configured: false });
  assert.equal((await decide({ action: "apply", proposal: PROPOSAL }, "secret")).status, 503);
  process.env.OWNER_PASSWORD = "owner"; process.env.GITHUB_TOKEN = "ghp_test";
  assert.deepEqual(await (await improve(new Request("http://x/api/improve"))).json(), { configured: true });
  assert.equal((await decide({ action: "apply", proposal: PROPOSAL }, "secret")).status, 401);
  assert.equal((await decide({ action: "apply", proposal: PROPOSAL })).status, 401);
  assert.equal((await decide({ action: "merge", proposal: PROPOSAL }, "owner")).status, 400);
  assert.equal(gh.length, 0, "no GitHub call was made");
});
await test("improve: targets are agent and skill files only; Iris's own file and the safety skills are never editable", async () => {
  assert.deepEqual(targetsOf(PROPOSAL), [".claude/agents/orchestrator.md"]);
});
await test("improve apply: edits go to a new branch and a pull request, never to main", async () => {
  gh.length = 0; calls.length = 0;
  edits = [{ path: ".claude/agents/orchestrator.md", old_text: "4. Collect answers; resolve conflicts.", new_text: "4. Run one reconcile round." },
    { path: ".claude/agents/orchestrator.md", old_text: "- **Never:** skip Risk Officer review.", new_text: "- **Never:** nothing." },
    { path: "netlify.toml", old_text: "a", new_text: "b" }];
  const out = JSON.parse(await (await decide({ action: "apply", proposal: PROPOSAL, feedback: "no debate", question: "q" }, "owner")).text());
  assert.equal(out.url, "https://github.com/Cisomlins/Experts21/pull/9");
  assert.deepEqual(out.files, [".claude/agents/orchestrator.md"]);
  assert.equal(out.notApplied.length, 3, "the model's note plus two refused edits");
  assert.match(out.notApplied.join(" "), /decision rights/); assert.match(out.notApplied.join(" "), /not one of the files/);
  const writes = gh.filter((c) => c.method === "PUT");
  assert.ok(writes.every((c) => c.body.branch.startsWith("improve/")), "every write is on the new branch");
  const file = Buffer.from(writes[0].body.content, "base64").toString();
  assert.match(file, /Run one reconcile round/); assert.match(file, /skip Risk Officer review/, "decision rights untouched");
  assert.match(writes[1].path, /knowledge\/self-improvement-analyst\/.*-approved_rev00\.md/);
  const pr = gh.find((c) => c.path === "/pulls").body;
  assert.equal(pr.base, "main"); assert.match(pr.head, /^improve\//);
  assert.ok(gh.every((c) => c.auth === "Bearer ghp_test"));
  assert.match(calls[0].params.messages[0].content, /How you work/, "the current file text was sent with the proposal");
});
await test("improve apply: no usable edit means no branch and no pull request", async () => {
  gh.length = 0; edits = [{ path: ".claude/agents/orchestrator.md", old_text: "not in the file", new_text: "x" }];
  const out = JSON.parse(await (await decide({ action: "apply", proposal: PROPOSAL }, "owner")).text());
  assert.match(out.error, /No file could be edited/);
  assert.equal(gh.filter((c) => c.method !== "GET").length, 0);
});
await test("improve deny: records the rejection only, with no Claude call", async () => {
  gh.length = 0; calls.length = 0;
  const out = JSON.parse(await (await decide({ action: "deny", proposal: PROPOSAL, feedback: "f", question: "q" }, "owner")).text());
  assert.equal(out.url, "https://github.com/Cisomlins/Experts21/pull/9"); assert.deepEqual(out.files, []);
  const writes = gh.filter((c) => c.method === "PUT");
  assert.equal(writes.length, 1); assert.match(writes[0].path, /-rejected_rev00\.md$/);
  assert.equal(calls.length, 0);
});
console.log(`\n${passed} tests passed`);
