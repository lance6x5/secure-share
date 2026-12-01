/**
 * Sealed links: AES-256-GCM encryption with Web Crypto only (no libraries).
 *
 * LINK FORMAT, version 1 (everything after "#" is the URL fragment, which
 * browsers never send to any server, not even GitHub Pages):
 *
 *   key mode:      <app url>#v1.k.<KEY>.<DATA>
 *   password mode: <app url>#v1.p.<DATA>
 *
 *   KEY   Base64URL of a random 256-bit AES key (43 characters).
 *   DATA  Base64URL of:
 *           key mode:      IV(12) | CIPHERTEXT+TAG
 *           password mode: IV(12) | SALT(16) | ITERATIONS(uint32, big-endian) | CIPHERTEXT+TAG
 *
 *   A fresh random 12-byte IV is used for every message. In password mode the
 *   key is PBKDF2-HMAC-SHA-256(password, SALT, ITERATIONS) with a fresh
 *   random 16-byte salt; ITERATIONS is at least 600,000 (OWASP 2023+).
 *
 *   Additional authenticated data (AAD): "sealed:v1:k", or "sealed:v1:p" |
 *   SALT | ITERATIONS, so the mode and KDF parameters can't be swapped
 *   without the GCM tag check failing.
 *
 *   PLAINTEXT = FLAG(1) | BODY, where FLAG 0x01 means BODY is raw-DEFLATE
 *   compressed and 0x00 means it is stored as is (used when compression
 *   doesn't help). BODY = META_LENGTH(uint32 BE) | META (UTF-8 JSON) | CONTENT.
 *   META = { k: "t" (text) | "f" (file), n?: file name, m?: MIME type,
 *            e?: advisory expiry (ms since epoch), c: created (ms) }.
 *
 * The "v1." prefix lets a later version change the format: links with an
 * unknown version are rejected with a clear message instead of misparsed.
 */
import {
  utf8, fromUtf8, concatBytes, toBase64Url, fromBase64, isBase64Url, u32be, readU32be
} from './bytes.js';
import { deflate, inflate } from './compress.js';

export const LINK_VERSION = 'v1';
export const IV_BYTES = 12;
export const KEY_BYTES = 32;
export const TAG_BYTES = 16;
export const KDF = Object.freeze({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, saltBytes: 16 });
/** Links asking for fewer iterations than this are refused (downgrade protection). */
export const MIN_ITERATIONS = 600_000;
/** And more than this are refused too, so a hostile link can't freeze the tab. */
export const MAX_ITERATIONS = 10_000_000;
/** Largest text or file that can be sealed (before compression). */
export const MAX_CONTENT_BYTES = 1024 * 1024;

const MODE_KEY = 'k';
const MODE_PASSWORD = 'p';

/** Error with a machine-readable `code` the UI turns into a friendly message. */
export class SealError extends Error {
  /**
   * @param {'format'|'version'|'weak-kdf'|'needs-password'|'decrypt'|'expired'|'too-large'|'empty'} code
   * @param {string} message
   * @param {object} [extra]
   */
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'SealError';
    this.code = code;
    Object.assign(this, extra);
  }
}

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Web Crypto is not available (the page must be served over HTTPS).');
  return s;
};

export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

function aadFor(mode, salt, iterations) {
  const label = utf8(`sealed:${LINK_VERSION}:${mode}`);
  return mode === MODE_PASSWORD ? concatBytes(label, salt, u32be(iterations)) : label;
}

