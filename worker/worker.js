// Cloudflare Worker: 免登录祝福持久化接口（GitHub Issues 作为存储）
// 环境变量 Secret: GH_TOKEN = 仅对 Ditto408/lucky-2027 具有 Issues: Read and write 的 fine-grained token
const REPO = "Ditto408/lucky-2027";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${env.GH_TOKEN}`,
      "User-Agent": "lucky-2027-blessing",
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

    if (req.method === "GET") {
      const res = await gh(env, "/issues?state=open&per_page=50");
      if (!res.ok) return json({ items: [] }, 502);
      const data = await res.json();
      const items = (Array.isArray(data) ? data : [])
        .filter((i) => !i.pull_request && typeof i.title === "string" && /^\[祝福\]/.test(i.title.trim()))
        .map((i) => i.title.trim().replace(/^\[祝福\]\s*/, "").replace(/\s+/g, " ").slice(0, 24))
        .filter(Boolean);
      return json({ items });
    }

    if (req.method === "POST") {
      let body;
      try {
        body = await req.json();
      } catch {
        return json({ error: "bad json" }, 400);
      }
      const text = String(body?.text ?? "").trim().replace(/\s+/g, " ").slice(0, 20);
      if (!text) return json({ error: "empty" }, 400);
      const res = await gh(env, "/issues", {
        method: "POST",
        body: JSON.stringify({ title: `[祝福] ${text}` }),
      });
      if (!res.ok) return json({ error: "github" }, 502);
      return json({ ok: true });
    }

    return json({ error: "method" }, 405);
  },
};
