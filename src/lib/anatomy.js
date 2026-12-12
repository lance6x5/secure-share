/**
 * Link anatomy: split a Sealed link into the parts the app explains on the
 * envelope, so people can see exactly what is shared with whom:
 *
 *   address   the web address before "#". It is the only part a browser
 *             sends to a server (it just loads Sealed).
 *   hash      the "#" boundary: everything after it stays in the browser.
 *   version   "v1.k." or "v1.p.": format version and mode, not secret.
 *   key       key mode only: the AES key. Anyone holding it can read the message.
 *   contents  the encrypted message (IV, salt and iterations in password mode, ciphertext, tag).
 *
 * Pure string work: nothing is decoded or decrypted here.
 */

/**
 * @param {string} link a full Sealed link (address#v1.k.KEY.DATA or address#v1.p.DATA)
 * @returns {{ mode: 'key'|'password'|null, segments: { kind: string, text: string }[] }}
 */
export function linkAnatomy(link) {
  const s = String(link ?? '');
  const at = s.indexOf('#');
  if (at < 0) return { mode: null, segments: [{ kind: 'address', text: s }] };
  const address = s.slice(0, at);
  const parts = s.slice(at + 1).split('.');
  const segments = [];
  if (address) segments.push({ kind: 'address', text: address });
  segments.push({ kind: 'hash', text: '#' });
  if (parts[0] === 'v1' && parts[1] === 'k' && parts.length === 4) {
    segments.push({ kind: 'version', text: 'v1.k.' }, { kind: 'key', text: parts[2] }, { kind: 'version', text: '.' }, { kind: 'contents', text: parts[3] });
    return { mode: 'key', segments };
  }
  if (parts[0] === 'v1' && parts[1] === 'p' && parts.length === 3) {
    segments.push({ kind: 'version', text: 'v1.p.' }, { kind: 'contents', text: parts[2] });
    return { mode: 'password', segments };
  }
  segments.push({ kind: 'contents', text: parts.join('.') });
  return { mode: null, segments };
}

/**
 * Shorten a long run of characters for display: "AbCdEfGh…wXyZ".
 * Returns the text unchanged when it is already short.
 */
export function shortenMiddle(text, head = 10, tail = 6) {
  const t = String(text ?? '');
  return t.length <= head + tail + 1 ? t : `${t.slice(0, head)}…${t.slice(-tail)}`;
}
