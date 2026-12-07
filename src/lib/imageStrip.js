/**
 * Removes personal metadata from an uploaded picture (S13) WITHOUT re-encoding it (no native image library needed):
 *   JPEG  EXIF / XMP / other APPn segments and comments are dropped (JFIF header, ICC colour profile and Adobe colour marker stay)
 *   PNG   text chunks, EXIF and the modification time are dropped
 *   GIF   comments and text/XMP extensions are dropped (animation loop info stays)
 *   WebP  EXIF and XMP chunks are dropped (the feature flags and the size are updated)
 * Call it only on a file that already passed scanImage(); it never throws: if anything looks odd the original bytes come back.
 */

function stripJpeg(buf) {
  const out = [buf.subarray(0, 2)];
  let pos = 2;
  while (pos < buf.length) {
    if (buf[pos] !== 0xff) return buf;
    let p = pos;
    while (buf[p] === 0xff) p++;
    const marker = buf[p++];
    if (marker === 0xd9) {
      out.push(buf.subarray(pos, p));
      return Buffer.concat(out);
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(buf.subarray(pos, p));
      pos = p;
      continue;
    }
    const len = buf.readUInt16BE(p);
    const segEnd = p + len;
    const body = buf.subarray(p + 2, Math.min(p + 2 + 12, segEnd));
    const isIcc = marker === 0xe2 && body.toString("latin1").startsWith("ICC_PROFILE");
    const isJfif = marker === 0xe0;
    const isAdobe = marker === 0xee;
    const drop = (marker >= 0xe1 && marker <= 0xef && !isIcc && !isAdobe) || marker === 0xfe;
    if (marker === 0xda) {
      // start of scan: header + entropy-coded data up to the next real marker are copied as they are
      let q = segEnd;
      while (q + 1 < buf.length && !(buf[q] === 0xff && buf[q + 1] !== 0x00 && !(buf[q + 1] >= 0xd0 && buf[q + 1] <= 0xd7))) q++;
      out.push(buf.subarray(pos, q));
      pos = q;
      continue;
    }
    if (!drop || isJfif) out.push(buf.subarray(pos, segEnd));
    pos = segEnd;
  }
  return Buffer.concat(out);
}

const PNG_DROP = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);
function stripPng(buf) {
  const out = [buf.subarray(0, 8)];
  let pos = 8;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    const end = pos + 12 + len;
    if (!PNG_DROP.has(type)) out.push(buf.subarray(pos, end));
    pos = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(out);
}

function skipSub(buf, pos) {
  while (pos < buf.length) {
    const n = buf[pos++];
    if (n === 0) return pos;
    pos += n;
  }
  return pos;
}
function stripGif(buf) {
  let pos = 13;
  if (buf[10] & 0x80) pos += 3 * (1 << ((buf[10] & 7) + 1));
  const out = [buf.subarray(0, pos)];
  while (pos < buf.length) {
    const b = buf[pos];
    if (b === 0x3b) {
      out.push(buf.subarray(pos, pos + 1));
      break;
    }
    if (b === 0x21) {
      const label = buf[pos + 1];
      const end = skipSub(buf, label === 0xff ? pos + 3 + buf[pos + 2] : pos + 2);
      const app = label === 0xff ? buf.toString("latin1", pos + 3, pos + 3 + buf[pos + 2]) : "";
      const keep = label === 0xf9 || (label === 0xff && /^(NETSCAPE2\.0|ANIMEXTS1\.0)/.test(app));
      if (keep) out.push(buf.subarray(pos, end));
      pos = end;
    } else if (b === 0x2c) {
      let p = pos + 10;
      if (buf[pos + 9] & 0x80) p += 3 * (1 << ((buf[pos + 9] & 7) + 1));
      const end = skipSub(buf, p + 1);
      out.push(buf.subarray(pos, end));
      pos = end;
    } else return buf;
  }
  return Buffer.concat(out);
}

function stripWebp(buf) {
  const chunks = [];
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const type = buf.toString("latin1", pos, pos + 4);
    const len = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + len + (len & 1);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = Buffer.from(buf.subarray(pos, end));
      if (type === "VP8X") chunk[8] &= ~(0x08 | 0x04); // no EXIF, no XMP any more
      chunks.push(chunk);
    }
    pos = end;
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  buf.copy(head, 0, 0, 12);
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
}

const STRIPPERS = { "image/jpeg": stripJpeg, "image/png": stripPng, "image/gif": stripGif, "image/webp": stripWebp };

function stripMetadata(buf, contentType) {
  try {
    const strip = STRIPPERS[contentType];
    const cleaned = strip ? strip(buf) : buf;
    return cleaned.length > 0 && cleaned.length <= buf.length ? cleaned : buf;
  } catch {
    return buf;
  }
}

module.exports = { stripMetadata };
