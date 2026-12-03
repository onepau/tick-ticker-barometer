/**
 * Reader photos (U5): type sniffing, metadata stripping and R2 helpers.
 *
 * Stripping never decodes or re-encodes the image: each container is walked once and the
 * metadata segments are simply left out of the copy. That keeps CPU low (Workers Free
 * allows 10 ms) and leaves the pixels byte-identical. Malformed files are rejected.
 *
 *   JPEG  drops APP1 (EXIF, XMP), APP13 (Photoshop/IPTC) and COM; stops at EOI, so
 *         anything appended after the image is dropped too. If the Exif APP1 holds an
 *         Orientation of 2-8, a fresh minimal APP1 with only that tag replaces it (no GPS,
 *         no maker notes, no thumbnail); malformed EXIF is dropped silently.
 *   PNG   drops tEXt, iTXt, zTXt and eXIf; stops after IEND. Chunk CRCs are not checked
 *         (that would mean a pass over every byte); a bad CRC only breaks the image.
 *   WebP  drops EXIF and XMP chunks, rewrites the RIFF size and clears the EXIF and XMP
 *         flags in VP8X; a rebuilt minimal EXIF chunk (Orientation only) keeps the EXIF flag.
 *
 * Orientation is the one EXIF tag kept, so sideways phone photos still display upright.
 * PNG's eXIf chunk is dropped outright (rare; orientation is not preserved there).
 */

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
/** Multipart overhead allowed on top of the photo: the form's text fields and boundaries. */
export const MAX_UPLOAD_BODY = MAX_PHOTO_BYTES + 64 * 1024;

export type PhotoType = "image/jpeg" | "image/png" | "image/webp";

export function sniffType(b: Uint8Array): PhotoType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return "image/jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  )
    return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP")
    return "image/webp";
  return null;
}

const ascii = (b: Uint8Array, from: number, to: number): string =>
  String.fromCharCode(...b.subarray(from, to));
const u32be = (b: Uint8Array, i: number): number =>
  ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
const u32le = (b: Uint8Array, i: number): number =>
  (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0;

type Part = [number, number] | Uint8Array;

/** Concatenate kept ranges (and synthesized byte runs) into one fresh array. */
function join(b: Uint8Array, parts: Part[], extra?: (out: Uint8Array) => void): Uint8Array {
  // Nothing was dropped or added: no copy at all.
  if (!extra && parts.length > 0 && parts.every((r, i) => Array.isArray(r) && (i === 0 ? r[0] === 0 : r[0] === (parts[i - 1] as [number, number])[1]) && (i < parts.length - 1 || r[1] === b.length))) return b;
  let n = 0;
  for (const r of parts) n += Array.isArray(r) ? r[1] - r[0] : r.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const r of parts) {
    const chunk = Array.isArray(r) ? b.subarray(r[0], r[1]) : r;
    out.set(chunk, o);
    o += chunk.length;
  }
  extra?.(out);
  return out;
}

/**
 * Orientation (2-8) from a TIFF block (the bytes after "Exif\0\0"), or 0 when it is 1,
 * missing or the block is malformed. Every offset is bounds-checked; never throws.
 */
function exifOrientation(t: Uint8Array): { value: number; le: boolean } | 0 {
  if (t.length < 8) return 0;
  const le = t[0] === 0x49 && t[1] === 0x49;
  if (!le && !(t[0] === 0x4d && t[1] === 0x4d)) return 0;
  const u16 = (i: number) => (le ? t[i]! | (t[i + 1]! << 8) : (t[i]! << 8) | t[i + 1]!);
  const u32 = (i: number) => (le ? u32le(t, i) : u32be(t, i));
  if (u16(2) !== 42) return 0;
  const ifd = u32(4);
  if (ifd < 8 || ifd + 2 > t.length) return 0;
  const count = u16(ifd);
  if (ifd + 2 + count * 12 > t.length) return 0;
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (u16(e) !== 0x0112) continue;
    if (u16(e + 2) !== 3 || u32(e + 4) !== 1) return 0;
    const value = u16(e + 8);
    return value >= 2 && value <= 8 ? { value, le } : 0;
  }
  return 0;
}

