/**
 * SHA-1 / SHA-256 / SHA-384 / SHA-512 with Web Crypto (crypto.subtle.digest).
 * SHA-1 is offered for checking old checksums only: it is broken for
 * collision resistance and must not be used for security.
 */
import { utf8, toHex, toBase64 } from './bytes.js';

export const HASH_ALGORITHMS = Object.freeze(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']);

/** Largest file the hash tool reads (Web Crypto digests need the whole file in memory). */
export const MAX_HASH_FILE_BYTES = 512 * 1024 * 1024;

/** @param {'SHA-1'|'SHA-256'|'SHA-384'|'SHA-512'} algorithm */
export async function digest(algorithm, data) {
  if (!HASH_ALGORITHMS.includes(algorithm)) throw new Error(`Unsupported algorithm ${algorithm}`);
  const bytes = typeof data === 'string' ? utf8(data) : data;
  return new Uint8Array(await globalThis.crypto.subtle.digest(algorithm, bytes));
}

export const digestHex = async (algorithm, data) => toHex(await digest(algorithm, data));

/** All four digests at once, as hex and Base64. */
export async function digestAll(data) {
  const bytes = typeof data === 'string' ? utf8(data) : data;
  const out = {};
  for (const a of HASH_ALGORITHMS) {
    const d = await digest(a, bytes);
    out[a] = { hex: toHex(d), base64: toBase64(d) };
  }
  return out;
}

/** Normalise a pasted checksum for comparison (case, spaces, "sha256:" prefixes). */
export const normaliseChecksum = (s) => String(s ?? '').trim().replace(/^sha-?\d+[:=]\s*/i, '').replace(/\s+/g, '').toLowerCase();

/** Which algorithm (if any) produced the expected checksum? */
export function matchChecksum(results, expected) {
  const e = normaliseChecksum(expected);
  if (!e) return null;
  for (const a of HASH_ALGORITHMS) {
    const r = results[a];
    if (!r) continue;
    if (r.hex === e || r.base64.toLowerCase() === e) return a;
  }
  return false;
}
