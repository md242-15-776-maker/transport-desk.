// Looks for leaked secrets.
//   npm run secrets                          scans tracked + untracked-not-ignored files (fails on a hit)
//   node scripts/secret-scan.js --history    scans all git history (informational)
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");

const RULES = [
  ["MongoDB URI with password", /mongodb(?:\+srv)?:\/\/[^\s:@/$<]+:(?!<|\$|\{|password|PASSWORD|xxx|your)[^\s@/$<]{3,}@/i],
  ["Google API key", /AIza[0-9A-Za-z_-]{30,}/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9]{20,}/],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["Telegram bot token", /\b\d{8,10}:AA[0-9A-Za-z_-]{33}\b/],
  ["Hard-coded secret assignment", /(?:SESSION_SECRET|SUPERADMIN_PASSWORD|COMMITTEE_PASSWORD|AI_API_KEY)\s*=\s*["']?(?!\s|$|<|change|your|test|xxx|process\.env|dry-run)[^\s"']{8,}/i],
];
// scripts/preview.js holds throw-away passwords for the in-memory local preview only (never a real database).
const SKIP = /(^|\/)(package-lock\.json|node_modules\/|docs\/MASTER-PLAN\.md|tests\/|scripts\/preview\.js)/;

const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
const hits = [];
function scan(label, text) {
  text.split(/\r?\n/).forEach((line, i) => {
    for (const [name, re] of RULES) if (re.test(line)) hits.push(`${label}:${i + 1}  ${name}`);
  });
}

if (process.argv.includes("--history")) {
  const log = git("log", "-p", "--all", "--no-color", "-U0");
  let file = "";
  log.split("\n").forEach((line) => {
    if (line.startsWith("+++ b/")) file = line.slice(6);
    else if (line.startsWith("+") && !SKIP.test(file)) scan("history:" + file, line.slice(1));
  });
  console.log(hits.length ? hits.join("\n") + `\n\n${hits.length} possible secret(s) in git history. Rotate any that were real.` : "History: no secrets found.");
  process.exit(0); // informational: CI cannot rewrite history
}

const tracked = git("ls-files", "-co", "--exclude-standard").split("\n").filter(Boolean);
if (tracked.some((f) => /(^|\/)\.env(\.(?!example$).*)?$/.test(f))) hits.push(".env file is not ignored by git");
for (const f of tracked) {
  if (SKIP.test(f) || !fs.existsSync(path.join(root, f))) continue;
  if (/\.(png|jpe?g|webp|gif|ico|woff2?|zip|pdf)$/i.test(f)) continue;
  scan(f, fs.readFileSync(path.join(root, f), "utf8"));
}
if (hits.length) {
  console.error("SECRET SCAN FAILED:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`Secret scan OK (${tracked.length} files checked).`);
