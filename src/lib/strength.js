/**
 * Local password strength estimate. Nothing is sent anywhere.
 *
 * Approach (a small, dependency-free cousin of zxcvbn): split the password
 * into the cheapest sequence of guessable pieces with dynamic programming.
 * Each piece is either a known pattern (common password, dictionary word,
 * keyboard run, sequence, repeat, year) with a small guess cost, or a
 * single brute-forced character costing log2(character pool). The minimum
 * total is the estimated entropy in bits; guesses ~ 2^(bits-1) on average.
 *
 * It is an estimate: it can't know about every leaked password or pattern,
 * so treat "Strong" as "no obvious weakness found", not a guarantee.
 */
import { COMMON_PASSWORDS } from '../data/common-passwords.js';
import { EFF_LARGE_WORDLIST } from '../data/eff-large-wordlist.js';

const MAX_CHECK_LENGTH = 256;
const COMMON_RANK = new Map(COMMON_PASSWORDS.map((p, i) => [p, i + 1]));
const WORDS = new Set(EFF_LARGE_WORDLIST.filter((w) => w.length >= 4 && !w.includes('-')));
const WORD_BITS = Math.log2(EFF_LARGE_WORDLIST.length);
const LEET = { 4: 'a', '@': 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', $: 's', 5: 's', 7: 't', '+': 't', '|': 'l', 8: 'b', 9: 'g' };
const KEYBOARD_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'qwertzuiop', 'azertyuiop'];

/** Size of the alphabet an attacker would brute force for this password. */
export function charPool(pw) {
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(pw) && /[\x20-\x7e]/.test(pw.replace(/[a-zA-Z0-9]/g, ''))) pool += 33;
  if (/[^\x00-\x7f]/.test(pw)) pool += 100;
  return Math.max(pool, 10);
}

const nCr = (n, r) => {
  let c = 1;
  for (let i = 1; i <= r; i++) c = (c * (n - r + i)) / i;
  return c;
};

/** Extra bits for upper-case letters in an otherwise dictionary piece. */
function caseBits(s) {
  const up = (s.match(/[A-Z]/g) || []).length;
  const low = (s.match(/[a-z]/g) || []).length;
  if (!up) return 0;
  if (!low || (up === 1 && /^[A-Z]/.test(s))) return 1; // ALLCAPS or Capitalized
  return Math.log2(Math.max(2, nCr(up + low, Math.min(up, low))));
}

function* matchesAt(pw, lower, leet, i) {
  const n = pw.length;
  // Common passwords and dictionary words (as typed and with l33t undone).
  for (let j = n; j >= i + 3; j--) {
    const plain = lower.slice(i, j);
    const unleet = leet.slice(i, j);
    for (const [cand, leeted] of [[plain, false], [unleet, unleet !== plain]]) {
      const extra = caseBits(pw.slice(i, j)) + (leeted ? 1 : 0);
      const rank = COMMON_RANK.get(cand);
      if (rank && (cand.length >= 4 || j - i === n)) {
        yield { start: i, end: j, bits: Math.log2(rank + 1) + extra, kind: 'common', token: pw.slice(i, j) };
      }
      if (cand.length >= 4 && WORDS.has(cand)) {
        yield { start: i, end: j, bits: WORD_BITS + extra, kind: 'word', token: pw.slice(i, j) };
      }
    }
  }
  // Repeats: "aaaa", "1111".
  let r = i + 1;
  while (r < n && lower[r] === lower[i]) r++;
  if (r - i >= 3) yield { start: i, end: r, bits: Math.log2(charPool(pw[i])) + Math.log2(r - i), kind: 'repeat', token: pw.slice(i, r) };
  // Sequences: "abcd", "4321".
  for (const step of [1, -1]) {
    let s = i + 1;
    while (s < n && lower.charCodeAt(s) - lower.charCodeAt(s - 1) === step && /[a-z0-9]/.test(lower[s]) && /[a-z0-9]/.test(lower[s - 1])) s++;
    if (s - i >= 3) yield { start: i, end: s, bits: Math.log2(/[0-9]/.test(lower[i]) ? 10 : 26) + Math.log2(s - i) + 1, kind: 'sequence', token: pw.slice(i, s) };
  }
  // Keyboard runs: "qwerty", "asdf", "poiu".
  for (const row of KEYBOARD_ROWS) {
    for (const run of [row, [...row].reverse().join('')]) {
      let k = 0;
      while (i + k < n && run.includes(lower.slice(i, i + k + 1))) k++;
      if (k >= 4) yield { start: i, end: i + k, bits: Math.log2(47) + Math.log2(k) + 1, kind: 'keyboard', token: pw.slice(i, i + k) };
    }
  }
  // Years 1900-2039.
  const y = lower.slice(i, i + 4);
  if (/^(19\d\d|20[0-3]\d)$/.test(y)) yield { start: i, end: i + 4, bits: Math.log2(140), kind: 'year', token: y };
}

