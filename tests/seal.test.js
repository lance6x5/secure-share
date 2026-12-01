import { describe, it, expect } from 'vitest';
import {
  seal, unseal, parseLink, buildLink, extractFragment, looksLikeSealedFragment, deriveKey, safeFileName, linkLengthLevel,
  SealError, KDF, MIN_ITERATIONS, IV_BYTES, KEY_BYTES, MAX_CONTENT_BYTES, LINK_VERSION
} from '../src/lib/seal.js';
import { fromHex, toHex, utf8, fromBase64, toBase64Url } from '../src/lib/bytes.js';

const APP = 'https://lance6x5.github.io/secure-share/';
const subtle = globalThis.crypto.subtle;

/** Expect a promise to reject with a SealError of this code. */
async function expectCode(promise, code) {
  let err;
  try {
    await promise;
  } catch (e) {
    err = e;
  }
  expect(err instanceof SealError).toBe(true);
  expect(err.code).toBe(code);
  return err;
}

/** Flip one bit in the Base64URL data segment of a link fragment. */
function tamperData(fragment, byteIndex, segment = -1) {
  const parts = fragment.split('.');
  const idx = segment < 0 ? parts.length + segment : segment;
  const bytes = fromBase64(parts[idx]);
  bytes[byteIndex % bytes.length] ^= 0x01;
  parts[idx] = toBase64Url(bytes);
  return parts.join('.');
}

describe('AES-256-GCM known-answer tests (McGrew & Viega GCM spec / NIST)', () => {
  const gcm = async (keyHex, ivHex, ptHex, aadHex = '') => {
    const key = await subtle.importKey('raw', fromHex(keyHex), 'AES-GCM', false, ['encrypt']);
    const out = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: fromHex(ivHex), additionalData: fromHex(aadHex) }, key, fromHex(ptHex)));
    return { ct: toHex(out.slice(0, -16)), tag: toHex(out.slice(-16)) };
  };
  it('test case 13 (zero key, empty plaintext)', async () => {
    const r = await gcm('00'.repeat(32), '00'.repeat(12), '');
    expect(r.tag).toBe('530f8afbc74536b9a963b4f1c4cb738b');
  });
  it('test case 14 (zero key, one zero block)', async () => {
    const r = await gcm('00'.repeat(32), '00'.repeat(12), '00'.repeat(16));
    expect(r.ct).toBe('cea7403d4d606b6e074ec5d3baf39d18');
    expect(r.tag).toBe('d0d1c8a799996bf0265b98b5d48ab919');
  });
  it('test case 15 (256-bit key, 4 blocks)', async () => {
    const r = await gcm(
      'feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308',
      'cafebabefacedbaddecaf888',
      'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255'
    );
    expect(r.ct).toBe('522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662898015ad');
    expect(r.tag).toBe('b094dac5d93471bdec1a502270e3cc6c');
  });
});

describe('PBKDF2 parameters', () => {
  it('uses PBKDF2-HMAC-SHA-256 with at least 600,000 iterations and a 16-byte salt', () => {
    expect(KDF.name).toBe('PBKDF2');
    expect(KDF.hash).toBe('SHA-256');
    expect(KDF.iterations).toBeGreaterThanOrEqual(600_000);
    expect(MIN_ITERATIONS).toBeGreaterThanOrEqual(600_000);
    expect(KDF.saltBytes).toBe(16);
    expect(IV_BYTES).toBe(12);
    expect(KEY_BYTES).toBe(32);
  });

  it('a password link records a random 16-byte salt, a 12-byte IV and 600,000 iterations', async () => {
    const a = parseLink((await seal({ text: 'same', password: 'pw' })).fragment);
    const b = parseLink((await seal({ text: 'same', password: 'pw' })).fragment);
    expect(a.mode).toBe('password');
    expect(a.iterations).toBe(600_000);
    expect(a.salt).toHaveLength(16);
    expect(a.iv).toHaveLength(12);
    expect(toHex(a.salt)).not.toBe(toHex(b.salt));
    expect(toHex(a.iv)).not.toBe(toHex(b.iv));
    expect(toHex(a.ciphertext)).not.toBe(toHex(b.ciphertext));
  });

  it('deriveKey is PBKDF2-HMAC-SHA-256 (RFC 7914 section 11 vectors)', async () => {
    // The first 32 bytes of each published 64-byte output are the AES-256 key.
    const vectors = [
      ['passwd', 'salt', 1, '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc'],
      ['Password', 'NaCl', 80000, '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56']
    ];
    const iv = new Uint8Array(12);
    const block = new Uint8Array(16);
    for (const [pw, salt, iter, keyHex] of vectors) {
      const derived = await deriveKey(pw, utf8(salt), iter);
      const expected = await subtle.importKey('raw', fromHex(keyHex), 'AES-GCM', false, ['encrypt']);
      const a = toHex(await subtle.encrypt({ name: 'AES-GCM', iv }, derived, block));
      const b = toHex(await subtle.encrypt({ name: 'AES-GCM', iv }, expected, block));
      expect(a).toBe(b);
    }
  });

  it('refuses links that ask for fewer iterations (downgrade)', async () => {
    const { fragment } = await seal({ text: 'x', password: 'pw' });
    const parts = fragment.split('.');
    const data = fromBase64(parts[2]);
    new DataView(data.buffer).setUint32(IV_BYTES + 16, 1000, false);
    parts[2] = toBase64Url(data);
    const err = await expectCode(Promise.resolve().then(() => parseLink(parts.join('.'))), 'weak-kdf');
    expect(err.iterations).toBe(1000);
  });

  it('refuses absurd iteration counts that would freeze the tab', async () => {
    const { fragment } = await seal({ text: 'x', password: 'pw' });
    const parts = fragment.split('.');
    const data = fromBase64(parts[2]);
    new DataView(data.buffer).setUint32(IV_BYTES + 16, 0xffffffff, false);
    parts[2] = toBase64Url(data);
    await expectCode(Promise.resolve().then(() => parseLink(parts.join('.'))), 'format');
  });
});

