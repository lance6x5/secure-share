/**
 * Production Content-Security-Policy, injected as a <meta> tag by
 * vite.config.js (the dev server needs inline scripts and websockets for
 * hot reload, so dev builds don't get it).
 *
 * connect-src 'self' means the page cannot send data to any other origin:
 * fetch, XHR, WebSocket, EventSource and sendBeacon to another site are all
 * blocked by the browser itself. Scripts and styles only come from Sealed.
 * (frame-ancestors can't be set from a <meta> tag; GitHub Pages sends no
 * CSP header, so that one is not available on this host.)
 */
export const CSP_DIRECTIVES = Object.freeze([
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
]);

export const CSP = CSP_DIRECTIVES.join('; ');
