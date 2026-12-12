/**
 * Entry point: Install button, network monitor, feedback links and the
 * hash router. Sealed links (#v1....) are recognised before routing, taken
 * out of the address bar and handed to the Open view in memory.
 */
import './styles.css';
import { initInstallButton } from './install.js';
import { startNetworkMonitor, networkReport, onNetworkChange } from './lib/netmon.js';
import { looksLikeSealedFragment } from './lib/seal.js';
import { routePath } from './lib/route.js';
import { buildIssueUrl } from './feedback.js';
import { APP_VERSION } from './version.js';
import { h } from './ui.js';
import * as create from './views/create.js';
import * as open from './views/open.js';
import * as tools from './views/tools.js';
import * as password from './views/password.js';
import * as strength from './views/strength.js';
import * as hash from './views/hash.js';
import * as encode from './views/encode.js';
import * as uuid from './views/uuid.js';
import * as totp from './views/totp.js';
import * as privacy from './views/privacy.js';

// Must run before anything renders: the browser can fire beforeinstallprompt right after load.
initInstallButton({ appName: 'Sealed', selector: '.header-actions' });

// Keep every resource entry so the "How do I know?" count covers the whole visit.
try {
  performance.setResourceTimingBufferSize(10_000);
} catch {
  /* older browsers: default buffer */
}
startNetworkMonitor();

const ROUTES = {
  '/': { view: create, title: 'Sealed: share secrets with encrypted links', nav: '/' },
  '/open': { view: open, title: 'Open a sealed link · Sealed', nav: '/open' },
  '/tools': { view: tools, title: 'Security tools · Sealed', nav: '/tools' },
  '/tools/password': { view: password, title: 'Password & passphrase generator · Sealed', nav: '/tools' },
  '/tools/strength': { view: strength, title: 'Password strength checker · Sealed', nav: '/tools' },
  '/tools/hash': { view: hash, title: 'Hash generator (SHA-256 and more) · Sealed', nav: '/tools' },
  '/tools/encode': { view: encode, title: 'Base64 & URL encode / decode · Sealed', nav: '/tools' },
  '/tools/uuid': { view: uuid, title: 'UUID generator · Sealed', nav: '/tools' },
  '/tools/totp': { view: totp, title: 'TOTP code viewer · Sealed', nav: '/tools' },
  '/how-do-i-know': { view: privacy, title: 'How do I know? · Sealed', nav: '/how-do-i-know' }
};

const notFound = {
  title: 'Not found · Sealed',
  view: {
    render(root) {
      root.append(h('section', { class: 'sheet' },
        h('h1', {}, 'Page not found'),
        h('p', {}, 'That address doesn’t match anything in Sealed. If someone sent you a sealed link, make sure you copied all of it.'),
        h('p', {}, h('a', { href: '#/' }, 'Seal a message'), ' · ', h('a', { href: '#/open' }, 'Open a link'))));
    }
  }
};

/** Sealed link waiting for the Open view (kept in memory only). */
let pendingLink = null;
const ctx = {
  takePendingLink() {
    const l = pendingLink;
    pendingLink = null;
    return l;
  }
};

let cleanup = null;
let firstRender = true;
const main = document.getElementById('main');

function route() {
  const raw = location.hash.slice(1);
  if (looksLikeSealedFragment(raw)) {
    pendingLink = raw;
    // Take the secret out of the address bar (and this history entry) right away.
    history.replaceState(null, '', `${location.pathname}${location.search}#/open`);
  }
  const path = routePath(location.hash.slice(1));
  const r = ROUTES[path] ?? notFound;

  if (typeof cleanup === 'function') cleanup();
  main.replaceChildren();
  main.classList.toggle('wide', path === '/');
  cleanup = r.view.render(main, ctx) ?? null;
  document.title = r.title;

  for (const a of document.querySelectorAll('.site-nav a')) {
    if (a.getAttribute('href') === `#${r.nav}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  updateFeedbackLinks(ROUTES[path] ? path.slice(1) || 'home' : 'not-found');
  if (!firstRender) {
    window.scrollTo(0, 0);
    const h1 = main.querySelector('h1');
    if (h1 && !main.contains(document.activeElement)) {
      h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
  }
  firstRender = false;
}

function updateFeedbackLinks(view) {
  // Only the app version, the view name and the browser go into the URL.
  const info = { version: APP_VERSION, userAgent: navigator.userAgent, view };
  document.getElementById('fb-bug')?.setAttribute('href', buildIssueUrl('bug', info));
  document.getElementById('fb-feature')?.setAttribute('href', buildIssueUrl('feature', info));
}

// Feedback menu: close on Escape or an outside click.
document.addEventListener('keydown', (e) => {
  const fb = document.getElementById('feedback');
  if (e.key === 'Escape' && fb?.open) {
    fb.open = false;
    fb.querySelector('summary').focus();
  }
});
document.addEventListener('click', (e) => {
  const fb = document.getElementById('feedback');
  if (fb?.open && !fb.contains(e.target)) fb.open = false;
});

// The skip link must not change the hash (that would trigger the router).
document.querySelector('.skip-link')?.addEventListener('click', (e) => {
  e.preventDefault();
  main.focus();
});

// Footer: live count of requests to other websites (expected: 0).
const netBadge = document.getElementById('net-badge');
const syncBadge = () => {
  if (!netBadge) return;
  const r = networkReport();
  const outside = r.outside.length + r.blocked.length;
  netBadge.textContent = `${outside} outside request${outside === 1 ? '' : 's'}`;
  netBadge.classList.toggle('bad', outside > 0);
};
onNetworkChange(syncBadge);
setInterval(syncBadge, 3000);
syncBadge();

const versionEl = document.getElementById('app-version');
if (versionEl && APP_VERSION !== 'dev') versionEl.textContent = `v${APP_VERSION}`;

window.addEventListener('hashchange', route);
route();
