/** UUID v4 generator. */
import { h, nextId, copyButton } from '../ui.js';
import { uuids } from '../lib/uuid.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('uuid', 'Random version 4 UUIDs (122 random bits each) from crypto.randomUUID.');
  const countId = nextId('count');
  const outId = nextId('out');
  const count = h('input', { id: countId, type: 'number', class: 'input input-num', min: '1', max: '1000', value: '5', inputmode: 'numeric' });
  const opts = { upper: false, hyphens: true, braces: false };
  const out = h('textarea', { id: outId, class: 'input mono', rows: '8', readonly: true, spellcheck: 'false' });
  const gen = () => {
    out.value = uuids(Number(count.value), opts).join('\n');
  };
  const check = (label, key) => {
    const id = nextId(key);
    const input = h('input', { id, type: 'checkbox', checked: opts[key] });
    input.addEventListener('change', () => {
      opts[key] = input.checked;
      gen();
    });
    return h('div', { class: 'check' }, input, h('label', { for: id }, label));
  };
  count.addEventListener('change', gen);
  card.append(
    h('div', { class: 'field' }, h('label', { for: countId }, 'How many (1-1000)'), count),
    h('fieldset', { class: 'checks' }, h('legend', {}, 'Format'), check('Upper case', 'upper'), check('Hyphens', 'hyphens'), check('Braces { }', 'braces')),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: gen }, 'Generate'), copyButton(() => out.value, 'Copy all', 'UUIDs copied')),
    h('div', { class: 'field' }, h('label', { for: outId }, 'UUIDs'), out)
  );
  root.append(nav, card);
  gen();
}