/** Derive a non-extractable AES-256-GCM key from a password with PBKDF2-SHA-256. */
export async function deriveKey(password, salt, iterations = KDF.iterations) {
  const base = await subtle().importKey('raw', utf8(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: KDF.hash, salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

const importRawKey = (raw) => subtle().importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

/** Build PLAINTEXT (flag | body) from a message, compressing when it helps. */
export async function encodePlaintext({ meta, content }) {
  const metaBytes = utf8(JSON.stringify(meta));
  const body = concatBytes(u32be(metaBytes.length), metaBytes, content);
  const packed = await deflate(body);
  return packed.length < body.length ? concatBytes(Uint8Array.of(1), packed) : concatBytes(Uint8Array.of(0), body);
}

export async function decodePlaintext(plain) {
  if (plain.length < 5) throw new SealError('format', 'Damaged content');
  const flag = plain[0];
  if (flag !== 0 && flag !== 1) throw new SealError('format', 'Unknown content encoding');
  const limit = MAX_CONTENT_BYTES + 64 * 1024; // content plus generous room for metadata
  const body = flag === 1 ? await inflate(plain.subarray(1), limit) : plain.subarray(1);
  const metaLen = readU32be(body, 0);
  if (4 + metaLen > body.length || metaLen > 16 * 1024) throw new SealError('format', 'Damaged content');
  let meta;
  try {
    meta = JSON.parse(fromUtf8(body.subarray(4, 4 + metaLen)));
  } catch {
    throw new SealError('format', 'Damaged content');
  }
  if (!meta || (meta.k !== 't' && meta.k !== 'f')) throw new SealError('format', 'Damaged content');
  return { meta, content: body.slice(4 + metaLen) };
}

/**
 * Encrypt a text or a small file into a link fragment (without the "#").
 * @param {{ text?: string, file?: {name: string, type?: string, bytes: Uint8Array},
 *           password?: string, expiresAt?: number|null, now?: number, iterations?: number }} input
 * @returns {Promise<{fragment: string, mode: 'key'|'password'}>}
 */
export async function seal({ text, file, password, expiresAt = null, now = Date.now(), iterations = KDF.iterations }) {
  const isFile = Boolean(file);
  const content = isFile ? file.bytes : utf8(text ?? '');
  if (!content.length) throw new SealError('empty', 'Nothing to seal');
  if (content.length > MAX_CONTENT_BYTES) throw new SealError('too-large', 'Content is larger than 1 MB');
  if (password !== undefined && password !== null && !password.length) throw new SealError('needs-password', 'Enter a password');
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new RangeError('Iterations out of range');

  const meta = { k: isFile ? 'f' : 't', c: now };
  if (isFile) {
    meta.n = String(file.name || 'file').slice(0, 200);
    if (file.type) meta.m = String(file.type).slice(0, 100);
  }
  if (expiresAt) meta.e = expiresAt;
  const plain = await encodePlaintext({ meta, content });

  const iv = randomBytes(IV_BYTES);
  if (password) {
    const salt = randomBytes(KDF.saltBytes);
    const key = await deriveKey(password, salt, iterations);
    const aad = aadFor(MODE_PASSWORD, salt, iterations);
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plain));
    const data = concatBytes(iv, salt, u32be(iterations), ct);
    return { fragment: `${LINK_VERSION}.${MODE_PASSWORD}.${toBase64Url(data)}`, mode: 'password' };
  }
  const raw = randomBytes(KEY_BYTES);
  const key = await importRawKey(raw);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aadFor(MODE_KEY) }, key, plain));
  const data = concatBytes(iv, ct);
  return { fragment: `${LINK_VERSION}.${MODE_KEY}.${toBase64Url(raw)}.${toBase64Url(data)}`, mode: 'key' };
}

/** Full shareable URL: the app's own address plus the fragment. */
export function buildLink(appUrl, fragment) {
  return `${String(appUrl).split('#')[0]}#${fragment}`;
}

/**
 * Pull the Sealed fragment out of whatever the user pasted: a full URL, a
 * "#v1..." fragment or the bare "v1...." text. Whitespace and line breaks
 * (added by some chat and mail apps when they wrap long links) are removed.
 * Returns null when there's nothing that looks like a Sealed link.
 */
export function extractFragment(input) {
  const s = String(input ?? '').replace(/\s+/g, '');
  const hash = s.indexOf('#');
  const frag = hash >= 0 ? s.slice(hash + 1) : s;
  return /^v\d+\./.test(frag) ? frag : null;
}

/** Does this fragment look like a Sealed link (any version)? Used by the router. */
export const looksLikeSealedFragment = (frag) => /^v\d+\./.test(String(frag ?? ''));

/**
 * Parse and validate a link without decrypting it.
 * @returns {{ version: string, mode: 'key'|'password', key?: Uint8Array, iv: Uint8Array,
 *             salt?: Uint8Array, iterations?: number, ciphertext: Uint8Array, aad: Uint8Array }}
 */
