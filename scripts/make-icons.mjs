// Renders the PNG app icons from the SVGs in public/ with headless Chrome
// (DevTools protocol, no npm dependencies).
//   CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node scripts/make-icons.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pub = new URL('../public/', import.meta.url);
const chromePath = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'sealed-icons-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let port;
for (let i = 0; i < 100 && !port; i++) {
  try {
    port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0].trim();
  } catch {
    await sleep(200);
  }
}
if (!port) throw new Error('Chrome did not start');
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id;
  pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});

await send('Page.enable');
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });

async function render(svgFile, size, outFile, { pad = 0, bg = null } = {}) {
  const svg = readFileSync(new URL(svgFile, pub), 'utf8');
  const inner = size - pad * 2;
  const html = `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;${bg ? `background:${bg};` : ''}display:grid;place-items:center">
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${inner}" height="${inner}"></body></html>`;
  await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
  await sleep(600);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
  writeFileSync(new URL(outFile, pub), Buffer.from(shot.result.data, 'base64'));
  console.log('wrote', outFile);
}

await render('logo-mark.svg', 192, 'icon-192.png');
await render('logo-mark.svg', 512, 'icon-512.png');
await render('icon-maskable.svg', 512, 'icon-maskable-512.png');
await render('logo-mark.svg', 180, 'apple-touch-icon.png', { pad: 14, bg: '#f7efd9' });

ws.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
