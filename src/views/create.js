/** Home view: seal a text or a small file into a link. */
import { h, nextId, copyButton, toast, formatBytes, secretInput, segmented } from '../ui.js';
import { seal, buildLink, MAX_CONTENT_BYTES, KDF, linkLengthLevel } from '../lib/seal.js';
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

export function honestyCard() {
  return h('section', { class: 'card prose honest', 'aria-labelledby': 'honest-h' },
    h('h2', { id: 'honest-h' }, 'What a Sealed link can and can’t do'),
    h('ul', {},
      h('li', {}, h('strong', {}, 'It can’t self-destruct. '), 'There is no server, so Sealed can’t delete a link after it is read or count how often it was opened. Anyone who has the whole link (and the password, if you set one) can read the message, today or years from now.'),
      h('li', {}, h('strong', {}, 'It can’t be revoked. '), 'Once a link is sent you can’t take it back. If the secret matters, change it afterwards (for example, rotate a shared password once it has been used).'),
      h('li', {}, h('strong', {}, '“Expires after” is advisory. '), 'Sealed refuses to open the link after that time, but the date is checked by this app, not enforced by the encryption: someone with the link and modified software could still read it.'),
      h('li', {}, h('strong', {}, 'Links get copied. '), 'They end up in chat history, browser history and backups. For important secrets use a password and send it a different way (say it on a call, or use another app).')
    )
  );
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

  // --- What to seal ---
  const textarea = h('textarea', { id: textId, class: 'input', rows: '6', spellcheck: 'false', autocomplete: 'off', placeholder: 'Wi-Fi password, a recovery code, a private note…' });
  const textCount = h('p', { class: 'hint', 'aria-live': 'polite' }, '');
  const updateCount = () => {
    const n = utf8(textarea.value).length;
    textCount.textContent = `${formatBytes(n)} of 1 MB`;
    textCount.classList.toggle('warn', n > MAX_CONTENT_BYTES);
  };
  textarea.addEventListener('input', updateCount);
  updateCount();
  const textPane = h('div', { class: 'field' }, h('label', { for: textId }, 'Secret message'), textarea, textCount);

  const fileInfo = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Up to 1 MB. Images, PDFs, keys, anything.');
  const fileInput = h('input', { id: fileId, type: 'file', class: 'input-file' });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0] ?? null;
    file = f;
    if (!f) fileInfo.textContent = 'Up to 1 MB.';
    else if (f.size > MAX_CONTENT_BYTES) fileInfo.textContent = `${f.name} is ${formatBytes(f.size)}. Sealed links can hold up to 1 MB.`;
    else fileInfo.textContent = `${f.name}, ${formatBytes(f.size)}.`;
    fileInfo.classList.toggle('warn', Boolean(f && f.size > MAX_CONTENT_BYTES));
  });
  const filePane = h('div', { class: 'field', hidden: true }, h('label', { for: fileId }, 'File to seal'), fileInput, fileInfo);

  const kindSwitch = segmented({
    name: 'kind', legend: 'What to seal', value: kind,
    options: [{ value: 'text', label: 'Text' }, { value: 'file', label: 'File' }],
    onChange: (v) => {
      kind = v;
      textPane.hidden = v !== 'text';
      filePane.hidden = v !== 'file';
    }
  });

  // --- Protection ---
  const pw = secretInput({ id: nextId('pw'), label: 'Password', autocomplete: 'new-password', describedBy: pwHelpId });
  const pwStrength = h('p', { class: 'hint', id: pwHelpId, 'aria-live': 'polite' }, 'Send the password a different way than the link.');
  pw.input.addEventListener('input', () => {
    if (!pw.input.value) {
      pwStrength.textContent = 'Send the password a different way than the link.';
      pwStrength.className = 'hint';
      return;
    }
    const s = estimateStrength(pw.input.value);
    pwStrength.textContent = `Strength: ${s.label} (about ${Math.round(s.bits)} bits).${s.score < 2 ? ' Anyone who gets the link could guess this.' : ''}`;
    pwStrength.className = `hint strength-${s.score}`;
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
  }, 'Suggest a passphrase');
  const pwPane = h('div', { class: 'pw-pane', hidden: protection !== 'password' }, pw.wrap, h('div', { class: 'row' }, suggest), pwStrength);

  const protectionSwitch = h('fieldset', { class: 'choices' },
    h('legend', {}, 'Protection'),
    ...[
      { value: 'key', title: 'Key in the link', desc: 'Simplest. The secret key is part of the link, so anyone with the link can open it.' },
      { value: 'password', title: 'Password', desc: `They’ll need the link and a password you send separately. (PBKDF2-SHA-256, ${KDF.iterations.toLocaleString('en-US')} iterations.)` }
    ].map((o) => {
      const id = nextId('prot');
      const input = h('input', { type: 'radio', name: 'protection', id, value: o.value, checked: o.value === protection });
      input.addEventListener('change', () => {
        if (!input.checked) return;
        protection = o.value;
        pwPane.hidden = protection !== 'password';
        savePrefs({ ...loadPrefs(), seal: { ...loadPrefs().seal, protection } });
      });
      return h('div', { class: 'choice' }, input, h('label', { for: id }, h('strong', {}, o.title), h('span', {}, o.desc)));
    })
  );

  // --- Expiry ---
  const expiry = h('select', { id: expiryId, class: 'input' },
    Object.keys(EXPIRY_CHOICES).map((k) => h('option', { value: k, selected: k === prefs.seal.expiry }, EXPIRY_LABELS[k])));
  expiry.addEventListener('change', () => savePrefs({ ...loadPrefs(), seal: { ...loadPrefs().seal, expiry: expiry.value } }));
  const expiryField = h('div', { class: 'field' },
    h('label', { for: expiryId }, 'Expires after (advisory)'),
    expiry,
    h('p', { class: 'hint' }, 'Sealed won’t open the link after this. It’s a reminder, not a lock: see below.'));

  // --- Result ---
  const linkId = nextId('link');
  const linkOut = h('textarea', { id: linkId, class: 'input mono link-out', rows: '4', readonly: true, spellcheck: 'false' });
  const linkLen = h('p', { class: 'hint', 'aria-live': 'polite' });
  const pwReminder = h('p', { class: 'callout', hidden: true }, 'Now send the password separately, for example by phone or in a different app. Without it the link is useless; with it, anyone can read the message.');
  const result = h('section', { class: 'card result', hidden: true, 'aria-labelledby': 'result-h', tabindex: '-1' },
    h('h2', { id: 'result-h' }, 'Your sealed link'),
    h('label', { for: linkId, class: 'sr-only' }, 'Sealed link'),
    linkOut,
    h('div', { class: 'row' },
      copyButton(() => linkOut.value, 'Copy link', 'Link copied'),
      h('button', { type: 'button', class: 'btn', onclick: () => reset() }, 'Seal another')),
    linkLen,
    pwReminder,
    h('p', { class: 'hint' }, 'Anyone with this whole link can read the message', h('span', { class: 'pw-only' }, ' (with the password)'), '. It can’t be deleted or revoked later.')
  );

  const status = h('p', { class: 'status', role: 'alert' });
  const sealBtn = h('button', { type: 'submit', class: 'btn btn-primary btn-big' }, 'Seal it');

  const form = h('form', { class: 'card', 'aria-labelledby': 'create-h', novalidate: true },
    h('h1', { id: 'create-h' }, 'Share a secret with a link'),
    h('p', { class: 'lede' }, 'Sealed encrypts your message on this device. The link carries the encrypted message, and the part that unlocks it sits after the ', h('code', {}, '#'), ', which browsers never send to any server.'),
    kindSwitch, textPane, filePane, protectionSwitch, pwPane, expiryField,
    h('div', { class: 'row' }, sealBtn), status
  );

  function reset() {
    textarea.value = '';
    fileInput.value = '';
    file = null;
    pw.input.value = '';
    linkOut.value = '';
    result.hidden = true;
    status.textContent = '';
    updateCount();
    textarea.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.textContent = '';
    const password = protection === 'password' ? pw.input.value : undefined;
    if (protection === 'password' && !password) {
      status.textContent = 'Enter a password, or choose “Key in the link”.';
      pw.input.focus();
      return;
    }
    const expiresIn = EXPIRY_CHOICES[expiry.value] || 0;
    const input = { password, expiresAt: expiresIn ? Date.now() + expiresIn : null };
    try {
      if (kind === 'file') {
        if (!file) {
          status.textContent = 'Choose a file first.';
          return;
        }
        if (file.size > MAX_CONTENT_BYTES) {
          status.textContent = 'That file is larger than 1 MB.';
          return;
        }
        input.file = { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
      } else {
        if (!textarea.value) {
          status.textContent = 'Type or paste the secret first.';
          textarea.focus();
          return;
        }
        if (utf8(textarea.value).length > MAX_CONTENT_BYTES) {
          status.textContent = 'That message is larger than 1 MB.';
          return;
        }
        input.text = textarea.value;
      }
      sealBtn.disabled = true;
      sealBtn.textContent = password ? 'Sealing (deriving key)…' : 'Sealing…';
      const { fragment } = await seal(input);
      const link = buildLink(new URL(import.meta.env?.BASE_URL ?? './', location.href).href, fragment);
      linkOut.value = link;
      const level = linkLengthLevel(link.length);
      linkLen.textContent = `${link.length.toLocaleString('en-US')} characters. ${LENGTH_NOTES[level]}`;
      linkLen.className = `hint${level === 'ok' ? '' : ' warn'}`;
      pwReminder.hidden = !password;
      result.classList.toggle('with-password', Boolean(password));
      result.hidden = false;
      result.focus();
      linkOut.select();
    } catch (err) {
      status.textContent = err?.message || 'Something went wrong while sealing.';
    } finally {
      sealBtn.disabled = false;
      sealBtn.textContent = 'Seal it';
    }
  });

  root.append(form, result, honestyCard());
}
