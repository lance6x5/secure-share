/**
 * Byte helpers shared by the crypto code and the tools: UTF-8, hex,
 * Base64 / Base64URL (RFC 4648), concatenation and big-endian integers.
 * Pure functions, no dependencies, work in browsers and in Node 22.
 */

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

/** @param {string} s */
export const utf8 = (s) => enc.encode(s);

/** Decode UTF-8, throwing on invalid sequences (instead of inserting U+FFFD). */
export const fromUtf8 = (b) => dec.decode(b);

/** @param {...Uint8Array} parts */
export function concatBytes(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function toHex(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

export function fromHex(hex) {
  const h = String(hex).replace(/\s+/g, '').toLowerCase();
  if (h.length % 2 || /[^0-9a-f]/.test(h)) throw new Error('Not valid hex');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64_LOOKUP[B64.charCodeAt(i)] = i;
// Accept the URL-safe alphabet too when decoding.
B64_LOOKUP['-'.charCodeAt(0)] = 62;
B64_LOOKUP['_'.charCodeAt(0)] = 63;

/** Standard Base64 with padding. */
export function toBase64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  let i = 0;
  for (; i + 2 < b.length; i += 3) {
    const n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
    s += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rest = b.length - i;
  if (rest === 1) {
    const n = b[i] << 16;
    s += B64[n >> 18] + B64[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (b[i] << 16) | (b[i + 1] << 8);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '=';
  }
  return s;
}

/** Base64URL without padding (RFC 4648 section 5), safe in URL fragments. */
export const toBase64Url = (bytes) => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Decode Base64 or Base64URL, with or without padding. Whitespace is ignored.
 * Throws on any other character or an impossible length.
 */
export function fromBase64(str) {
  const s = String(str).replace(/\s+/g, '').replace(/=+$/, '');
  if (s.length % 4 === 1) throw new Error('Not valid Base64 (bad length)');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let o = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const v = c < 128 ? B64_LOOKUP[c] : -1;
    if (v < 0) throw new Error('Not valid Base64 (unexpected character)');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

/** Strict Base64URL check (alphabet only, no padding). */
export const isBase64Url = (s) => /^[A-Za-z0-9_-]*$/.test(s) && s.length % 4 !== 1;

export function u32be(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, false);
  return b;
}

export const readU32be = (bytes, offset = 0) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);

/** Constant-time-ish comparison of two byte arrays (for verify fields). */
export function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