/** A TIFF block holding only Orientation: header, IFD0 with one SHORT entry, next-IFD offset 0 (26 bytes). */
function minimalTiff(o: { value: number; le: boolean }): Uint8Array {
  const t = new Uint8Array(26);
  const dv = new DataView(t.buffer);
  t.set(o.le ? [0x49, 0x49] : [0x4d, 0x4d]);
  dv.setUint16(2, 42, o.le);
  dv.setUint32(4, 8, o.le);
  dv.setUint16(8, 1, o.le); // one entry
  dv.setUint16(10, 0x0112, o.le);
  dv.setUint16(12, 3, o.le); // SHORT
  dv.setUint32(14, 1, o.le); // count
  dv.setUint16(18, o.value, o.le);
  return t; // bytes 20-21 padding and 22-25 next IFD stay 0
}

/** Orientation from an Exif APP1 payload or WebP EXIF chunk (with or without the "Exif\0\0" prefix). */
function orientationOf(data: Uint8Array): { value: number; le: boolean } | 0 {
  const prefixed = data.length >= 6 && ascii(data, 0, 4) === "Exif" && data[4] === 0 && data[5] === 0;
  return exifOrientation(prefixed ? data.subarray(6) : data);
}

const enc4exif = Uint8Array.of(0x45, 0x58, 0x49, 0x46); // "EXIF"
const le32b = (n: number): Uint8Array => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
const jpegApp1 = (tiff: Uint8Array): Uint8Array => cat3(u8x(0xff, 0xe1, 0, 2 + 6 + tiff.length), enc6, tiff);
const enc6 = Uint8Array.of(0x45, 0x78, 0x69, 0x66, 0, 0); // "Exif\0\0"
const u8x = (...n: number[]) => Uint8Array.from(n);
function cat3(a: Uint8Array, b: Uint8Array, c: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length + c.length);
  out.set(a);
  out.set(b, a.length);
  out.set(c, a.length + b.length);
  return out;
}

export type Stripped =
  | { ok: true; type: PhotoType; bytes: Uint8Array }
  | { ok: false; error: string };
const bad = (what: string): Stripped => ({
  ok: false,
  error: `That file is not a valid ${what} image.`,
});

// ── JPEG ──────────────────────────────────────────────────────────────────

const SOF = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function stripJpeg(b: Uint8Array): Stripped {
  const n = b.length;
  const keep: Part[] = [[0, 2]]; // SOI
  let pos = 2;
  let sawSof = false;
  let sawScan = false;
  let orient: ReturnType<typeof orientationOf> = 0;
  let from = 2; // start of the run being kept
  for (;;) {
    // pos is at a marker: FF, then a code.
    if (pos + 1 >= n || b[pos] !== 0xff) return bad("JPEG");
    let code = b[pos + 1]!;
    while (code === 0xff) {
      // Fill bytes before a marker.
      pos++;
      if (pos + 1 >= n) return bad("JPEG");
      code = b[pos + 1]!;
    }
    if (code === 0xd9) {
      // EOI: the image is over; anything after it is dropped.
      if (!sawScan) return bad("JPEG");
      keep.push([from, pos + 2]);
      return { ok: true, type: "image/jpeg", bytes: join(b, keep) };
    }
    if (code === 0x00 || code === 0x01 || (code >= 0xd0 && code <= 0xd8))
      return bad("JPEG"); // stray, or a standalone marker outside entropy data
    if (pos + 4 > n) return bad("JPEG");
    const len = (b[pos + 2]! << 8) | b[pos + 3]!;
    if (len < 2 || pos + 2 + len > n) return bad("JPEG");
    const end = pos + 2 + len;
    if (code === 0xe1 || code === 0xed || code === 0xfe) {
      if (pos > from) keep.push([from, pos]);
      from = end;
      if (code === 0xe1 && !orient && len > 8 && ascii(b, pos + 4, pos + 8) === "Exif") {
        orient = orientationOf(b.subarray(pos + 4, end));
        if (orient) keep.push(jpegApp1(minimalTiff(orient)));
      }
    } else if (SOF.has(code)) sawSof = true;
    if (code === 0xda) {
      // Start of scan: entropy-coded data follows until the next real marker.
      if (!sawSof) return bad("JPEG");
      sawScan = true;
      let p = end;
      for (;;) {
        p = b.indexOf(0xff, p);
        if (p < 0 || p + 1 >= n) return bad("JPEG"); // ran off the end without EOI
        const nx = b[p + 1]!;
        if (nx === 0x00 || (nx >= 0xd0 && nx <= 0xd7) || nx === 0xff) {
          p += nx === 0xff ? 1 : 2;
          continue;
        }
        break;
      }
      pos = p;
    } else pos = end;
  }
}

// ── PNG ───────────────────────────────────────────────────────────────────

const PNG_DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf"]);

