// Run with node --test tests/worker.test.mjs. No live data or network access.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/worker.js";

const ORIGIN = "https://ditto408.github.io";
const realNow = Date.now, realFetch = globalThis.fetch;
let now, upstream, calls, cache;
beforeEach(() => {
  now = realNow();
  Date.now = () => now;
  calls = [];
  upstream = () => { throw new Error("Unexpected request"); };
  globalThis.fetch = async (url, init) => {
    calls.push(init.method);
    return upstream(init);
  };
  cache = new Map();
  globalThis.caches = { default: {
    async match(key) {
      const hit = cache.get(key.url);
      if (hit?.expires > now) return new Response(hit.value);
    },
    async put(key, response) {
      const seconds = Number(response.headers.get("Cache-Control").split("=")[1]);
      cache.set(key.url, { value: await response.text(), expires: now + seconds * 1000 });
    },
  }};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  Date.now = realNow;
  delete globalThis.caches;
});

const rows = (...texts) => Response.json(texts.map(s => ({ title: "[祝福] " + s })), { headers: { ETag: '"first"' } });
const created = () => new Response(null, { status: 201 });
async function request(text, { origin = ORIGIN, ip, method = text ? "POST" : "GET" } = {}) {
  const headers = { Origin: origin };
  if (ip) headers["CF-Connecting-IP"] = ip;
  const req = new Request("https://local.test/", { method, headers, body: text && JSON.stringify({ text }) });
  const res = await worker.fetch(req, { GH_TOKEN: "local-fixture" });
  return { status: res.status, headers: res.headers, cache: res.headers.get("X-Cache"),
    data: res.status === 204 ? null : await res.json() };
}

test("16 simultaneous cold reads share one result, each with its own CORS headers", async () => {
  upstream = () => rows("羊年好", "羊年好！", "11111111", "12345678");
  const responses = await Promise.all(Array.from({ length: 16 }, (_, idx) =>
    request(null, { origin: idx ? ORIGIN : "http://localhost:8090" })));
  assert.deepEqual(calls, ["GET"]);
  for (const [idx, res] of responses.entries()) {
    assert.deepEqual(res.data.items, ["羊年好", "11111111"]);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), idx ? ORIGIN : "http://localhost:8090");
  }
  assert.equal((await request()).cache, "HIT");
  assert.equal(calls.length, 1);
});

test("8 concurrent matching posts make one write and 7 confirmed duplicates", async () => {
  upstream = created;
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => request(i % 2 ? "平安" : "平安！")));
  assert.deepEqual(calls, ["POST"]);
  assert.equal(results.filter(r => r.data.ok).length, 8);
  assert.equal(results.filter(r => r.data.deduplicated).length, 7);
  assert.equal((await request("平安")).data.deduplicated, true);
  assert.equal(calls.length, 1);
});

test("an older GET finishing after POST cannot make its stale list fresh", async () => {
  let finish, started;
  const gate = new Promise(resolve => { started = resolve; });
  upstream = init => init.method === "POST" ? created() : new Promise(resolve => {
    finish = resolve;
    started();
  });
  const old = request();
  await gate;
  assert.equal((await request("新愿望")).data.ok, true);
  finish(rows("旧愿望"));
  await old;
  now++;
  upstream = () => rows("新愿望", "旧愿望");
  assert.deepEqual((await request()).data.items, ["新愿望", "旧愿望"]);
  assert.equal((await request()).cache, "HIT");
});

test("304 revalidates a good snapshot, including an empty feed", async () => {
  upstream = () => rows();
  await request();
  now += 31000;
  let conditional;
  upstream = init => {
    conditional = init.headers["If-None-Match"];
    return new Response(null, { status: 304 });
  };
  const res = await request();
  assert.equal(conditional, '"first"');
  assert.equal(res.cache, "REVALIDATED");
  assert.deepEqual(res.data.items, []);
  assert.equal((await request()).cache, "HIT");
});

test("a 201 preceding a lagging list stays visible and is rechecked quickly", async () => {
  upstream = () => rows("原来");
  await request();
  now++;
  upstream = created;
  assert.equal((await request("新愿")).data.ok, true);
  now++;
  upstream = () => new Response(null, { status: 304 });
  const recent = await request();
  assert.equal(recent.cache, "RECENT");
  assert.deepEqual(recent.data.items, ["新愿","原来"]);
  now += 2500;
  upstream = () => rows("后来","新愿","原来");
  assert.deepEqual((await request()).data.items, ["后来","新愿","原来"]);
  assert.deepEqual(calls, ["GET","POST","GET","GET"]);
});

test("a failed creation is never displayed as a confirmed wish", async () => {
  upstream = () => new Response("",{status:502});
  assert.equal((await request("待定")).status, 502);
  upstream = () => rows("原来");
  assert.deepEqual((await request()).data.items, ["原来"]);
});

test("malformed list cannot overwrite good data; outage fallback expires", async () => {
  upstream = () => rows("顺心");
  await request();
  now += 31000;
  upstream = () => Response.json({ message: "unexpected response" });
  const res = await request();
  assert.equal(res.cache, "STALE");
  assert.deepEqual(res.data.items, ["顺心"]);
  assert.equal((await request()).cache, "STALE");
  assert.equal(calls.length, 3);
  now += 151000;
  assert.equal((await request()).status, 502);
  now += 6000;
  upstream = () => rows("新年");
  assert.deepEqual((await request()).data.items, ["新年"]);
});

