/**
 * Home view: write a letter (text or a small file), seal it on this device, and get the
 * envelope: the link, what each part of it is, and the options for sending it.
 */
import { h, nextId, copyButton, toast, formatBytes, secretInput, segmented } from '../ui.js';
import { icon } from '../icons.js';
import { waxSeal, postmark } from '../seal-art.js';
import { seal, buildLink, MAX_CONTENT_BYTES, KDF, linkLengthLevel } from '../lib/seal.js';
import { linkAnatomy, shortenMiddle } from '../lib/anatomy.js';
import { shareNote } from '../lib/note.js';
import { utf8 } from '../lib/bytes.js';
import { generatePassphrase } from '../lib/password.js';
import { estimateStrength } from '../lib/strength.js';
import { loadPrefs, savePrefs, EXPIRY_CHOICES } from '../lib/prefs.js';

const LENGTH_NOTES = {
  ok: 'Short enough for any chat or email app.',
  medium: 'Some apps may cut off links this long. Check that the whole link arrives.',
  long: 'Too long for text messages and many chat apps. Email or a file transfer is safer.',
  huge: 'Very long: some browsers and most apps can’t handle a link this size. Consider sending the file another way.'
};

const EXPIRY_LABELS = { none: 'No expiry', '1h': '1 hour', '1d': '1 day', '7d': '7 days', '30d': '30 days' };
const fmtDate = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const n = (x) => x.toLocaleString('en-US');

/** What a Sealed link can and can't do: always visible beside (or below) the letter. */
export function honestyCard() {
  const item = (iconName, title, text) => h('li', {}, icon(iconName), h('span', {}, h('strong', {}, title), text));
  return h('section', { class: 'notices', 'aria-labelledby': 'honest-h' },
    h('h2', { id: 'honest-h' }, 'What a Sealed link can and can’t do'),
    h('p', {}, 'No server is involved, which keeps your secret private and also sets these limits.'),
    h('ul', { class: 'notice-list' },
      item('envelope', 'It can’t self-destruct.', 'There is no server, so Sealed can’t delete a link after it is read or count how often it was opened. Anyone who has the whole link (and the password, if you set one) can read the message, today or years from now.'),
      item('undo', 'It can’t be revoked.', 'Once a link is sent you can’t take it back. If the secret matters, change it afterwards (for example, rotate a shared password once it has been used).'),
      item('clock', '“Expires after” is advisory.', 'Sealed refuses to open the link after that time, but the date is checked by this app, not enforced by the encryption: someone with the link and modified software could still read it.'),
      item('copy', 'Links get copied.', 'They end up in chat history, browser history and backups. For important secrets use a password and send it a different way (say it on a call, or use another app).')
    )
  );
}

/** The parts of the link, explained: what a server sees, what unlocks it, what is encrypted. */
function anatomyPanel(link) {
  const { mode, segments } = linkAnatomy(link);
  const line = h('p', { class: 'anatomy-link', 'aria-hidden': 'true' });
  for (const seg of segments) {
    const long = seg.kind === 'key' || seg.kind === 'contents';
    line.append(h('span', { class: `seg seg-${seg.kind}` }, long ? shortenMiddle(seg.text, 8, 6) : seg.text));
  }
  const key = segments.find((s) => s.kind === 'key');
  const contents = segments.find((s) => s.kind === 'contents');
  const item = (sw, title, text) => h('li', {}, h('span', { class: `swatch ${sw}` }), h('span', {}, h('strong', {}, title), ' ', text));
  return h('section', { class: 'anatomy', 'aria-labelledby': 'anatomy-h' },
    h('h3', { id: 'anatomy-h' }, 'What’s in this link'),
    line,
    h('ul', { class: 'anatomy-legend' },
      item('sw-address dotted', 'Address.', 'The only part sent to a server when the link is opened. It just loads Sealed.'),
      mode === 'key'
        ? item('sw-key', `Key (${n(key.text.length)} characters).`, 'Unlocks the message. It rides inside the link, so anyone with the whole link can read it.')
        : h('li', {}, icon('lock', 'icon-sm'), h('span', {}, h('strong', {}, 'No key in this link.'), ' The password you send separately is what unlocks it.')),
      item('sw-contents', `Sealed contents (${n(contents?.text.length ?? 0)} characters).`, 'Your message, encrypted with AES-256-GCM. Unreadable without the key, and any change to it makes the link fail to open.')),
    h('p', { class: 'anatomy-boundary' }, icon('shield'),
      h('span', {}, 'Everything after the ', h('code', {}, '#'), ' stays in the browser. Browsers never send it to any server, not even the one hosting Sealed.')));
}

