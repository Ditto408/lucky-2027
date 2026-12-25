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

function cleanText(raw, maxLen) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, maxLen);
}

const ZH_DIGIT_MAP = {
  零: "0", 〇: "0", 一: "1", 二: "2", 三: "3", 四: "4", 五: "5", 六: "6", 七: "7", 八: "8", 九: "9",
  壹: "1", 贰: "2", 貳: "2", 叁: "3", 參: "3", 肆: "4", 伍: "5", 陆: "6", 陸: "6", 柒: "7", 捌: "8", 玖: "9",
};

const MOD_RULES = {
  zalgo: /[\u0300-\u036F\u0483-\u0489\u1AB0-\u1AFF\u1DC0-\u1DFF]{3,}/,
  xss: /<\s*\/?\s*[a-z]|javascript:|data:|vbscript:|on\w+\s*=|!\[[^\]]*\]\(/i,
  url: /(?:https?:\/\/|www\.|t\.me\/|bit\.ly\/|[a-z0-9-]+(?:\.|\[\.\]|\(\.\)|点)(?:com|cn|net|org|io|me|cc|tv|xyz|top|vip|app|dev|site|shop|icu|link|gg)(?:$|[^a-z]))/i,
  phoneOrLongNum: /(?<!\d)1[3-9]\d{9}(?!\d)|\d{9,}/,
  socialHandle: /(?:vx|wx|v信|威信|微芯|扣扣|qq|抖音号|抖音號|小红书号|小紅書號|快手号|快手號)\s*[:：]?\s*[a-z0-9_-]{4,}/i,
  spamCompact: /(?:加微|加v|微信号|微信號|vx号|v信|威信|微芯|wechat|加q|qq群|扣扣群|电报|電報|telegram|刷单|刷單|兼职日结|兼職日結|代刷|网贷|網貸|博彩|菠菜|赌博|賭博|六合彩|时时彩|時時彩|办证|辦證|开发票|開發票|裸聊|约炮|約炮|外围|外圍|招嫖|色情|黄网|黃網|毛片|成人网|成人網|私服|开房|開房)/i,
  abuseZh: /(?:操你|草泥马|草泥馬|肏|傻逼|傻屄|煞笔|煞筆|沙比|妈逼|媽逼|尼玛|尼瑪|你妈死|你媽死|全家死|死全家|去死|狗娘|贱人|賤人|婊子|脑残|腦殘|智障|畜生|王八蛋|杂种|雜種|废物|廢物|自杀|自殺|跳楼|跳樓)/,
  abuseEn: /(?:^|[^a-z])(fuck|f[*_@u]+ck|shit|sh[*_1!]+t|bitch|b[*_1!]+tch|asshole|dick|pussy|cunt|whore|slut|nigger|faggot|retard|kys|cnm|nmsl|tmd|rnmd|wcnm|sb)(?:$|[^a-z])/i,
  repeatChar: /(.)\1{7,}/u,
  repeatPair: /(..)\1{4,}/u,
  pureDigits: /^\d{6,}$/,
  hasMeaningful: /[\p{L}\p{N}\p{Extended_Pictographic}]/u,
};

function toCompactKey(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[^\p{Script=Han}a-z0-9]/gu, "");
}

function moderateBlessing(text) {
  if (!text) return { ok: false, reason: "empty" };
  if (MOD_RULES.zalgo.test(text)) return { ok: false, reason: "unsafe_unicode" };
  const norm = text.normalize("NFKC").toLowerCase();
  const compact = norm.replace(/[^\p{Script=Han}a-z0-9]/gu, "");
  const digitCompact = norm
    .replace(/[\uFE0E\uFE0F\u20E3]/g, "")
    .replace(/[零〇一二三四五六七八九壹贰貳叁參肆伍陆陸柒捌玖]/g, (ch) => ZH_DIGIT_MAP[ch] || ch)
    .replace(/[^\d]/g, "");
  if (!MOD_RULES.hasMeaningful.test(norm)) return { ok: false, reason: "meaningless" };
  if (MOD_RULES.repeatChar.test(norm) || MOD_RULES.repeatPair.test(compact) || MOD_RULES.pureDigits.test(compact)) {
    return { ok: false, reason: "spam_repeat" };
  }
  if (MOD_RULES.xss.test(norm)) return { ok: false, reason: "unsafe_markup" };
  if (MOD_RULES.url.test(norm)) return { ok: false, reason: "link_not_allowed" };
  if (MOD_RULES.phoneOrLongNum.test(digitCompact) || MOD_RULES.socialHandle.test(norm)) {
    return { ok: false, reason: "contact_not_allowed" };
  }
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
        if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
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

        // 服务端去重：近期重复提交或已存在于缓存列表中的相同祝福不再新建重复 Issue
        const dupKey = toCompactKey(text);
        const dupCacheReq = dupKey ? cacheRequest(req, `/__dup/${encodeURIComponent(dupKey)}`) : null;
        try {
          if (dupCacheReq && (await caches.default.match(dupCacheReq))) {
            return json(req, { ok: true, deduplicated: true });
          }
          const cachedList = await caches.default.match(listCacheKey);
          if (cachedList && dupKey) {
            const parsed = await cachedList.json();
            if (Array.isArray(parsed?.items) && parsed.items.some((x) => toCompactKey(x) === dupKey)) {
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
          await caches.default.delete(listCacheKey);
        } catch {}

        return json(req, { ok: true }, 200, { "Cache-Control": "no-store" });
      }

      return json(req, { error: "method_not_allowed" }, 405);
    } catch {
      return json(req, { error: "internal_error" }, 500);
    }
  },
};
