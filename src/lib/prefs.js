/**
 * Settings (the only thing Sealed stores): generator choices and default
 * link options, in localStorage. Secrets, messages, passwords and links are
 * NEVER stored. Export / Import as JSON so settings can move browsers.
 */
export const PREFS_KEY = 'sealed:prefs';
export const PREFS_SCHEMA = 1;

export const EXPIRY_CHOICES = Object.freeze({ none: 0, '1h': 3600e3, '1d': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 });

export const DEFAULT_PREFS = Object.freeze({
  generator: Object.freeze({
    mode: 'passphrase', length: 20, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false,
    words: 6, separator: '-', capitalize: false, addNumber: false
  }),
  seal: Object.freeze({ protection: 'key', expiry: 'none' })
});

const clampInt = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Keep only known fields with valid values; anything else falls back to the default. */
export function sanitizePrefs(input) {
  const g = input?.generator ?? {};
  const s = input?.seal ?? {};
  const D = DEFAULT_PREFS;
  return {
    generator: {
      mode: g.mode === 'password' || g.mode === 'passphrase' ? g.mode : D.generator.mode,
      length: clampInt(g.length, 4, 128, D.generator.length),
      lower: bool(g.lower, D.generator.lower),
      upper: bool(g.upper, D.generator.upper),
      digits: bool(g.digits, D.generator.digits),
      symbols: bool(g.symbols, D.generator.symbols),
      avoidAmbiguous: bool(g.avoidAmbiguous, D.generator.avoidAmbiguous),
      words: clampInt(g.words, 3, 20, D.generator.words),
      separator: typeof g.separator === 'string' && g.separator.length <= 3 ? g.separator : D.generator.separator,
      capitalize: bool(g.capitalize, D.generator.capitalize),
      addNumber: bool(g.addNumber, D.generator.addNumber)
    },
    seal: {
      protection: s.protection === 'password' || s.protection === 'key' ? s.protection : D.seal.protection,
      expiry: Object.hasOwn(EXPIRY_CHOICES, s.expiry) ? s.expiry : D.seal.expiry
    }
  };
}

const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function loadPrefs() {
  try {
    const raw = storage()?.getItem(PREFS_KEY);
    return sanitizePrefs(raw ? JSON.parse(raw) : {});
  } catch {
    return sanitizePrefs({});
  }
}

export function savePrefs(prefs) {
  try {
    storage()?.setItem(PREFS_KEY, JSON.stringify(sanitizePrefs(prefs)));
    return true;
  } catch {
    return false;
  }
}

export function clearPrefs() {
  try {
    storage()?.removeItem(PREFS_KEY);
  } catch {
    /* storage unavailable: nothing to clear */
  }
}

export function exportPrefs(prefs, appVersion, now = new Date()) {
  return JSON.stringify(
    { app: 'sealed', kind: 'settings', schema: PREFS_SCHEMA, appVersion, exportedAt: now.toISOString(), settings: sanitizePrefs(prefs) },
    null,
    2
  );
}

export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (data?.app !== 'sealed' || data?.kind !== 'settings') throw new Error('That file is not a Sealed settings export.');
  if (data.schema > PREFS_SCHEMA) throw new Error('That export was made by a newer version of Sealed.');
  return sanitizePrefs(data.settings);
}
