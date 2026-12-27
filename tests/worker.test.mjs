// Node 24: node --test tests/worker.test.mjs. No network or persisted test data.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/worker.js";

const schema = readFileSync(new URL("../worker/schema.sql", import.meta.url), "utf8");
const { wishKey, splitGraphemes } = globalThis.blessingPolicy;
const ORIGIN = "https://ditto408.github.io";
const realNow = Date.now, realFetch = globalThis.fetch, realCaches = globalThis.caches;
let now, sql, db, network, cache;
const client = n => ({ clientId: n.toString(16).padStart(32, "0") });

// Run the Worker's actual SQL with D1-shaped results and transactional batches.
// The hook can delay a captured snapshot or simulate a database read failure.
class D1 {
  reads = 0;
  batches = 0;
  onRead = null;

  prepare(query) {
    const statement = sql.prepare(query);
    const bound = (...args) => ({
      bind: bound,
      all: async () => {
        this.reads++;
        const results = statement.all(...args);
        if (this.onRead) await this.onRead();
        return { success: true, results };
      },
      run: () => ({ success: true, meta: { changes: statement.run(...args).changes } }),
    });
    return bound();
  }

  async batch(statements) {
    this.batches++;
    sql.exec("BEGIN");
    try {
      const results = statements.map(stmt => stmt.run());
      sql.exec("COMMIT");
      return results;
    } catch (error) {
      sql.exec("ROLLBACK");
      throw error;
    }
  }
}

beforeEach(() => {
  now = realNow();
  Date.now = () => now;
  sql = new DatabaseSync(":memory:");
  sql.exec(schema);
  db = new D1();
  network = [];
  globalThis.fetch = async url => {
    network.push(String(url));
    throw new Error("Unexpected external request");
  };
  cache = new Map();
  globalThis.caches = { default: {
    async match(key) {
      const hit = cache.get(key.url);
      if (hit?.expires > now) return new Response(hit.value);
    },
    async put(key, response) {
      const seconds = Number(response.headers.get("Cache-Control").match(/max-age=(\d+)/)[1]);
      cache.set(key.url, { value: await response.text(), expires: now + seconds * 1000 });
    },
    async delete(key) { return cache.delete(key.url); },
  }};
});

afterEach(() => {
  sql.close();
  globalThis.fetch = realFetch;
  Date.now = realNow;
  if (realCaches === undefined) delete globalThis.caches;
  else globalThis.caches = realCaches;
  assert.deepEqual(network, [], "D1 requests must never contact GitHub");
});

function seed(text, number, at = now - 1000) {
  return sql.prepare("INSERT OR IGNORE INTO blessings(text, wish_key, issue_number, created_at) VALUES(?,?,?,?)")
    .run(text, wishKey(text), number, at).changes;
}

function stored() {
  return sql.prepare("SELECT text FROM blessings ORDER BY id").all().map(row => row.text);
}

async function request(text, {
  origin = ORIGIN, ip = "192.0.2.1", clientId, env = { DB: db },
  method = text == null ? "GET" : "POST",
  body = method === "POST" ? JSON.stringify({ text, clientId }) : undefined, headers = {},
} = {}) {
  const req = new Request("https://local.test/", {
    method, body, headers: { Origin: origin, "CF-Connecting-IP": ip, ...headers },
  });
  const res = await worker.fetch(req, env);
  const raw = await res.text();
  return { status: res.status, headers: res.headers, cache: res.headers.get("X-Cache"),
    data: raw ? JSON.parse(raw) : null };
}

test("re-import preserves previous issues, including identical text, and the feed deduplicates", async () => {
  seed("羊年好", 1);
  seed("羊年好！", 2);
  seed("11111111", 3, now - 2000);
  seed("12345678", 4);
  sql.exec(schema);
  assert.equal(seed("羊年好", 1), 0);
  assert.deepEqual(stored(), ["羊年好", "羊年好！", "11111111", "12345678"]);
  assert.deepEqual((await request()).data, { items: ["羊年好！", "11111111"] });
});

test("feed returns at most 100 blessings in descending timestamp order", async () => {
  const texts = Array.from({ length: 113 }, (_, i) => "好事连连" + i);
  texts.forEach((text, i) => seed(text, i + 1, now - i));
  assert.deepEqual((await request()).data, { items: texts.slice(0, 100) });
});