export function parseLink(input) {
  const frag = extractFragment(input);
  if (!frag) throw new SealError('format', 'This is not a Sealed link.');
  const parts = frag.split('.');
  if (parts[0] !== LINK_VERSION) {
    throw new SealError('version', `This link uses format ${parts[0]}, which this version of Sealed doesn't understand.`, {
      version: parts[0]
    });
  }
  const mode = parts[1];
  const bad = () => new SealError('format', 'This link is damaged or incomplete. Make sure you copied all of it.');
  const decode = (s) => {
    if (!s || !isBase64Url(s)) throw bad();
    return fromBase64(s);
  };
  if (mode === MODE_KEY) {
    if (parts.length !== 4) throw bad();
    const key = decode(parts[2]);
    const data = decode(parts[3]);
    if (key.length !== KEY_BYTES || data.length < IV_BYTES + TAG_BYTES + 1) throw bad();
    return {
      version: LINK_VERSION, mode: 'key', key,
      iv: data.slice(0, IV_BYTES), ciphertext: data.slice(IV_BYTES), aad: aadFor(MODE_KEY)
    };
  }
  if (mode === MODE_PASSWORD) {
    if (parts.length !== 3) throw bad();
    const data = decode(parts[2]);
    const head = IV_BYTES + KDF.saltBytes + 4;
    if (data.length < head + TAG_BYTES + 1) throw bad();
    const iv = data.slice(0, IV_BYTES);
    const salt = data.slice(IV_BYTES, IV_BYTES + KDF.saltBytes);
    const iterations = readU32be(data, IV_BYTES + KDF.saltBytes);
    if (iterations < MIN_ITERATIONS) {
      throw new SealError('weak-kdf', 'This link uses weaker password protection than Sealed allows, so it was not opened.', { iterations });
    }
    if (iterations > MAX_ITERATIONS) throw bad();
    return {
      version: LINK_VERSION, mode: 'password', iv, salt, iterations,
      ciphertext: data.slice(head), aad: aadFor(MODE_PASSWORD, salt, iterations)
    };
  }
  throw bad();
}

/**
 * Decrypt a parsed link. Enforces the (advisory) expiry: an expired message
 * is decrypted only to read its metadata and is then discarded.
 * @param {ReturnType<typeof parseLink>} parsed
 * @param {{ password?: string, now?: number }} [opts]
 * @returns {Promise<{ kind: 'text'|'file', text?: string, bytes?: Uint8Array, name?: string,
 *                     type?: string, createdAt: number|null, expiresAt: number|null }>}
 */
export async function unseal(parsed, { password, now = Date.now() } = {}) {
  let key;
  if (parsed.mode === 'password') {
    if (!password) throw new SealError('needs-password', 'This link needs a password.');
    key = await deriveKey(password, parsed.salt, parsed.iterations);
  } else {
    key = await importRawKey(parsed.key);
  }
  let plain;
  try {
    plain = new Uint8Array(
      await subtle().decrypt({ name: 'AES-GCM', iv: parsed.iv, additionalData: parsed.aad }, key, parsed.ciphertext)
    );
  } catch {
    throw new SealError(
      'decrypt',
      parsed.mode === 'password'
        ? 'Wrong password, or the link was changed or cut off.'
        : 'This link was changed or cut off, so it could not be opened.'
    );
  }
  const { meta, content } = await decodePlaintext(plain);
  plain.fill(0);
  const expiresAt = Number.isFinite(meta.e) ? meta.e : null;
  const createdAt = Number.isFinite(meta.c) ? meta.c : null;
  if (expiresAt && now > expiresAt) {
    content.fill(0);
    throw new SealError('expired', 'This message was set to expire.', { expiresAt, createdAt });
  }
  if (meta.k === 'f') {
    return { kind: 'file', bytes: content, name: safeFileName(meta.n), type: typeof meta.m === 'string' ? meta.m : '', createdAt, expiresAt };
  }
  let text;
  try {
    text = fromUtf8(content);
  } catch {
    throw new SealError('format', 'Damaged content');
  }
  return { kind: 'text', text, createdAt, expiresAt };
}

/** Make a received file name safe to offer as a download name. */
export function safeFileName(name) {
  const n = String(name ?? '')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*‪-‮⁦-⁩]/g, '_')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 120);
  return n || 'sealed-file';
}

/** Link length buckets used for the warning under the link. */
export function linkLengthLevel(length) {
  if (length > 65_536) return 'huge'; // some browsers and most apps fail
  if (length > 8_000) return 'long'; // too long for SMS and many chat apps
  if (length > 2_000) return 'medium'; // some apps may cut it off
  return 'ok';
}
