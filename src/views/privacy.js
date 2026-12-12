/** "How do I know?": how Sealed keeps secrets private, with a live network check. */
import { h, toast, saveBytes } from '../ui.js';
import { networkReport, onNetworkChange } from '../lib/netmon.js';
import { loadPrefs, savePrefs, clearPrefs, exportPrefs, parseImport } from '../lib/prefs.js';
import { KDF, MIN_ITERATIONS, IV_BYTES, KEY_BYTES } from '../lib/seal.js';
import { REPO_URL } from '../feedback.js';
import { APP_VERSION } from '../version.js';

const n = (x) => x.toLocaleString('en-US');

export function render(root) {
  const total = h('dd', {}, '0');
  const outside = h('dd', { class: 'stat-good' }, '0');
  const blockedEl = h('dd', {}, '0');
  const withHash = h('dd', {}, '0');
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' });
  const list = h('ul', { class: 'mono-list', hidden: true });
  const online = h('p', {});
  const sw = h('p', { class: 'hint' });

  const renderNet = () => {
    const r = networkReport();
    const frag = performance.getEntriesByType('resource').filter((e) => e.name.includes('#')).length;
    total.textContent = n(r.total);
    outside.textContent = n(r.outside.length);
    blockedEl.textContent = n(r.blocked.length);
    withHash.textContent = n(frag);
    const bad = r.outside.length || r.blocked.length || frag;
    outside.className = r.outside.length ? 'stat-bad' : 'stat-good';
    list.replaceChildren(...r.outside.map((u) => h('li', {}, u)), ...r.blocked.map((b) => h('li', {}, `Blocked by the security policy (${b.directive}): ${b.uri}`)));
    list.hidden = !r.outside.length && !r.blocked.length;
    verdict.textContent = bad
      ? 'Something on this page tried to reach another site. Please report it with the Feedback menu.'
      : 'Since you opened Sealed, this tab has made no requests to any other website.';
  };
  const timer = setInterval(renderNet, 2000);
  const off = onNetworkChange(renderNet);

  const syncOnline = () => {
    online.textContent = navigator.onLine
      ? 'You are online. Try turning off Wi-Fi now: sealing, opening and every tool keep working.'
      : 'You are offline, and Sealed still works.';
  };
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();
  if ('serviceWorker' in navigator) {
    sw.textContent = 'Installing offline support…';
    navigator.serviceWorker.ready.then(() => (sw.textContent = 'Offline support is installed: Sealed works without a connection.')).catch(() => {});
  } else {
    sw.textContent = 'This browser does not support offline mode.';
  }

  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content;

  // --- data controls ---
  const importFile = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  importFile.addEventListener('change', async () => {
    const f = importFile.files?.[0];
    importFile.value = '';
    if (!f) return;
    try {
      savePrefs(parseImport(await f.text()));
      toast('Settings imported.');
    } catch (err) {
      toast(err.message, { error: true });
    }
  });
  const dialog = h('dialog', { 'aria-labelledby': 'reset-h', 'aria-describedby': 'reset-d' },
    h('form', { method: 'dialog' },
      h('h2', { id: 'reset-h' }, 'Reset all data?'),
      h('p', { id: 'reset-d' }, 'This deletes your saved settings and Sealed’s offline copy from this browser. Links you made keep working: they were never stored here.'),
      h('div', { class: 'row' },
        h('button', { value: 'cancel', class: 'btn', autofocus: true }, 'Cancel'),
        h('button', { value: 'confirm', class: 'btn btn-danger' }, 'Delete Sealed data'))));
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'confirm') return;
    clearPrefs();
    try {
      if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
      for (const r of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) await r.unregister();
    } catch {
      /* nothing else to clean up */
    }
    toast('All Sealed data on this device was deleted. Offline support reinstalls on your next visit.');
  });

  root.append(
    h('section', { class: 'sheet prose', 'aria-labelledby': 'hdik-h' },
      h('h1', { id: 'hdik-h' }, 'How do I know my secrets stay private?'),
      h('p', { class: 'lede' }, 'Short answer: Sealed has no server to send anything to, the key travels in the part of the link browsers never send, and a security policy stops this page from talking to any other website. You can check all three yourself.')),

    h('section', { class: 'sheet prose', 'aria-labelledby': 'what-h' },
      h('h2', { id: 'what-h' }, 'What happens when you seal a message'),
      h('ol', {},
        h('li', {}, 'Your browser creates a random ', h('strong', {}, '256-bit key'), ' (or derives one from your password) using Web Crypto, the encryption built into the browser. Sealed uses no third-party crypto code.'),
        h('li', {}, 'The message is compressed and encrypted with ', h('strong', {}, 'AES-256-GCM'), `, with a fresh random ${IV_BYTES}-byte IV for every message. GCM also detects any change to the link: a single altered character and it won’t open.`),
        h('li', {}, 'The encrypted message, and in key mode the key, are written after the ', h('code', {}, '#'), ' in the link. That part, the ', h('em', {}, 'fragment'), ', stays in the browser: it is never included in requests to GitHub Pages or anyone else, and never appears in the Referer header.'),
        h('li', {}, 'When someone opens the link, the same thing happens in reverse on their device.'))),

    h('section', { class: 'sheet', 'aria-labelledby': 'live-h' },
      h('h2', { id: 'live-h' }, 'Live check for this tab'),
      h('dl', { class: 'stats' },
        h('div', {}, h('dt', {}, 'Requests made by this tab'), total),
        h('div', {}, h('dt', {}, 'Requests to other websites'), outside),
        h('div', {}, h('dt', {}, 'Blocked by the security policy'), blockedEl),
        h('div', {}, h('dt', {}, 'Requests carrying a # fragment'), withHash)),
      verdict, list, online, sw),

    h('section', { class: 'sheet prose', 'aria-labelledby': 'check-h' },
      h('h2', { id: 'check-h' }, 'Check it yourself'),
      h('ol', {},
        h('li', {}, h('strong', {}, 'Watch the network. '), 'Open your browser’s developer tools (F12, or ⌥⌘I on a Mac), choose the Network tab, then seal or open a message. You’ll see Sealed’s own files load from ', h('code', {}, 'lance6x5.github.io'), ' and nothing sent when you seal or open.'),
        h('li', {}, h('strong', {}, 'Go offline. '), 'Load Sealed once, switch on airplane mode, then seal and open a message. It still works, because nothing needs the network.'),
        h('li', {}, h('strong', {}, 'Read the code. '), 'The source is public on ', h('a', { href: REPO_URL }, 'GitHub'), ', and the site is built from it by a public GitHub Actions workflow. The encryption is in ', h('a', { href: `${REPO_URL}/blob/main/src/lib/seal.js` }, h('code', {}, 'src/lib/seal.js')), '.'))),

    h('section', { class: 'sheet prose', 'aria-labelledby': 'crypto-h' },
      h('h2', { id: 'crypto-h' }, 'The details'),
      h('ul', {},
        h('li', {}, `Key-in-link mode: a random ${KEY_BYTES * 8}-bit AES-GCM key, created with crypto.getRandomValues.`),
        h('li', {}, `Password mode: PBKDF2 with HMAC-SHA-256, ${n(KDF.iterations)} iterations and a random ${KDF.saltBytes}-byte salt per message. Links asking for fewer than ${n(MIN_ITERATIONS)} iterations are refused. (Argon2 would be stronger, but browsers don’t include it and Sealed doesn’t load outside crypto code.)`),
        h('li', {}, 'Link format ', h('code', {}, 'v1'), ': ', h('code', {}, '#v1.k.<key>.<data>'), ' or ', h('code', {}, '#v1.p.<data>'), '. The version prefix lets a future Sealed change the format without misreading old links.'),
        h('li', {}, 'The mode and password settings are authenticated along with the message, so they can’t be swapped or weakened without the link failing to open.'),
        h('li', {}, 'Decrypted messages are shown as plain text, never as web content, and files are offered as downloads.'),
        h('li', {}, 'Limits: the link length roughly reveals the message length, and anyone who gets the full link (plus the password, in password mode) can read it. Links can’t be revoked or made to self-destruct without a server.'))),

    h('section', { class: 'sheet prose', 'aria-labelledby': 'csp-h' },
      h('h2', { id: 'csp-h' }, 'The lock on the door: Content-Security-Policy'),
      h('p', {}, 'This page carries a Content-Security-Policy that your browser enforces. Its ', h('code', {}, "connect-src 'self'"), ' rule means the page cannot open a connection to any other website, so even a bug could not send your message anywhere. Scripts and styles may only come from Sealed itself: no CDNs, no analytics, no third-party code. This page’s policy:'),
      h('pre', { class: 'csp' }, csp ? csp.replace(/;\s*/g, ';\n') : 'Not present (this is a development build).')),

    h('section', { class: 'sheet prose', 'aria-labelledby': 'stored-h' },
      h('h2', { id: 'stored-h' }, 'What Sealed stores on your device'),
      h('p', {}, 'Only your settings (generator choices, default protection and expiry) in this browser’s local storage, and an offline copy of the app. Messages, links, passwords, secrets and hashes are never stored. There are no cookies and no accounts.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => saveBytes(new TextEncoder().encode(exportPrefs(loadPrefs(), APP_VERSION)), 'sealed-settings.json', 'application/json') }, 'Export settings (JSON)'),
        h('button', { type: 'button', class: 'btn', onclick: () => importFile.click() }, 'Import settings'),
        importFile,
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => dialog.showModal() }, 'Reset all data'))),
    dialog
  );
  renderNet();
  return () => {
    clearInterval(timer);
    off();
    window.removeEventListener('online', syncOnline);
    window.removeEventListener('offline', syncOnline);
  };
}