const HINTS = {
  common: 'It contains one of the most common passwords',
  word: 'It contains a dictionary word',
  repeat: 'It repeats the same character',
  sequence: 'It contains a sequence like "abc" or "123"',
  keyboard: 'It contains a keyboard pattern like "qwerty"',
  year: 'It contains something that looks like a year'
};

/** Average guesses per second in each attack scenario shown to the user. */
export const SCENARIOS = Object.freeze([
  { id: 'online-throttled', label: 'Online attack, rate-limited (100 guesses/hour)', rate: 100 / 3600 },
  { id: 'online', label: 'Online attack, no rate limit (10 guesses/second)', rate: 10 },
  { id: 'offline-slow', label: 'Stolen database, slow hash (10,000 guesses/second)', rate: 1e4 },
  { id: 'offline-fast', label: 'Stolen database, fast hash (10 billion guesses/second)', rate: 1e10 }
]);

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds > 1e3 * 3.156e7 * 1e6) return 'longer than the age of the universe';
  if (seconds < 1) return 'instantly';
  const units = [
    ['century', 3.156e9], ['year', 3.156e7], ['month', 2.63e6], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]
  ];
  for (const [name, s] of units) {
    if (seconds >= s) {
      const v = Math.floor(seconds / s);
      const plural = name === 'century' ? 'centuries' : `${name}s`;
      if (name === 'century' && v >= 1000) return `${v >= 1e6 ? 'millions of' : 'thousands of'} years`;
      return `${v.toLocaleString('en-US')} ${v === 1 ? name : plural}`;
    }
  }
  return 'instantly';
}

/**
 * @param {string} password
 * @returns {{ bits: number, score: 0|1|2|3|4, label: string, crackTimes: {id: string, label: string, time: string}[],
 *             patterns: {kind: string, token: string}[], warnings: string[], suggestions: string[] }}
 */
export function estimateStrength(password) {
  const pw = String(password ?? '').slice(0, MAX_CHECK_LENGTH);
  const n = pw.length;
  if (!n) return { bits: 0, score: 0, label: 'Empty', crackTimes: [], patterns: [], warnings: [], suggestions: [] };
  const lower = pw.toLowerCase();
  const leet = [...lower].map((c) => LEET[c] ?? c).join('');
  const brute = Math.log2(charPool(pw));

  // dp[j] = cheapest bits to produce pw[0..j); back[j] = the piece that ends at j.
  const dp = new Array(n + 1).fill(Infinity);
  const back = new Array(n + 1).fill(null);
  dp[0] = 0;
  const ends = Array.from({ length: n + 1 }, () => []);
  for (let i = 0; i < n; i++) for (const m of matchesAt(pw, lower, leet, i)) ends[m.end].push(m);
  for (let j = 1; j <= n; j++) {
    dp[j] = dp[j - 1] + brute;
    back[j] = { start: j - 1, end: j, kind: 'brute' };
    for (const m of ends[j]) {
      const cost = dp[m.start] + m.bits;
      if (cost < dp[j]) {
        dp[j] = cost;
        back[j] = m;
      }
    }
  }
  const pieces = [];
  for (let j = n; j > 0; j = back[j].start) pieces.unshift(back[j]);
  const patterns = pieces.filter((p) => p.kind !== 'brute').map((p) => ({ kind: p.kind, token: p.token }));
  // A small cost for the attacker to also guess how many pieces were joined.
  const bits = Math.max(0, dp[n] + Math.log2(pieces.length) * (patterns.length ? 1 : 0));

  const score = bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const label = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score];
  const guesses = 2 ** Math.max(0, bits - 1);
  const crackTimes = SCENARIOS.map((s) => ({ id: s.id, label: s.label, time: formatDuration(guesses / s.rate) }));
  const warnings = [...new Set(patterns.map((p) => HINTS[p.kind]))];
  const suggestions = [];
  if (n < 12) suggestions.push('Use at least 12 characters; 16 or more is better.');
  if (score < 3) suggestions.push('A passphrase of 5 or 6 random words is long, strong and easy to type.');
  if (patterns.some((p) => p.kind === 'word' || p.kind === 'common') && score < 4)
    suggestions.push('Swapping letters for look-alike symbols (like "@" for "a") barely helps: attackers try those first.');
  suggestions.push('Use a different password for every account, ideally kept in a password manager.');
  return { bits, score, label, crackTimes, patterns, warnings, suggestions };
}