export function render(root) {
  const prefs = loadPrefs();
  let kind = 'text';
  let protection = prefs.seal.protection;
  let file = null;

  const textId = nextId('secret');
  const fileId = nextId('file');
  const pwHelpId = nextId('pwhelp');
  const expiryId = nextId('expiry');
  const textErrId = nextId('err');
  const fileErrId = nextId('err');
  const pwErrId = nextId('err');

  const fieldError = (id) => h('p', { class: 'field-error', id, role: 'alert' });
  const showError = (input, errEl, message) => {
    errEl.replaceChildren(icon('alert', 'icon-sm'), h('span', {}, message));
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  };
  const clearError = (input, errEl) => {
    errEl.replaceChildren();
    input.removeAttribute('aria-invalid');
  };

  // --- What to seal ---
  const textErr = fieldError(textErrId);
  const textCountId = nextId('count');
  const textarea = h('textarea', {
    id: textId, class: 'input letter-text', rows: '6', spellcheck: 'false', autocomplete: 'off',
    placeholder: 'Wi-Fi password, a recovery code, a private note…', 'aria-describedby': `${textCountId} ${textErrId}`
  });
  const textCount = h('span', { id: textCountId }, '');
  const updateCount = () => {
    const bytes = utf8(textarea.value).length;
    textCount.textContent = `${formatBytes(bytes)} of 1 MB`;
    textCount.parentElement?.classList.toggle('warn', bytes > MAX_CONTENT_BYTES);
  };
  textarea.addEventListener('input', () => {
    updateCount();
    clearError(textarea, textErr);
  });
  const textPane = h('div', { class: 'field' },
    h('label', { for: textId }, 'Secret message'),
    textarea,
    h('p', { class: 'hint', 'aria-live': 'polite' }, textCount),
    textErr);
  updateCount();

  const fileErr = fieldError(fileErrId);
  const fileInfo = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Up to 1 MB. Images, PDFs, keys, anything. You can also drop a file onto this page.');
  const fileInput = h('input', { id: fileId, type: 'file', class: 'input-file', 'aria-describedby': fileErrId });
  const setFile = (f) => {
    file = f;
    clearError(fileInput, fileErr);
    if (!f) fileInfo.textContent = 'Up to 1 MB.';
    else if (f.size > MAX_CONTENT_BYTES) fileInfo.textContent = `${f.name} is ${formatBytes(f.size)}. Sealed links can hold up to 1 MB.`;
    else fileInfo.textContent = `${f.name}, ${formatBytes(f.size)}.`;
    fileInfo.classList.toggle('warn', Boolean(f && f.size > MAX_CONTENT_BYTES));
  };
  fileInput.addEventListener('change', () => setFile(fileInput.files?.[0] ?? null));
  const filePane = h('div', { class: 'field', hidden: true }, h('label', { for: fileId }, 'File to seal'), fileInput, fileInfo, fileErr);

  const setKind = (v) => {
    kind = v;
    textPane.hidden = v !== 'text';
    filePane.hidden = v !== 'file';
  };
  const kindSwitch = segmented({
    name: 'kind', legend: 'What to seal', value: kind,
    options: [{ value: 'text', label: 'Text' }, { value: 'file', label: 'File' }],
    onChange: setKind
  });
  kindSwitch.querySelectorAll('label').forEach((l, i) => l.prepend(icon(i === 0 ? 'text' : 'file', 'icon-sm')));

  // --- Protection ---
  const pwErr = fieldError(pwErrId);
  const pw = secretInput({ id: nextId('pw'), label: 'Password', autocomplete: 'new-password', describedBy: `${pwHelpId} ${pwErrId}` });
  const pwStrength = h('p', { class: 'hint', id: pwHelpId, 'aria-live': 'polite' }, 'Send the password a different way than the link.');
  pw.input.addEventListener('input', () => {
    clearError(pw.input, pwErr);
    if (!pw.input.value) {
      pwStrength.textContent = 'Send the password a different way than the link.';
      pwStrength.className = 'hint';
      return;
    }
    const st = estimateStrength(pw.input.value);
    pwStrength.textContent = `Strength: ${st.label} (about ${Math.round(st.bits)} bits).${st.score < 2 ? ' Anyone who gets the link could guess this.' : ''}`;
    pwStrength.className = `hint strength-${st.score}`;
  });
  const suggest = h('button', {
    type: 'button', class: 'btn btn-small',
    onclick: () => {
      pw.input.value = generatePassphrase({ words: 5, separator: '-' });
      pw.input.type = 'text';
      pw.toggle.textContent = 'Hide';
      pw.toggle.setAttribute('aria-pressed', 'true');
      pw.input.dispatchEvent(new Event('input'));
      toast('Passphrase suggested. Note it down: you’ll need to send it separately.');
    }
  }, icon('dice', 'icon-sm'), 'Suggest a passphrase');
  const pwPane = h('div', { class: 'pw-pane', hidden: protection !== 'password' },
    pw.wrap, pwErr, h('div', { class: 'row' }, suggest), pwStrength,
    h('p', { class: 'hint' }, `The key is derived from the password with PBKDF2-SHA-256, ${n(KDF.iterations)} iterations.`));

  const protectionSwitch = h('fieldset', { class: 'choices' },
    h('legend', {}, 'Protection'),
    ...[
      { value: 'key', iconName: 'key', title: 'Key in the link', desc: 'Simplest. The secret key is part of the link, so anyone with the link can open it.' },
      { value: 'password', iconName: 'lock', title: 'Password', desc: 'They’ll need the link and a password you send separately.' }
    ].map((o) => {
      const id = nextId('prot');
      const input = h('input', { type: 'radio', name: 'protection', id, value: o.value, checked: o.value === protection });
      input.addEventListener('change', () => {
        if (!input.checked) return;
        protection = o.value;
        pwPane.hidden = protection !== 'password';
        savePrefs({ ...loadPrefs(), seal: { ...loadPrefs().seal, protection } });
      });
      return h('div', { class: 'choice' }, input,
        h('label', { for: id }, h('span', { class: 'choice-title' }, icon(o.iconName, 'icon-sm'), o.title), h('span', {}, o.desc)));
    })
  );

  // --- Expiry ---
  const expiry = h('select', { id: expiryId, class: 'input' },
    Object.keys(EXPIRY_CHOICES).map((k) => h('option', { value: k, selected: k === prefs.seal.expiry }, EXPIRY_LABELS[k])));
  expiry.addEventListener('change', () => savePrefs({ ...loadPrefs(), seal: { ...loadPrefs().seal, expiry: expiry.value } }));
  const expiryField = h('div', { class: 'field' },
    h('label', { for: expiryId }, 'Expires after ', h('span', { class: 'label-note' }, '(advisory)')),
    expiry,
    h('p', { class: 'hint' }, 'Sealed won’t open the link after this. It’s a reminder, not a lock: see “What a Sealed link can and can’t do”.'));

  // --- The envelope (result) ---
  const linkId = nextId('link');
  const linkOut = h('textarea', { id: linkId, class: 'input mono link-out', rows: '3', readonly: true, spellcheck: 'false' });
  const linkLen = h('p', { class: 'hint', 'aria-live': 'polite' });
  const pwReminder = h('p', { class: 'callout', hidden: true }, icon('alert'),
    h('span', {}, h('strong', {}, 'Now send the password separately, '), 'for example by phone or in a different app. Without it the link is useless; with it, anyone can read the message.'));
  const sealSlot = h('div', {});
  const marks = h('div', { class: 'envelope-marks' });
  const summary = h('p', { class: 'sealed-summary' });
  const metaLine = h('p', { class: 'meta-line' });
  const anatomySlot = h('div', {});
  let last = { link: '', withPassword: false, expiresAt: null };

  const resultTitle = h('h2', { id: 'result-h', tabindex: '-1' }, 'Sealed. Here’s your link');
  const result = h('section', { class: 'envelope chevrons', hidden: true, 'aria-labelledby': 'result-h' },
    h('div', { class: 'envelope-inner' },
      marks,
      h('div', { class: 'envelope-head' }, sealSlot, h('div', {}, resultTitle, summary)),
      h('label', { for: linkId, class: 'sr-only' }, 'Sealed link'),
      linkOut,
      h('div', { class: 'row result-actions' },
        copyButton(() => linkOut.value, 'Copy link', 'Link copied', { primary: true }),
        copyButton(() => shareNote({ ...last, formatDate: fmtDate }), 'Copy with a note', 'Link and note copied', { iconName: 'note' })),
      h('div', { class: 'row result-secondary' },
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => editAgain() }, icon('edit', 'icon-sm'), 'Edit message'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => reset() }, icon('plus', 'icon-sm'), 'Seal another')),
      linkLen,
      pwReminder,
      metaLine,
      anatomySlot,
      h('p', { class: 'hint' }, 'Anyone with this whole link can read the message', h('span', { class: 'pw-only' }, ' (with the password)'), '. It can’t be deleted or revoked later.')));

  const status = h('p', { class: 'status', role: 'alert' });
  const sealBtn = h('button', { type: 'submit', class: 'btn btn-primary btn-big' }, icon('lock'), h('span', {}, 'Seal it'));
  const setSealLabel = (text) => { sealBtn.lastChild.textContent = text; };

  const form = h('form', { class: 'sheet letter', 'aria-label': 'Write and seal a message', novalidate: true },
    kindSwitch, textPane, filePane, protectionSwitch, pwPane, expiryField,
    h('div', { class: 'letter-foot' },
      sealBtn,
      h('span', { class: 'shortcut' }, 'or press ', h('kbd', {}, isMac() ? '⌘' : 'Ctrl'), ' + ', h('kbd', {}, 'Enter'))),
    h('p', { class: 'privacy-line' }, icon('shield', 'icon-sm'), 'Encrypted here, in your browser, when you press Seal. Nothing is uploaded and nothing is stored.'),
    status);

  // Ctrl/Cmd + Enter seals from anywhere in the letter.
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  // Drop a file anywhere on the letter to seal it.
  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  form.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    form.classList.add('dragging');
  });
  form.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  form.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) form.classList.remove('dragging');
  });
  form.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    form.classList.remove('dragging');
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    const radio = kindSwitch.querySelector('input[value="file"]');
    radio.checked = true;
    setKind('file');
    try {
      fileInput.files = e.dataTransfer.files;
    } catch {
      /* older browsers: the file is still kept below */
    }
    setFile(f);
    toast(`${f.name} is ready to seal.`);
  });

  function showForm() {
    result.hidden = true;
    form.hidden = false;
  }

  function editAgain() {
    showForm();
    (kind === 'text' ? textarea : fileInput).focus();
  }

  function reset() {
    textarea.value = '';
    fileInput.value = '';
    file = null;
    fileInfo.textContent = 'Up to 1 MB. Images, PDFs, keys, anything. You can also drop a file onto this page.';
    pw.input.value = '';
    pw.input.dispatchEvent(new Event('input'));
    linkOut.value = '';
    status.textContent = '';
    updateCount();
    showForm();
    (kind === 'text' ? textarea : fileInput).focus();
  }

  function showEnvelope({ link, password, createdAt, expiresAt, describe }) {
    last = { link, withPassword: Boolean(password), expiresAt };
    linkOut.value = link;
    linkOut.rows = Math.min(6, Math.max(2, Math.ceil(link.length / 72)));
    const level = linkLengthLevel(link.length);
    linkLen.textContent = `${n(link.length)} characters. ${LENGTH_NOTES[level]}`;
    linkLen.className = `hint${level === 'ok' ? '' : ' warn'}`;
    pwReminder.hidden = !password;
    result.classList.toggle('with-password', Boolean(password));
    summary.replaceChildren(
      h('span', { class: 'pair' }, icon(kind === 'file' ? 'file' : 'text', 'icon-sm'), describe),
      h('span', { class: 'pair' }, icon(password ? 'lock' : 'key', 'icon-sm'), password ? 'Protected with a password' : 'Key in the link'));
    sealSlot.replaceChildren(waxSeal({ state: 'pressed' }));
    marks.replaceChildren(
      postmark({ label: 'SEALED', date: createdAt }),
      expiresAt ? postmark({ label: 'EXPIRES', date: expiresAt, red: true }) : postmark({ label: 'EXPIRY', empty: 'NONE SET' }));
    metaLine.textContent = `Sealed ${fmtDate(createdAt)}. ${expiresAt
      ? `Expires ${fmtDate(expiresAt)} (advisory: checked by Sealed, not enforced by the encryption).`
      : 'No expiry set.'}`;
    anatomySlot.replaceChildren(anatomyPanel(link));
    form.hidden = true;
    result.hidden = false;
    if (result.getBoundingClientRect().top < 0) result.scrollIntoView({ block: 'start' });
    resultTitle.focus({ preventScroll: true });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.textContent = '';
    const password = protection === 'password' ? pw.input.value : undefined;
    const now = Date.now();
    const expiresIn = EXPIRY_CHOICES[expiry.value] || 0;
    const input = { password, now, expiresAt: expiresIn ? now + expiresIn : null };
    let describe;
    try {
      if (kind === 'file') {
        if (!file) return showError(fileInput, fileErr, 'Choose a file first, or drop one onto the page.');
        if (file.size > MAX_CONTENT_BYTES) return showError(fileInput, fileErr, `That file is ${formatBytes(file.size)}. Sealed links can hold up to 1 MB.`);
        input.file = { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
        describe = `${file.name}, ${formatBytes(file.size)}`;
      } else {
        if (!textarea.value) return showError(textarea, textErr, 'Type or paste the secret first.');
        if (utf8(textarea.value).length > MAX_CONTENT_BYTES) return showError(textarea, textErr, 'That message is larger than 1 MB. Shorten it, or seal it as a file.');
        input.text = textarea.value;
        const chars = [...textarea.value].length;
        describe = `A text message, ${n(chars)} character${chars === 1 ? '' : 's'}`;
      }
      if (protection === 'password' && !password) return showError(pw.input, pwErr, 'Enter a password, or choose “Key in the link”.');
      sealBtn.disabled = true;
      setSealLabel(password ? 'Sealing: deriving the key…' : 'Sealing…');
      const { fragment } = await seal(input);
      const link = buildLink(new URL(import.meta.env?.BASE_URL ?? './', location.href).href, fragment);
      showEnvelope({ link, password, createdAt: now, expiresAt: input.expiresAt, describe });
    } catch (err) {
      status.textContent = err?.message || 'Something went wrong while sealing. Your message is still here; try again.';
    } finally {
      sealBtn.disabled = false;
      setSealLabel('Seal it');
    }
  });

  const head = h('header', { class: 'page-head' },
    h('h1', {}, 'Share a secret with a link'),
    h('p', { class: 'lede' }, 'Sealed encrypts your message on this device. The link carries the encrypted message, and the part that unlocks it sits after the ', h('code', {}, '#'), ', which browsers never send to any server.'));

  root.append(h('div', { class: 'desk' },
    h('div', {}, head, form, result),
    h('aside', { class: 'desk-aside', 'aria-label': 'Limits of a Sealed link' }, honestyCard())));
}