test("read retries once on a temporary outage and recovers", async () => {
  upstream = () => calls.length === 1 ? new Response("", { status: 502 }) : rows("平安");
  assert.deepEqual((await request()).data.items, ["平安"]);
  assert.deepEqual(calls, ["GET", "GET"]);
});

test("rate-limit signals pause upstream attempts for reads and writes", async () => {
  upstream = () => new Response("", {status: 429, headers: { "Retry-After": "120" }});
  const res = await request();
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("Retry-After"), "120");
  assert.match(res.headers.get("Access-Control-Expose-Headers"), /Retry-After/);
  now += 8000;
  assert.equal((await request("大吉")).headers.get("Retry-After"), "112");
  assert.deepEqual(calls, ["GET"]);
  now += 113000;
  upstream = created;
  assert.equal((await request("大吉")).data.ok, true);
});

test("a lost acknowledgement triggers a fresh lookup before any second write", async () => {
  upstream = () => { throw new Error("connection reset"); };
  const replies = await Promise.all([request("顺意"), request("顺意")]);
  assert.ok(replies.every(r => r.status === 502 && !r.data.ok));
  now += 6500;
  assert.equal((await request("顺意")).status, 503);
  assert.deepEqual(calls, ["POST"]);
  now += 5000;
  upstream = () => rows("顺意");
  assert.equal((await request("顺意")).data.deduplicated, true);
  assert.deepEqual(calls, ["POST", "GET"]);
});

test("retry after an unconfirmed failure requires a valid feed without that wish", async () => {
  upstream = () => new Response("", {status: 500});
  await request("欢喜");
  now += 11000;
  assert.equal((await request("欢喜")).status, 502);
  upstream = init => init.method === "GET" ? rows("平安") : created();
  assert.deepEqual((await request("欢喜")).data, { ok: true });
  assert.deepEqual(calls, ["POST", "GET", "GET", "POST"]);
});

test("a fresh matching wish avoids duplicate creation, a stale one does not", async () => {
  upstream = () => rows("欢迎");
  await request();
  assert.equal((await request("欢迎")).data.deduplicated, true);
  now += 31000;
  upstream = created;
  assert.deepEqual((await request("欢迎")).data, { ok: true });
});

test("cache failures do not prevent a valid read or a confirmed post", async () => {
  delete globalThis.caches;
  upstream = init => init.method === "GET" ? rows("平安") : created();
  assert.deepEqual((await request()).data.items, ["平安"]);
  assert.deepEqual((await request("好运")).data, { ok: true });
});

test("parallel submissions on the same IP respect the six-second limit", async () => {
  const client = { ip: "192.0.2.1" };
  upstream = created;
  const results = await Promise.all([request("开心",client), request("快乐",client)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 429]);
  assert.equal((await request("大吉",client)).status, 429);
  now += 6100;
  assert.equal((await request("大吉",client)).status, 200);
});

test("preflight, moderation and payload limits do not call GitHub", async () => {
  assert.equal((await request(null, { method: "OPTIONS" })).status, 204);
  assert.equal((await request("好运", { origin: "https://example.org" })).status, 403);
  assert.equal((await request("12345678")).status, 422);
  assert.equal((await request("好".repeat(41))).status, 400);
  assert.equal((await request("好".repeat(400))).status, 413);
  assert.equal((await request("好运\ud800呀")).status, 400);
  assert.deepEqual(calls, []);
});

test("a stalled response body times out, then a single retry succeeds", async () => {
  let aborted = false;
  upstream = ({ signal }) => calls.length > 1 ? rows("平安") : new Response(new ReadableStream({
    start(controller) {
      signal.addEventListener("abort", () => {
        aborted = true;
        controller.error(new Error("cancelled"));
      });
    },
  }));
  const res = await request();
  assert.equal(aborted, true);
  assert.deepEqual(calls, ["GET", "GET"]);
  assert.deepEqual(res.data.items, ["平安"]);
});

test("a quota reset is respected without replaying the creation", async () => {
  const reset = Math.ceil(now / 1000) + 180;
  upstream = () => new Response(null, { status: 403, headers: {
    "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": String(reset),
  }});
  const reply = await request("羊年大吉🐑");
  assert.equal(reply.status, 503);
  assert.ok(Number(reply.headers.get("Retry-After")) >= 180);
  assert.equal((await request()).status, 503);
  assert.deepEqual(calls, ["POST"]);
});

test("40 graphemes make it through creation and the feed; 41 do not get truncated", async () => {
  const text = "愿新年山河无恙，愿一家人甜甜蜜蜜👨‍👩‍👧‍👦，年年有余，岁岁安康！🎆🐑好运常伴你我·001";
  const policy = globalThis.blessingPolicy;
  assert.equal(policy.splitGraphemes(text).length, 40);
  let saved;
  upstream = init => {
    if (init.method === "POST") {
      saved = JSON.parse(init.body);
      return created();
    }
    return Response.json([saved, { title: "[祝福] " + text + "呀" }]);
  };
  assert.equal((await request(text)).status, 200);
  assert.equal(saved.title, "[祝福] " + text);
  assert.deepEqual((await request()).data.items, [text]);
  assert.equal((await request(text + "呀")).data.error, "too_long");
  assert.deepEqual(calls, ["POST", "GET"]);
});
