/**
 * Safety scan for uploaded pictures. Not an antivirus engine (that needs a signature database), but it blocks the ways a
 * "picture" is normally turned into a weapon:
 *   1. the file must parse end to end as the format it claims to be (PNG chunks + CRCs, JPEG segments, GIF blocks, WebP chunks)
 *   2. nothing may follow the image's end marker (hidden payloads, polyglot files, zip/exe appended to a picture)
 *   3. absurd dimensions are refused (decompression bombs that crash viewers)
 *   4. the bytes may not contain script / executable / known test-virus signatures (HTML, JS, PHP, shell, PE, ELF, EICAR)
 * Returns null when the file is clean, otherwise a short reason (logged by callers, never shown with internals).
 */
const MAX_SIDE = 10000; // pixels, either direction

const SIGNATURES = [
  /<\s*script/i, /<\s*\/?\s*html/i, /<\s*iframe/i, /<\s*svg/i, /<\s*object/i, /<\s*embed/i, /<\?php/i, /<\?=/,
  /javascript\s*:/i, /\bon(?:error|load|click)\s*=/i, /\beval\s*\(/i, /document\.cookie/i, /powershell/i, /cmd\.exe/i, /\/bin\/(?:ba)?sh/i,
  /^#!\s*\//m, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /EICAR-STANDARD-ANTIVIRUS-TEST-FILE/,
];
const BINARY_HEADERS = [
  [Buffer.from("MZ"), "Windows program"], [Buffer.from([0x7f, 0x45, 0x4c, 0x46]), "Linux program"], [Buffer.from("PK\x03\x04", "latin1"), "zip archive"],
  [Buffer.from("Rar!", "latin1"), "rar archive"], [Buffer.from("%PDF"), "PDF"], [Buffer.from([0xca, 0xfe, 0xba, 0xbe]), "Java/Mach-O program"],
];

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function checkSize(w, h) {
  if (!(w > 0 && h > 0)) return "image has no size";
  if (w > MAX_SIDE || h > MAX_SIDE) return "image dimensions are too large";
  return null;
}

function scanPng(buf) {
  let pos = 8;
  let first = true;
  let sawData = false;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    if (!/^[A-Za-z]{4}$/.test(type) || len > buf.length) return "broken PNG chunk";
    const end = pos + 12 + len;
    if (end > buf.length) return "truncated PNG";
    if (first) {
      if (type !== "IHDR" || len !== 13) return "PNG header missing";
      const bad = checkSize(buf.readUInt32BE(pos + 8), buf.readUInt32BE(pos + 12));
      if (bad) return bad;
      first = false;
    }
    if (crc32(buf.subarray(pos + 4, pos + 8 + len)) !== buf.readUInt32BE(pos + 8 + len)) return "PNG checksum mismatch";
    if (type === "IDAT") sawData = true;
    pos = end;
    if (type === "IEND") return pos === buf.length && sawData ? null : pos !== buf.length ? "data hidden after the PNG end" : "PNG has no picture data";
  }
  return "PNG is cut off";
}

function scanJpeg(buf) {
  let pos = 2;
  let size = null;
  while (pos < buf.length) {
    if (buf[pos] !== 0xff) return "broken JPEG";
    while (buf[pos] === 0xff) pos++; // fill bytes
    const marker = buf[pos++];
    if (marker === 0xd9) return pos === buf.length && size ? null : pos !== buf.length ? "data hidden after the JPEG end" : "JPEG has no picture";
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
    if (pos + 2 > buf.length) return "truncated JPEG";
    const len = buf.readUInt16BE(pos);
    if (len < 2 || pos + len > buf.length) return "broken JPEG segment";
    if ((marker >= 0xc0 && marker <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      size = [buf.readUInt16BE(pos + 5), buf.readUInt16BE(pos + 3)];
      const bad = checkSize(size[0], size[1]);
      if (bad) return bad;
    }
    pos += len;
    if (marker === 0xda) {
      // entropy-coded data: runs until the next real marker (FF followed by something other than 00 / RSTn)
      while (pos + 1 < buf.length && !(buf[pos] === 0xff && buf[pos + 1] !== 0x00 && !(buf[pos + 1] >= 0xd0 && buf[pos + 1] <= 0xd7))) pos++;
    }
  }
  return "JPEG is cut off";
}

function skipSubBlocks(buf, pos) {
  while (pos < buf.length) {
    const n = buf[pos++];
    if (n === 0) return pos;
    pos += n;
  }
  return -1;
}

function scanGif(buf) {
  if (buf.length < 13) return "truncated GIF";
  const bad = checkSize(buf.readUInt16LE(6), buf.readUInt16LE(8));
  if (bad) return bad;
  let pos = 13;
  if (buf[10] & 0x80) pos += 3 * (1 << ((buf[10] & 7) + 1));
  let frames = 0;
  while (pos < buf.length) {
    const b = buf[pos++];
    if (b === 0x3b) return pos === buf.length && frames ? null : pos !== buf.length ? "data hidden after the GIF end" : "GIF has no picture";
    if (b === 0x21) {
      pos = skipSubBlocks(buf, pos + 1);
    } else if (b === 0x2c) {
      if (pos + 9 > buf.length) return "truncated GIF";
      const flags = buf[pos + 8];
      pos += 9;
      if (flags & 0x80) pos += 3 * (1 << ((flags & 7) + 1));
      pos = skipSubBlocks(buf, pos + 1);
      frames++;
    } else return "broken GIF";
    if (pos < 0) return "truncated GIF";
  }
  return "GIF is cut off";
}

function scanWebp(buf) {
  if (buf.readUInt32LE(4) + 8 !== buf.length) return "WebP size does not match the file (hidden data?)";
  let pos = 12;
  let sawImage = false;
  while (pos + 8 <= buf.length) {
    const type = buf.toString("latin1", pos, pos + 4);
    const len = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + len + (len & 1);
    if (!/^[A-Za-z0-9 ]{4}$/.test(type) || end > buf.length) return "broken WebP chunk";
    if (type === "VP8X") {
      const bad = checkSize(1 + buf.readUIntLE(pos + 12, 3), 1 + buf.readUIntLE(pos + 15, 3));
      if (bad) return bad;
    }
    if (type === "VP8 " || type === "VP8L") sawImage = true;
    pos = end;
  }
  return pos === buf.length && sawImage ? null : "WebP is damaged";
}

const SCANNERS = { "image/png": scanPng, "image/jpeg": scanJpeg, "image/gif": scanGif, "image/webp": scanWebp };

function scanImage(buf, contentType) {
  const scan = SCANNERS[contentType];
  if (!Buffer.isBuffer(buf) || !scan) return "unsupported image";
  for (const [header, name] of BINARY_HEADERS) if (buf.subarray(0, header.length).equals(header)) return `file is really a ${name}`;
  let structural;
  try {
    structural = scan(buf);
  } catch {
    structural = "damaged image"; // any parse failure (out-of-range read) means it is not a well-formed picture
  }
  if (structural) return structural;
  const text = buf.toString("latin1");
  for (const pattern of SIGNATURES) if (pattern.test(text)) return "contains script or malware-like content";
  return null;
}

module.exports = { scanImage };