test("16 simultaneous cold reads share one query, each with its own CORS headers", async () => {
  seed("羊年好", 1);
  const responses = await Promise.all(Array.from({ length: 16 }, (_, i) =>
    request(null, { origin: i ? ORIGIN : "http://localhost:8090" })));
  assert.equal(db.reads, 1);
  for (const [i, res] of responses.entries()) {
    assert.deepEqual(res.data.items, ["羊年好"]);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), i ? ORIGIN : "http://localhost:8090");
    assert.equal(res.headers.get("Vary"), "Origin");
  }
});

test("even an empty feed is fresh for 10 seconds, then revalidated", async () => {
  assert.deepEqual((await request()).data.items, []);
  seed("顺心", 1);
  now += 9999;
  assert.equal((await request()).cache, "HIT");
  assert.equal(db.reads, 1);
  now++;
  assert.deepEqual((await request()).data.items, ["顺心"]);
  assert.equal(db.reads, 2);
});

test("a confirmed POST invalidates a fresh feed and preserves previous wishes", async () => {
  seed("原来", 1);
  await request();
  now++;
  assert.deepEqual((await request("新愿", client(1))).data, { ok: true });
  now++;
  assert.deepEqual((await request()).data.items, ["新愿", "原来"]);
  assert.equal((await request()).cache, "HIT");
});

test("a GET finishing after a POST cannot make its older snapshot fresh", async () => {
  seed("旧愿望", 1);
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  db.onRead = () => {
    started.resolve();
    return release.promise;
  };
  const old = request();
  await Promise.race([started.promise, old.then(() => assert.fail("cold GET skipped D1"))]);
  db.onRead = null;
  now++;
  const result = await request("新愿望", client(1));
  release.resolve();
  await old;
  assert.equal(result.data.ok, true);
  now++;
  assert.deepEqual((await request()).data.items, ["新愿望", "旧愿望"]);
});

test("a D1 outage serves an existing snapshot for less than 180 seconds, never as fresh", async () => {
  seed("顺心", 1);
  await request();
  db.onRead = () => { throw new Error("unavailable"); };
  now += 10000;
  const stale = await request();
  assert.equal(stale.cache, "STALE");
  assert.deepEqual(stale.data.items, ["顺心"]);
  now += 169999;
  assert.equal((await request()).cache, "STALE");
  now++;
  const expired = await request();
  assert.equal(expired.status, 503);
  assert.equal(expired.headers.get("Retry-After"), "6");
  assert.match(expired.headers.get("Access-Control-Expose-Headers"), /Retry-After/);
  db.onRead = null;
  seed("新春", 2, now);
  now += 6100;
  assert.deepEqual((await request()).data.items, ["新春", "顺心"]);
});

test("missing D1 configuration returns 503 and never attempts a legacy write", async () => {
  const env = {};
  assert.equal((await request(null, { env })).status, 503);
  assert.equal((await request("新年", { env })).status, 503);
  assert.equal(db.batches, 0);
});

test("a failed insert rolls back the sender limit and never appears confirmed", async () => {
  seed("原来", 1);
  sql.exec("CREATE TRIGGER offline BEFORE INSERT ON blessings BEGIN SELECT RAISE(ABORT,'offline'); END");
  const response = await request("新年好", client(1));
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Retry-After"), "6");
  assert.equal(db.batches, 1);
  assert.deepEqual(stored(), ["原来"]);
  assert.deepEqual(sql.prepare("SELECT * FROM sender_limits").all(), []);
  assert.deepEqual((await request()).data.items, ["原来"]);
  sql.exec("DROP TRIGGER offline");
  assert.deepEqual((await request("新年好", client(1))).data, { ok: true });
});

test("32 clients on one Wi-Fi can each post concurrently", async () => {
  const texts = Array.from({ length: 32 }, (_, i) => "新年好" + i);
  const replies = await Promise.all(texts.map((text, i) => request(text, client(i + 1))));
  for (const reply of replies) {
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.data, { ok: true });
  }
  assert.deepEqual(stored().sort(), texts.sort());
});

test("a lost acknowledgement followed by a retry cannot persist the same wish twice", async () => {
  const commit = db.batch.bind(db);
  db.batch = async statements => {
    await commit(statements);
    throw new Error("response lost after commit");
  };
  assert.equal((await request("如愿", client(1))).status, 503);
  assert.deepEqual(stored(), ["如愿"]);
  db.batch = commit;
  now += 6250;
  assert.deepEqual((await request("如愿", client(1))).data, { ok: true, deduplicated: true });
  assert.deepEqual(stored(), ["如愿"]);
});

