// Share-safe zip of the project: npm run pack  ->  dist/transport-desk-share.zip
// Never includes .env files (except .env.example), node_modules, .git, logs, private rosters.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.join(__dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "coverage", ".claude"]);
const SKIP_FILES = [/^\.env(\..*)?$/, /\.log$/, /^\.DS_Store$/, /^committee-roster\.json$/];
const KEEP = new Set([".env.example"]);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full, out);
    } else if (KEEP.has(name) || !SKIP_FILES.some((r) => r.test(name))) out.push(full);
  }
  return out;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(path.relative(root, f).split(path.sep).join("/"));
    const data = fs.readFileSync(f);
    const comp = zlib.deflateRawSync(data);
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(comp.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    parts.push(head, name, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(comp.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += head.length + name.length + comp.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

const files = walk(root);
const bad = files.filter((f) => /(^|[\\/])\.env(\.(?!example$).*)?$/.test(f));
if (bad.length) throw new Error("refusing to pack secrets: " + bad.join(", "));
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
const out = path.join(root, "dist", "transport-desk-share.zip");
fs.writeFileSync(out, zip(files));
console.log(`Packed ${files.length} files -> ${path.relative(root, out)} (no .env, no node_modules, no git history)`);
