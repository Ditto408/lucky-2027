// Cloudflare Worker: 免登录祝福持久化接口（GitHub Issues 作为存储）
// 环境变量 Secret: GH_TOKEN = 仅对 Ditto408/lucky-2027 具有 Issues: Read and write 的 fine-grained token
import "./moderation.js";
const { cleanText, fits, wishKey, issueText, moderateBlessing } = globalThis.blessingPolicy;
const REPO = "Ditto408/lucky-2027";
const SITE_ORIGIN = "https://ditto408.github.io";
const FRESH_SEC = 30, STALE_LIMIT_SEC = 180;
const RATE_LIMIT_SEC = 6, DUP_WINDOW_SEC = 300;
const MAX_BODY_BYTES = 1024;
const BUDGET_MS = 5800; // Leave a margin for the client's 8s timeout.

function isAllowedOrigin(origin) {
  return origin === SITE_ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function respond(req, status, data, extra = {}) {
  const origin = req.headers.get("Origin");
  return new Response(data == null ? null : JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : SITE_ORIGIN,
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Expose-Headers": "Retry-After, X-Cache",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
      ...extra,
    },
  });
}

// Cache API is local to a Cloudflare data center. Entries are optional, and
// reads always build a new Response for the caller's own origin.
function cacheKey(req, path) {
  return new Request(new URL("/__blessings_v4/" + path, req.url));
}

async function readCache(key) {
  try {
    const hit = await caches.default.match(key);
    return hit ? await hit.json() : null;
  } catch { return null; }
}

async function store(key, data, seconds) {
  try {
    await caches.default.put(key, new Response(JSON.stringify(data), {
      headers: { "Cache-Control": "public, max-age=" + seconds },
    }));
  } catch { /* A cache failure must not undo a successful GitHub write. */ }
}

function failure(status, error, retryAfter = 0) {
  return { status, error, retryAfter };
}

const timeout = () => failure(504, "upstream_timeout", RATE_LIMIT_SEC);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Only coalesce overlapping work in this isolate. Never pass streams,
// Requests or Responses to followers. A disconnected leader cannot pin a key.
const flights = new Map();
let revision = 0;

async function coalesce(key, ctx, deadline, work) {
  let entry = flights.get(key);
  const joined = entry && entry.until > Date.now();
  if (!joined) {
    entry = { until: deadline, result: null };
    entry.result = work().finally(() => {
      if (flights.get(key) === entry) flights.delete(key);
    });
    flights.set(key, entry);
    ctx?.waitUntil(entry.result.catch(() => {}));
  }
  let timer;
  try {
    const result = await Promise.race([
      entry.result,
      new Promise(resolve => {
        timer = setTimeout(() => resolve(timeout()), Math.max(1, deadline - Date.now()));
      }),
    ]);
    return joined && result.ok ? { ok: true, deduplicated: true } : result;
  } finally { clearTimeout(timer); }
}

function retrySeconds(headers) {
  const retry = headers.get("Retry-After");
  const wait = Number(retry) || (Date.parse(retry) - Date.now()) / 1000 || 0;
  const reset = headers.get("X-RateLimit-Remaining") === "0"
    ? Number(headers.get("X-RateLimit-Reset")) - Date.now() / 1000 : 0;
  return Math.min(3600, Math.ceil(Math.max(0, wait, reset)));
}

// Consume the body under the same timeout as the headers. No automatic
// retries for POST: an interrupted response can follow a successful write.
async function github(env, ms, { text = "", etag = "" } = {}) {
  if (ms <= 0) return timeout();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const url = "https://api.github.com/repos/" + REPO + "/issues";
    const res = await fetch(text ? url : url + "?state=open&per_page=100", {
      method: text ? "POST" : "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + env.GH_TOKEN,
        "User-Agent": "lucky-2027-blessing",
        "Content-Type": "application/json",
        ...(etag ? { "If-None-Match": etag } : {}),
      },
      body: text ? JSON.stringify({ title: "[祝福] " + text }) : undefined,
    });
    if (!text && res.status === 200) {
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.some(row => typeof row?.title !== "string")) {
        return failure(502, "invalid_feed");
      }
      const seen = new Set(), items = [];
      for (const row of rows) {
        const value = issueText(row);
        const key = wishKey(value);
        if (!moderateBlessing(value).ok || seen.has(key)) continue;
        seen.add(key);
        items.push(value);
      }
      return { items, etag: res.headers.get("ETag") };
    }
    res.body?.cancel().catch(() => {});
    if (!text && res.status === 304 && etag) return { unchanged: true };
    if (text && res.status === 201) return { ok: true };
    const wait = retrySeconds(res.headers);
    if (res.status === 401 || res.status === 403 || res.status === 429 || (res.status >= 500 && wait)) {
      return failure(503, "upstream_busy", wait || 60);
    }
    return failure(502, "upstream_error");
  } catch (error) {
    if (controller.signal.aborted) return timeout();
    return failure(502, error instanceof SyntaxError ? "invalid_feed" : "upstream_error");
  } finally { clearTimeout(timer); }
}

