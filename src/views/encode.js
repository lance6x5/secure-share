/** Base64 / Base64URL / URL / hex encode and decode. */
import { h, nextId, copyButton } from '../ui.js';
import { CODECS, transform } from '../lib/encode.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('encode', 'Convert text to and from common encodings. Text is handled as UTF-8, so emoji and accents survive the round trip. Encoding is not encryption: anyone can decode it.');
  const fmtId = nextId('fmt');
  const inId = nextId('in');
  const outId = nextId('out');
  const fmt = h('select', { id: fmtId, class: 'input' }, Object.entries(CODECS).map(([k, c]) => h('option', { value: k }, c.label)));
  const input = h('textarea', { id: inId, class: 'input mono', rows: '5', spellcheck: 'false', autocomplete: 'off' });
  const output = h('textarea', { id: outId, class: 'input mono', rows: '5', readonly: true, spellcheck: 'false' });
  const status = h('p', { class: 'status', role: 'alert' });

  const go = (dir) => {
    const r = transform(fmt.value, dir, input.value);
    status.textContent = r.ok ? '' : r.error;
    output.value = r.ok ? r.value : '';
  };

  card.append(
    h('div', { class: 'field' }, h('label', { for: fmtId }, 'Format'), fmt),
    h('div', { class: 'field' }, h('label', { for: inId }, 'Input'), input),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => go('encode') }, 'Encode'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => go('decode') }, 'Decode'),
      h('button', { type: 'button', class: 'btn', onclick: () => { input.value = output.value; output.value = ''; input.focus(); } }, 'Use output as input')),
    status,
    h('div', { class: 'field' }, h('label', { for: outId }, 'Output'), output),
    h('div', { class: 'row' }, copyButton(() => output.value, 'Copy output', 'Output copied'))
  );
  root.append(nav, card);
}
