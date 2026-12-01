/**
 * Outside-request monitor behind the "How do I know?" page. It lists every
 * resource this tab has requested from another origin (expected: none) and
 * every request the Content-Security-Policy blocked.
 */
const blocked = [];
const listeners = new Set();

export function startNetworkMonitor() {
  document.addEventListener('securitypolicyviolation', (e) => {
    blocked.push({ directive: e.effectiveDirective || e.violatedDirective, uri: e.blockedURI || '(inline)' });
    for (const fn of listeners) fn();
  });
}

export const onNetworkChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Is this URL on another origin than ours (http/https only)? */
export function isOutside(url, origin) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && u.origin !== origin;
  } catch {
    return false;
  }
}

export function networkReport() {
  const entries = performance.getEntriesByType('resource');
  const outside = entries.map((e) => e.name).filter((u) => isOutside(u, location.origin));
  return { total: entries.length, outside, blocked: blocked.slice() };
}
