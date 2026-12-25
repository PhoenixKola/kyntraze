/** Minimal PNG reader for the Node-only asset validators (never imported by the game): 8-bit greyscale, grey+alpha, RGB, RGBA and palette
 *  (1/2/4/8-bit, tRNS) images, non-interlaced. Returns RGBA bytes. Enough to check alpha coverage of shipped sprite sheets without a dependency. */
import { inflateSync } from 'node:zlib';

export interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}
export function pngHeader(b: Uint8Array): { width: number; height: number; depth: number; type: number; interlace: number } | null {
  if (b.length < 33 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { width: v.getUint32(16), height: v.getUint32(20), depth: b[24], type: b[25], interlace: b[28] };
}
export function decodePng(buf: Uint8Array): Rgba {
  const h = pngHeader(buf);
  if (!h) throw new Error('not a PNG');
  if (h.interlace) throw new Error('interlaced PNG not supported');
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength),
    idat: Uint8Array[] = [];
  let plte: Uint8Array | null = null,
    trns: Uint8Array | null = null;
  for (let p = 8; p + 8 <= buf.length; ) {
    const len = v.getUint32(p),
      type = String.fromCharCode(buf[p + 4], buf[p + 5], buf[p + 6], buf[p + 7]),
      data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IDAT') idat.push(data);
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const { width: w, height: hh, depth, type } = h;
  const ch = type === 0 ? 1 : type === 2 ? 3 : type === 3 ? 1 : type === 4 ? 2 : type === 6 ? 4 : 0;
  if (!ch) throw new Error(`PNG colour type ${type} not supported`);
  if (type !== 3 && depth !== 8) throw new Error(`PNG bit depth ${depth} not supported for colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)),
    bpp = Math.max(1, (ch * depth) >> 3),
    stride = (w * ch * depth + 7) >> 3;
  const px = new Uint8Array(stride * hh);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < hh; y++) {
    const f = raw[y * (stride + 1)],
      src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)),
      row = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0,
        b = prev[x],
        c = x >= bpp ? prev[x - bpp] : 0;
      const p =
        f === 0
          ? 0
          : f === 1
            ? a
            : f === 2
              ? b
              : f === 3
                ? (a + b) >> 1
                : (() => {
                    const pa = Math.abs(b - c),
                      pb = Math.abs(a - c),
                      pc = Math.abs(a + b - 2 * c);
                    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
                  })();
      row[x] = (src[x] + p) & 255;
    }
    prev = row;
  }
  const out = new Uint8Array(w * hh * 4);
  for (let y = 0; y < hh; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4,
        r = y * stride;
      if (type === 6) out.set(px.subarray(r + x * 4, r + x * 4 + 4), o);
      else if (type === 2) {
        out[o] = px[r + x * 3];
        out[o + 1] = px[r + x * 3 + 1];
        out[o + 2] = px[r + x * 3 + 2];
        out[o + 3] =
          trns && trns.length >= 6 && px[r + x * 3] === trns[1] && px[r + x * 3 + 1] === trns[3] && px[r + x * 3 + 2] === trns[5] ? 0 : 255;
      } else if (type === 0) {
        const g = px[r + x];
        out[o] = out[o + 1] = out[o + 2] = g;
        out[o + 3] = trns && trns.length >= 2 && g === trns[1] ? 0 : 255;
      } else if (type === 4) {
        const g = px[r + x * 2];
        out[o] = out[o + 1] = out[o + 2] = g;
        out[o + 3] = px[r + x * 2 + 1];
      } else {
        const bit = x * depth,
          i = (px[r + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
        out[o] = plte![i * 3];
        out[o + 1] = plte![i * 3 + 1];
        out[o + 2] = plte![i * 3 + 2];
        out[o + 3] = trns && i < trns.length ? trns[i] : 255;
      }
    }
  return { width: w, height: hh, data: out };
}
/** WebP canvas size from the RIFF header (VP8, VP8L, VP8X), or null. */
export function webpSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30 || String.fromCharCode(...b.subarray(0, 4)) !== 'RIFF' || String.fromCharCode(...b.subarray(8, 12)) !== 'WEBP')
    return null;
  const kind = String.fromCharCode(...b.subarray(12, 16)),
    le24 = (o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
  if (kind === 'VP8X') return { width: 1 + le24(24), height: 1 + le24(27) };
  if (kind === 'VP8L') {
    const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { width: 1 + (v & 0x3fff), height: 1 + ((v >>> 14) & 0x3fff) };
  }
  if (kind === 'VP8 ') return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  return null;
}
