/**
 * Tiny DOM helpers. Everything user-provided is inserted as text
 * (textContent / value), never as HTML.
 */

import { icon } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);

/**
 * Create an element. `attrs`: class, text, on<Event> handlers, boolean
 * attributes (true/false), `dataset`, everything else via setAttribute.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

let uid = 0;
/** Unique id for label/input pairs. */
export const nextId = (prefix = 'f') => `${prefix}-${++uid}`;

let toastTimer;
export function toast(message, { error = false } = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('toast-error', error);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), error ? 6000 : 2600);
}

/** Copy text to the clipboard (local only; the Clipboard API makes no network request). */
export async function copyText(text, what = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} to the clipboard.`);
    return true;
  } catch {
    // Fallback for browsers that block the async Clipboard API.
    const ta = h('textarea', { class: 'sr-only', 'aria-hidden': 'true' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    toast(ok ? `${what} to the clipboard.` : 'Could not copy. Select the text and copy it manually.', { error: !ok });
    return ok;
  }
}

/** A button that copies the current value of `getText()`. */
export function copyButton(getText, label = 'Copy', what = 'Copied', { primary = false, iconName = 'copy' } = {}) {
  // After a successful copy the button itself says "Copied" with a tick for a moment.
  const text = h('span', {}, label);
  const btn = h('button', { type: 'button', class: primary ? 'btn btn-primary' : 'btn' }, iconName ? icon(iconName) : null, text);
  let timer;
  btn.addEventListener('click', async () => {
    if (!(await copyText(getText(), what))) return;
    clearTimeout(timer);
    btn.classList.add('done');
    const svg = btn.querySelector('svg');
    if (svg) svg.replaceWith(icon('check'));
    else btn.prepend(icon('check'));
    text.textContent = 'Copied';
    timer = setTimeout(() => {
      btn.classList.remove('done');
      const tick = btn.querySelector('svg');
      if (iconName) tick?.replaceWith(icon(iconName));
      else tick?.remove();
      text.textContent = label;
    }, 1800);
  });
  return btn;
}

/** Save bytes as a download. The blob is typed as octet-stream so the browser never renders it in our origin. */
export function saveBytes(bytes, fileName, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = h('a', { href: url, download: fileName, class: 'sr-only' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function formatBytes(n) {
  if (n < 1024) return `${n} byte${n === 1 ? '' : 's'}`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** Password input with a Show/Hide toggle. Returns { wrap, input }. */
export function secretInput({ id, label, autocomplete = 'off', placeholder = '', describedBy } = {}) {
  const input = h('input', {
    id, type: 'password', autocomplete, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off',
    placeholder, 'aria-describedby': describedBy, class: 'input mono'
  });
  const toggle = h('button', {
    type: 'button', class: 'btn btn-small', 'aria-pressed': 'false', 'aria-label': `Show ${label.toLowerCase()}`,
    onclick: () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Hide' : 'Show';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} ${label.toLowerCase()}`);
    }
  }, 'Show');
  const wrap = h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'input-row' }, input, toggle));
  return { wrap, input, toggle };
}

/** Segmented control built from radio buttons (keyboard friendly by default). */
export function segmented({ name, legend, options, value, onChange }) {
  const fs = h('fieldset', { class: 'segmented' }, h('legend', { class: 'sr-only' }, legend));
  for (const o of options) {
    const id = nextId(name);
    const input = h('input', { type: 'radio', name, id, value: o.value, checked: o.value === value });
    input.addEventListener('change', () => input.checked && onChange(o.value));
    fs.append(input, h('label', { for: id }, o.label));
  }
  return fs;
}
