import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toBase64, toBase64Url, fromBase64, toHex, fromHex, utf8 } from '../src/lib/bytes.js';
import { transform } from '../src/lib/encode.js';
import { uuids, uuidV4, UUID_V4_RE } from '../src/lib/uuid.js';
import { buildIssueUrl, trimEnvironment } from '../src/feedback.js';
import { sanitizePrefs, exportPrefs, parseImport, DEFAULT_PREFS } from '../src/lib/prefs.js';
import { CSP, CSP_DIRECTIVES } from '../src/csp.js';
import { routePath } from '../src/lib/route.js';
import { isOutside } from '../src/lib/netmon.js';

const root = new URL('../', import.meta.url);

describe('Base64 / Base64URL (RFC 4648 section 10)', () => {
  const vectors = [['', ''], ['f', 'Zg=='], ['fo', 'Zm8='], ['foo', 'Zm9v'], ['foob', 'Zm9vYg=='], ['fooba', 'Zm9vYmE='], ['foobar', 'Zm9vYmFy']];
  it('matches the test vectors', () => {
    for (const [plain, b64] of vectors) {
      expect(toBase64(utf8(plain))).toBe(b64);
      expect(new TextDecoder().decode(fromBase64(b64))).toBe(plain);
      expect(toBase64Url(utf8(plain))).toBe(b64.replace(/=+$/, ''));
    }
  });
  it('round-trips random bytes of every length mod 3, URL-safe', () => {
    for (let n = 0; n < 70; n++) {
      const b = globalThis.crypto.getRandomValues(new Uint8Array(n));
      const s = toBase64Url(b);
      expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(toHex(fromBase64(s))).toBe(toHex(b));
      expect(toHex(fromBase64(toBase64(b)))).toBe(toHex(b));
    }
  });
  it('rejects invalid input', () => {
    expect(() => fromBase64('ab$d')).toThrow('Base64');
    expect(() => fromBase64('abcde')).toThrow('length');
    expect(() => fromHex('abc')).toThrow('hex');
  });
});

describe('encode tool', () => {
  it('round-trips UTF-8 text through every codec', () => {
    const s = 'Grüße, 世界 & emoji 🔐 / ?=+';
    for (const codec of ['base64', 'base64url', 'url', 'hex']) {
      const e = transform(codec, 'encode', s);
      expect(e.ok).toBe(true);
      expect(transform(codec, 'decode', e.value)).toEqual({ ok: true, value: s });
    }
    expect(transform('base64', 'encode', 'hi').value).toBe('aGk=');
    expect(transform('url', 'decode', 'a+b%20c').value).toBe('a b c');
  });
  it('reports invalid input instead of throwing', () => {
    expect(transform('base64', 'decode', '***').ok).toBe(false);
    expect(transform('url', 'decode', '%E0%A4%A').ok).toBe(false);
    expect(transform('hex', 'decode', 'ff').ok).toBe(false); // not valid UTF-8
  });
});

describe('UUIDs', () => {
  it('are RFC 4122 version 4 and unique', () => {
    const list = uuids(500);
    expect(new Set(list).size).toBe(500);
    for (const u of list) expect(u).toMatch(UUID_V4_RE);
    expect(uuidV4()).toMatch(UUID_V4_RE);
  });
  it('formats', () => {
    expect(uuids(1, { upper: true, hyphens: false })[0]).toMatch(/^[0-9A-F]{32}$/);
    expect(uuids(1, { braces: true })[0]).toMatch(/^\{.{36}\}$/);
    expect(uuids(5000)).toHaveLength(1000);
  });
});

describe('feedback URLs', () => {
  it('pre-fill the template, version, view and browser only', () => {
    const url = new URL(buildIssueUrl('bug', { version: '1.0.0', userAgent: 'Mozilla/5.0 Test', view: 'tools/hash' }));
    expect(url.origin + url.pathname).toBe('https://github.com/lance6x5/secure-share/issues/new');
    expect(url.searchParams.get('template')).toBe('bug_report.yml');
    expect(url.searchParams.get('title')).toBe('[Bug]: ');
    expect(url.searchParams.get('version')).toBe('1.0.0');
    expect(url.searchParams.get('view')).toBe('tools/hash');
    expect(url.searchParams.get('environment')).toBe('Mozilla/5.0 Test');
    expect(url.search.includes('+')).toBe(false);
    const f = new URL(buildIssueUrl('feature', { version: '1.0.0', userAgent: 'UA' }));
    expect(f.searchParams.get('template')).toBe('feature_request.yml');
    expect(f.searchParams.get('environment')).toBeNull();
  });
  it('never passes anything that looks like a link fragment as the view', () => {
    const url = new URL(buildIssueUrl('bug', { view: 'v1.k.SECRETKEY.DATA' }));
    expect(url.searchParams.get('view')).toBeNull();
    expect(url.href.includes('SECRET')).toBe(false);
  });
  it('trims long user agents', () => {
    expect(trimEnvironment('x'.repeat(500))).toHaveLength(160);
    expect(() => buildIssueUrl('nope')).toThrow('Unknown');
  });
});

