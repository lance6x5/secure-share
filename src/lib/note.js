/**
 * "Copy with a note": a short, plain message to paste into a chat or email
 * along with the link, so the recipient knows what it is and how it opens.
 * The password is never part of the note (it must travel another way); the
 * note only says that one is coming.
 */

const defaultFormat = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * @param {{ link: string, withPassword?: boolean, expiresAt?: number | null, formatDate?: (ms: number) => string }} o
 * @returns {string}
 */
export function shareNote({ link, withPassword = false, expiresAt = null, formatDate = defaultFormat }) {
  const lines = [
    'I’ve sent you a private message with Sealed. Open this link in your browser: it decrypts on your device and nothing is uploaded.',
    '',
    String(link),
    ''
  ];
  if (withPassword) lines.push('It’s protected with a password, which I’ll send you a different way.');
  if (expiresAt) lines.push(`Please open it before ${formatDate(expiresAt)}.`);
  lines.push(withPassword
    ? 'Anyone with the link and the password can open it, so please don’t forward either.'
    : 'Anyone with this link can open it, so please don’t forward it.');
  return lines.join('\n');
}
