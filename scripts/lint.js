// Dependency-free lint: syntax of every JS file + project rules from CLAUDE.md.  npm run lint
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", ".git", "dist", ".claude", "coverage"]);
const ESM_DIRS = ["public", "admin", "shared"];

function walk(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const f = path.join(dir, n);
    fs.statSync(f).isDirectory() ? walk(f, out) : out.push(f);
  }
  return out;
}
const rel = (f) => path.relative(root, f).split(path.sep).join("/");
const problems = [];
const files = walk(root);
const jsFiles = files.filter((x) => x.endsWith(".js"));

for (const f of jsFiles) {
  const r = rel(f);
  const front = ESM_DIRS.some((d) => r.startsWith(d + "/"));
  const src = fs.readFileSync(f, "utf8");
  const res = front ? spawnSync(process.execPath, ["--input-type=module", "--check"], { input: src, encoding: "utf8" }) : spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (res.status !== 0) problems.push(`${r}: syntax error\n${(res.stderr || "").split("\n").slice(0, 4).join("\n")}`);
  if (r.startsWith("src/") && r !== "src/config/index.js" && /process\.env\./.test(src)) problems.push(`${r}: reads process.env (only src/config/index.js may)`);
  if (front && /\beval\s*\(|new Function\(|document\.write\(/.test(src)) problems.push(`${r}: eval / document.write is forbidden`);
}
const htmlFiles = files.filter((x) => x.endsWith(".html"));
for (const f of htmlFiles) {
  const src = fs.readFileSync(f, "utf8");
  if (/\son[a-z]+\s*=\s*["']/i.test(src)) problems.push(`${rel(f)}: inline event handler (CSP forbids it)`);
  if (/<script(?![^>]*\bsrc=)[^>]*>\s*[^\s<]/i.test(src)) problems.push(`${rel(f)}: inline <script> (CSP forbids it)`);
  if (/href\s*=\s*["']javascript:/i.test(src)) problems.push(`${rel(f)}: javascript: URL`);
}
if (problems.length) {
  console.error("LINT FAILED:\n" + problems.join("\n"));
  process.exit(1);
}
console.log(`Lint OK (${jsFiles.length} JS files, ${htmlFiles.length} HTML files).`);