async function checkCooldown(req) {
  const until = await readCache(cacheKey(req, "cooldown"));
  const wait = Math.ceil((until - Date.now()) / 1000);
  return wait > 0 ? failure(503, "upstream_busy", wait) : null;
}

async function rememberCooldown(req, result) {
  if (result.status === 503) {
    await store(cacheKey(req, "cooldown"), Date.now() + result.retryAfter * 1000, result.retryAfter);
  }
}

async function snapshot(req) {
  const [data, changed] = await Promise.all([
    readCache(cacheKey(req, "feed")), readCache(cacheKey(req, "changed")),
  ]);
  if (!Array.isArray(data?.items) || !data.items.every(s => typeof s === "string")) return null;
  const age = Date.now() - data.at;
  if (!(age >= 0 && age < STALE_LIMIT_SEC * 1000)) return null;
  const fresh = age < (data.provisional ? 2000 : FRESH_SEC * 1000)
    && (!changed || data.at > (changed.at ?? changed));
  return { ...data, fresh };
}

async function refresh(req, env, previous, version, deadline) {
  const paused = await checkCooldown(req);
  if (paused) return paused;
  const at = Date.now();
  const etag = previous?.etag;
  let result = await github(env, Math.min(2500, deadline - at), { etag });
  if (result.error && result.status !== 503 && deadline - Date.now() > 700) {
    await delay(150 + Math.random() * 150);
    result = await github(env, deadline - Date.now() - 150, { etag });
  }
  if (result.error) {
    await rememberCooldown(req, result);
    // Briefly dampen a burst of readers during an outage. Writes stay independent.
    if (result.status !== 503) await store(cacheKey(req, "read-failed"), 1, 5);
    return result;
  }
  let data = result.unchanged
    ? { at, items: previous.items, etag }
    : { at, items: result.items, etag: result.etag };
  // The GitHub list can lag a successful creation. Bridge that short gap
  // only for a confirmed write, then read through again without an old ETag.
  const changed = await readCache(cacheKey(req, "changed"));
  if (changed?.text && Date.now() - changed.at < 8000 &&
      !data.items.some(s => wishKey(s) === wishKey(changed.text))) {
    data = { at, items: [changed.text, ...data.items].slice(0, 100), etag: null, provisional: true };
  }
  // A GET started before a successful POST must not repopulate a fresh feed.
  // The edge's changed timestamp also covers overlapping isolates.
  if (version === revision) await store(cacheKey(req, "feed"), data, data.provisional ? 3 : STALE_LIMIT_SEC);
  return { items: data.items, cache: data.provisional ? "RECENT" : result.unchanged ? "REVALIDATED" : "MISS" };
}

async function getFeed(req, env, ctx, deadline) {
  const version = revision;
  const previous = await snapshot(req);
  if (previous?.fresh && version === revision) return { items: previous.items, cache: "HIT" };
  const result = await readCache(cacheKey(req, "read-failed"))
    ? failure(503, "upstream_busy", 5)
    : await coalesce("feed:" + version, ctx, deadline,
        () => refresh(req, env, previous, version, deadline));
  if (result.error && previous && Date.now() - previous.at < STALE_LIMIT_SEC * 1000) {
    return { items: previous.items, cache: "STALE" };
  }
  return result;
}

// Serialize the cache check for overlapping posts from the same address.
// Only retain this key in memory until the cache operation completes.
const checking = new Set();
async function rateLimited(req) {
  const ip = req.headers.get("CF-Connecting-IP");
  if (!ip) return false;
  const key = cacheKey(req, "rate/" + encodeURIComponent(ip));
  if (checking.has(ip)) return true;
  checking.add(ip);
  try {
    if (await readCache(key)) return true;
    await store(key, 1, RATE_LIMIT_SEC);
    return false;
  } finally { checking.delete(ip); }
}

