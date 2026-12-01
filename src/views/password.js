/** Password & passphrase generator. */
import { h, nextId, copyButton, segmented } from '../ui.js';
import {
  generatePassword, generatePassphrase, passwordEntropy, passphraseEntropy, entropyLabel,
  PASSWORD_LIMITS, PASSPHRASE_LIMITS, WORDLIST
} from '../lib/password.js';
import { loadPrefs, savePrefs } from '../lib/prefs.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('password', 'Uses your browser’s cryptographic random number generator (crypto.getRandomValues). Nothing is stored or sent.');
  const g = { ...loadPrefs().generator };
  const persist = () => savePrefs({ ...loadPrefs(), generator: g });

  const outId = nextId('out');
  const out = h('input', { id: outId, class: 'input mono big-output', readonly: true, spellcheck: 'false', autocomplete: 'off' });
  const entropy = h('p', { class: 'entropy', 'aria-live': 'polite' });
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('span'));
  const pwOpts = h('div', { class: 'opts' });
  const ppOpts = h('div', { class: 'opts' });
  const error = h('p', { class: 'status', role: 'alert' });

  function showEntropy(bits, how) {
    const label = entropyLabel(bits);
    entropy.textContent = `${bits.toFixed(1)} bits of entropy · ${label}. ${how}`;
    meter.firstChild.className = `meter-${label.toLowerCase().replace(' ', '-')}`;
    // CSSOM style changes are allowed by the CSP (only inline style attributes are not).
    meter.firstChild.style.width = `${Math.max(4, Math.min(100, (bits / 128) * 100))}%`;
  }

  function regenerate() {
    error.textContent = '';
    try {
      if (g.mode === 'password') {
        out.value = generatePassword(g);
        showEntropy(passwordEntropy(g), `${g.length} characters from the chosen groups, at least one of each.`);
      } else {
        out.value = generatePassphrase(g);
        showEntropy(passphraseEntropy(g), `${g.words} words, each picked at random from ${WORDLIST.length.toLocaleString('en-US')}.`);
      }
    } catch (e) {
      out.value = '';
      entropy.textContent = '';
      error.textContent = e.message;
    }
  }

  const num = (label, key, min, max) => {
    const id = nextId(key);
    const input = h('input', { id, type: 'number', class: 'input input-num', min: String(min), max: String(max), value: String(g[key]), inputmode: 'numeric' });
    const range = h('input', { type: 'range', min: String(min), max: String(max), value: String(g[key]), 'aria-label': label, class: 'range' });
    const set = (v) => {
      const n = Math.max(min, Math.min(max, Math.floor(Number(v) || min)));
      g[key] = n;
      input.value = String(n);
      range.value = String(n);
      persist();
      regenerate();
    };
    input.addEventListener('change', () => set(input.value));
    range.addEventListener('input', () => set(range.value));
    return h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'input-row' }, range, input));
  };
  const check = (label, key) => {
    const id = nextId(key);
    const input = h('input', { id, type: 'checkbox', checked: g[key] });
    input.addEventListener('change', () => {
      g[key] = input.checked;
      persist();
      regenerate();
    });
    return h('div', { class: 'check' }, input, h('label', { for: id }, label));
  };

  pwOpts.append(
    num('Length', 'length', PASSWORD_LIMITS.minLength, PASSWORD_LIMITS.maxLength),
    h('fieldset', { class: 'checks' }, h('legend', {}, 'Include'),
      check('Lower case (a-z)', 'lower'), check('Upper case (A-Z)', 'upper'), check('Digits (0-9)', 'digits'),
      check('Symbols (! # $ % …)', 'symbols'), check('Avoid look-alikes (I l 1 O 0 o |)', 'avoidAmbiguous'))
  );
  const sepId = nextId('sep');
  const sep = h('select', { id: sepId, class: 'input' },
    [['-', 'Hyphen (-)'], [' ', 'Space'], ['.', 'Dot (.)'], ['_', 'Underscore (_)'], ['', 'None']]
      .map(([v, l]) => h('option', { value: v, selected: v === g.separator }, l)));
  sep.addEventListener('change', () => {
    g.separator = sep.value;
    persist();
    regenerate();
  });
  ppOpts.append(
    num('Words', 'words', PASSPHRASE_LIMITS.minWords, PASSPHRASE_LIMITS.maxWords),
    h('div', { class: 'field' }, h('label', { for: sepId }, 'Separator'), sep),
    h('fieldset', { class: 'checks' }, h('legend', {}, 'Options'), check('Capitalise words', 'capitalize'), check('Add a digit', 'addNumber'))
  );

  const sync = () => {
    pwOpts.hidden = g.mode !== 'password';
    ppOpts.hidden = g.mode !== 'passphrase';
  };
  const modeSwitch = segmented({
    name: 'genmode', legend: 'Generate', value: g.mode,
    options: [{ value: 'passphrase', label: 'Passphrase' }, { value: 'password', label: 'Password' }],
    onChange: (v) => {
      g.mode = v;
      sync();
      persist();
      regenerate();
    }
  });
  sync();

  card.append(
    modeSwitch,
    h('div', { class: 'field' }, h('label', { for: outId }, 'Result'), out),
    meter, entropy, error,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onclick: regenerate }, 'Generate another'),
      copyButton(() => out.value, 'Copy', 'Copied')),
    pwOpts, ppOpts,
    h('p', { class: 'hint' },
      'The entropy is exact for these settings: it assumes an attacker knows exactly how the password was made. 60+ bits is strong for most accounts; use 80+ for a password manager’s master password. Passphrase words come from the ',
      h('a', { href: 'https://www.eff.org/dice', rel: 'noopener', target: '_blank' }, 'EFF large wordlist'), ' (CC BY 3.0).')
  );
  root.append(nav, card);
  regenerate();
}