describe('seal / unseal round trips', () => {
  it('key-in-link text, including emoji and line breaks', async () => {
    const text = 'Wi-Fi: “Café Guest”\npass: t0p-s3cret 🔐';
    const { fragment, mode } = await seal({ text });
    expect(mode).toBe('key');
    const msg = await unseal(parseLink(buildLink(APP, fragment)));
    expect(msg.kind).toBe('text');
    expect(msg.text).toBe(text);
  });

  it('password text', async () => {
    const { fragment } = await seal({ text: 'hunter2 is not a good password', password: 'correct horse battery staple' });
    const msg = await unseal(parseLink(fragment), { password: 'correct horse battery staple' });
    expect(msg.text).toBe('hunter2 is not a good password');
  });

  it('normalises the password (NFC) so the same visible password always works', async () => {
    const { fragment } = await seal({ text: 'x', password: 'café' });
    const msg = await unseal(parseLink(fragment), { password: 'café' });
    expect(msg.text).toBe('x');
  });

  it('files keep their bytes, name and type', async () => {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(5000));
    const { fragment } = await seal({ file: { name: 'id_ed25519', type: 'application/octet-stream', bytes } });
    const msg = await unseal(parseLink(fragment));
    expect(msg.kind).toBe('file');
    expect(msg.name).toBe('id_ed25519');
    expect(msg.type).toBe('application/octet-stream');
    expect(toHex(msg.bytes)).toBe(toHex(bytes));
  });

  it('round-trips a file at the 1 MB limit and rejects anything bigger', async () => {
    const bytes = new Uint8Array(MAX_CONTENT_BYTES);
    for (let i = 0; i < bytes.length; i += 65536) globalThis.crypto.getRandomValues(bytes.subarray(i, i + 65536));
    const { fragment } = await seal({ file: { name: 'big.bin', bytes } });
    const msg = await unseal(parseLink(fragment));
    expect(msg.bytes.length).toBe(MAX_CONTENT_BYTES);
    await expectCode(seal({ file: { name: 'too-big.bin', bytes: new Uint8Array(MAX_CONTENT_BYTES + 1) } }), 'too-large');
  });

  it('refuses empty messages and empty passwords', async () => {
    await expectCode(seal({ text: '' }), 'empty');
    await expectCode(seal({ text: 'x', password: '' }), 'needs-password');
  });

  it('compresses repetitive content so links are shorter', async () => {
    const text = 'the same line again\n'.repeat(200);
    const { fragment } = await seal({ text });
    expect(fragment.length).toBeLessThan(text.length / 4);
    expect((await unseal(parseLink(fragment))).text).toBe(text);
  });

  it('every link uses a fresh key and IV', async () => {
    const a = parseLink((await seal({ text: 'same' })).fragment);
    const b = parseLink((await seal({ text: 'same' })).fragment);
    expect(toHex(a.key)).not.toBe(toHex(b.key));
    expect(toHex(a.iv)).not.toBe(toHex(b.iv));
  });
});

