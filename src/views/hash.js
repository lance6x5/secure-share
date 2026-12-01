/** Hash generator: SHA-1/256/384/512 of text or a file. */
import { h, nextId, copyButton, formatBytes, segmented } from '../ui.js';
import { digestAll, matchChecksum, HASH_ALGORITHMS, MAX_HASH_FILE_BYTES } from '../lib/hash.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('hash', 'Calculate checksums with your browser’s built-in Web Crypto. Files are read on this device and never uploaded.');
  let kind = 'text';
  let results = null;
  let run = 0;

  const textId = nextId('text');
  const ta = h('textarea', { id: textId, class: 'input mono', rows: '4', spellcheck: 'false', autocomplete: 'off' });
  const textPane = h('div', { class: 'field' }, h('label', { for: textId }, 'Text (UTF-8)'), ta);
  const fileId = nextId('file');
  const fileInput = h('input', { id: fileId, type: 'file', class: 'input-file' });
  const fileInfo = h('p', { class: 'hint', 'aria-live': 'polite' }, `Up to ${formatBytes(MAX_HASH_FILE_BYTES)}.`);
  const filePane = h('div', { class: 'field', hidden: true }, h('label', { for: fileId }, 'File'), fileInput, fileInfo);

  const cmpId = nextId('cmp');
  const cmp = h('input', { id: cmpId, class: 'input mono', spellcheck: 'false', autocomplete: 'off', placeholder: 'Paste a checksum to compare (optional)' });
  const cmpResult = h('p', { class: 'hint', 'aria-live': 'polite' });

  const rows = Object.fromEntries(HASH_ALGORITHMS.map((a) => [a, h('code', { class: 'hash-value' }, '—')]));
  const table = h('table', { class: 'table hash-table' },
    h('caption', { class: 'sr-only' }, 'Hashes'),
    h('tbody', {}, HASH_ALGORITHMS.map((a) => h('tr', {},
      h('th', { scope: 'row' }, a, a === 'SHA-1' ? h('span', { class: 'tag', title: 'SHA-1 is broken for security uses; only use it to check old checksums.' }, 'legacy') : null),
      h('td', {}, rows[a]),
      h('td', {}, copyButton(() => results?.[a]?.hex ?? '', 'Copy', `${a} copied`))))));

  const compare = () => {
    if (!cmp.value.trim() || !results) {
      cmpResult.textContent = '';
      cmpResult.className = 'hint';
      return;
    }
    const m = matchChecksum(results, cmp.value);
    cmpResult.textContent = m ? `Match: this is the ${m} checksum.` : 'No match with any of the hashes above.';
    cmpResult.className = `hint ${m ? 'ok' : 'warn'}`;
  };
  cmp.addEventListener('input', compare);

  const show = (r) => {
    results = r;
    for (const a of HASH_ALGORITHMS) rows[a].textContent = r ? r[a].hex : '—';
    compare();
  };

  const hashText = async () => {
    const id = ++run;
    const r = await digestAll(ta.value);
    if (id === run && kind === 'text') show(r);
  };
  ta.addEventListener('input', hashText);

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    if (f.size > MAX_HASH_FILE_BYTES) {
      fileInfo.textContent = `${f.name} is ${formatBytes(f.size)}, larger than this tool can read at once.`;
      show(null);
      return;
    }
    const id = ++run;
    fileInfo.textContent = `Reading ${f.name}…`;
    try {
      const r = await digestAll(new Uint8Array(await f.arrayBuffer()));
      if (id !== run) return;
      fileInfo.textContent = `${f.name}, ${formatBytes(f.size)}.`;
      show(r);
    } catch {
      fileInfo.textContent = 'Could not read that file.';
    }
  });

  const kindSwitch = segmented({
    name: 'hashkind', legend: 'Hash', value: kind,
    options: [{ value: 'text', label: 'Text' }, { value: 'file', label: 'File' }],
    onChange: (v) => {
      kind = v;
      textPane.hidden = v !== 'text';
      filePane.hidden = v !== 'file';
      run++;
      show(null);
      if (v === 'text') hashText();
    }
  });

  card.append(kindSwitch, textPane, filePane, table,
    h('div', { class: 'field' }, h('label', { for: cmpId }, 'Compare with'), cmp, cmpResult));
  root.append(nav, card);
  hashText();
}
