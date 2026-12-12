/**
 * Inline SVG icons: one family, 24px grid, 1.75 stroke, round caps (styled by .icon in styles.css).
 * Always decorative (aria-hidden); the control or text beside them carries the meaning.
 */
const NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  envelope: ['M3.5 6.5h17v11h-17z', 'M3.5 7l8.5 6.5L20.5 7'],
  key: ['M14.5 9.5a4 4 0 1 1-8 0a4 4 0 0 1 8 0z', 'M13.4 12.3L20 18.9', 'M17.2 16.1l1.8-1.8', 'M19 17.9l1.4-1.4'],
  lock: ['M6 10.5h12v9H6z', 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5', 'M12 14v2'],
  copy: ['M9 9h10v11H9z', 'M15 9V4H5v11h4'],
  note: ['M5 4h14v16H5z', 'M8.5 8.5h7', 'M8.5 12h7', 'M8.5 15.5h4'],
  clock: ['M20 12a8 8 0 1 1-16 0a8 8 0 0 1 16 0z', 'M12 7.5V12l3 2'],
  file: ['M6 3.5h8l4 4v13H6z', 'M14 3.5v4h4'],
  text: ['M5 6h14', 'M5 10h14', 'M5 14h14', 'M5 18h9'],
  eyeOff: ['M3 3l18 18', 'M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.5 9.5 6a16 16 0 0 1-3 3.4', 'M6.3 7.6A15.4 15.4 0 0 0 2.5 12c1 1.5 4.5 6 9.5 6a9 9 0 0 0 4.1-1', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  alert: ['M12 4l9 15.5H3z', 'M12 10v4', 'M12 17h.01'],
  shield: ['M12 3.5l7 3v5.5c0 4.2-3 7.3-7 8.5c-4-1.2-7-4.3-7-8.5V6.5z', 'M9 12l2.2 2.2L15.5 10'],
  globe: ['M20 12a8 8 0 1 1-16 0a8 8 0 0 1 16 0z', 'M4 12h16', 'M12 4c2.2 2.3 3.2 5 3.2 8s-1 5.7-3.2 8c-2.2-2.3-3.2-5-3.2-8s1-5.7 3.2-8z'],
  refresh: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'],
  edit: ['M4.5 19.5l1-4.5L15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L9 18.5z', 'M13.5 7l3.5 3.5'],
  plus: ['M12 5v14', 'M5 12h14'],
  dice: ['M5 5h14v14H5z', 'M9 9h.01', 'M15 9h.01', 'M12 12h.01', 'M9 15h.01', 'M15 15h.01'],
  gauge: ['M4.5 16a8 8 0 1 1 15 0', 'M12 16l3.5-5'],
  hash: ['M9.5 4L8 20', 'M16 4l-1.5 16', 'M4.5 9h15', 'M4 15h15'],
  code: ['M8.5 7.5L4 12l4.5 4.5', 'M15.5 7.5L20 12l-4.5 4.5', 'M13.5 5l-3 14'],
  id: ['M4 6h16v12H4z', 'M7.5 10h4', 'M7.5 14h6', 'M15.5 10.5h1.5'],
  timer: ['M19 13a7 7 0 1 1-14 0a7 7 0 0 1 14 0z', 'M12 13V9.5', 'M10 3h4', 'M12 3v3'],
  download: ['M12 4v11', 'M7.5 10.5L12 15l4.5-4.5', 'M5 19.5h14'],
  undo: ['M9 7L4.5 11.5L9 16', 'M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-2']
};

/** @param {keyof typeof PATHS} name */
export function icon(name, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon${cls ? ` ${cls}` : ''}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of PATHS[name] ?? []) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
