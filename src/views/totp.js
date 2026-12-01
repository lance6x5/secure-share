/** TOTP code viewer (for testing an authenticator setup). */
import { h, nextId, secretInput, copyButton } from '../ui.js';
import { parseOtpInput, totp, TOTP_ALGORITHMS } from '../lib/totp.js';
import { toolFrame } from './tools.js';

export function render(root) {
  const { nav, card } = toolFrame('totp', 'Paste a Base32 secret or an otpauth:// link to see its current one-time code. For testing only: keep real secrets in your authenticator app. Nothing is stored or sent.');
  const secret = secretInput({ id: nextId('secret'), label: 'Secret or otpauth:// link', autocomplete: 'off' });
  const algId = nextId('alg');
  const digId = nextId('dig');
  const perId = nextId('per');
  const alg = h('select', { id: algId, class: 'input' }, TOTP_ALGORITHMS.map((a) => h('option', { value: a }, a)));
  const digits = h('select', { id: digId, class: 'input' }, ['6', '7', '8'].map((d) => h('option', { value: d }, d)));
  const period = h('input', { id: perId, type: 'number', class: 'input input-num', min: '1', max: '600', value: '30', inputmode: 'numeric' });
  const code = h('output', { class: 'otp-code', 'aria-live': 'off' }, '------');
  const next = h('p', { class: 'hint' });
  const bar = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('span', { class: 'meter-strong' }));
  const status = h('p', { class: 'status', role: 'alert' });
  const label = h('p', { class: 'hint' });
  let parsed = null;

  const reparse = () => {
    status.textContent = '';
    label.textContent = '';
    parsed = null;
    if (!secret.input.value.trim()) return;
    try {
      parsed = parseOtpInput(secret.input.value);
      if (/^otpauth:/i.test(secret.input.value.trim())) {
        alg.value = parsed.algorithm;
        digits.value = String(parsed.digits);
        period.value = String(parsed.period);
        label.textContent = [parsed.issuer, parsed.label].filter(Boolean).join(' · ');
      }
    } catch (e) {
      status.textContent = e.message;
    }
  };

  const tick = async () => {
    if (!parsed) {
      code.textContent = '------';
      next.textContent = '';
      bar.firstChild.style.width = '0';
      return;
    }
    try {
      const opts = { algorithm: alg.value, digits: Number(digits.value), period: Number(period.value) || 30 };
      const now = Date.now();
      const cur = await totp(parsed.secret, { ...opts, time: now });
      const nxt = await totp(parsed.secret, { ...opts, time: now + opts.period * 1000 });
      code.textContent = cur.code;
      next.textContent = `Changes in ${cur.secondsLeft} s. Next code: ${nxt.code}.`;
      bar.firstChild.style.width = `${(cur.secondsLeft / opts.period) * 100}%`;
    } catch (e) {
      status.textContent = e.message;
    }
  };

  secret.input.addEventListener('input', () => {
    reparse();
    tick();
  });
  for (const el of [alg, digits, period]) el.addEventListener('change', tick);
  const timer = setInterval(tick, 1000);

  card.append(
    secret.wrap, status, label,
    h('div', { class: 'grid-3' },
      h('div', { class: 'field' }, h('label', { for: algId }, 'Algorithm'), alg),
      h('div', { class: 'field' }, h('label', { for: digId }, 'Digits'), digits),
      h('div', { class: 'field' }, h('label', { for: perId }, 'Period (seconds)'), period)),
    h('div', { class: 'otp-box' }, code, bar, next, h('div', { class: 'row' }, copyButton(() => code.textContent, 'Copy code', 'Code copied')))
  );
  root.append(nav, card);
  // Stop the timer when the view is left.
  return () => clearInterval(timer);
}
