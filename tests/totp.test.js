import { describe, it, expect } from 'vitest';
import { hotp, totp, base32Decode, base32Encode, parseOtpInput } from '../src/lib/totp.js';
import { utf8 } from '../src/lib/bytes.js';

describe('HOTP (RFC 4226 appendix D)', () => {
  it('matches the published values for counters 0-9', async () => {
    const secret = utf8('12345678901234567890');
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    for (let c = 0; c < 10; c++) expect(await hotp(secret, c)).toBe(expected[c]);
  });
});

describe('TOTP (RFC 6238 appendix B)', () => {
  const seeds = {
    'SHA-1': utf8('12345678901234567890'),
    'SHA-256': utf8('12345678901234567890123456789012'),
    'SHA-512': utf8('1234567890123456789012345678901234567890123456789012345678901234')
  };
  const table = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1111111111, '14050471', '67062674', '99943326'],
    [1234567890, '89005924', '91819424', '93441116'],
    [2000000000, '69279037', '90698825', '38618901'],
    [20000000000, '65353130', '77737706', '47863826']
  ];
  for (const [t, s1, s256, s512] of table) {
    it(`T = ${t}`, async () => {
      for (const [alg, want] of [['SHA-1', s1], ['SHA-256', s256], ['SHA-512', s512]]) {
        const r = await totp(seeds[alg], { time: t * 1000, digits: 8, algorithm: alg });
        expect(r.code).toBe(want);
      }
    });
  }

  it('reports the seconds left in the current period', async () => {
    const r = await totp(seeds['SHA-1'], { time: 59_000 });
    expect(r.secondsLeft).toBe(1);
    expect(r.code).toBe('287082'); // 6-digit form of the T=59 value
  });
});

describe('Base32 (RFC 4648 section 10)', () => {
  const vectors = [['', ''], ['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']];
  it('encodes and decodes the test vectors (padding optional)', () => {
    for (const [plain, b32] of vectors) {
      expect(base32Encode(utf8(plain))).toBe(b32);
      if (plain) expect(new TextDecoder().decode(base32Decode(b32))).toBe(plain);
    }
    expect(new TextDecoder().decode(base32Decode('mzxw 6ytb oi======'))).toBe('foobar');
  });
  it('rejects invalid characters and empty secrets', () => {
    expect(() => base32Decode('MZXW1')).toThrow('not a Base32 character');
    expect(() => base32Decode('   ')).toThrow('empty');
  });
});

describe('otpauth:// parsing', () => {
  it('reads secret, algorithm, digits, period, issuer and label', () => {
    const p = parseOtpInput('otpauth://totp/Example:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA256&digits=8&period=60');
    expect(p.algorithm).toBe('SHA-256');
    expect(p.digits).toBe(8);
    expect(p.period).toBe(60);
    expect(p.issuer).toBe('Example');
    expect(p.label).toBe('Example:alice@example.com');
    expect(base32Encode(p.secret)).toBe('JBSWY3DPEHPK3PXP');
  });
  it('defaults to SHA-1, 6 digits, 30 seconds for a bare secret', () => {
    expect(parseOtpInput('JBSWY3DPEHPK3PXP')).toMatchObject({ algorithm: 'SHA-1', digits: 6, period: 30 });
  });
  it('rejects HOTP links', () => {
    expect(() => parseOtpInput('otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP&counter=1')).toThrow('TOTP');
  });
});
