/**
 * Finds dead CSS: rules whose class or id never appears in the given source files.
 *
 *   node scripts/prune-css.js <input.css> <output.css> <source files...>
 *
 * Writes the pruned CSS to <output.css> and the removed selectors to <output.css>.removed.txt
 * for review. Review the list before replacing your real stylesheet (classes built by string
 * concatenation can look unused).
 */
const fs = require("fs");

const [cssFile, outFile, ...sourceFiles] = process.argv.slice(2);
if (!cssFile || !outFile || !sourceFiles.length) {
  console.error("Usage: node scripts/prune-css.js <input.css> <output.css> <source files...>");
  process.exit(1);
}

const source = sourceFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
const isUsed = (token) => source.includes(token);
const removed = [];

/** Split CSS text into comments, at-rules and plain rules (handles nested blocks like @media). */
function parse(text) {
  const nodes = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) { i++; continue; }
    if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i) + 2;
      nodes.push({ type: "comment", text: text.slice(i, end) });
      i = end;
      continue;
    }
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const head = text.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth) {
      if (text[j] === "{") depth++;
      else if (text[j] === "}") depth--;
      j++;
    }
    nodes.push({ type: head.startsWith("@") ? "at" : "rule", head, body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return nodes;
}

function liveSelectors(head) {
  return head
    .split(",")
    .map((s) => s.trim())
    .filter((selector) => {
      const names = [...selector.matchAll(/[.#]([A-Za-z_][\w-]*)/g)].map((m) => m[1]);
      const dead = names.find((n) => !isUsed(n));
      if (dead) removed.push(`${selector}   [${dead}]`);
      return !dead;
    });
}

function render(nodes, indent = "") {
  return nodes
    .map((n) => {
      if (n.type === "comment") return indent + n.text;
      if (n.type === "rule") {
        const keep = liveSelectors(n.head);
        return keep.length ? `${indent}${keep.join(",\n" + indent)} {${n.body}}` : "";
      }
      if (/^@(media|supports)/.test(n.head)) {
        const inner = render(parse(n.body), indent + "  ").trim();
        return inner ? `${indent}${n.head} {\n${indent}  ${inner}\n${indent}}` : "";
      }
      return `${indent}${n.head} {${n.body}}`; // @keyframes, @font-face: kept as-is
    })
    .filter(Boolean)
    .join("\n\n");
}

fs.writeFileSync(outFile, render(parse(fs.readFileSync(cssFile, "utf8"))) + "\n");
fs.writeFileSync(outFile + ".removed.txt", removed.join("\n"));
console.log(`Removed ${removed.length} dead selector(s). See ${outFile}.removed.txt`);
