import { describe, it, expect } from 'vitest';
import {
  randomInt, passwordSpace, passwordEntropy, generatePassword, generatePassphrase, passphraseEntropy,
  selectedSets, log2Big, entropyLabel, CHARSETS, AMBIGUOUS, WORDLIST, BITS_PER_WORD
} from '../src/lib/password.js';
import { estimateStrength, formatDuration, charPool } from '../src/lib/strength.js';

/** A fake RNG that returns the given 32-bit values in order. */
const fakeRng = (values) => {
  let i = 0;
  return { getRandomValues: (buf) => { buf[0] = values[i++ % values.length]; return buf; } };
};

describe('randomInt (no modulo bias)', () => {
  it('stays in range', () => {
    for (const n of [1, 2, 7, 26, 94, 7776]) {
      for (let i = 0; i < 200; i++) {
        const v = randomInt(n);
        expect(v >= 0 && v < n).toBe(true);
      }
    }
  });
  it('rejects values in the biased tail and draws again', () => {
    // For n = 3, 2^32 % 3 = 1, so the limit is 2^32 - 1: 0xffffffff must be rejected.
    expect(randomInt(3, fakeRng([0xffffffff, 4]))).toBe(1);
    expect(randomInt(10, fakeRng([0xfffffffa, 0xffffffff, 12]))).toBe(2); // limit = 4294967290
  });
  it('is roughly uniform', () => {
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 60000; i++) counts[randomInt(6)]++;
    for (const c of counts) expect(Math.abs(c - 10000)).toBeLessThan(600);
  });
});

describe('password entropy maths', () => {
  it('matches brute-force enumeration for small cases', () => {
    const sets = ['ab', 'X', '12'];
    const pool = sets.join('');
    for (const len of [3, 4]) {
      let count = 0;
      const walk = (s) => {
        if (s.length === len) {
          if (sets.every((set) => [...s].some((c) => set.includes(c)))) count++;
          return;
        }
        for (const c of pool) walk(s + c);
      };
      walk('');
      expect(passwordSpace(sets, len)).toBe(BigInt(count));
    }
  });
  it('one character group is exactly length x log2(pool)', () => {
    const bits = passwordEntropy({ length: 10, lower: true, upper: false, digits: false, symbols: false });
    expect(Math.abs(bits - 10 * Math.log2(26))).toBeLessThan(1e-9);
  });
  it('is slightly below length x log2(pool) when every group is required', () => {
    const opts = { length: 20, lower: true, upper: true, digits: true, symbols: true };
    const pool = selectedSets(opts).join('').length;
    const bits = passwordEntropy(opts);
    expect(bits).toBeLessThan(20 * Math.log2(pool));
    expect(bits).toBeGreaterThan(20 * Math.log2(pool) - 1);
  });
  it('log2Big is accurate for huge values', () => {
    expect(Math.abs(log2Big(2n ** 200n) - 200)).toBeLessThan(1e-9);
    expect(Math.abs(log2Big(94n ** 40n) - 40 * Math.log2(94))).toBeLessThan(1e-6);
  });
  it('passphrase entropy is words x log2(7776)', () => {
    expect(WORDLIST).toHaveLength(7776);
    expect(Math.abs(BITS_PER_WORD - 12.925)).toBeLessThan(0.001);
    expect(Math.abs(passphraseEntropy({ words: 6 }) - 77.549)).toBeLessThan(0.01);
    expect(passphraseEntropy({ words: 6, addNumber: true })).toBeGreaterThan(passphraseEntropy({ words: 6 }));
  });
  it('labels', () => {
    expect(entropyLabel(30)).toBe('Weak');
    expect(entropyLabel(50)).toBe('Fair');
    expect(entropyLabel(70)).toBe('Strong');
    expect(entropyLabel(100)).toBe('Very strong');
  });
});

describe('generators', () => {
  it('passwords have the right length and include every chosen group', () => {
    for (let i = 0; i < 100; i++) {
      const pw = generatePassword({ length: 8, lower: true, upper: true, digits: true, symbols: true });
      expect(pw).toHaveLength(8);
      for (const set of Object.values(CHARSETS)) expect([...pw].some((c) => set.includes(c))).toBe(true);
    }
  });
  it('can avoid look-alike characters', () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword({ length: 64, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: true });
      for (const c of AMBIGUOUS) expect(pw.includes(c)).toBe(false);
    }
  });
  it('rejects impossible settings', () => {
    expect(() => generatePassword({ length: 10, lower: false, upper: false, digits: false, symbols: false })).toThrow('at least one');
    expect(() => generatePassword({ length: 2 })).toThrow('range');
  });
  it('passphrases use words from the EFF list', () => {
    const list = new Set(WORDLIST);
    const p = generatePassphrase({ words: 7, separator: ' ' });
    const words = p.split(' ');
    expect(words).toHaveLength(7);
    for (const w of words) expect(list.has(w)).toBe(true);
    const c = generatePassphrase({ words: 4, separator: '-', capitalize: true, addNumber: true });
    expect(c).toMatch(/^([A-Z][a-z-]*\d?)(-[A-Z][a-z-]*\d?){3}$/);
    expect((c.match(/\d/g) || []).length).toBe(1);
  });
});

describe('strength estimate', () => {
  it('flags common passwords and patterns as weak', () => {
    for (const pw of ['password', '123456', 'qwerty', 'P@ssw0rd', 'iloveyou1', 'aaaaaaaa', 'abcdefgh', 'qwertyuiop', 'dragon2024']) {
      expect(estimateStrength(pw).score).toBeLessThanOrEqual(1);
    }
    expect(estimateStrength('password').warnings[0]).toMatch('most common');
    expect(estimateStrength('poiuytre').patterns.map((p) => p.kind)).toContain('keyboard');
  });
  it('rates long random passwords and passphrases as strong', () => {
    expect(estimateStrength(generatePassword({ length: 20, lower: true, upper: true, digits: true, symbols: true })).score).toBe(4);
    expect(estimateStrength(generatePassphrase({ words: 6, separator: '-' })).score).toBeGreaterThanOrEqual(3);
  });
  it('counts dictionary words as ~13 bits, not per letter', () => {
    const r = estimateStrength('correcthorsebatterystaple'); // "horse" isn't in the EFF list
    expect(r.patterns.filter((p) => p.kind === 'word')).toHaveLength(3);
    expect(r.bits).toBeLessThan(70); // brute force alone would be ~118 bits
    expect(r.bits).toBeGreaterThan(40);
  });
  it('handles empty input and reports crack times', () => {
    expect(estimateStrength('').score).toBe(0);
    expect(estimateStrength('x7#Kp9!qZ2$w').crackTimes).toHaveLength(4);
    expect(charPool('aA1!')).toBe(95);
  });
  it('formats durations', () => {
    expect(formatDuration(0.5)).toBe('instantly');
    expect(formatDuration(90)).toBe('1 minute');
    expect(formatDuration(7200)).toBe('2 hours');
    expect(formatDuration(3.2e9 * 5)).toBe('5 centuries');
    expect(formatDuration(1e300)).toBe('longer than the age of the universe');
  });
});
