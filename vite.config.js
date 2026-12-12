import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { CSP } from './src/csp.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const BASE = '/secure-share/'; // must match the GitHub repo name

/** Put the version into the static footer so it shows even before JS runs. */
const versionPlugin = {
  name: 'sealed-version',
  transformIndexHtml: (html) => html.replaceAll('%APP_VERSION%', pkg.version)
};

/**
 * Production Content-Security-Policy as a <meta> tag, inserted right after
 * <meta charset> (a meta CSP only covers what comes after it). Not used by
 * the dev server, which needs inline scripts and websockets for hot reload.
 */
const cspPlugin = {
  name: 'sealed-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const marker = '<meta charset="UTF-8" />';
    if (!html.includes(marker)) throw new Error('index.html is missing <meta charset="UTF-8" />');
    return html.replace(marker, `${marker}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
  }
};

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  build: {
    target: 'es2022',
    // No inline <script>/<style> or data: module preloads: keeps the strict CSP working.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false }
  },
  plugins: [
    versionPlugin,
    cspPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['favicon.svg', 'logo.svg', 'logo-mark.svg', 'silverlight-mark.svg', 'apple-touch-icon.png'],
      manifest: {
        id: BASE,
        name: 'Sealed: encrypted links & security tools',
        short_name: 'Sealed',
        description: 'Share passwords and private notes with encrypted links, plus password, hash and encoding tools. Everything runs in your browser.',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        background_color: '#f2e8d3',
        theme_color: '#1d4a9a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ],
        shortcuts: [
          { name: 'Open a sealed link', url: `${BASE}#/open` },
          { name: 'Password generator', url: `${BASE}#/tools/password` }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,webmanifest,woff2}'],
        cleanupOutdatedCaches: true
      }
    })
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    testTimeout: 60000
  }
});