describe('settings export / import', () => {
  it('sanitises unknown or invalid values to defaults', () => {
    expect(sanitizePrefs({})).toEqual(DEFAULT_PREFS);
    const p = sanitizePrefs({ generator: { length: 9999, mode: 'evil', separator: 'toolong' }, seal: { expiry: '7d', protection: 'password' }, extra: 1 });
    expect(p.generator.length).toBe(20);
    expect(p.generator.mode).toBe('passphrase');
    expect(p.generator.separator).toBe('-');
    expect(p.seal).toEqual({ protection: 'password', expiry: '7d' });
    expect(p.extra).toBeUndefined();
  });
  it('round-trips and rejects foreign files', () => {
    const prefs = sanitizePrefs({ generator: { mode: 'password', length: 32 } });
    expect(parseImport(exportPrefs(prefs, '1.0.0'))).toEqual(prefs);
    expect(() => parseImport('{"app":"other"}')).toThrow('not a Sealed');
    expect(() => parseImport('nope')).toThrow('JSON');
    expect(() => parseImport(JSON.stringify({ app: 'sealed', kind: 'settings', schema: 99 }))).toThrow('newer');
  });
});

describe('privacy guarantees in the source', () => {
  it("CSP allows connections to 'self' only and no inline or remote scripts", () => {
    expect(CSP_DIRECTIVES).toContain("connect-src 'self'");
    expect(CSP_DIRECTIVES).toContain("script-src 'self'");
    expect(CSP).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/);
    expect(CSP).toContain("object-src 'none'");
    expect(CSP).toContain("form-action 'none'");
  });

  const files = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.js')) files.push(p);
    }
  };
  walk(fileURLToPath(new URL('src', root)));

  it('no source file makes network requests or uses third-party crypto', () => {
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      // Ignore comments (e.g. csp.js explains what connect-src blocks).
      const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /new\s+WebSocket/, /EventSource/, /\bimport\s*\(\s*['"]https?:/]) {
        if (bad.test(src)) throw new Error(`${f} matches ${bad}`);
      }
      // Bare imports would be npm packages; Sealed's runtime code has none.
      for (const m of src.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) {
        if (!m[1].startsWith('.')) throw new Error(`${f} imports package ${m[1]}`);
      }
    }
  });

  it('index.html has the CSP marker, no-referrer, feedback note and studio credit', () => {
    const html = readFileSync(new URL('index.html', root), 'utf8');
    expect(html).toContain('<meta charset="UTF-8" />');
    expect(html).toContain('<meta name="referrer" content="no-referrer" />');
    expect(html).toContain("Opens GitHub — a free GitHub account is required. Don't include personal data.");
    expect(html).toContain('A Silverlight DevTech project');
    expect(html).toContain('© 2026 Silverlight DevTech');
    expect(html).toContain('https://github.com/lance6x5/secure-share/blob/main/LICENSE.md');
    expect(html).toContain('href="https://lance6x5.github.io/">More apps');
    expect(html).toContain('silverlight-mark.svg');
    expect(html).toContain('v%APP_VERSION%');
    expect(html).not.toMatch(/<script(?![^>]*type="module" src="\/src\/main\.js")/);
  });

  it('routes and origin checks', () => {
    expect(routePath('')).toBe('/');
    expect(routePath('/tools/hash/')).toBe('/tools/hash');
    expect(isOutside('https://example.com/x', 'https://lance6x5.github.io')).toBe(true);
    expect(isOutside('https://lance6x5.github.io/secure-share/a.js', 'https://lance6x5.github.io')).toBe(false);
    expect(isOutside('blob:https://lance6x5.github.io/abc', 'https://lance6x5.github.io')).toBe(false);
  });
});
