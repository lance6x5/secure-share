// Post-build checks: fails the build if the privacy promises aren't met by dist/.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSP } from '../src/csp.js';

const dist = new URL('../dist/', import.meta.url);
const errors = [];
const fail = (m) => errors.push(m);

const html = readFileSync(new URL('index.html', dist), 'utf8');
const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
if (csp !== CSP) fail('index.html: missing or unexpected Content-Security-Policy');
if (!/connect-src 'self';/.test(csp ?? '')) fail("CSP must have connect-src 'self' only");
if (html.indexOf('Content-Security-Policy') > html.indexOf('<script')) fail('CSP meta must come before any script');
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (m[2].trim()) fail('index.html: inline <script> found (blocked by CSP)');
  const src = /src="([^"]+)"/.exec(m[1])?.[1] ?? '';
  if (!src.startsWith('/secure-share/')) fail(`index.html: script from another origin or path: ${src}`);
}
for (const m of html.matchAll(/<link\b[^>]*href="([^"]+)"/g)) {
  if (/^https?:/.test(m[1]) && !m[1].startsWith('https://lance6x5.github.io/secure-share/')) fail(`index.html: link to another origin: ${m[1]}`);
}
if (/\sstyle="/.test(html)) fail('index.html: inline style attribute (blocked by CSP)');
for (const needle of ['A Silverlight DevTech project', '© 2026 Silverlight DevTech', 'Noncommercial license', 'More apps', 'id="feedback"', "Don't include personal data", 'manifest.webmanifest', 'no-referrer']) {
  if (!html.includes(needle)) fail(`index.html: missing "${needle}"`);
}
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
if (!html.includes(`v${version}`)) fail('index.html: footer version missing');
for (const f of ['sw.js', 'manifest.webmanifest', 'registerSW.js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'silverlight-mark.svg']) {
  if (!existsSync(new URL(f, dist))) fail(`dist/${f} missing`);
}
const assets = new URL('assets/', dist);
for (const f of readdirSync(assets)) {
  if (!f.endsWith('.js')) continue;
  const js = readFileSync(join(fileURLToPath(assets), f), 'utf8');
  for (const bad of ['sendBeacon', 'XMLHttpRequest', 'new WebSocket', 'EventSource']) if (js.includes(bad)) fail(`${f}: uses ${bad}`);
}
if (errors.length) {
  console.error(`check-dist failed:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('check-dist: OK (CSP, no inline scripts, footer, feedback, PWA files)');
