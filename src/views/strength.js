/** Password strength checker (local estimate). */
import { h, nextId, secretInput } from '../ui.js';
import { estimateStrength } from '../lib/strength.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('strength', 'Type a password to see roughly how long it would take to guess. The check runs on this device; the password is never sent or saved.');
  const pw = secretInput({ id: nextId('pw'), label: 'Password to check', autocomplete: 'off' });
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('span'));
  const summary = h('p', { class: 'entropy', 'aria-live': 'polite' });
  const details = h('div', { class: 'strength-details' });

  const update = () => {
    const r = estimateStrength(pw.input.value);
    details.replaceChildren();
    if (!pw.input.value) {
      summary.textContent = '';
      meter.firstChild.className = '';
      meter.firstChild.style.width = '0';
      return;
    }
    summary.textContent = `${r.label}: about ${Math.round(r.bits)} bits.`;
    meter.firstChild.className = `meter-score-${r.score}`;
    meter.firstChild.style.width = `${(r.score + 1) * 20}%`;
    details.append(
      h('table', { class: 'table' },
        h('caption', {}, 'Time to guess (on average)'),
        h('tbody', {}, r.crackTimes.map((c) => h('tr', {}, h('th', { scope: 'row' }, c.label), h('td', {}, c.time))))),
      r.warnings.length ? h('div', {}, h('h2', {}, 'Weak spots'), h('ul', {}, r.warnings.map((w) => h('li', {}, `${w}.`)))) : null,
      h('h2', {}, 'Tips'),
      h('ul', {}, r.suggestions.map((s) => h('li', {}, s)))
    );
  };
  pw.input.addEventListener('input', update);

  card.append(pw.wrap, meter, summary, details,
    h('p', { class: 'hint' }, 'This is an estimate. It looks for common passwords, dictionary words, keyboard patterns, sequences, repeats and years, but it can’t know every leaked password. For new passwords, use the generator.'));
  root.append(nav, card);
  pw.input.focus();
}
