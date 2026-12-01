/** Open view: decrypt a sealed link on this device. */
import { h, nextId, copyButton, saveBytes, formatBytes, secretInput } from '../ui.js';
import { parseLink, unseal, SealError } from '../lib/seal.js';

const fmtDate = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function errorMessage(err) {
  if (!(err instanceof SealError)) return 'Something went wrong while opening this link.';
  switch (err.code) {
    case 'version':
      return `${err.message} It may have been made by a newer version of Sealed: reload this page to update, then try again.`;
    case 'expired':
      return `This message was set to expire on ${fmtDate(err.expiresAt)}, so Sealed won’t open it. (Expiry is advisory; ask the sender for a new link if you still need it.)`;
    default:
      return err.message;
  }
}

/**
 * @param {HTMLElement} root
 * @param {{ takePendingLink: () => string | null }} ctx
 */
export function render(root, ctx) {
  const pending = ctx.takePendingLink();
  const status = h('p', { class: 'status', role: 'alert' });
  const output = h('div', { class: 'opened' });

  const card = h('section', { class: 'card', 'aria-labelledby': 'open-h' },
    h('h1', { id: 'open-h' }, 'Open a sealed link'));

  function showResult(msg) {
    output.replaceChildren();
    const meta = [];
    if (msg.createdAt) meta.push(`Sealed ${fmtDate(msg.createdAt)}`);
    if (msg.expiresAt) meta.push(`marked to expire ${fmtDate(msg.expiresAt)} (advisory)`);
    const metaLine = meta.length ? h('p', { class: 'hint' }, `${meta.join(', ')}.`) : null;
    if (msg.kind === 'text') {
      const id = nextId('msg');
      const ta = h('textarea', { id, class: 'input mono', readonly: true, rows: String(Math.min(16, Math.max(3, msg.text.split('\n').length + 1))), spellcheck: 'false' });
      ta.value = msg.text;
      output.append(
        h('h2', {}, 'The message'),
        h('label', { for: id, class: 'sr-only' }, 'Decrypted message'),
        ta,
        h('div', { class: 'row' },
          copyButton(() => ta.value, 'Copy message', 'Message copied'),
          h('button', { type: 'button', class: 'btn', onclick: () => { output.replaceChildren(h('p', { class: 'hint' }, 'Message hidden. Open the link again to see it.')); } }, 'Hide')),
        metaLine
      );
    } else {
      output.append(
        h('h2', {}, 'The file'),
        h('p', {}, h('strong', {}, msg.name), ` (${formatBytes(msg.bytes.length)}${msg.type ? `, ${msg.type}` : ''})`),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => saveBytes(msg.bytes, msg.name) }, 'Download file')),
        h('p', { class: 'hint' }, 'Only open files from people you trust. Sealed checks that the file wasn’t changed, not that it is safe.'),
        metaLine
      );
    }
    output.append(h('p', { class: 'hint' }, 'Decrypted on this device. Nothing was sent anywhere. Remember that anyone else with this link can open it too.'));
    output.querySelector('h2')?.setAttribute('tabindex', '-1');
    output.querySelector('h2')?.focus();
  }

  async function open(parsed, password, button) {
    status.textContent = '';
    const label = button.textContent;
    button.disabled = true;
    button.textContent = parsed.mode === 'password' ? 'Opening (deriving key)…' : 'Opening…';
    try {
      showResult(await unseal(parsed, { password }));
      return true;
    } catch (err) {
      status.textContent = errorMessage(err);
      return false;
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function showLinkForm(parsed) {
    const form = h('form', { class: 'stack', novalidate: true });
    const button = h('button', { type: 'submit', class: 'btn btn-primary btn-big' }, parsed.mode === 'password' ? 'Open with password' : 'Reveal message');
    let pw = null;
    if (parsed.mode === 'password') {
      pw = secretInput({ id: nextId('pw'), label: 'Password', autocomplete: 'off' });
      form.append(h('p', {}, 'This message is protected with a password. The sender should have sent it to you separately.'), pw.wrap);
    } else {
      form.append(h('p', {}, 'A sealed message is ready. It is decrypted here, on this device, when you press the button.'));
    }
    form.append(h('div', { class: 'row' }, button));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (pw && !pw.input.value) {
        status.textContent = 'Enter the password.';
        pw.input.focus();
        return;
      }
      if (await open(parsed, pw?.input.value, button)) form.hidden = true;
    });
    card.append(form, status, output,
      h('p', { class: 'hint' }, 'The link was removed from the address bar so it isn’t left on screen. It may still be in your browser history.'));
    (pw?.input ?? button).focus();
  }

  function showPasteForm() {
    const id = nextId('paste');
    const ta = h('textarea', { id, class: 'input mono', rows: '4', spellcheck: 'false', autocomplete: 'off', placeholder: 'https://lance6x5.github.io/secure-share/#v1.…' });
    const form = h('form', { class: 'stack', novalidate: true },
      h('p', {}, 'Paste a link someone sent you. It is opened on this device: nothing is uploaded.'),
      h('div', { class: 'field' }, h('label', { for: id }, 'Sealed link'), ta),
      h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Continue')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      status.textContent = '';
      try {
        const parsed = parseLink(ta.value);
        ta.value = '';
        form.remove();
        card.querySelector('.status')?.remove();
        showLinkForm(parsed);
      } catch (err) {
        status.textContent = errorMessage(err);
      }
    });
    card.append(form, status, output);
  }

  root.append(card);
  if (pending) {
    try {
      showLinkForm(parseLink(pending));
    } catch (err) {
      card.append(status);
      status.textContent = errorMessage(err);
      showPasteForm();
    }
  } else {
    showPasteForm();
  }
}
