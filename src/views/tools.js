/** Tools hub and the shared tool page frame (title, intro, sub-navigation). */
import { h } from '../ui.js';

export const TOOLS = Object.freeze([
  { slug: 'password', title: 'Password & passphrase generator', nav: 'Generator', desc: 'Random passwords or EFF-wordlist passphrases, with the exact entropy shown.' },
  { slug: 'strength', title: 'Password strength checker', nav: 'Strength', desc: 'Estimate how guessable a password is. Checked on this device, never sent.' },
  { slug: 'hash', title: 'Hash generator', nav: 'Hash', desc: 'SHA-1, SHA-256, SHA-384 and SHA-512 of text or a file, plus checksum compare.' },
  { slug: 'encode', title: 'Base64 & URL encode / decode', nav: 'Encode', desc: 'Base64, Base64URL, percent-encoding and hex, UTF-8 safe.' },
  { slug: 'uuid', title: 'UUID generator', nav: 'UUID', desc: 'Random version 4 UUIDs, one or a thousand at a time.' },
  { slug: 'totp', title: 'TOTP code viewer', nav: 'TOTP', desc: 'See the current one-time code for a secret, to test an authenticator setup.' }
]);

export function toolFrame(slug, intro) {
  const tool = TOOLS.find((t) => t.slug === slug);
  const nav = h('nav', { class: 'subnav', 'aria-label': 'Tools' },
    h('ul', {}, TOOLS.map((t) => h('li', {}, h('a', { href: `#/tools/${t.slug}`, 'aria-current': t.slug === slug ? 'page' : null }, t.nav)))));
  const card = h('section', { class: 'card', 'aria-labelledby': `${slug}-h` },
    h('h1', { id: `${slug}-h` }, tool.title),
    intro ? h('p', { class: 'lede' }, intro) : null);
  return { nav, card };
}

export function render(root) {
  root.append(
    h('section', { class: 'card', 'aria-labelledby': 'tools-h' },
      h('h1', { id: 'tools-h' }, 'Security tools'),
      h('p', { class: 'lede' }, 'Everyday helpers that run entirely in your browser. Nothing you type or drop here leaves this device, and nothing is saved.'),
      h('ul', { class: 'tool-grid' },
        TOOLS.map((t) => h('li', {}, h('a', { class: 'tool-card', href: `#/tools/${t.slug}` }, h('strong', {}, t.title), h('span', {}, t.desc))))))
  );
}
