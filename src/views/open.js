/**
 * Open view: a sealed envelope arrives; breaking the seal decrypts it on this device.
 * Expired messages get a "return to sender" stamp instead of opening.
 */
import { h, nextId, copyButton, saveBytes, formatBytes, secretInput } from '../ui.js';
import { icon } from '../icons.js';
import { waxSeal, breakSeal, postmark, returnToSender } from '../seal-art.js';
import { parseLink, unseal, SealError } from '../lib/seal.js';

const fmtDate = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const head = h('header', { class: 'page-head' },
    h('h1', { id: 'open-h' }, 'Open a sealed link'),
    h('p', { class: 'lede' }, 'Sealed messages are decrypted here, on this device. Nothing is uploaded.'));

  function showLetter(slot, msg) {
    const meta = h('p', { class: 'meta-line' },
      [msg.createdAt ? `Sealed ${fmtDate(msg.createdAt)}.` : '', msg.expiresAt ? ` Marked to expire ${fmtDate(msg.expiresAt)} (advisory).` : ' No expiry set.'].join(''));
    const out = h('div', { class: 'opened reveal' });
    if (msg.kind === 'text') {
      const id = nextId('msg');
      const ta = h('textarea', { id, class: 'input letter-out', readonly: true, rows: String(Math.min(16, Math.max(3, msg.text.split('\n').length + 1))), spellcheck: 'false' });
      ta.value = msg.text;
      out.append(
        h('label', { for: id, class: 'label' }, 'The message'),
        ta,
        h('div', { class: 'row' },
          copyButton(() => ta.value, 'Copy message', 'Message copied', { primary: true }),
          h('button', {
            type: 'button', class: 'btn',
            onclick: () => out.replaceChildren(h('p', { class: 'hint' }, 'Message hidden. Open the link again to see it.'))
          }, icon('eyeOff', 'icon-sm'), 'Hide message')),
        meta);
    } else {
      out.append(
        h('p', { class: 'sealed-summary' }, icon('file', 'icon-sm'), h('strong', {}, msg.name), h('span', {}, `${formatBytes(msg.bytes.length)}${msg.type ? `, ${msg.type}` : ''}`)),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => saveBytes(msg.bytes, msg.name) }, icon('download', 'icon-sm'), 'Download file')),
        h('p', { class: 'hint' }, 'Only open files from people you trust. Sealed checks that the file wasn’t changed, not that it is safe.'),
        meta);
    }
    out.append(h('p', { class: 'privacy-line' }, icon('shield', 'icon-sm'), 'Decrypted on this device. Nothing was sent anywhere. Remember that anyone else with this link can open it too.'));
    slot.replaceChildren(out);
  }

  function showEnvelope(parsed) {
    const seal = waxSeal({ large: true });
    const title = h('h2', { id: 'env-h', tabindex: '-1' }, 'A sealed message for you');
    const sub = h('p', {}, parsed.mode === 'password'
      ? 'Protected with a password. The sender should have sent it to you separately.'
      : 'The key is inside the link, so it opens with one click.');
    const marks = h('div', { class: 'envelope-marks' });
    const status = h('p', { class: 'field-error', role: 'alert' });
    const stampSlot = h('div', {});
    const body = h('div', {});
    const button = h('button', { type: 'submit', class: 'btn btn-primary btn-big' }, icon(parsed.mode === 'password' ? 'lock' : 'envelope'), h('span', {}, 'Break the seal and read'));
    let pw = null;
    const form = h('form', { class: 'stack', novalidate: true });
    if (parsed.mode === 'password') {
      pw = secretInput({ id: nextId('pw'), label: 'Password', autocomplete: 'off', describedBy: 'open-status' });
      status.id = 'open-status';
      form.append(pw.wrap);
    }
    form.append(status, h('div', { class: 'row' }, button),
      h('p', { class: 'hint' }, 'Decrypts on this device when you press the button.'));
    body.append(form);

    const env = h('section', { class: 'envelope chevrons', 'aria-labelledby': 'env-h' },
      h('div', { class: 'envelope-inner' },
        marks,
        h('div', { class: 'envelope-head' }, seal, h('div', {}, title, sub)),
        stampSlot, body,
        h('p', { class: 'hint' }, 'The link was removed from the address bar so it isn’t left on screen. It may still be in your browser history.')));

    const setError = (message) => {
      status.replaceChildren(icon('alert', 'icon-sm'), h('span', {}, message));
      pw?.input.setAttribute('aria-invalid', 'true');
    };
    pw?.input.addEventListener('input', () => {
      status.replaceChildren();
      pw.input.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.replaceChildren();
      if (pw && !pw.input.value) {
        setError('Enter the password.');
        pw.input.focus();
        return;
      }
      const label = button.lastChild.textContent;
      button.disabled = true;
      button.lastChild.textContent = parsed.mode === 'password' ? 'Opening: deriving the key…' : 'Opening…';
      try {
        const msg = await unseal(parsed, { password: pw?.input.value });
        breakSeal(seal);
        if (!reducedMotion()) await wait(380);
        title.textContent = msg.kind === 'text' ? 'The seal is broken: your message' : 'The seal is broken: your file';
        sub.textContent = 'Opened on this device.';
        marks.replaceChildren(
          msg.createdAt ? postmark({ label: 'SEALED', date: msg.createdAt }) : '',
          msg.expiresAt ? postmark({ label: 'EXPIRES', date: msg.expiresAt, red: true }) : postmark({ label: 'EXPIRY', empty: 'NONE SET' }));
        showLetter(body, msg);
        title.focus();
      } catch (err) {
        if (err instanceof SealError && err.code === 'expired') {
          stampSlot.replaceChildren(returnToSender(`Expired ${fmtDate(err.expiresAt)}`));
          marks.replaceChildren(postmark({ label: 'EXPIRED', date: err.expiresAt, red: true }));
          title.textContent = 'This message has expired';
          sub.textContent = errorMessage(err);
          form.hidden = true;
          title.focus();
        } else {
          setError(errorMessage(err));
          (pw?.input ?? button).focus();
        }
      } finally {
        button.disabled = false;
        button.lastChild.textContent = label;
      }
    });
    root.append(head, env);
    (pw?.input ?? button).focus();
  }

  function showPasteForm(initialError) {
    const id = nextId('paste');
    const errId = nextId('err');
    const err = h('p', { class: 'field-error', id: errId, role: 'alert' });
    const ta = h('textarea', {
      id, class: 'input mono', rows: '4', spellcheck: 'false', autocomplete: 'off',
      placeholder: 'https://lance6x5.github.io/secure-share/#v1.…', 'aria-describedby': errId
    });
    const setError = (message) => {
      err.replaceChildren(icon('alert', 'icon-sm'), h('span', {}, message));
      ta.setAttribute('aria-invalid', 'true');
    };
    ta.addEventListener('input', () => {
      err.replaceChildren();
      ta.removeAttribute('aria-invalid');
    });
    const form = h('form', { class: 'sheet stack', novalidate: true, 'aria-labelledby': 'open-h' },
      h('div', { class: 'envelope-head' }, waxSeal({ state: 'empty' }),
        h('div', {}, h('h2', {}, 'Paste the link you received'), h('p', {}, 'It is opened on this device: nothing is uploaded.'))),
      h('div', { class: 'field' }, h('label', { for: id }, 'Sealed link'), ta, err),
      h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn btn-primary' }, icon('envelope', 'icon-sm'), 'Continue')),
      h('p', { class: 'hint' }, 'Tip: opening the link directly works too. Sealed takes it out of the address bar straight away.'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!ta.value.trim()) {
        setError('Paste the whole link first. It starts with https:// and contains #v1.');
        ta.focus();
        return;
      }
      try {
        const parsed = parseLink(ta.value);
        ta.value = '';
        root.replaceChildren();
        showEnvelope(parsed);
      } catch (error) {
        setError(errorMessage(error));
        ta.focus();
      }
    });
    root.append(head, form);
    if (initialError) setError(initialError);
  }

  if (pending) {
    try {
      showEnvelope(parseLink(pending));
    } catch (err) {
      showPasteForm(errorMessage(err));
    }
  } else {
    showPasteForm();
  }
}
