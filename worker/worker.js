// Cloudflare Worker: 免登录祝福持久化接口（GitHub Issues 作为存储）
// 环境变量 Secret: GH_TOKEN = 仅对 Ditto408/lucky-2027 具有 Issues: Read and write 的 fine-grained token
import "./moderation.js";
const { cleanText, wishKey, issueText, moderateBlessing } = globalThis.blessingPolicy;
const REPO = "Ditto408/lucky-2027";
const SITE_ORIGIN = "https://ditto408.github.io";
const GET_CACHE_TTL = 30; // 秒：减少重复刷新对 GitHub API 的直接请求
const RATE_LIMIT_SEC = 6; // 秒：同一 IP 最短提交间隔
const UPSTREAM_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 1024;

function isAllowedOrigin(origin) {
  if (!origin) return true; // 允许无 Origin 的 GET 探活
  if (origin === SITE_ORIGIN) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function corsHeaders(req) {
  const origin = req.headers.get("Origin");
  const allowOrigin = origin && isAllowedOrigin(origin) ? origin : SITE_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(req, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(req),
      ...extraHeaders,
    },
  });
}

function cacheRequest(req, pathname) {
  const u = new URL(req.url);
  u.pathname = pathname;
  u.search = "";
  return new Request(u.toString(), { method: "GET" });
}

const DUP_WINDOW_SEC = 300; // 秒：5 分钟内相同内容去重，避免刷出重复 Issue

async function gh(env, path, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(`https://api.github.com/repos/${REPO}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env.GH_TOKEN}`,
        "User-Agent": "lucky-2027-blessing",
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function checkRateLimit(req) {
  const ip = req.headers.get("CF-Connecting-IP");
  if (!ip) return true;
  try {
    const cache = caches.default;
    const key = cacheRequest(req, `/__rl/${encodeURIComponent(ip)}`);
    const hit = await cache.match(key);
    if (hit) return false;
    await cache.put(
      key,
      new Response("1", { headers: { "Cache-Control": `public, max-age=${RATE_LIMIT_SEC}` } })
    );
  } catch {
    // 缓存不可用时不阻断正常请求
  }
  return true;
}

export default {
  async fetch(req, env) {
    try {
      const origin = req.headers.get("Origin");
      if (req.method === "OPTIONS") {
        if (origin && !isAllowedOrigin(origin)) {
          return new Response(null, { status: 403, headers: corsHeaders(req) });
        }
        return new Response(null, { status: 204, headers: corsHeaders(req) });
      }

      if (!env?.GH_TOKEN) {
        return json(req, { error: "service_unconfigured" }, 503);
      }

      const listCacheKey = cacheRequest(req, "/__cache/blessings-v2");

      if (req.method === "GET") {
        const cache = caches.default;
        try {
          const cached = await cache.match(listCacheKey);
          if (cached) {
            const payload = await cached.text();
            return new Response(payload, {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": `public, max-age=${GET_CACHE_TTL}`,
                "X-Cache": "HIT",
                ...corsHeaders(req),
              },
            });
          }
        } catch {}

        let res;
        try {
          res = await gh(env, "/issues?state=open&per_page=50");
        } catch {
          return json(req, { items: [], error: "upstream_timeout" }, 504);
        }
        if (!res.ok) return json(req, { items: [], error: "upstream_error" }, 502);

        const data = await res.json();
        const seen = new Set();
        const items = [];
        for (const i of Array.isArray(data) ? data : []) {
          const cleaned = issueText(i);
          const key = wishKey(cleaned);
          if (seen.has(key) || !moderateBlessing(cleaned).ok) continue;
          seen.add(key);
          items.push(cleaned);
        }

        const body = JSON.stringify({ items });
        try {
          await cache.put(
            listCacheKey,
            new Response(body, {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": `public, max-age=${GET_CACHE_TTL}`,
              },
            })
          );
        } catch {}

        return new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${GET_CACHE_TTL}`,
            "X-Cache": "MISS",
            ...corsHeaders(req),
          },
        });
      }

      if (req.method === "POST") {
        if (!origin || !isAllowedOrigin(origin)) {
          return json(req, { error: "forbidden_origin" }, 403);
        }

        const len = Number(req.headers.get("Content-Length") || 0);
        if (len > MAX_BODY_BYTES) {
          return json(req, { error: "payload_too_large" }, 413);
        }

        let rawText;
        try {
          rawText = await req.text();
        } catch {
          return json(req, { error: "bad_body" }, 400);
        }
        if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
          return json(req, { error: "payload_too_large" }, 413);
        }

        let body;
        try {
          body = JSON.parse(rawText);
        } catch {
          return json(req, { error: "bad_json" }, 400);
        }

        const text = cleanText(body?.text, MAX_BODY_BYTES);
        if (text.length > 20) return json(req, { error: "too_long" }, 400);
        if (!text) return json(req, { error: "empty" }, 400);

        const mod = moderateBlessing(text);
        if (!mod.ok) {
          return json(req, { ok: false, moderated: true, error: "moderated", reason: mod.reason }, 422);
        }

        const allowed = await checkRateLimit(req);
        if (!allowed) {
          return json(
            req,
            { error: "rate_limited", retryAfter: RATE_LIMIT_SEC },
            429,
            { "Retry-After": String(RATE_LIMIT_SEC) }
          );
        }

        // 服务端去重：近期重复提交或已存在于缓存列表中的相同祝福不再新建重复 Issue
        const dupKey = wishKey(text);
        const dupCacheReq = dupKey ? cacheRequest(req, `/__dup_v2/${encodeURIComponent(dupKey)}`) : null;
        try {
          if (dupCacheReq && (await caches.default.match(dupCacheReq))) {
            return json(req, { ok: true, deduplicated: true });
          }
          const cachedList = await caches.default.match(listCacheKey);
          if (cachedList && dupKey) {
            const parsed = await cachedList.json();
            if (Array.isArray(parsed?.items) && parsed.items.some((x) => wishKey(x) === dupKey)) {
              return json(req, { ok: true, deduplicated: true });
            }
          }
        } catch {}

        let res;
        try {
          res = await gh(env, "/issues", {
            method: "POST",
            body: JSON.stringify({ title: `[祝福] ${text}` }),
          });
        } catch {
          return json(req, { error: "upstream_timeout" }, 504);
        }
        if (!res.ok) return json(req, { error: "github" }, 502);

        // 写入成功后记录去重标记并失效 GET 缓存，确保刷新页面能马上看到新祝福
        try {
          if (dupCacheReq) {
            await caches.default.put(
              dupCacheReq,
              new Response("1", { headers: { "Cache-Control": `public, max-age=${DUP_WINDOW_SEC}` } })
            );
          }
        } catch {}
        try { await caches.default.delete(listCacheKey); } catch {}

        return json(req, { ok: true }, 200, { "Cache-Control": "no-store" });
      }

      return json(req, { error: "method_not_allowed" }, 405);
    } catch {
      return json(req, { error: "internal_error" }, 500);
    }
  },
};