async function publish(req, env, key, text, deadline) {
  const marker = cacheKey(req, "wish/" + encodeURIComponent(key));
  const [state, previous, paused] = await Promise.all([
    readCache(marker), snapshot(req), checkCooldown(req),
  ]);
  const duplicate = { ok: true, deduplicated: true };
  if (state === "done" || previous?.fresh && previous.items.some(s => wishKey(s) === key)) {
    return duplicate;
  }
  if (paused) return paused;
  if (state?.started) {
    // A previous attempt may have reached GitHub without a response. Never
    // infer success from an in-progress marker, or retry a write blindly.
    const remaining = Math.ceil((state.started + 10000 - Date.now()) / 1000);
    if (remaining > 0) return failure(503, "confirming", remaining);
    const current = await github(env, Math.min(2200, deadline - Date.now()));
    if (current.error) {
      await rememberCooldown(req, current);
      return current;
    }
    const found = current.items.find(s => wishKey(s) === key);
    if (found) {
      await confirmWrite(req, marker, found);
      return duplicate;
    }
  }
  await store(marker, { started: Date.now() }, DUP_WINDOW_SEC);
  const result = await github(env, deadline - Date.now() - 200, { text });
  if (result.ok) await confirmWrite(req, marker, text);
  else {
    await rememberCooldown(req, result);
    // Wait for the previous attempt to settle before the client's next check.
    result.retryAfter = Math.max(result.retryAfter, 10);
  }
  return result;
}

async function confirmWrite(req, marker, text) {
  revision++;
  await Promise.all([
    store(marker, "done", DUP_WINDOW_SEC),
    store(cacheKey(req, "changed"), { at: Date.now(), text }, FRESH_SEC + 1),
  ]);
}

async function post(req, env, ctx, deadline) {
  if (!isAllowedOrigin(req.headers.get("Origin"))) return failure(403, "forbidden_origin");
  const tooLarge = failure(413, "payload_too_large");
  if (Number(req.headers.get("Content-Length")) > MAX_BODY_BYTES) return tooLarge;
  if (!req.body) return failure(400, "empty");
  // Bound chunked uploads as well, even when Content-Length is missing.
  const reader = req.body.getReader();
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let size = 0;
  const timer = setTimeout(() => reader.cancel().catch(() => {}), Math.max(1, deadline - Date.now()));
  let body;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (Date.now() >= deadline) return failure(408, "request_timeout");
      if (done) break;
      if (size + value.byteLength > MAX_BODY_BYTES) {
        reader.cancel().catch(() => {});
        return tooLarge;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes.subarray(0, size)));
  } catch { return failure(400, "bad_json"); }
  finally { clearTimeout(timer); }
  const text = cleanText(body?.text);
  if (!fits(text)) return failure(400, "too_long");
  if (!text) return failure(400, "empty");
  if (/[\uD800-\uDFFF]/u.test(text)) return failure(400, "invalid_text");
  const mod = moderateBlessing(text);
  if (!mod.ok) return { ...failure(422, "moderated"), reason: mod.reason };
  if (await rateLimited(req)) return failure(429, "rate_limited", RATE_LIMIT_SEC);
  const key = wishKey(text);
  return coalesce("write:" + key, ctx, deadline, () => publish(req, env, key, text, deadline));
}

export default {
  async fetch(req, env, ctx) {
    const deadline = Date.now() + BUDGET_MS;
    try {
      const origin = req.headers.get("Origin");
      if (req.method === "OPTIONS") {
        return respond(req, origin && !isAllowedOrigin(origin) ? 403 : 204, null);
      }
      if (!env?.GH_TOKEN) return respond(req, 503, { error: "service_unconfigured" });
      if (req.method !== "GET" && req.method !== "POST") {
        return respond(req, 405, { error: "method_not_allowed" }, { Allow: "GET, POST, OPTIONS" });
      }
      const result = req.method === "GET"
        ? await getFeed(req, env, ctx, deadline)
        : await post(req, env, ctx, deadline);
      if (result.items) return respond(req, 200, { items: result.items }, { "X-Cache": result.cache });
      if (result.ok) return respond(req, 200, result);
      const { status, error, reason, retryAfter } = result;
      if (reason) return respond(req, status, { ok: false, moderated: true, error, reason });
      if (retryAfter) return respond(req, status, { error, retryAfter }, { "Retry-After": String(retryAfter) });
      return respond(req, status, { error });
    } catch {
      return respond(req, 500, { error: "internal_error" });
    }
  },
};