describe('tamper detection', () => {
  it('any changed byte of the ciphertext, tag or IV is detected (key mode)', async () => {
    const { fragment } = await seal({ text: 'do not change me' });
    const len = fromBase64(fragment.split('.')[3]).length;
    for (const i of [0, 5, 11, 12, 20, len - 17, len - 1]) {
      await expectCode(unseal(parseLink(tamperData(fragment, i))), 'decrypt');
    }
  });

  it('a changed key is detected', async () => {
    const { fragment } = await seal({ text: 'x' });
    await expectCode(unseal(parseLink(tamperData(fragment, 7, 2))), 'decrypt');
  });

  it('wrong password and tampered salt are detected (password mode)', async () => {
    const { fragment } = await seal({ text: 'x', password: 'right' });
    await expectCode(unseal(parseLink(fragment), { password: 'wrong' }), 'decrypt');
    await expectCode(unseal(parseLink(tamperData(fragment, IV_BYTES + 3))), 'needs-password');
    await expectCode(unseal(parseLink(tamperData(fragment, IV_BYTES + 3)), { password: 'right' }), 'decrypt');
  });

  it('a raised iteration count is caught by the authenticated header', async () => {
    const { fragment } = await seal({ text: 'x', password: 'pw' });
    const parts = fragment.split('.');
    const data = fromBase64(parts[2]);
    new DataView(data.buffer).setUint32(IV_BYTES + 16, 600_001, false);
    parts[2] = toBase64Url(data);
    // Same password, different iterations: a different key, so GCM fails.
    await expectCode(unseal(parseLink(parts.join('.')), { password: 'pw' }), 'decrypt');
  });

  it('a truncated link is rejected', async () => {
    const { fragment } = await seal({ text: 'some secret text here' });
    for (const cut of [1, 2, 3, 4, 6]) {
      let code;
      try {
        await unseal(parseLink(fragment.slice(0, -cut)));
      } catch (e) {
        code = e.code;
      }
      expect(['decrypt', 'format']).toContain(code);
    }
    await expectCode(Promise.resolve().then(() => parseLink(fragment.slice(0, 50))), 'format');
  });

  it('a key-mode ciphertext moved into a password link fails (mode is authenticated)', async () => {
    const { fragment } = await seal({ text: 'x' });
    const parsed = parseLink(fragment);
    parsed.aad = utf8('sealed:v1:p');
    await expectCode(unseal(parsed), 'decrypt');
  });
});

describe('link format and fragment handling', () => {
  it('is versioned and Base64URL only', async () => {
    const k = (await seal({ text: 'hi' })).fragment;
    const p = (await seal({ text: 'hi', password: 'x' })).fragment;
    expect(LINK_VERSION).toBe('v1');
    expect(k).toMatch(/^v1\.k\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]+$/);
    expect(p).toMatch(/^v1\.p\.[A-Za-z0-9_-]+$/);
  });

  it('keeps the key and ciphertext only in the URL fragment', async () => {
    const { fragment } = await seal({ text: 'secret' });
    const link = buildLink(`${APP}#/old-route`, fragment);
    const url = new URL(link);
    expect(url.hash).toBe(`#${fragment}`);
    // What a browser would send in a request: no part of the fragment.
    const sent = `${url.origin}${url.pathname}${url.search}`;
    expect(sent).toBe(APP);
    for (const part of fragment.split('.').slice(2)) expect(sent.includes(part)).toBe(false);
  });

  it('extracts the fragment from pasted links, even when wrapped over lines', async () => {
    const { fragment } = await seal({ text: 'x' });
    const link = buildLink(APP, fragment);
    expect(extractFragment(link)).toBe(fragment);
    expect(extractFragment(`  ${link.slice(0, 60)}\n${link.slice(60)}  `)).toBe(fragment);
    expect(extractFragment(`#${fragment}`)).toBe(fragment);
    expect(extractFragment(fragment)).toBe(fragment);
    expect(extractFragment('https://example.com/#/tools')).toBeNull();
    expect(looksLikeSealedFragment(fragment)).toBe(true);
    expect(looksLikeSealedFragment('/open')).toBe(false);
  });

  it('rejects unknown versions with a clear code, so the format can change later', async () => {
    const err = await expectCode(Promise.resolve().then(() => parseLink('v2.k.abc.def')), 'version');
    expect(err.version).toBe('v2');
    await expectCode(Promise.resolve().then(() => parseLink('v1.x.abc')), 'format');
    await expectCode(Promise.resolve().then(() => parseLink('hello')), 'format');
    await expectCode(Promise.resolve().then(() => parseLink('v1.k.not*base64.abc')), 'format');
  });

  it('enforces the advisory expiry after decrypting', async () => {
    const now = Date.UTC(2026, 10, 27);
    const { fragment } = await seal({ text: 'x', expiresAt: now + 60_000, now });
    const ok = await unseal(parseLink(fragment), { now: now + 59_000 });
    expect(ok.expiresAt).toBe(now + 60_000);
    expect(ok.createdAt).toBe(now);
    const err = await expectCode(unseal(parseLink(fragment), { now: now + 61_000 }), 'expired');
    expect(err.expiresAt).toBe(now + 60_000);
  });

  it('cleans file names from links', () => {
    expect(safeFileName('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(safeFileName('report‮fdp.exe')).toBe('report_fdp.exe');
    expect(safeFileName('')).toBe('sealed-file');
    expect(safeFileName('  .hidden')).toBe('hidden');
  });

  it('grades link length', () => {
    expect(linkLengthLevel(500)).toBe('ok');
    expect(linkLengthLevel(3000)).toBe('medium');
    expect(linkLengthLevel(20_000)).toBe('long');
    expect(linkLengthLevel(100_000)).toBe('huge');
  });
});
