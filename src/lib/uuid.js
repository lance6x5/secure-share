/** Random (version 4) UUIDs from crypto.randomUUID / getRandomValues. */
import { toHex } from './bytes.js';

export const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function uuidV4() {
  if (typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * @param {number} count 1..1000
 * @param {{ upper?: boolean, hyphens?: boolean, braces?: boolean }} [opts]
 */
export function uuids(count, { upper = false, hyphens = true, braces = false } = {}) {
  const n = Math.max(1, Math.min(1000, Math.floor(Number(count) || 1)));
  return Array.from({ length: n }, () => {
    let u = uuidV4();
    if (!hyphens) u = u.replace(/-/g, '');
    if (upper) u = u.toUpperCase();
    return braces ? `{${u}}` : u;
  });
}
