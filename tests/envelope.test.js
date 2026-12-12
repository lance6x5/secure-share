import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { linkAnatomy, shortenMiddle } from '../src/lib/anatomy.js';
import { shareNote } from '../src/lib/note.js';
import { seal, buildLink } from '../src/lib/seal.js';

const APP = 'https://lance6x5.github.io/secure-share/';

describe('link anatomy', () => {
  it('splits a key-mode link into address, boundary, version, key and contents', async () => {
    const { fragment } = await seal({ text: 'hello' });
    const link = buildLink(APP, fragment);
    const a = linkAnatomy(link);
    expect(a.mode).toBe('key');
    expect(a.segments.map((s) => s.kind)).toEqual(['address', 'hash', 'version', 'key', 'version', 'contents']);
    expect(a.segments[0].text).toBe(APP);
    expect(a.segments.find((s) => s.kind === 'key').text).toHaveLength(43);
    expect(a.segments.map((s) => s.text).join('')).toBe(link);
  });

  it('shows no key for a password link', async () => {
    const { fragment } = await seal({ text: 'hello', password: 'correct horse', iterations: 600_000 });
    const link = buildLink(APP, fragment);
    const a = linkAnatomy(link);
    expect(a.mode).toBe('password');
    expect(a.segments.some((s) => s.kind === 'key')).toBe(false);
    expect(a.segments.map((s) => s.text).join('')).toBe(link);
  });

  it('copes with text that is not a Sealed link', () => {
    expect(linkAnatomy('no hash here')).toEqual({ mode: null, segments: [{ kind: 'address', text: 'no hash here' }] });
    expect(linkAnatomy(`${APP}#v9.x.y`).mode).toBeNull();
  });

  it('shortens long parts in the middle only', () => {
    expect(shortenMiddle('abc')).toBe('abc');
    expect(shortenMiddle('a'.repeat(10) + 'MIDDLE' + 'z'.repeat(6), 10, 6)).toBe(`${'a'.repeat(10)}…${'z'.repeat(6)}`);
  });
});

describe('copy with a note', () => {
  const link = `${APP}#v1.p.DATA`;
  it('includes the link and how it opens', () => {
    const note = shareNote({ link });
    expect(note).toContain(link);
    expect(note).toContain('decrypts on your device');
    expect(note).not.toContain('password');
  });
  it('mentions a separate password and the expiry, never the password itself', () => {
    const note = shareNote({ link, withPassword: true, expiresAt: Date.UTC(2026, 11, 18, 12), formatDate: () => '18 Dec 2026, 12:00' });
    expect(note).toContain('password, which I’ll send you a different way');
    expect(note).toContain('before 18 Dec 2026, 12:00');
    expect(note).toContain('the link and the password');
  });
});

describe('bundled fonts', () => {
  const notices = readFileSync(new URL('../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8');
  const dir = new URL('../public/fonts/', import.meta.url);
  const fonts = readdirSync(dir).filter((f) => f.endsWith('.woff2'));
  it('are listed in THIRD-PARTY-NOTICES.md with their SHA-256', () => {
    expect(fonts.length).toBe(5);
    for (const f of fonts) {
      const sha = createHash('sha256').update(readFileSync(new URL(f, dir))).digest('hex');
      expect(notices).toContain(f);
      expect(notices).toContain(sha);
    }
  });
  it('are declared in the stylesheet with font-display: swap', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    for (const f of fonts) expect(css).toContain(`/fonts/${f}`);
    expect(css.match(/font-display: swap/g)).toHaveLength(fonts.length);
  });
});
