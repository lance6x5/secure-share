/**
 * Password and passphrase generator using crypto.getRandomValues, with
 * exact entropy maths (what an attacker who knows the settings faces).
 */
import { EFF_LARGE_WORDLIST } from '../data/eff-large-wordlist.js';

export const CHARSETS = Object.freeze({
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!#$%&()*+,-./:;<=>?@[]^_{|}~'
});
/** Characters that are easy to confuse when reading a password aloud or off paper. */
export const AMBIGUOUS = 'Il1O0o|';

export const PASSWORD_LIMITS = Object.freeze({ minLength: 4, maxLength: 128 });
export const PASSPHRASE_LIMITS = Object.freeze({ minWords: 3, maxWords: 20 });

/**
 * Uniform random integer in [0, n) by rejection sampling, so there is no
 * modulo bias (n up to 2^32).
 */
export function randomInt(n, rng = globalThis.crypto) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('n out of range');
  if (n === 1) return 0;
  const limit = 2 ** 32 - (2 ** 32 % n); // largest multiple of n that fits
  const buf = new Uint32Array(1);
  for (;;) {
    rng.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** The character groups selected in `opts`, ambiguous characters removed if asked. */
export function selectedSets({ lower = true, upper = true, digits = true, symbols = false, avoidAmbiguous = false } = {}) {
  const pick = { lower, upper, digits, symbols };
  return Object.keys(CHARSETS)
    .filter((k) => pick[k])
    .map((k) => (avoidAmbiguous ? [...CHARSETS[k]].filter((c) => !AMBIGUOUS.includes(c)).join('') : CHARSETS[k]));
}

/**
 * Exact number of passwords the generator can produce: strings of `length`
 * over the union of the sets that contain at least one character from every
 * set (inclusion-exclusion over the sets that are missing).
 * @returns {bigint}
 */
export function passwordSpace(sets, length) {
  const k = sets.length;
  let total = 0n;
  for (let mask = 0; mask < 1 << k; mask++) {
    let size = 0;
    let bits = 0;
    for (let i = 0; i < k; i++) {
      if (mask & (1 << i)) bits++;
      else size += sets[i].length;
    }
    const term = BigInt(size) ** BigInt(length);
    total += bits % 2 ? -term : term;
  }
  return total;
}

/** log2 of a positive BigInt, accurate to ~1e-12 bits. */
export function log2Big(n) {
  if (n <= 0n) return -Infinity;
  const bitLen = n.toString(2).length;
  const shift = Math.max(0, bitLen - 53);
  return Math.log2(Number(n >> BigInt(shift))) + shift;
}

/** Entropy (bits) of the password generator with these settings. */
export function passwordEntropy(opts) {
  const sets = selectedSets(opts);
  if (!sets.length) return 0;
  return log2Big(passwordSpace(sets, opts.length));
}

/**
 * Generate a password containing at least one character from every chosen
 * group. Candidates that miss a group are thrown away and redrawn, which
 * keeps every valid password equally likely (so passwordEntropy is exact).
 */
export function generatePassword(opts = {}, rng = globalThis.crypto) {
  const length = Math.floor(opts.length ?? 20);
  if (length < PASSWORD_LIMITS.minLength || length > PASSWORD_LIMITS.maxLength) throw new RangeError('Length out of range');
  const sets = selectedSets(opts);
  if (!sets.length) throw new Error('Choose at least one kind of character');
  if (sets.length > length) throw new Error('Password is too short for the chosen character kinds');
  const pool = sets.join('');
  for (;;) {
    let out = '';
    for (let i = 0; i < length; i++) out += pool[randomInt(pool.length, rng)];
    if (sets.every((s) => [...out].some((c) => s.includes(c)))) return out;
  }
}

export const WORDLIST = EFF_LARGE_WORDLIST;
export const BITS_PER_WORD = Math.log2(EFF_LARGE_WORDLIST.length); // 12.925 for 7,776 words

/** Entropy (bits) of a passphrase: words, plus an optional random digit (0-9) appended to a random word. */
export function passphraseEntropy({ words = 6, addNumber = false } = {}) {
  return words * BITS_PER_WORD + (addNumber ? Math.log2(10) + Math.log2(words) : 0);
}

/**
 * Diceware-style passphrase from the EFF large wordlist.
 * @param {{ words?: number, separator?: string, capitalize?: boolean, addNumber?: boolean }} opts
 */
export function generatePassphrase({ words = 6, separator = '-', capitalize = false, addNumber = false } = {}, rng = globalThis.crypto) {
  const n = Math.floor(words);
  if (n < PASSPHRASE_LIMITS.minWords || n > PASSPHRASE_LIMITS.maxWords) throw new RangeError('Word count out of range');
  const list = Array.from({ length: n }, () => {
    const w = WORDLIST[randomInt(WORDLIST.length, rng)];
    return capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  });
  if (addNumber) {
    const i = randomInt(n, rng);
    list[i] += String(randomInt(10, rng));
  }
  return list.join(separator);
}

/** Human label for an entropy value. */
export function entropyLabel(bits) {
  if (bits < 40) return 'Weak';
  if (bits < 60) return 'Fair';
  if (bits < 80) return 'Strong';
  return 'Very strong';
}