function stripPng(b: Uint8Array): Stripped {
  const n = b.length;
  const keep: Part[] = [];
  let pos = 8;
  let from = 0;
  let first = true;
  let sawIdat = false;
  while (pos + 12 <= n) {
    const len = u32be(b, pos);
    if (len > 0x7fffffff || pos + 12 + len > n) return bad("PNG");
    const type = ascii(b, pos + 4, pos + 8);
    if (first && (type !== "IHDR" || len !== 13)) return bad("PNG");
    first = false;
    const end = pos + 12 + len;
    if (PNG_DROP.has(type)) {
      if (pos > from) keep.push([from, pos]);
      from = end;
    } else if (type === "IDAT") sawIdat = true;
    if (type === "IEND") {
      if (!sawIdat || len !== 0) return bad("PNG");
      keep.push([from, end]); // anything after IEND is dropped
      return { ok: true, type: "image/png", bytes: join(b, keep) };
    }
    pos = end;
  }
  return bad("PNG");
}

// ── WebP ──────────────────────────────────────────────────────────────────

function stripWebp(b: Uint8Array): Stripped {
  const riffEnd = u32le(b, 4) + 8;
  if (riffEnd < 20 || riffEnd > b.length || riffEnd % 2 !== 0)
    return bad("WebP");
  const keep: Part[] = [[0, 12]];
  let pos = 12;
  let from = 12;
  let vp8x = -1; // offset of the flags byte in the output
  let outLen = 12;
  let sawImage = false;
  let exifKept = false;
  let chunks = 0;
  while (pos < riffEnd) {
    if (pos + 8 > riffEnd) return bad("WebP");
    const type = ascii(b, pos, pos + 4);
    const size = u32le(b, pos + 4);
    const end = pos + 8 + size + (size & 1);
    if (end > riffEnd) return bad("WebP");
    if (chunks === 0 && type !== "VP8 " && type !== "VP8L" && type !== "VP8X")
      return bad("WebP");
    chunks++;
    if (type === "EXIF" || type === "XMP ") {
      if (pos > from) {
        keep.push([from, pos]);
        outLen += pos - from;
      }
      from = end;
      if (type === "EXIF" && vp8x >= 0 && !exifKept) {
        const o = orientationOf(b.subarray(pos + 8, pos + 8 + size));
        if (o) {
          const tiff = minimalTiff(o);
          keep.push(cat3(enc4exif, le32b(tiff.length), tiff));
          outLen += 8 + tiff.length;
          exifKept = true;
        }
      }
    } else {
      if (type === "VP8X") {
        if (size < 10 || vp8x >= 0) return bad("WebP");
        vp8x = outLen + (pos - from) + 8;
      }
      if (type === "VP8 " || type === "VP8L" || type === "ANMF")
        sawImage = true;
    }
    pos = end;
  }
  if (!sawImage) return bad("WebP");
  keep.push([from, riffEnd]);
  outLen += riffEnd - from;
  const bytes = join(b, keep, (out) => {
    const dv = new DataView(out.buffer);
    dv.setUint32(4, outLen - 8, true);
    if (vp8x >= 0) out[vp8x] = (out[vp8x]! & ~0x0c) | (exifKept ? 0x08 : 0); // EXIF (0x08) and XMP (0x04) flags
  });
  return { ok: true, type: "image/webp", bytes };
}

/** Identify by magic bytes, strip metadata, reject malformed files. */
export function stripPhoto(b: Uint8Array): Stripped {
  const type = sniffType(b);
  if (type === "image/jpeg") return stripJpeg(b);
  if (type === "image/png") return stripPng(b);
  if (type === "image/webp") return stripWebp(b);
  return { ok: false, error: "The photo must be a JPEG, PNG or WebP image." };
}

// ── R2 ────────────────────────────────────────────────────────────────────

/** `p/` plus 128 random bits in hex. One photo per price. */
export function newPhotoKey(): string {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return `p/${[...r].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** The part of a key after `p/`, as used in /media/r/<id>. */
export const PHOTO_ID = /^[0-9a-f]{32}$/;

/** Best effort: a failed delete is logged, never thrown (the row no longer points at it once nulled, and the serve route needs `approved`). */
export async function deletePhoto(
  bucket: R2Bucket | undefined,
  key: string | null | undefined,
): Promise<boolean> {
  if (!bucket || !key) return true;
  try {
    await bucket.delete(key);
    return true;
  } catch (e) {
    console.error("photo delete failed", key, e);
    return false;
  }
}
