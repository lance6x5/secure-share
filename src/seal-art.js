/**
 * Drawn pieces of the airmail world, built as SVG with DOM calls (no innerHTML, CSP friendly):
 * the wax seal (whole, pressed, broken, or an empty outline), postmarks, and the
 * "return to sender" stamp. Colours come from CSS tokens via classes.
 * The seal and postmarks are decorative: the text next to them states the facts.
 */
import { h, nextId } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
};

// A blob of wax with soft scalloped edges, and the embossed keyhole mark.
const WAX = 'M32 5.4Q39.4-.4 43.5 8Q52.7 6 52.8 15.4Q61.9 17.6 57.9 26.1Q65.2 32 57.9 37.9Q61.9 46.4 52.8 48.6Q52.7 58 43.5 56Q39.4 64.4 32 58.6Q24.6 64.4 20.5 56Q11.3 58 11.2 48.6Q2.1 46.4 6.1 37.9Q-1.2 32 6.1 26.1Q2.1 17.6 11.2 15.4Q11.3 6 20.5 8Q24.6-.4 32 5.4Z';
const KEYHOLE = 'M32 19.5a6.6 6.6 0 0 1 3.4 12.27L37.4 43.2a1.6 1.6 0 0 1-1.58 1.8h-7.64a1.6 1.6 0 0 1-1.58-1.8l2-11.43A6.6 6.6 0 0 1 32 19.5z';
const CRACK_A = '-4,-4 34,-4 30,14 36,24 29,36 35,47 31,68 -4,68';
const CRACK_B = '34,-4 68,-4 68,68 31,68 35,47 29,36 36,24 30,14';

/**
 * @param {{ state?: 'whole'|'pressed'|'broken'|'empty', large?: boolean }} [o]
 * @returns {SVGSVGElement}
 */
export function waxSeal({ state = 'whole', large = false } = {}) {
  const svg = s('svg', { viewBox: '0 0 64 64', class: `seal${large ? ' seal-lg' : ''}${state === 'empty' ? ' seal-empty' : ''}`, 'aria-hidden': 'true', focusable: 'false' });
  if (state === 'empty') {
    svg.append(s('path', { d: WAX, class: 'wax-outline' }));
    return svg;
  }
  const g = nextId('wax');
  const ca = nextId('crack');
  const cb = nextId('crack');
  svg.append(s('defs', {},
    s('radialGradient', { id: g, cx: '0.36', cy: '0.3', r: '0.8' },
      s('stop', { offset: '0', class: 'wax-stop-hi' }),
      s('stop', { offset: '0.55', class: 'wax-stop-mid' }),
      s('stop', { offset: '1', class: 'wax-stop-lo' })),
    s('clipPath', { id: ca }, s('polygon', { points: CRACK_A })),
    s('clipPath', { id: cb }, s('polygon', { points: CRACK_B }))));
  const body = () => [
    s('path', { d: WAX, fill: `url(#${g})` }),
    s('circle', { cx: 32, cy: 32, r: 20, class: 'wax-ring' }),
    s('circle', { cx: 31.4, cy: 31.3, r: 20, class: 'wax-ring-hi' }),
    s('path', { d: KEYHOLE, class: 'emboss-hi', transform: 'translate(-0.8 -0.9)' }),
    s('path', { d: KEYHOLE, class: 'emboss-lo', transform: 'translate(0.8 1)' }),
    s('path', { d: KEYHOLE, class: 'emboss' })
  ];
  svg.append(
    s('g', { class: 'half half-a', 'clip-path': `url(#${ca})` }, ...body()),
    s('g', { class: 'half half-b', 'clip-path': `url(#${cb})` }, ...body()));
  if (state === 'pressed') svg.classList.add('pressed');
  if (state === 'broken') svg.classList.add('broken');
  return svg;
}

/** Break a whole seal (animates unless reduced motion). */
export const breakSeal = (svg) => svg.classList.add('broken');

const monthDay = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
const year = (ms) => String(new Date(ms).getFullYear());

/**
 * A round postmark with cancellation waves.
 * @param {{ label: string, date?: number | null, empty?: string, red?: boolean }} o
 *   label: the word on the ring ("SEALED", "OPEN BY"); date: ms; empty: centre text when there is no date.
 */
export function postmark({ label, date = null, empty = '', red = false }) {
  const arc = nextId('arc');
  const svg = s('svg', { viewBox: '0 0 168 76', class: `postmark${red ? ' postmark-red' : ''}`, 'aria-hidden': 'true', focusable: 'false' });
  svg.append(
    s('defs', {}, s('path', { id: arc, d: 'M10 38a28 28 0 0 1 56 0' })),
    s('circle', { cx: 38, cy: 38, r: 35, class: 'ring' }),
    s('circle', { cx: 38, cy: 38, r: 24, class: 'ring' }),
    s('text', { 'font-size': '8.5', 'text-anchor': 'middle' }, s('textPath', { href: `#${arc}`, startOffset: '50%' }, label)));
  if (date) {
    svg.append(
      s('text', { x: 38, y: 38, 'font-size': '10.5', 'text-anchor': 'middle' }, monthDay(date)),
      s('text', { x: 38, y: 50, 'font-size': '8.5', 'text-anchor': 'middle' }, year(date)));
  } else {
    const [a, b = ''] = empty.split(' ');
    svg.append(
      s('text', { x: 38, y: 37, 'font-size': '9', 'text-anchor': 'middle' }, a),
      s('text', { x: 38, y: 48, 'font-size': '9', 'text-anchor': 'middle' }, b));
  }
  for (let i = 0; i < 4; i++) {
    const y = 20 + i * 12;
    let d = `M80 ${y}`;
    for (let x = 80; x < 164; x += 14) d += ` q3.5 -4.5 7 0 t7 0`;
    svg.append(s('path', { d, class: 'wave' }));
  }
  return svg;
}

/** The rubber stamp shown when Sealed refuses an expired message. Real text, readable by screen readers. */
export function returnToSender(detail) {
  return h('p', { class: 'rts-stamp stamped' }, h('span', {}, 'Return to sender'), h('small', {}, detail));
}
