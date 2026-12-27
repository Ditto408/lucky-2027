// One-time export. Keep output private and outside the Pages repository.
// node worker/export-issues.mjs > ../migration.json   (UTF-8)
import { execFileSync } from "node:child_process";
import "./moderation.js";

const { wishKey, issueText, moderateBlessing } = globalThis.blessingPolicy;
const path = "repos/Ditto408/lucky-2027/issues?state=open&per_page=100";
const issues = JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", path], {
  encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
})).flat().filter(i => !i.pull_request && (/^\[祝福\]/.test(i.title.trim()) ||
  i.labels.some(label => label.name === "blessing"))).sort((a,b) => a.number - b.number);

const literal = value => "CAST(X'" + Buffer.from(value).toString("hex") + "' AS TEXT)";
const rows = issues.map(issue => {
  const text = issue.title.trim().replace(/^\[祝福\]\s*/, "");
  const at = Date.parse(issue.created_at);
  if (!Number.isSafeInteger(issue.number) || !Number.isSafeInteger(at) ||
      !issueText(issue) || !moderateBlessing(text).ok) {
    throw Error("Review issue #" + issue.number + " before migration");
  }
  return "(" + [issue.number, literal(text), literal(wishKey(text)), at].join(",") + ")";
});
if (!rows.length) throw Error("No blessings exported");
const batches = [];
for (let i = 0; i < rows.length; i += 50) {
  const values = rows.slice(i, i+50).join(",");
  batches.push({
    insert: "INSERT INTO blessings(issue_number,text,wish_key,created_at) VALUES " + values +
      " ON CONFLICT(issue_number) DO NOTHING;",
    verify: "WITH src(n,t,k,d) AS (VALUES " + values +
      ") SELECT 'MIGRATION-'||count(*)||'-'||count(distinct b.wish_key) AS verified FROM src s JOIN blessings b ON b.issue_number=s.n AND b.text=s.t AND b.wish_key=s.k AND b.created_at=s.d;",
  });
}
process.stdout.write(JSON.stringify({ count: rows.length, batches }));
