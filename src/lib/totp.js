/**
 * HOTP (RFC 4226) and TOTP (RFC 6238) codes with Web Crypto HMAC, plus
 * Base32 (RFC 4648) and otpauth:// URI parsing. For testing an
 * authenticator setup only: the secret is never stored or sent anywhere.
 */
import { u32be, concatBytes } from './bytes.js';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Decode Base32, ignoring spaces, dashes, case and "=" padding. */
export function base32Decode(input) {
  const s = String(input ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (!s) throw new Error('The secret is empty');
  let bits = 0;
  let acc = 0;
  const out = [];
  for (const ch of s) {
    const v = B32.indexOf(ch);
    if (v < 0) throw new Error(`"${ch}" is not a Base32 character (A-Z and 2-7)`);
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

export function base32Encode(bytes) {
  let bits = 0;
  let acc = 0;
  let out = '';
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += B32[(acc >> bits) & 31];
    }
  }
  if (bits) out += B32[(acc << (5 - bits)) & 31];
  return out;
}

export const TOTP_ALGORITHMS = Object.freeze(['SHA-1', 'SHA-256', 'SHA-512']);

/** RFC 4226 HOTP value for an 8-byte counter. */
export async function hotp(secret, counter, { digits = 6, algorithm = 'SHA-1' } = {}) {
  if (!TOTP_ALGORITHMS.includes(algorithm)) throw new Error('Unsupported algorithm');
  if (![6, 7, 8].includes(digits)) throw new Error('Digits must be 6, 7 or 8');
  const key = await globalThis.crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const c = BigInt(counter);
  const msg = concatBytes(u32be(Number(c >> 32n)), u32be(Number(c & 0xffffffffn)));
  const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, msg));
  const off = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

/**
 * @param {Uint8Array} secret raw secret bytes
 * @param {{ time?: number (ms), period?: number (s), digits?: number, algorithm?: string }} [opts]
 */
export async function totp(secret, { time = Date.now(), period = 30, digits = 6, algorithm = 'SHA-1' } = {}) {
  if (!(period >= 1 && period <= 600)) throw new Error('Period must be 1-600 seconds');
  const t = Math.floor(time / 1000);
  const counter = Math.floor(t / period);
  const code = await hotp(secret, counter, { digits, algorithm });
  return { code, counter, secondsLeft: period - (t % period) };
}

/**
 * Parse an otpauth://totp/ URI (as encoded in authenticator QR codes) or a
 * bare Base32 secret.
 */
export function parseOtpInput(input) {
  const s = String(input ?? '').trim();
  if (!/^otpauth:\/\//i.test(s)) return { secret: base32Decode(s), algorithm: 'SHA-1', digits: 6, period: 30, label: '' };
  let url;
  try {
    url = new URL(s);
  } catch {
    throw new Error('That otpauth:// link is not valid');
  }
  if (url.host.toLowerCase() !== 'totp') throw new Error('Only time-based (TOTP) links are supported');
  const p = url.searchParams;
  const alg = (p.get('algorithm') || 'SHA1').toUpperCase().replace(/^SHA-?/, 'SHA-');
  if (!TOTP_ALGORITHMS.includes(alg)) throw new Error('Unsupported algorithm in link');
  const digits = Number(p.get('digits') || 6);
  const period = Number(p.get('period') || 30);
  return {
    secret: base32Decode(p.get('secret') || ''),
    algorithm: alg,
    digits,
    period,
    label: decodeURIComponent(url.pathname.replace(/^\/+/, '')),
    issuer: p.get('issuer') || ''
  };
}
