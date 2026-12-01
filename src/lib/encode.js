/**
 * Encode / decode helpers for the Encode tool. Text is always treated as
 * UTF-8, so emoji and accented letters round-trip correctly.
 */
import { utf8, fromUtf8, toBase64, toBase64Url, fromBase64, toHex, fromHex } from './bytes.js';

export const CODECS = Object.freeze({
  base64: {
    label: 'Base64',
    encode: (s) => toBase64(utf8(s)),
    decode: (s) => fromUtf8(fromBase64(s))
  },
  base64url: {
    label: 'Base64URL',
    encode: (s) => toBase64Url(utf8(s)),
    decode: (s) => fromUtf8(fromBase64(s))
  },
  url: {
    label: 'URL (percent-encoding)',
    encode: (s) => encodeURIComponent(s),
    // "+" means space in form-encoded query strings.
    decode: (s) => decodeURIComponent(String(s).replace(/\+/g, '%20'))
  },
  hex: {
    label: 'Hex',
    encode: (s) => toHex(utf8(s)),
    decode: (s) => fromUtf8(fromHex(s))
  }
});

/**
 * @param {keyof CODECS} codec
 * @param {'encode'|'decode'} direction
 * @returns {{ ok: true, value: string } | { ok: false, error: string }}
 */
export function transform(codec, direction, input) {
  const c = CODECS[codec];
  if (!c) return { ok: false, error: 'Unknown format' };
  try {
    return { ok: true, value: c[direction](String(input ?? '')) };
  } catch (e) {
    const what = c.label.replace(/ \(.*/, '');
    return { ok: false, error: `That isn't valid ${what}${e instanceof TypeError ? ' text (not UTF-8)' : ''}.` };
  }
}