test("parallel submissions from one client share a 6-second limit even after changing IP", async () => {
  const sender = client(1);
  const results = await Promise.all(["开心", "快乐", "万事如意"].map(text => request(text, sender)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 429, 429]);
  const blocked = results.find(r => r.status === 429);
  assert.equal(blocked.headers.get("Retry-After"), "6");
  assert.equal(stored().length, 1);
  cache.clear();
  now += 5999;
  assert.equal((await request("大吉", { ...sender, ip: "192.0.2.2" })).status, 429);
  now++;
  assert.equal((await request("大吉", sender)).status, 200);
  assert.equal(stored().length, 2);
});

test("legacy browsers keep IP-based limits without blocking modern browsers on that IP", async () => {
  assert.equal((await request("开心")).status, 200);
  assert.equal((await request("快乐")).status, 429);
  assert.equal((await request("新年", client(1))).status, 200);
  assert.equal((await request("团圆", { ip: "192.0.2.2" })).status, 200);
  now += 6000;
  assert.equal((await request("如意")).status, 200);
});

test("invalid explicit client IDs are rejected before writing anything", async () => {
  for (const clientId of ["", "a".repeat(31), "b".repeat(33), "A".repeat(32), "g".repeat(32), null, 42]) {
    const res = await request("好运", { clientId });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "invalid_client");
  }
  assert.equal(db.batches, 0);
});

test("concurrent matching wishes share one record for five minutes, across browsers", async () => {
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    request(i % 2 ? "平安" : "平安！", client(i + 1))));
  assert.ok(results.every(r => r.status === 200 && r.data.ok));
  assert.equal(results.filter(r => r.data.deduplicated).length, 7);
  assert.equal(stored().length, 1);
  cache.clear();
  now += 299999;
  assert.deepEqual((await request("平安", client(9))).data, { ok: true, deduplicated: true });
  now += 2;
  assert.deepEqual((await request("平安", client(10))).data, { ok: true });
  assert.equal(stored().length, 2);
  assert.deepEqual((await request()).data.items, ["平安"]);
});

test("cache failures do not prevent reads, confirmed writes, deduplication or rate limiting", async () => {
  delete globalThis.caches;
  assert.deepEqual((await request("平安", client(1))).data, { ok: true });
  assert.equal((await request("开心", client(1))).status, 429);
  assert.equal((await request("平安", client(2))).data.deduplicated, true);
  assert.deepEqual((await request()).data.items, ["平安"]);
});

test("origin, preflight, method, body size and moderation checks precede all database work", async () => {
  const origin = "https://example.org";
  assert.equal((await request(null, { method: "OPTIONS" })).status, 204);
  assert.equal((await request(null, { method: "OPTIONS", origin })).status, 403);
  assert.equal((await request(null, { method: "PUT" })).status, 405);
  assert.equal((await request("好运", { origin })).status, 403);
  assert.equal((await request("好运", { headers: { "Content-Length": "1025" } })).status, 413);
  assert.equal((await request("好".repeat(400))).status, 413);
  assert.equal((await request("好", { body: "{" })).status, 400);
  assert.equal((await request("好", { body: new Uint8Array([255]) })).status, 400);
  assert.equal((await request("好运\ud800呀")).status, 400);
  assert.equal((await request("  \n")).status, 400);
  assert.equal((await request("好".repeat(41))).status, 400);
  const blocked = await request("12345678");
  assert.equal(blocked.status, 422);
  assert.equal(blocked.data.moderated, true);
  assert.equal(db.reads, 0);
  assert.equal(db.batches, 0);
  assert.deepEqual((await request("11111111")).data, { ok: true });
});

test("40 graphemes survive a round trip and 41 are rejected without truncation", async () => {
  const text = "愿新年山河无恙，愿一家人甜甜蜜蜜👨‍👩‍👧‍👦，年年有余，岁岁安康！🎆🐑好运常伴你我·001";
  assert.equal(splitGraphemes(text).length, 40);
  assert.equal((await request(text, client(1))).status, 200);
  assert.deepEqual((await request()).data.items, [text]);
  assert.equal((await request(text + "呀", client(2))).data.error, "too_long");
  assert.deepEqual(stored(), [text]);
});
