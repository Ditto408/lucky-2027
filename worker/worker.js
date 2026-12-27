// Cloudflare Worker. Bind the D1 database initialized with schema.sql as DB.
import "./moderation.js";
const { cleanText, fits, wishKey, moderateBlessing } = globalThis.blessingPolicy;
const SITE_ORIGIN = "https://ditto408.github.io";
const FRESH_SEC = 10, STALE_LIMIT_SEC = 180;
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
      "X-Storage": "D1",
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
  return new Request(new URL("/__d1_blessings_v1/" + path, req.url));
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
  } catch { /* A cache failure must not undo a successful D1 write. */ }
}

function failure(status, error, retryAfter = 0) {
  return { status, error, retryAfter };
}

const timeout = () => failure(504, "upstream_timeout", RATE_LIMIT_SEC);

const unavailable = () => failure(503, "upstream_busy", RATE_LIMIT_SEC);

// A timeout is not proof of success. Any retry goes through D1 again.
async function bounded(work, ctx, deadline) {
  const result = work.catch(unavailable);
  ctx?.waitUntil(result);
  let timer;
  try {
    return await Promise.race([
      result,
      new Promise(resolve => {
        timer = setTimeout(() => resolve(timeout()), Math.max(1, deadline - Date.now()));
      }),
    ]);
  } finally { clearTimeout(timer); }
}

// Coalesce reads only. Each caller gets a new Response and its own CORS headers.
let revision = 0;
let reading;
async function refresh(req, db, version) {
  const at = Date.now();
  const { results } = await db.prepare(
    "SELECT text FROM blessings ORDER BY created_at DESC, id DESC LIMIT 100"
  ).all();
  const seen = new Set(), items = [];
  for (const row of results) {
    const text = cleanText(row.text);
    const key = wishKey(text);
    if (seen.has(key) || !fits(text) || !moderateBlessing(text).ok) continue;
    seen.add(key);
    items.push(text);
  }
  if (version === revision) await store(cacheKey(req, "feed"), { at, items }, STALE_LIMIT_SEC);
  return { items, cache: "MISS" };
}

async function getFeed(req, env, ctx, deadline) {
  const version = revision;
  const [data, changed] = await Promise.all([
    readCache(cacheKey(req, "feed")), readCache(cacheKey(req, "changed")),
  ]);
  const valid = Array.isArray(data?.items) && data.items.every(s => typeof s === "string");
  const age = valid ? Date.now() - data.at : Infinity;
  if (version === revision && age >= 0 && age < FRESH_SEC * 1000 && (!changed || data.at > changed)) {
    return { items: data.items, cache: "HIT" };
  }
  // Share plain data only. Do not let an old read replace a newer flight.
  if (!reading || reading.version !== revision || reading.until <= Date.now()) {
    const entry = { version: revision, until: deadline, work: null };
    entry.work = refresh(req, env.DB, revision).finally(() => {
      if (reading === entry) reading = null;
    });
    reading = entry;
  }
  const result = await bounded(reading.work, ctx, deadline);
  if (result.error && valid && Date.now() - data.at < STALE_LIMIT_SEC * 1000) {
    return { items: data.items, cache: "STALE" };
  }
  return result;
}

// Keep short-lived rate keys separate from the public messages. Only old
// clients without an installation ID share an address-based allowance.
async function senderBucket(req, clientId) {
  const identity = clientId ? "browser:" + clientId :
    "legacy:" + (req.headers.get("CF-Connecting-IP") || "unknown");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

async function publish(req, db, clientId, text) {
  const bucket = await senderBucket(req, clientId);
  const ticket = crypto.randomUUID();
  const now = Date.now(), key = wishKey(text);
  // One D1 transaction. Only the request that acquired this slot can insert.
  // Keep the duplicate check atomic even across edge locations.
  const [slot, write] = await db.batch([
    db.prepare(`INSERT INTO sender_limits(bucket, ticket, expires_at) VALUES (?, ?, ?)
      ON CONFLICT(bucket) DO UPDATE SET ticket = excluded.ticket, expires_at = excluded.expires_at
      WHERE sender_limits.expires_at <= ?`).bind(bucket, ticket, now + RATE_LIMIT_SEC * 1000, now),
    db.prepare(`INSERT INTO blessings(text, wish_key, created_at)
      SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM sender_limits WHERE bucket = ? AND ticket = ?)
      AND NOT EXISTS (SELECT 1 FROM blessings WHERE wish_key = ? AND created_at >= ?)`)
      .bind(text, key, now, bucket, ticket, key, now - DUP_WINDOW_SEC * 1000),
    db.prepare(`DELETE FROM sender_limits WHERE bucket IN
      (SELECT bucket FROM sender_limits WHERE expires_at <= ? ORDER BY expires_at LIMIT 32)`).bind(now),
  ]);
  if (slot.meta.changes === 0) return failure(429, "rate_limited", RATE_LIMIT_SEC);
  if (slot.meta.changes !== 1) return unavailable();
  if (write.meta.changes === 0) return { ok: true, deduplicated: true };
  if (write.meta.changes !== 1) return unavailable();
  revision++;
  await store(cacheKey(req, "changed"), Date.now(), FRESH_SEC + 1);
  return { ok: true };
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
  const { clientId } = body;
  if (clientId !== undefined && (typeof clientId !== "string" || !/^[0-9a-f]{32}$/.test(clientId))) {
    return failure(400, "invalid_client");
  }
  return bounded(publish(req, env.DB, clientId, text), ctx, deadline);
}

export default {
  async fetch(req, env, ctx) {
    const deadline = Date.now() + BUDGET_MS;
    try {
      const origin = req.headers.get("Origin");
      if (req.method === "OPTIONS") {
        return respond(req, origin && !isAllowedOrigin(origin) ? 403 : 204, null);
      }
      if (!env?.DB) return respond(req, 503, { error: "service_unconfigured" });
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
