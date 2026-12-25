// Cloudflare Worker: 免登录祝福持久化接口（GitHub Issues 作为存储）
// 环境变量 Secret: GH_TOKEN = 仅对 Ditto408/lucky-2027 具有 Issues: Read and write 的 fine-grained token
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

function cleanText(raw, maxLen) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, maxLen);
}

const MOD_RULES = {
  xss: /<\s*\/?\s*[a-z]|javascript:|data:|vbscript:|on\w+\s*=|!\[[^\]]*\]\(/i,
  url: /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|cn|net|org|io|me|cc|tv|xyz|top|vip|app|dev|site|shop|icu|link|gg)\b)/i,
  phoneOrLongNum: /(?<!\d)1[3-9]\d{9}(?!\d)|\d{9,}/,
  spamCompact: /(?:加微|加v|微信号|vx号|v信|wechat|加q|qq群|电报|telegram|刷单|兼职日结|代刷|网贷|博彩|菠菜|赌博|六合彩|时时彩|办证|开发票|裸聊|约炮|外围|招嫖|色情|黄网|毛片|成人网|私服)/i,
  abuseZh: /(?:操你|草泥马|肏|傻逼|煞笔|沙比|妈逼|尼玛|你妈死|全家死|死全家|去死|狗娘|贱人|婊子|脑残|智障|畜生|王八蛋|杂种|自杀|跳楼)/,
  abuseEn: /(?:^|[^a-z])(fuck|shit|bitch|asshole|dick|pussy|cunt|whore|slut|nigger|faggot|retard|kys|cnm|nmsl|tmd|rnmd|wcnm|sb)(?:$|[^a-z])/i,
  asciiSpam: /([!-~])\1{6,}/,
  hasMeaningful: /[\p{L}\p{N}\p{Extended_Pictographic}]/u,
};

function moderateBlessing(text) {
  if (!text) return { ok: false, reason: "empty" };
  const norm = text.normalize("NFKC").toLowerCase();
  const compact = norm.replace(/[\s·•\-_~*.,，。!！?？|\/\\]+/g, "");
  if (!MOD_RULES.hasMeaningful.test(norm)) return { ok: false, reason: "meaningless" };
  if (MOD_RULES.asciiSpam.test(norm)) return { ok: false, reason: "spam_repeat" };
  if (MOD_RULES.xss.test(norm)) return { ok: false, reason: "unsafe_markup" };
  if (MOD_RULES.url.test(norm)) return { ok: false, reason: "link_not_allowed" };
  if (MOD_RULES.phoneOrLongNum.test(compact)) return { ok: false, reason: "contact_not_allowed" };
  if (MOD_RULES.spamCompact.test(compact)) return { ok: false, reason: "ad_or_spam" };
  if (MOD_RULES.abuseZh.test(compact) || MOD_RULES.abuseEn.test(norm)) {
    return { ok: false, reason: "inappropriate_content" };
  }
  return { ok: true };
}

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

      const listCacheKey = cacheRequest(req, "/__cache/blessings-v1");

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
          if (i?.pull_request || typeof i?.title !== "string") continue;
          const t = i.title.trim();
          if (!/^\[祝福\]/.test(t)) continue;
          const cleaned = cleanText(t.replace(/^\[祝福\]\s*/, ""), 24);
          if (!cleaned || seen.has(cleaned) || !moderateBlessing(cleaned).ok) continue;
          seen.add(cleaned);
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
        if (rawText.length > MAX_BODY_BYTES) {
          return json(req, { error: "payload_too_large" }, 413);
        }

        let body;
        try {
          body = JSON.parse(rawText);
        } catch {
          return json(req, { error: "bad_json" }, 400);
        }

        const text = cleanText(body?.text, 20);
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

        // 写入成功后立即失效 GET 缓存，确保刷新页面能马上看到新祝福
        try {
          await caches.default.delete(listCacheKey);
        } catch {}

        return json(req, { ok: true });
      }

      return json(req, { error: "method_not_allowed" }, 405);
    } catch {
      return json(req, { error: "internal_error" }, 500);
    }
  },
};
